#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Wristband;

#[contractimpl]
impl Wristband {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address, capacity: u32) {
        initialize(&env, owner);
        partner(&env, beneficiary);
        limit(&env, capacity);
    }

    pub fn issue(env: Env, user: Address) {
        manage(&env);
        let data = env.storage().persistent();
        assert!(!data.has(&user));
        data.set(&user, &0u32);
    }
    pub fn visits(env: Env, user: Address) -> u32 {
        env.storage().persistent().get(&user).expect("No wristband")
    }
    pub fn occupancy(env: Env) -> u32 {
        count(&env, s!("inside"))
    }
    pub fn inside(env: Env, user: Address) -> bool {
        env.storage().persistent().has(&(s!("inside"), user))
    }
    pub fn retired(env: Env, user: Address) -> bool {
        env.storage().persistent().has(&(s!("retired"), user))
    }
    pub fn scan(env: Env, user: Address, entering: bool) {
        second(&env).require_auth();
        let data = env.storage().persistent();
        let key = (s!("inside"), user.clone());
        assert!(data.has(&key) != entering);
        if entering {
            assert!(
                !Self::retired(env.clone(), user.clone())
                    && Self::visits(env.clone(), user.clone()) < cap(&env)
            );
            add(&env, &user, 1);
            data.set(&key, &true);
            increment(&env, s!("inside"));
        } else {
            data.remove(&key);
            decrement(&env, s!("inside"));
        }
    }
    pub fn retire(env: Env, user: Address) {
        manage(&env);
        assert!(env.storage().persistent().has(&user));
        env.storage()
            .persistent()
            .set(&(s!("retired"), user), &true);
    }
}
