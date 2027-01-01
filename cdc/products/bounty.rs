#![no_std]
//! The sponsor funds one reward. Entrants submit one unique public reference per address. The sponsor selects a winner before the deadline or reclaims the reward afterward.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String};
use wallet_common as wallet;

#[contract]
pub struct Bounty;

#[contractimpl]
impl Bounty {
    pub fn __constructor(env: Env, owner: Address, asset: Address, amount: i128, duration: u64) {
        assert!(amount > 0, "Invalid amount");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("duration"), &duration);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn deadline(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("deadline"))
            .expect("Not funded")
    }

    pub fn closed(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("closed"))
    }

    pub fn entry(env: Env, user: Address) -> String {
        env.storage().persistent().get(&user).expect("No entry")
    }

    pub fn winner(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("winner"))
            .expect("No winner")
    }

    pub fn fund(env: Env) {
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let state = env.storage().instance();
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        assert!(!state.has(&symbol_short!("deadline")), "Already funded");
        state.set(
            &symbol_short!("deadline"),
            &env.ledger().timestamp().checked_add(period).unwrap(),
        );
        wallet::deposit(&env, owner, price);
    }

    pub fn submit(env: Env, user: Address, reference: String) {
        user.require_auth();
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        assert!(
            owner != user && (1..=128).contains(&reference.len()),
            "Invalid entry"
        );
        assert!(
            !Self::closed(env.clone()) && env.ledger().timestamp() < Self::deadline(env.clone()),
            "Entry closed"
        );
        let data = env.storage().persistent();
        assert!(
            !data.has(&user) && !data.has(&reference),
            "Already submitted"
        );
        data.set(&reference, &true);
        data.set(&user, &reference);
    }

    pub fn award(env: Env, user: Address) {
        wallet::authorize_owner(&env);
        assert!(
            !Self::closed(env.clone()) && env.ledger().timestamp() < Self::deadline(env.clone()),
            "Entry closed"
        );
        assert!(env.storage().persistent().has(&user), "No entry");
        let state = env.storage().instance();
        state.set(&symbol_short!("closed"), &true);
        state.set(&symbol_short!("winner"), &user);
        wallet::payout(&env, &user, wallet::balance(&env));
    }

    pub fn reclaim(env: Env) {
        let owner = wallet::authorize_owner(&env);
        assert!(
            !Self::closed(env.clone()) && env.ledger().timestamp() >= Self::deadline(env.clone()),
            "Not due"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("closed"), &true);
        wallet::payout(&env, &owner, wallet::balance(&env));
    }
}
