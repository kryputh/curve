#![no_std]
//! Donations are forwarded immediately to the creator with public cumulative donor totals and a unique donor count.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Donationbox;

#[contractimpl]
impl Donationbox {
    pub fn __constructor(env: Env, owner: Address, asset: Address) {
        wallet::initialize(&env, owner, asset);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn donors(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("donors"))
            .unwrap_or(0)
    }

    pub fn total(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("total"))
            .unwrap_or(0)
    }

    pub fn donated(env: Env, donor: Address) -> i128 {
        env.storage().persistent().get(&donor).unwrap_or(0)
    }

    pub fn donate(env: Env, donor: Address, amount: i128) {
        let state = env.storage().instance();
        let owner: Address = state.get(&symbol_short!("owner")).unwrap();
        assert!(donor != owner && amount > 0, "Invalid donation");
        let previous = Self::donated(env.clone(), donor.clone());
        if previous == 0 {
            state.set(
                &symbol_short!("donors"),
                &Self::donors(env.clone()).checked_add(1).unwrap(),
            );
        }
        state.set(
            &symbol_short!("total"),
            &Self::total(env.clone()).checked_add(amount).unwrap(),
        );
        env.storage()
            .persistent()
            .set(&donor, &previous.checked_add(amount).unwrap());
        wallet::deposit(&env, donor, amount);
        wallet::payout(&env, &owner, amount);
    }
}
