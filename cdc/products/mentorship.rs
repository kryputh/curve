#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Mentorship;

#[contractimpl]
impl Mentorship {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn request(e: Env, student: Address, mentor: Address) {
        student.require_auth();
        let data = e.storage().persistent();
        assert!(
            student != mentor && !data.has(&student),
            "Already matched or invalid mentor"
        );
        data.set(&student, &mentor);
    }

    pub fn accept(e: Env, user: Address, student: Address) {
        user.require_auth();
        let data = e.storage().persistent();
        assert!(
            Self::mentor(e.clone(), student.clone()) == user,
            "No request"
        );
        let key = (s!("active"), student);
        assert!(
            !data.has(&key) && Self::available(e.clone(), user.clone()) > 0,
            "Unavailable"
        );
        data.set(&key, &true);
        add(&e, &(s!("count"), user), 1);
    }

    pub fn withdraw(e: Env, student: Address) {
        student.require_auth();
        let mentor = Self::mentor(e.clone(), student.clone());
        let key = (s!("active"), student.clone());
        let data = e.storage().persistent();
        if data.has(&key) {
            subtract(&e, &(s!("count"), mentor), 1);
            data.remove(&key);
        }
        data.remove(&student);
    }

    pub fn dismiss(e: Env, user: Address, student: Address) {
        user.require_auth();
        assert!(
            Self::mentor(e.clone(), student.clone()) == user,
            "Not your student"
        );
        let data = e.storage().persistent();
        let key = (s!("active"), student.clone());
        if data.has(&key) {
            subtract(&e, &(s!("count"), user), 1);
            data.remove(&key);
        }
        data.remove(&student);
    }

    pub fn mentor(e: Env, student: Address) -> Address {
        e.storage()
            .persistent()
            .get(&student)
            .expect("No mentor requested")
    }

    pub fn active_match(e: Env, student: Address) -> bool {
        e.storage().persistent().has(&(s!("active"), student))
    }

    pub fn available(e: Env, user: Address) -> u32 {
        cap(&e) - number(&e, &(s!("count"), user))
    }
}
