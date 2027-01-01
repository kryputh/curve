#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Circle;

#[contractimpl]
impl Circle {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn invite(e: Env, user: Address, guest: Address) {
        user.require_auth();
        assert!(Self::member(e.clone(), user.clone()), "Not a member");
        assert!(!Self::member(e.clone(), guest.clone()), "Already a member");
        e.storage().persistent().set(
            &(
                s!("invite"),
                Self::generation(e.clone(), user.clone()),
                user,
                guest,
            ),
            &true,
        );
    }

    pub fn cancel(e: Env, user: Address, guest: Address) {
        user.require_auth();
        e.storage().persistent().remove(&(
            s!("invite"),
            Self::generation(e.clone(), user.clone()),
            user,
            guest,
        ));
    }

    pub fn join(e: Env, user: Address, sponsor: Address) {
        user.require_auth();
        assert!(Self::members(e.clone()) < cap(&e), "Circle full");
        assert!(
            Self::member(e.clone(), sponsor.clone()),
            "Sponsor unavailable"
        );
        assert!(!Self::member(e.clone(), user.clone()), "Already a member");
        let data = e.storage().persistent();
        let key = (
            s!("invite"),
            Self::generation(e.clone(), sponsor.clone()),
            sponsor.clone(),
            user.clone(),
        );
        assert!(data.has(&key), "No invitation");
        data.remove(&key);
        data.set(&user, &sponsor);
        add(&e, &(s!("joined"), user), 1);
        add(&e, &(s!("children"), sponsor), 1);
        increment(&e, s!("guests"));
    }

    pub fn leave(e: Env, user: Address) {
        user.require_auth();
        assert!(
            Self::dependents(e.clone(), user.clone()) == 0,
            "Active dependents"
        );
        let sponsor = Self::sponsor(e.clone(), user.clone());
        subtract(&e, &(s!("children"), sponsor), 1);
        e.storage().persistent().remove(&user);
        decrement(&e, s!("guests"));
    }

    pub fn sponsor(e: Env, user: Address) -> Address {
        e.storage().persistent().get(&user).expect("No sponsor")
    }

    pub fn generation(e: Env, user: Address) -> u32 {
        number(&e, &(s!("joined"), user))
    }
    pub fn dependents(e: Env, user: Address) -> u32 {
        number(&e, &(s!("children"), user))
    }
    pub fn members(e: Env) -> u32 {
        count(&e, s!("guests")) + 1
    }
    pub fn member(e: Env, user: Address) -> bool {
        user == owner_of(&e) || e.storage().persistent().has(&user)
    }
}
