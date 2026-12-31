#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, symbol_short, Address, Env, String};

#[contract]
pub struct Credentials;

#[contracttype]
#[derive(Clone)]
pub struct Certificate {
    pub holder: Address,
    pub reference: String,
    pub expires: u64,
    pub revoked: bool,
}

fn authorize(env: &Env) {
    let owner: Address = env.storage().instance().get(&symbol_short!("owner")).unwrap();
    owner.require_auth();
}

fn certificate(env: &Env, id: u32) -> Certificate {
    env.storage().persistent().get(&id).expect("Unknown certificate")
}

#[contractimpl]
impl Credentials {
    pub fn __constructor(env: Env, owner: Address, duration: u64) {
        assert!(duration > 0, "Invalid duration");
        let config = env.storage().instance();
        config.set(&symbol_short!("owner"), &owner);
        config.set(&symbol_short!("duration"), &duration);
    }

    // References are public. Use an opaque identifier without personal data.
    pub fn issue(env: Env, user: Address, reference: String) -> u32 {
        authorize(&env);
        assert!((1..=128).contains(&reference.len()), "Invalid reference");
        let config = env.storage().instance();
        let duration: u64 = config.get(&symbol_short!("duration")).unwrap();
        let expires = env.ledger().timestamp().checked_add(duration).expect("Invalid expiry");
        let last: u32 = config.get(&symbol_short!("last")).unwrap_or(0);
        let id = last.checked_add(1).expect("No certificate IDs left");
        config.set(&symbol_short!("last"), &id);
        env.storage().persistent().set(&id, &Certificate {
            holder: user, reference, expires, revoked: false,
        });
        id
    }

    pub fn revoke(env: Env, id: u32) {
        authorize(&env);
        let mut entry = certificate(&env, id);
        assert!(!entry.revoked, "Already revoked");
        entry.revoked = true;
        env.storage().persistent().set(&id, &entry);
    }

    pub fn valid(env: Env, id: u32) -> bool {
        let Some(entry) = env.storage().persistent().get::<_, Certificate>(&id) else {
            return false;
        };
        !entry.revoked && env.ledger().timestamp() < entry.expires
    }

    pub fn holder(env: Env, id: u32) -> Address {
        certificate(&env, id).holder
    }

    pub fn reference(env: Env, id: u32) -> String {
        certificate(&env, id).reference
    }

    pub fn expires(env: Env, id: u32) -> u64 {
        certificate(&env, id).expires
    }
}
