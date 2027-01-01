#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Quorum;

#[contractimpl]
impl Quorum {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn start(e: Env) -> u32 {
        manage(&e);
        let state = e.storage().instance();
        assert!(!state.has(&s!("live")), "Meeting open");
        state.set(&s!("live"), &true);
        state.set(&s!("count"), &0u32);
        increment(&e, s!("session"))
    }

    pub fn close(e: Env) {
        manage(&e);
        let state = e.storage().instance();
        assert!(state.has(&s!("live")), "Meeting closed");
        state.remove(&s!("live"));
        state.set(&s!("count"), &0u32);
    }

    pub fn enter(e: Env, user: Address) {
        user.require_auth();
        assert!(e.storage().instance().has(&s!("live")), "No meeting");
        assert!(!Self::present(e.clone(), user.clone()), "Already here");
        e.storage()
            .persistent()
            .set(&user, &Self::session(e.clone()));
        increment(&e, s!("count"));
    }

    pub fn leave(e: Env, user: Address) {
        user.require_auth();
        assert!(Self::present(e.clone(), user.clone()), "Absent");
        e.storage().persistent().remove(&user);
        decrement(&e, s!("count"));
    }

    pub fn present(e: Env, user: Address) -> bool {
        e.storage().instance().has(&s!("live")) && number(&e, &user) == Self::session(e)
    }

    pub fn session(e: Env) -> u32 {
        count(&e, s!("session"))
    }
    pub fn count_here(e: Env) -> u32 {
        count(&e, s!("count"))
    }
    pub fn met(e: Env) -> bool {
        count(&e, s!("count")) >= cap(&e)
    }
}
