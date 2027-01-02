# Curve Development Contract library

[Additional contracts by section and method](DIRECT.md)

## Direct calls

Import the function for the behavior you need. The first argument is a local name for the deployment. Reusing that name with the same arguments reconnects to it. Amounts below default to XLM. Use CDC.usingAsset(id) for a Stellar-issued asset as described in ASSETS.md. Use decimal strings to preserve precision.

```ts
import { budget } from "@curve/cdc"

const card = await budget("lunch", { amount: "25" })
await card.deposit("100")
await card.send("8", recipient)
console.log(await card.remaining()) // "17.0000000" on the same UTC day
```

Calls that move funds repeat on every invocation. The limit is cumulative per UTC day. A deposit does not reset it. The remaining allowance may exceed the balance.

| Section | Direct call | What the contract enforces |
|---|---|---|
| Wallets | `budget("daily", { amount: 25 })` | Only the owner can spend. The daily allowance resets at midnight UTC. |
| Wallets | `notice("safe", { duration: "2 days" })` | Deposit, then request a withdrawal. Only the owner can collect after the wait. Canceling clears the request. |
| Wallets | `joint("team", { beneficiary: approver })` | The owner proposes one payment with `propose(to, amount)`. The second signer approves its ID. A canceled ID cannot be reused. Losing either key can lock funds. |
| Finance | `invoice("order", { amount: 90 })` | Payers can settle in installments via `pay(amount)`. Funds go to the issuer. Overpayment fails. |
| Finance | `gift("birthday", { beneficiary, amount: 10, duration: "7 days" })` | The sender calls `fund()`. The beneficiary can claim before expiry. Only the sender can reclaim after expiry. The clock starts at deployment. |
| Finance | `store("prints", { amount: 5, capacity: 20 })` | Buyers call `buy(quantity)`. The contract settles payment and records units sold per buyer. Delivery remains external. |
| DApps | `roles("team")` | The administrator grants and revokes roles. Check membership with `has(user, role)`. Other apps must enforce their own access rules. |
| DApps | `credentials("course", { duration: "52 weeks" })` | The issuer calls `issue(user, reference)` and can revoke by ID. Validity expires automatically. References are public. |
| DApps | `registry("handles")` | Register, transfer, resolve or release a unique name in this contract. The creator receives root. Use lowercase letters, digits and internal hyphens, up to 32 bytes. |

For a second signer, share the contract ID. In a separate signing profile call `const bill = await CDC.join("my-order", id)` then `await bill.pay("10")` in JavaScript. Always verify the contract ID and terms before paying.

### Same daily budget in each binding

Use the client initialized in the language guide. Each line independently creates or opens the same type of wallet.

| Interface | Call |
|---|---|
| Python | `cdc.budget("daily", "25")` |
| Go | `card, err := cdc.Budget(ctx, "daily", "25")` |
| Java | `var card = cdc.budget("daily", "25");` |
| Rust | `let card = cdc.budget("daily", "25")?;` |
| HTML via CDC CLI | `<curve-budget name="daily" amount="25"></curve-budget>` |

The nine functions above each have their own Rust implementation and compiled binary. Rebuild them from the CDC directory with `bash products/rebuild.sh` using Rust with the wasm32v1-none target. They have no independent security audit.

## Configurable contracts

Choose an application family and the actions it should permit. CDC selects the matching Soroban binary, validates the inputs and returns a callable client. Names are scoped to your local profile and network. A new name gives you a new deployment.

```ts
import CDC from "@curve/cdc"

const door = await CDC.passbook("community-meetup", {
  capacity: 80,
  features: ["invite", "redeem"]
})
await door.invite(guestAddress, true)
console.log(door.id)
```

A guest using a different signing profile runs `const ticket = await CDC.join("my-ticket", sharedId)` and `await ticket.claim()`. The organizer calls `await door.redeem(guestAddress)`. The selected binary has no transfer or capacity expansion entry point. Initialize restricted access before circulating the ID. Admission is public until the first invitation transaction confirms, so these contracts are unsuitable for a private launch requiring atomic setup.

## Choose a variant

