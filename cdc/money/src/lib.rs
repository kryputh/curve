#![no_std]

use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env};

#[contract]
pub struct Money;

fn owner(env: &Env) -> Address {
    env.storage().instance().get(&symbol_short!("owner")).unwrap()
}

fn asset(env: &Env) -> token::Client<'_> {
    let address: Address = env.storage().instance().get(&symbol_short!("asset")).unwrap();
    token::Client::new(env, &address)
}

#[contractimpl]
impl Money {
    pub fn __constructor(env: Env, owner: Address, asset: Address, delay: u64, cap: i128) {
        assert!(cap >= 0, "Negative cap");
        let unlock = env.ledger().timestamp().checked_add(delay).expect("Invalid delay");
        let state = env.storage().instance();
        state.set(&symbol_short!("owner"), &owner);
        state.set(&symbol_short!("asset"), &asset);
        state.set(&symbol_short!("unlock"), &unlock);
        state.set(&symbol_short!("cap"), &cap);
    }

    pub fn deposit(env: Env, amount: i128) {
        let from = owner(&env);
        from.require_auth();
        assert!(amount > 0, "Invalid amount");
        asset(&env).transfer(&from, &env.current_contract_address(), &amount);
    }

    pub fn send(env: Env, to: Address, amount: i128) {
        owner(&env).require_auth();
        assert!(env.ledger().timestamp() >= Self::unlock(env.clone()), "Locked");
        let cap: i128 = env.storage().instance().get(&symbol_short!("cap")).unwrap();
        assert!(amount > 0 && (cap == 0 || amount <= cap), "Invalid amount");
        let from = env.current_contract_address();
        assert!(to != from, "Cannot send to self");
        asset(&env).transfer(&from, &to, &amount);
    }

    pub fn balance(env: Env) -> i128 {
        asset(&env).balance(&env.current_contract_address())
    }

    pub fn unlock(env: Env) -> u64 {
        env.storage().instance().get(&symbol_short!("unlock")).unwrap()
    }
}
