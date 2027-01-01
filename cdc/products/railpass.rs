#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Railpass;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Railpass {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        assert!(capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("capacity"), &capacity);
    }

    pub fn seats(env: Env, segment: u32) -> u32 {
        assert!((1..=16).contains(&segment));
        let state = env.storage().instance();
        let capacity: u32 = state.get(&symbol_short!("capacity")).unwrap();
        state.get(&segment).unwrap_or(capacity)
    }

    pub fn booked(env: Env, rider: Address) -> bool {
        env.storage().persistent().has(&rider)
    }

    pub fn closed(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("closed"))
    }

    pub fn book(env: Env, rider: Address, start: u32, end: u32) {
        rider.require_auth();
        assert!(!Self::closed(env.clone()) && !Self::booked(env.clone(), rider.clone()));
        assert!(start >= 1 && start < end && end <= 17);
        for segment in start..end {
            let left = Self::seats(env.clone(), segment)
                .checked_sub(1)
                .expect("Segment full");
            env.storage().instance().set(&segment, &left);
        }
        env.storage().persistent().set(&rider, &(start, end));
    }

    pub fn cancel(env: Env, rider: Address) {
        rider.require_auth();
        assert!(!Self::closed(env.clone()));
        let (start, end): (u32, u32) = env.storage().persistent().get(&rider).expect("Not booked");
        for segment in start..end {
            let left = Self::seats(env.clone(), segment).checked_add(1).unwrap();
            env.storage().instance().set(&segment, &left);
        }
        env.storage().persistent().remove(&rider);
    }

    pub fn close(env: Env) {
        admin(&env);
        assert!(!Self::closed(env.clone()));
        env.storage()
            .instance()
            .set(&symbol_short!("closed"), &true);
    }
}
