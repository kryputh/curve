#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Agenda;

#[contractimpl]
impl Agenda {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        initialize(&env, owner);
        limit(&env, capacity);
    }

    pub fn schedule(env: Env, slot: u32, speaker: Address, title: String) {
        manage(&env);
        check(&title);
        assert!(slot > 0 && slot <= cap(&env) && !Self::published(env.clone()));
        let data = env.storage().persistent();
        if Self::confirmed(env.clone(), slot) {
            data.remove(&(s!("accepted"), slot));
            decrement(&env, s!("count"));
        }
        data.set(&slot, &speaker);
        data.set(&(s!("title"), slot), &title);
    }
    pub fn confirmed(env: Env, slot: u32) -> bool {
        env.storage().persistent().has(&(s!("accepted"), slot))
    }
    pub fn speaker(env: Env, slot: u32) -> Address {
        env.storage().persistent().get(&slot).expect("Unknown slot")
    }
    pub fn title(env: Env, slot: u32) -> String {
        env.storage()
            .persistent()
            .get(&(s!("title"), slot))
            .expect("Unknown slot")
    }
    pub fn accept(env: Env, slot: u32, title: String) {
        Self::speaker(env.clone(), slot).require_auth();
        assert!(
            !Self::published(env.clone())
                && !Self::confirmed(env.clone(), slot)
                && Self::title(env.clone(), slot) == title
        );
        increment(&env, s!("count"));
        env.storage()
            .persistent()
            .set(&(s!("accepted"), slot), &true);
    }
    pub fn publish(env: Env) {
        manage(&env);
        assert!(!Self::published(env.clone()) && count(&env, s!("count")) == cap(&env));
        env.storage().instance().set(&s!("sealed"), &true);
    }
    pub fn published(env: Env) -> bool {
        env.storage().instance().has(&s!("sealed"))
    }
}
