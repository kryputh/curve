# Select a Stellar asset

Use the exact asset code and issuer address. A code such as USDC alone is insufficient to identify an asset. The issuer must exist on the selected network. Trustline authorization, capacity and issuer controls continue to apply.

```ts
import CDC from '@curve/cdc'

const usd = CDC.usingAsset('USD:' + issuerAddress)
const savings = await usd.vault('savings', { lock: '7 days' })
await savings.deposit('25')
```

The context selects the asset when constructing wallets, vaults, treasuries, escrow, vesting, crowdfunding and the other financial products. It uses the asset's network-specific Stellar Asset Contract. CDC installs that contract when needed. It does not issue currency, create trustlines or change existing contracts. Values use Stellar's seven decimal places. This supports XLM and Stellar-issued assets; arbitrary Soroban token addresses with other decimal precision are unsupported.

Different configurations require different local deployment names. Reusing the same name with the same asset and rules reconnects to the existing instance. Calling a saved contract later uses its stored asset even through the default client. Joining a contract identifies its code; it does not independently attest the currency or issuer selected by its creator. Verify shared contract terms before authorizing payments.

Asset contexts in other bindings use `Client(asset=assetId)` in Python, `Client{Asset: assetId}` in Go, `new CDC(assetId)` in Java and `Cdc::testnet().using_asset(assetId)` in Rust. Existing constructor functions retain their normal arguments. The bridge sends the asset selection only for creation. The context exposes assets.trust and other asset operations with explicit asset identifiers. CDC.exchange also retains explicit asset identifiers. CDC.payments continues to send XLM.

## Mainnet deployment

A Testnet issuer is not automatically translated to an issuer on Mainnet. Select the intended Mainnet asset explicitly.

```ts
const live = await CDC.promote(savings, { asset: 'USD:' + mainnetIssuer })
```

The new instance has fresh state and a separately funded Mainnet signer. Balances, stored records, trustlines and permissions configured after construction are not transferred. Constructor beneficiary and seller addresses remain the supplied addresses, so verify that the intended counterparties control and can use them on Mainnet. XLM promotion retains its existing behavior. Selecting a Mainnet asset does not establish its authenticity or creditworthiness.

The equivalent explicit mapping is `promote(name, asset=mainnetAsset)` in Python, `Promote(ctx, name, mainnetAsset)` in Go, `promote(name, mainnetAsset)` in Java and `promote_asset(name, mainnetAsset)` in Rust. The bridge accepts `options: {asset: mainnetAsset}` for a promote operation.

Contracts such as `securedloan` also store a second asset in `quote`, supplied as `CODE:ISSUER` or `XLM` at construction. For a loan this is the collateral asset; the selected context asset is the principal. The two assets must differ. Both use seven decimal places and CDC installs each network's Stellar Asset Contract when needed.

Promotion requires an explicit `quote` mapping whenever that second asset has a credit issuer, independently of the primary `asset` mapping:

```ts
const liveLoan = await CDC.promote(testLoan, {
  asset: 'DEBT:' + mainnetPrincipalIssuer,
  quote: 'PLEDGE:' + mainnetCollateralIssuer,
})
```

An omitted XLM mapping retains XLM. If the principal is XLM and only the collateral is a credit asset, pass only `quote`. A quote mapping is rejected for contracts without a second asset. Either mapping may explicitly select XLM, provided the resulting principal and collateral remain different. Mainnet trustlines and any required issuer authorization must be established separately.

| Binding | Map both assets |
|---|---|
| JavaScript / TypeScript | `CDC.promote(testLoan, { asset: debt, quote: pledge })` |
| Python | `cdc.promote("loan", asset=debt, quote=pledge)` |
| Go | `c.PromoteWithOptions(ctx, "loan", cdc.PromotionOptions{Asset: debt, Quote: pledge})` |
| Java | `cdc.promote("loan", new CDC.PromotionOptions(debt, pledge))` |
| Rust | `cdc.promote_with_options("loan", PromotionOptions { asset: Some(debt), quote: Some(pledge) })` |

For quote-only mappings, omit `asset` in Python, leave `Asset` empty in Go, pass `null` as the Java record's first field, or use `asset: None` in Rust. Import Rust's `PromotionOptions` from `curve_cdc`. The bridge accepts `options: {quote: mainnetCollateralAsset}` or both keys.

Rust clients now implement Clone rather than Copy to own their asset identifier. Clone a client explicitly when reusing a moved value.

You can also create a new instance directly on Mainnet using `CDC.mainnet().usingAsset(mainnetAsset).vault(name, options)`. This path does not require an earlier Testnet deployment. Use Client(mainnet=True, asset=mainnetAsset) in Python, Client{Mainnet: true, Asset: mainnetAsset} in Go, CDC.mainnet().usingAsset(mainnetAsset) in Java or Cdc::mainnet().using_asset(mainnetAsset) in Rust. Mainnet still requires explicit opt-in, an HTTPS RPC with the correct network passphrase, an isolated funded signer and a transaction fee ceiling. No Mainnet deployment has been verified in this project.
