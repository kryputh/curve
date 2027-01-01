#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

#[contract]
pub struct Receipt;

fn admin(env: &Env) {
    let owner: Address = env
        .storage()
        .instance()
        .get(&symbol_short!("owner"))
        .unwrap();
    owner.require_auth();
}

fn debit(env: &Env, holder: &Address, units: u32) {
    assert!(units > 0);
    let amount = Receipt::balance(env.clone(), holder.clone())
        .checked_sub(units)
        .expect("Insufficient units");
    env.storage().persistent().set(holder, &amount);
}

fn credit(env: &Env, holder: &Address, units: u32) {
    assert!(units > 0 && *holder != env.current_contract_address());
    let amount = Receipt::balance(env.clone(), holder.clone())
        .checked_add(units)
        .unwrap();
    env.storage().persistent().set(holder, &amount);
}

#[contractimpl]
impl Receipt {
    pub fn __constructor(env: Env, owner: Address, capacity: u32) {
        assert!(capacity > 0);
        env.storage()
            .instance()
            .set(&symbol_short!("owner"), &owner);
        env.storage()
            .instance()
            .set(&symbol_short!("unissued"), &capacity);
    }

    pub fn balance(env: Env, holder: Address) -> u32 {
        env.storage().persistent().get(&holder).unwrap_or(0)
    }

    pub fn pending(env: Env, holder: Address) -> u32 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("pending"), holder))
            .unwrap_or(0)
    }

    pub fn unissued(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("unissued"))
            .unwrap()
    }

    pub fn released(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&symbol_short!("released"))
            .unwrap_or(0)
    }

    pub fn issue(env: Env, holder: Address, units: u32) {
        admin(&env);
        let left = Self::unissued(env.clone())
            .checked_sub(units)
            .expect("Lot exceeded");
        credit(&env, &holder, units);
        env.storage()
            .instance()
            .set(&symbol_short!("unissued"), &left);
    }

    pub fn transfer(env: Env, holder: Address, to: Address, units: u32) {
        holder.require_auth();
        assert!(holder != to);
        debit(&env, &holder, units);
        credit(&env, &to, units);
    }

    pub fn ticket(env: Env, holder: Address) -> u32 {
        env.storage()
            .persistent()
            .get(&(symbol_short!("ticket"), holder))
            .unwrap_or(0)
    }

    // The warehouse must settle the exact request it reviewed. Never reuse
    // a ticket, including when the same holder requests the same quantity.
    pub fn request(env: Env, holder: Address, units: u32) -> u32 {
        holder.require_auth();
        assert!(
            Self::pending(env.clone(), holder.clone()) == 0,
            "Pending delivery"
        );
        debit(&env, &holder, units);
        let state = env.storage().instance();
        let last: u32 = state.get(&symbol_short!("sequence")).unwrap_or(0);
        let ticket = last.checked_add(1).unwrap();
        state.set(&symbol_short!("sequence"), &ticket);
        let data = env.storage().persistent();
        data.set(&(symbol_short!("ticket"), holder.clone()), &ticket);
        data.set(&(symbol_short!("pending"), holder), &units);
        ticket
    }

    pub fn cancel(env: Env, holder: Address, ticket: u32) {
        holder.require_auth();
        let units = take_request(&env, &holder, ticket);
        credit(&env, &holder, units);
    }

    pub fn confirm(env: Env, holder: Address, ticket: u32, units: u32) {
        admin(&env);
        assert!(
            take_request(&env, &holder, ticket) == units,
            "Quantity mismatch"
        );
        let released = Self::released(env.clone()).checked_add(units).unwrap();
        env.storage()
            .instance()
            .set(&symbol_short!("released"), &released);
    }
}

fn take_request(env: &Env, holder: &Address, ticket: u32) -> u32 {
    assert!(
        ticket > 0 && Receipt::ticket(env.clone(), holder.clone()) == ticket,
        "Stale request"
    );
    let units = Receipt::pending(env.clone(), holder.clone());
    assert!(units > 0);
    let data = env.storage().persistent();
    data.remove(&(symbol_short!("pending"), holder.clone()));
    data.remove(&(symbol_short!("ticket"), holder.clone()));
    units
}
