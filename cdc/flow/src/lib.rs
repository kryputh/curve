#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String, Vec};

#[contract]
pub struct Flow;

#[contractimpl]
impl Flow {
    pub fn __constructor(env: Env, owner: Address, stages: Vec<String>, self_service: bool) {
        assert!((2..=16).contains(&stages.len()), "Expected 2 to 16 stages");
        for (index, label) in stages.iter().enumerate() {
            assert!((1..=128).contains(&label.len()), "Invalid stage name");
            assert!(stages.first_index_of(&label) == Some(index as u32), "Duplicate stage");
        }
        let state = env.storage().instance();
        state.set(&symbol_short!("owner"), &owner);
        state.set(&symbol_short!("stages"), &stages);
        state.set(&symbol_short!("self"), &self_service);
        state.set(&symbol_short!("count"), &0u32);
    }

    pub fn stages(env: Env) -> Vec<String> {
        env.storage().instance().get(&symbol_short!("stages")).unwrap()
    }

    pub fn count(env: Env) -> u32 {
        env.storage().instance().get(&symbol_short!("count")).unwrap()
    }

    pub fn open(env: Env, user: Address) -> u32 {
        user.require_auth();
        let id = Self::count(env.clone()).checked_add(1).expect("ID limit reached");
        env.storage().persistent().set(&id, &(user, 0u32));
        env.storage().instance().set(&symbol_short!("count"), &id);
        id
    }

    pub fn status(env: Env, id: u32) -> String {
        let (_, index): (Address, u32) = env.storage().persistent().get(&id).expect("Unknown ID");
        Self::stages(env).get(index).unwrap()
    }

    pub fn advance(env: Env, actor: Address, id: u32) -> String {
        actor.require_auth();
        let records = env.storage().persistent();
        let (creator, index): (Address, u32) = records.get(&id).expect("Unknown ID");
        let state = env.storage().instance();
        let owner: Address = state.get(&symbol_short!("owner")).unwrap();
        let self_service: bool = state.get(&symbol_short!("self")).unwrap();
        assert!(actor == owner || (self_service && actor == creator), "Unauthorized");
        let next = index + 1;
        let label = Self::stages(env).get(next).expect("Final stage reached");
        records.set(&id, &(creator, next));
        label
    }
}
