#![no_std]
//! Buyer and seller can settle by release or refund. Either may escalate to the named beneficiary as mediator before expiry. An unresolved case refunds the buyer at expiry.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Mediation;

#[contractimpl]
impl Mediation {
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
        assert!(seller != beneficiary, "Conflicting mediator");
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

    pub fn disputed(env: Env) -> bool {
        env.storage().instance().has(&symbol_short!("dispute"))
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

    pub fn escalate(env: Env, party: Address) {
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
        party.require_auth();
        assert!(party == owner || party == seller, "Not a party");
        assert!(
            !Self::closed(env.clone()) && env.ledger().timestamp() < Self::deadline(env.clone()),
            "Case closed"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("dispute"), &true);
    }

    pub fn settle(env: Env, release: bool) {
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
        assert!(!Self::closed(env.clone()), "Case closed");
        if env.ledger().timestamp() >= Self::deadline(env.clone()) {
            assert!(!release, "Buyer refund only");
        } else if Self::disputed(env.clone()) {
            let receiver: Address = env
                .storage()
                .instance()
                .get(&symbol_short!("receiver"))
                .unwrap();
            receiver.require_auth();
        } else if release {
            owner.require_auth();
        } else {
            seller.require_auth();
        }
        let destination = if release { seller } else { owner };
        env.storage()
            .instance()
            .set(&symbol_short!("closed"), &true);
        wallet::payout(&env, &destination, wallet::balance(&env));
    }
}
