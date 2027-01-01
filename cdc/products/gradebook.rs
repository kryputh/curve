#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Gradebook;

#[contractimpl]
impl Gradebook {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn grade(e: Env, student: Address, task: u32, points: u32) {
        manage(&e);
        assert!(
            task > 0 && task <= cap(&e) && points <= 100,
            "Invalid grade"
        );
        let data = e.storage().persistent();
        let key = (student.clone(), task);
        assert!(!data.has(&key), "Already graded");
        data.set(&key, &points);
        add(&e, &student, 1);
        let total = (s!("total"), student);
        let previous: u64 = data.get(&total).unwrap_or(0);
        data.set(&total, &(previous + u64::from(points)));
    }

    pub fn score(e: Env, student: Address, task: u32) -> u32 {
        e.storage()
            .persistent()
            .get(&(student, task))
            .expect("Missing grade")
    }

    pub fn graded(e: Env, student: Address) -> u32 {
        number(&e, &student)
    }

    pub fn average(e: Env, student: Address) -> u32 {
        assert!(number(&e, &student) == cap(&e), "Grading incomplete");
        let total: u64 = e
            .storage()
            .persistent()
            .get(&(s!("total"), student))
            .unwrap();
        (total / u64::from(cap(&e))) as u32
    }
}
