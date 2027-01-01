#![no_std]
//! Issue independent expiring credit lots. Each lot can be spent in parts by its assigned holder until expiry.
mod service_common;
use service_common::*;
#[contract]
pub struct Batchcredit;
#[contractimpl]
impl Batchcredit {
    pub fn __constructor(e: Env, owner: Address, duration: u64) {
        init(&e, owner);
        period(&e, duration);
    }

    pub fn issue(e: Env, to: Address, units: u32) -> u32 {
        admin(&e);
        assert!(units > 0);
        let id = next(&e, &s!("id"));
        put(&e, &id, &to);
        put(&e, &(s!("units"), id), &units);
        put(&e, &(s!("end"), id), &until(&e));
        id
    }
    pub fn expires(e: Env, id: u32) -> u64 {
        read(&e, &(s!("end"), id)).expect("Unknown lot")
    }
    pub fn remaining(e: Env, id: u32) -> u32 {
        if now(&e) >= Self::expires(e.clone(), id) {
            0
        } else {
            count(&e, &(s!("units"), id))
        }
    }
    pub fn consume(e: Env, user: Address, id: u32, units: u32) {
        user.require_auth();
        assert!(Some(user) == read(&e, &id) && units > 0);
        let left = Self::remaining(e.clone(), id).checked_sub(units).unwrap();
        put(&e, &(s!("units"), id), &left)
    }
}
