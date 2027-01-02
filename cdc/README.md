# 🟣 Curve Development Contract (CDC)

![Curve CDC](https://img.shields.io/badge/Curve-CDC-7928CA?style=for-the-badge)

Define Stellar apps in JavaScript, TypeScript, Python, Java, Go, Rust or declarative HTML. The shared Node runtime handles account creation on Testnet, deployment, signing and contract calls.

[Browse sectors and coverage](SECTORS.md) · [Browse the direct contract index](DIRECT.md) · [Wallet, vault, escrow and other core calls](CONTRACTS.md)

Import a function and call it with a local name and its arguments. No application description or code generation step is needed by the developer.

```ts
import { quota } from "@curve/cdc"

const usage = await quota("api", { capacity: 100, duration: "1 day" })
await usage.charge(customerAddress, 1)
const remaining = await usage.left(customerAddress)
```

The deploying account controls this quota. Windows use UTC Unix time boundaries. An application must check the result before granting access. Only use public identifiers on chain.

The library counts independent Rust implementations separately from optional feature combinations, presets, language bindings, and deployments. Four configurable designs support 4,096 combinations. All contracts are unaudited. Use a private ledger or Stellar Testnet for evaluation.

For Node.js 22.12+, install with `npm install @curve/cdc` once published. When working directly in this repository, run `npm ci` inside `cdc` and import from `./index.mjs` there. No Stellar CLI, Rust compiler, browser extension, API token or separate deployment command is required.

```js
import { vault } from "@curve/cdc"

const savings = await vault("holiday", { lock: "7 days", limit: "25" })
await savings.deposit("10")
console.log(await savings.balance(), await savings.unlock())
```

The first call creates a local signing identity, obtains test XLM via Friendbot, installs the compiled code if missing, deploys the contract and returns a client. Use the same name and configuration to reconnect. Repeating a deposit sends money again. Use a different name for new rules. This package targets **Stellar Testnet**, which resets periodically. Mainnet requires explicit opt-in and a separate signer.

## Sectors and coverage

Use `CDC.sectors.list()` to browse functional sectors and `CDC.sectors.get("wallets")` to inspect subsectors, use cases, limitations and verification evidence. `CDC.sectors.find({coverage: "gap", priority: "P0"})` identifies foundational missing capabilities. Coverage counts are computed from [the catalog](sectors/catalog.json), independently of binary counts.

```js
const { securedloan } = CDC.usingAsset(principalAsset).sectors.contracts("lending")
const loan = await securedloan("equipment", {
  beneficiary: borrowerAddress, quote: collateralAsset,
  amount: "100", goal: "200", interest: 500, duration: "30 days"
})
```

This creates a fixed collateral agreement. The lender calls `fund()`, the borrower joins the contract and calls `borrow()` then `repay()`. Repayment enters contract custody and releases collateral; the lender calls `collect()` separately, so a restricted lender trustline cannot force borrower default. The contract enforces the agreed amounts and deadline. It does not value collateral or perform market-price liquidation. Sector discovery works on selected-asset and explicitly enabled Mainnet contexts too.

For a cliff grant, call `CDC.cliffvesting("team", { beneficiary: recipientAddress, amount: "100", duration: "365 days", cliff: "90 days" })`. Owner `fund()` starts the schedule; the beneficiary joins and calls `claim()` after the cliff. The grant is irrevocable and reaches the exact amount at maturity.

## Command line

Run `curve-cdc --help` for commands and `curve-cdc --version` for the installed version. Direct deployment uses the same functions as the language APIs.

```sh
curve-cdc deploy quota api '{"capacity":100,"duration":"1 day"}'
```

Run `curve-cdc call NAME ACTION ARG...` to invoke a saved contract. Read [RELEASE.md](RELEASE.md) for package verification and publishing.

## Language guides

[Python](bindings/python/README.md) · [Go](bindings/go/README.md) · [Java](bindings/java/README.md) · [Rust](bindings/rust/README.md) · [HTML](HTML.md)

Bindings call the same executable over stdin. Point CURVE_CDC_BIN to the absolute path of cli.mjs in a checkout or use the installed curve-cdc command. HTML is processed by the command line, never by opening a browser.

[Stellar account and claimable balance calls](STELLAR.md)

[Choose a Stellar-issued asset for contracts](ASSETS.md)

## Payments, wallets and apps

- `CDC.payments.send("2.50", address)` transfers native XLM. `CDC.payments.split([{to: alice, amount: "8"}, {to: bob, amount: "2"}])` groups up to 100 payments into one atomic transaction. The source is your signing account, separate from contract deposits. An optional public memo is limited to 28 bytes. Calls return the ledger and transaction hash.
- `CDC.wallets.vault` and `CDC.wallets.wallet` manage contract balances. `CDC.dapps` includes passes, polls and workflows.
- Browse `CDC.catalog.categories()`, then call `await CDC.launch("rent-reserve", "april")`. See the [catalog](CATALOG.md) for custom definitions, indexing and filtering.

## Define an application in one function

```js
import CDC from "@curve/cdc"

const club = await CDC.app("club", ({ wallet, passes, poll, workflow }) => ({
  treasury: wallet({ limit: 50 }),
  entry: passes({ title: "Opening night", capacity: 100 }),
  location: poll({
    question: "Where do we meet?",
    options: ["Accra", "Lagos"],
    duration: "2 days"
  }),
  orders: workflow({ stages: ["Requested", "Packed", "Collected"] })
}))

const order = await club.orders.open()
await club.orders.advance(order)
console.log(await club.orders.status(order)) // Packed
console.log(club.location.id) // Share this ID with voters
```

The callback defines separate contracts under one namespace. Each module is independently callable. Deployment is sequential and resumable, with no atomicity across contracts. JavaScript in the callback runs locally. Only rules supported by the bundled contracts are enforced on Stellar.

## Call any module

Each module can also be imported by name and called with a name and options. Calls return promises.

| Import | Options | Methods |
| --- | --- | --- |
| vault | Optional lock and limit | deposit(amount), withdraw(amount), send(amount, recipient), balance(), unlock() |
| wallet | Optional limit | Same methods as a vault without a time lock |
| passes | title, capacity from 1 to 10,000 | claim(), remaining() |
| poll | question, options, duration | vote(1), results(), closes() |
| workflow | stages, optional selfService | open(), status(id), advance(id), count() |

- Money uses test XLM. The deploying account controls the funds. Use decimal strings for exact amounts, up to seven places. The limit applies per transfer, including withdrawals. Repeated transfers can exceed it in total. Lock starts at deployment and applies to every withdrawal until expiry. Depositing again does not reset the clock. Send only to funded Stellar G addresses. A wallet is an owner-controlled balance contract, not a standalone account signer.
- Durations use seconds, minutes, hours, days or weeks up to 365 days. Ledger expiry, archival or Testnet resets can interrupt access before that date.
- Each address can get one numbered pass or vote once per poll. Poll choices start at 1. Votes are public. Use passbook with redeem for redemption. Addresses are not verified identities.
- Anyone can open a workflow record. Only the owner can advance it unless selfService is true, in which case its creator can also advance it. A record moves one stage at a time.
- Use `await CDC.join("city", sharedId)` on another machine to verify and connect to a poll, workflow or pass contract by ID. Call `await CDC.call("city", "vote", ["2"])` or use the returned client's methods. `CDC.account()` returns your public address and `CDC.list()` lists your local deployments and joined contracts.

## Promote from Testnet

```js
import CDC from "@curve/cdc"
const build = () => CDC.vault("holiday", { lock: "7 days", limit: "25" })
const practice = await build()
const live = await CDC.promote(practice)
```

Passing the factory directly as `await CDC.promote(build)` also works. Use a factory that only defines the deployment. Its body runs on the default network. Promotion verifies the saved rules, signing identity and deployed code on public Testnet, then creates a new instance using the mainnet asset and owner. Only deployments created with saved rules are eligible. No balances, keys, transaction history, records or votes are copied. Timers restart at deployment. A retry with the same name and rules reuses the same contract. Use `CDC.mainnet().call("holiday", "balance")` for later access.

Credit assets require explicit Mainnet issuer mappings. For a secured loan, map the principal and collateral separately with `CDC.promote(loan, { asset: mainnetPrincipal, quote: mainnetCollateral })`. Omitted XLM assets remain XLM. See [asset selection and promotion](ASSETS.md) for all five language helpers.

**Mainnet transactions incur real fees and transfers are irreversible.** Configure all of these only in a trusted process after reviewing the code. Never use a Testnet key on mainnet.

| Setting | Value |
|---|---|
| CURVE_ENABLE_MAINNET | YES |
| CURVE_MAINNET_RPC | Trusted HTTPS Stellar mainnet RPC URL |
| CURVE_MAINNET_ADDRESS | Funded dedicated signing account's public G address |
| CURVE_MAINNET_SECRET | Matching secret supplied through a secret manager |
| CURVE_MAX_FEE_STROOPS | Per-transaction fee ceiling, excluding transferred amounts |

A deployment can require multiple transactions. Isolate CURVE_HOME by account. Do not provide mainnet credentials to untrusted apps or assistant processes. The built-in signer reads a secret in memory. Mainnet credentials are never saved by the CDC.

## Runtime boundaries

Each installation uses a single signing key per network. The local or Testnet secret is stored **unencrypted** in a private file under ~/.curve, with mode 0600 on Unix. Protect this directory and never commit it. Set CURVE_HOME before starting Node to isolate profiles. Do not share a signing profile between users or parallel processes. Writes are serialized within a single CDC process. This package is for trusted Node processes. Do not expose its methods as an unauthenticated web API.

Use CURVE_LOCAL=1 with a running Stellar Quickstart standalone node on 127.0.0.1:8000 serving /rpc and /friendbot, or set CURVE_LOCAL_PORT for another local port. The default network needs soroban-testnet.stellar.org and friendbot.stellar.org. If a transaction times out, verify the transaction hash before repeating a money operation. Write operations can restore archived entries before resimulation; this has transport-fixture coverage and still needs forced live archival verification. Signer key recovery is not implemented. These contracts have not been audited.

## Optional command line and assistant integration

```sh
npx curve-cdc create travel "a vault locked for 7 days with a limit of 20 XLM"
npx curve-cdc call travel balance
npx curve-cdc create orders "workflow: requested > ready > collected"
npx curve-cdc call orders open
```

The short description syntax accepts fixed patterns. Unsupported rules throw errors. The optional curve-mcp stdio command exposes define, create, account, list, join and call to trusted MCP clients. Require tool approval for writes in your client. The bridge itself has signing access.

## Rebuild from source

With Rust and the wasm32v1-none target installed, run `cargo build --locked --target wasm32v1-none --release` in each crate. Copy the resulting release binaries to pass.wasm, money/money.wasm, vote/vote.wasm and flow/flow.wasm respectively. Rebuilding can change the hash and therefore deployment identity. Pin the CDC version in an existing application.

## Archived Soroban storage

A contract write that needs archived ledger entries now confirms one restoration transaction before re-simulating and submitting the requested action. Both transactions use the existing signing and Mainnet fee-ceiling checks. Restoration spends a separate transaction fee, even if the subsequent action fails. Read-only calls never spend restoration fees and report that restoration is needed. Uncertain confirmations stop the operation without automatic retries.
