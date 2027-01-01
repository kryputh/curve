#![no_std]
//! An issuer assigns single-use public voucher serials to recipients. Revoked or spent serials cannot be reissued.
mod service_common;
use service_common::*;
#[contract]
pub struct Redemption;
#[contractimpl]
impl Redemption {
    pub fn __constructor(e: Env, owner: Address) {
        init(&e, owner);
    }

    pub fn issue(e: Env, serial: String, to: Address) {
        admin(&e);
        label(&serial);
        assert!(!has(&e, &serial));
        put(&e, &serial, &to);
        put(&e, &(s!("status"), serial), &1u32)
    }
    pub fn status(e: Env, serial: String) -> u32 {
        count(&e, &(s!("status"), serial))
    }
    pub fn redeem(e: Env, user: Address, serial: String) {
        user.require_auth();
        assert!(Some(user) == read(&e, &serial) && Self::status(e.clone(), serial.clone()) == 1);
        put(&e, &(s!("status"), serial), &2u32)
    }
    pub fn void(e: Env, serial: String) {
        admin(&e);
        assert!(Self::status(e.clone(), serial.clone()) == 1);
        put(&e, &(s!("status"), serial), &3u32)
    }
}
