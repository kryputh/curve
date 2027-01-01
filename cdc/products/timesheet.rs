#![no_std]
//! An employee submits minutes by date reference. The manager approves or rejects each entry once. Rejected minutes can be corrected.
mod service_common;
use service_common::*;
#[contract]
pub struct Timesheet;
#[contractimpl]
impl Timesheet {
    pub fn __constructor(e: Env, owner: Address) {
        init(&e, owner);
    }

    pub fn submit(e: Env, user: Address, day: String, minutes: u32) {
        user.require_auth();
        label(&day);
        assert!(user != get::<Address>(&e, s!("owner")) && (1..=1440).contains(&minutes));
        let k = (user, day);
        assert!(matches!(count(&e, &k), 0 | 3));
        put(&e, &k, &1u32);
        put(&e, &(s!("min"), k), &minutes)
    }
    pub fn review(e: Env, worker: Address, day: String, accept: bool) {
        admin(&e);
        let k = (worker.clone(), day);
        assert!(count(&e, &k) == 1);
        if accept {
            let total = count(&e, &worker)
                .checked_add(count(&e, &(s!("min"), k.clone())))
                .unwrap();
            put(&e, &worker, &total)
        }
        put(&e, &k, &if accept { 2u32 } else { 3u32 })
    }
    pub fn approved(e: Env, worker: Address) -> u32 {
        count(&e, &worker)
    }
    pub fn status(e: Env, worker: Address, day: String) -> u32 {
        count(&e, &(worker, day))
    }
    pub fn minutes(e: Env, worker: Address, day: String) -> u32 {
        count(&e, &(s!("min"), (worker, day)))
    }
}
