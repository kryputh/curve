#![no_std]
//! An administrator meters consumption per address in fixed time windows. Unused credits expire.
mod service_common;
use service_common::*;
#[contract]
pub struct Quota;
#[contractimpl]
impl Quota {
    pub fn __constructor(e: Env, owner: Address, capacity: u32, duration: u64) {
        init(&e, owner);
        cap(&e, capacity);
        period(&e, duration);
    }

    pub fn left(e: Env, user: Address) -> u32 {
        let epoch = now(&e) / get::<u64>(&e, s!("period"));
        let (last, used): (u64, u32) = read(&e, &user).unwrap_or((0, 0));
        limit(&e) - if epoch == last { used } else { 0 }
    }
    pub fn charge(e: Env, user: Address, units: u32) {
        admin(&e);
        let left = Self::left(e.clone(), user.clone());
        assert!(units > 0 && units <= left);
        put(
            &e,
            &user,
            &(
                now(&e) / get::<u64>(&e, s!("period")),
                limit(&e) - left + units,
            ),
        );
    }
}
