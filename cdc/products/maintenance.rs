#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Maintenance;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Maintenance {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address, capacity: u32) {
        assert!(capacity > 0 && owner != beneficiary);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        let state = env.storage().instance();
        state.set(&symbol_short!("tech"), &beneficiary);
        state.set(&symbol_short!("interval"), &capacity);
    }

    pub fn hours(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("hours"))
            .unwrap_or(0)
    }

    pub fn intervalleft(env: Env) -> u32 {
        let state = env.storage().instance();
        let max: u32 = state.get(&symbol_short!("interval")).unwrap();
        let last: u32 = state.get(&symbol_short!("last")).unwrap_or(0);
        max - (Self::hours(env) - last)
    }

    pub fn operate(env: Env, hours: u32) {
        admin(&env);
        assert!(
            hours > 0 && hours <= Self::intervalleft(env.clone()),
            "Service required"
        );
        let meter = Self::hours(env.clone()).checked_add(hours).unwrap();
        env.storage()
            .instance()
            .set(&symbol_short!("hours"), &meter);
    }

    pub fn service(env: Env, meter: u32, reference: String) -> u32 {
        let state = env.storage().instance();
        let tech: Address = state.get(&symbol_short!("tech")).unwrap();
        tech.require_auth();
        assert!((1..=128).contains(&reference.len()));
        let last: u32 = state.get(&symbol_short!("last")).unwrap_or(0);
        assert!(
            meter > last && meter == Self::hours(env.clone()),
            "Meter mismatch"
        );
        let id = Self::services(env.clone()).checked_add(1).unwrap();
        state.set(&symbol_short!("last"), &meter);
        state.set(&symbol_short!("services"), &id);
        env.storage().persistent().set(&id, &reference);
        id
    }

    pub fn services(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("services"))
            .unwrap_or(0)
    }

    pub fn record(env: Env, id: u32) -> String {
        env.storage()
            .persistent()
            .get(&id)
            .expect("Unknown service")
    }
}
