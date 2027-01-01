#![no_std]
//! Issue and transfer integer units with a hard lifetime issuance cap. Burning does not restore issuance capacity.
mod service_common;
use service_common::*;
#[contract]
pub struct Capped;
#[contractimpl]
impl Capped {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        init(&e, owner);
        cap(&e, capacity);
    }

    pub fn issued(e: Env) -> u32 {
        count(&e, &s!("minted"))
    }
    pub fn supply(e: Env) -> u32 {
        Self::issued(e.clone()) - count(&e, &s!("burned"))
    }
    pub fn balance(e: Env, holder: Address) -> u32 {
        count(&e, &holder)
    }
    pub fn mint(e: Env, to: Address, units: u32) {
        admin(&e);
        assert!(units > 0 && to != e.current_contract_address());
        let n = Self::issued(e.clone()).checked_add(units).unwrap();
        assert!(n <= limit(&e));
        put(&e, &s!("minted"), &n);
        put(&e, &to, &(count(&e, &to) + units))
    }
    pub fn transfer(e: Env, user: Address, to: Address, units: u32) {
        user.require_auth();
        assert!(user != to && units > 0 && to != e.current_contract_address());
        put(&e, &user, &count(&e, &user).checked_sub(units).unwrap());
        put(&e, &to, &(count(&e, &to) + units))
    }
    pub fn burn(e: Env, user: Address, units: u32) {
        user.require_auth();
        assert!(units > 0);
        put(&e, &user, &count(&e, &user).checked_sub(units).unwrap());
        put(&e, &s!("burned"), &(count(&e, &s!("burned")) + units))
    }
}
