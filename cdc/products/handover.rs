#![no_std]
//! Two-step control transfer. The nominated operator must accept before the nomination expires.
mod service_common;
use service_common::*;
#[contract]
pub struct Handover;
#[contractimpl]
impl Handover {
    pub fn __constructor(e: Env, owner: Address, duration: u64) {
        init(&e, owner);
        period(&e, duration);
    }

    pub fn controller(e: Env) -> Address {
        get(&e, s!("owner"))
    }
    pub fn nominate(e: Env, to: Address) {
        admin(&e);
        assert!(Self::controller(e.clone()) != to && to != e.current_contract_address());
        put(&e, &s!("next"), &to);
        put(&e, &s!("end"), &until(&e))
    }
    pub fn nominated(e: Env) -> Address {
        assert!(now(&e) < read(&e, &s!("end")).unwrap_or(0u64));
        read(&e, &s!("next")).unwrap()
    }
    pub fn cancel(e: Env) {
        admin(&e);
        remove(&e, &s!("next"));
        remove(&e, &s!("end"))
    }
    pub fn accept(e: Env) {
        let to = Self::nominated(e.clone());
        to.require_auth();
        init(&e, to);
        remove(&e, &s!("next"));
        remove(&e, &s!("end"))
    }
}
