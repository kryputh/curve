#![no_std]
//! A trusted publisher posts ordered unsigned readings. A consumer can reject stale values automatically.
mod service_common;
use service_common::*;
#[contract]
pub struct Feed;
#[contractimpl]
impl Feed {
    pub fn __constructor(e: Env, owner: Address, duration: u64) {
        init(&e, owner);
        period(&e, duration);
    }

    pub fn sequence(e: Env) -> u32 {
        count(&e, &s!("seq"))
    }
    pub fn publish(e: Env, sequence: u32, value: u32) {
        admin(&e);
        assert!(next(&e, &s!("seq")) == sequence);
        set(&e, s!("value"), &value);
        put(&e, &s!("end"), &until(&e))
    }
    pub fn fresh(e: Env) -> bool {
        now(&e) < read(&e, &s!("end")).unwrap_or(0u64)
    }
    pub fn latest(e: Env) -> u32 {
        assert!(Self::fresh(e.clone()), "Stale feed");
        get(&e, s!("value"))
    }
}
