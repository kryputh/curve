#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Stockroom;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

fn adjust(env: &Env, sku: &String, bin: u32, add: bool, units: u32) {
    assert!((1..=64).contains(&sku.len()) && units > 0);
    let key = (sku.clone(), bin);
    let data = env.storage().persistent();
    let before: u32 = data.get(&key).unwrap_or(0);
    let after = if add {
        before.checked_add(units)
    } else {
        before.checked_sub(units)
    };
    data.set(&key, &after.expect("Invalid quantity"));
}

#[contractimpl]
impl Stockroom {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address) {
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("operator"), &beneficiary);
    }

    pub fn quantity(env: Env, sku: String, bin: u32) -> u32 {
        assert!(bin > 0);
        env.storage().persistent().get(&(sku, bin)).unwrap_or(0)
    }

    // Reserve bin zero for the SKU total.
    pub fn total(env: Env, sku: String) -> u32 {
        env.storage().persistent().get(&(sku, 0u32)).unwrap_or(0)
    }

    pub fn reconcile(env: Env, sku: String, bin: u32, arrival: bool, units: u32) {
        admin(&env);
        assert!(bin > 0);
        adjust(&env, &sku, bin, arrival, units);
        adjust(&env, &sku, 0, arrival, units);
    }

    pub fn relocate(env: Env, sku: String, source: u32, destination: u32, units: u32) {
        let operator: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("operator"))
            .unwrap();
        operator.require_auth();
        assert!(source > 0 && destination > 0 && source != destination);
        adjust(&env, &sku, source, false, units);
        adjust(&env, &sku, destination, true, units);
    }
}
