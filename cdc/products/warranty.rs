#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Warranty;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Warranty {
    pub fn __constructor(env: Env, owner: Address, capacity: u32, duration: u64) {
        assert!(duration > 0 && capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        let state = env.storage().instance();
        state.set(&symbol_short!("limit"), &capacity);
        state.set(&symbol_short!("period"), &duration);
    }

    pub fn register(env: Env, serial: String, holder: Address) {
        admin(&env);
        assert!((1..=96).contains(&serial.len()));
        let data = env.storage().persistent();
        assert!(!data.has(&serial), "Already covered");
        let state = env.storage().instance();
        let period: u64 = state.get(&symbol_short!("period")).unwrap();
        let limit: u32 = state.get(&symbol_short!("limit")).unwrap();
        let end = env.ledger().timestamp().checked_add(period).unwrap();
        data.set(&serial, &holder);
        data.set(&(symbol_short!("left"), serial.clone()), &limit);
        data.set(&(symbol_short!("expires"), serial), &end);
    }

    pub fn expires(env: Env, serial: String) -> u64 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("expires"), serial))
            .expect("Unknown serial")
    }

    pub fn remaining(env: Env, serial: String) -> u32 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("left"), serial))
            .unwrap_or(0)
    }

    pub fn covered(env: Env, serial: String) -> bool {
        Self::remaining(env.clone(), serial.clone()) > 0
            && env.ledger().timestamp() < Self::expires(env, serial)
    }

    pub fn pending(env: Env, serial: String) -> bool {
        env.storage()
            .persistent()
            .has(&(symbol_short!("claim"), serial))
    }

    pub fn reference(env: Env, serial: String) -> String {
        env.storage()
            .persistent()
            .get(&(symbol_short!("claim"), serial))
            .expect("No claim")
    }

    pub fn file(env: Env, serial: String, reference: String) {
        let data = env.storage().persistent();
        let holder: Address = data.get(&serial).expect("Unknown serial");
        holder.require_auth();
        assert!((1..=128).contains(&reference.len()));
        assert!(
            Self::covered(env.clone(), serial.clone())
                && !Self::pending(env.clone(), serial.clone())
        );
        data.set(&(symbol_short!("claim"), serial), &reference);
    }

    pub fn resolve(env: Env, serial: String, reference: String, repaired: bool) {
        admin(&env);
        assert!(
            Self::reference(env.clone(), serial.clone()) == reference,
            "Wrong claim"
        );
        let data = env.storage().persistent();
        if repaired {
            let left = Self::remaining(env.clone(), serial.clone())
                .checked_sub(1)
                .unwrap();
            data.set(&(symbol_short!("left"), serial.clone()), &left);
        }
        data.remove(&(symbol_short!("claim"), serial));
    }
}
