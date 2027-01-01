#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Plusone;

#[contractimpl]
impl Plusone {
    pub fn __constructor(env: Env, owner: Address) {
        initialize(&env, owner);
    }

    pub fn invite(env: Env, user: Address) {
        manage(&env);
        assert!(!Self::admitted(env.clone(), user.clone()));
        env.storage().persistent().set(&(s!("invite"), user), &true);
    }
    pub fn invited(env: Env, user: Address) -> bool {
        env.storage().persistent().has(&(s!("invite"), user))
    }
    pub fn admitted(env: Env, user: Address) -> bool {
        env.storage().persistent().has(&(s!("admitted"), user))
    }
    pub fn companion(env: Env, user: Address) -> Address {
        env.storage()
            .persistent()
            .get(&(s!("guest"), user))
            .expect("No companion")
    }
    pub fn nominate(env: Env, user: Address, guest: Address) {
        user.require_auth();
        assert!(guest != user && Self::invited(env.clone(), user.clone()));
        assert!(
            !Self::admitted(env.clone(), user.clone())
                && !Self::admitted(env.clone(), guest.clone())
        );
        env.storage().persistent().set(&(s!("guest"), user), &guest);
    }
    pub fn clear(env: Env, user: Address) {
        user.require_auth();
        assert!(!Self::admitted(env.clone(), user.clone()));
        env.storage().persistent().remove(&(s!("guest"), user));
    }
    pub fn admit(env: Env, user: Address, guest: Address) {
        manage(&env);
        let data = env.storage().persistent();
        assert!(
            Self::invited(env.clone(), user.clone()) && !Self::admitted(env.clone(), user.clone())
        );
        assert!(
            Self::companion(env.clone(), user.clone()) == guest
                && !Self::admitted(env.clone(), guest.clone())
        );
        data.set(&(s!("admitted"), user), &true);
        data.set(&(s!("admitted"), guest), &true);
    }
    pub fn solo(env: Env, user: Address) {
        manage(&env);
        assert!(
            Self::invited(env.clone(), user.clone()) && !Self::admitted(env.clone(), user.clone())
        );
        let data = env.storage().persistent();
        data.remove(&(s!("guest"), user.clone()));
        data.set(&(s!("admitted"), user), &true);
    }
}
