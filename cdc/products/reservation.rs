#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Reservation;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

fn validate(env: &Env, slot: u32) {
    let capacity: u32 = env
        .storage()
        .instance()
        .get(&symbol_short!("slots"))
        .unwrap();
    assert!(slot > 0 && slot <= capacity, "Invalid slot");
}

#[contractimpl]
impl Reservation {
    pub fn __constructor(env: Env, owner: Address, capacity: u32, duration: u64) {
        assert!(duration > 0 && capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("slots"), &capacity);
        env.storage()
            .instance()
            .set(&symbol_short!("duration"), &duration);
    }

    pub fn confirmed(env: Env, slot: u32) -> bool {
        validate(&env, slot);
        env.storage()
            .persistent()
            .has(&(symbol_short!("confirmed"), slot))
    }

    pub fn expires(env: Env, slot: u32) -> u64 {
        validate(&env, slot);
        env.storage()
            .persistent()
            .get(&(symbol_short!("deadline"), slot))
            .unwrap_or(0)
    }

    pub fn available(env: Env, slot: u32) -> bool {
        !Self::confirmed(env.clone(), slot) && env.ledger().timestamp() >= Self::expires(env, slot)
    }

    pub fn holder(env: Env, slot: u32) -> Address {
        assert!(!Self::available(env.clone(), slot), "No reservation");
        env.storage().persistent().get(&slot).unwrap()
    }

    pub fn hold(env: Env, user: Address, slot: u32) {
        user.require_auth();
        assert!(Self::available(env.clone(), slot), "Already held");
        let duration: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let end = env.ledger().timestamp().checked_add(duration).unwrap();
        env.storage().persistent().set(&slot, &user);
        env.storage()
            .persistent()
            .set(&(symbol_short!("deadline"), slot), &end);
    }

    pub fn cancel(env: Env, user: Address, slot: u32) {
        user.require_auth();
        assert!(!Self::confirmed(env.clone(), slot));
        assert!(Self::holder(env.clone(), slot) == user);
        env.storage().persistent().remove(&slot);
        env.storage()
            .persistent()
            .remove(&(symbol_short!("deadline"), slot));
    }

    pub fn confirm(env: Env, slot: u32, user: Address) {
        admin(&env);
        assert!(!Self::confirmed(env.clone(), slot));
        assert!(Self::holder(env.clone(), slot) == user);
        env.storage()
            .persistent()
            .set(&(symbol_short!("confirmed"), slot), &true);
    }
}
