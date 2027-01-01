#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Delegation;

#[contractimpl]
impl Delegation {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn delegate(e: Env, user: Address, to: Address) {
        user.require_auth();
        assert!(
            user != to && to != e.current_contract_address(),
            "Invalid delegate"
        );
        let data = e.storage().persistent();
        assert!(!data.has(&user) && !data.has(&to), "Existing delegation");
        assert!(
            Self::backing(e.clone(), user.clone()) == 0,
            "Representative cannot delegate"
        );
        data.set(&user, &to);
        add(&e, &(s!("weight"), to), 1);
    }

    pub fn recall(e: Env, user: Address) {
        user.require_auth();
        let data = e.storage().persistent();
        let to: Address = data.get(&user).expect("No delegation");
        subtract(&e, &(s!("weight"), to), 1);
        data.remove(&user);
    }

    pub fn representative(e: Env, user: Address) -> Address {
        e.storage().persistent().get(&user).unwrap_or(user)
    }

    pub fn backing(e: Env, user: Address) -> u32 {
        number(&e, &(s!("weight"), user))
    }
}
