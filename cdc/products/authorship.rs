#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Authorship;

#[contractimpl]
impl Authorship {
    pub fn __constructor(e: Env, owner: Address) {
        initialize(&e, owner);
    }

    pub fn propose(e: Env, user: Address, colleague: Address, reference: String) {
        user.require_auth();
        check(&reference);
        let data = e.storage().persistent();
        assert!(user != colleague && !data.has(&reference), "Unavailable");
        data.set(&reference, &user);
        data.set(&(s!("peer"), reference), &colleague);
    }

    pub fn retract(e: Env, user: Address, reference: String) {
        user.require_auth();
        assert!(
            Self::proposer(e.clone(), reference.clone()) == user,
            "Not proposer"
        );
        assert!(!Self::confirmed(e.clone(), reference.clone()), "Final");
        let data = e.storage().persistent();
        data.remove(&reference);
        data.remove(&(s!("peer"), reference));
    }

    pub fn confirm(e: Env, user: Address, reference: String, proposer: Address) {
        user.require_auth();
        assert!(
            Self::proposer(e.clone(), reference.clone()) == proposer,
            "Wrong proposer"
        );
        assert!(
            Self::collaborator(e.clone(), reference.clone()) == user,
            "Wrong collaborator"
        );
        let data = e.storage().persistent();
        let key = (s!("sealed"), reference);
        assert!(!data.has(&key), "Final");
        data.set(&key, &true);
    }

    pub fn proposer(e: Env, reference: String) -> Address {
        e.storage()
            .persistent()
            .get(&reference)
            .expect("Unknown reference")
    }

    pub fn collaborator(e: Env, reference: String) -> Address {
        e.storage()
            .persistent()
            .get(&(s!("peer"), reference))
            .expect("Unknown reference")
    }

    pub fn confirmed(e: Env, reference: String) -> bool {
        e.storage().persistent().has(&(s!("sealed"), reference))
    }
}
