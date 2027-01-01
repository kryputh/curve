#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Roomplan;

#[contractimpl]
impl Roomplan {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        initialize(&env, owner);
        limit(&env, capacity);
    }

    pub fn occupied(env: Env, room: u32, slot: u32) -> bool {
        env.storage().persistent().has(&(room, slot))
    }
    pub fn presenter(env: Env, room: u32, slot: u32) -> Address {
        env.storage()
            .persistent()
            .get(&(room, slot))
            .expect("Unbooked")
    }
    pub fn room(env: Env, user: Address, slot: u32) -> u32 {
        number(&env, &(user, slot))
    }
    pub fn book(env: Env, room: u32, slot: u32, user: Address) {
        manage(&env);
        assert!(room > 0 && room <= cap(&env) && slot > 0);
        let data = env.storage().persistent();
        assert!(!data.has(&(room, slot)) && !data.has(&(user.clone(), slot)));
        data.set(&(room, slot), &user);
        data.set(&(user, slot), &room);
    }
    pub fn relocate(env: Env, room: u32, slot: u32, destination: u32) {
        manage(&env);
        let user = Self::presenter(env.clone(), room, slot);
        assert!(
            destination > 0
                && destination <= cap(&env)
                && !Self::occupied(env.clone(), destination, slot)
        );
        let data = env.storage().persistent();
        data.remove(&(room, slot));
        data.set(&(destination, slot), &user);
        data.set(&(user, slot), &destination);
    }
    pub fn cancel(env: Env, room: u32, slot: u32) {
        manage(&env);
        let user = Self::presenter(env.clone(), room, slot);
        let data = env.storage().persistent();
        data.remove(&(room, slot));
        data.remove(&(user, slot));
    }
}
