#![no_std]
//! A creator earns a fixed royalty on each paid resale of a single ownership record. The current owner posts or cancels a listing.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Royalty;

#[contractimpl]
impl Royalty {
    pub fn __constructor(env: Env, owner: Address, asset: Address, amount: i128) {
        assert!(amount > 0, "Invalid amount");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("amount"), &amount);
        let creator: Address = state.get(&symbol_short!("owner")).unwrap();
        state.set(&symbol_short!("holder"), &creator);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn holder(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("holder"))
            .unwrap()
    }

    pub fn price(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("asking"))
            .unwrap_or(0)
    }

    pub fn sales(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("sales"))
            .unwrap_or(0)
    }

    pub fn list(env: Env, amount: i128) {
        Self::holder(env.clone()).require_auth();
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        assert!(amount > price, "Below royalty");
        env.storage()
            .instance()
            .set(&symbol_short!("asking"), &amount);
    }

    pub fn cancel(env: Env) {
        Self::holder(env.clone()).require_auth();
        env.storage().instance().remove(&symbol_short!("asking"));
    }

    pub fn buy(env: Env, buyer: Address, seller: Address, amount: i128) {
        let state = env.storage().instance();
        let creator: Address = state.get(&symbol_short!("owner")).unwrap();
        assert!(
            Self::holder(env.clone()) == seller && buyer != seller,
            "Invalid parties"
        );
        assert!(
            amount > 0 && amount == Self::price(env.clone()),
            "Price changed"
        );
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        state.set(&symbol_short!("holder"), &buyer);
        state.remove(&symbol_short!("asking"));
        state.set(
            &symbol_short!("sales"),
            &Self::sales(env.clone()).checked_add(1).unwrap(),
        );
        wallet::deposit(&env, buyer, amount);
        if creator == seller {
            wallet::payout(&env, &seller, amount);
        } else {
            wallet::payout(&env, &seller, amount - price);
            wallet::payout(&env, &creator, price);
        }
    }
}
