// Shared typed storage for the service contracts. No global state or admin bypass.
#![allow(dead_code)]
pub use soroban_sdk::{contract,contractimpl,symbol_short as s, Address,Env,String};
use soroban_sdk::{IntoVal,TryFromVal,Val,Symbol};
pub fn set<T:IntoVal<Env,Val>>(e:&Env,key:Symbol,v:&T){e.storage().instance().set(&key,v)}
pub fn get<T:TryFromVal<Env,Val>>(e:&Env,key:Symbol)->T{e.storage().instance().get(&key).expect("Missing setting")}
pub fn init(e:&Env,owner:Address){set(e,s!("owner"),&owner)}
pub fn admin(e:&Env){get::<Address>(e,s!("owner")).require_auth()}
pub fn now(e:&Env)->u64{e.ledger().timestamp()}
pub fn period(e:&Env,duration:u64){assert!(duration>0);set(e,s!("period"),&duration)}
pub fn until(e:&Env)->u64{now(e).checked_add(get(e,s!("period"))).unwrap()}
pub fn cap(e:&Env,n:u32){assert!(n>0);set(e,s!("cap"),&n)}
pub fn limit(e:&Env)->u32{get(e,s!("cap"))}
pub fn label(v:&String){assert!((1..=128).contains(&v.len()),"Use 1 to 128 bytes")}
pub fn put<K:IntoVal<Env,Val>,V:IntoVal<Env,Val>>(e:&Env,k:&K,v:&V){e.storage().persistent().set(k,v)}
pub fn read<K:IntoVal<Env,Val>,V:TryFromVal<Env,Val>>(e:&Env,k:&K)->Option<V>{e.storage().persistent().get(k)}
pub fn has<K:IntoVal<Env,Val>>(e:&Env,k:&K)->bool{e.storage().persistent().has(k)}
pub fn remove<K:IntoVal<Env,Val>>(e:&Env,k:&K){assert!(has(e,k),"Missing entry");e.storage().persistent().remove(k)}
pub fn count<K:IntoVal<Env,Val>>(e:&Env,k:&K)->u32{read(e,k).unwrap_or(0)}
pub fn next<K:IntoVal<Env,Val>>(e:&Env,k:&K)->u32{let n=count(e,k).checked_add(1).unwrap();put(e,k,&n);n}
