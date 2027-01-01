#![no_std]
//! A sponsor funds a service allowance. Only the beneficiary can authorize numbered payments to the specified provider. Unspent credit returns to the sponsor after expiry.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Sponsorship;

#[contractimpl]
impl Sponsorship {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        seller: Address,
        beneficiary: Address,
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
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("seller"), &seller);
        state.set(&symbol_short!("receiver"), &beneficiary);
        state.set(&symbol_short!("duration"), &duration);
        assert!(
            seller != beneficiary,
            "Provider and beneficiary must differ"
        );
        state.set(
            &symbol_short!("expires"),
            &env.ledger().timestamp().checked_add(duration).unwrap(),
        );
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn expires(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("expires"))
            .unwrap()
    }

    pub fn payment(env: Env, order: u32) -> i128 {
        env.storage().persistent().get(&order).unwrap_or(0)
    }

    pub fn fund(env: Env, amount: i128) {
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        assert!(
            env.ledger().timestamp() < Self::expires(env.clone()),
            "Expired"
        );
        wallet::deposit(&env, owner, amount);
    }

    pub fn authorize(env: Env, order: u32, amount: i128) {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        assert!(
            env.ledger().timestamp() < Self::expires(env.clone()),
            "Expired"
        );
        assert!(
            order > 0 && amount > 0 && Self::payment(env.clone(), order) == 0,
            "Invalid order"
        );
        let seller: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("seller"))
            .unwrap();
        env.storage().persistent().set(&order, &amount);
        wallet::payout(&env, &seller, amount);
    }

    pub fn recover(env: Env) {
        let owner = wallet::authorize_owner(&env);
        assert!(
            env.ledger().timestamp() >= Self::expires(env.clone()),
            "Not expired"
        );
        wallet::payout(&env, &owner, wallet::balance(&env));
    }
}
