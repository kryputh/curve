#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Moderation;

#[contractimpl]
impl Moderation {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn flag(e: Env, user: Address, reference: String) {
        user.require_auth();
        check(&reference);
        let key = (user, reference.clone());
        let data = e.storage().persistent();
        assert!(
            !data.has(&key) && !Self::decided(e.clone(), reference.clone()),
            "Closed"
        );
        data.set(&key, &true);
        add(&e, &reference, 1);
    }

    pub fn rule(e: Env, reference: String, hide: bool) {
        manage(&e);
        check(&reference);
        assert!(number(&e, &reference) > 0, "No reports");
        assert!(
            !Self::decided(e.clone(), reference.clone()),
            "Final decision"
        );
        e.storage()
            .persistent()
            .set(&(s!("ruling"), reference), &hide);
    }

    pub fn reports(e: Env, reference: String) -> u32 {
        number(&e, &reference)
    }

    pub fn decided(e: Env, reference: String) -> bool {
        e.storage().persistent().has(&(s!("ruling"), reference))
    }

    pub fn hidden(e: Env, reference: String) -> bool {
        let threshold = number(&e, &reference) >= cap(&e);
        e.storage()
            .persistent()
            .get(&(s!("ruling"), reference))
            .unwrap_or(threshold)
    }
}
