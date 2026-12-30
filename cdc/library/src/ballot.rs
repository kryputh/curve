fn window(e:&Env){
    let deadline:u64=e.storage().instance().get(&s!("deadline")).unwrap();
    assert!(e.ledger().timestamp()<deadline);
}
fn change(e:&Env,voter:&Address,choice:Option<u32>,replace:bool){
    let st=e.storage().instance();
    let votes=e.storage().persistent();
    let mut totals:Vec<u32>=st.get(&s!("totals")).unwrap();
    let old:Option<u32>=votes.get(voter);
    assert!(old.is_some()==replace);
    if let Some(i)=old {totals.set(i,totals.get(i).unwrap()-1);}
    if let Some(i)=choice {
        totals.set(i,totals.get(i).unwrap().checked_add(1).unwrap());
        votes.set(voter,&i);
        st.set(&s!("started"),&true);
    } else {votes.remove(voter);}
    st.set(&s!("totals"),&totals);
}
#[contractimpl]
impl Module {
    pub fn __constructor(e:Env, owner:Address, options:Vec<String>, duration:u64) {
        initialize(&e,owner);
        assert!((2..=32).contains(&options.len()) && duration>0);
        let mut totals=Vec::new(&e);
        for item in options.iter() {
            assert!(item.len()>0 && item.len()<=128 && options.first_index_of(&item)==Some(totals.len()));
            totals.push_back(0u32);
        }
        let st=e.storage().instance();
        st.set(&s!("options"),&options);
        st.set(&s!("totals"),&totals);
        st.set(&s!("deadline"),&e.ledger().timestamp().checked_add(duration).unwrap());
    }
    pub fn options(e:Env)->Vec<String>{e.storage().instance().get(&s!("options")).unwrap()}
    pub fn results(e:Env)->Vec<u32>{e.storage().instance().get(&s!("totals")).unwrap()}
    pub fn closes(e:Env)->u64 {e.storage().instance().get(&s!("deadline")).unwrap()}
    pub fn vote(e:Env,voter:Address,choice:u32){
        admit(&e,&voter);window(&e);change(&e,&voter,Some(choice),false);
    }
    pub fn revise(e:Env,voter:Address,choice:u32){
        admit(&e,&voter);window(&e);change(&e,&voter,Some(choice),true);
    }
    pub fn withdraw(e:Env,voter:Address){
        voter.require_auth();window(&e);change(&e,&voter,None,true);
    }
    pub fn close(e:Env){
        manage(&e);window(&e);
        e.storage().instance().set(&s!("deadline"),&e.ledger().timestamp());
    }
    pub fn extend(e:Env,seconds:u64){
        manage(&e);window(&e);assert!(seconds>0);
        let until=Self::closes(e.clone()).checked_add(seconds).unwrap();
        e.storage().instance().set(&s!("deadline"),&until);
    }
    pub fn add_option(e:Env,label:String){
        manage(&e);window(&e);
        let st=e.storage().instance();
        assert!(!st.has(&s!("started")));
        let mut options=Self::options(e.clone());
        assert!(label.len()>0 && label.len()<=128 && !options.contains(&label) && options.len()<32);
        options.push_back(label);
        let mut totals=Self::results(e.clone());
        totals.push_back(0);
        st.set(&s!("options"),&options);st.set(&s!("totals"),&totals);
    }
}
