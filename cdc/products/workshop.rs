#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Workshop;

#[contractimpl]
impl Workshop {
    pub fn __constructor(env: Env, owner: Address, capacity: u32, duration: u64) {
        initialize(&env, owner);
        limit(&env, capacity);
        assert!(duration > 0);
        env.storage().instance().set(&s!("period"), &duration);
    }

    pub fn invite(env: Env, user: Address) {
        manage(&env);
        assert!(!env.storage().instance().has(&s!("end")));
        env.storage()
            .persistent()
            .set(&(s!("invited"), user), &true);
    }
    pub fn open(env: Env) {
        manage(&env);
        let state = env.storage().instance();
        assert!(!state.has(&s!("end")));
        deadline(&env, state.get(&s!("period")).unwrap());
    }
    pub fn countdown(env: Env) -> u64 {
        end(&env)
    }
    pub fn registered(env: Env, user: Address) -> bool {
        env.storage().persistent().has(&user)
    }
    pub fn enrolled(env: Env) -> u32 {
        count(&env, s!("count"))
    }
    pub fn confirmed(env: Env) -> bool {
        Self::enrolled(env.clone()) == cap(&env)
    }
    pub fn join(env: Env, user: Address) {
        user.require_auth();
        active(&env);
        assert!(!Self::confirmed(env.clone()) && !Self::registered(env.clone(), user.clone()));
        let data = env.storage().persistent();
        assert!(data.has(&(s!("invited"), user.clone())));
        data.set(&user, &true);
        increment(&env, s!("count"));
    }
    pub fn leave(env: Env, user: Address) {
        user.require_auth();
        active(&env);
        assert!(!Self::confirmed(env.clone()) && Self::registered(env.clone(), user.clone()));
        env.storage().persistent().remove(&user);
        decrement(&env, s!("count"));
    }
}
