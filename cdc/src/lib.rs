#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Pass;

#[contractimpl]
impl Pass {
    pub fn __constructor(env: Env, capacity: u32, details: String) {
        assert!((1..=10000).contains(&capacity), "Invalid capacity");
        assert!(details.len() <= 1024);
        env.storage().instance().set(&symbol_short!("details"), &details);
        env.storage().instance().set(&symbol_short!("max"), &capacity);
    }

    pub fn details(env: Env) -> String {
        env.storage().instance().get(&symbol_short!("details")).unwrap()
    }

    pub fn remaining(env: Env) -> u32 {
        let limit: u32 = env.storage().instance().get(&symbol_short!("max")).unwrap();
        let count: u32 = env.storage().instance().get(&symbol_short!("count")).unwrap_or(0);
        limit - count
    }

    pub fn claim(env: Env, guest: Address) -> u32 {
        guest.require_auth();
        let tickets = env.storage().persistent();
        if let Some(number) = tickets.get(&guest) {
            return number;
        }
        assert!(Self::remaining(env.clone()) > 0, "Full");
        let state = env.storage().instance();
        let number = state.get::<_, u32>(&symbol_short!("count")).unwrap_or(0) + 1;
        state.set(&symbol_short!("count"), &number);
        tickets.set(&guest, &number);
        number
    }
}
