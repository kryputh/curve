#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Seasonpass;

#[contractimpl]
impl Seasonpass {
    pub fn __constructor(env: Env, owner: Address, beneficiary: Address, capacity: u32) {
        initialize(&env, owner);
        partner(&env, beneficiary);
        limit(&env, capacity);
    }

    pub fn issue(env: Env, user: Address) -> u32 {
        manage(&env);
        let id = increment(&env, s!("serial"));
        env.storage().persistent().set(&id, &user);
        id
    }
    pub fn holder(env: Env, id: u32) -> Address {
        env.storage().persistent().get(&id).expect("No pass")
    }
    pub fn transfer(env: Env, id: u32, to: Address) {
        let holder = Self::holder(env.clone(), id);
        holder.require_auth();
        assert!(holder != to && to != env.current_contract_address());
        env.storage().persistent().set(&id, &to);
    }
    pub fn used(env: Env, id: u32, fixture: u32) -> bool {
        env.storage().persistent().has(&(id, fixture))
    }
    pub fn entered(env: Env, id: u32, fixture: u32) -> Address {
        env.storage()
            .persistent()
            .get(&(id, fixture))
            .expect("Unused")
    }
    pub fn scan(env: Env, id: u32, user: Address, fixture: u32) {
        second(&env).require_auth();
        assert!(fixture > 0 && fixture <= cap(&env));
        assert!(Self::holder(env.clone(), id) == user && !Self::used(env.clone(), id, fixture));
        env.storage().persistent().set(&(id, fixture), &user);
    }
}
