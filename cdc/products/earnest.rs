#![no_std]
//! A buyer reserves with a deposit of amount. Paying the remainder of goal closes the sale. The merchant may cancel and refund, otherwise a missed deadline forfeits the deposit.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Earnest;

#[contractimpl]
impl Earnest {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        seller: Address,
        amount: i128,
        goal: i128,
        duration: u64,
    ) {
        assert!(
            seller != owner && seller != asset && seller != env.current_contract_address(),
            "Invalid seller"
        );
        assert!(amount > 0, "Invalid amount");
        assert!(goal > 0, "Invalid goal");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("seller"), &seller);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("goal"), &goal);
        state.set(&symbol_short!("duration"), &duration);
        assert!(goal > amount, "Deposit must be below full price");
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn deadline(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("due"))
            .expect("Not reserved")
    }

    pub fn status(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("status"))
            .unwrap_or(0)
    }

    pub fn reserve(env: Env) {
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let state = env.storage().instance();
        assert!(Self::status(env.clone()) == 0, "Already reserved");
        state.set(
            &symbol_short!("due"),
            &env.ledger().timestamp().checked_add(period).unwrap(),
        );
        state.set(&symbol_short!("status"), &1u32);
        wallet::deposit(&env, owner, price);
    }

    pub fn complete(env: Env) {
        assert!(
            Self::status(env.clone()) == 1
                && env.ledger().timestamp() < Self::deadline(env.clone()),
            "Not active"
        );
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let seller: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("seller"))
            .unwrap();
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        let state = env.storage().instance();
        let full: i128 = state.get(&symbol_short!("goal")).unwrap();
        state.set(&symbol_short!("status"), &2u32);
        wallet::deposit(&env, owner, full - price);
        wallet::payout(&env, &seller, full);
    }

    pub fn cancel(env: Env) {
        let seller: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("seller"))
            .unwrap();
        seller.require_auth();
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        assert!(Self::status(env.clone()) == 1, "Not active");
        env.storage()
            .instance()
            .set(&symbol_short!("status"), &3u32);
        wallet::payout(&env, &owner, wallet::balance(&env));
    }

    pub fn forfeit(env: Env) {
        let seller: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("seller"))
            .unwrap();
        assert!(
            Self::status(env.clone()) == 1
                && env.ledger().timestamp() >= Self::deadline(env.clone()),
            "Not overdue"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("status"), &4u32);
        wallet::payout(&env, &seller, wallet::balance(&env));
    }
}
