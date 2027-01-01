#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Follows;

#[contractimpl]
impl Follows {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn follow(e: Env, user: Address, target: Address) {
        user.require_auth();
        assert!(user != target, "Cannot follow yourself");
        let key = (user.clone(), target.clone());
        let data = e.storage().persistent();
        assert!(
            !data.has(&key) && !Self::blocked(e.clone(), target.clone(), user),
            "Unavailable"
        );
        data.set(&key, &true);
        add(&e, &target, 1);
    }

    pub fn unfollow(e: Env, user: Address, target: Address) {
        user.require_auth();
        let key = (user, target.clone());
        let data = e.storage().persistent();
        assert!(data.has(&key), "Not following");
        data.remove(&key);
        subtract(&e, &target, 1);
    }

    pub fn block(e: Env, user: Address, follower: Address) {
        user.require_auth();
        let key = (follower.clone(), user.clone());
        let data = e.storage().persistent();
        if data.has(&key) {
            data.remove(&key);
            subtract(&e, &user, 1);
        }
        data.set(&(s!("block"), user, follower), &true);
    }

    pub fn unblock(e: Env, user: Address, follower: Address) {
        user.require_auth();
        e.storage()
            .persistent()
            .remove(&(s!("block"), user, follower));
    }

    pub fn following(e: Env, user: Address, target: Address) -> bool {
        e.storage().persistent().has(&(user, target))
    }

    pub fn followers(e: Env, target: Address) -> u32 {
        number(&e, &target)
    }
    pub fn blocked(e: Env, user: Address, follower: Address) -> bool {
        e.storage().persistent().has(&(s!("block"), user, follower))
    }
}
