fn coin(e: &Env) -> token::Client<'_> {
    let id: Address = e.storage().instance().get(&s!("asset")).unwrap();
    token::Client::new(e,&id)
}
fn spend(e:&Env, to:Address, amount:i128) {
    let st = e.storage().instance();
    let here = e.current_contract_address();
    assert!(amount > 0 && to != here);
    assert!(e.ledger().timestamp() >= st.get::<_,u64>(&s!("until")).unwrap_or(0));
    let max = st.get::<_,i128>(&s!("cap")).unwrap_or(i128::MAX);
    assert!(amount <= max);
    let reserve = st.get::<_,i128>(&s!("reserve")).unwrap_or(0);
    assert!(coin(e).balance(&here) - amount >= reserve);
    if st.get::<_,bool>(&s!("limited")).unwrap_or(false) {
        assert!(e.storage().persistent().has(&(s!("payee"), &to)));
    }
    coin(e).transfer(&here,&to,&amount);
}
#[contractimpl]
impl Module {
    pub fn __constructor(e:Env, owner:Address, asset:Address) {
        initialize(&e, owner);
        e.storage().instance().set(&s!("asset"),&asset);
    }
    pub fn deposit(e:Env, from:Address, amount:i128) {
        admit(&e,&from);
        assert!(amount > 0);
        coin(&e).transfer(&from,&e.current_contract_address(),&amount);
    }
    pub fn balance(e:Env) -> i128 { coin(&e).balance(&e.current_contract_address()) }
    pub fn send(e:Env, to:Address, amount:i128) { manage(&e); spend(&e,to,amount); }
    pub fn cap(e:Env, amount:i128) {
        manage(&e); assert!(amount>0);
        e.storage().instance().set(&s!("cap"),&amount);
    }
    pub fn reserve(e:Env, amount:i128) {
        manage(&e); assert!(amount>=0);
        e.storage().instance().set(&s!("reserve"),&amount);
    }
    pub fn lock(e:Env, until:u64) {
        manage(&e);
        let st=e.storage().instance();
        assert!(until>st.get::<_,u64>(&s!("until")).unwrap_or(0));
        st.set(&s!("until"),&until);
    }
    pub fn payee(e:Env, to:Address, allowed:bool) {
        manage(&e);
        e.storage().instance().set(&s!("limited"),&true);
        let key=(s!("payee"),to);
        if allowed {e.storage().persistent().set(&key,&true);}
        else {e.storage().persistent().remove(&key);}
    }
    pub fn allowance(e:Env, delegate:Address, amount:i128) {
        manage(&e); assert!(amount>=0);
        e.storage().persistent().set(&(s!("budget"),delegate),&(admin(&e),amount));
    }
    pub fn draw(e:Env, delegate:Address, amount:i128) {
        delegate.require_auth();
        let key=(s!("budget"),delegate.clone());
        let (owner,left):(Address,i128)=e.storage().persistent().get(&key).unwrap();
        assert!(owner==admin(&e) && amount>0 && amount<=left);
        e.storage().persistent().set(&key,&(owner,left-amount));
        spend(&e,delegate,amount);
    }
}
