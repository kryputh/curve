#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Quest;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Quest {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        assert!(capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("count"), &capacity);
    }

    pub fn attest(env: Env, player: Address, objective: u32) {
        admin(&env);
        let max: u32 = env
            .storage()
            .instance()
            .get(&symbol_short!("count"))
            .unwrap();
        assert!(objective > 0 && objective <= max);
        let data = env.storage().persistent();
        let key = (player.clone(), objective);
        assert!(!data.has(&key), "Already completed");
        let next = Self::progress(env.clone(), player.clone())
            .checked_add(1)
            .unwrap();
        data.set(&key, &true);
        data.set(&player, &next);
    }

    pub fn completed(env: Env, player: Address, objective: u32) -> bool {
        env.storage().persistent().has(&(player, objective))
    }

    pub fn progress(env: Env, player: Address) -> u32 {
        env.storage().persistent().get(&player).unwrap_or(0)
    }

    pub fn claimed(env: Env, player: Address) -> bool {
        env.storage()
            .persistent()
            .has(&(symbol_short!("claimed"), player))
    }

    pub fn claim(env: Env, player: Address) {
        player.require_auth();
        let max: u32 = env
            .storage()
            .instance()
            .get(&symbol_short!("count"))
            .unwrap();
        assert!(
            Self::progress(env.clone(), player.clone()) == max,
            "Incomplete"
        );
        assert!(!Self::claimed(env.clone(), player.clone()), "Claimed");
        env.storage()
            .persistent()
            .set(&(symbol_short!("claimed"), player), &true);
    }
}
