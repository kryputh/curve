#![no_std]
//! Two-asset constant-product pool. All units and LP shares use seven decimals.
//! Shares and swap outputs round down; deposit spends round up. Fees stay in
//! reserves. The first 1,000 raw shares are permanently locked. Each reserve
//! remains at least one raw unit. Unsolicited transfers are surplus, not shares.
use soroban_sdk::{contract, contractimpl, symbol_short, token, Address, Env, Symbol};

const MAX: i128 = 10_000_000_000_000_000_000;
const LOCKED: i128 = 1_000;

#[contract]
pub struct Liquiditypool;

fn read(env: &Env, key: Symbol) -> i128 {
    env.storage().instance().get(&key).unwrap_or(0)
}
fn asset(env: &Env, base: bool) -> Address {
    env.storage().instance().get(&if base { symbol_short!("asset") } else { symbol_short!("quote") }).unwrap()
}
fn positive(n: i128) { assert!(n > 0 && n <= MAX, "Amount out of bounds"); }
fn bounded_add(a: i128, b: i128) -> i128 {
    let n = a.checked_add(b).expect("Addition overflow");
    assert!(n <= MAX, "Pool limit exceeded");
    n
}
fn mul_div(a: i128, b: i128, d: i128) -> i128 {
    a.checked_mul(b).expect("Product overflow") / d
}
fn ceil_mul_div(a: i128, b: i128, d: i128) -> i128 {
    let n = a.checked_mul(b).expect("Product overflow");
    n / d + if n % d == 0 { 0 } else { 1 }
}
// Financial integer square root, rounded down; division avoids square overflow.
fn root(n: i128) -> i128 {
    let mut low = 1i128;
    let mut high = MAX;
    while low < high {
        let mid = low + (high - low + 1) / 2;
        if mid <= n / mid { low = mid; } else { high = mid - 1; }
    }
    low
}
fn valid_holder(env: &Env, holder: &Address) {
    assert!(*holder != env.current_contract_address() && *holder != asset(env, true) && *holder != asset(env, false), "Invalid holder");
}
fn solvent(env: &Env) {
    let here = env.current_contract_address();
    assert!(token::Client::new(env, &asset(env, true)).balance(&here) >= read(env, symbol_short!("base")), "Base insolvency");
    assert!(token::Client::new(env, &asset(env, false)).balance(&here) >= read(env, symbol_short!("other")), "Quote insolvency");
}
fn transfer(env: &Env, base: bool, from: &Address, to: &Address, n: i128) {
    positive(n);
    assert!(from != to, "Invalid recipient");
    let address = asset(env, base);
    let client = token::Client::new(env, &address);
    let debit = client.balance(from).checked_sub(n).expect("Debit overflow");
    let credit = client.balance(to).checked_add(n).expect("Credit overflow");
    assert!(debit >= 0, "Insufficient funds");
    client.transfer(from, to, &n);
    assert!(client.balance(from) == debit && client.balance(to) == credit, "Inexact transfer");
}
fn reserves(env: &Env, base: i128, other: i128, supply: i128) {
    let state = env.storage().instance();
    state.set(&symbol_short!("base"), &base);
    state.set(&symbol_short!("other"), &other);
    state.set(&symbol_short!("supply"), &supply);
}

#[contractimpl]
impl Liquiditypool {
    pub fn __constructor(env: Env, owner: Address, asset: Address, quote: Address, fee: u32) {
        let here = env.current_contract_address();
        assert!(asset != quote && owner != here && asset != here && quote != here && owner != asset && owner != quote, "Invalid pool parties");
        assert!(fee <= 100, "Fee exceeds 100 basis points");
        assert!(token::Client::new(&env, &asset).decimals() == 7 && token::Client::new(&env, &quote).decimals() == 7, "Seven decimals required");
        let state = env.storage().instance();
        state.set(&symbol_short!("asset"), &asset);
        state.set(&symbol_short!("quote"), &quote);
        state.set(&symbol_short!("fee"), &fee);
    }
    pub fn asset(env: Env) -> Address { asset(&env, true) }
    pub fn quote_asset(env: Env) -> Address { asset(&env, false) }
    pub fn reserve(env: Env) -> i128 { read(&env, symbol_short!("base")) }
    pub fn quote_reserve(env: Env) -> i128 { read(&env, symbol_short!("other")) }
    pub fn supply(env: Env) -> i128 { read(&env, symbol_short!("supply")) }
    pub fn fee(env: Env) -> u32 { env.storage().instance().get(&symbol_short!("fee")).unwrap() }
    pub fn balance(env: Env, holder: Address) -> i128 { env.storage().persistent().get(&holder).unwrap_or(0) }

