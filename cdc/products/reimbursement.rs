#![no_std]
//! The employee files numbered claims below a per-claim cap. An employer approval pays the employee atomically. Rejected or settled identifiers cannot be reused.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Reimbursement;

#[contractimpl]
impl Reimbursement {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        amount: i128,
    ) {
        assert!(
            beneficiary != owner
                && beneficiary != asset
                && beneficiary != env.current_contract_address(),
            "Invalid beneficiary"
        );
        assert!(amount > 0, "Invalid amount");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("receiver"), &beneficiary);
        state.set(&symbol_short!("amount"), &amount);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn status(env: Env, receipt: u32) -> u32 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("state"), receipt))
            .unwrap_or(0)
    }

    pub fn cost(env: Env, receipt: u32) -> i128 {
        env.storage()
            .persistent()
            .get(&receipt)
            .expect("Unknown receipt")
    }

    pub fn file(env: Env, receipt: u32, amount: i128) {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        assert!(
            receipt > 0 && amount > 0 && amount <= price,
            "Invalid expense"
        );
        assert!(Self::status(env.clone(), receipt) == 0, "Duplicate receipt");
        let data = env.storage().persistent();
        data.set(&receipt, &amount);
        data.set(&(symbol_short!("state"), receipt), &1u32);
    }

    pub fn reject(env: Env, receipt: u32) {
        wallet::authorize_owner(&env);
        assert!(Self::status(env.clone(), receipt) == 1, "Not pending");
        env.storage()
            .persistent()
            .set(&(symbol_short!("state"), receipt), &2u32);
    }

    pub fn approve(env: Env, receipt: u32) {
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        assert!(Self::status(env.clone(), receipt) == 1, "Not pending");
        let amount = Self::cost(env.clone(), receipt);
        env.storage()
            .persistent()
            .set(&(symbol_short!("state"), receipt), &3u32);
        wallet::deposit(&env, owner, amount);
        wallet::payout(&env, &receiver, amount);
    }
}
