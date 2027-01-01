#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Equipment;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Equipment {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        assert!(capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("count"), &capacity);
    }

    // 0 ready, 1 offered, 2 borrowed, 3 awaiting inspection, 4 retired.
    pub fn status(env: Env, id: u32) -> u32 {
        let count: u32 = env
            .storage()
            .instance()
            .get(&symbol_short!("count"))
            .unwrap();
        assert!(id > 0 && id <= count);
        env.storage().persistent().get(&id).unwrap_or(0)
    }

    pub fn borrower(env: Env, id: u32) -> Address {
        env.storage()
            .persistent()
            .get(&(symbol_short!("borrower"), id))
            .expect("Unassigned")
    }

    pub fn offer(env: Env, id: u32, borrower: Address) {
        admin(&env);
        assert!(Self::status(env.clone(), id) == 0);
        env.storage()
            .persistent()
            .set(&(symbol_short!("borrower"), id), &borrower);
        env.storage().persistent().set(&id, &1u32);
    }

    pub fn cancel(env: Env, id: u32) {
        admin(&env);
        assert!(Self::status(env.clone(), id) == 1);
        env.storage()
            .persistent()
            .remove(&(symbol_short!("borrower"), id));
        env.storage().persistent().remove(&id);
    }

    pub fn accept(env: Env, id: u32) {
        Self::borrower(env.clone(), id).require_auth();
        assert!(Self::status(env.clone(), id) == 1);
        env.storage().persistent().set(&id, &2u32);
    }

    pub fn handback(env: Env, id: u32) {
        Self::borrower(env.clone(), id).require_auth();
        assert!(Self::status(env.clone(), id) == 2);
        env.storage().persistent().set(&id, &3u32);
    }

    pub fn inspect(env: Env, id: u32, retire: bool) {
        admin(&env);
        assert!(Self::status(env.clone(), id) == 3);
        env.storage()
            .persistent()
            .remove(&(symbol_short!("borrower"), id));
        env.storage()
            .persistent()
            .set(&id, &if retire { 4u32 } else { 0u32 });
    }
}
