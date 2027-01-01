#![no_std]
//! A manager credits leave days. A worker requests days and a manager settles the reservation by confirming or restoring days.
mod service_common;
use service_common::*;
#[contract]
pub struct Leavebank;
#[contractimpl]
impl Leavebank {
    pub fn __constructor(e: Env, owner: Address) {
        init(&e, owner);
    }

    pub fn credit(e: Env, worker: Address, days: u32) {
        admin(&e);
        assert!(days > 0);
        let n = count(&e, &worker).checked_add(days).unwrap();
        assert!(n
            .checked_add(Self::pending(e.clone(), worker.clone()))
            .is_some());
        put(&e, &worker, &n)
    }
    pub fn available(e: Env, worker: Address) -> u32 {
        count(&e, &worker)
    }
    pub fn pending(e: Env, worker: Address) -> u32 {
        count(&e, &(s!("req"), worker))
    }
    pub fn request(e: Env, user: Address, days: u32) {
        user.require_auth();
        assert!(days > 0 && Self::pending(e.clone(), user.clone()) == 0);
        put(&e, &user, &count(&e, &user).checked_sub(days).unwrap());
        put(&e, &(s!("req"), user), &days)
    }
    pub fn cancel(e: Env, user: Address) {
        user.require_auth();
        restore(&e, user)
    }
    pub fn decide(e: Env, worker: Address, approve: bool) {
        admin(&e);
        if approve {
            remove(&e, &(s!("req"), worker))
        } else {
            restore(&e, worker)
        }
    }
}
fn restore(e: &Env, worker: Address) {
    let k = (s!("req"), worker.clone());
    let n = count(e, &k);
    remove(e, &k);
    put(e, &worker, &(count(e, &worker) + n))
}
