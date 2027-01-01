#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Directory;

#[contractimpl]
impl Directory {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn update(e: Env, user: Address, reference: String) -> u32 {
        user.require_auth();
        check(&reference);
        let revision = add(&e, &user, 1);
        e.storage().persistent().set(&(s!("ref"), user), &reference);
        revision
    }

    pub fn verify(e: Env, user: Address, revision: u32) {
        manage(&e);
        assert!(
            revision > 0 && revision == number(&e, &user),
            "Stale revision"
        );
        e.storage()
            .persistent()
            .set(&(s!("verified"), user), &revision);
    }

    pub fn verified(e: Env, user: Address) -> bool {
        let revision = number(&e, &user);
        revision > 0 && revision == number(&e, &(s!("verified"), user))
    }

    pub fn revision(e: Env, user: Address) -> u32 {
        number(&e, &user)
    }

    pub fn reference(e: Env, user: Address) -> String {
        e.storage()
            .persistent()
            .get(&(s!("ref"), user))
            .expect("No listing")
    }
}
