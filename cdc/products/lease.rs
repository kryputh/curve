#![no_std]
//! A caller holds a resource for a bounded interval. A monotonically increasing ticket prevents stale releases.
mod service_common;
use service_common::*;
#[contract]
pub struct Lease;
#[contractimpl]
impl Lease {
    pub fn __constructor(e: Env, duration: u64) {
        period(&e, duration);
    }

    pub fn active(e: Env) -> bool {
        now(&e) < read(&e, &s!("end")).unwrap_or(0u64)
    }
    pub fn ticket(e: Env) -> u32 {
        count(&e, &s!("ticket"))
    }
    pub fn acquire(e: Env, user: Address) -> u32 {
        user.require_auth();
        assert!(!Self::active(e.clone()));
        set(&e, s!("holder"), &user);
        put(&e, &s!("end"), &until(&e));
        next(&e, &s!("ticket"))
    }
    pub fn release(e: Env, user: Address, ticket: u32) {
        user.require_auth();
        assert!(
            Self::active(e.clone())
                && ticket == Self::ticket(e.clone())
                && user == get::<Address>(&e, s!("holder"))
        );
        remove(&e, &s!("end"));
    }
}
