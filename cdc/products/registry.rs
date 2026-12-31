#![no_std]
use soroban_sdk::{contract, contractimpl, Address, Env, String};

#[contract]
pub struct Registry;

// Enforce the same canonical spelling on chain for direct and CDC clients.
fn check(name: &String) {
    let n = name.len() as usize;
    assert!((1..=32).contains(&n), "Invalid name length");
    let mut bytes = [0u8; 32];
    name.copy_into_slice(&mut bytes[..n]);
    for (i, byte) in bytes[..n].iter().enumerate() {
        assert!(
            byte.is_ascii_lowercase() || byte.is_ascii_digit()
                || (*byte == b'-' && i > 0 && i + 1 < n),
            "Invalid name"
        );
    }
}

fn owner_of(env: &Env, name: &String) -> Address {
    check(name);
    env.storage().persistent().get(name).expect("Unregistered name")
}

#[contractimpl]
impl Registry {
    // The creator receives the initial root name with no administrative override.
    pub fn __constructor(env: Env, owner: Address) {
        env.storage().persistent().set(&String::from_str(&env, "root"), &owner);
    }

    pub fn register(env: Env, user: Address, name: String) {
        user.require_auth();
        check(&name);
        let data = env.storage().persistent();
        assert!(!data.has(&name), "Name taken");
        data.set(&name, &user);
    }

    pub fn release(env: Env, user: Address, name: String) {
        user.require_auth();
        assert!(owner_of(&env, &name) == user, "Unauthorized release");
        env.storage().persistent().remove(&name);
    }

    pub fn transfer(env: Env, holder: Address, name: String, to: Address) {
        holder.require_auth();
        assert!(owner_of(&env, &name) == holder, "Unauthorized transfer");
        assert!(to != holder && to != env.current_contract_address(), "Invalid recipient");
        env.storage().persistent().set(&name, &to);
    }

    pub fn taken(env: Env, name: String) -> bool {
        check(&name);
        env.storage().persistent().has(&name)
    }

    pub fn resolve(env: Env, name: String) -> Address {
        owner_of(&env, &name)
    }
}
