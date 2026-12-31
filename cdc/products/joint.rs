#![no_std]
//! A proposer and a separate approver authorize each individual payment.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Joint;

fn clear(env: &Env) {
    let state = env.storage().instance();
    state.remove(&symbol_short!("amount"));
    state.remove(&symbol_short!("target"));
    // Keep the sequence so a canceled proposal ID can never be reused.
}

fn check_proposal(env: &Env, id: u32) {
    assert!(id != 0 && id == Joint::proposal(env.clone()), "Stale proposal");
}

#[contractimpl]
impl Joint {
    pub fn __constructor(env: Env, owner: Address, asset: Address, beneficiary: Address) {
        assert!(beneficiary != owner && beneficiary != env.current_contract_address()
                && beneficiary != asset, "Invalid approver");
        wallet::initialize(&env, owner, asset);
        env.storage().instance().set(&symbol_short!("approver"), &beneficiary);
    }

    pub fn deposit(env: Env, from: Address, amount: i128) {
        wallet::deposit(&env, from, amount);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn pending(env: Env) -> i128 {
        env.storage().instance().get(&symbol_short!("amount")).unwrap_or(0)
    }

    pub fn proposal(env: Env) -> u32 {
        if Self::pending(env.clone()) == 0 {
            return 0;
        }
        env.storage().instance().get(&symbol_short!("seq")).unwrap()
    }

    pub fn recipient(env: Env) -> Address {
        env.storage().instance().get(&symbol_short!("target")).expect("No proposal")
    }

    pub fn propose(env: Env, to: Address, amount: i128) -> u32 {
        wallet::authorize_owner(&env);
        assert!(Self::pending(env.clone()) == 0, "Proposal pending");
        assert!(to != env.current_contract_address(), "Invalid recipient");
        assert!(amount > 0 && amount <= wallet::balance(&env), "Invalid payment");
        let state = env.storage().instance();
        let seq: u32 = state.get(&symbol_short!("seq")).unwrap_or(0);
        let id = seq.checked_add(1).expect("Proposal ID overflow");
        state.set(&symbol_short!("seq"), &id);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("target"), &to);
        id
    }

    pub fn cancel(env: Env, id: u32) {
        wallet::authorize_owner(&env);
        check_proposal(&env, id);
        clear(&env);
    }

    pub fn approve(env: Env, id: u32) {
        let approver: Address = env.storage().instance().get(&symbol_short!("approver")).unwrap();
        approver.require_auth();
        check_proposal(&env, id);
        let amount = Self::pending(env.clone());
        let to = Self::recipient(env.clone());
        clear(&env);
        wallet::payout(&env, &to, amount);
    }
}
