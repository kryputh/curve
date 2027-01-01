#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Bundle;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Bundle {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        assert!((1..=16).contains(&capacity));
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("parts"), &capacity);
    }

    pub fn define(env: Env, part: u32, quantity: u32) {
        admin(&env);
        let parts: u32 = env
            .storage()
            .instance()
            .get(&symbol_short!("parts"))
            .unwrap();
        assert!(part > 0 && part <= parts && quantity > 0);
        let key = (symbol_short!("recipe"), part);
        assert!(!env.storage().instance().has(&key), "Recipe fixed");
        env.storage().instance().set(&key, &quantity);
    }

    pub fn required(env: Env, part: u32) -> u32 {
        env.storage()
            .instance()
            .get(&(symbol_short!("recipe"), part))
            .expect("Unknown part")
    }

    pub fn remaining(env: Env, part: u32) -> u32 {
        env.storage()
            .instance()
            .get(&(symbol_short!("stock"), part))
            .unwrap_or(0)
    }

    pub fn packed(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("packed"))
            .unwrap_or(0)
    }

    pub fn restock(env: Env, part: u32, quantity: u32) {
        admin(&env);
        assert!(quantity > 0);
        let unit = Self::required(env.clone(), part);
        let reserved = Self::packed(env.clone()).checked_mul(unit).unwrap();
        let after = Self::remaining(env.clone(), part)
            .checked_add(quantity)
            .unwrap();
        assert!(after.checked_add(reserved).is_some(), "Capacity overflow");
        env.storage()
            .instance()
            .set(&(symbol_short!("stock"), part), &after);
    }

    pub fn assemble(env: Env, quantity: u32) {
        admin(&env);
        convert(&env, quantity, true);
    }

    pub fn unpack(env: Env, quantity: u32) {
        admin(&env);
        convert(&env, quantity, false);
    }
}

fn convert(env: &Env, quantity: u32, packing: bool) {
    assert!(quantity > 0);
    let state = env.storage().instance();
    let before = Bundle::packed(env.clone());
    let after = if packing {
        before.checked_add(quantity)
    } else {
        before.checked_sub(quantity)
    };
    state.set(&symbol_short!("packed"), &after.expect("Invalid quantity"));
    let parts: u32 = state.get(&symbol_short!("parts")).unwrap();
    for part in 1..=parts {
        let needed = Bundle::required(env.clone(), part)
            .checked_mul(quantity)
            .unwrap();
        let stock = Bundle::remaining(env.clone(), part);
        let left = if packing {
            stock.checked_sub(needed)
        } else {
            stock.checked_add(needed)
        };
        state.set(
            &(symbol_short!("stock"), part),
            &left.expect("Insufficient stock"),
        );
    }
}
