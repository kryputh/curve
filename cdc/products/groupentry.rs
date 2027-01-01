#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Groupentry;

#[contractimpl]
impl Groupentry {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address, capacity: u32) {
        initialize(&env, owner);
        partner(&env, beneficiary);
        limit(&env, capacity);
    }

    pub fn free(env: Env) -> u32 {
        cap(&env) - count(&env, s!("issued"))
    }
    pub fn admitted(env: Env) -> u32 {
        count(&env, s!("arrived"))
    }
    pub fn remaining(env: Env, leader: Address) -> u32 {
        number(&env, &leader)
    }
    pub fn issue(env: Env, leader: Address, places: u32) {
        manage(&env);
        assert!(places > 0 && places <= Self::free(env.clone()));
        let after = count(&env, s!("issued")) + places;
        add(&env, &leader, places);
        env.storage().instance().set(&s!("issued"), &after);
    }
    pub fn admit(env: Env, leader: Address, places: u32) {
        second(&env).require_auth();
        assert!(places > 0);
        subtract(&env, &leader, places);
        let total = count(&env, s!("arrived")) + places;
        env.storage().instance().set(&s!("arrived"), &total);
    }
    pub fn release(env: Env, leader: Address, places: u32) {
        leader.require_auth();
        assert!(places > 0);
        subtract(&env, &leader, places);
        let after = count(&env, s!("issued")) - places;
        env.storage().instance().set(&s!("issued"), &after);
    }
}
