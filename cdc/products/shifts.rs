#![no_std]
//! An employer opens named shifts with limited seats. Workers can leave before the shift roster is locked.
mod service_common;
use service_common::*;
#[contract]
pub struct Shifts;
#[contractimpl]
impl Shifts {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        init(&e, owner);
        cap(&e, capacity);
    }

    pub fn post(e: Env, shift: String) {
        admin(&e);
        label(&shift);
        assert!(!has(&e, &shift));
        put(&e, &shift, &true)
    }
    pub fn lock(e: Env, shift: String) {
        admin(&e);
        assert!(has(&e, &shift));
        put(&e, &shift, &false)
    }
    pub fn filled(e: Env, shift: String) -> u32 {
        count(&e, &(s!("size"), shift))
    }
    pub fn booked(e: Env, shift: String, worker: Address) -> bool {
        has(&e, &(shift, worker))
    }
    pub fn join_shift(e: Env, user: Address, shift: String) {
        user.require_auth();
        assert!(read(&e, &shift) == Some(true) && !has(&e, &(shift.clone(), user.clone())));
        assert!(next(&e, &(s!("size"), shift.clone())) <= limit(&e));
        put(&e, &(shift, user), &true)
    }
    pub fn leave(e: Env, user: Address, shift: String) {
        user.require_auth();
        assert!(read(&e, &shift) == Some(true));
        remove(&e, &(shift.clone(), user));
        let k = (s!("size"), shift);
        put(&e, &k, &(count(&e, &k) - 1))
    }
}
