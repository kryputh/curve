#![no_std]
//! A merchant rebates a fixed amount to each buyer on the first payment reaching the cumulative purchase threshold. The triggering payment must cover the rebate.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Rebate;

#[contractimpl]
impl Rebate {
    pub fn __constructor(env: Env, owner: Address, asset: Address, amount: i128, goal: i128) {
        assert!(amount > 0, "Invalid amount");
        assert!(goal > 0, "Invalid goal");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("goal"), &goal);
        assert!(goal > amount, "Rebate exceeds qualifying spend");
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn spent(env: Env, user: Address) -> i128 {
        env.storage().persistent().get(&user).unwrap_or(0)
    }

    pub fn rewarded(env: Env, user: Address) -> bool {
        let goal: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("goal"))
            .unwrap();
        Self::spent(env, user) >= goal
    }

    pub fn pay(env: Env, buyer: Address, amount: i128) -> i128 {
        let state = env.storage().instance();
        let owner: Address = state.get(&symbol_short!("owner")).unwrap();
        assert!(amount > 0 && buyer != owner, "Invalid payment");
        let previous = Self::spent(env.clone(), buyer.clone());
        let total = previous.checked_add(amount).unwrap();
        let goal: i128 = state.get(&symbol_short!("goal")).unwrap();
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        let rebate = if previous < goal && total >= goal {
            price
        } else {
            0
        };
        assert!(amount >= rebate, "Payment below earned rebate");
        env.storage().persistent().set(&buyer, &total);
        wallet::deposit(&env, buyer.clone(), amount);
        let net = amount - rebate;
        if net > 0 {
            wallet::payout(&env, &owner, net);
        }
        if rebate > 0 {
            wallet::payout(&env, &buyer, rebate);
        }
        rebate
    }
}
