#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Guestbook;

#[contractimpl]
impl Guestbook {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn write(e: Env, user: Address, reference: String) {
        user.require_auth();
        check(&reference);
        let data = e.storage().persistent();
        let key = (s!("draft"), user.clone());
        assert!(!data.has(&key) && !data.has(&user), "Entry exists");
        data.set(&key, &reference);
    }

    pub fn withdraw(e: Env, user: Address) {
        user.require_auth();
        let key = (s!("draft"), user);
        let data = e.storage().persistent();
        assert!(data.has(&key), "No pending entry");
        data.remove(&key);
    }

    pub fn review(e: Env, user: Address, reference: String, accept: bool) {
        manage(&e);
        let data = e.storage().persistent();
        let key = (s!("draft"), user.clone());
        let draft: String = data.get(&key).expect("No pending entry");
        assert!(reference == draft, "Stale entry");
        data.remove(&key);
        if accept {
            let id = increment(&e, s!("count"));
            data.set(&id, &draft);
            data.set(&(s!("author"), id), &user);
            data.set(&user, &id);
        }
    }

    pub fn pending(e: Env, user: Address) -> bool {
        e.storage().persistent().has(&(s!("draft"), user))
    }

    pub fn published(e: Env, id: u32) -> String {
        e.storage().persistent().get(&id).expect("Unknown entry")
    }

    pub fn author(e: Env, id: u32) -> Address {
        e.storage()
            .persistent()
            .get(&(s!("author"), id))
            .expect("Unknown entry")
    }

    pub fn entries(e: Env) -> u32 {
        count(&e, s!("count"))
    }
}
