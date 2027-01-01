#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Syllabus;

#[contractimpl]
impl Syllabus {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn publish(e: Env, reference: String) -> u32 {
        manage(&e);
        check(&reference);
        let id = increment(&e, s!("published"));
        assert!(id <= cap(&e), "Syllabus complete");
        e.storage().persistent().set(&id, &reference);
        id
    }

    pub fn lesson(e: Env, id: u32) -> String {
        e.storage()
            .persistent()
            .get(&id)
            .expect("Lesson unpublished")
    }

    pub fn submit(e: Env, user: Address, id: u32, reference: String) {
        user.require_auth();
        check(&reference);
        assert!(
            id > 0 && id <= count(&e, s!("published")),
            "Unpublished lesson"
        );
        assert!(id - 1 == number(&e, &user), "Wrong lesson");
        let data = e.storage().persistent();
        let key = (s!("work"), user);
        assert!(!data.has(&key), "Submission pending");
        data.set(&key, &reference);
    }

    pub fn submission(e: Env, student: Address) -> String {
        e.storage()
            .persistent()
            .get(&(s!("work"), student))
            .expect("No submission")
    }

    pub fn review(e: Env, student: Address, id: u32, passed: bool) {
        manage(&e);
        let key = (s!("work"), student.clone());
        assert!(id > 0 && number(&e, &student) == id - 1, "Wrong lesson");
        assert!(e.storage().persistent().has(&key), "No submission");
        e.storage().persistent().remove(&key);
        if passed {
            add(&e, &student, 1);
        }
    }

    pub fn progress(e: Env, student: Address) -> u32 {
        number(&e, &student)
    }
}
