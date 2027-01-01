#![no_std]
//! A client locks equal payments for several milestones. The contractor submits each in sequence. The client may accept, reject for rework or refund unfinished work at expiry.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Milestones;

#[contractimpl]
impl Milestones {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        seller: Address,
        amount: i128,
        capacity: u32,
        duration: u64,
    ) {
        assert!(
            seller != owner && seller != asset && seller != env.current_contract_address(),
            "Invalid seller"
        );
        assert!(amount > 0, "Invalid amount");
        assert!(capacity > 0, "Invalid capacity");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("seller"), &seller);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("capacity"), &capacity);
        state.set(&symbol_short!("duration"), &duration);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn approved(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("approved"))
            .unwrap_or(0)
    }

    pub fn pending(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("pending"))
    }

    pub fn expires(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("expires"))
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
        let period: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let state = env.storage().instance();
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        let count: u32 = state.get(&symbol_short!("capacity")).unwrap();
        assert!(!state.has(&symbol_short!("expires")), "Already paid");
        state.set(
            &symbol_short!("expires"),
            &env.ledger().timestamp().checked_add(period).unwrap(),
        );
        wallet::deposit(&env, owner, price.checked_mul(i128::from(count)).unwrap());
    }

    pub fn submit(env: Env, step: u32) {
        let seller: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("seller"))
            .unwrap();
        seller.require_auth();
        assert!(
            !Self::closed(env.clone()) && env.ledger().timestamp() < Self::expires(env.clone()),
            "Closed"
        );
        assert!(
            !Self::pending(env.clone()) && step == Self::approved(env.clone()) + 1,
            "Wrong step"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("pending"), &true);
    }

    pub fn review(env: Env, step: u32, accept: bool) {
        wallet::authorize_owner(&env);
        assert!(
            !Self::closed(env.clone()) && env.ledger().timestamp() < Self::expires(env.clone()),
            "Closed"
        );
        assert!(
            Self::pending(env.clone()) && step == Self::approved(env.clone()) + 1,
            "Wrong step"
        );
        let state = env.storage().instance();
        state.remove(&symbol_short!("pending"));
        if accept {
            let price: i128 = env
                .storage()
                .instance()
                .get(&symbol_short!("amount"))
                .unwrap();
            let seller: Address = env
                .storage()
                .instance()
                .get(&symbol_short!("seller"))
                .unwrap();
            let count: u32 = state.get(&symbol_short!("capacity")).unwrap();
            state.set(&symbol_short!("approved"), &step);
            if step == count {
                state.set(&symbol_short!("closed"), &true);
            }
            wallet::payout(&env, &seller, price);
        }
    }

    pub fn refund(env: Env) {
        let owner = wallet::authorize_owner(&env);
        assert!(
            !Self::closed(env.clone()) && env.ledger().timestamp() >= Self::expires(env.clone()),
            "Refund unavailable"
        );
        let state = env.storage().instance();
        state.set(&symbol_short!("closed"), &true);
        state.remove(&symbol_short!("pending"));
        wallet::payout(&env, &owner, wallet::balance(&env));
    }
}
