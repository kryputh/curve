#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Stamina;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

fn meter(env: &Env, player: &Address) -> (u32, u64) {
    let data = env.storage().persistent();
    let (last, start): (u32, u64) = data.get(player).expect("Not enrolled");
    let state = env.storage().instance();
    let max: u32 = state.get(&symbol_short!("max")).unwrap();
    let period: u64 = state.get(&symbol_short!("period")).unwrap();
    let now = env.ledger().timestamp();
    let gained = (now - start) / period;
    if gained >= u64::from(max - last) {
        (max, now)
    } else {
        (last + gained as u32, start + gained * period)
    }
}

#[contractimpl]
impl Stamina {
    pub fn __constructor(env: Env, owner: Address, capacity: u32, duration: u64) {
        assert!(duration > 0 && capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("max"), &capacity);
        env.storage()
            .instance()
            .set(&symbol_short!("period"), &duration);
    }

    pub fn enroll(env: Env, player: Address) {
        admin(&env);
        assert!(!env.storage().persistent().has(&player));
        let max: u32 = env.storage().instance().get(&symbol_short!("max")).unwrap();
        env.storage()
            .persistent()
            .set(&player, &(max, env.ledger().timestamp()));
    }

    pub fn energy(env: Env, player: Address) -> u32 {
        meter(&env, &player).0
    }

    pub fn spend(env: Env, player: Address, units: u32) {
        player.require_auth();
        let (energy, start) = meter(&env, &player);
        assert!(units > 0 && units <= energy, "Insufficient energy");
        env.storage()
            .persistent()
            .set(&player, &(energy - units, start));
    }
}
