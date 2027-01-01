#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Waitlist;

#[contractimpl]
impl Waitlist {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn enqueue(e: Env, user: Address) -> u32 {
        user.require_auth();
        let data = e.storage().persistent();
        assert!(!data.has(&user), "Already waiting");
        let ticket = increment(&e, s!("issued"));
        data.set(&ticket, &user);
        data.set(&user, &ticket);
        ticket
    }

    pub fn serve(e: Env) -> Address {
        manage(&e);
        let user = Self::front(e.clone());
        let id = increment(&e, s!("served"));
        let data = e.storage().persistent();
        data.remove(&user);
        data.remove(&id);
        user
    }

    pub fn front(e: Env) -> Address {
        let id = count(&e, s!("served"))
            .checked_add(1)
            .expect("Queue exhausted");
        e.storage().persistent().get(&id).expect("Queue empty")
    }

    pub fn waiting(e: Env) -> u32 {
        count(&e, s!("issued")) - count(&e, s!("served"))
    }
    pub fn queued(e: Env, user: Address) -> bool {
        e.storage().persistent().has(&user)
    }
}
