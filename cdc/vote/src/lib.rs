#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env, String, Vec};

/// Public, single-choice poll. Each address can cast one vote.
/// Addresses are not proof of unique human identity.
#[contract]
pub struct Vote;

#[contractimpl]
impl Vote {
    pub fn __constructor(env: Env, question: String, options: Vec<String>, duration: u64) {
        assert!((1..=1024).contains(&question.len()), "Invalid question");
        assert!((2..=32).contains(&options.len()), "Expected 2 to 32 options");
        assert!(duration > 0, "Invalid duration");
        let deadline = env.ledger().timestamp().checked_add(duration).expect("Invalid deadline");
        let mut counts = Vec::<u32>::new(&env);
        for option in options.iter() {
            assert!((1..=128).contains(&option.len()), "Invalid option");
            assert!(options.first_index_of(&option) == Some(counts.len()), "Duplicate option");
            counts.push_back(0);
        }
        let state = env.storage().instance();
        state.set(&symbol_short!("question"), &question);
        state.set(&symbol_short!("options"), &options);
        state.set(&symbol_short!("closes"), &deadline);
        state.set(&symbol_short!("results"), &counts);
    }

    pub fn question(env: Env) -> String {
        env.storage().instance().get(&symbol_short!("question")).unwrap()
    }

    pub fn options(env: Env) -> Vec<String> {
        env.storage().instance().get(&symbol_short!("options")).unwrap()
    }

    pub fn closes(env: Env) -> u64 {
        env.storage().instance().get(&symbol_short!("closes")).unwrap()
    }

    pub fn results(env: Env) -> Vec<u32> {
        env.storage().instance().get(&symbol_short!("results")).unwrap()
    }

    pub fn vote(env: Env, voter: Address, choice: u32) {
        voter.require_auth();
        assert!(env.ledger().timestamp() < Self::closes(env.clone()), "Poll closed");
        let voters = env.storage().persistent();
        assert!(!voters.has(&voter), "Already voted");
        let mut counts = Self::results(env.clone());
        let count = counts.get(choice).expect("Invalid choice");
        counts.set(choice, count.checked_add(1).expect("Vote count overflow"));
        env.storage().instance().set(&symbol_short!("results"), &counts);
        voters.set(&voter, &true);
    }
}
