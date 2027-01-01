#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Inspection;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Inspection {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address, capacity: u32) {
        assert!(owner != beneficiary && capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        let state = env.storage().instance();
        state.set(&symbol_short!("inspector"), &beneficiary);
        state.set(&symbol_short!("samples"), &capacity);
    }

    pub fn configure(env: Env, tolerated: u32) {
        admin(&env);
        let state = env.storage().instance();
        let samples: u32 = state.get(&symbol_short!("samples")).unwrap();
        assert!(tolerated < samples && !state.has(&symbol_short!("limit")));
        state.set(&symbol_short!("limit"), &tolerated);
    }

    pub fn inspected(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("count"))
            .unwrap_or(0)
    }

    pub fn faults(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("faults"))
            .unwrap_or(0)
    }

    pub fn tested(env: Env, serial: String) -> bool {
        env.storage().persistent().has(&serial)
    }

    pub fn outcome(env: Env, serial: String) -> bool {
        env.storage()
            .persistent()
            .get(&serial)
            .expect("Sample not tested")
    }

    pub fn inspect(env: Env, serial: String, good: bool) {
        let state = env.storage().instance();
        let inspector: Address = state.get(&symbol_short!("inspector")).unwrap();
        inspector.require_auth();
        assert!(state.has(&symbol_short!("limit")));
        let samples: u32 = state.get(&symbol_short!("samples")).unwrap();
        let count = Self::inspected(env.clone());
        assert!(count < samples && (1..=96).contains(&serial.len()));
        assert!(
            !Self::tested(env.clone(), serial.clone()),
            "Repeated sample"
        );
        env.storage().persistent().set(&serial, &good);
        state.set(&symbol_short!("count"), &(count + 1));
        if !good {
            let faults = Self::faults(env.clone()) + 1;
            state.set(&symbol_short!("faults"), &faults);
        }
    }

    pub fn passed(env: Env) -> bool {
        let state = env.storage().instance();
        let samples: u32 = state.get(&symbol_short!("samples")).unwrap();
        let limit: u32 = state
            .get(&symbol_short!("limit"))
            .expect("Missing threshold");
        assert!(
            Self::inspected(env.clone()) == samples,
            "Incomplete inspection"
        );
        Self::faults(env) <= limit
    }
}
