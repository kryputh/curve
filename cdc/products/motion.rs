#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Motion;

#[contractimpl]
impl Motion {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn propose(e: Env, user: Address, reference: String) -> u32 {
        user.require_auth();
        check(&reference);
        assert!(user != owner_of(&e), "Chair cannot sponsor");
        let id = increment(&e, s!("last"));
        let data = e.storage().persistent();
        data.set(&id, &1u32);
        data.set(&(s!("sponsor"), id), &user);
        data.set(&(s!("text"), id), &reference);
        id
    }

    pub fn support(e: Env, user: Address, id: u32) {
        user.require_auth();
        assert!(Self::status(e.clone(), id) == 1, "Motion unavailable");
        assert!(
            user != Self::sponsor(e.clone(), id) && user != owner_of(&e),
            "Conflict"
        );
        e.storage().persistent().set(&id, &2u32);
        e.storage().persistent().set(&(s!("support"), id), &user);
    }

    pub fn decide(e: Env, id: u32, adopt: bool) {
        manage(&e);
        assert!(Self::status(e.clone(), id) == 2, "Requires a seconder");
        e.storage()
            .persistent()
            .set(&id, &(if adopt { 3u32 } else { 4u32 }));
    }

    pub fn status(e: Env, id: u32) -> u32 {
        number(&e, &id)
    }

    pub fn reference(e: Env, id: u32) -> String {
        e.storage()
            .persistent()
            .get(&(s!("text"), id))
            .expect("Unknown motion")
    }

    pub fn sponsor(e: Env, id: u32) -> Address {
        e.storage()
            .persistent()
            .get(&(s!("sponsor"), id))
            .expect("Unknown motion")
    }
}
