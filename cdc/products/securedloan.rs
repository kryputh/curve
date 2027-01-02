#![no_std]
//! One lender, one borrower, and fixed collateral in a different asset. No price oracle.
use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env};

#[contract]
pub struct Securedloan;

const OFFERED: u32 = 0;
const FUNDED: u32 = 1;
const BORROWED: u32 = 2;
const REPAID: u32 = 3;
const SEIZED: u32 = 4;
const CANCELLED: u32 = 5;

#[contractimpl]
impl Securedloan {
    pub fn __constructor(
        env: Env,
        owner: Address,
        asset: Address,
        beneficiary: Address,
        quote: Address,
        amount: i128,
        goal: i128,
        interest: u32,
        duration: u64,
    ) {
        let here = env.current_contract_address();
        assert!(
            owner != beneficiary && asset != quote,
            "Distinct parties and assets required"
        );
        assert!(
            owner != here && beneficiary != here && asset != here && quote != here,
            "Invalid contract party"
        );
        assert!(
            owner != asset && owner != quote && beneficiary != asset && beneficiary != quote,
            "Invalid token party"
        );
        assert!(
            amount > 0 && goal > 0 && goal <= i128::from(i64::MAX),
            "Invalid amounts"
        );
        assert!(interest <= 10_000, "Interest exceeds 100 percent");
        assert!(duration > 0 && duration <= 31_536_000, "Invalid duration");
        // Fixed interest is rounded down to the nearest stroop, once at origination.
        let charge = amount
            .checked_mul(i128::from(interest))
            .expect("Interest overflow")
            / 10_000;
        let repayment = amount.checked_add(charge).expect("Repayment overflow");
        assert!(
            repayment <= i128::from(i64::MAX),
            "Repayment exceeds asset limit"
        );
        for token_asset in [&asset, &quote] {
            let client = token::Client::new(&env, token_asset);
            assert!(client.decimals() == 7, "Seven decimals required");
            // SAC issuer balances use i64::MAX as an unlimited sentinel and do
            // not debit/credit like ordinary balances. Conservatively exclude
            // an ordinary account holding the exact classic maximum as well.
            assert!(
                client.balance(&owner) != i128::from(i64::MAX)
                    && client.balance(&beneficiary) != i128::from(i64::MAX),
                "Issuer or maximum-balance party"
            );
        }
        let expires = env
            .ledger()
            .timestamp()
            .checked_add(duration)
            .expect("Expiry overflow");
        let s = env.storage().instance();
        s.set(&symbol_short!("owner"), &owner);
        s.set(&symbol_short!("asset"), &asset);
        s.set(&symbol_short!("borrower"), &beneficiary);
        s.set(&symbol_short!("quote"), &quote);
        s.set(&symbol_short!("principal"), &amount);
        s.set(&symbol_short!("pledge"), &goal);
        s.set(&symbol_short!("bps"), &interest);
        s.set(&symbol_short!("repay"), &repayment);
        s.set(&symbol_short!("duration"), &duration);
        s.set(&symbol_short!("expires"), &expires);
        s.set(&symbol_short!("status"), &OFFERED);
    }

