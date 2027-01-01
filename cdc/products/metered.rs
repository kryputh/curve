#![no_std]
//! The payer authorizes prepaid units at a fixed price. The provider collects against an increasing cumulative meter reading up to the authorized unit count.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Metered;

#[contractimpl]
impl Metered {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        amount: i128,
    ) {
        assert!(
            beneficiary != owner
                && beneficiary != asset
                && beneficiary != env.current_contract_address(),
            "Invalid beneficiary"
        );
        assert!(amount > 0, "Invalid amount");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("receiver"), &beneficiary);
        state.set(&symbol_short!("amount"), &amount);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn consumed(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("meter"))
            .unwrap_or(0)
    }

    pub fn authorized(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("units"))
            .unwrap_or(0)
    }

    pub fn buy(env: Env, quantity: u32) {
        // wallet::deposit authorizes this stored owner once in the current frame.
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
        assert!(quantity > 0, "Zero units");
        let units = Self::authorized(env.clone()).checked_add(quantity).unwrap();
        env.storage()
            .instance()
            .set(&symbol_short!("units"), &units);
        wallet::deposit(
            &env,
            owner,
            price.checked_mul(i128::from(quantity)).unwrap(),
        );
    }

    pub fn charge(env: Env, reading: u32) {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        let last = Self::consumed(env.clone());
        assert!(
            reading > last && reading <= Self::authorized(env.clone()),
            "Invalid meter reading"
        );
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        env.storage()
            .instance()
            .set(&symbol_short!("meter"), &reading);
        wallet::payout(
            &env,
            &receiver,
            price.checked_mul(i128::from(reading - last)).unwrap(),
        );
    }

    pub fn refund(env: Env) {
        let owner = wallet::authorize_owner(&env);
        let last = Self::consumed(env.clone());
        env.storage().instance().set(&symbol_short!("units"), &last);
        wallet::payout(&env, &owner, wallet::balance(&env));
    }
}
