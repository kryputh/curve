#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Legalhold;

#[contractimpl]
impl Legalhold {
    pub fn __constructor(e: Env, owner: Address, beneficiary: Address) {
        initialize(&e, owner);
        partner(&e, beneficiary);
    }

    pub fn register(e: Env, document: String) {
        manage(&e);
        check(&document);
        let data = e.storage().persistent();
        assert!(!data.has(&document), "Already registered");
        data.set(&document, &1u32);
    }

    pub fn hold(e: Env, document: String, case_id: String) {
        second(&e).require_auth();
        check(&case_id);
        assert!(number(&e, &document) == 1, "Unknown or retired document");
        let key = (document.clone(), case_id);
        let data = e.storage().persistent();
        assert!(!data.has(&key), "Case already recorded");
        data.set(&key, &1u32);
        add(&e, &(s!("holds"), document), 1);
    }

    pub fn release(e: Env, document: String, case_id: String) {
        second(&e).require_auth();
        let key = (document.clone(), case_id);
        assert!(number(&e, &key) == 1, "Not held");
        e.storage().persistent().set(&key, &2u32);
        subtract(&e, &(s!("holds"), document), 1);
    }

    pub fn retire(e: Env, document: String) {
        manage(&e);
        assert!(
            number(&e, &document) == 1 && Self::holds(e.clone(), document.clone()) == 0,
            "Cannot retire"
        );
        e.storage().persistent().set(&document, &2u32);
    }

    pub fn holds(e: Env, document: String) -> u32 {
        number(&e, &(s!("holds"), document))
    }
    pub fn held(e: Env, document: String, case_id: String) -> bool {
        number(&e, &(document, case_id)) == 1
    }
    pub fn retired(e: Env, document: String) -> bool {
        number(&e, &document) == 2
    }
}
