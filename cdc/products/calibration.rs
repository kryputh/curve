#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Calibration;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Calibration {
    pub fn __constructor(env: Env, owner: Address, capacity: u32, duration: u64) {
        assert!(duration > 0 && capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        let state = env.storage().instance();
        state.set(&symbol_short!("tolerance"), &capacity);
        state.set(&symbol_short!("duration"), &duration);
    }

    pub fn attempts(env: Env, serial: String) -> u32 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("count"), serial))
            .unwrap_or(0)
    }

    pub fn error(env: Env, serial: String, attempt: u32) -> u32 {
        env.storage()
            .persistent()
            .get(&(serial, attempt))
            .expect("Unknown attempt")
    }

    pub fn expires(env: Env, serial: String) -> u64 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("expires"), serial))
            .unwrap_or(0)
    }

    pub fn valid(env: Env, serial: String) -> bool {
        env.ledger().timestamp() < Self::expires(env, serial)
    }

    pub fn calibrate(env: Env, serial: String, expected: u32, measured: u32) -> bool {
        admin(&env);
        assert!((1..=96).contains(&serial.len()));
        let state = env.storage().instance();
        let limit: u32 = state.get(&symbol_short!("tolerance")).unwrap();
        let period: u64 = state.get(&symbol_short!("duration")).unwrap();
        let attempt = Self::attempts(env.clone(), serial.clone())
            .checked_add(1)
            .unwrap();
        let delta = expected.abs_diff(measured);
        let expiry = if delta <= limit {
            env.ledger().timestamp().checked_add(period).unwrap()
        } else {
            0u64
        };
        let data = env.storage().persistent();
        data.set(&(symbol_short!("count"), serial.clone()), &attempt);
        data.set(&(symbol_short!("expires"), serial.clone()), &expiry);
        data.set(&(serial, attempt), &delta);
        delta <= limit
    }
}
