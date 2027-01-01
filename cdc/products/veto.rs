#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Veto;

#[contractimpl]
impl Veto {
    pub fn __constructor(e: Env, owner: Address, beneficiary: Address, duration: u64) {
        initialize(&e, owner);
        assert!(duration > 0, "Invalid duration");
        e.storage().instance().set(&s!("duration"), &duration);
        partner(&e, beneficiary);
    }

    pub fn publish(e: Env, reference: String) {
        manage(&e);
        check(&reference);
        let state = e.storage().instance();
        assert!(!state.has(&s!("text")), "Resolution already published");
        // The full delay starts at publication even when deployment occurred earlier.
        let duration: u64 = state.get(&s!("duration")).unwrap();
        deadline(&e, duration);
        state.set(&s!("text"), &reference);
    }

    pub fn block(e: Env) {
        second(&e).require_auth();
        active(&e);
        let state = e.storage().instance();
        assert!(
            state.has(&s!("text")) && !state.has(&s!("blocked")),
            "Unavailable"
        );
        state.set(&s!("blocked"), &true);
    }

    pub fn blocked(e: Env) -> bool {
        e.storage().instance().has(&s!("blocked"))
    }

    pub fn expires(e: Env) -> u64 {
        assert!(e.storage().instance().has(&s!("text")), "Unpublished");
        end(&e)
    }

    pub fn effective(e: Env) -> bool {
        e.storage().instance().has(&s!("text"))
            && e.ledger().timestamp() >= end(&e)
            && !Self::blocked(e)
    }

    pub fn reference(e: Env) -> String {
        e.storage()
            .instance()
            .get(&s!("text"))
            .expect("Unpublished")
    }
}