    pub fn owner(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap()
    }
    pub fn asset(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("asset"))
            .unwrap()
    }
    pub fn borrower(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("borrower"))
            .unwrap()
    }
    pub fn collateral_asset(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&symbol_short!("quote"))
            .unwrap()
    }
    pub fn principal(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("principal"))
            .unwrap()
    }
    pub fn collateral(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("pledge"))
            .unwrap()
    }
    pub fn repayment(env: Env) -> i128 {
        env.storage()
            .instance()
            .get(&symbol_short!("repay"))
            .unwrap()
    }
    pub fn interest_bps(env: Env) -> u32 {
        env.storage().instance().get(&symbol_short!("bps")).unwrap()
    }
    pub fn status(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("status"))
            .unwrap()
    }
    pub fn expires(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("expires"))
            .unwrap()
    }
    pub fn due(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&symbol_short!("due"))
            .unwrap_or(0)
    }
    pub fn balance(env: Env) -> i128 {
        token::Client::new(&env, &Self::asset(env.clone())).balance(&env.current_contract_address())
    }
    pub fn collateral_balance(env: Env) -> i128 {
        token::Client::new(&env, &Self::collateral_asset(env.clone()))
            .balance(&env.current_contract_address())
    }
    pub fn collected(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&symbol_short!("collected"))
            .unwrap_or(false)
    }
    pub fn collectable(env: Env) -> i128 {
        if Self::status(env.clone()) == REPAID && !Self::collected(env.clone()) {
            Self::repayment(env)
        } else {
            0
        }
    }

    pub fn fund(env: Env) {
        let lender = Self::owner(env.clone());
        lender.require_auth();
        assert!(
            Self::status(env.clone()) == OFFERED,
            "Offer already funded or closed"
        );
        assert!(
            env.ledger().timestamp() < Self::expires(env.clone()),
            "Offer expired"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("status"), &FUNDED);
        transfer(
            &env,
            &Self::asset(env.clone()),
            &lender,
            &env.current_contract_address(),
            Self::principal(env.clone()),
        );
    }

    pub fn borrow(env: Env) {
        let borrower = Self::borrower(env.clone());
        borrower.require_auth();
        assert!(Self::status(env.clone()) == FUNDED, "Loan not funded");
        assert!(
            env.ledger().timestamp() < Self::expires(env.clone()),
            "Offer expired"
        );
        let duration: u64 = env
            .storage()
            .instance()
            .get(&symbol_short!("duration"))
            .unwrap();
        let due = env
            .ledger()
            .timestamp()
            .checked_add(duration)
            .expect("Deadline overflow");
        env.storage().instance().set(&symbol_short!("due"), &due);
        env.storage()
            .instance()
            .set(&symbol_short!("status"), &BORROWED);
        transfer(
            &env,
            &Self::collateral_asset(env.clone()),
            &borrower,
            &env.current_contract_address(),
            Self::collateral(env.clone()),
        );
        transfer(
            &env,
            &Self::asset(env.clone()),
            &env.current_contract_address(),
            &borrower,
            Self::principal(env.clone()),
        );
    }

    pub fn repay(env: Env) {
        let borrower = Self::borrower(env.clone());
        borrower.require_auth();
        assert!(Self::status(env.clone()) == BORROWED, "Loan not active");
        assert!(
            env.ledger().timestamp() <= Self::due(env.clone()),
            "Repayment deadline passed"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("status"), &REPAID);
        transfer(
            &env,
            &Self::asset(env.clone()),
            &borrower,
            &env.current_contract_address(),
            Self::repayment(env.clone()),
        );
        transfer(
            &env,
            &Self::collateral_asset(env.clone()),
            &env.current_contract_address(),
            &borrower,
            Self::collateral(env.clone()),
        );
    }

    pub fn cancel(env: Env) {
        let lender = Self::owner(env.clone());
        lender.require_auth();
        let status = Self::status(env.clone());
        assert!(
            status == OFFERED || status == FUNDED,
            "Loan already active or closed"
        );
        assert!(
            env.ledger().timestamp() >= Self::expires(env.clone()),
            "Offer still open"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("status"), &CANCELLED);
        if status == FUNDED {
            transfer(
                &env,
                &Self::asset(env.clone()),
                &env.current_contract_address(),
                &lender,
                Self::principal(env.clone()),
            );
        }
    }

    // Repayment is independent of the lender's ability to receive tokens, so a
    // lender cannot force default by restricting its principal trustline.
    pub fn collect(env: Env) {
        let lender = Self::owner(env.clone());
        lender.require_auth();
        let amount = Self::collectable(env.clone());
        assert!(amount > 0, "No repayment to collect");
        env.storage()
            .instance()
            .set(&symbol_short!("collected"), &true);
        transfer(
            &env,
            &Self::asset(env.clone()),
            &env.current_contract_address(),
            &lender,
            amount,
        );
    }

    pub fn seize(env: Env) {
        let lender = Self::owner(env.clone());
        lender.require_auth();
        assert!(Self::status(env.clone()) == BORROWED, "Loan not active");
        assert!(
            env.ledger().timestamp() > Self::due(env.clone()),
            "Loan not overdue"
        );
        env.storage()
            .instance()
            .set(&symbol_short!("status"), &SEIZED);
        transfer(
            &env,
            &Self::collateral_asset(env.clone()),
            &env.current_contract_address(),
            &lender,
            Self::collateral(env.clone()),
        );
    }
}

// Exact movement is required; any failed token call or check rolls back the whole lifecycle step.
fn transfer(env: &Env, asset: &Address, from: &Address, to: &Address, amount: i128) {
    let client = token::Client::new(env, asset);
    let debit = client
        .balance(from)
        .checked_sub(amount)
        .expect("Debit overflow");
    let credit = client
        .balance(to)
        .checked_add(amount)
        .expect("Credit overflow");
    assert!(debit >= 0, "Insufficient funds");
    client.transfer(from, to, &amount);
    assert!(
        client.balance(from) == debit && client.balance(to) == credit,
        "Inexact transfer"
    );
}
