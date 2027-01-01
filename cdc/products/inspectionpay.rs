#![no_std]
//! A buyer prepays a seller for an inspection period. The buyer can return the payment during that window. Approval or expiry pays the seller.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Inspectionpay;

#[contractimpl]
impl Inspectionpay {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        seller: Address,
        amount: i128,
        duration: u64,
    ) {
        assert!(
            seller != owner && seller != asset && seller != env.current_contract_address(),
            "Invalid seller"
        );
        assert!(amount > 0, "Invalid amount");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("seller"), &seller);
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

    pub fn fund(env: Env) {
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let state = env.storage().instance();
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
        assert!(!state.has(&symbol_short!("deadline")), "Already paid");
        state.set(
            &symbol_short!("deadline"),
            &env.ledger().timestamp().checked_add(period).unwrap(),
        );
        wallet::deposit(&env, owner, price);
    }

    pub fn decline(env: Env) {
        let owner = wallet::authorize_owner(&env);
        assert!(
            !Self::closed(env.clone()) && env.ledger().timestamp() < Self::deadline(env.clone()),
            "Inspection ended"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("closed"), &true);
        wallet::payout(&env, &owner, wallet::balance(&env));
    }

    pub fn release(env: Env) {
        assert!(!Self::closed(env.clone()), "Already closed");
        if env.ledger().timestamp() < Self::deadline(env.clone()) {
            wallet::authorize_owner(&env);
        }
        let seller: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("seller"))
            .unwrap();
        env.storage()
            .instance()
            .set(&symbol_short!("closed"), &true);
        wallet::payout(&env, &seller, wallet::balance(&env));
    }
}
