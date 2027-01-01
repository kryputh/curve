#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Fusion;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

fn adjust(env: &Env, user: Address, tier: u32, debit: u32, credit: u32) {
    let key = (user, tier);
    let data = env.storage().persistent();
    let old: u32 = data.get(&key).unwrap_or(0);
    let new = old
        .checked_sub(debit)
        .expect("Insufficient items")
        .checked_add(credit)
        .unwrap();
    data.set(&key, &new);
}

#[contractimpl]
impl Fusion {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        assert!((2..=32).contains(&capacity));
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("maximum"), &capacity);
    }

    pub fn grant(env: Env, player: Address, quantity: u32) {
        admin(&env);
        assert!(quantity > 0);
        adjust(&env, player, 1, 0, quantity);
    }

    pub fn balance(env: Env, player: Address, tier: u32) -> u32 {
        env.storage().persistent().get(&(player, tier)).unwrap_or(0)
    }

    pub fn craft(env: Env, player: Address, tier: u32) {
        player.require_auth();
        let max: u32 = env
            .storage()
            .instance()
            .get(&symbol_short!("maximum"))
            .unwrap();
        assert!(tier >= 1 && tier < max);
        adjust(&env, player.clone(), tier, 2, 0);
        adjust(&env, player, tier + 1, 0, 1);
    }

    pub fn salvage(env: Env, player: Address, tier: u32) {
        player.require_auth();
        assert!(tier >= 2);
        adjust(&env, player.clone(), tier, 1, 0);
        adjust(&env, player, tier - 1, 0, 1);
    }
}
