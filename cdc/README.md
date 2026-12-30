# Curve Development Contracts

Install the packaged SDK into a Node.js 22+ project with `npm install ./curve-cdc-0.1.0.tgz`. When working directly in this repository, run `npm ci` inside `cdc` and import from `./index.mjs` there. No Stellar CLI, Rust compiler, browser extension, API token or separate deployment command is required.

```js
import { vault } from "@curve/cdc"

const savings = await vault("holiday", { lock: "7 days", limit: "25" })
await savings.deposit("10")
console.log(await savings.balance(), await savings.unlock())
```

The first call creates a local signing identity, obtains test XLM via Friendbot, installs the compiled code if missing, deploys the contract and returns a client. Use the same name and configuration to reconnect. Repeating a deposit sends money again. Use a different name for new rules. This package targets **Stellar Testnet**, which resets periodically. It cannot sign mainnet transactions.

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
- Each address can get one numbered pass or vote once per poll. Poll choices start at 1. Votes are public. No identity verification or pass redemption is included.
- Anyone can open a workflow record. Only the owner can advance it unless selfService is true, in which case its creator can also advance it. A record moves one stage at a time.
- Use `await CDC.join("city", sharedId)` on another machine to verify and connect to a poll, workflow or pass contract by ID. Call `await CDC.call("city", "vote", ["2"])` or use the returned client's methods. `CDC.account()` returns your public address and `CDC.list()` lists your local deployments and joined contracts.

## Runtime boundaries

Each installation uses a single signing key per network. The secret is stored **unencrypted** in a private file under ~/.curve, with mode 0600 on Unix. Protect this directory and never commit it. Set CURVE_HOME before starting Node to isolate profiles. Do not share a signing profile between users or parallel processes. Writes are serialized within a single SDK process. This package is for trusted Node processes. Do not expose its methods as an unauthenticated web API.

Use CURVE_LOCAL=1 with a running Stellar Quickstart standalone node on 127.0.0.1:8000 serving /rpc and /friendbot. The default network needs soroban-testnet.stellar.org and friendbot.stellar.org. If a transaction times out, verify the transaction hash before repeating a money operation. The SDK has no automatic restoration of archived ledger entries or key recovery. These contracts have not been audited.

## Optional command line and assistant integration

```sh
npx curve create travel "a vault locked for 7 days with a limit of 20 XLM"
npx curve call travel balance
npx curve create orders "workflow: requested > ready > collected"
npx curve call orders open
```

The short description syntax accepts fixed patterns. Unsupported rules throw errors. The optional curve-mcp stdio command exposes define, create, account, list, join and call to trusted MCP clients. Require tool approval for writes in your client. The bridge itself has signing access.

## Rebuild from source

With Rust and the wasm32v1-none target installed, run `cargo build --locked --target wasm32v1-none --release` in each crate. Copy the resulting release binaries to pass.wasm, money/money.wasm, vote/vote.wasm and flow/flow.wasm respectively. Rebuilding can change the hash and therefore deployment identity. Pin the SDK version in an existing application.
