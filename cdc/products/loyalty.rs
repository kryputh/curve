#![no_std]
//! A merchant records purchases once. Each threshold of accumulated stamps can be exchanged for a recorded reward.
mod service_common;
use service_common::*;
#[contract]
pub struct Loyalty;
#[contractimpl]
impl Loyalty {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        init(&e, owner);
        cap(&e, capacity);
    }

    pub fn stamp(e: Env, to: Address, order: String) {
        admin(&e);
        label(&order);
        assert!(!has(&e, &order));
        put(&e, &order, &to);
        next(&e, &to);
    }
    pub fn stamps(e: Env, customer: Address) -> u32 {
        count(&e, &customer)
    }
    pub fn rewards(e: Env, customer: Address) -> u32 {
        count(&e, &(s!("reward"), customer))
    }
    pub fn redeem(e: Env, user: Address) -> u32 {
        user.require_auth();
        let left = count(&e, &user)
            .checked_sub(limit(&e))
            .expect("Insufficient stamps");
        put(&e, &user, &left);
        next(&e, &(s!("reward"), user))
    }
}
