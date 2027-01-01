#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Mandate;

#[contractimpl]
impl Mandate {
    pub fn __constructor(e: Env, owner: Address, beneficiary: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
        partner(&e, beneficiary);
    }

    pub fn authorize(e: Env, scope: String) {
        manage(&e);
        check(&scope);
        let state = e.storage().instance();
        assert!(!state.has(&s!("scope")), "Scope is final");
        state.set(&s!("scope"), &scope);
    }

    pub fn record(e: Env, scope: String, reference: String) {
        second(&e).require_auth();
        check(&reference);
        assert!(
            Self::scope(e.clone()) == scope && Self::remaining(e.clone()) > 0,
            "No authority"
        );
        let data = e.storage().persistent();
        assert!(!data.has(&reference), "Already recorded");
        data.set(&reference, &e.ledger().timestamp());
        increment(&e, s!("acts"));
    }

    pub fn revoke(e: Env) {
        manage(&e);
        assert!(
            e.storage().instance().has(&s!("scope")) && !Self::revoked(e.clone()),
            "Unavailable"
        );
        e.storage().instance().set(&s!("revoked"), &true);
    }

    pub fn scope(e: Env) -> String {
        e.storage()
            .instance()
            .get(&s!("scope"))
            .expect("Not authorized")
    }

    pub fn remaining(e: Env) -> u32 {
        if Self::revoked(e.clone()) || !e.storage().instance().has(&s!("scope")) {
            0
        } else {
            cap(&e) - count(&e, s!("acts"))
        }
    }

    pub fn recorded(e: Env, reference: String) -> bool {
        e.storage().persistent().has(&reference)
    }
    pub fn revoked(e: Env) -> bool {
        e.storage().instance().has(&s!("revoked"))
    }
}
