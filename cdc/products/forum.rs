#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Forum;

#[contractimpl]
impl Forum {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn ask(e: Env, user: Address, reference: String) -> u32 {
        user.require_auth();
        check(&reference);
        let id = increment(&e, s!("last"));
        let data = e.storage().persistent();
        data.set(&id, &user);
        data.set(&(s!("text"), id), &reference);
        id
    }

    pub fn reply(e: Env, user: Address, id: u32, reference: String) -> u32 {
        user.require_auth();
        check(&reference);
        let data = e.storage().persistent();
        let author: Address = data.get(&id).expect("Unknown question");
        assert!(
            user != author && Self::accepted(e.clone(), id) == 0,
            "Unavailable"
        );
        let index = add(&e, &(s!("count"), id), 1);
        data.set(&(id, index), &reference);
        data.set(&(s!("author"), id, index), &user);
        index
    }

    pub fn accept(e: Env, user: Address, id: u32, index: u32) {
        user.require_auth();
        let data = e.storage().persistent();
        let author: Address = data.get(&id).expect("Unknown question");
        assert!(user == author && data.has(&(id, index)), "Cannot accept");
        assert!(Self::accepted(e.clone(), id) == 0, "Already accepted");
        data.set(&(s!("accepted"), id), &index);
    }

    pub fn question(e: Env, id: u32) -> String {
        e.storage()
            .persistent()
            .get(&(s!("text"), id))
            .expect("Unknown question")
    }

    pub fn answer(e: Env, id: u32, index: u32) -> String {
        e.storage()
            .persistent()
            .get(&(id, index))
            .expect("Unknown answer")
    }

    pub fn accepted(e: Env, id: u32) -> u32 {
        number(&e, &(s!("accepted"), id))
    }
    pub fn replies(e: Env, id: u32) -> u32 {
        number(&e, &(s!("count"), id))
    }
}
