use curve_cdk::{Cdk, Module, Result};

#[test]
#[ignore = "requires local Quickstart and a fresh CURVE_HOME"]
fn local_passes() -> Result<()> {
    assert_eq!(std::env::var("CURVE_LOCAL").as_deref(), Ok("1"));
    assert!(!std::env::var("CURVE_HOME").unwrap().is_empty());
    let cdk = Cdk::testnet();
    assert!(cdk.account()?.starts_with('G'));
    let passes = cdk.passes("event", "Rust \"demo\" 🎉", 3)?;
    assert!(passes.info.id.starts_with('C'));
    assert_eq!(passes.claim()?, 1);
    let Module::Passes(joined) = cdk.join("invite", &passes.info.id)? else {
        panic!("wrong module")
    };
    assert_eq!(joined.remaining()?, 2);
    assert!(cdk.list()?.iter().any(|i| i.name == "event"));
    assert!(cdk.passes("event", "changed", 5).is_err());
    Ok(())
}
