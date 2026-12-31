#![no_std]
//! Each withdrawal starts its own delay. Deposits never extend a pending request.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Notice;

fn clear(env: &Env) {
    let state = env.storage().instance();
    state.remove(&symbol_short!("pending"));
    state.remove(&symbol_short!("ready"));
}

#[contractimpl]
impl Notice {
    pub fn __constructor(env: Env, owner: Address, asset: Address, duration: u64) {
        assert!(duration > 0 && duration <= 31_536_000, "Invalid notice period");
        wallet::initialize(&env, owner, asset);
        env.storage().instance().set(&symbol_short!("delay"), &duration);
    }

    pub fn deposit(env: Env, from: Address, amount: i128) {
        wallet::deposit(&env, from, amount);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn pending(env: Env) -> i128 {
        env.storage().instance().get(&symbol_short!("pending")).unwrap_or(0)
    }

    pub fn ready(env: Env) -> u64 {
        env.storage().instance().get(&symbol_short!("ready")).unwrap_or(0)
    }

    pub fn request(env: Env, amount: i128) {
        wallet::authorize_owner(&env);
        assert!(Self::pending(env.clone()) == 0, "Request already pending");
        assert!(amount > 0 && amount <= wallet::balance(&env), "Invalid withdrawal");
        let state = env.storage().instance();
        let delay: u64 = state.get(&symbol_short!("delay")).unwrap();
        let ready = env.ledger().timestamp().checked_add(delay).expect("Timestamp overflow");
        state.set(&symbol_short!("pending"), &amount);
        state.set(&symbol_short!("ready"), &ready);
    }

    pub fn cancel(env: Env) {
        wallet::authorize_owner(&env);
        assert!(Self::pending(env.clone()) > 0, "No withdrawal pending");
        clear(&env);
    }

    pub fn collect(env: Env) {
        let owner = wallet::authorize_owner(&env);
        let amount = Self::pending(env.clone());
        assert!(amount > 0, "No withdrawal pending");
        assert!(env.ledger().timestamp() >= Self::ready(env.clone()), "Notice period active");
        clear(&env);
        wallet::payout(&env, &owner, amount);
    }
}
