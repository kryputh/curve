#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Recusal;

#[contractimpl]
impl Recusal {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn assign(e: Env, matter: String, reviewer: Address) {
        manage(&e);
        check(&matter);
        assert!(reviewer != owner_of(&e), "Chair excluded");
        let key = (matter, reviewer);
        let data = e.storage().persistent();
        assert!(!data.has(&key), "Already assigned");
        data.set(&key, &1u32);
    }

    pub fn recuse(e: Env, user: Address, matter: String) {
        user.require_auth();
        let key = (matter, user);
        assert!(number(&e, &key) == 1, "Unavailable");
        e.storage().persistent().set(&key, &2u32);
    }

    pub fn submit(e: Env, user: Address, matter: String, opinion: String) {
        user.require_auth();
        check(&opinion);
        let key = (matter.clone(), user.clone());
        assert!(number(&e, &key) == 1, "Unavailable");
        let data = e.storage().persistent();
        data.set(&key, &3u32);
        data.set(&(s!("opinion"), matter.clone(), user), &opinion);
        add(&e, &matter, 1);
    }

    pub fn status(e: Env, matter: String, reviewer: Address) -> u32 {
        number(&e, &(matter, reviewer))
    }
    pub fn received(e: Env, matter: String) -> u32 {
        number(&e, &matter)
    }
    pub fn opinion(e: Env, matter: String, reviewer: Address) -> String {
        e.storage()
            .persistent()
            .get(&(s!("opinion"), matter, reviewer))
            .expect("No opinion")
    }
}
