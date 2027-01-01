#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Stagecue;

#[contractimpl]
impl Stagecue {
    pub fn __constructor(env: Env, owner: Address) {
        initialize(&env, owner);
    }

    pub fn current(env: Env) -> u32 {
        count(&env, s!("current"))
    }
    pub fn performer(env: Env, id: u32) -> Address {
        env.storage().persistent().get(&id).expect("Unknown act")
    }
    pub fn status(env: Env, id: u32) -> u32 {
        number(&env, &(s!("status"), id))
    }
    pub fn started(env: Env, id: u32) -> u64 {
        env.storage()
            .persistent()
            .get(&(s!("start"), id))
            .expect("Not started")
    }
    pub fn ended(env: Env, id: u32) -> u64 {
        env.storage()
            .persistent()
            .get(&(s!("end"), id))
            .expect("Not finished")
    }
    pub fn cue(env: Env, performer: Address) -> u32 {
        manage(&env);
        assert!(Self::current(env.clone()) == 0);
        let id = increment(&env, s!("sequence"));
        env.storage().instance().set(&s!("current"), &id);
        let data = env.storage().persistent();
        data.set(&id, &performer);
        data.set(&(s!("status"), id), &1u32);
        id
    }
    pub fn start(env: Env, id: u32) {
        Self::performer(env.clone(), id).require_auth();
        assert!(Self::current(env.clone()) == id && Self::status(env.clone(), id) == 1);
        let data = env.storage().persistent();
        data.set(&(s!("start"), id), &env.ledger().timestamp());
        data.set(&(s!("status"), id), &2u32);
    }
    pub fn finish(env: Env, id: u32, forced: bool) {
        assert!(id > 0 && Self::current(env.clone()) == id);
        if forced {
            manage(&env);
        } else {
            Self::performer(env.clone(), id).require_auth();
            assert!(Self::status(env.clone(), id) == 2);
        }
        let data = env.storage().persistent();
        data.set(&(s!("end"), id), &env.ledger().timestamp());
        data.set(&(s!("status"), id), &if forced { 4u32 } else { 3u32 });
        env.storage().instance().remove(&s!("current"));
    }
}
