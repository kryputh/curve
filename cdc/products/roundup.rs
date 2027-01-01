#![no_std]
//! A buyer pays a merchant and sends the difference to the next configured price multiple to a designated savings address. The buyer sets the maximum total.
mod service_common;
mod wallet_common;
use service_common::*;
use wallet_common as cash;
#[contract]
pub struct Roundup;
#[contractimpl]
impl Roundup {
    pub fn __constructor(
        e: Env,
        owner: Address,
        asset: Address,
        amount: i128,
        beneficiary: Address,
    ) {
        init(&e, owner);
        cash::initialize(&e, get(&e, s!("owner")), asset);
        assert!(amount > 0);
        set(&e, s!("price"), &amount);
        assert!(beneficiary != get::<Address>(&e, s!("owner")));
        set(&e, s!("second"), &beneficiary);
    }

    pub fn saved(e: Env, buyer: Address) -> i128 {
        read(&e, &(s!("save"), buyer)).unwrap_or(0)
    }
    pub fn spent(e: Env, buyer: Address) -> i128 {
        read(&e, &buyer).unwrap_or(0)
    }
    pub fn pay(e: Env, user: Address, amount: i128, maximum: i128) {
        assert!(amount > 0 && user != get::<Address>(&e, s!("owner")));
        let step: i128 = get(&e, s!("price"));
        let diff = (step - amount % step) % step;
        let total = amount.checked_add(diff).unwrap();
        assert!(total <= maximum);
        put(
            &e,
            &user,
            &Self::spent(e.clone(), user.clone())
                .checked_add(amount)
                .unwrap(),
        );
        put(
            &e,
            &(s!("save"), user.clone()),
            &Self::saved(e.clone(), user.clone())
                .checked_add(diff)
                .unwrap(),
        );
        cash::deposit(&e, user, total);
        cash::payout(&e, &get(&e, s!("owner")), amount);
        if diff > 0 {
            cash::payout(&e, &get(&e, s!("second")), diff)
        }
    }
}
