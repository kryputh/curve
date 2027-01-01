#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Prerequisite;

#[contractimpl]
impl Prerequisite {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn course(e: Env, prerequisite: u32) -> u32 {
        manage(&e);
        let id = increment(&e, s!("courses"));
        assert!(prerequisite < id, "Unknown prerequisite");
        e.storage().persistent().set(&id, &prerequisite);
        id
    }

    pub fn complete(e: Env, student: Address, id: u32) {
        manage(&e);
        assert!(Self::eligible(e.clone(), student.clone(), id), "Ineligible");
        e.storage().persistent().set(&(student, id), &true);
    }

    pub fn required(e: Env, id: u32) -> u32 {
        e.storage().persistent().get(&id).expect("Unknown course")
    }

    pub fn completed(e: Env, student: Address, id: u32) -> bool {
        e.storage().persistent().has(&(student, id))
    }

    pub fn eligible(e: Env, student: Address, id: u32) -> bool {
        let prerequisite = Self::required(e.clone(), id);
        !Self::completed(e.clone(), student.clone(), id)
            && (prerequisite == 0 || Self::completed(e, student, prerequisite))
    }
}
