#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env};

#[contract]
pub struct Gift;

const PENDING: u32 = 0;
const FUNDED: u32 = 1;
const CLAIMED: u32 = 2;
const RECLAIMED: u32 = 3;

#[contractimpl]
impl Gift {
    /// The deadline starts at deployment. The sender may reclaim an unclaimed
    /// gift from the exact timestamp at which the beneficiary loses access.
    pub fn __constructor(env: Env, owner: Address, asset: Address, beneficiary: Address, amount: i128, duration: u64) {
        let here = env.current_contract_address();
        assert!(owner != here && asset != here && beneficiary != here, "Invalid address");
        assert!(owner != beneficiary && owner != asset && beneficiary != asset, "Invalid parties");
        assert!(amount > 0 && duration > 0, "Invalid gift terms");
        let expires = env.ledger().timestamp().checked_add(duration).expect("Expiry overflow");
        let state = env.storage().instance();
        state.set(&symbol_short!("owner"), &owner);
        state.set(&symbol_short!("asset"), &asset);
        state.set(&symbol_short!("recipient"), &beneficiary);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("expires"), &expires);
        state.set(&symbol_short!("status"), &PENDING);
    }

    pub fn expires(env: Env) -> u64 {
        env.storage().instance().get(&symbol_short!("expires")).unwrap()
    }

    pub fn status(env: Env) -> u32 {
        env.storage().instance().get(&symbol_short!("status")).unwrap()
    }

    pub fn fund(env: Env) {
        let state = env.storage().instance();
        let owner: Address = state.get(&symbol_short!("owner")).unwrap();
        owner.require_auth();
        assert!(Self::status(env.clone()) == PENDING, "Already funded");
        assert!(env.ledger().timestamp() < Self::expires(env.clone()), "Gift expired");
        let amount = state.get(&symbol_short!("amount")).unwrap();
        state.set(&symbol_short!("status"), &FUNDED);
        transfer(&env, &owner, &env.current_contract_address(), amount);
    }

    pub fn claim(env: Env) {
        assert!(env.ledger().timestamp() < Self::expires(env.clone()), "Gift expired");
        let recipient = env.storage().instance().get(&symbol_short!("recipient")).unwrap();
        settle(&env, recipient, CLAIMED);
    }

    pub fn reclaim(env: Env) {
        assert!(env.ledger().timestamp() >= Self::expires(env.clone()), "Gift still active");
        let owner = env.storage().instance().get(&symbol_short!("owner")).unwrap();
        settle(&env, owner, RECLAIMED);
    }
}

fn settle(env: &Env, recipient: Address, status: u32) {
    recipient.require_auth();
    assert!(Gift::status(env.clone()) == FUNDED, "Gift unavailable");
    let state = env.storage().instance();
    let amount = state.get(&symbol_short!("amount")).unwrap();
    state.set(&symbol_short!("status"), &status);
    transfer(env, &env.current_contract_address(), &recipient, amount);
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
