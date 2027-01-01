#![no_std]
//! The owner admits members. Equal stakes are released to the chosen beneficiary only after all seats fill and every member votes yes. Otherwise each member can recover their stake at expiry.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Savingsclub;

#[contractimpl]
impl Savingsclub {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        amount: i128,
        capacity: u32,
        duration: u64,
    ) {
        assert!(
            beneficiary != owner
                && beneficiary != asset
                && beneficiary != env.current_contract_address(),
            "Invalid beneficiary"
        );
        assert!(amount > 0, "Invalid amount");
        assert!(capacity > 0, "Invalid capacity");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("receiver"), &beneficiary);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("capacity"), &capacity);
        state.set(&symbol_short!("duration"), &duration);
        assert!(capacity >= 2, "Need two members");
        state.set(
            &symbol_short!("expires"),
            &env.ledger().timestamp().checked_add(duration).unwrap(),
        );
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn members(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("members"))
            .unwrap_or(0)
    }

    pub fn approvals(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("votes"))
            .unwrap_or(0)
    }

    pub fn expires(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("expires"))
            .unwrap()
    }

    pub fn released(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("release"))
    }

    pub fn invite(env: Env, user: Address) {
        wallet::authorize_owner(&env);
        let data = env.storage().persistent();
        assert!(
            env.ledger().timestamp() < Self::expires(env.clone()) && !data.has(&user),
            "Invitation unavailable"
        );
        data.set(&user, &1u32);
    }

    pub fn join(env: Env, user: Address) {
        let state = env.storage().instance();
        let count = Self::members(env.clone());
        let capacity: u32 = state.get(&symbol_short!("capacity")).unwrap();
        assert!(
            count < capacity && env.ledger().timestamp() < Self::expires(env.clone()),
            "Entry closed"
        );
        let data = env.storage().persistent();
        let status: u32 = data.get(&user).unwrap_or(0);
        assert!(status == 1, "Invitation required");
        data.set(&user, &2u32);
        state.set(&symbol_short!("members"), &(count + 1));
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        wallet::deposit(&env, user, price);
    }

    pub fn approve(env: Env, user: Address) {
        user.require_auth();
        let state = env.storage().instance();
        let capacity: u32 = state.get(&symbol_short!("capacity")).unwrap();
        assert!(
            Self::members(env.clone()) == capacity
                && env.ledger().timestamp() < Self::expires(env.clone()),
            "Voting closed"
        );
        let data = env.storage().persistent();
        let status: u32 = data.get(&user).unwrap_or(0);
        assert!(status == 2, "Not eligible");
        let votes = Self::approvals(env.clone()) + 1;
        data.set(&user, &3u32);
        state.set(&symbol_short!("votes"), &votes);
        if votes == capacity {
            let receiver: Address = env
                .storage()
                .instance()
                .get(&symbol_short!("receiver"))
                .unwrap();
            state.set(&symbol_short!("release"), &true);
            wallet::payout(&env, &receiver, wallet::balance(&env));
        }
    }

    pub fn refund(env: Env, user: Address) {
        user.require_auth();
        assert!(
            !Self::released(env.clone()) && env.ledger().timestamp() >= Self::expires(env.clone()),
            "Refund unavailable"
        );
        let data = env.storage().persistent();
        let status: u32 = data.get(&user).unwrap_or(0);
        assert!(status >= 2, "No paid stake");
        data.remove(&user);
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        wallet::payout(&env, &user, price);
    }
}
