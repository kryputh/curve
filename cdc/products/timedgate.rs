#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Timedgate;

#[contractimpl]
impl Timedgate {
    pub fn __constructor(env: Env, owner: Address, duration: u64) {
        initialize(&env, owner);
        assert!(duration > 0);
        env.storage().instance().set(&s!("period"), &duration);
    }

    pub fn invite(env: Env, guest: Address) {
        manage(&env);
        assert!(!env.storage().instance().has(&s!("end")), "List sealed");
        env.storage()
            .persistent()
            .set(&(s!("invite"), guest), &true);
    }
    pub fn open(env: Env) {
        manage(&env);
        let state = env.storage().instance();
        assert!(!state.has(&s!("end")));
        deadline(&env, state.get(&s!("period")).unwrap());
    }
    pub fn closes(env: Env) -> u64 {
        end(&env)
    }
    pub fn active(env: Env) -> bool {
        let state = env.storage().instance();
        state.has(&s!("end")) && !state.has(&s!("closed")) && env.ledger().timestamp() < end(&env)
    }
    pub fn close(env: Env) {
        manage(&env);
        assert!(Self::active(env.clone()));
        env.storage().instance().set(&s!("closed"), &true);
    }
    pub fn enter(env: Env, guest: Address) {
        guest.require_auth();
        let data = env.storage().persistent();
        assert!(
            Self::active(env.clone())
                && data.has(&(s!("invite"), guest.clone()))
                && !data.has(&guest)
        );
        data.set(&guest, &env.ledger().timestamp());
        increment(&env, s!("count"));
    }
    pub fn arrived(env: Env) -> u32 {
        count(&env, s!("count"))
    }
    pub fn checkin(env: Env, guest: Address) -> u64 {
        env.storage().persistent().get(&guest).expect("Absent")
    }
}
