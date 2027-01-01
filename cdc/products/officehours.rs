#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Officehours;

#[contractimpl]
impl Officehours {
    pub fn __constructor(e: Env, owner: Address, capacity: u32, duration: u64) {
        initialize(&e, owner);
        limit(&e, capacity);
        deadline(&e, duration);
    }

    pub fn book(e: Env, student: Address, slot: u32) {
        student.require_auth();
        active(&e);
        assert!(slot > 0 && slot <= cap(&e), "Unknown slot");
        let data = e.storage().persistent();
        assert!(!data.has(&slot), "Already reserved");
        let old = number(&e, &student);
        if old > 0 {
            data.remove(&old);
        }
        data.set(&slot, &student);
        data.set(&student, &slot);
    }

    pub fn cancel(e: Env, student: Address) {
        student.require_auth();
        active(&e);
        let data = e.storage().persistent();
        let slot: u32 = data.get(&student).expect("No booking");
        data.remove(&student);
        data.remove(&slot);
    }

    pub fn complete(e: Env, slot: u32) {
        manage(&e);
        assert!(e.ledger().timestamp() >= end(&e), "Booking open");
        let data = e.storage().persistent();
        let student: Address = data.get(&slot).expect("Unreserved slot");
        let key = (s!("attended"), student);
        assert!(!data.has(&key), "Attendance already recorded");
        data.set(&key, &true);
    }

    pub fn reserved(e: Env, slot: u32) -> bool {
        e.storage().persistent().has(&slot)
    }
    pub fn appointment(e: Env, student: Address) -> u32 {
        number(&e, &student)
    }
    pub fn closes(e: Env) -> u64 {
        end(&e)
    }
    pub fn attended(e: Env, student: Address) -> bool {
        e.storage().persistent().has(&(s!("attended"), student))
    }
}
