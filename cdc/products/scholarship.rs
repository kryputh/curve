#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Scholarship;

#[contractimpl]
impl Scholarship {
    pub fn __constructor(e: Env, owner: Address, capacity: u32, duration: u64) {
        initialize(&e, owner);
        limit(&e, capacity);
        deadline(&e, duration);
    }

    pub fn apply(e: Env, student: Address, reference: String) {
        student.require_auth();
        active(&e);
        check(&reference);
        let data = e.storage().persistent();
        assert!(!data.has(&student), "Already applied");
        data.set(&student, &1u32);
        data.set(&(s!("ref"), student), &reference);
    }

    pub fn offer(e: Env, student: Address) {
        manage(&e);
        assert!(e.ledger().timestamp() >= end(&e), "Applications open");
        assert!(
            number(&e, &student) == 1 && Self::remaining(e.clone()) > 0,
            "Unavailable"
        );
        e.storage().persistent().set(&student, &2u32);
        increment(&e, s!("reserved"));
    }

    pub fn respond(e: Env, student: Address, accept: bool) {
        student.require_auth();
        assert!(number(&e, &student) == 2, "No offer");
        if !accept {
            decrement(&e, s!("reserved"));
        }
        e.storage()
            .persistent()
            .set(&student, &(if accept { 3u32 } else { 4u32 }));
    }

    pub fn status(e: Env, student: Address) -> u32 {
        number(&e, &student)
    }
    pub fn remaining(e: Env) -> u32 {
        cap(&e) - count(&e, s!("reserved"))
    }
    pub fn closes(e: Env) -> u64 {
        end(&e)
    }

    pub fn reference(e: Env, student: Address) -> String {
        e.storage()
            .persistent()
            .get(&(s!("ref"), student))
            .expect("No application")
    }
}
