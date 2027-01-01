#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Ratings;

#[contractimpl]
impl Ratings {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn permit(e: Env, user: Address, item: String) {
        manage(&e);
        check(&item);
        assert!(user != owner_of(&e), "Cannot rate your own listing");
        let key = (user, item);
        let data = e.storage().persistent();
        assert!(!data.has(&key), "Already permitted");
        data.set(&key, &0u32);
    }

    pub fn rate(e: Env, user: Address, item: String, stars: u32) {
        user.require_auth();
        assert!((1..=5).contains(&stars), "Expected 1 to 5 stars");
        let key = (user, item.clone());
        let data = e.storage().persistent();
        let old: u32 = data.get(&key).expect("Not eligible");
        if old == 0 {
            add(&e, &item, 1);
        }
        let total = (s!("total"), item);
        let previous: u64 = data.get(&total).unwrap_or(0);
        data.set(&total, &(previous - u64::from(old) + u64::from(stars)));
        data.set(&key, &stars);
    }

    pub fn score(e: Env, user: Address, item: String) -> u32 {
        number(&e, &(user, item))
    }
    pub fn reviews(e: Env, item: String) -> u32 {
        number(&e, &item)
    }

    /// Integer hundredths of a star, rounded down.
    pub fn average(e: Env, item: String) -> u32 {
        let n = number(&e, &item);
        assert!(n > 0, "No ratings");
        let total: u64 = e.storage().persistent().get(&(s!("total"), item)).unwrap();
        (total * 100 / u64::from(n)) as u32
    }
}
