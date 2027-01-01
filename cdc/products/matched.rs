#![no_std]
//! The sponsor prepays a matching pool. Each donation pays twice its value to the beneficiary before expiry. Unmatched funds return to the sponsor on request after expiry.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Matched;

#[contractimpl]
impl Matched {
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

    pub fn deadline(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("deadline"))
            .unwrap()
    }

    pub fn matched(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("matched"))
            .unwrap_or(0)
    }

    pub fn sponsor(env: Env, amount: i128) {
        // wallet::deposit authorizes this stored owner once in the current frame.
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        assert!(
            env.ledger().timestamp() < Self::deadline(env.clone()),
            "Matching ended"
        );
        wallet::deposit(&env, owner, amount);
    }

    pub fn donate(env: Env, donor: Address, amount: i128) {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        assert!(donor != receiver, "Beneficiary cannot donate");
        assert!(
            env.ledger().timestamp() < Self::deadline(env.clone()),
            "Matching ended"
        );
        assert!(
            amount > 0 && amount <= wallet::balance(&env),
            "Insufficient matching funds"
        );
        let total = Self::matched(env.clone()).checked_add(amount).unwrap();
        env.storage()
            .instance()
            .set(&symbol_short!("matched"), &total);
        wallet::deposit(&env, donor, amount);
        wallet::payout(&env, &receiver, amount.checked_mul(2).unwrap());
    }

    pub fn reclaim(env: Env) {
        let owner = wallet::authorize_owner(&env);
        assert!(
            env.ledger().timestamp() >= Self::deadline(env.clone()),
            "Matching active"
        );
        wallet::payout(&env, &owner, wallet::balance(&env));
    }
}
