#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Speakerqueue;

#[contractimpl]
impl Speakerqueue {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        initialize(&env, owner);
        limit(&env, capacity);
    }

    pub fn ask(env: Env, user: Address, question: String) -> u32 {
        user.require_auth();
        check(&question);
        let data = env.storage().persistent();
        assert!(!data.has(&user));
        let id = increment(&env, s!("sequence"));
        data.set(&user, &id);
        data.set(&id, &user);
        data.set(&(s!("text"), id), &question);
        id
    }
    pub fn question(env: Env, id: u32) -> String {
        env.storage()
            .persistent()
            .get(&(s!("text"), id))
            .expect("Missing question")
    }
    pub fn speaker(env: Env, id: u32) -> Address {
        env.storage()
            .persistent()
            .get(&id)
            .expect("Missing speaker")
    }
    pub fn votes(env: Env, id: u32) -> u32 {
        number(&env, &(s!("votes"), id))
    }
    pub fn answered(env: Env, id: u32) -> bool {
        env.storage().persistent().has(&(s!("answered"), id))
    }
    pub fn current(env: Env) -> u32 {
        count(&env, s!("current"))
    }
    pub fn endorse(env: Env, user: Address, id: u32) {
        user.require_auth();
        assert!(
            user != Self::speaker(env.clone(), id)
                && !Self::answered(env.clone(), id)
                && Self::current(env.clone()) != id
        );
        let data = env.storage().persistent();
        let key = (id, user);
        assert!(!data.has(&key));
        data.set(&key, &true);
        add(&env, &(s!("votes"), id), 1);
    }
    pub fn select(env: Env, id: u32) {
        manage(&env);
        assert!(
            Self::current(env.clone()) == 0
                && Self::votes(env.clone(), id) >= cap(&env)
                && !Self::answered(env.clone(), id)
        );
        env.storage().instance().set(&s!("current"), &id);
    }
    pub fn finish(env: Env, id: u32) {
        manage(&env);
        assert!(id > 0 && Self::current(env.clone()) == id);
        let speaker = Self::speaker(env.clone(), id);
        let data = env.storage().persistent();
        data.remove(&speaker);
        data.set(&(s!("answered"), id), &true);
        env.storage().instance().remove(&s!("current"));
    }
}
