#![no_std]
//! An issuer creates prepaid service units. Only the holder can authorize a redemption against an unused receipt.
mod service_common;
use service_common::*;
#[contract]
pub struct Voucherbook;
#[contractimpl]
impl Voucherbook {
    pub fn __constructor(e: Env, owner: Address) {
        init(&e, owner);
    }

    pub fn balance(e: Env, holder: Address) -> u32 {
        count(&e, &holder)
    }
    pub fn issue(e: Env, to: Address, units: u32) {
        admin(&e);
        assert!(units > 0);
        put(&e, &to, &count(&e, &to).checked_add(units).unwrap())
    }
    pub fn spend(e: Env, user: Address, receipt: String, units: u32) {
        user.require_auth();
        label(&receipt);
        assert!(units > 0 && !has(&e, &(user.clone(), receipt.clone())));
        put(&e, &user, &count(&e, &user).checked_sub(units).unwrap());
        put(&e, &(user, receipt), &units)
    }
    pub fn redeemed(e: Env, holder: Address, receipt: String) -> u32 {
        count(&e, &(holder, receipt))
    }
}
