#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Mileage;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Mileage {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address, capacity: u32) {
        assert!(owner != beneficiary && capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        let state = env.storage().instance();
        state.set(&symbol_short!("renter"), &beneficiary);
        state.set(&symbol_short!("allowance"), &capacity);
    }

    pub fn offer(env: Env, meter: u32) {
        admin(&env);
        let state = env.storage().instance();
        assert!(!state.has(&symbol_short!("accepted")));
        state.set(&symbol_short!("start"), &meter);
    }

    pub fn opening(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("start"))
            .expect("No offer")
    }

    pub fn accept(env: Env, meter: u32) {
        let state = env.storage().instance();
        let renter: Address = state.get(&symbol_short!("renter")).unwrap();
        renter.require_auth();
        assert!(!state.has(&symbol_short!("accepted")) && Self::opening(env.clone()) == meter);
        state.set(&symbol_short!("accepted"), &true);
    }

    pub fn report(env: Env, meter: u32) {
        let state = env.storage().instance();
        let renter: Address = state.get(&symbol_short!("renter")).unwrap();
        renter.require_auth();
        assert!(state.has(&symbol_short!("accepted")) && !Self::finalized(env.clone()));
        assert!(meter >= Self::opening(env.clone()));
        state.set(&symbol_short!("end"), &meter);
    }

    pub fn closing(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("end"))
            .expect("No return")
    }

    pub fn finalized(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("final"))
    }

    pub fn confirm(env: Env, meter: u32) {
        admin(&env);
        assert!(!Self::finalized(env.clone()) && Self::closing(env.clone()) == meter);
        env.storage().instance().set(&symbol_short!("final"), &true);
    }

    pub fn distance(env: Env) -> u32 {
        assert!(Self::finalized(env.clone()));
        Self::closing(env.clone()) - Self::opening(env)
    }

    pub fn excess(env: Env) -> u32 {
        let allowance: u32 = env
            .storage()
            .instance()
            .get(&symbol_short!("allowance"))
            .unwrap();
        Self::distance(env).saturating_sub(allowance)
    }
}
