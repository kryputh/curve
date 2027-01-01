#![no_std]
mod civic_common;
use civic_common::*;

#[contract]
pub struct Council;

#[contractimpl]
impl Council {
    pub fn __constructor(e: Env, owner: Address, capacity: u32) {
        initialize(&e, owner);
        limit(&e, capacity);
    }

    pub fn nominate(e: Env, seat: u32, user: Address) {
        manage(&e);
        assert!(seat > 0 && seat <= cap(&e), "Invalid seat");
        let data = e.storage().persistent();
        assert!(
            !data.has(&seat) && !data.has(&user),
            "Seat or member occupied"
        );
        data.set(&(s!("nominee"), seat), &user);
    }

    pub fn accept(e: Env, user: Address, seat: u32) {
        user.require_auth();
        let data = e.storage().persistent();
        assert!(Self::nominee(e.clone(), seat) == user, "Not nominated");
        assert!(!data.has(&seat) && !data.has(&user), "Already seated");
        data.remove(&(s!("nominee"), seat));
        data.set(&seat, &user);
        data.set(&user, &seat);
        increment(&e, s!("filled"));
    }

    pub fn resign(e: Env, user: Address) {
        user.require_auth();
        let data = e.storage().persistent();
        let seat: u32 = data.get(&user).expect("Not a council member");
        data.remove(&seat);
        data.remove(&user);
        decrement(&e, s!("filled"));
    }

    pub fn seats(e: Env) -> u32 {
        cap(&e) - count(&e, s!("filled"))
    }

    pub fn member(e: Env, seat: u32) -> Address {
        e.storage().persistent().get(&seat).expect("Vacant seat")
    }

    pub fn nominee(e: Env, seat: u32) -> Address {
        e.storage()
            .persistent()
            .get(&(s!("nominee"), seat))
            .expect("No nominee")
    }
}
