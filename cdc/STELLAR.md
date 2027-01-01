# Stellar operations

These calls use native Stellar ledger operations and the same signing profile, network checks, transaction queue and Mainnet fee ceiling as contract calls. They are separate from the Soroban contract count.

```ts
import CDC from '@curve/cdc'

// Send XLM that a named recipient can claim later.
const payment = await CDC.claimables.send('XLM', '10', recipient)
console.log(payment.balanceId)

// In the recipient's signing profile.
await CDC.claimables.claim(payment.balanceId)
```

For an expiring transfer, pass a future Unix timestamp as a decimal string. The recipient can claim strictly before that time. The sender can reclaim at or after it. Either successful claim consumes the balance permanently.

```ts
const until = String(Math.floor(Date.now() / 1000) + 86400)
const payment = await CDC.claimables.send('USD:' + issuer, '25', recipient, until)
```

A credit-asset recipient still needs an authorized trustline with sufficient capacity to claim. Claimable balances incur Stellar reserve requirements. CDC returns the balance ID and confirmed transaction hash. Creation does not mean the recipient has claimed the funds.

Create an account with `CDC.accounts.create(address, '2')`. The destination must be a new Stellar G address. CDC transfers the starting balance but does not create or hold its private key. Choose the starting amount using current network reserve requirements.

Set up to 64 bytes of public account data with `CDC.accounts.data('website', 'example.org')`, read it with `CDC.accounts.read('website')` and remove it with `CDC.accounts.data('website', null)`. This data is public. The byte limit applies to both key and value.

The equivalent recipient calls are `cdc.claimable(asset, amount, to)` and `cdc.claim_balance(id)` in Python and Rust, `cdc.claimable(asset, amount, to)` and `cdc.claimBalance(id)` in Java, and `cdc.Claimable(ctx, asset, amount, to)` and `cdc.ClaimBalance(ctx, id)` in Go. Advanced parameters and account operations are available through each binding's existing request method using `op: 'claimables'` or `op: 'accounts'`, an action and params. All bindings share the Node runtime.

The existing `CDC.assets` group handles issuance, trustlines, balance queries, transfers and burns. `CDC.exchange` handles sell offers, cancellations and swaps with a minimum received amount. Payment groups support native transfers and atomic splits.
