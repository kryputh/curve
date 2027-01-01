#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Bookkeeping;

#[contractimpl]
impl Bookkeeping {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn post(e: Env, reference: String, debit: u32, credit: u32, units: u32) {
        manage(&e);
        check(&reference);
        assert!(
            debit > 0 && debit <= cap(&e) && credit > 0 && credit <= cap(&e),
            "Unknown account"
        );
        assert!(debit != credit && units > 0, "Invalid posting");
        let data = e.storage().persistent();
        assert!(!data.has(&reference), "Duplicate posting");
        // Bound cumulative units so that all possible reversals still fit u32.
        add(&e, &s!("volume"), units);
        add(&e, &(s!("debit"), debit), units);
        add(&e, &(s!("credit"), credit), units);
        data.set(&reference, &(debit, credit, units));
    }

    pub fn reverse(e: Env, reference: String) {
        manage(&e);
        let data = e.storage().persistent();
        let (debit, credit, units): (u32, u32, u32) = data.get(&reference).expect("Unknown entry");
        let key = (s!("reversed"), reference);
        assert!(!data.has(&key), "Already reversed");
        add(&e, &(s!("debit"), credit), units);
        add(&e, &(s!("credit"), debit), units);
        data.set(&key, &true);
    }

    pub fn debits(e: Env, account: u32) -> u32 {
        number(&e, &(s!("debit"), account))
    }
    pub fn credits(e: Env, account: u32) -> u32 {
        number(&e, &(s!("credit"), account))
    }
    pub fn reversed(e: Env, reference: String) -> bool {
        e.storage().persistent().has(&(s!("reversed"), reference))
    }
    pub fn posted(e: Env, reference: String) -> bool {
        e.storage().persistent().has(&reference)
    }
}
