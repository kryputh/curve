#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};

#[contract]
pub struct Recall;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Recall {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        assert!(capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("remaining"), &capacity);
    }

    pub fn recalled(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("reason"))
    }

    pub fn reason(env: Env) -> String {
        env.storage()
            .instance()
            .get(&symbol_short!("reason"))
            .expect("No recall")
    }

    pub fn announce(env: Env, reason: String) {
        admin(&env);
        assert!(!Self::recalled(env.clone()), "Already recalled");
        assert!((1..=192).contains(&reason.len()));
        env.storage()
            .instance()
            .set(&symbol_short!("reason"), &reason);
    }

    pub fn remaining(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("remaining"))
            .unwrap()
    }

    pub fn returned(env: Env, user: Address) -> u32 {
        env.storage().persistent().get(&user).unwrap_or(0)
    }

    pub fn reserved(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("reserved"))
            .unwrap_or(0)
    }

    // A return requires confirmation by the issuer and the returning party
    // in two separate transactions. Only confirmed units reduce the tally.
    pub fn inspect(env: Env, user: Address, quantity: u32) {
        admin(&env);
        assert!(Self::recalled(env.clone()), "Not recalled");
        let reserved = Self::reserved(env.clone()).checked_add(quantity).unwrap();
        assert!(
            quantity > 0 && reserved <= Self::remaining(env.clone()),
            "Lot overbooked"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("reserved"), &reserved);
        let key = (symbol_short!("pending"), user);
        assert!(!env.storage().persistent().has(&key));
        env.storage().persistent().set(&key, &quantity);
    }

    pub fn acknowledge(env: Env, user: Address, quantity: u32) {
        user.require_auth();
        let data = env.storage().persistent();
        let key = (symbol_short!("pending"), user.clone());
        let expected: u32 = data.get(&key).expect("No inspection");
        assert!(expected == quantity, "Quantity mismatch");
        let left = Self::remaining(env.clone())
            .checked_sub(quantity)
            .expect("Exceeds lot");
        let total = Self::returned(env.clone(), user.clone())
            .checked_add(quantity)
            .unwrap();
        release(&env, &user);
        data.set(&user, &total);
        env.storage()
            .instance()
            .set(&symbol_short!("remaining"), &left);
    }

    pub fn dismiss(env: Env, user: Address) {
        admin(&env);
        release(&env, &user);
    }
}

fn release(env: &Env, user: &Address) {
    let key = (symbol_short!("pending"), user.clone());
    let data = env.storage().persistent();
    let pending: u32 = data.get(&key).expect("No inspection");
    let reserved = Recall::reserved(env.clone()).checked_sub(pending).unwrap();
    data.remove(&key);
    env.storage()
        .instance()
        .set(&symbol_short!("reserved"), &reserved);
}
