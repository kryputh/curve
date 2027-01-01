#![no_std]
//! The principal posts a performance bond. An independent arbitrator can award a partial penalty to the beneficiary during the dispute window. Remaining funds return to the principal.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Bond;

#[contractimpl]
impl Bond {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        seller: Address,
        beneficiary: Address,
        amount: i128,
        duration: u64,
    ) {
        assert!(
            seller != owner && seller != asset && seller != env.current_contract_address(),
            "Invalid seller"
        );
        assert!(
            beneficiary != owner
                && beneficiary != asset
                && beneficiary != env.current_contract_address(),
            "Invalid beneficiary"
        );
        assert!(amount > 0, "Invalid amount");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("seller"), &seller);
        state.set(&symbol_short!("receiver"), &beneficiary);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("duration"), &duration);
        assert!(seller != beneficiary, "Conflicting arbitrator");
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn post(env: Env) {
        // wallet::deposit authorizes this stored owner once in the current frame.
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let state = env.storage().instance();
        assert!(!state.has(&symbol_short!("ends")), "Already posted");
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        state.set(
            &symbol_short!("ends"),
            &env.ledger().timestamp().checked_add(period).unwrap(),
        );
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        wallet::deposit(&env, owner, price);
    }

    pub fn ends(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("ends"))
            .expect("No bond posted")
    }

    pub fn penalty(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("penalty"))
            .unwrap_or(0)
    }

    pub fn closed(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("penalty"))
    }

    pub fn award(env: Env, amount: i128) {
        let state = env.storage().instance();
        let referee: Address = state.get(&symbol_short!("seller")).unwrap();
        referee.require_auth();
        assert!(
            !Self::closed(env.clone()) && env.ledger().timestamp() < Self::ends(env.clone()),
            "Dispute closed"
        );
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        assert!(amount > 0 && amount <= price, "Invalid award");
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        state.set(&symbol_short!("penalty"), &amount);
        wallet::payout(&env, &receiver, amount);
        let owner: Address = state.get(&symbol_short!("owner")).unwrap();
        let remainder = wallet::balance(&env);
        if remainder > 0 {
            wallet::payout(&env, &owner, remainder);
        }
    }

    pub fn recover(env: Env) {
        let owner = wallet::authorize_owner(&env);
        assert!(
            !Self::closed(env.clone()) && env.ledger().timestamp() >= Self::ends(env.clone()),
            "Bond not due"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("penalty"), &0i128);
        wallet::payout(&env, &owner, wallet::balance(&env));
    }
}
