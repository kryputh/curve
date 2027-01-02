#![no_std]
//! Exact, all-or-nothing exchange of two fixed assets between named parties.
//! Fund and accept require timestamp < expiry; only the owner can cancel at
//! timestamp >= expiry. Unsolicited transfers do not change the agreed amounts.
use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env};

#[contract]
pub struct Atomictrade;

const OFFERED: u32 = 0;
const FUNDED: u32 = 1;
const EXCHANGED: u32 = 2;
const CANCELLED: u32 = 3;

fn transfer(env: &Env, asset: &Address, from: &Address, to: &Address, amount: i128) {
    assert!(amount > 0 && from != to, "Invalid transfer");
    let client = token::Client::new(env, asset);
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
impl Atomictrade {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        quote: Address,
        amount: i128,
        goal: i128,
        duration: u64,
    ) {
        let here = env.current_contract_address();
        assert!(
            owner != beneficiary && asset != quote,
            "Distinct parties and assets required"
        );
        assert!(
            owner != here && beneficiary != here && asset != here && quote != here,
            "Invalid contract party"
        );
        assert!(
            owner != asset && owner != quote && beneficiary != asset && beneficiary != quote,
            "Invalid token party"
        );
        assert!(
            amount > 0
                && amount <= i128::from(i64::MAX)
                && goal > 0
                && goal <= i128::from(i64::MAX),
            "Invalid amounts"
        );
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        assert!(
            token::Client::new(&env, &asset).decimals() == 7
                && token::Client::new(&env, &quote).decimals() == 7,
            "Seven decimals required"
        );
        let expires = env
            .ledger()
            .timestamp()
            .checked_add(duration)
            .expect("Expiry overflow");
        let state = env.storage().instance();
        state.set(&symbol_short!("owner"), &owner);
        state.set(&symbol_short!("asset"), &asset);
        state.set(&symbol_short!("party"), &beneficiary);
        state.set(&symbol_short!("quote"), &quote);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("price"), &goal);
        state.set(&symbol_short!("expires"), &expires);
        state.set(&symbol_short!("status"), &OFFERED);
    }
    pub fn owner(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap()
    }
    pub fn counterparty(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("party"))
            .unwrap()
    }
    pub fn asset(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("asset"))
            .unwrap()
    }
    pub fn quote_asset(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("quote"))
            .unwrap()
    }
    pub fn amount(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap()
    }
    pub fn price(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("price"))
            .unwrap()
    }
    pub fn status(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("status"))
            .unwrap()
    }
    pub fn expires(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("expires"))
            .unwrap()
    }
    pub fn balance(env: Env) -> i128 {
        token::Client::new(&env, &Self::asset(env.clone())).balance(&env.current_contract_address())
    }
    pub fn quote_balance(env: Env) -> i128 {
        token::Client::new(&env, &Self::quote_asset(env.clone()))
            .balance(&env.current_contract_address())
    }

    pub fn fund(env: Env, caller: Address) {
        caller.require_auth();
        assert!(caller == Self::owner(env.clone()), "Owner required");
        assert!(Self::status(env.clone()) == OFFERED, "Offer not fundable");
        assert!(
            env.ledger().timestamp() < Self::expires(env.clone()),
            "Offer expired"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("status"), &FUNDED);
        transfer(
            &env,
            &Self::asset(env.clone()),
            &caller,
            &env.current_contract_address(),
            Self::amount(env.clone()),
        );
    }
    pub fn accept(env: Env, caller: Address) {
        caller.require_auth();
        assert!(
            caller == Self::counterparty(env.clone()),
            "Counterparty required"
        );
        assert!(Self::status(env.clone()) == FUNDED, "Offer not funded");
        assert!(
            env.ledger().timestamp() < Self::expires(env.clone()),
            "Offer expired"
        );
        assert!(
            Self::balance(env.clone()) >= Self::amount(env.clone()),
            "Insufficient escrow"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("status"), &EXCHANGED);
        // Both transfers and the state change commit together or all roll back.
        transfer(
            &env,
            &Self::quote_asset(env.clone()),
            &caller,
            &Self::owner(env.clone()),
            Self::price(env.clone()),
        );
        transfer(
            &env,
            &Self::asset(env.clone()),
            &env.current_contract_address(),
            &caller,
            Self::amount(env.clone()),
        );
    }
    pub fn cancel(env: Env, caller: Address) {
        caller.require_auth();
        assert!(caller == Self::owner(env.clone()), "Owner required");
        let status = Self::status(env.clone());
        assert!(
            status == OFFERED || status == FUNDED,
            "Offer already closed"
        );
        assert!(
            env.ledger().timestamp() >= Self::expires(env.clone()),
            "Offer still open"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("status"), &CANCELLED);
        if status == FUNDED {
            transfer(
                &env,
                &Self::asset(env.clone()),
                &env.current_contract_address(),
                &caller,
                Self::amount(env.clone()),
            );
        }
    }
}