    pub fn deposit(env: Env, holder: Address, max_base: i128, max_quote: i128, min_shares: i128) -> i128 {
        holder.require_auth();
        valid_holder(&env, &holder);
        positive(max_base); positive(max_quote); positive(min_shares);
        solvent(&env);
        let base = Self::reserve(env.clone());
        let other = Self::quote_reserve(env.clone());
        let supply = Self::supply(env.clone());
        let (spend_base, spend_quote, minted, next_supply) = if supply == 0 {
            assert!(max_base >= LOCKED && max_quote >= LOCKED, "Initial deposit too small");
            let total = root(max_base.checked_mul(max_quote).expect("Product overflow"));
            assert!(total > LOCKED, "Initial shares too small");
            (max_base, max_quote, total - LOCKED, total)
        } else {
            let minted = mul_div(max_base, supply, base).min(mul_div(max_quote, supply, other));
            positive(minted);
            (ceil_mul_div(minted, base, supply), ceil_mul_div(minted, other, supply), minted, bounded_add(supply, minted))
        };
        assert!(minted >= min_shares && spend_base <= max_base && spend_quote <= max_quote, "Deposit limit");
        let next_base = bounded_add(base, spend_base);
        let next_quote = bounded_add(other, spend_quote);
        let owned = bounded_add(Self::balance(env.clone(), holder.clone()), minted);
        reserves(&env, next_base, next_quote, next_supply);
        env.storage().persistent().set(&holder, &owned);
        let here = env.current_contract_address();
        transfer(&env, true, &holder, &here, spend_base);
        transfer(&env, false, &holder, &here, spend_quote);
        solvent(&env);
        minted
    }

    pub fn swap(env: Env, holder: Address, base_in: bool, amount: i128, min_output: i128) -> i128 {
        holder.require_auth();
        valid_holder(&env, &holder);
        positive(amount); positive(min_output);
        solvent(&env);
        let base = Self::reserve(env.clone());
        let other = Self::quote_reserve(env.clone());
        assert!(Self::supply(env.clone()) > LOCKED && base > 0 && other > 0, "Empty pool");
        let (input, output) = if base_in { (base, other) } else { (other, base) };
        // Charge a fee rounded up to the next raw unit; retain the entire input.
        let effective = mul_div(amount, 10_000 - i128::from(Self::fee(env.clone())), 10_000);
        positive(effective);
        let received = mul_div(effective, output, input.checked_add(effective).unwrap());
        assert!(received >= min_output && received > 0 && received < output, "Swap output limit");
        let next_input = bounded_add(input, amount);
        if base_in { reserves(&env, next_input, output - received, Self::supply(env.clone())); }
        else { reserves(&env, output - received, next_input, Self::supply(env.clone())); }
        let here = env.current_contract_address();
        transfer(&env, base_in, &holder, &here, amount);
        transfer(&env, !base_in, &here, &holder, received);
        solvent(&env);
        received
    }

    pub fn withdraw(env: Env, holder: Address, shares: i128, min_base: i128, min_quote: i128) -> i128 {
        holder.require_auth();
        valid_holder(&env, &holder);
        positive(shares); positive(min_base); positive(min_quote);
        solvent(&env);
        let owned = Self::balance(env.clone(), holder.clone());
        assert!(shares <= owned, "Insufficient shares");
        let supply = Self::supply(env.clone());
        let base = Self::reserve(env.clone());
        let other = Self::quote_reserve(env.clone());
        let out_base = mul_div(shares, base, supply);
        let out_quote = mul_div(shares, other, supply);
        assert!(out_base >= min_base && out_quote >= min_quote && out_base < base && out_quote < other, "Withdrawal output limit");
        reserves(&env, base - out_base, other - out_quote, supply - shares);
        env.storage().persistent().set(&holder, &(owned - shares));
        let here = env.current_contract_address();
        transfer(&env, true, &here, &holder, out_base);
        transfer(&env, false, &here, &holder, out_quote);
        solvent(&env);
        out_base
    }
}
