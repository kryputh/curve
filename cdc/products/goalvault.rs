#![no_std]
//! Contributions unlock one complete withdrawal to the owner each time the savings goal is reached.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Goalvault;

#[contractimpl]
impl Goalvault {
    pub fn __constructor(env: Env, owner: Address, asset: Address, goal: i128) {
        assert!(goal > 0, "Invalid goal");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("goal"), &goal);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn deposit(env: Env, from: Address, amount: i128) {
        wallet::deposit(&env, from, amount);
    }

    pub fn missing(env: Env) -> i128 {
        let goal: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("goal"))
            .unwrap();
        (goal - wallet::balance(&env)).max(0)
    }

    pub fn collect(env: Env) {
        let owner = wallet::authorize_owner(&env);
        assert!(Self::missing(env.clone()) == 0, "Goal not reached");
        wallet::payout(&env, &owner, wallet::balance(&env));
    }
}
