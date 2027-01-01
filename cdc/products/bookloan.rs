#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Bookloan;

#[contractimpl]
impl Bookloan {
    pub fn __constructor(e: Env, owner: Address, capacity: u32, duration: u64) {
        initialize(&e, owner);
        limit(&e, capacity);
        assert!(duration > 0, "Invalid period");
        e.storage().instance().set(&s!("period"), &duration);
    }

    pub fn checkout(e: Env, copy: u32, reader: Address) {
        manage(&e);
        assert!(copy > 0 && copy <= cap(&e), "Unknown copy");
        let data = e.storage().persistent();
        assert!(!data.has(&copy), "Already on loan");
        let period: u64 = e.storage().instance().get(&s!("period")).unwrap();
        let due = e
            .ledger()
            .timestamp()
            .checked_add(period)
            .expect("Date overflow");
        data.set(&copy, &reader);
        data.set(&(s!("due"), copy), &due);
    }

    pub fn renew(e: Env, copy: u32) {
        manage(&e);
        let data = e.storage().persistent();
        let key = (s!("renewed"), copy);
        assert!(
            !data.has(&key) && !Self::overdue(e.clone(), copy),
            "Renewal denied"
        );
        let period: u64 = e.storage().instance().get(&s!("period")).unwrap();
        let due = Self::due(e.clone(), copy)
            .checked_add(period)
            .expect("Date overflow");
        data.set(&(s!("due"), copy), &due);
        data.set(&key, &true);
    }

    pub fn checkin(e: Env, copy: u32) {
        manage(&e);
        let data = e.storage().persistent();
        assert!(data.has(&copy), "No active loan");
        data.remove(&copy);
        data.remove(&(s!("due"), copy));
        data.remove(&(s!("renewed"), copy));
    }

    pub fn borrowed(e: Env, copy: u32) -> bool {
        e.storage().persistent().has(&copy)
    }
    pub fn borrower(e: Env, copy: u32) -> Address {
        e.storage().persistent().get(&copy).expect("No active loan")
    }

    pub fn due(e: Env, copy: u32) -> u64 {
        e.storage()
            .persistent()
            .get(&(s!("due"), copy))
            .expect("No active loan")
    }

    pub fn overdue(e: Env, copy: u32) -> bool {
        e.ledger().timestamp() >= Self::due(e.clone(), copy)
    }
}
