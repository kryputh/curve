#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Duel;

#[contractimpl]
impl Duel {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address, capacity: u32) {
        assert!(owner != beneficiary && capacity >= 4);
        let state = env.storage().instance();
        state.set(&symbol_short!("turn"), &owner);
        state.set(&symbol_short!("other"), &beneficiary);
        state.set(&symbol_short!("left"), &capacity);
    }

    pub fn remaining(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("left"))
            .unwrap()
    }

    pub fn turn(env: Env) -> Address {
        assert!(Self::remaining(env.clone()) > 0, "Game over");
        env.storage()
            .instance()
            .get(&symbol_short!("turn"))
            .unwrap()
    }

    pub fn take(env: Env, count: u32) {
        let player = Self::turn(env.clone());
        player.require_auth();
        assert!((1..=3).contains(&count));
        let left = Self::remaining(env.clone())
            .checked_sub(count)
            .expect("Too many");
        let state = env.storage().instance();
        let next: Address = state.get(&symbol_short!("other")).unwrap();
        state.set(&symbol_short!("left"), &left);
        state.set(&symbol_short!("turn"), &next);
        state.set(&symbol_short!("other"), &player);
    }

    pub fn winner(env: Env) -> Address {
        assert!(Self::remaining(env.clone()) == 0, "Game in progress");
        env.storage()
            .instance()
            .get(&symbol_short!("other"))
            .unwrap()
    }
}
