#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Debate;

#[contractimpl]
impl Debate {
    pub fn __constructor(e: Env, owner: Address, beneficiary: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
        partner(&e, beneficiary);
    }

    pub fn argue(e: Env, user: Address, reference: String) -> u32 {
        user.require_auth();
        check(&reference);
        assert!(user == Self::next(e.clone()), "Out of turn");
        let id = increment(&e, s!("turn"));
        e.storage().persistent().set(&id, &reference);
        id
    }

    pub fn next(e: Env) -> Address {
        assert!(!Self::finished(e.clone()), "Debate over");
        if count(&e, s!("turn")) % 2 == 0 {
            owner_of(&e)
        } else {
            second(&e)
        }
    }

    pub fn speaker(e: Env, id: u32) -> Address {
        assert!(e.storage().persistent().has(&id), "Missing argument");
        if id % 2 == 1 {
            owner_of(&e)
        } else {
            second(&e)
        }
    }

    pub fn argument(e: Env, id: u32) -> String {
        e.storage().persistent().get(&id).expect("Missing argument")
    }

    pub fn finished(e: Env) -> bool {
        count(&e, s!("turn")) == cap(&e)
    }
}
