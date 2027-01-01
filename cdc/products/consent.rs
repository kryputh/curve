#![no_std]
//! Each user grants a recipient access for a specific purpose until expiry. Either party can terminate the grant. Records are public.
mod service_common;
use service_common::*;
#[contract]
pub struct Consent;
#[contractimpl]
impl Consent {
    pub fn __constructor(e: Env, duration: u64) {
        period(&e, duration);
    }

    pub fn permit(e: Env, user: Address, to: Address, purpose: String) {
        user.require_auth();
        label(&purpose);
        assert!(user != to);
        put(&e, &(user, to, purpose), &until(&e));
    }
    pub fn allowed(e: Env, subject: Address, to: Address, purpose: String) -> bool {
        now(&e) < read(&e, &(subject, to, purpose)).unwrap_or(0u64)
    }
    pub fn revoke(e: Env, user: Address, to: Address, purpose: String) {
        user.require_auth();
        remove(&e, &(user, to, purpose))
    }
    pub fn decline(e: Env, user: Address, subject: Address, purpose: String) {
        user.require_auth();
        remove(&e, &(subject, user, purpose))
    }
}
