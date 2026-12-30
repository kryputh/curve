#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env};

#[contract]
pub struct Escrow;

const PENDING: u32 = 0;
const FUNDED: u32 = 1;
const RELEASED: u32 = 2;
const REFUNDED: u32 = 3;

#[contractimpl]
impl Escrow {
    pub fn __constructor(
        env: Env, buyer: Address, seller: Address, asset: Address, amount: i128, duration: u64,
    ) {
        let here = env.current_contract_address();
        assert!(buyer != seller && buyer != here && seller != here, "Invalid parties");
        assert!(asset != here && amount > 0 && duration > 0, "Invalid terms");
        let expires = env.ledger().timestamp().checked_add(duration).expect("Invalid duration");
        let state = env.storage().instance();
        state.set(&symbol_short!("buyer"), &buyer);
        state.set(&symbol_short!("seller"), &seller);
        state.set(&symbol_short!("asset"), &asset);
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
        transition(&env, PENDING, FUNDED);
    }

    pub fn release(env: Env) {
        transition(&env, FUNDED, RELEASED);
    }

    pub fn refund(env: Env) {
        transition(&env, FUNDED, REFUNDED);
    }
}

fn transition(env: &Env, required: u32, next: u32) {
    let state = env.storage().instance();
    let buyer: Address = state.get(&symbol_short!("buyer")).unwrap();
    buyer.require_auth();
    assert!(Escrow::status(env.clone()) == required, "Wrong state");
    let expired = env.ledger().timestamp() >= Escrow::expires(env.clone());
    assert!(expired == (next == REFUNDED), "Wrong settlement window");
    let here = env.current_contract_address();
    let (from, to) = match next {
        FUNDED => (buyer, here),
        RELEASED => (here, state.get(&symbol_short!("seller")).unwrap()),
        REFUNDED => (here, buyer),
        _ => panic!("Invalid state"),
    };
    let amount: i128 = state.get(&symbol_short!("amount")).unwrap();
    state.set(&symbol_short!("status"), &next);
    transfer(env, &from, &to, amount);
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
