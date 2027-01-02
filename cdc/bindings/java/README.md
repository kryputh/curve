# Curve CDC for Java

Use JDK 17+ and Maven. Run `mvn install` here, then depend on
`curve:curve-cdc:0.1.0`. Install the Curve CDC CLI on your PATH or set
`CURVE_CDC_BIN` to the absolute path of its executable.

```java
import curve.cdc.CDC;
import java.util.List;

class Demo {
    public static void main(String[] args) {
        CDC curve = new CDC();
        var passes = curve.passes("meetup", "Meetup", 100);
        System.out.println(passes.claim());
        var poll = curve.poll("venue", "Where?", List.of("Hall", "Park"), "1 day");
        poll.vote(1);
        System.out.println(poll.results());
    }
}
```

Use `wallet(name, limit)`, `vault(name, lock, limit)`, or
`workflow(name, stages, selfService)` for other modules. XLM amounts are decimal
strings. Pass null to omit a limit or lock. Each operation starts the CLI,
shares its configured identity and blocks until it completes. A rejected
request throws an exception.

`account()`, `list()`, `open(name)` and `join(name, invite)` use Testnet by
default. `promote(name)` explicitly requests a real Mainnet deployment.
Use `CDC.mainnet().open(name)` for already promoted apps. Mainnet writes
can spend real funds.

For a secured loan, explicitly map both credit issuers with `cdc.promote("loan", new CDC.PromotionOptions(mainnetDebt, mainnetCollateral))`. Pass `null` for a field to retain XLM. The second field applies only to contracts with a second asset. Existing `promote(name, mainnetAsset)` calls retain their behavior. See [asset mapping](../../ASSETS.md).

With local Stellar Quickstart running, test from this directory with a fresh home.

```sh
CURVE_LOCAL=1 NO_PROXY=127.0.0.1 CURVE_HOME="$(mktemp -d)" \
  CURVE_CDC_BIN="$(realpath ../../cli.mjs)" mvn test
```

## Direct product methods

Product constructors now return generated contract classes, with methods and types read from the compiled Soroban interface. Signer arguments are supplied automatically. Amounts use decimal strings, timestamps use `Instant`, and unsigned 32-bit values use Java `long`.

```java
var usage = cdc.quota("api", 100, "1 day");
usage.charge(customerAddress, 1);
long left = usage.left(customerAddress);
```

`open` and `join` return the corresponding generated subclass. Each object retains the enclosing CDC client's network and signing profile. Existing `Contract.invoke` and `cdc.call` usages remain available. Java keywords and inherited object method names receive a trailing underscore in the generated API while retaining the original contract method on the wire.
