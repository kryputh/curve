#![no_std]
//! An issuer creates a capped supply of integer units. A seller can list units at a fixed price and another account can atomically fill part of that listing.
mod service_common;
mod wallet_common;
use service_common::*;
use wallet_common as cash;
#[contract]
pub struct Limitbook;
#[contractimpl]
impl Limitbook {
    pub fn __constructor(e: Env, owner: Address, asset: Address, capacity: u32) {
        init(&e, owner);
        cash::initialize(&e, get(&e, s!("owner")), asset);
        cap(&e, capacity);
    }

    pub fn issue(e: Env, to: Address, units: u32) {
        admin(&e);
        assert!(units > 0);
        let total = count(&e, &s!("total")).checked_add(units).unwrap();
        assert!(total <= limit(&e));
        put(&e, &s!("total"), &total);
        put(&e, &to, &(count(&e, &to) + units))
    }
    pub fn units(e: Env, holder: Address) -> u32 {
        count(&e, &holder)
    }
    pub fn listed(e: Env, seller: Address) -> u32 {
        count(&e, &(s!("offer"), seller))
    }
    pub fn price(e: Env, seller: Address) -> i128 {
        read(&e, &(s!("price"), seller)).unwrap_or(0)
    }
    pub fn list_units(e: Env, user: Address, units: u32, price: i128) {
        user.require_auth();
        assert!(
            price > 0
                && units > 0
                && units <= count(&e, &user)
                && Self::listed(e.clone(), user.clone()) == 0
        );
        put(&e, &(s!("offer"), user.clone()), &units);
        put(&e, &(s!("price"), user), &price)
    }
    pub fn cancel(e: Env, user: Address) {
        user.require_auth();
        remove(&e, &(s!("offer"), user.clone()));
        remove(&e, &(s!("price"), user))
    }
    pub fn fill(e: Env, user: Address, seller: Address, quantity: u32, price: i128) {
        assert!(
            user != seller
                && quantity > 0
                && price > 0
                && price == Self::price(e.clone(), seller.clone())
        );
        let k = (s!("offer"), seller.clone());
        let left = count(&e, &k).checked_sub(quantity).unwrap();
        if left == 0 {
            remove(&e, &k);
            remove(&e, &(s!("price"), seller.clone()))
        } else {
            put(&e, &k, &left)
        }
        put(&e, &seller, &(count(&e, &seller) - quantity));
        put(&e, &user, &(count(&e, &user) + quantity));
        let total = price.checked_mul(quantity as i128).unwrap();
        cash::deposit(&e, user, total);
        cash::payout(&e, &seller, total)
    }
}
