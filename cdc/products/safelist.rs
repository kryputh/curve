#![no_std]
//! New payees must wait through the security delay. Removal is immediate and re-adding starts a fresh delay.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Safelist;

#[contractimpl]
impl Safelist {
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

    pub fn allow(env: Env, to: Address) {
        wallet::authorize_owner(&env);
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        assert!(to != env.current_contract_address(), "Invalid payee");
        let data = env.storage().persistent();
        assert!(!data.has(&to), "Already listed");
        data.set(&to, &env.ledger().timestamp().checked_add(period).unwrap());
    }

    pub fn remove(env: Env, to: Address) {
        wallet::authorize_owner(&env);
        env.storage().persistent().remove(&to);
    }

    pub fn allowed(env: Env, to: Address) -> bool {
        let start: Option<u64> = env.storage().persistent().get(&to);
        matches!(start, Some(time) if env.ledger().timestamp() >= time)
    }

    pub fn send(env: Env, to: Address, amount: i128) {
        wallet::authorize_owner(&env);
        assert!(Self::allowed(env.clone(), to.clone()), "Payee not active");
        wallet::payout(&env, &to, amount);
    }
}
