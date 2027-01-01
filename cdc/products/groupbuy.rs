#![no_std]
//! Customers reserve a fixed-price unit each. The merchant receives the pool immediately at full capacity. An incomplete order can be refunded at expiry. Delivery remains external.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Groupbuy;

#[contractimpl]
impl Groupbuy {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        amount: i128,
        capacity: u32,
        duration: u64,
    ) {
        assert!(amount > 0, "Invalid amount");
        assert!(capacity > 0, "Invalid capacity");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("capacity"), &capacity);
        state.set(&symbol_short!("duration"), &duration);
        assert!(capacity >= 2, "Need two buyers");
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

    pub fn quantity(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("quantity"))
            .unwrap_or(0)
    }

    pub fn complete(env: Env) -> bool {
        let capacity: u32 = env
            .storage()
            .instance()
            .get(&symbol_short!("capacity"))
            .unwrap();
        Self::quantity(env) == capacity
    }

    pub fn reserved(env: Env, user: Address) -> bool {
        env.storage().persistent().has(&user)
    }

    pub fn reserve(env: Env, buyer: Address) {
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        assert!(
            buyer != owner && !Self::reserved(env.clone(), buyer.clone()),
            "Invalid buyer"
        );
        assert!(
            env.ledger().timestamp() < Self::expires(env.clone()) && !Self::complete(env.clone()),
            "Closed"
        );
        let next = Self::quantity(env.clone()) + 1;
        env.storage()
            .instance()
            .set(&symbol_short!("quantity"), &next);
        env.storage().persistent().set(&buyer, &true);
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        wallet::deposit(&env, buyer, price);
        if Self::complete(env.clone()) {
            wallet::payout(&env, &owner, wallet::balance(&env));
        }
    }

    pub fn refund(env: Env, buyer: Address) {
        buyer.require_auth();
        assert!(
            env.ledger().timestamp() >= Self::expires(env.clone()) && !Self::complete(env.clone()),
            "No refunds"
        );
        assert!(Self::reserved(env.clone(), buyer.clone()), "No reservation");
        env.storage().persistent().remove(&buyer);
        let next = Self::quantity(env.clone()) - 1;
        env.storage()
            .instance()
            .set(&symbol_short!("quantity"), &next);
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        wallet::payout(&env, &buyer, price);
    }
}
