#![no_std]
//! A fixed emergency reserve is protected until maturity. The owner can spend the excess immediately.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Reservevault;

#[contractimpl]
impl Reservevault {
    pub fn __constructor(env: Env, owner: Address, asset: Address, amount: i128, duration: u64) {
        assert!(amount > 0, "Invalid amount");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("duration"), &duration);
        state.set(
            &symbol_short!("maturity"),
            &env.ledger().timestamp().checked_add(duration).unwrap(),
        );
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn deposit(env: Env, from: Address, amount: i128) {
        wallet::deposit(&env, from, amount);
    }

    pub fn maturity(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("maturity"))
            .unwrap()
    }

    pub fn available(env: Env) -> i128 {
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        if env.ledger().timestamp() >= Self::maturity(env.clone()) {
            wallet::balance(&env)
        } else {
            (wallet::balance(&env) - price).max(0)
        }
    }

    pub fn send(env: Env, to: Address, amount: i128) {
        wallet::authorize_owner(&env);
        assert!(amount <= Self::available(env.clone()), "Reserve protected");
        wallet::payout(&env, &to, amount);
    }
}
