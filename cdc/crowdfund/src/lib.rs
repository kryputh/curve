#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env};

#[contract]
pub struct Crowdfund;

#[contractimpl]
impl Crowdfund {
    pub fn __constructor(env: Env, owner: Address, asset: Address, goal: i128, duration: u64) {
        let here = env.current_contract_address();
        assert!(owner != here && asset != here && goal > 0 && duration > 0, "Invalid terms");
        let deadline = env.ledger().timestamp().checked_add(duration).expect("Invalid duration");
        let state = env.storage().instance();
        state.set(&symbol_short!("owner"), &owner);
        state.set(&symbol_short!("asset"), &asset);
        state.set(&symbol_short!("goal"), &goal);
        state.set(&symbol_short!("deadline"), &deadline);
        state.set(&symbol_short!("total"), &0i128);
        state.set(&symbol_short!("collected"), &false);
    }

    pub fn deadline(env: Env) -> u64 {
        env.storage().instance().get(&symbol_short!("deadline")).unwrap()
    }

    pub fn total(env: Env) -> i128 {
        env.storage().instance().get(&symbol_short!("total")).unwrap()
    }

    pub fn collected(env: Env) -> bool {
        env.storage().instance().get(&symbol_short!("collected")).unwrap()
    }

    pub fn pledged(env: Env, backer: Address) -> i128 {
        env.storage().persistent().get(&backer).unwrap_or(0)
    }

    pub fn contribute(env: Env, backer: Address, amount: i128) {
        backer.require_auth();
        let here = env.current_contract_address();
        assert!(amount > 0 && backer != here, "Invalid contribution");
        assert!(env.ledger().timestamp() < Self::deadline(env.clone()), "Campaign closed");
        let total = Self::total(env.clone()).checked_add(amount).expect("Total overflow");
        let pledge = Self::pledged(env.clone(), backer.clone())
            .checked_add(amount).expect("Pledge overflow");
        env.storage().persistent().set(&backer, &pledge);
        env.storage().instance().set(&symbol_short!("total"), &total);
        transfer(&env, &backer, &here, amount);
    }

    pub fn collect(env: Env) {
        let state = env.storage().instance();
        let owner: Address = state.get(&symbol_short!("owner")).unwrap();
        owner.require_auth();
        assert!(succeeded(&env), "Goal missed");
        assert!(!Self::collected(env.clone()), "Already collected");
        state.set(&symbol_short!("collected"), &true);
        transfer(&env, &env.current_contract_address(), &owner, Self::total(env.clone()));
    }

    pub fn refund(env: Env, backer: Address) {
        backer.require_auth();
        assert!(!succeeded(&env), "Goal reached");
        let amount = Self::pledged(env.clone(), backer.clone());
        assert!(amount > 0, "No pledge");
        env.storage().persistent().remove(&backer);
        transfer(&env, &env.current_contract_address(), &backer, amount);
    }
}

// Total raised never decreases, so withdrawals cannot change the outcome.
fn succeeded(env: &Env) -> bool {
    assert!(env.ledger().timestamp() >= Crowdfund::deadline(env.clone()), "Still open");
    let goal: i128 = env.storage().instance().get(&symbol_short!("goal")).unwrap();
    Crowdfund::total(env.clone()) >= goal
}

// A failed token call or balance check rolls back all state in the invocation.
fn transfer(env: &Env, from: &Address, to: &Address, amount: i128) {
    let asset: Address = env.storage().instance().get(&symbol_short!("asset")).unwrap();
    let token = token::Client::new(env, &asset);
    let debit = token.balance(from).checked_sub(amount).expect("Debit overflow");
    let credit = token.balance(to).checked_add(amount).expect("Credit overflow");
    assert!(debit >= 0, "Insufficient funds");
    token.transfer(from, to, &amount);
    assert!(token.balance(from) == debit && token.balance(to) == credit, "Inexact transfer");
}
