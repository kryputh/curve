#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Collection;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Collection {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        assert!(capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("cap"), &capacity);
    }

    pub fn minted(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("count"))
            .unwrap_or(0)
    }

    pub fn mint(env: Env, to: Address, reference: String) -> u32 {
        admin(&env);
        let state = env.storage().instance();
        let cap: u32 = state.get(&symbol_short!("cap")).unwrap();
        let id = Self::minted(env.clone()).checked_add(1).unwrap();
        assert!(id <= cap && to != env.current_contract_address());
        assert!((1..=192).contains(&reference.len()));
        state.set(&symbol_short!("count"), &id);
        let data = env.storage().persistent();
        data.set(&(symbol_short!("holder"), id), &to);
        data.set(&(symbol_short!("metadata"), id), &reference);
        id
    }

    pub fn holder(env: Env, id: u32) -> Address {
        env.storage()
            .persistent()
            .get(&(symbol_short!("holder"), id))
            .expect("No active serial")
    }

    pub fn metadata(env: Env, id: u32) -> String {
        env.storage()
            .persistent()
            .get(&(symbol_short!("metadata"), id))
            .expect("Unknown serial")
    }

    pub fn transfer(env: Env, id: u32, to: Address) {
        let holder = Self::holder(env.clone(), id);
        holder.require_auth();
        assert!(to != holder && to != env.current_contract_address());
        env.storage()
            .persistent()
            .set(&(symbol_short!("holder"), id), &to);
    }

    pub fn burn(env: Env, id: u32) {
        Self::holder(env.clone(), id).require_auth();
        env.storage()
            .persistent()
            .remove(&(symbol_short!("holder"), id));
    }

    pub fn burned(env: Env, id: u32) -> bool {
        let data = env.storage().persistent();
        data.has(&(symbol_short!("metadata"), id)) && !data.has(&(symbol_short!("holder"), id))
    }
}
