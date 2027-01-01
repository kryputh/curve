#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Rental;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

#[contractimpl]
impl Rental {
    pub fn __constructor(env: Env, owner: Address, duration: u64) {
        assert!(duration > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("duration"), &duration);
    }

    pub fn title(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap()
    }

    pub fn expires(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("end"))
            .unwrap_or(0)
    }

    pub fn active(env: Env) -> bool {
        env.ledger().timestamp() < Self::expires(env.clone())
    }

    pub fn user(env: Env) -> Address {
        if Self::active(env.clone()) {
            env.storage()
                .instance()
                .get(&symbol_short!("borrower"))
                .unwrap()
        } else {
            Self::title(env)
        }
    }

    pub fn lend(env: Env, to: Address) {
        admin(&env);
        assert!(!Self::active(env.clone()), "In use");
        assert!(to != Self::title(env.clone()) && to != env.current_contract_address());
        let state = env.storage().instance();
        let duration: u64 = state.get(&symbol_short!("duration")).unwrap();
        let end = env.ledger().timestamp().checked_add(duration).unwrap();
        state.set(&symbol_short!("borrower"), &to);
        state.set(&symbol_short!("end"), &end);
    }

    pub fn surrender(env: Env) {
        assert!(Self::active(env.clone()));
        Self::user(env.clone()).require_auth();
        let state = env.storage().instance();
        state.remove(&symbol_short!("end"));
        state.remove(&symbol_short!("borrower"));
    }

    pub fn transfer(env: Env, to: Address) {
        admin(&env);
        assert!(!Self::active(env.clone()), "In use");
        assert!(to != Self::title(env.clone()) && to != env.current_contract_address());
        env.storage().instance().set(&symbol_short!("owner"), &to);
    }
}
