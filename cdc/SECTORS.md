# CDC functional sectors

Start with a sector and behavior, then select an implementation. The machine-readable [catalog](sectors/catalog.json) groups established functional sectors into subsectors and stable use-case IDs. It is a planning and discovery map, not a security certification.

A product name, source file, preset or deployable binary is not a unit of functional coverage. Four configurable source families generate 4,096 selectable binaries; that does not mean 4,096 independently implemented use cases. Industry solutions compose these functional sectors rather than creating a parallel list of renamed contracts.

## Coverage vocabulary

- **implemented**: an existing implementation supports the narrowly stated behavior. This does not assert complete lifecycle testing or an independent audit.
- **partial**: components or limited paths exist, with a material gap stated in `limitations`.
- **gap**: no implementation was identified; `implementations` is empty.
- **native**: a native Stellar operation rather than a CDC Soroban contract.
- **external**: requires an external service; no completed CDC integration was established and `implementations` is empty.

Sector assessments are deliberately **partial** or **gap**. A sector with useful primitives is not complete merely because it has many files. `P0` identifies foundational behavior or prerequisite infrastructure; `P1` is established next-layer functionality; `P2` is specialized or advanced work. These are ordering signals, not completion promises.

## Sector map

| Sector | Assessment | Use cases | Existing scope and critical boundary |
|---|---|---:|---|
| Wallets (`wallets`) | partial | 13 | Spending policy and two-party approvals; smart-account authentication, recovery and session keys are gaps. |
| Vaults and savings (`vaults`) | partial | 13 | Notice/goal/reserve custody and one-to-one shares; no yield strategy or interoperable vault standard. |
| Payments and disbursements (`payments`) | partial | 12 | Invoices, forwarding, splits, payroll and netting; fiat payout integration is external. |
| Escrow and conditional settlement (`escrow`) | partial | 9 | Buyer release, inspection, disputes and milestones; Fixed-price two-asset atomic exchange is locally verified; arbitrary asset delivery and multi-party appeals remain gaps. |
| Vesting and streaming (`vesting`) | partial | 8 | Linear and cliff grants, installments and salary streams; managed portfolios remain a gap. |
| Treasury and organizational funds (`treasury`) | partial | 9 | Administrator custody and selectable controls; governance execution and M-of-N are gaps. |
| Tokens and credits (`tokens`) | partial | 9 | Internal credits and native assets; standards-compatible Soroban fungible tokens are a gap. |
| Trading and liquidity (`trading`) | partial | 11 | Bonding, unit listings, auctions and native offers; Two-asset AMM and internal LP shares are locally verified; public-network and protocol integration verification remain pending. |
| Lending and credit (`lending`) | partial | 8 | Fixed-collateral loans are locally verified; oracle health, interest accrual and market liquidation remain gaps. |
| Staking and rewards (`staking`) | partial | 8 | Funded reward claims and bounties; stake accounting, emissions and slashing are gaps. |
| Governance and collective decisions (`governance`) | partial | 11 | Public votes, representation and decision records; executable and token-snapshot governance are gaps. |
| Identity and access (`identity`) | partial | 10 | Public roles, passes and attestations; private proofs and provider-backed identity are additional work. |
| NFTs and digital collectibles (`nfts`) | partial | 8 | Numbered ownership, rentals and crafting; NFT standard and general marketplace are gaps. |
| Commerce and subscriptions (`commerce`) | partial | 9 | Fixed sales, reservations and prepaid services; recurring account debit and integrated fulfillment are gaps. |
| Fundraising and grants (`fundraising`) | partial | 8 | Pledges, donations and award components; investment issuance and backer milestone governance are gaps. |
| Insurance and guarantees (`insurance`) | partial | 8 | Bonds and repair records; underwriting, pooled risk and policy payouts are gaps. |
| Gaming, community and events (`gaming-community`) | partial | 11 | Games, social records and event coordination; verifiable randomness and wagering are gaps. |
| Records and workflows (`records`) | partial | 13 | Public review, inventory, logistics, learning and workforce records; attestations do not prove physical truth. |
| Infrastructure and contract operations (`infrastructure`) | partial | 12 | Operational flags, publisher feeds and runtime; validated oracles, upgrades, TTL and indexing are gaps. |
| Stellar integrations (`stellar`) | partial | 10 | Native accounts, claimables, assets and offers; sponsorship, anchors and Mainnet lifecycle verification remain open. |

The catalog contains 20 sectors and 200 behavior entries: 121 implemented, 8 partial, 61 gap, 7 native, 3 external. These counts describe this taxonomy, not independently tested contracts. One implementation may support multiple policies, and one behavior entry may group complementary record primitives.

## Read the evidence before composing

Each use case has `id`, `name`, `behavior`, `priority`, `coverage`, `implementations` and `verification`; material boundaries appear in `limitations`. IDs use `sector.behavior` and remain stable when descriptions or evidence improve. Subsector IDs are navigation groups, not deployment names. Implementation names are existing direct constructors or qualified native/runtime API names. An empty list never means an implementation is planned but already available.

