#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Referendum;

#[contractimpl]
impl Referendum {
    pub fn __constructor(e: Env, owner: Address, capacity: u32, duration: u64) {
        initialize(&e, owner);
        limit(&e, capacity);
        deadline(&e, duration);
    }

    pub fn enroll(e: Env, user: Address) {
        manage(&e);
        active(&e);
        assert!(count(&e, s!("turnout")) == 0, "Roll frozen");
        assert!(!Self::eligible(e.clone(), user.clone()), "Already enrolled");
        e.storage().persistent().set(&user, &true);
    }

    pub fn eligible(e: Env, user: Address) -> bool {
        e.storage().persistent().has(&user)
    }

    pub fn vote(e: Env, voter: Address, support: bool) {
        voter.require_auth();
        active(&e);
        assert!(Self::eligible(e.clone(), voter.clone()), "Ineligible voter");
        let key = (s!("voted"), voter);
        assert!(!e.storage().persistent().has(&key), "Vote already cast");
        e.storage().persistent().set(&key, &support);
        increment(&e, s!("turnout"));
        increment(&e, if support { s!("yes") } else { s!("no") });
    }

    pub fn yes(e: Env) -> u32 {
        count(&e, s!("yes"))
    }
    pub fn no(e: Env) -> u32 {
        count(&e, s!("no"))
    }
    pub fn closes(e: Env) -> u64 {
        end(&e)
    }

    pub fn passed(e: Env) -> bool {
        e.ledger().timestamp() >= end(&e)
            && count(&e, s!("turnout")) >= cap(&e)
            && count(&e, s!("yes")) > count(&e, s!("no"))
    }
}
