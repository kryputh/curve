#![no_std]
//! The owner assigns deposits to numbered envelopes and can reallocate between envelopes without creating funds.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Envelope;

#[contractimpl]
impl Envelope {
    pub fn __constructor(env: Env, owner: Address, asset: Address, capacity: u32) {
        assert!(capacity > 0, "Invalid capacity");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("capacity"), &capacity);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn allocated(env: Env, bucket: u32) -> i128 {
        let count: u32 = env
            .storage()
            .instance()
            .get(&symbol_short!("capacity"))
            .unwrap();
        assert!(bucket > 0 && bucket <= count, "Unknown envelope");
        env.storage().persistent().get(&bucket).unwrap_or(0)
    }

    pub fn allocate(env: Env, bucket: u32, amount: i128) {
        // wallet::deposit authorizes this stored owner once in the current frame.
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let current = Self::allocated(env.clone(), bucket);
        assert!(amount > 0, "Invalid allocation");
        env.storage()
            .persistent()
            .set(&bucket, &current.checked_add(amount).unwrap());
        wallet::deposit(&env, owner, amount);
    }

    pub fn move_funds(env: Env, source: u32, target: u32, amount: i128) {
        wallet::authorize_owner(&env);
        let credit = Self::allocated(env.clone(), target);
        let debit = Self::allocated(env.clone(), source);
        assert!(
            source != target && amount > 0 && debit >= amount,
            "Invalid transfer"
        );
        let data = env.storage().persistent();
        data.set(&source, &(debit - amount));
        data.set(&target, &credit.checked_add(amount).unwrap());
    }

    pub fn spend(env: Env, bucket: u32, to: Address, amount: i128) {
        wallet::authorize_owner(&env);
        let debit = Self::allocated(env.clone(), bucket);
        assert!(amount > 0 && amount <= debit, "Over envelope budget");
        env.storage().persistent().set(&bucket, &(debit - amount));
        wallet::payout(&env, &to, amount);
    }
}
