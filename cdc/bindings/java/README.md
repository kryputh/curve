# Curve CDK for Java

Use JDK 17+ and Maven. Run `mvn install` here, then depend on
`curve:curve-cdk:0.1.0`. Install the Curve CDK CLI on your PATH or set
`CURVE_CDK_BIN` to the absolute path of its executable.

```java
import curve.cdk.CDK;
import java.util.List;

class Demo {
    public static void main(String[] args) {
        CDK curve = new CDK();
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
Use `CDK.mainnet().open(name)` for already promoted apps. Mainnet writes
can spend real funds.

With local Stellar Quickstart running, test from this directory with a fresh home.

```sh
CURVE_LOCAL=1 NO_PROXY=127.0.0.1 CURVE_HOME="$(mktemp -d)" \
  CURVE_CDK_BIN="$(realpath ../../cli.mjs)" mvn test
```
