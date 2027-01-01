#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Changeorder;

#[contractimpl]
impl Changeorder {
    pub fn __constructor(e: Env, owner: Address, beneficiary: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
        partner(&e, beneficiary);
    }

    pub fn propose(e: Env, reference: String, units: u32) {
        manage(&e);
        check(&reference);
        assert!(
            units > 0 && units <= Self::remaining(e.clone()),
            "Outside budget"
        );
        let data = e.storage().persistent();
        assert!(!data.has(&reference), "Duplicate order");
        data.set(&reference, &1u32);
        data.set(&(s!("units"), reference), &units);
    }

    pub fn decide(e: Env, reference: String, approve: bool) {
        second(&e).require_auth();
        assert!(number(&e, &reference) == 1, "Order unavailable");
        if approve {
            let units = Self::units(e.clone(), reference.clone());
            assert!(units <= Self::remaining(e.clone()), "Insufficient headroom");
            add(&e, &s!("used"), units);
        }
        e.storage()
            .persistent()
            .set(&reference, &(if approve { 2u32 } else { 3u32 }));
    }

    pub fn remaining(e: Env) -> u32 {
        cap(&e) - number(&e, &s!("used"))
    }
    pub fn status(e: Env, reference: String) -> u32 {
        number(&e, &reference)
    }
    pub fn units(e: Env, reference: String) -> u32 {
        number(&e, &(s!("units"), reference))
    }
}
