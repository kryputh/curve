#![no_std]
//! A fixed daily spending budget. Each UTC day starts with a fresh allowance.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Budget;

const SECONDS_PER_DAY: u64 = 86_400;

fn today(env: &Env) -> u64 {
    env.ledger().timestamp() / SECONDS_PER_DAY
}

#[contractimpl]
impl Budget {
    pub fn __constructor(env: Env, owner: Address, asset: Address, amount: i128) {
        assert!(amount > 0, "Invalid daily limit");
        wallet::initialize(&env, owner, asset);
        env.storage().instance().set(&symbol_short!("limit"), &amount);
    }

    pub fn deposit(env: Env, from: Address, amount: i128) {
        wallet::deposit(&env, from, amount);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    /// Unused daily allowance, even when the wallet has a smaller balance.
    pub fn remaining(env: Env) -> i128 {
        let state = env.storage().instance();
        let last_spend: Option<u64> = state.get(&symbol_short!("day"));
        if last_spend == Some(today(&env)) {
            state.get(&symbol_short!("left")).unwrap()
        } else {
            state.get(&symbol_short!("limit")).unwrap()
        }
    }

    pub fn send(env: Env, to: Address, amount: i128) {
        wallet::authorize_owner(&env);
        let left = Self::remaining(env.clone());
        assert!(amount > 0 && amount <= left, "Over daily budget");
        let state = env.storage().instance();
        state.set(&symbol_short!("day"), &today(&env));
        state.set(&symbol_short!("left"), &(left - amount));
        wallet::payout(&env, &to, amount);
    }
}
