#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Roles;

fn authorize(env: &Env) {
    let owner: Address = env.storage().instance().get(&symbol_short!("owner")).unwrap();
    owner.require_auth();
}

// Keep the two values separate so neither role labels nor address encodings
// can change the boundary between the fields.
fn key(user: Address, role: String) -> (Address, String) {
    assert!((1..=32).contains(&role.len()), "Invalid role length");
    (user, role)
}

#[contractimpl]
impl Roles {
    pub fn __constructor(env: Env, owner: Address) {
        env.storage().instance().set(&symbol_short!("owner"), &owner);
    }

    pub fn grant(env: Env, user: Address, role: String) {
        authorize(&env);
        let data = env.storage().persistent();
        let entry = key(user, role);
        assert!(!data.has(&entry), "Already assigned");
        data.set(&entry, &true);
    }

    pub fn revoke(env: Env, user: Address, role: String) {
        authorize(&env);
        let data = env.storage().persistent();
        let entry = key(user, role);
        assert!(data.has(&entry), "Missing assignment");
        data.remove(&entry);
    }

    pub fn has(env: Env, user: Address, role: String) -> bool {
        env.storage().persistent().has(&key(user, role))
    }
}
