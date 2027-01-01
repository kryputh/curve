#![no_std]
//! An employer irrevocably funds individual payslips with one payroll number per employee. Employees withdraw their accumulated credit.
mod wallet_common;
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};
use wallet_common as wallet;

#[contract]
pub struct Payroll;

#[contractimpl]
impl Payroll {
    pub fn __constructor(env: Env, owner: Address, asset: Address) {
        wallet::initialize(&env, owner, asset);
    }

    pub fn balance(env: Env) -> i128 {
        wallet::balance(&env)
    }

    pub fn owed(env: Env, employee: Address) -> i128 {
        env.storage().persistent().get(&employee).unwrap_or(0)
    }

    pub fn slip(env: Env, employee: Address, cycle: u32) -> i128 {
        env.storage()
            .persistent()
            .get(&(employee, cycle))
            .unwrap_or(0)
    }

    pub fn credit(env: Env, employee: Address, cycle: u32, amount: i128) {
        // wallet::deposit authorizes this stored owner once in the current frame.
        let owner: Address = env
            .storage()
            .instance()
            .get(&symbol_short!("owner"))
            .unwrap();
        assert!(
            employee != owner && employee != env.current_contract_address(),
            "Invalid employee"
        );
        assert!(cycle > 0 && amount > 0, "Invalid payslip");
        let data = env.storage().persistent();
        let key = (employee.clone(), cycle);
        assert!(!data.has(&key), "Duplicate payslip");
        let owed = Self::owed(env.clone(), employee.clone())
            .checked_add(amount)
            .unwrap();
        data.set(&key, &amount);
        data.set(&employee, &owed);
        wallet::deposit(&env, owner, amount);
    }

    pub fn collect(env: Env, employee: Address) -> i128 {
        employee.require_auth();
        let owed = Self::owed(env.clone(), employee.clone());
        env.storage().persistent().remove(&employee);
        wallet::payout(&env, &employee, owed);
        owed
    }
}
