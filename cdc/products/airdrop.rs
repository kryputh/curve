#![no_std]
//! Allocate integer points to a list of recipients. Seal the list before claims. Unclaimed allocations expire at a common deadline.
mod service_common;
use service_common::*;
#[contract]
pub struct Airdrop;
#[contractimpl]
impl Airdrop {
    pub fn __constructor(e: Env, owner: Address, capacity: u32, duration: u64) {
        init(&e, owner);
        cap(&e, capacity);
        period(&e, duration);
    }

    pub fn assign(e: Env, to: Address, units: u32) {
        admin(&e);
        assert!(!Self::sealed(e.clone()) && units > 0 && !has(&e, &to));
        let n = count(&e, &s!("used")).checked_add(units).unwrap();
        assert!(n <= limit(&e));
        put(&e, &s!("used"), &n);
        put(&e, &to, &units)
    }
    pub fn sealed(e: Env) -> bool {
        has(&e, &s!("end"))
    }
    pub fn seal(e: Env) {
        admin(&e);
        assert!(!Self::sealed(e.clone()) && count(&e, &s!("used")) > 0);
        put(&e, &s!("end"), &until(&e))
    }
    pub fn claimed(e: Env, to: Address) -> bool {
        has(&e, &(s!("claim"), to))
    }
    pub fn allocation(e: Env, to: Address) -> u32 {
        count(&e, &to)
    }
    pub fn claim(e: Env, user: Address) -> u32 {
        user.require_auth();
        assert!(now(&e) < read(&e, &s!("end")).unwrap_or(0u64));
        let units = count(&e, &user);
        assert!(units > 0 && !Self::claimed(e.clone(), user.clone()));
        put(&e, &(s!("claim"), user), &true);
        units
    }
}
