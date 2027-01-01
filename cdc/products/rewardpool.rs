#![no_std]
//! A sponsor funds a fixed reward per eligible address. One claim per address is allowed before expiry. Unused credit can be recovered after expiry.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Rewardpool;

#[contractimpl]
impl Rewardpool {
    pub fn __constructor(env: Env, owner: Address, asset: Address, amount: i128, duration: u64) {
        assert!(amount > 0, "Invalid amount");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("amount"), &amount);
        state.set(&symbol_short!("duration"), &duration);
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

    pub fn eligible(env: Env, user: Address) -> bool {
        let flag: u32 = env.storage().persistent().get(&user).unwrap_or(0);
        flag == 1 && env.ledger().timestamp() < Self::expires(env.clone())
    }

    pub fn claimed(env: Env, user: Address) -> bool {
        let flag: u32 = env.storage().persistent().get(&user).unwrap_or(0);
        flag == 2
    }

    pub fn enroll(env: Env, user: Address) {
        // wallet::deposit authorizes this stored owner once in the current frame.
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        assert!(user != env.current_contract_address(), "Invalid user");
        assert!(
            env.ledger().timestamp() < Self::expires(env.clone()),
            "Expired"
        );
        let data = env.storage().persistent();
        assert!(!data.has(&user), "Already enrolled");
        data.set(&user, &1u32);
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        wallet::deposit(&env, owner, price);
    }

    pub fn claim(env: Env, user: Address) {
        user.require_auth();
        assert!(Self::eligible(env.clone(), user.clone()), "Cannot claim");
        env.storage().persistent().set(&user, &2u32);
        let price: i128 = env
            .storage()
            .instance()
            .get(&symbol_short!("amount"))
            .unwrap();
        wallet::payout(&env, &user, price);
    }

    pub fn reclaim(env: Env) {
        let owner = wallet::authorize_owner(&env);
        assert!(
            env.ledger().timestamp() >= Self::expires(env.clone()),
            "Rewards active"
        );
        wallet::payout(&env, &owner, wallet::balance(&env));
    }
}
