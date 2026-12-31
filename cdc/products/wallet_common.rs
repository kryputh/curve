//! Shared custody operations for wallets denominated in one Stellar asset.
use soroban_sdk::{symbol_short, token, Address, Env};

pub fn initialize(env: &Env, owner: Address, asset: Address) {
    let here = env.current_contract_address();
    assert!(owner != here && asset != here && owner != asset, "Invalid wallet parties");
    let state = env.storage().instance();
    state.set(&symbol_short!("owner"), &owner);
    state.set(&symbol_short!("asset"), &asset);
}

pub fn authorize_owner(env: &Env) -> Address {
    let owner: Address = env.storage().instance().get(&symbol_short!("owner")).unwrap();
    owner.require_auth();
    owner
}

fn token(env: &Env) -> token::Client<'_> {
    let asset: Address = env.storage().instance().get(&symbol_short!("asset")).unwrap();
    token::Client::new(env, &asset)
}

pub fn balance(env: &Env) -> i128 {
    token(env).balance(&env.current_contract_address())
}

pub fn deposit(env: &Env, from: Address, amount: i128) {
    from.require_auth();
    transfer(env, &from, &env.current_contract_address(), amount);
}

pub fn payout(env: &Env, to: &Address, amount: i128) {
    transfer(env, &env.current_contract_address(), to, amount);
}

fn transfer(env: &Env, from: &Address, to: &Address, amount: i128) {
    assert!(amount > 0 && from != to, "Invalid transfer");
    let asset = token(env);
    let debit = asset.balance(from).checked_sub(amount).expect("Debit overflow");
    let credit = asset.balance(to).checked_add(amount).expect("Credit overflow");
    assert!(debit >= 0, "Insufficient funds");
    asset.transfer(from, to, &amount);
    assert!(asset.balance(from) == debit && asset.balance(to) == credit, "Inexact transfer");
}
