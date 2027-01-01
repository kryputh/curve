#![no_std]
//! The first transfer is immediate. Each successful transfer starts a mandatory waiting period before the next one.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Cooldown;

#[contractimpl]
impl Cooldown {
    pub fn __constructor(env: Env, owner: Address, asset: Address, duration: u64) {
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("duration"), &duration);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn deposit(env: Env, from: Address, amount: i128) {
        wallet::deposit(&env, from, amount);
    }

    pub fn ready(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("ready"))
            .unwrap_or(0)
    }

    pub fn send(env: Env, to: Address, amount: i128) {
        wallet::authorize_owner(&env);
        assert!(
            env.ledger().timestamp() >= Self::ready(env.clone()),
            "Wait before sending"
        );
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        env.storage().instance().set(
            &symbol_short!("ready"),
            &env.ledger().timestamp().checked_add(period).unwrap(),
        );
        wallet::payout(&env, &to, amount);
    }
}
