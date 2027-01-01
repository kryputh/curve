#![no_std]
//! Each deposit mints transferable internal shares backed one for one by XLM. Holders redeem by burning their own shares.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Vaultshares;

#[contractimpl]
impl Vaultshares {
    pub fn __constructor(env: Env, owner: Address, asset: Address) {
        wallet::initialize(&env, owner, asset);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn shares(env: Env, user: Address) -> i128 {
        env.storage().persistent().get(&user).unwrap_or(0)
    }

    pub fn supply(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("supply"))
            .unwrap_or(0)
    }

    pub fn mint(env: Env, holder: Address, amount: i128) {
        assert!(amount > 0, "Invalid mint");
        let owned = Self::shares(env.clone(), holder.clone());
        let supply = Self::supply(env.clone()).checked_add(amount).unwrap();
        env.storage()
            .instance()
            .set(&symbol_short!("supply"), &supply);
        env.storage()
            .persistent()
            .set(&holder, &owned.checked_add(amount).unwrap());
        wallet::deposit(&env, holder, amount);
    }

    pub fn transfer(env: Env, holder: Address, to: Address, amount: i128) {
        holder.require_auth();
        assert!(
            holder != to && to != env.current_contract_address(),
            "Invalid recipient"
        );
        let owned = Self::shares(env.clone(), holder.clone());
        assert!(amount > 0 && amount <= owned, "Insufficient shares");
        let credit = Self::shares(env.clone(), to.clone());
        let data = env.storage().persistent();
        data.set(&holder, &(owned - amount));
        data.set(&to, &credit.checked_add(amount).unwrap());
    }

    pub fn redeem(env: Env, holder: Address, amount: i128) {
        holder.require_auth();
        let owned = Self::shares(env.clone(), holder.clone());
        assert!(amount > 0 && amount <= owned, "Insufficient shares");
        let supply = Self::supply(env.clone()).checked_sub(amount).unwrap();
        env.storage()
            .instance()
            .set(&symbol_short!("supply"), &supply);
        env.storage().persistent().set(&holder, &(owned - amount));
        wallet::payout(&env, &holder, amount);
    }
}
