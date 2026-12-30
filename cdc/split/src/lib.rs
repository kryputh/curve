#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env, Vec};

#[contract]
pub struct Split;

const SCALE: i128 = 10_000;

// Floor the fraction without multiplying an unbounded amount by the share.
fn portion(amount: i128, share: u32) -> i128 {
    let weight = i128::from(share);
    (amount / SCALE) * weight + (amount % SCALE) * weight / SCALE
}

#[contractimpl]
impl Split {
    pub fn __constructor(env: Env, asset: Address, recipients: Vec<Address>, shares: Vec<u32>) {
        assert!((2..=16).contains(&recipients.len()), "Expected 2 to 16 recipients");
        assert!(recipients.len() == shares.len(), "Mismatched shares");
        let mut total = 0u32;
        for i in 0..recipients.len() {
            let to = recipients.get(i).unwrap();
            assert!(to != env.current_contract_address(), "Cannot pay contract itself");
            assert!(recipients.first_index_of(&to) == Some(i), "Duplicate recipient");
            let share = shares.get(i).unwrap();
            assert!((1..=10_000).contains(&share), "Invalid share");
            total += share;
        }
        assert!(total == 10_000, "Shares must sum to 10000");
        let state = env.storage().instance();
        state.set(&symbol_short!("asset"), &asset);
        state.set(&symbol_short!("payees"), &recipients);
        state.set(&symbol_short!("shares"), &shares);
    }

    pub fn recipients(env: Env) -> Vec<Address> {
        env.storage().instance().get(&symbol_short!("payees")).unwrap()
    }

    pub fn shares(env: Env) -> Vec<u32> {
        env.storage().instance().get(&symbol_short!("shares")).unwrap()
    }

    pub fn pay(env: Env, payer: Address, amount: i128) -> Vec<i128> {
        assert!(amount > 0, "Invalid amount");
        assert!(payer != env.current_contract_address(), "Invalid payer");
        payer.require_auth();
        let id = env.storage().instance().get(&symbol_short!("asset")).unwrap();
        let token = token::Client::new(&env, &id);
        let recipients = Self::recipients(env.clone());
        let shares = Self::shares(env.clone());
        let mut amounts = Vec::new(&env);
        let mut remaining = amount;
        for i in 0..recipients.len() {
            let to = recipients.get(i).unwrap();
            let part = if i + 1 == recipients.len() {
                remaining
            } else {
                portion(amount, shares.get(i).unwrap())
            };
            remaining -= part;
            amounts.push_back(part);
            if part > 0 && to != payer {
                token.transfer(&payer, &to, &part);
            }
        }
        amounts
    }
}
