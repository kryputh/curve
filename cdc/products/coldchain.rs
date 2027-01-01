#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Coldchain;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Coldchain {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address, capacity: u32) {
        assert!(capacity > 0 && owner != beneficiary);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        let state = env.storage().instance();
        state.set(&symbol_short!("sensor"), &beneficiary);
        state.set(&symbol_short!("limit"), &capacity);
    }

    pub fn report(env: Env, reading: u32) {
        let state = env.storage().instance();
        let sensor: Address = state.get(&symbol_short!("sensor")).unwrap();
        sensor.require_auth();
        assert!(reading > 0 && !Self::sealed(env.clone()));
        let limit: u32 = state.get(&symbol_short!("limit")).unwrap();
        let peak = Self::peak(env.clone()).max(reading);
        let count = Self::samples(env.clone()).checked_add(1).unwrap();
        state.set(&symbol_short!("peak"), &peak);
        state.set(&symbol_short!("samples"), &count);
        if reading > limit && !Self::breached(env.clone()) {
            state.set(&symbol_short!("first"), &env.ledger().timestamp());
        }
    }

    pub fn peak(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("peak"))
            .unwrap_or(0)
    }

    pub fn samples(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("samples"))
            .unwrap_or(0)
    }

    pub fn breached(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("first"))
    }

    pub fn firstbreach(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("first"))
            .expect("No breach")
    }

    pub fn sealed(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("sealed"))
    }

    pub fn finish(env: Env) {
        admin(&env);
        assert!(Self::samples(env.clone()) > 0 && !Self::sealed(env.clone()));
        env.storage()
            .instance()
            .set(&symbol_short!("sealed"), &true);
    }
}
