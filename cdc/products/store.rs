#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env};

#[contract]
pub struct Store;

#[contractimpl]
impl Store {
    /// A single fixed-price offering. A purchase records a nontransferable
    /// quantity for the buyer. The seller handles fulfillment separately.
    pub fn __constructor(env: Env, owner: Address, asset: Address, amount: i128, capacity: u32) {
        let here = env.current_contract_address();
        assert!(owner != here && asset != here && owner != asset, "Invalid store parties");
        assert!(amount > 0 && capacity > 0, "Invalid price or stock");
        let state = env.storage().instance();
        state.set(&symbol_short!("owner"), &owner);
        state.set(&symbol_short!("asset"), &asset);
        state.set(&symbol_short!("price"), &amount);
        state.set(&symbol_short!("stock"), &capacity);
    }

    pub fn price(env: Env) -> i128 {
        env.storage().instance().get(&symbol_short!("price")).unwrap()
    }

    pub fn remaining(env: Env) -> u32 {
        env.storage().instance().get(&symbol_short!("stock")).unwrap()
    }

    pub fn purchased(env: Env, buyer: Address) -> u32 {
        env.storage().persistent().get(&buyer).unwrap_or(0)
    }

    pub fn buy(env: Env, buyer: Address, quantity: u32) {
        buyer.require_auth();
        let state = env.storage().instance();
        let owner: Address = state.get(&symbol_short!("owner")).unwrap();
        assert!(buyer != owner && buyer != env.current_contract_address(), "Invalid buyer");
        let stock = Self::remaining(env.clone());
        assert!(quantity > 0 && quantity <= stock, "Invalid quantity");
        let cost = Self::price(env.clone()).checked_mul(i128::from(quantity)).expect("Cost overflow");
        let count = Self::purchased(env.clone(), buyer.clone()).checked_add(quantity).expect("Count overflow");
        state.set(&symbol_short!("stock"), &(stock - quantity));
        env.storage().persistent().set(&buyer, &count);
        transfer(&env, &buyer, &owner, cost);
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
