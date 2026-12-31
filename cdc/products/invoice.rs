#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env};

#[contract]
pub struct Invoice;

#[contractimpl]
impl Invoice {
    /// Any payer may settle some or all of the outstanding amount.
    /// Payments go directly to the issuer without an intermediate balance.
    pub fn __constructor(env: Env, owner: Address, asset: Address, amount: i128) {
        let here = env.current_contract_address();
        assert!(owner != here && asset != here && owner != asset, "Invalid invoice parties");
        assert!(amount > 0, "Invoice must be positive");
        let state = env.storage().instance();
        state.set(&symbol_short!("owner"), &owner);
        state.set(&symbol_short!("asset"), &asset);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("collected"), &0i128);
    }

    pub fn collected(env: Env) -> i128 {
        env.storage().instance().get(&symbol_short!("collected")).unwrap()
    }

    pub fn remaining(env: Env) -> i128 {
        let amount: i128 = env.storage().instance().get(&symbol_short!("amount")).unwrap();
        amount - Self::collected(env)
    }

    pub fn pay(env: Env, payer: Address, amount: i128) {
        payer.require_auth();
        let state = env.storage().instance();
        let owner: Address = state.get(&symbol_short!("owner")).unwrap();
        assert!(payer != owner && payer != env.current_contract_address(), "Invalid payer");
        assert!(amount > 0 && amount <= Self::remaining(env.clone()), "Invalid installment");
        let collected = Self::collected(env.clone()) + amount;
        state.set(&symbol_short!("collected"), &collected);
        transfer(&env, &payer, &owner, amount);
    }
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
