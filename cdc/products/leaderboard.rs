#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Leaderboard;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Leaderboard {
    pub fn __constructor(env: Env, owner: Address, duration: u64) {
        assert!(duration > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        let end = env.ledger().timestamp().checked_add(duration).unwrap();
        env.storage().instance().set(&symbol_short!("end"), &end);
    }

    pub fn closes(env: Env) -> u64 {
        env.storage().instance().get(&symbol_short!("end")).unwrap()
    }

    pub fn submit(env: Env, player: Address, points: u32) {
        admin(&env);
        assert!(
            env.ledger().timestamp() < Self::closes(env.clone()),
            "Season ended"
        );
        assert!(
            points > Self::best(env.clone(), player.clone()),
            "No improvement"
        );
        env.storage().persistent().set(&player, &points);
        if points > Self::highscore(env.clone()) {
            let state = env.storage().instance();
            state.set(&symbol_short!("leader"), &player);
            state.set(&symbol_short!("high"), &points);
        }
    }

    pub fn best(env: Env, player: Address) -> u32 {
        env.storage().persistent().get(&player).unwrap_or(0)
    }

    pub fn leader(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("leader"))
            .expect("No scores")
    }

    pub fn highscore(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("high"))
            .unwrap_or(0)
    }
}
