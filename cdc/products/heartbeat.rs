#![no_std]
//! An operator reports liveness. Anyone may record one outage per missed heartbeat window.
mod service_common;
use service_common::*;
#[contract]
pub struct Heartbeat;
#[contractimpl]
impl Heartbeat {
    pub fn __constructor(e: Env, owner: Address, duration: u64) {
        init(&e, owner);
        period(&e, duration);
    }

    pub fn ping(e: Env) {
        admin(&e);
        put(&e, &s!("end"), &until(&e));
    }
    pub fn alive(e: Env) -> bool {
        now(&e) < read(&e, &s!("end")).unwrap_or(0u64)
    }
    pub fn report(e: Env) {
        assert!(!Self::alive(e.clone()));
        remove(&e, &s!("end"));
        next(&e, &s!("outages"));
    }
    pub fn outages(e: Env) -> u32 {
        count(&e, &s!("outages"))
    }
}
