#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Shipment;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Shipment {
    pub fn __constructor(env: Env, owner: Address) {
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
    }

    pub fn dispatch(env: Env, carrier: Address, recipient: Address) -> u32 {
        admin(&env);
        assert!(
            carrier != recipient,
            "Separate carrier and recipient required"
        );
        let state = env.storage().instance();
        let next = state
            .get(&symbol_short!("count"))
            .unwrap_or(0u32)
            .checked_add(1)
            .unwrap();
        state.set(&symbol_short!("count"), &next);
        let records = env.storage().persistent();
        records.set(&(symbol_short!("carrier"), next), &carrier);
        records.set(&(symbol_short!("recipient"), next), &recipient);
        records.set(&(symbol_short!("state"), next), &1u32);
        next
    }

    pub fn status(env: Env, id: u32) -> u32 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("state"), id))
            .expect("Unknown shipment")
    }

    pub fn carrier(env: Env, id: u32) -> Address {
        env.storage()
            .persistent()
            .get(&(symbol_short!("carrier"), id))
            .expect("Unknown shipment")
    }

    pub fn recipient(env: Env, id: u32) -> Address {
        env.storage()
            .persistent()
            .get(&(symbol_short!("recipient"), id))
            .expect("Unknown shipment")
    }

    pub fn pickup(env: Env, id: u32) {
        Self::carrier(env.clone(), id).require_auth();
        assert!(Self::status(env.clone(), id) == 1, "Not dispatched");
        env.storage()
            .persistent()
            .set(&(symbol_short!("state"), id), &2u32);
    }

    pub fn receive(env: Env, id: u32) {
        Self::recipient(env.clone(), id).require_auth();
        assert!(Self::status(env.clone(), id) == 2, "Not collected");
        env.storage()
            .persistent()
            .set(&(symbol_short!("state"), id), &3u32);
    }

    pub fn cancel(env: Env, id: u32) {
        admin(&env);
        assert!(
            Self::status(env.clone(), id) == 1,
            "Already collected or canceled"
        );
        env.storage()
            .persistent()
            .set(&(symbol_short!("state"), id), &4u32);
    }
}
