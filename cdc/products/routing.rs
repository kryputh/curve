#![no_std]
//! The operator cycles through a fixed set of distinct destinations to assign jobs in round-robin order.
mod service_common;
use service_common::*;
#[contract]
pub struct Routing;
#[contractimpl]
impl Routing {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        init(&e, owner);
        cap(&e, capacity);
    }

    pub fn add(e: Env, to: Address) {
        admin(&e);
        assert!(!has(&e, &to));
        let n = next(&e, &s!("size"));
        assert!(n <= limit(&e));
        put(&e, &n, &to);
        put(&e, &to, &n)
    }
    pub fn cursor(e: Env) -> u32 {
        count(&e, &s!("cursor"))
    }
    pub fn destination(e: Env, job: String) -> Address {
        read(&e, &job).expect("Unassigned")
    }
    pub fn assign(e: Env, job: String) -> Address {
        admin(&e);
        label(&job);
        assert!(!has(&e, &job) && count(&e, &s!("size")) == limit(&e));
        let i = Self::cursor(e.clone());
        let addr: Address = read(&e, &(i + 1)).unwrap();
        put(&e, &job, &addr);
        put(&e, &s!("cursor"), &((i + 1) % limit(&e)));
        addr
    }
}
