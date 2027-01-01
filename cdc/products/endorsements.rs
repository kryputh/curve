#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Endorsements;

#[contractimpl]
impl Endorsements {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn endorse(e: Env, user: Address, target: Address, skill: String) {
        user.require_auth();
        check(&skill);
        assert!(
            user != target && number(&e, &user) < cap(&e),
            "Endorsement unavailable"
        );
        let key = (user.clone(), target.clone(), skill.clone());
        let data = e.storage().persistent();
        assert!(!data.has(&key), "Already endorsed");
        data.set(&key, &true);
        add(&e, &user, 1);
        add(&e, &(target, skill), 1);
    }

    pub fn retract(e: Env, user: Address, target: Address, skill: String) {
        user.require_auth();
        let key = (user.clone(), target.clone(), skill.clone());
        let data = e.storage().persistent();
        assert!(data.has(&key), "No endorsement");
        data.remove(&key);
        subtract(&e, &user, 1);
        subtract(&e, &(target, skill), 1);
    }

    pub fn endorsed(e: Env, user: Address, target: Address, skill: String) -> bool {
        e.storage().persistent().has(&(user, target, skill))
    }

    pub fn available(e: Env, user: Address) -> u32 {
        cap(&e) - number(&e, &user)
    }

    pub fn support(e: Env, target: Address, skill: String) -> u32 {
        number(&e, &(target, skill))
    }
}
