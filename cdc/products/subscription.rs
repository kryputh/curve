#![no_std]
//! A subscriber prepays renewals. The provider may collect once when the current term ends. Cancellation returns unused credit and preserves already paid access.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Subscription;

#[contractimpl]
impl Subscription {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        amount: i128,
        duration: u64,
    ) {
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
        state.set(&symbol_short!("receiver"), &beneficiary);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("duration"), &duration);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn canceled(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&symbol_short!("canceled"))
            .unwrap_or(false)
    }

    pub fn expires(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("expires"))
            .unwrap_or(0)
    }

    pub fn active(env: Env) -> bool {
        Self::expires(env.clone()) > env.ledger().timestamp()
    }

    pub fn topup(env: Env, amount: i128) {
        // wallet::deposit authorizes this stored owner once in the current frame.
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        assert!(!Self::canceled(env.clone()), "Already canceled");
        wallet::deposit(&env, owner, amount);
    }

    pub fn renew(env: Env) {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        assert!(
            !Self::canceled(env.clone()) && !Self::active(env.clone()),
            "Cannot renew"
        );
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
        env.storage().instance().set(
            &symbol_short!("expires"),
            &env.ledger().timestamp().checked_add(period).unwrap(),
        );
        wallet::payout(&env, &receiver, price);
    }

    pub fn cancel(env: Env) {
        let owner = wallet::authorize_owner(&env);
        assert!(!Self::canceled(env.clone()), "Already canceled");
        env.storage()
            .instance()
            .set(&symbol_short!("canceled"), &true);
        let unused = wallet::balance(&env);
        if unused > 0 {
            wallet::payout(&env, &owner, unused);
        }
    }
}
