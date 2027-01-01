#![no_std]
//! A guardian can trip an emergency stop. Only the operator can reset it after a minimum pause. Consumers check the open flag.
mod service_common;
use service_common::*;
#[contract]
pub struct Circuit;
#[contractimpl]
impl Circuit {
    pub fn __constructor(e: Env, owner: Address, beneficiary: Address, duration: u64) {
        init(&e, owner);
        assert!(beneficiary != get::<Address>(&e, s!("owner")));
        set(&e, s!("second"), &beneficiary);
        period(&e, duration);
    }

    pub fn trip(e: Env) {
        get::<Address>(&e, s!("second")).require_auth();
        assert!(!Self::open(e.clone()));
        put(&e, &s!("end"), &until(&e));
    }
    pub fn open(e: Env) -> bool {
        has(&e, &s!("end"))
    }
    pub fn resets(e: Env) -> u64 {
        read(&e, &s!("end")).expect("No active stop")
    }
    pub fn reset(e: Env) {
        admin(&e);
        assert!(now(&e) >= Self::resets(e.clone()));
        remove(&e, &s!("end"))
    }
}
