#![no_std]
//! An employer prepays a linear salary stream. Cancellation refunds unearned wages while leaving accrued wages available to the employee.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Salary;

#[contractimpl]
impl Salary {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        amount: i128,
        duration: u64,
    ) {
        assert!(
            beneficiary != owner
                && beneficiary != asset
                && beneficiary != env.current_contract_address(),
            "Invalid beneficiary"
        );
        assert!(amount > 0, "Invalid amount");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("receiver"), &beneficiary);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("duration"), &duration);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn start(env: Env) {
        let state = env.storage().instance();
        assert!(!state.has(&symbol_short!("start")), "Already started");
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        state.set(&symbol_short!("start"), &env.ledger().timestamp());
        wallet::deposit(&env, owner, price);
    }

    pub fn stopped(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("stop"))
    }

    pub fn earned(env: Env) -> i128 {
        let state = env.storage().instance();
        let Some(start): Option<u64> = state.get(&symbol_short!("start")) else {
            return 0;
        };
        let end: u64 = state
            .get(&symbol_short!("stop"))
            .unwrap_or(env.ledger().timestamp());
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let elapsed = i128::from((end - start).min(period));
        let d = i128::from(period);
        // Split the product so a legal i128 salary cannot overflow at maturity.
        (price / d) * elapsed + ((price % d) * elapsed) / d
    }

    pub fn paid(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("paid"))
            .unwrap_or(0)
    }

    pub fn available(env: Env) -> i128 {
        Self::earned(env.clone()) - Self::paid(env)
    }

    pub fn claim(env: Env) -> i128 {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        let earned = Self::earned(env.clone());
        let due = earned - Self::paid(env.clone());
        assert!(due > 0, "No accrued salary");
        env.storage()
            .instance()
            .set(&symbol_short!("paid"), &earned);
        wallet::payout(&env, &receiver, due);
        due
    }

    pub fn stop(env: Env) {
        let owner = wallet::authorize_owner(&env);
        let state = env.storage().instance();
        assert!(
            state.has(&symbol_short!("start")) && !Self::stopped(env.clone()),
            "Not active"
        );
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        state.set(&symbol_short!("stop"), &env.ledger().timestamp());
        let refund = price - Self::earned(env.clone());
        if refund > 0 {
            wallet::payout(&env, &owner, refund);
        }
    }
}
