#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Seating;

#[contractimpl]
impl Seating {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        initialize(&env, owner);
        limit(&env, capacity);
    }

    pub fn seat(env: Env, user: Address) -> u32 {
        number(&env, &user)
    }
    pub fn holder(env: Env, seat: u32) -> Address {
        env.storage()
            .persistent()
            .get(&seat)
            .expect("Unassigned seat")
    }
    pub fn frozen(env: Env) -> bool {
        env.storage().instance().has(&s!("frozen"))
    }
    pub fn assign(env: Env, user: Address, seat: u32) {
        manage(&env);
        assert!(!Self::frozen(env.clone()) && seat > 0 && seat <= cap(&env));
        let data = env.storage().persistent();
        assert!(!data.has(&user) && !data.has(&seat));
        data.set(&user, &seat);
        data.set(&seat, &user);
    }
    pub fn offer(env: Env, user: Address, to: Address) {
        user.require_auth();
        assert!(user != to && !Self::frozen(env.clone()));
        let mine = number(&env, &user);
        let theirs = number(&env, &to);
        assert!(mine > 0 && theirs > 0);
        env.storage()
            .persistent()
            .set(&(s!("offer"), user), &(to, mine, theirs));
    }
    pub fn cancel(env: Env, user: Address) {
        user.require_auth();
        env.storage().persistent().remove(&(s!("offer"), user));
    }
    pub fn accept(env: Env, user: Address, from: Address, wanted: u32) {
        user.require_auth();
        assert!(!Self::frozen(env.clone()));
        let data = env.storage().persistent();
        let offer: (Address, u32, u32) = data.get(&(s!("offer"), from.clone())).expect("No offer");
        let mine = number(&env, &user);
        assert!(
            wanted > 0 && wanted == number(&env, &from) && offer == (user.clone(), wanted, mine),
            "Offer changed"
        );
        data.set(&user, &wanted);
        data.set(&wanted, &user);
        data.set(&from, &mine);
        data.set(&mine, &from);
        data.remove(&(s!("offer"), from));
        data.remove(&(s!("offer"), user));
    }
    pub fn freeze(env: Env) {
        manage(&env);
        env.storage().instance().set(&s!("frozen"), &true);
    }
}
