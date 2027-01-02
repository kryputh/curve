use curve_cdc::{Cdc, Module, Result};

#[test]
#[ignore = "requires local Quickstart and a fresh CURVE_HOME"]
fn local_passes() -> Result<()> {
    assert_eq!(std::env::var("CURVE_LOCAL").as_deref(), Ok("1"));
    assert!(!std::env::var("CURVE_HOME").unwrap().is_empty());
    let cdc = Cdc::testnet();
    cdc.quota("usage", 2, "1 hour")?;
    assert_eq!(cdc.call::<u32>("usage", "left", &[&cdc.account()?])?, 2);
    let token: String = cdc.request(serde_json::json!({"op":"assets","action":"id","params":["BIND"]}))?;
    cdc.using_asset(token).wallet("issued", None)?;
    assert_eq!(cdc.call::<String>("issued", "balance", &[])?, "0.0000000");
    cdc.budget("daily", "25")?;
    assert_eq!(cdc.call::<String>("daily", "remaining", &[])?, "25.0000000");
    cdc.create("passbook","door",serde_json::json!({"capacity":2,"features":["expand"]}))?;
    assert!(matches!(cdc.open("door")?, Module::Contract(_)));
    cdc.call::<()>("door","expand",&["5"])?;
    assert_eq!(cdc.call::<u32>("door","remaining",&[])?,7);
    assert!(cdc.account()?.starts_with('G'));
    let passes = cdc.passes("event", "Rust \"demo\" 🎉", 3)?;
    assert!(passes.info.id.starts_with('C'));
    assert_eq!(passes.claim()?, 1);
    let Module::Passes(joined) = cdc.join("invite", &passes.info.id)? else {
        panic!("wrong module")
    };
    assert_eq!(joined.remaining()?, 2);
    assert!(cdc.list()?.iter().any(|i| i.name == "event"));
    assert!(cdc.passes("event", "changed", 5).is_err());
    Ok(())
}
