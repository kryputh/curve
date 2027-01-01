#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Rota;

#[contractimpl]
impl Rota {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn assign(e: Env, user: Address) {
        manage(&e);
        assert!(count(&e, s!("filled")) < cap(&e), "Roster full");
        let data = e.storage().persistent();
        assert!(!data.has(&user), "Duplicate participant");
        let slot = increment(&e, s!("filled"));
        data.set(&slot, &user);
        data.set(&user, &0u32);
    }

    pub fn finish(e: Env, user: Address) {
        user.require_auth();
        assert!(Self::current(e.clone()) == user, "Wrong turn");
        add(&e, &user, 1);
        increment(&e, s!("turn"));
    }

    pub fn current(e: Env) -> Address {
        assert!(count(&e, s!("filled")) == cap(&e), "Roster incomplete");
        e.storage()
            .persistent()
            .get(&(count(&e, s!("turn")) % cap(&e) + 1))
            .unwrap()
    }

    pub fn turn(e: Env) -> u32 {
        count(&e, s!("turn"))
    }
    pub fn completed(e: Env, user: Address) -> u32 {
        number(&e, &user)
    }
}
