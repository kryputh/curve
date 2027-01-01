#![no_std]
//! A guardian can suspend spending once per owner authorization. The owner can rearm after the suspension ends.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Guardian;

#[contractimpl]
impl Guardian {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        duration: u64,
    ) {
        assert!(
            beneficiary != owner
                && beneficiary != asset
                && beneficiary != env.current_contract_address(),
            "Invalid beneficiary"
        );
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("receiver"), &beneficiary);
        state.set(&symbol_short!("duration"), &duration);
        state.set(&symbol_short!("armed"), &true);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn deposit(env: Env, from: Address, amount: i128) {
        wallet::deposit(&env, from, amount);
    }

    pub fn frozen(env: Env) -> bool {
        let until: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("until"))
            .unwrap_or(0);
        env.ledger().timestamp() < until
    }

    pub fn armed(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&symbol_short!("armed"))
            .unwrap()
    }

    pub fn freeze(env: Env) {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        assert!(Self::armed(env.clone()), "Already used");
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let state = env.storage().instance();
        state.set(&symbol_short!("armed"), &false);
        state.set(
            &symbol_short!("until"),
            &env.ledger().timestamp().checked_add(period).unwrap(),
        );
    }

    pub fn rearm(env: Env) {
        wallet::authorize_owner(&env);
        assert!(!Self::frozen(env.clone()), "Freeze active");
        env.storage().instance().set(&symbol_short!("armed"), &true);
    }

    pub fn send(env: Env, to: Address, amount: i128) {
        wallet::authorize_owner(&env);
        assert!(!Self::frozen(env.clone()), "Freeze active");
        wallet::payout(&env, &to, amount);
    }
}
