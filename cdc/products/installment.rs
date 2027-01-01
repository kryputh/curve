#![no_std]
//! A fixed prepaid grant is released in equal installments after each period. The last installment absorbs rounding.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Installment;

#[contractimpl]
impl Installment {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        amount: i128,
        capacity: u32,
        duration: u64,
    ) {
        assert!(
            beneficiary != owner
                && beneficiary != asset
                && beneficiary != env.current_contract_address(),
            "Invalid beneficiary"
        );
        assert!(amount > 0, "Invalid amount");
        assert!(capacity > 0, "Invalid capacity");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("receiver"), &beneficiary);
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("capacity"), &capacity);
        state.set(&symbol_short!("duration"), &duration);
        assert!(
            amount >= i128::from(capacity),
            "Installments below one stroop"
        );
        duration
            .checked_mul(u64::from(capacity))
            .unwrap()
            .checked_add(env.ledger().timestamp())
            .unwrap();
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn fund(env: Env) {
        // wallet::deposit authorizes this stored owner once in the current frame.
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let state = env.storage().instance();
        assert!(!state.has(&symbol_short!("start")), "Already funded");
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        state.set(&symbol_short!("start"), &env.ledger().timestamp());
        wallet::deposit(&env, owner, price);
    }

    pub fn paid(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("paid"))
            .unwrap_or(0)
    }

    pub fn available(env: Env) -> i128 {
        let state = env.storage().instance();
        let Some(start): Option<u64> = state.get(&symbol_short!("start")) else {
            return 0;
        };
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
        let count: u32 = state.get(&symbol_short!("capacity")).unwrap();
        let periods = (env.ledger().timestamp() - start) / period;
        let vested = if periods >= u64::from(count) {
            price
        } else {
            (price / i128::from(count)) * i128::from(periods)
        };
        vested - Self::paid(env.clone())
    }

    pub fn claim(env: Env) -> i128 {
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        receiver.require_auth();
        let due = Self::available(env.clone());
        assert!(due > 0, "No payment due");
        let paid = Self::paid(env.clone());
        env.storage()
            .instance()
            .set(&symbol_short!("paid"), &(paid + due));
        wallet::payout(&env, &receiver, due);
        due
    }
}