Verification levels describe inspected evidence: in-progress source, registration, deployment/reconnection test definitions, local behavior test definitions, transport fixtures, or a documented public Testnet smoke result. Mixed groups identify each component level. Defined tests are not a claim that this catalog review executed them. Grouped component tests never establish a composed application lifecycle. No ledger or public-network tests were run as part of this catalog review. `node --test sectors.test.mjs` checks catalog structure, implementation mappings, semantic boundaries and evidence paths.

[VERIFICATION.md](VERIFICATION.md) records limited recovered-expansion authorization, deadline and conservation coverage. Deployment/reconnection tests do not establish behavior correctness. Local ledger suites require `CURVE_LOCAL=1`; the offline suite skips those tests. Public Testnet evidence covers quota, an issued-asset wallet, and limited loan repayment, AMM and atomic exchange smoke paths; each report states its limits. Mainnet deployment and an independent security audit remain unverified.

## Boundaries that affect planning

- Legacy `wallet` and `vault` share one Money implementation; their optional cap applies per transfer rather than per day. `vault` adds a deployment-time lock. Legacy `poll`, `passes` and `workflow` have separate narrowly scoped entries rather than inheriting the newer families' optional controls.
- `bonding` is a linear issuance curve; `limitbook` sells issuer-created units. Neither is a constant-product AMM. The new `liquiditypool` source begins two-asset reserves, swap fees, invariant accounting and LP mint/burn; private-ledger lifecycle verification is recorded in `verification/sector-finance.json`; limited public Testnet smoke paths are recorded in `verification/testnet-finance.json` (`trading.constant-product-amm`, `trading.lp-shares`).
- `netting` settles prepaid bilateral liabilities. `timebank` is a maturing deposit receipt and `bookloan` records physical copies. Those primitives do not implement financial borrowing. The new `securedloan` source begins fixed contractual two-asset lending; private-ledger lifecycle verification is recorded in `verification/sector-finance.json`, and it does not provide oracle LTV or market-price liquidation (`lending.collateral-loan` and its dependent entries).
- `vaultshares` provides one-to-one internal custody shares. It does not provide yield, changing share prices, AMM LP ownership or a standardized fungible/vault interface.
- `guardian` can pause spending; `inheritance` can pay a named heir after inactivity. Neither implements signer rotation, social key recovery or Soroban smart-account authentication.
- `feed` is a single trusted publisher with order/freshness checks. It is not a validated multi-source price oracle suitable by itself for lending or insurance.
- Finance `sponsorship` prepays a service allowance. Stellar fee and reserve sponsorship is a separate gap. `clawback` is a reviewable grant, not issuer asset-clawback administration.
- `scholarship`, `procurement`, warranties and physical-world records do not establish automatic funding, delivery, sensor truth or off-chain enforcement.
- Archive restoration currently has write-path transport fixtures. Explicit TTL renewal and forced live archive-expiry verification remain open.

## Industry solutions reuse sectors

A retail solution composes commerce, payments, inventory records, identity and settlement. A payroll solution composes workforce records, treasury, payments and vesting. A supply-chain solution composes custody/quality records, identity attestations and escrow. An event solution composes admission, reservations, payments and consent. An education solution composes enrollment/workflow records, credentials and independently funded grants.

Those combinations are solution recipes, not extra sectors or proof of end-to-end integration. Record their actors, value flows, external dependencies, authorization, deadlines, refund/default rules and invariants before claiming solution coverage. A new contract should fill a defined behavior gap or a missing composition, not merely add an industry-specific name.

## Contribution and verification rule

Choose or add a stable behavior ID before implementation. State the externally observable behavior and its limits, map existing implementations where they actually enforce it, and leave gaps empty. Attach exact source/test/report paths for new evidence. Only raise coverage after the implementation exists; only raise verification after the relevant checks have actually been recorded. Test success must not be inferred from source count, ABI registration, deployment success or a passing smoke test for another contract.

## Use the inventory from code

`CDC.sectors.list()` returns the immutable sector tree. `CDC.sectors.get("wallets")` selects a sector. `CDC.sectors.find({sector: "wallets", priority: "P0", coverage: "gap"})` filters stable use cases. `CDC.sectors.contracts("wallets")` returns the available direct constructor functions for that sector. Native Stellar operations retain their existing `assets`, `accounts`, `exchange` and `claimables` groups. Internal invocation paths are evidence references, not extra public constructors.

Selected contexts retain sector grouping: `CDC.usingAsset(asset).sectors.contracts("lending").securedloan(...)`. Discovery performs no deployment and does not charge transaction fees. Run `curve-cdc sectors` or `curve-cdc sectors lending` for the same inventory in JSON.

For a private ledger on a different local port, set `CURVE_LOCAL_PORT=18000` alongside `CURVE_LOCAL=1`. The default is port 8000; local endpoints remain bound to loopback and use the Standalone network passphrase.

The initial inventory contains 200 use cases across 20 sectors: 125 narrowly implemented, 6 partial, 59 gaps, 7 native and 3 external dependencies. These figures describe this inventory, not all possible blockchain use cases. Every sector still has open coverage or verification work.
