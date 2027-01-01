#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Newsroom;

#[contractimpl]
impl Newsroom {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn publish(e: Env, reference: String) -> u32 {
        manage(&e);
        check(&reference);
        let id = increment(&e, s!("reports"));
        let data = e.storage().persistent();
        data.set(&id, &1u32);
        data.set(&(id, 1u32), &reference);
        id
    }

    pub fn correct(e: Env, id: u32, previous: u32, reference: String) -> u32 {
        manage(&e);
        check(&reference);
        assert!(!Self::retracted(e.clone(), id), "Retracted");
        assert!(
            previous > 0 && number(&e, &id) == previous,
            "Stale correction"
        );
        assert!(
            Self::edition(e.clone(), id, previous) != reference,
            "Unchanged"
        );
        let revision = add(&e, &id, 1);
        e.storage().persistent().set(&(id, revision), &reference);
        revision
    }

    pub fn retract(e: Env, id: u32) {
        manage(&e);
        assert!(
            number(&e, &id) > 0 && !Self::retracted(e.clone(), id),
            "Unavailable"
        );
        e.storage().persistent().set(&(s!("retract"), id), &true);
    }

    pub fn edition(e: Env, id: u32, revision: u32) -> String {
        e.storage()
            .persistent()
            .get(&(id, revision))
            .expect("Missing edition")
    }

    pub fn revision(e: Env, id: u32) -> u32 {
        number(&e, &id)
    }
    pub fn retracted(e: Env, id: u32) -> bool {
        e.storage().persistent().has(&(s!("retract"), id))
    }
}
