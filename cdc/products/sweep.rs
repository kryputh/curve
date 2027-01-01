#![no_std]
//! Any caller can forward excess funds to a fixed beneficiary. The owner can withdraw only the retained float.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Sweep;

#[contractimpl]
impl Sweep {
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

    pub fn deposit(env: Env, from: Address, amount: i128) {
        wallet::deposit(&env, from, amount);
    }

    pub fn excess(env: Env) -> i128 {
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        (wallet::balance(&env) - price).max(0)
    }

    pub fn forward(env: Env) -> i128 {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        let value = Self::excess(env.clone());
        wallet::payout(&env, &receiver, value);
        value
    }

    pub fn withdraw(env: Env, amount: i128) {
        let owner = wallet::authorize_owner(&env);
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        assert!(amount <= price, "Cannot withdraw above the float");
        if wallet::balance(&env) > price {
            Self::forward(env.clone());
        }
        wallet::payout(&env, &owner, amount);
    }
}