| Section | Constructor | Built-in actions | Optional actions |
|---|---|---|---|
| Wallets | treasury(name, {features}) | deposit(amount), balance(), send(amount, to) | cap(amount), reserve(amount), lock(until), payee(to, allowed), allowance(delegate, amount) with draw(amount) |
| Governance | ballot(name, {options, duration, features}) | vote(choice), results(), options(), closes() | revise(choice), withdraw(), close(), extend(seconds), add_option(label) |
| Access | passbook(name, {capacity, features}) | claim(), pass(holder), remaining() | transfer(to), revoke(holder), surrender(), redeem(holder) with redeemed(id), expand(extra) |
| DApps | requests(name, {features}) | submit(reference), reference(id), status(id), approve(id), reject(id) | cancel(id), appeal(id), amend(id, reference), complete(id), rescind(id) |

Each family also has five selectable controls. Specify their exact names in the features array. Omit features for the base version.

| Control | Effect |
|---|---|
| pause | The administrator can pause and resume admission with a boolean. |
| block | block(user, true) denies admission. Pass false to undo. |
| invite | invite(user, true) permanently switches to an allowlist and admits that address. False removes an address. Blocking takes precedence. |
| schedule | schedule(unixSeconds) sets the earliest admission time. It does not change election deadlines. |
| nominate | The current administrator nominates a successor who must call accept(). |

All variants expose administrator(). Admission checks apply to deposits, votes and vote revisions, pass claims and transfer recipients, request submissions, amendments and appeals. They do not freeze all operations. For example, pausing a treasury still allows authorized spending.

- **Treasury.** Anyone admitted may contribute. Deposits become treasury property. Only the administrator can pay out or grant a draw allowance. Set a reserve or allowance to zero to clear it. The cap is per transfer. A lock can only be lengthened. The first payee rule restricts all payouts including delegate draws to allowed destinations. Allowances are tied to the granting administrator. Revoke allowances before returning control to a previous administrator.
- **Ballots.** Choices start at one. Votes are public, with one current vote per address. Additional options can only be added before voting starts. Only the administrator can close or extend an open ballot.
- **Passbooks.** A holder may have one active pass. A transfer, surrender, redemption or revocation clears that holding and never restores issuance capacity. A former holder may claim another pass if still admitted and capacity remains. Only the administrator can redeem, revoke or expand.
- **Requests.** References are public strings of up to 128 bytes. Do not include personal data. Status values are pending (0), approved (1), rejected (2), canceled (3) and completed (4). The creator can amend or cancel pending requests, appeal rejections and complete approvals when those actions are enabled. The administrator handles approval, rejection and rescission.

## Find, inspect and export code

```js
const variants = CDC.library.find({
  category: "Wallets", include: ["reserve", "cap"], exclude: ["allowance"]
})
const id = CDC.library.select("treasury", ["reserve", "cap"])
const wasm = CDC.library.code(id)
console.log(CDC.inspect(wasm).methods)
```

The library ID is the SHA-256 digest of the executable artifact. It is different from the Stellar address of an instance. Use CDC.library.sections() to list the available groups. Use CDC.library.describe(id) for the constructor family and features.

### How the count is derived

Four source families each have ten independently selectable capabilities. Each subset produces a separate deployable WASM artifact. The linker removes disabled exports and their Soroban spec entries and substitutes traps for their function bodies. Paired actions such as nominate and accept are included together. This produces **4,096 executable variants from four implementations**. Deployment arguments, account addresses, application names and catalog presets do not increase the count.

The [bundle](library/contracts.bin) stores individually compressed artifacts with offsets and digests in [the index](library/index.json). Rebuild from the checked-in templates using npm run build:library. To recompile the Rust templates too, run bash library/rebuild.sh from a checkout after npm ci with Rust and wasm32v1-none installed. Run node --test library.test.mjs to check every artifact, ABI, enabled method set and executable-section digest. The ledger suite exercises selected combinations. It does not execute every state transition on all variants.

## Finance

These four separately implemented contracts use the network's native XLM token contract. Amounts are decimal XLM strings with up to seven fractional digits.

