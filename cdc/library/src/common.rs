#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short as s, Address, Env, String, Vec, token};

#[contract]
pub struct Module;

fn admin(e: &Env) -> Address {
    e.storage().instance().get(&s!("admin")).unwrap()
}
fn manage(e: &Env) {
    admin(e).require_auth();
}
fn initialize(e: &Env, owner: Address) {
    e.storage().instance().set(&s!("admin"), &owner);
}
// Admission controls affect new activity only. They must not trap existing records or balances.
fn admit(e: &Env, user: &Address) {
    user.require_auth();
    check_entry(e,user);
}
fn check_entry(e:&Env,user:&Address){
    let st = e.storage().instance();
    let data = e.storage().persistent();
    assert!(!st.get::<_,bool>(&s!("paused")).unwrap_or(false), "Paused");
    assert!(e.ledger().timestamp() >= st.get::<_,u64>(&s!("opens")).unwrap_or(0), "Not open");
    assert!(!data.has(&(s!("blocked"), user)), "Blocked");
    if st.get::<_,bool>(&s!("gated")).unwrap_or(false) {
        assert!(data.has(&(s!("invited"), user)), "Invitation required");
    }
}
#[contractimpl]
impl Module {
    pub fn administrator(e: Env) -> Address {admin(&e)}
    pub fn pause(e: Env, paused: bool) {
        manage(&e);
        e.storage().instance().set(&s!("paused"), &paused);
    }
    pub fn block(e: Env, user: Address, blocked: bool) {
        manage(&e);
        let key = (s!("blocked"),user);
        if blocked { e.storage().persistent().set(&key,&true); }
        else { e.storage().persistent().remove(&key); }
    }
    pub fn invite(e: Env, user: Address, allowed: bool) {
        manage(&e);
        let key = (s!("invited"),user);
        if allowed { e.storage().persistent().set(&key,&true); }
        else { e.storage().persistent().remove(&key); }
        e.storage().instance().set(&s!("gated"), &true);
    }
    pub fn schedule(e: Env, opens: u64) {
        manage(&e);
        e.storage().instance().set(&s!("opens"),&opens);
    }
    pub fn nominate(e: Env, successor: Address) {
        manage(&e);
        e.storage().instance().set(&s!("nominee"), &successor);
    }
    pub fn accept(e: Env) {
        let next: Address = e.storage().instance().get(&s!("nominee")).unwrap();
        next.require_auth();
        initialize(&e,next);
        e.storage().instance().remove(&s!("nominee"));
    }
}
