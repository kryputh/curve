#![no_std]
//! One sale record is awarded to the first buyer accepting a falling price. The price descends from goal to amount over duration and remains at the floor.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Dutchsale;

#[contractimpl]
impl Dutchsale {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        goal: i128,
        amount: i128,
        duration: u64,
    ) {
        assert!(goal > 0, "Invalid goal");
        assert!(amount > 0, "Invalid amount");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("goal"), &goal);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("duration"), &duration);
        assert!(goal > amount, "Invalid floor");
        state.set(&symbol_short!("start"), &env.ledger().timestamp());
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn price(env: Env) -> i128 {
        let state = env.storage().instance();
        if let Some(value) = state.get(&symbol_short!("sale")) {
            return value;
        }
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        let high: i128 = state.get(&symbol_short!("goal")).unwrap();
        let start: u64 = state.get(&symbol_short!("start")).unwrap();
        let delta = high - price;
        let elapsed = i128::from((env.ledger().timestamp() - start).min(period));
        let d = i128::from(period);
        high - ((delta / d) * elapsed + ((delta % d) * elapsed) / d)
    }

    pub fn sold(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("sale"))
    }

    pub fn buyer(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("buyer"))
            .expect("Unsold")
    }

    pub fn buy(env: Env, buyer: Address, maximum: i128) -> i128 {
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        assert!(
            !Self::sold(env.clone()) && buyer != owner,
            "Sale unavailable"
        );
        let charge = Self::price(env.clone());
        assert!(charge <= maximum, "Price above limit");
        let state = env.storage().instance();
        state.set(&symbol_short!("sale"), &charge);
        state.set(&symbol_short!("buyer"), &buyer);
        wallet::deposit(&env, buyer, charge);
        wallet::payout(&env, &owner, charge);
        charge
    }
}
