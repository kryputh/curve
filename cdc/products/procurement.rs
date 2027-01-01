#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Procurement;

#[contractimpl]
impl Procurement {
    pub fn __constructor(env: Env, owner: Address, capacity: u32, duration: u64) {
        assert!(capacity > 0 && duration > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        let state = env.storage().instance();
        state.set(&symbol_short!("price"), &capacity);
        let close = env.ledger().timestamp().checked_add(duration).unwrap();
        state.set(&symbol_short!("closes"), &close);
    }

    pub fn price(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("price"))
            .unwrap()
    }

    pub fn supplier(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("supplier"))
            .expect("No bids")
    }

    pub fn closes(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("closes"))
            .unwrap()
    }

    pub fn quote(env: Env, bidder: Address, price: u32) {
        bidder.require_auth();
        let state = env.storage().instance();
        let buyer: Address = state.get(&symbol_short!("owner")).unwrap();
        assert!(bidder != buyer && env.ledger().timestamp() < Self::closes(env.clone()));
        let best = Self::price(env.clone());
        assert!(
            price > 0
                && (price < best || (price == best && !state.has(&symbol_short!("supplier"))))
        );
        state.set(&symbol_short!("supplier"), &bidder);
        state.set(&symbol_short!("price"), &price);
    }

    pub fn awarded(env: Env) -> bool {
        env.ledger().timestamp() >= Self::closes(env.clone())
            && env.storage().instance().has(&symbol_short!("supplier"))
    }
}
