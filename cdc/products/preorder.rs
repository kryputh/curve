#![no_std]
//! Buyers reserve a fixed-price product before launch. The seller can confirm fulfillment once to collect or each buyer may cancel before confirmation. An expired order book cannot be confirmed.
mod service_common;
mod wallet_common;
use service_common::*;
use wallet_common as cash;
#[contract]
pub struct Preorder;
#[contractimpl]
impl Preorder {
    pub fn __constructor(
        e: Env,
        owner: Address,
        asset: Address,
        amount: i128,
        capacity: u32,
        duration: u64,
    ) {
        init(&e, owner);
        cash::initialize(&e, get(&e, s!("owner")), asset);
        assert!(amount > 0);
        set(&e, s!("price"), &amount);
        cap(&e, capacity);
        period(&e, duration);
    }

    pub fn open(e: Env) {
        admin(&e);
        assert!(!has(&e, &s!("end")));
        put(&e, &s!("end"), &until(&e))
    }
    pub fn orders(e: Env) -> u32 {
        count(&e, &s!("buyers"))
    }
    pub fn confirmed(e: Env) -> bool {
        has(&e, &s!("done"))
    }
    pub fn balance(e: Env) -> i128 {
        cash::balance(&e)
    }
    pub fn reserve(e: Env, user: Address) {
        assert!(
            now(&e) < read(&e, &s!("end")).unwrap_or(0u64)
                && !Self::confirmed(e.clone())
                && !has(&e, &user)
                && user != get::<Address>(&e, s!("owner"))
        );
        assert!(next(&e, &s!("buyers")) <= limit(&e));
        put(&e, &user, &true);
        cash::deposit(&e, user, get(&e, s!("price")))
    }
    pub fn cancel(e: Env, user: Address) {
        user.require_auth();
        assert!(!Self::confirmed(e.clone()));
        remove(&e, &user);
        put(&e, &s!("buyers"), &(Self::orders(e.clone()) - 1));
        cash::payout(&e, &user, get(&e, s!("price")))
    }
    pub fn confirm(e: Env) {
        admin(&e);
        assert!(
            now(&e) < read(&e, &s!("end")).unwrap_or(0u64)
                && !Self::confirmed(e.clone())
                && Self::orders(e.clone()) > 0
        );
        put(&e, &s!("done"), &true);
        cash::payout(&e, &get(&e, s!("owner")), cash::balance(&e))
    }
}
