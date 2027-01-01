#![no_std]
//! Issue integer units on a linear bonding curve with exact reverse pricing. Users choose slippage limits on purchases and sales.
mod service_common;
mod wallet_common;
use service_common::*;
use wallet_common as cash;
#[contract]
pub struct Bonding;
#[contractimpl]
impl Bonding {
    pub fn __constructor(e: Env, owner: Address, asset: Address, amount: i128, capacity: u32) {
        init(&e, owner);
        cash::initialize(&e, get(&e, s!("owner")), asset);
        assert!(amount > 0);
        set(&e, s!("price"), &amount);
        cap(&e, capacity);
    }

    pub fn supply(e: Env) -> u32 {
        count(&e, &s!("supply"))
    }
    pub fn balance(e: Env) -> i128 {
        cash::balance(&e)
    }
    pub fn units(e: Env, holder: Address) -> u32 {
        count(&e, &holder)
    }
    pub fn ask(e: Env) -> i128 {
        let n = Self::supply(e.clone());
        assert!(n < limit(&e));
        get::<i128>(&e, s!("price"))
            .checked_mul(1 + n as i128)
            .unwrap()
    }
    pub fn bid(e: Env) -> i128 {
        get::<i128>(&e, s!("price"))
            .checked_mul(Self::supply(e.clone()) as i128)
            .unwrap()
    }
    pub fn buy(e: Env, user: Address, maximum: i128) {
        let price = Self::ask(e.clone());
        assert!(price <= maximum);
        next(&e, &user);
        next(&e, &s!("supply"));
        cash::deposit(&e, user, price)
    }
    pub fn sell(e: Env, user: Address, minimum: i128) {
        user.require_auth();
        let price = Self::bid(e.clone());
        assert!(minimum > 0 && price >= minimum);
        put(&e, &user, &count(&e, &user).checked_sub(1).unwrap());
        put(&e, &s!("supply"), &(Self::supply(e.clone()) - 1));
        cash::payout(&e, &user, price)
    }
}
