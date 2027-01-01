// Shared configuration is stored in the contract instance. Per-user entries use
// persistent storage so that activity by one user never rewrites the full roster.
#![allow(dead_code)]
pub use soroban_sdk::{contract, contractimpl, symbol_short as s, Address, Env, String};
use soroban_sdk::{IntoVal, Symbol, Val};

pub fn initialize(e: &Env, owner: Address) {
    e.storage().instance().set(&s!("owner"), &owner);
}

pub fn owner_of(e: &Env) -> Address {
    e.storage().instance().get(&s!("owner")).unwrap()
}

pub fn manage(e: &Env) {
    owner_of(e).require_auth();
}

pub fn partner(e: &Env, other: Address) {
    assert!(other != owner_of(e) && other != e.current_contract_address(), "Invalid partner");
    e.storage().instance().set(&s!("partner"), &other);
}

pub fn second(e: &Env) -> Address {
    e.storage().instance().get(&s!("partner")).unwrap()
}

pub fn limit(e: &Env, value: u32) {
    assert!(value > 0, "Expected positive capacity");
    e.storage().instance().set(&s!("capacity"), &value);
}

pub fn count(e: &Env, key: Symbol) -> u32 {
    e.storage().instance().get(&key).unwrap_or(0)
}

pub fn increment(e: &Env, key: Symbol) -> u32 {
    let value = count(e, key.clone()).checked_add(1).expect("Counter exhausted");
    e.storage().instance().set(&key, &value);
    value
}

pub fn decrement(e: &Env, key: Symbol) {
    let value = count(e, key.clone()).checked_sub(1).expect("Empty counter");
    e.storage().instance().set(&key, &value);
}

pub fn cap(e: &Env) -> u32 {
    count(e, s!("capacity"))
}

pub fn deadline(e: &Env, duration: u64) {
    assert!(duration > 0, "Expected positive duration");
    let end = e.ledger().timestamp().checked_add(duration).expect("Deadline overflow");
    e.storage().instance().set(&s!("end"), &end);
}

pub fn end(e: &Env) -> u64 {
    e.storage().instance().get(&s!("end")).unwrap()
}

pub fn active(e: &Env) {
    assert!(e.ledger().timestamp() < end(e), "Deadline passed");
}

pub fn check(value: &String) {
    assert!((1..=128).contains(&value.len()), "Expected 1 to 128 bytes");
}

pub fn number<K: IntoVal<Env, Val>>(e: &Env, key: &K) -> u32 {
    e.storage().persistent().get(key).unwrap_or(0)
}

pub fn add<K: IntoVal<Env, Val>>(e: &Env, key: &K, amount: u32) -> u32 {
    let n = number(e, key).checked_add(amount).expect("Counter overflow");
    e.storage().persistent().set(key, &n);
    n
}

pub fn subtract<K: IntoVal<Env, Val>>(e: &Env, key: &K, amount: u32) {
    let n = number(e, key).checked_sub(amount).expect("Counter underflow");
    e.storage().persistent().set(key, &n);
}
