# Curve CDC for Go

Requires Go 1.21+ and the Curve CDC CLI. Keep `curve-cdc` on PATH or set `CURVE_CDC_BIN` to the absolute executable path. For a local checkout, add `replace github.com/kryputh/curve/cdc/bindings/go => /absolute/path/to/cdc/bindings/go` to your app's go.mod and run `go mod tidy` after importing.

```go
package main

import (
    "context"
    "log"

    "github.com/kryputh/curve/cdc/bindings/go"
)

func main() {
    c := cdc.Client{}
    ctx := context.Background()
    passes, err := c.Passes(ctx, "garden", cdc.PassesOptions{Title: "Garden Party", Capacity: 50})
    if err != nil { log.Fatal(err) }
    remaining, err := c.Remaining(ctx, passes.Name)
    if err != nil { log.Fatal(err) }
    log.Println(passes.ID, remaining)
}
```

Create with `Wallet`, `Vault`, `Passes`, `Poll` or `Workflow`. Actions take a context and app name first. Use decimal XLM strings, one-based vote numbers and duration strings such as `"7 days"`. Use `c.Join(ctx, "guest", passes.ID)` from a second account. Use distinct `CURVE_HOME` directories for independent signers and serialize writes per signer. After cancellation check the ledger before resubmitting.

The zero-value client targets Testnet. Promotion spends real funds and deploys a separate app. After explicit mainnet setup and review, use `c.Promote(ctx, "garden")` once, then use `cdc.Client{Mainnet: true}` for that app.

For a secured loan, explicitly map each credit issuer with `c.PromoteWithOptions(ctx, "loan", cdc.PromotionOptions{Asset: mainnetDebt, Quote: mainnetCollateral})`. Leave a field empty to retain XLM. `Quote` applies only to contracts with a second asset. Existing `Promote` calls retain their primary-asset behavior. See [asset mapping](../../ASSETS.md).

Run `go test ./...` here for isolated tests. Use `CURVE_LOCAL=1 go test -count=1 ./...` for integration tests against a running local Stellar Quickstart with Friendbot. These tests create temporary signer directories.