| Constructor | Behavior |
|---|---|
| CDC.finance.escrow(name, {seller, amount, duration}) | Buyer calls fund() then release() before expiry or refund() after expiry. Status is pending (0), funded (1), released (2) or refunded (3). Check expires() and status(). There is no arbiter. |
| CDC.finance.crowdfund(name, {goal, duration}) | Backers call contribute(amount) before the deadline. Only the creator can collect() on success. On failure, each backer calls refund(). Read pledged(), total(), deadline() and collected(). Total records historical contributions. |
| CDC.finance.vesting(name, {beneficiary, duration}) | The owner calls fund(amount) once to start linear vesting. The beneficiary calls claim() to receive available funds. Read available(), claimed() and end(). There is no cancellation. |
| CDC.finance.split(name, {recipients, shares}) | A payer calls pay(amount). Provide 2–16 unique addresses and integer basis points totaling 10,000. The last recipient receives the rounding remainder. Read recipients() and shares(). |

Inspect recipient addresses before promotion. Testnet and mainnet are distinct ledgers. CDC substitutes the mainnet owner and native token and preserves explicit destination addresses. Verify that the recipients control funded accounts on the target network. These contracts have no automatic keeper or automatic storage restoration. They are unaudited.

## Native Stellar assets and exchange

Use the string XLM for native currency or CODE:ISSUER for assets. These commands submit native Stellar operations. They are excluded from the WASM count.

- CDC.assets.id(code) builds the asset ID for the current issuer. The recipient calls CDC.assets.trust(id, limit) before the issuer calls CDC.assets.issue(code, amount, recipient). Trustlines consume account reserves.
- CDC.assets.send(id, amount, recipient) transfers an asset. CDC.assets.burn(id, amount) returns issued tokens to the issuer. CDC.assets.balance(id) reads the account or trustline balance, including reserved funds.
- CDC.exchange.sell(sell, buy, amount, numerator, denominator) places a limit order. Price is buying units per selling unit. A resting offer returns an offerId. CDC.exchange.cancel(sell, buy, offerId) cancels it.
- CDC.exchange.swap(sell, buy, amount, minimumReceived, path) performs a strict-send path payment back to the caller. The optional path contains up to five intermediate assets. The caller chooses the route and slippage bound.

## Use the same modules across languages

All bindings run the same local Node bridge. Each example uses a fresh profile or the same name and rules. No Soroban source is required.

```python
from curve_cdc import Client
cdc = Client()
cdc.create("passbook", "doors", capacity=50, features=["expand"])
cdc.call("doors", "expand", 10)
```

```go
client := cdc.Client{}
_, err := client.Create(ctx, "passbook", "doors", map[string]any{
    "capacity": 50, "features": []string{"expand"},
})
if err != nil { return err }
_, err = client.Call(ctx, "doors", "expand", "10")
```

```java
CDC cdc = new CDC();
cdc.create("passbook", "doors", Map.of("capacity", 50, "features", List.of("expand")));
cdc.call("doors", "expand", "10");
```

```rust
let cdc = Cdc::testnet();
cdc.create("passbook", "doors", serde_json::json!({"capacity":50,"features":["expand"]}))?;
cdc.call::<()>("doors", "expand", &["10"])?;
```

```html
<curve-passbook name="doors" capacity="50" features="expand"></curve-passbook>
```

HTML defines contracts. Submit the file with curve-cdc html and run actions with curve-cdc call. For native operations send a bridge request with op equal to assets, exchange or payments, an action name and ordered params. Use request() in Python, Java and Rust or Request() in Go. Never accept arbitrary bridge requests from untrusted callers.

## Import existing Soroban code

```js
import {readFileSync} from "node:fs"
const wasm = readFileSync("./pass.wasm")
console.log(CDC.inspect(wasm))
const pass = await CDC.contract("guest-list", wasm, {capacity: 25, details: "Meetup"})
await pass.invoke("claim", {guest: await CDC.account()})
console.log(await pass.query("remaining"))
```

This path is for trusted WASM up to 256 KiB on Testnet or local Stellar. It uses the embedded Soroban interface, accepts named arguments and stores the binary in the local deployment record. Use CDC.openContract(name) to reconnect. Queries use simulation. Invocations submit transactions. Use exact decimal strings for large integers, base64 for bytes and raw base units where the ABI specifies integers. Custom multi-signer authorization and arbitrary mainnet imports are unsupported. Other languages can use the bridge operations contract (name, wasm as base64, args), query and invoke (name, method, args).
