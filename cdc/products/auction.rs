#![no_std]
//! An ascending auction sells one winner record. Outbid participants can withdraw their full losing bids. Settlement pays the creator after the deadline.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Auction;

#[contractimpl]
impl Auction {
    pub fn __constructor(env: Env, owner: Address, asset: Address, amount: i128, duration: u64) {
        assert!(amount > 0, "Invalid amount");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("duration"), &duration);
        state.set(
            &symbol_short!("ends"),
            &env.ledger().timestamp().checked_add(duration).unwrap(),
        );
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn ends(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("ends"))
            .unwrap()
    }

    pub fn highest(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("high"))
            .unwrap_or(0)
    }

    pub fn leader(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("leader"))
            .expect("No bids")
    }

    pub fn settled(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("settled"))
    }

    pub fn credit(env: Env, user: Address) -> i128 {
        env.storage().persistent().get(&user).unwrap_or(0)
    }

    pub fn bid(env: Env, bidder: Address, amount: i128) {
        let state = env.storage().instance();
        let owner: Address = state.get(&symbol_short!("owner")).unwrap();
        assert!(
            bidder != owner && env.ledger().timestamp() < Self::ends(env.clone()),
            "Ineligible bid"
        );
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        let last = Self::highest(env.clone());
        assert!(amount >= price && amount > last, "Bid too low");
        if last > 0 {
            let previous = Self::leader(env.clone());
            assert!(previous != bidder, "Already winning");
            let due = Self::credit(env.clone(), previous.clone())
                .checked_add(last)
                .unwrap();
            env.storage().persistent().set(&previous, &due);
        }
        state.set(&symbol_short!("leader"), &bidder);
        state.set(&symbol_short!("high"), &amount);
        wallet::deposit(&env, bidder, amount);
    }

    pub fn refund(env: Env, bidder: Address) {
        bidder.require_auth();
        let credit = Self::credit(env.clone(), bidder.clone());
        env.storage().persistent().remove(&bidder);
        wallet::payout(&env, &bidder, credit);
    }

    pub fn settle(env: Env) {
        assert!(
            env.ledger().timestamp() >= Self::ends(env.clone()) && !Self::settled(env.clone()),
            "Not ready"
        );
        let state = env.storage().instance();
        let owner: Address = state.get(&symbol_short!("owner")).unwrap();
        state.set(&symbol_short!("settled"), &true);
        let high = Self::highest(env.clone());
        if high > 0 {
            wallet::payout(&env, &owner, high);
        }
    }
}
