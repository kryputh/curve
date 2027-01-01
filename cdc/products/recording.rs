#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Recording;

#[contractimpl]
impl Recording {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address) {
        initialize(&env, owner);
        partner(&env, beneficiary);
    }

    pub fn version(env: Env) -> u32 {
        count(&env, s!("version"))
    }
    pub fn reference(env: Env) -> String {
        env.storage()
            .instance()
            .get(&s!("reference"))
            .expect("No recording")
    }
    pub fn approved(env: Env) -> bool {
        env.storage().instance().has(&s!("approved"))
    }
    pub fn released(env: Env) -> bool {
        env.storage().instance().has(&s!("released"))
    }
    pub fn propose(env: Env, reference: String) -> u32 {
        manage(&env);
        check(&reference);
        let state = env.storage().instance();
        state.remove(&s!("approved"));
        state.remove(&s!("released"));
        state.set(&s!("reference"), &reference);
        increment(&env, s!("version"))
    }
    pub fn approve(env: Env, version: u32, reference: String) {
        second(&env).require_auth();
        assert!(
            version == Self::version(env.clone())
                && Self::reference(env.clone()) == reference
                && !Self::approved(env.clone())
        );
        env.storage().instance().set(&s!("approved"), &true);
    }
    pub fn publish(env: Env, version: u32) {
        manage(&env);
        assert!(
            version == Self::version(env.clone())
                && Self::approved(env.clone())
                && !Self::released(env.clone())
        );
        env.storage().instance().set(&s!("released"), &true);
    }
    pub fn withdraw(env: Env, version: u32, speaker: bool) {
        if speaker {
            second(&env).require_auth();
        } else {
            manage(&env);
        }
        assert!(version == Self::version(env.clone()) && Self::approved(env.clone()));
        let state = env.storage().instance();
        state.remove(&s!("approved"));
        state.remove(&s!("released"));
    }
}
