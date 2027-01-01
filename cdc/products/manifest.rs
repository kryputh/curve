#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Manifest;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Manifest {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address) {
        assert!(owner != beneficiary);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("receiver"), &beneficiary);
    }

    pub fn status(env: Env, reference: String) -> u32 {
        env.storage().persistent().get(&reference).unwrap_or(0)
    }

    pub fn loaded(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("loaded"))
            .unwrap_or(0)
    }

    pub fn unloaded(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("unloaded"))
            .unwrap_or(0)
    }

    pub fn sealed(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("sealed"))
    }

    pub fn complete(env: Env) -> bool {
        Self::sealed(env.clone()) && Self::loaded(env.clone()) == Self::unloaded(env)
    }

    pub fn load(env: Env, reference: String) {
        admin(&env);
        assert!(!Self::sealed(env.clone()) && (1..=128).contains(&reference.len()));
        assert!(
            !env.storage().persistent().has(&reference),
            "Duplicate item"
        );
        let next = Self::loaded(env.clone()).checked_add(1).unwrap();
        env.storage().persistent().set(&reference, &1u32);
        env.storage()
            .instance()
            .set(&symbol_short!("loaded"), &next);
    }

    pub fn seal(env: Env) {
        admin(&env);
        assert!(!Self::sealed(env.clone()) && Self::loaded(env.clone()) > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("sealed"), &true);
    }

    pub fn unload(env: Env, reference: String) {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        assert!(Self::sealed(env.clone()) && Self::status(env.clone(), reference.clone()) == 1);
        let next = Self::unloaded(env.clone()).checked_add(1).unwrap();
        env.storage().persistent().set(&reference, &2u32);
        env.storage()
            .instance()
            .set(&symbol_short!("unloaded"), &next);
    }
}
