# Curve CDC for Python

Requires Python 3.10+ and the Curve CDC CLI. Install this directory with `python -m pip install .`. Keep `curve-cdc` on PATH or set `CURVE_CDC_BIN` to the absolute executable path. Calls send a single JSON request through stdin and raise `CurveError` on bridge failure.

```python
from curve_cdc import Client

cdc = Client(timeout=120)
passes = cdc.passes("garden", title="Garden Party", capacity=50)
print(passes.id, cdc.remaining(passes.name))
```

Create with `wallet`, `vault`, `passes`, `poll` or `workflow`. Actions take the app name first. Use decimal XLM strings, one-based vote numbers and duration strings such as `"7 days"`. Use `join("guest", passes.id)` from a second account. Use distinct `CURVE_HOME` directories for independent signers, and serialize writes from each signer. If a call times out, verify the ledger before resubmitting.

The default client targets Testnet. Promotion spends real funds and deploys a separate app. After explicit mainnet setup and review, call `cdc.promote("garden")` once, then use `Client(mainnet=True)` for that app.

For a secured loan, map the principal and collateral credit issuers separately with `cdc.promote("loan", asset=mainnet_debt, quote=mainnet_collateral)`. Either keyword may be omitted for XLM, which retains its identity. `quote` applies only to contracts with a second asset. See [asset mapping](../../ASSETS.md).

Run `python -m unittest` here for isolated tests. Set `CURVE_LOCAL=1` for integration tests against a running local Stellar Quickstart with Friendbot. These tests create temporary signer directories.

## Direct contract objects

Generated product constructors return objects with named methods and type hints derived from the compiled contract interface. Signer arguments are supplied by the client. Amount results are decimal strings; timestamp getters return timezone-aware `datetime` values. Existing `cdc.call(name, action, ...)` calls still work.

```python
usage = cdc.quota("api", 100, "1 day")
usage.charge(customer_address, 1)
print(usage.left(customer_address))

loan = cdc.join("equipment", loan_contract_id)
loan.repay()  # borrower profile
```

`join`, `list`, generic `create` and `promote` preserve the corresponding contract type. Objects retain their creating client's network, timeout and signing profile, even if CURVE_HOME later changes. Set Client(home="/path/to/profile") to select a profile explicitly. Legacy cdc.call calls still use the client's explicit home or the current environment. Promotion returns a Mainnet-bound object after explicit Mainnet setup. Each user's signing profile remains separate.
