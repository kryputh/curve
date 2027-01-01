#![no_std]
//! A delegate can draw a periodic allowance to their own address until the owner revokes access or withdraws funds.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Allowancewallet;

#[contractimpl]
impl Allowancewallet {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        amount: i128,
        duration: u64,
    ) {
        assert!(
            beneficiary != owner
                && beneficiary != asset
                && beneficiary != env.current_contract_address(),
            "Invalid beneficiary"
        );
        assert!(amount > 0, "Invalid amount");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("receiver"), &beneficiary);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("duration"), &duration);
        state.set(&symbol_short!("start"), &env.ledger().timestamp());
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn deposit(env: Env, from: Address, amount: i128) {
        wallet::deposit(&env, from, amount);
    }

    pub fn revoked(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&symbol_short!("revoked"))
            .unwrap_or(false)
    }

    pub fn revoke(env: Env) {
        wallet::authorize_owner(&env);
        env.storage()
            .instance()
            .set(&symbol_short!("revoked"), &true);
    }

    pub fn remaining(env: Env) -> i128 {
        if Self::revoked(env.clone()) {
            return 0;
        }
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        let state = env.storage().instance();
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let start: u64 = state.get(&symbol_short!("start")).unwrap();
        let current = (env.ledger().timestamp() - start) / period;
        let previous: Option<u64> = state.get(&symbol_short!("cycle"));
        if previous == Some(current) {
            state.get(&symbol_short!("left")).unwrap()
        } else {
            price
        }
    }

    pub fn draw(env: Env, amount: i128) {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        let left = Self::remaining(env.clone());
        assert!(amount > 0 && amount <= left, "Over allowance");
        let state = env.storage().instance();
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let start: u64 = state.get(&symbol_short!("start")).unwrap();
        state.set(
            &symbol_short!("cycle"),
            &((env.ledger().timestamp() - start) / period),
        );
        state.set(&symbol_short!("left"), &(left - amount));
        wallet::payout(&env, &receiver, amount);
    }

    pub fn withdraw(env: Env, amount: i128) {
        let owner = wallet::authorize_owner(&env);
        wallet::payout(&env, &owner, amount);
    }
}
