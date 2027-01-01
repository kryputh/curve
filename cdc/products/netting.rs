#![no_std]
//! Two parties record reciprocal liabilities against prepaid collateral. At expiry each withdraws its unused collateral plus its counterparty’s obligations.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Netting;

#[contractimpl]
impl Netting {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        duration: u64,
    ) {
        assert!(
            beneficiary != owner
                && beneficiary != asset
                && beneficiary != env.current_contract_address(),
            "Invalid beneficiary"
        );
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        wallet::initialize(&env, owner, asset);
        let state = env.storage().instance();
        state.set(&symbol_short!("receiver"), &beneficiary);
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

    pub fn collateral(env: Env, user: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("base"), user))
            .unwrap_or(0)
    }

    pub fn committed(env: Env, user: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("debt"), user))
            .unwrap_or(0)
    }

    pub fn withdrawn(env: Env, user: Address) -> bool {
        env.storage()
            .persistent()
            .has(&(symbol_short!("paid"), user))
    }

    pub fn due(env: Env, user: Address) -> i128 {
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        assert!(user == owner || user == receiver, "Not a party");
        if Self::withdrawn(env.clone(), user.clone()) {
            return 0;
        }
        let other = if user == owner { receiver } else { owner };
        let unused =
            Self::collateral(env.clone(), user.clone()) - Self::committed(env.clone(), user);
        unused + Self::committed(env, other)
    }

    pub fn post(env: Env, user: Address, amount: i128) {
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        let receiver: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("receiver"))
            .unwrap();
        assert!(user == owner || user == receiver, "Not a party");
        assert!(
            amount > 0 && env.ledger().timestamp() < Self::expires(env.clone()),
            "Closed"
        );
        let total = Self::collateral(env.clone(), user.clone())
            .checked_add(amount)
            .unwrap();
        env.storage()
            .persistent()
            .set(&(symbol_short!("base"), user.clone()), &total);
        wallet::deposit(&env, user, amount);
    }

    pub fn commit(env: Env, user: Address, amount: i128) {
        user.require_auth();
        assert!(
            amount > 0 && env.ledger().timestamp() < Self::expires(env.clone()),
            "Closed"
        );
        let total = Self::committed(env.clone(), user.clone())
            .checked_add(amount)
            .unwrap();
        assert!(
            total <= Self::collateral(env.clone(), user.clone()),
            "Insufficient collateral"
        );
        env.storage()
            .persistent()
            .set(&(symbol_short!("debt"), user), &total);
    }

    pub fn settle(env: Env, user: Address) -> i128 {
        user.require_auth();
        assert!(
            env.ledger().timestamp() >= Self::expires(env.clone()),
            "Still active"
        );
        let amount = Self::due(env.clone(), user.clone());
        assert!(amount > 0, "No payout");
        env.storage()
            .persistent()
            .set(&(symbol_short!("paid"), user.clone()), &true);
        wallet::payout(&env, &user, amount);
        amount
    }
}
