#![no_std]
//! The creator sets a minimum tip. Each tip is paid immediately to a chosen creator account and the highest single tip determines the public leader.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Tipping;

#[contractimpl]
impl Tipping {
    pub fn __constructor(env: Env, owner: Address, asset: Address, amount: i128) {
        assert!(amount > 0, "Invalid amount");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("amount"), &amount);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn leader(env: Env, creator: Address) -> Address {
        env.storage()
            .persistent()
            .get(&(symbol_short!("leader"), creator))
            .expect("No tips yet")
    }

    pub fn best(env: Env, creator: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("best"), creator))
            .unwrap_or(0)
    }

    pub fn tipped(env: Env, creator: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("total"), creator))
            .unwrap_or(0)
    }

    pub fn tip(env: Env, payer: Address, creator: Address, amount: i128) {
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        assert!(payer != creator && amount >= price, "Invalid tip");
        let data = env.storage().persistent();
        if amount > Self::best(env.clone(), creator.clone()) {
            data.set(&(symbol_short!("leader"), creator.clone()), &payer);
            data.set(&(symbol_short!("best"), creator.clone()), &amount);
        }
        let total = Self::tipped(env.clone(), creator.clone())
            .checked_add(amount)
            .unwrap();
        data.set(&(symbol_short!("total"), creator.clone()), &total);
        wallet::deposit(&env, payer, amount);
        wallet::payout(&env, &creator, amount);
    }
}
