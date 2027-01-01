#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Exam;

#[contractimpl]
impl Exam {
    pub fn __constructor(e: Env, owner: Address, duration: u64) {
        initialize(&e, owner);
        assert!(duration > 0, "Invalid period");
        e.storage().instance().set(&s!("period"), &duration);
    }

    pub fn invite(e: Env, student: Address) {
        manage(&e);
        let data = e.storage().persistent();
        assert!(!data.has(&student), "Existing invitation");
        data.set(&student, &0u64);
    }

    pub fn start(e: Env, student: Address) {
        student.require_auth();
        let data = e.storage().persistent();
        let current: u64 = data.get(&student).expect("Not invited");
        assert!(current == 0, "Attempt started");
        let period: u64 = e.storage().instance().get(&s!("period")).unwrap();
        let end = e
            .ledger()
            .timestamp()
            .checked_add(period)
            .expect("Date overflow");
        data.set(&student, &end);
    }

    pub fn submit(e: Env, student: Address, reference: String) {
        student.require_auth();
        check(&reference);
        assert!(
            e.ledger().timestamp() < Self::expires(e.clone(), student.clone()),
            "Attempt unavailable"
        );
        let key = (s!("answer"), student);
        let data = e.storage().persistent();
        assert!(!data.has(&key), "Already submitted");
        data.set(&key, &reference);
    }

    pub fn submitted(e: Env, student: Address) -> bool {
        e.storage().persistent().has(&(s!("answer"), student))
    }

    pub fn expires(e: Env, student: Address) -> u64 {
        e.storage().persistent().get(&student).expect("Not invited")
    }

    pub fn answer(e: Env, student: Address) -> String {
        e.storage()
            .persistent()
            .get(&(s!("answer"), student))
            .expect("No submission")
    }
}
