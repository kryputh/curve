#![no_std]
//! A merchant collects payments under unique order references. The current payout recipient can nominate a successor who must accept before funds redirect.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Forwarding;

#[contractimpl]
impl Forwarding {
    pub fn __constructor(env: Env, owner: Address, asset: Address, beneficiary: Address) {
        assert!(
            beneficiary != owner
                && beneficiary != asset
                && beneficiary != env.current_contract_address(),
            "Invalid beneficiary"
        );
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("receiver"), &beneficiary);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn recipient(env: Env) -> Address {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver
    }

    pub fn nominate(env: Env, next: Address) {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        assert!(next != env.current_contract_address(), "Invalid recipient");
        env.storage().instance().set(&symbol_short!("next"), &next);
    }

    pub fn accept(env: Env) {
        let state = env.storage().instance();
        let next: Address = state
            .get(&symbol_short!("next"))
            .expect("No pending nomination");
        next.require_auth();
        state.set(&symbol_short!("receiver"), &next);
        state.remove(&symbol_short!("next"));
    }

    pub fn paid(env: Env, payer: Address, order: u32) -> i128 {
        env.storage().persistent().get(&(payer, order)).unwrap_or(0)
    }

    pub fn pay(env: Env, payer: Address, order: u32, expected: Address, amount: i128) {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        assert!(expected == receiver, "Recipient changed");
        assert!(
            payer != receiver && order > 0 && amount > 0,
            "Invalid order"
        );
        let data = env.storage().persistent();
        let key = (payer.clone(), order);
        assert!(!data.has(&key), "Order already paid");
        data.set(&key, &amount);
        wallet::deposit(&env, payer, amount);
        wallet::payout(&env, &receiver, amount);
    }
}
