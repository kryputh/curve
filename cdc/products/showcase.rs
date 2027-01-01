#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Showcase;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Showcase {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        assert!(capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("slots"), &capacity);
    }

    pub fn submit(env: Env, artist: Address, reference: String) {
        artist.require_auth();
        assert!((1..=192).contains(&reference.len()));
        assert!(
            !Self::featured(env.clone(), artist.clone()),
            "Already featured"
        );
        env.storage().persistent().set(&artist, &reference);
    }

    pub fn exhibits(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("count"))
            .unwrap_or(0)
    }

    pub fn featured(env: Env, artist: Address) -> bool {
        env.storage()
            .persistent()
            .has(&(symbol_short!("featured"), artist))
    }

    pub fn reference(env: Env, artist: Address) -> String {
        env.storage()
            .persistent()
            .get(&artist)
            .expect("No submission")
    }

    pub fn publish(env: Env, artist: Address, reference: String) {
        admin(&env);
        assert!(
            Self::reference(env.clone(), artist.clone()) == reference,
            "Submission changed"
        );
        assert!(!Self::featured(env.clone(), artist.clone()));
        let state = env.storage().instance();
        let cap: u32 = state.get(&symbol_short!("slots")).unwrap();
        let count = Self::exhibits(env.clone());
        assert!(count < cap, "Full");
        state.set(&symbol_short!("count"), &(count + 1));
        env.storage()
            .persistent()
            .set(&(symbol_short!("featured"), artist), &true);
    }

    pub fn withdraw(env: Env, artist: Address) {
        artist.require_auth();
        if Self::featured(env.clone(), artist.clone()) {
            remove(&env, artist.clone());
        }
        env.storage().persistent().remove(&artist);
    }

    pub fn hide(env: Env, artist: Address) {
        admin(&env);
        remove(&env, artist);
    }
}

fn remove(env: &Env, artist: Address) {
    assert!(Showcase::featured(env.clone(), artist.clone()));
    let count = Showcase::exhibits(env.clone());
    env.storage()
        .instance()
        .set(&symbol_short!("count"), &(count - 1));
    env.storage()
        .persistent()
        .remove(&(symbol_short!("featured"), artist));
}
