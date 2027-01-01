#![no_std]
//! The owner renews an inactivity deadline by checking in. At expiry only the named heir can withdraw.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Inheritance;

#[contractimpl]
impl Inheritance {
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
        state.set(
            &symbol_short!("deadline"),
            &env.ledger().timestamp().checked_add(duration).unwrap(),
        );
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn deposit(env: Env, from: Address, amount: i128) {
        wallet::deposit(&env, from, amount);
    }

    pub fn deadline(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("deadline"))
            .unwrap()
    }

    pub fn heartbeat(env: Env) {
        wallet::authorize_owner(&env);
        assert!(
            env.ledger().timestamp() < Self::deadline(env.clone()),
            "Already inherited"
        );
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        env.storage().instance().set(
            &symbol_short!("deadline"),
            &env.ledger().timestamp().checked_add(period).unwrap(),
        );
    }

    pub fn send(env: Env, to: Address, amount: i128) {
        wallet::authorize_owner(&env);
        assert!(
            env.ledger().timestamp() < Self::deadline(env.clone()),
            "Already inherited"
        );
        wallet::payout(&env, &to, amount);
    }

    pub fn inherit(env: Env) {
        assert!(
            env.ledger().timestamp() >= Self::deadline(env.clone()),
            "Owner still active"
        );
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        wallet::payout(&env, &receiver, wallet::balance(&env));
    }
}
