#![no_std]
//! The operator appends immutable public entries and can permanently seal the log.
mod service_common;
use service_common::*;
#[contract]
pub struct Journal;
#[contractimpl]
impl Journal {
    pub fn __constructor(e: Env, owner: Address) {
        init(&e, owner);
    }

    pub fn append(e: Env, value: String) -> u32 {
        admin(&e);
        label(&value);
        assert!(!Self::sealed(e.clone()));
        let id = next(&e, &s!("size"));
        put(&e, &id, &value);
        id
    }
    pub fn size(e: Env) -> u32 {
        count(&e, &s!("size"))
    }
    pub fn entry(e: Env, id: u32) -> String {
        read(&e, &id).expect("Missing entry")
    }
    pub fn seal(e: Env) {
        admin(&e);
        assert!(Self::size(e.clone()) > 0);
        put(&e, &s!("sealed"), &true)
    }
    pub fn sealed(e: Env) -> bool {
        has(&e, &s!("sealed"))
    }
}
