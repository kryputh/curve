#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Checkpoint;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Checkpoint {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        assert!(capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("stops"), &capacity);
    }

    pub fn progress(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("progress"))
            .unwrap_or(0)
    }

    pub fn assign(env: Env, position: u32, signer: Address) {
        admin(&env);
        let stops: u32 = env
            .storage()
            .instance()
            .get(&symbol_short!("stops"))
            .unwrap();
        assert!(Self::progress(env.clone()) == 0, "Route is sealed");
        let state = env.storage().instance();
        let count: u32 = state.get(&symbol_short!("assigned")).unwrap_or(0);
        assert!(position > 0 && position <= stops);
        let data = env.storage().persistent();
        if !data.has(&(symbol_short!("signer"), position)) {
            state.set(&symbol_short!("assigned"), &(count + 1));
        }
        data.set(&(symbol_short!("signer"), position), &signer);
    }

    pub fn stamp(env: Env, position: u32, reference: String) {
        let state = env.storage().instance();
        let stops: u32 = state.get(&symbol_short!("stops")).unwrap();
        let assigned: u32 = state.get(&symbol_short!("assigned")).unwrap_or(0);
        assert!(assigned == stops, "Incomplete route");
        assert!((1..=128).contains(&reference.len()));
        assert!(position == Self::progress(env.clone()).checked_add(1).unwrap());
        let data = env.storage().persistent();
        let signer: Address = data
            .get(&(symbol_short!("signer"), position))
            .expect("Unknown stop");
        signer.require_auth();
        data.set(&(symbol_short!("receipt"), position), &reference);
        data.set(
            &(symbol_short!("time"), position),
            &env.ledger().timestamp(),
        );
        state.set(&symbol_short!("progress"), &position);
    }

    pub fn receipt(env: Env, position: u32) -> String {
        env.storage()
            .persistent()
            .get(&(symbol_short!("receipt"), position))
            .expect("No stamp")
    }

    pub fn timestamp(env: Env, position: u32) -> u64 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("time"), position))
            .expect("No stamp")
    }
}
