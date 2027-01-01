#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Attendance;

#[contractimpl]
impl Attendance {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn mark(e: Env, participant: Address, event: u32) {
        manage(&e);
        assert!(event > 0 && event <= cap(&e), "Unknown event");
        let data = e.storage().persistent();
        let key = (participant.clone(), event);
        assert!(!data.has(&key), "Already attended");
        data.set(&key, &e.ledger().timestamp());
        add(&e, &participant, 1);
    }

    pub fn attended(e: Env, participant: Address, event: u32) -> bool {
        e.storage().persistent().has(&(participant, event))
    }

    pub fn credits(e: Env, participant: Address) -> u32 {
        number(&e, &participant)
    }
    pub fn complete(e: Env, participant: Address) -> bool {
        number(&e, &participant) == cap(&e)
    }
}
