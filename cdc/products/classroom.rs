#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Classroom;

#[contractimpl]
impl Classroom {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn invite(e: Env, student: Address) {
        manage(&e);
        assert!(!e.storage().instance().has(&s!("closed")), "Closed");
        assert!(number(&e, &student) == 0, "Already invited");
        e.storage().persistent().set(&student, &1u32);
    }

    pub fn enroll(e: Env, student: Address) {
        student.require_auth();
        assert!(!e.storage().instance().has(&s!("closed")), "Closed");
        assert!(
            number(&e, &student) == 1 && Self::remaining(e.clone()) > 0,
            "No seat"
        );
        e.storage().persistent().set(&student, &2u32);
        increment(&e, s!("filled"));
    }

    pub fn drop(e: Env, student: Address) {
        student.require_auth();
        assert!(Self::enrolled(e.clone(), student.clone()), "Not enrolled");
        e.storage().persistent().remove(&student);
        decrement(&e, s!("filled"));
    }

    pub fn close(e: Env) {
        manage(&e);
        e.storage().instance().set(&s!("closed"), &true);
    }

    pub fn enrolled(e: Env, student: Address) -> bool {
        number(&e, &student) == 2
    }
    pub fn invited(e: Env, student: Address) -> bool {
        number(&e, &student) == 1 && !e.storage().instance().has(&s!("closed"))
    }
    pub fn remaining(e: Env) -> u32 {
        cap(&e) - count(&e, s!("filled"))
    }
}
