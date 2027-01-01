#![no_std]
//! Every deposit receives an independent maturity and receipt number. The receipt owner can assign a pending deposit to a new recipient or redeem it at maturity.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Timebank;

#[contractimpl]
impl Timebank {
    pub fn __constructor(env: Env, owner: Address, asset: Address, duration: u64) {
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("duration"), &duration);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn holder(env: Env, ticket: u32) -> Address {
        env.storage()
            .persistent()
            .get(&(symbol_short!("holder"), ticket))
            .expect("Unknown ticket")
    }

    pub fn value(env: Env, ticket: u32) -> i128 {
        env.storage().persistent().get(&ticket).unwrap_or(0)
    }

    pub fn maturity(env: Env, ticket: u32) -> u64 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("due"), ticket))
            .expect("Unknown ticket")
    }

    pub fn open(env: Env, from: Address, amount: i128) -> u32 {
        let state = env.storage().instance();
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let last: u32 = state.get(&symbol_short!("last")).unwrap_or(0);
        let ticket = last.checked_add(1).unwrap();
        state.set(&symbol_short!("last"), &ticket);
        let data = env.storage().persistent();
        data.set(
            &(symbol_short!("due"), ticket),
            &env.ledger().timestamp().checked_add(period).unwrap(),
        );
        data.set(&(symbol_short!("holder"), ticket), &from);
        data.set(&ticket, &amount);
        wallet::deposit(&env, from, amount);
        ticket
    }

    pub fn assign(env: Env, ticket: u32, to: Address) {
        Self::holder(env.clone(), ticket).require_auth();
        assert!(to != env.current_contract_address(), "Invalid recipient");
        env.storage()
            .persistent()
            .set(&(symbol_short!("holder"), ticket), &to);
    }

    pub fn redeem(env: Env, ticket: u32) {
        let holder = Self::holder(env.clone(), ticket);
        holder.require_auth();
        assert!(
            env.ledger().timestamp() >= Self::maturity(env.clone(), ticket),
            "Still locked"
        );
        let amount = Self::value(env.clone(), ticket);
        let data = env.storage().persistent();
        data.remove(&(symbol_short!("holder"), ticket));
        data.remove(&(symbol_short!("due"), ticket));
        data.remove(&ticket);
        wallet::payout(&env, &holder, amount);
    }
}
