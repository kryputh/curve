#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Finding;

#[contractimpl]
impl Finding {
    pub fn __constructor(e: Env, owner: Address, beneficiary: Address) {
        initialize(&e, owner);
        partner(&e, beneficiary);
    }

    pub fn report(e: Env, issue: String) {
        manage(&e);
        check(&issue);
        assert!(number(&e, &issue) == 0, "Duplicate finding");
        e.storage().persistent().set(&issue, &1u32);
        increment(&e, s!("open"));
    }

    pub fn remedy(e: Env, issue: String, evidence: String) -> u32 {
        second(&e).require_auth();
        check(&evidence);
        assert!(number(&e, &issue) == 1, "Not open");
        let revision = add(&e, &(s!("count"), issue.clone()), 1);
        let data = e.storage().persistent();
        data.set(&issue, &2u32);
        data.set(&(issue, revision), &evidence);
        revision
    }

    pub fn review(e: Env, issue: String, revision: u32, close: bool) {
        manage(&e);
        assert!(
            number(&e, &issue) == 2 && Self::revisions(e.clone(), issue.clone()) == revision,
            "Stale review"
        );
        if close {
            decrement(&e, s!("open"));
        }
        e.storage()
            .persistent()
            .set(&issue, &(if close { 3u32 } else { 1u32 }));
    }

    pub fn status(e: Env, issue: String) -> u32 {
        number(&e, &issue)
    }
    pub fn outstanding(e: Env) -> u32 {
        count(&e, s!("open"))
    }
    pub fn revisions(e: Env, issue: String) -> u32 {
        number(&e, &(s!("count"), issue))
    }
    pub fn evidence(e: Env, issue: String, revision: u32) -> String {
        e.storage()
            .persistent()
            .get(&(issue, revision))
            .expect("Missing evidence")
    }
}
