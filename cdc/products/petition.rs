#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Petition;

#[contractimpl]
impl Petition {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn publish(e: Env, reference: String) {
        manage(&e);
        check(&reference);
        let state = e.storage().instance();
        assert!(!state.has(&s!("text")), "Already published");
        state.set(&s!("text"), &reference);
    }

    pub fn reference(e: Env) -> String {
        e.storage()
            .instance()
            .get(&s!("text"))
            .expect("Unpublished")
    }

    pub fn sign(e: Env, user: Address) {
        user.require_auth();
        assert!(e.storage().instance().has(&s!("text")), "Unpublished");
        assert!(!Self::reached(e.clone()), "Sealed");
        let data = e.storage().persistent();
        assert!(!data.has(&user), "Already signed");
        data.set(&user, &true);
        increment(&e, s!("signed"));
    }

    pub fn unsign(e: Env, user: Address) {
        user.require_auth();
        assert!(!Self::reached(e.clone()), "Sealed");
        let data = e.storage().persistent();
        assert!(data.has(&user), "No signature");
        data.remove(&user);
        decrement(&e, s!("signed"));
    }

    pub fn signed(e: Env, user: Address) -> bool {
        e.storage().persistent().has(&user)
    }
    pub fn signatures(e: Env) -> u32 {
        count(&e, s!("signed"))
    }
    pub fn reached(e: Env) -> bool {
        count(&e, s!("signed")) == cap(&e)
    }
}
