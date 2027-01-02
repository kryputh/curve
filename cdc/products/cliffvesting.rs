#![no_std]
//! One irrevocable, exactly funded grant. Funding starts the clock. Entitlement
//! accrues linearly from start, but no claim is possible before the cliff.
//! Fractional raw units round down until maturity, when the entire grant vests.
//! Unsolicited token transfers are not added to the grant and are unrecoverable.
use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env};

#[contract]
pub struct Cliffvesting;

fn transfer(env: &Env, from: &Address, to: &Address, amount: i128) {
    assert!(amount > 0 && from != to, "Invalid transfer");
    let asset = Cliffvesting::asset(env.clone());
    let client = token::Client::new(env, &asset);
    let debit = client
        .balance(from)
        .checked_sub(amount)
        .expect("Debit overflow");
    let credit = client
        .balance(to)
        .checked_add(amount)
        .expect("Credit overflow");
    assert!(debit >= 0, "Insufficient funds");
    client.transfer(from, to, &amount);
    assert!(
        client.balance(from) == debit && client.balance(to) == credit,
        "Inexact transfer"
    );
}

#[contractimpl]
impl Cliffvesting {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        amount: i128,
        duration: u64,
        cliff: u64,
    ) {
        let here = env.current_contract_address();
        assert!(
            owner != beneficiary
                && owner != here
                && beneficiary != here
                && asset != here
                && owner != asset
                && beneficiary != asset,
            "Invalid grant parties"
        );
        assert!(
            amount > 0 && amount <= i128::from(i64::MAX),
            "Invalid grant amount"
        );
        assert!(
            duration > 0
                && duration <= 31_536_000
                && cliff > 0
                && cliff <= duration,
            "Invalid cliff or duration"
        );
        assert!(
            token::Client::new(&env, &asset).decimals() == 7,
            "Seven decimals required"
        );
        // SAC issuers report i64::MAX and cannot receive an exact balance
        // credit. Conservatively reject ordinary holders at that same balance.
        let client = token::Client::new(&env, &asset);
        assert!(
            client.balance(&owner) != i128::from(i64::MAX)
                && client.balance(&beneficiary) != i128::from(i64::MAX),
            "Issuer or maximum-balance party"
        );
        let state = env.storage().instance();
        state.set(&symbol_short!("owner"), &owner);
        state.set(&symbol_short!("asset"), &asset);
        state.set(&symbol_short!("recipient"), &beneficiary);
        state.set(&symbol_short!("total"), &amount);
        state.set(&symbol_short!("duration"), &duration);
        state.set(&symbol_short!("capacity"), &(cliff as u32));
    }
    pub fn owner(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap()
    }
    pub fn asset(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("asset"))
            .unwrap()
    }
    pub fn recipient(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("recipient"))
            .unwrap()
    }
    pub fn start(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("start"))
            .unwrap_or(0)
    }
    pub fn cliff(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("cliff"))
            .unwrap_or(0)
    }
    pub fn end(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("end"))
            .unwrap_or(0)
    }
    pub fn cliff_seconds(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("capacity"))
            .unwrap()
    }
    pub fn total(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("total"))
            .unwrap()
    }
    pub fn claimed(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("claimed"))
            .unwrap_or(0)
    }
    pub fn status(env: Env) -> u32 {
        if !env.storage().instance().has(&symbol_short!("start")) {
            0
        } else if Self::claimed(env.clone()) == Self::total(env) {
            2
        } else {
            1
        }
    }
    pub fn balance(env: Env) -> i128 {
        token::Client::new(&env, &Self::asset(env.clone())).balance(&env.current_contract_address())
    }
    pub fn remaining(env: Env) -> i128 {
        if Self::status(env.clone()) == 0 {
            0
        } else {
            Self::total(env.clone())
                .checked_sub(Self::claimed(env))
                .expect("Invalid claims")
        }
    }
    pub fn available(env: Env) -> i128 {
        if Self::status(env.clone()) == 0 || env.ledger().timestamp() < Self::cliff(env.clone()) {
            return 0;
        }
        let duration: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let elapsed = env
            .ledger()
            .timestamp()
            .saturating_sub(Self::start(env.clone()))
            .min(duration);
        let vested = Self::total(env.clone())
            .checked_mul(i128::from(elapsed))
            .expect("Vesting overflow")
            / i128::from(duration);
        vested
            .checked_sub(Self::claimed(env))
            .expect("Invalid claims")
    }
    pub fn fund(env: Env, caller: Address) {
        caller.require_auth();
        assert!(caller == Self::owner(env.clone()), "Owner required");
        assert!(Self::status(env.clone()) == 0, "Already funded");
        let duration: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let start = env.ledger().timestamp();
        let cliff = start
            .checked_add(u64::from(Self::cliff_seconds(env.clone())))
            .expect("Cliff overflow");
        let end = start.checked_add(duration).expect("End overflow");
        let state = env.storage().instance();
        state.set(&symbol_short!("start"), &start);
        state.set(&symbol_short!("cliff"), &cliff);
        state.set(&symbol_short!("end"), &end);
        transfer(
            &env,
            &caller,
            &env.current_contract_address(),
            Self::total(env.clone()),
        );
        assert!(
            Self::balance(env.clone()) >= Self::remaining(env.clone()),
            "Grant insolvent"
        );
    }
    pub fn claim(env: Env, caller: Address) -> i128 {
        caller.require_auth();
        assert!(
            caller == Self::recipient(env.clone()),
            "Beneficiary required"
        );
        let due = Self::available(env.clone());
        assert!(due > 0, "Nothing available");
        assert!(
            Self::balance(env.clone()) >= Self::remaining(env.clone()),
            "Grant insolvent"
        );
        let claimed = Self::claimed(env.clone())
            .checked_add(due)
            .expect("Claim overflow");
        assert!(claimed <= Self::total(env.clone()), "Grant exhausted");
        env.storage()
            .instance()
            .set(&symbol_short!("claimed"), &claimed);
        transfer(&env, &env.current_contract_address(), &caller, due);
        assert!(
            Self::balance(env.clone()) >= Self::remaining(env.clone()),
            "Grant insolvent"
        );
        due
    }
}
