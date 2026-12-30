fn issue(e:&Env,holder:Address)->u32 {
    admit(e,&holder);
    let data=e.storage().persistent();
    assert!(!data.has(&holder));
    let st=e.storage().instance();
    let next=st.get::<_,u32>(&s!("issued")).unwrap_or(0).checked_add(1).unwrap();
    assert!(next<=st.get::<_,u32>(&s!("limit")).unwrap());
    st.set(&s!("issued"),&next);
    data.set(&holder,&next);
    next
}
#[contractimpl]
impl Module {
    pub fn __constructor(e:Env, owner:Address, capacity:u32) {
        initialize(&e,owner);
        assert!(capacity>0);
        e.storage().instance().set(&s!("limit"),&capacity);
    }
    pub fn claim(e:Env, holder:Address)->u32 {issue(&e,holder)}
    pub fn pass(e:Env, holder:Address)->u32 {e.storage().persistent().get(&holder).unwrap_or(0)}
    pub fn remaining(e:Env)->u32 {
        let st=e.storage().instance();
        st.get::<_,u32>(&s!("limit")).unwrap()-st.get::<_,u32>(&s!("issued")).unwrap_or(0)
    }
    pub fn transfer(e:Env,holder:Address,to:Address) {
        holder.require_auth();
        let data=e.storage().persistent();
        let id:u32=data.get(&holder).unwrap();
        // Receiving a pass cannot bypass admission. Avoid requiring a second signature.
        check_entry(&e,&to);
        assert!(!data.has(&to));
        data.remove(&holder);data.set(&to,&id);
    }
    pub fn revoke(e:Env,holder:Address){
        manage(&e);
        let data=e.storage().persistent();
        let id:u32=data.get(&holder).unwrap();
        data.remove(&holder);
        data.set(&(s!("revoked"),id),&holder);
    }
    pub fn surrender(e:Env,holder:Address){
        holder.require_auth();
        let data=e.storage().persistent();
        assert!(data.has(&holder));
        data.remove(&holder);
    }
    pub fn redeem(e:Env,holder:Address)->u32{
        manage(&e);
        let data=e.storage().persistent();
        let id:u32=data.get(&holder).unwrap();
        data.remove(&holder);
        data.set(&(s!("used"),id),&holder);
        id
    }
    pub fn redeemed(e:Env,id:u32)->bool { e.storage().persistent().has(&(s!("used"),id)) }
    pub fn expand(e:Env,extra:u32){
        manage(&e);assert!(extra>0);
        let st=e.storage().instance();
        let cap:u32=st.get(&s!("limit")).unwrap();
        st.set(&s!("limit"),&cap.checked_add(extra).unwrap());
    }
}
