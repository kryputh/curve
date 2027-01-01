#![no_std]
//! The owner partitions a long-term savings balance into individual two-party projects. Both the owner and the beneficiary have separate steps before the beneficiary receives the money.
mod service_common;
mod wallet_common;
use service_common::*;
use wallet_common as cash;
#[contract]
pub struct Sinkingfund;
#[contractimpl]
impl Sinkingfund {
    pub fn __constructor(e: Env, owner: Address, asset: Address, beneficiary: Address) {
        init(&e, owner);
        cash::initialize(&e, get(&e, s!("owner")), asset);
        assert!(beneficiary != get::<Address>(&e, s!("owner")));
        set(&e, s!("second"), &beneficiary);
    }

    pub fn balance(e: Env) -> i128 {
        cash::balance(&e)
    }
    pub fn allocated(e: Env, project: String) -> i128 {
        read(&e, &project).unwrap_or(0)
    }
    pub fn approved(e: Env, project: String) -> bool {
        has(&e, &(s!("ok"), project))
    }
    pub fn earmark(e: Env, project: String, amount: i128) {
        label(&project);
        assert!(!has(&e, &project));
        put(&e, &project, &amount);
        cash::deposit(&e, get(&e, s!("owner")), amount)
    }
    pub fn approve(e: Env, project: String) {
        admin(&e);
        assert!(
            Self::allocated(e.clone(), project.clone()) > 0
                && !Self::approved(e.clone(), project.clone())
        );
        put(&e, &(s!("ok"), project), &true)
    }
    pub fn cancel(e: Env, project: String) {
        admin(&e);
        assert!(!Self::approved(e.clone(), project.clone()));
        let n = Self::allocated(e.clone(), project.clone());
        put(&e, &project, &0i128);
        cash::payout(&e, &get(&e, s!("owner")), n)
    }
    pub fn collect(e: Env, project: String) {
        let to: Address = get(&e, s!("second"));
        to.require_auth();
        assert!(Self::approved(e.clone(), project.clone()));
        let n = Self::allocated(e.clone(), project.clone());
        put(&e, &project, &0i128);
        cash::payout(&e, &to, n)
    }
}
