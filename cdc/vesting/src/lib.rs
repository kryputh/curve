#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env};

#[contract]
pub struct Vesting;

fn asset(env: &Env) -> token::Client<'_> {
    let id = env.storage().instance().get(&symbol_short!("asset")).unwrap();
    token::Client::new(env, &id)
}

// Divide before multiplying. The product of the two u64-sized remainders
// fits in u128 even when the allocation approaches i128::MAX.
fn vested(total: i128, elapsed: u64, duration: u64) -> i128 {
    let t = total as u128;
    let e = elapsed as u128;
    let d = duration as u128;
    ((t / d) * e + ((t % d) * e) / d) as i128
}

#[contractimpl]
impl Vesting {
    pub fn __constructor(env: Env, owner: Address, asset: Address, beneficiary: Address, duration: u64) {
        assert!(duration > 0, "Invalid duration");
        let this = env.current_contract_address();
        assert!(beneficiary != this && owner != this, "Invalid address");
        let state = env.storage().instance();
        state.set(&symbol_short!("owner"), &owner);
        state.set(&symbol_short!("asset"), &asset);
        state.set(&symbol_short!("payee"), &beneficiary);
        state.set(&symbol_short!("duration"), &duration);
    }

    pub fn fund(env: Env, amount: i128) {
        let state = env.storage().instance();
        let owner: Address = state.get(&symbol_short!("owner")).unwrap();
        owner.require_auth();
        assert!(amount > 0, "Invalid amount");
        assert!(!state.has(&symbol_short!("total")), "Already funded");
        let duration: u64 = state.get(&symbol_short!("duration")).unwrap();
        let end = env.ledger().timestamp().checked_add(duration).expect("Invalid end");
        state.set(&symbol_short!("end"), &end);
        state.set(&symbol_short!("total"), &amount);
        asset(&env).transfer(&owner, &env.current_contract_address(), &amount);
    }

    pub fn end(env: Env) -> u64 {
        env.storage().instance().get(&symbol_short!("end")).unwrap_or(0)
    }

    pub fn claimed(env: Env) -> i128 {
        env.storage().instance().get(&symbol_short!("claimed")).unwrap_or(0)
    }

    pub fn available(env: Env) -> i128 {
        let state = env.storage().instance();
        let Some(total) = state.get::<_, i128>(&symbol_short!("total")) else { return 0 };
        let duration: u64 = state.get(&symbol_short!("duration")).unwrap();
        let start = Self::end(env.clone()) - duration;
        let elapsed = env.ledger().timestamp().saturating_sub(start).min(duration);
        vested(total, elapsed, duration) - Self::claimed(env)
    }

    pub fn claim(env: Env) -> i128 {
        let state = env.storage().instance();
        let payee: Address = state.get(&symbol_short!("payee")).unwrap();
        payee.require_auth();
        let amount = Self::available(env.clone());
        assert!(amount > 0, "Nothing vested");
        let claimed = Self::claimed(env.clone()) + amount;
        state.set(&symbol_short!("claimed"), &claimed);
        asset(&env).transfer(&env.current_contract_address(), &payee, &amount);
        amount
    }
}
