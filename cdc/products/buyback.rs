#![no_std]
//! An issuer assigns limited units before funding a fixed-price buyback. Sellers redeem their own remaining units. Only excess backing can be withdrawn.
mod service_common;
mod wallet_common;
use service_common::*;
use wallet_common as cash;
#[contract]
pub struct Buyback;
#[contractimpl]
impl Buyback {
    pub fn __constructor(e: Env, owner: Address, asset: Address, amount: i128) {
        init(&e, owner);
        cash::initialize(&e, get(&e, s!("owner")), asset);
        assert!(amount > 0);
        set(&e, s!("price"), &amount);
    }

    pub fn assign(e: Env, holder: Address, units: u32) {
        admin(&e);
        assert!(units > 0 && !has(&e, &s!("closed")));
        put(&e, &holder, &count(&e, &holder).checked_add(units).unwrap());
        let debt = Self::reserved(e.clone())
            .checked_add(
                get::<i128>(&e, s!("price"))
                    .checked_mul(units as i128)
                    .unwrap(),
            )
            .unwrap();
        put(&e, &s!("debt"), &debt)
    }
    pub fn activate(e: Env) {
        assert!(!has(&e, &s!("closed")));
        let total = Self::reserved(e.clone());
        assert!(total > 0);
        put(&e, &s!("closed"), &true);
        cash::deposit(&e, get(&e, s!("owner")), total)
    }
    pub fn units(e: Env, holder: Address) -> u32 {
        count(&e, &holder)
    }
    pub fn reserved(e: Env) -> i128 {
        read(&e, &s!("debt")).unwrap_or(0)
    }
    pub fn balance(e: Env) -> i128 {
        cash::balance(&e)
    }
    pub fn redeem(e: Env, user: Address, units: u32) {
        user.require_auth();
        assert!(units > 0 && has(&e, &s!("closed")));
        put(
            &e,
            &user,
            &count(&e, &user)
                .checked_sub(units)
                .expect("Insufficient units"),
        );
        let value = get::<i128>(&e, s!("price")) * units as i128;
        put(&e, &s!("debt"), &(Self::reserved(e.clone()) - value));
        cash::payout(&e, &user, value)
    }
    pub fn excess(e: Env) {
        admin(&e);
        assert!(has(&e, &s!("closed")));
        cash::payout(
            &e,
            &get(&e, s!("owner")),
            cash::balance(&e) - Self::reserved(e.clone()),
        )
    }
}
