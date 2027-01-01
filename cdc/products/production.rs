#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Production;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Production {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address, capacity: u32) {
        assert!(owner != beneficiary && capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        let state = env.storage().instance();
        state.set(&symbol_short!("reviewer"), &beneficiary);
        state.set(&symbol_short!("left"), &capacity);
    }

    pub fn unprocessed(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("left"))
            .unwrap()
    }

    pub fn proposed(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("yield"))
            .unwrap_or(0)
    }

    pub fn pending(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("batch"))
            .unwrap_or(0)
    }

    pub fn approved(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("good"))
            .unwrap_or(0)
    }

    pub fn waste(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("waste"))
            .unwrap_or(0)
    }

    pub fn report(env: Env, units: u32, usable: u32) {
        admin(&env);
        assert!(Self::pending(env.clone()) == 0, "Review pending");
        assert!(units > 0 && units <= Self::unprocessed(env.clone()) && usable <= units);
        let state = env.storage().instance();
        state.set(&symbol_short!("batch"), &units);
        state.set(&symbol_short!("yield"), &usable);
    }

    pub fn review(env: Env, units: u32, usable: u32, accept: bool) {
        let state = env.storage().instance();
        let reviewer: Address = state.get(&symbol_short!("reviewer")).unwrap();
        reviewer.require_auth();
        assert!(
            units > 0
                && units == Self::pending(env.clone())
                && usable == Self::proposed(env.clone()),
            "Report mismatch"
        );
        if accept {
            let left = Self::unprocessed(env.clone()) - units;
            let good = Self::approved(env.clone()) + usable;
            let scrap = Self::waste(env.clone()) + (units - usable);
            state.set(&symbol_short!("left"), &left);
            state.set(&symbol_short!("good"), &good);
            state.set(&symbol_short!("waste"), &scrap);
        }
        state.remove(&symbol_short!("batch"));
        state.remove(&symbol_short!("yield"));
    }
}
