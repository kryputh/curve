fn get(e:&Env,id:u32)->(Address,u32){
    e.storage().persistent().get(&id).expect("Missing request")
}
fn update(e:&Env,id:u32,from:u32,to:u32){
    let (owner,state)=get(e,id);
    assert!(state==from);
    e.storage().persistent().set(&id,&(owner,to));
}
#[contractimpl]
impl Module {
    pub fn __constructor(e:Env,owner:Address){ initialize(&e,owner); }
    pub fn submit(e:Env,user:Address,reference:String)->u32 {
        admit(&e,&user);
        assert!(reference.len()>0 && reference.len()<=128);
        let st=e.storage().instance();
        let id=st.get::<_,u32>(&s!("count")).unwrap_or(0).checked_add(1).unwrap();
        st.set(&s!("count"),&id);
        e.storage().persistent().set(&id,&(user,0u32));
        e.storage().persistent().set(&(s!("ref"),id),&reference);
        id
    }
    pub fn reference(e:Env,id:u32)->String {e.storage().persistent().get(&(s!("ref"),id)).unwrap()}
    pub fn status(e:Env,id:u32)->u32 {get(&e,id).1}
    pub fn approve(e:Env,id:u32){manage(&e);update(&e,id,0,1);}
    pub fn reject(e:Env,id:u32){manage(&e);update(&e,id,0,2);}
    pub fn cancel(e:Env,id:u32){get(&e,id).0.require_auth();update(&e,id,0,3);}
    pub fn appeal(e:Env,id:u32){admit(&e,&get(&e,id).0);update(&e,id,2,0);}
    pub fn amend(e:Env,id:u32,reference:String){
        let (owner,state)=get(&e,id);
        admit(&e,&owner);
        assert!(state==0 && reference.len()>0 && reference.len()<=128);
        e.storage().persistent().set(&(s!("ref"),id),&reference);
    }
    pub fn complete(e:Env,id:u32){get(&e,id).0.require_auth();update(&e,id,1,4);}
    pub fn rescind(e:Env,id:u32){manage(&e);update(&e,id,1,2);}
}
