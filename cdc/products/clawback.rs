#![no_std]
//! A sponsor can cancel a grant during its review period. The beneficiary can accept early only after the sponsor waives cancellation.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Clawback;

#[contractimpl]
impl Clawback {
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
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn grant(env: Env, amount: i128) {
        // wallet::deposit authorizes this stored owner once in the current frame.
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let state = env.storage().instance();
        assert!(!state.has(&symbol_short!("unlock")), "Already granted");
        state.set(
            &symbol_short!("unlock"),
            &env.ledger().timestamp().checked_add(period).unwrap(),
        );
        wallet::deposit(&env, owner, amount);
    }

    pub fn release_at(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("unlock"))
            .expect("Not funded")
    }

    pub fn waive(env: Env) {
        wallet::authorize_owner(&env);
        assert!(
            env.ledger().timestamp() < Self::release_at(env.clone()),
            "Review ended"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("unlock"), &env.ledger().timestamp());
    }

    pub fn revoke(env: Env) {
        let owner = wallet::authorize_owner(&env);
        assert!(
            env.ledger().timestamp() < Self::release_at(env.clone()),
            "Review ended"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("unlock"), &env.ledger().timestamp());
        env.storage()
            .instance()
            .set(&symbol_short!("closed"), &true);
        wallet::payout(&env, &owner, wallet::balance(&env));
    }

    pub fn claim(env: Env) {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        assert!(
            env.ledger().timestamp() >= Self::release_at(env.clone()),
            "Review pending"
        );
        let state = env.storage().instance();
        assert!(!state.has(&symbol_short!("closed")), "Grant closed");
        state.set(&symbol_short!("closed"), &true);
        wallet::payout(&env, &receiver, wallet::balance(&env));
    }
}
