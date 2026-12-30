# Curve CDK for Rust

Add this directory as a path dependency with `cargo add --path /path/to/cdc/bindings/rust`.
Install the Curve CDK CLI on your PATH or set `CURVE_CDK_BIN` to the absolute
path of its executable. This library targets host applications, not on-chain Wasm.

```rust
use curve_cdk::{Cdk, Result};

fn main() -> Result<()> {
    let curve = Cdk::testnet();
    let passes = curve.passes("meetup", "Meetup", 100)?;
    println!("{}", passes.claim()?);
    let poll = curve.poll("venue", "Where?", &["Hall", "Park"], "1 day")?;
    poll.vote(1)?;
    println!("{:?}", poll.results()?);
    Ok(())
}
```

Use `wallet(name, limit)`, `vault(name, lock, limit)`, or
`workflow(name, stages, self_service)` for other modules. XLM amounts are
decimal strings. Pass None to omit a limit or lock. Each operation starts
the CLI, shares its configured identity and blocks until completion.

`account()`, `list()`, `open(name)` and `join(name, invite)` use the selected
network. `promote(name)` explicitly requests a real Mainnet deployment.
Use `Cdk::mainnet().open(name)?` for promoted apps. Mainnet writes can spend
real funds.

Run the integration test with local Stellar Quickstart running and a fresh home.

```sh
CURVE_LOCAL=1 NO_PROXY=127.0.0.1 CURVE_HOME="$(mktemp -d)" \
  CURVE_CDK_BIN="$(realpath ../../cli.mjs)" cargo test --test local -- --ignored
```
