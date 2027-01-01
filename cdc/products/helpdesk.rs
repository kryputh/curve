#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Helpdesk;

#[contractimpl]
impl Helpdesk {
    pub fn __constructor(e: Env, owner: Address, beneficiary: Address, duration: u64) {
        initialize(&e, owner);
        assert!(duration > 0, "Invalid period");
        e.storage().instance().set(&s!("period"), &duration);
        partner(&e, beneficiary);
    }

    pub fn file(e: Env, user: Address, reference: String) -> u32 {
        user.require_auth();
        check(&reference);
        let data = e.storage().persistent();
        assert!(!data.has(&user), "Active ticket");
        let id = increment(&e, s!("last"));
        let period: u64 = e.storage().instance().get(&s!("period")).unwrap();
        let expiry = e
            .ledger()
            .timestamp()
            .checked_add(period)
            .expect("Deadline overflow");
        data.set(&user, &id);
        data.set(&id, &user);
        data.set(&(s!("deadline"), id), &expiry);
        data.set(&(s!("ticket"), id), &reference);
        id
    }

    pub fn answer(e: Env, id: u32, response: String) {
        check(&response);
        let data = e.storage().persistent();
        let user: Address = data.get(&id).expect("Unknown ticket");
        assert!(number(&e, &user) == id, "Already answered");
        if Self::late(e.clone(), id) {
            second(&e).require_auth();
        } else {
            manage(&e);
        }
        data.set(&(s!("answer"), id), &response);
        data.set(&(s!("time"), id), &e.ledger().timestamp());
        data.remove(&user);
    }

    pub fn ticket(e: Env, id: u32) -> String {
        e.storage()
            .persistent()
            .get(&(s!("ticket"), id))
            .expect("Unknown ticket")
    }

    pub fn response(e: Env, id: u32) -> String {
        e.storage()
            .persistent()
            .get(&(s!("answer"), id))
            .expect("Awaiting reply")
    }

    pub fn deadline_at(e: Env, id: u32) -> u64 {
        e.storage()
            .persistent()
            .get(&(s!("deadline"), id))
            .expect("Unknown ticket")
    }

    pub fn late(e: Env, id: u32) -> bool {
        let time: u64 = e
            .storage()
            .persistent()
            .get(&(s!("time"), id))
            .unwrap_or(e.ledger().timestamp());
        time >= Self::deadline_at(e, id)
    }
}
