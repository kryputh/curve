#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Witness;

#[contractimpl]
impl Witness {
    pub fn __constructor(e: Env, owner: Address, beneficiary: Address) {
        initialize(&e, owner);
        partner(&e, beneficiary);
    }

    pub fn declare(e: Env, reference: String) -> u32 {
        manage(&e);
        check(&reference);
        let id = increment(&e, s!("last"));
        e.storage().persistent().set(&id, &reference);
        id
    }

    pub fn attest(e: Env, id: u32, reference: String) {
        second(&e).require_auth();
        assert!(
            Self::statement(e.clone(), id) == reference,
            "Wrong statement"
        );
        let key = (s!("witness"), id);
        let data = e.storage().persistent();
        assert!(!data.has(&key), "Already witnessed");
        data.set(&key, &e.ledger().timestamp());
    }

    pub fn confirm(e: Env, id: u32) {
        manage(&e);
        assert!(
            Self::witnessed(e.clone(), id) && !Self::confirmed(e.clone(), id),
            "Unavailable"
        );
        e.storage()
            .persistent()
            .set(&(s!("confirm"), id), &e.ledger().timestamp());
    }

    pub fn statement(e: Env, id: u32) -> String {
        e.storage().persistent().get(&id).expect("No statement")
    }

    pub fn witnessed(e: Env, id: u32) -> bool {
        e.storage().persistent().has(&(s!("witness"), id))
    }
    pub fn confirmed(e: Env, id: u32) -> bool {
        e.storage().persistent().has(&(s!("confirm"), id))
    }
}
