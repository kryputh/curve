# Curve CDC — user requirements and blockchain sector map

## Purpose of this handoff

This document records what the user asked to build and the full 45-sector map supplied in the conversation. It is intended to be handed to another AI.

The requirements below describe the requested product. The sector map describes scope. Neither section certifies that the existing repository implements or verifies that scope.

Repository: https://github.com/kryputh/curve

Existing project directory: cdc/

## 1. What the user asked to build

### Product and name

Build Curve CDC into the go-to development system for people building applications on Stellar and Soroban.

Use the name **CDC**. The user explicitly corrected the previous assistant for calling it CDK. Do not rename the requested product an SDK. The user also expressed a preference for purple branding; this does not change the instruction not to build a UI.

The requested deliverable is the underlying development system and contract library. **The user does not want a UI, visual builder, application-description chatbot, or a UI substituted for the system.**

### The developer experience

Developers should choose the behavior they need, import or access its function in their preferred language, supply simple variables or arguments, and use the resulting application or contract.

They should not have to:

- Write the full Soroban contract.
- Read contract source to use the standard behavior.
- Learn Soroban implementation details before using that behavior.
- Manually reproduce the deployment process for every application.
- Describe their application to Curve or an AI as a mandatory step.

The user's analogy was CSS → Bootstrap → a much higher layer of abstraction. Bootstrap still requires substantial knowledge; the user wants CDC to remove much more of the underlying complexity.

The user accepts that a developer needs a little application knowledge. The request is for an extremely simple programming interface, not a requirement that every user be a programmer with no knowledge whatsoever.

Illustrative interaction requested by the user:

~~~python
from cdc import vault

# Supply simple configuration or a function as appropriate.
# CDC supplies the implemented behavior and handles the underlying work.
~~~

This illustrates the desired simplicity. It does not certify an existing import path or prescribe one final API design.

The implementing AI is responsible for choosing the architecture and finding an equally simple or better abstraction. The user does not want to specify every technology or implementation decision.

### Breadth: sectors first, then specific behaviors and contracts

The user is not requesting one contract, nine examples, or a small demonstration.

Cover blockchain broadly, particularly Stellar and Soroban. Include sectors already common on Stellar and useful sectors that exist elsewhere in blockchain.

Organize the system as:

~~~text
Sector
  Subsector / functional area
    Specific behavior or use case
      Required contract implementation(s) and supporting functionality
      Simple public functions for developers
~~~

For example, wallets are a sector. Spending permissions, recovery, budgets, shared authorization and other wallet behaviors belong under it. Identify the popular and less common behaviors people actually need contracts for, and implement them systematically.

Do not treat “wallet,” “vault,” or “DApp” as one implementation that automatically covers everything underneath that label.

The number of contracts is to be determined by decomposing the behaviors properly. The user expects a large system, potentially thousands of contracts and a substantial codebase. References to 100,000 lines or thousands of contracts express the expected breadth and willingness to accept difficult work; they are not permission to pad files or invent counts.

### Required system of work

Before writing contracts randomly:

1. Identify the sectors.
2. Break each sector into subsectors and specific behaviors.
3. Inspect which behaviors are already implemented.
4. Identify missing coverage.
5. Determine which actual contracts and supporting capabilities are needed.
6. Implement the missing behavior systematically.
7. Continue across the sector map rather than stopping after an arbitrary small batch.

Keep a coverage inventory so that “Have we covered the places people need contracts?” can be answered concretely.

Do not mistake the initial sector map for a complete inventory of every possible behavior. Expand it when additional legitimate requirements are discovered.

### Real implementations and honest counts

The user explicitly objected to thousands of claimed contracts being represented by only a few thousand lines and a handful of implementations.

Implement actual, distinct behavior. Do not substitute:

- Renamed copies.
- Empty placeholders.
- Catalog entries without implementations.
- Presets presented as independent contracts.
- Feature combinations presented as independently designed contracts.
- Language wrappers presented as additional on-chain contracts.
- A generic dispatcher presented as proof that every sector is implemented.

Shared primitives, composition and code generation may be useful engineering tools, but they do not themselves establish that the requested behaviors exist.

Report independent implementations, generated configurations, available public functions and actual deployments separately.

### Multiple languages

The user does not want TypeScript-only support.

The conversation names Python, TypeScript/JavaScript, Java, Go, Rust and even HTML as desired ways of using the system. The user suggested committing to roughly five languages initially while expressing a broader multi-language ambition.

Provide simple, usable interfaces in the supported languages. Do not count a language as meaningfully supported merely because a developer can manually assemble low-level protocol calls.

HTML was mentioned as a possible declarative interface. This is not authorization to replace the requested system with a web UI.

The implementation language, compilation model, runtime and deployment architecture are for the implementing AI to determine. Do not silently change the product into “users must write their own Soroban contracts in Rust.”

### Developer-facing organization

Expose recognizable areas such as payments, wallets, vaults, vesting and other sectors, with specific callable functionality underneath.

Users should know what behavior they want and call the corresponding function. They should not need to understand every underlying contract or supply a natural-language description of their business to use CDC.

### Testnet and Mainnet

Support proper Testnet and Mainnet operation.

The user requested an extremely simple way to take an application configured for Testnet and deploy its Mainnet counterpart, ideally through a simple function.

**This is one feature among many. It is not the central product requirement and must not replace the broader sector-by-sector system.**

The implementing AI must understand the actual differences between the networks and avoid sloppy behavior or misleading migration claims. Distinguish new deployments, configuration changes, asset identities and any state or balance migration.

### Quality, testing and release

The user wants a finished, company-grade product, described as grade A/A+ with a stated target of zero errors, rather than a side project, demo, preview or partial scaffold.

The user ultimately explicitly requested that everything be tested before the npm release.

Testing is necessary, but the user repeatedly objected to testing, reports and progress messages being substituted for building the requested code.

The intended outcome includes a publishable npm module and the supported language interfaces. A source archive or instructions to download unfinished source are not the requested final product.

Report actual verification and release status accurately. Do not claim a contract is deployed or verified on a network merely because source exists or another contract passed a smoke test.

### GitHub and ownership

The user wants changes saved and pushed to GitHub, rather than left only in a local workspace.

Use the intended repository and verified author identity. A previous attribution mistake caused serious concern; do not repeat it.

The user explicitly objected to an unsolicited attempt to make the repository private. **Do not change repository visibility without the user's instruction.** The repository was being kept public according to the user's expressed preference.

### Autonomy and communication

The user expects the implementing AI to act as the technical lead: determine the architecture, think through the sectors, collaborate with agents where useful, implement the system and make concrete progress.

Do not repeatedly ask the user to make routine engineering decisions they have delegated.

Do not repeatedly ask whether to continue work already requested.

Keep communication concise. The user has repeatedly said not to waste tokens on repetitive explanations, demos, previews, premature completion claims or reports without the code.

### Selected direct statements from the user

> “I said CDC, not CDK.”

> “I don't want a fucking UI, okay? Bootstrap doesn't have a UI.”

> “They are not describing anything. Who are they describing this stuff to?”

> “A sector has contracts under it.”

> “System is more important than anything because if we don't plan well, we can't just keep burning tokens without achieving anything.”

> “Every single aspect that people might need a contract, we write a contract on it in a way that they can easily use.”

> “I'm not trying to build one contract. I'm trying to build thousands of them.”

## 2. Full sector and sub-aspect map

This is the 45-sector map supplied immediately before the handoff request. It is a scope and organization map, not a claim of existing implementation.

### 1. Wallets and smart accounts

- **Account models:** personal wallets, organizational wallets, shared wallets, contract accounts, embedded wallets.
- **Authorization:** multisignature approval, weighted signers, spending permissions, delegated access, session keys.
- **Recovery:** signer replacement, guardian recovery, delayed recovery, emergency access, inheritance.
- **Spending controls:** daily budgets, transaction limits, recipient allowlists, asset restrictions, time restrictions.
- **Transaction management:** batch transactions, scheduled transactions, recurring transactions, transaction cancellation policies.
- **User experience:** sponsored fees, account activation, signing requests, human-readable transaction explanations.

### 2. Custody and asset safekeeping

- **Custody models:** individual custody, pooled custody, institutional custody, segregated customer balances.
- **Deposits:** deposit addresses, deposit attribution, minimum deposits, accepted-asset policies.
- **Withdrawals:** withdrawal queues, approval thresholds, withdrawal delays, destination restrictions.
- **Operational controls:** hot-wallet limits, cold-storage transfers, emergency pauses, reconciliation.
- **Asset recovery:** abandoned balances, mistaken deposits, surplus recovery, beneficiary claims.

### 3. Payments and transfers

- **Transfers:** individual payments, bulk payments, payment splitting, payment forwarding.
- **Payment requests:** invoices, payment links, partial payments, installment payments.
- **Conditional payments:** deadlines, approvals, milestones, delivery conditions.
- **Recurring payments:** subscriptions, standing orders, usage payments, automatic top-ups.
- **Payment operations:** refunds, reversals where supported, receipts, reconciliation, duplicate-payment prevention.
- **Stellar-specific payments:** native asset payments, issued-asset payments, path payments, muxed-account routing, memos.

### 4. Cross-border payments and remittances

- **Transfer products:** person-to-person remittances, business transfers, international payroll, aid disbursement.
- **Currency conversion:** exchange quotes, conversion routes, slippage limits, destination-amount guarantees.
- **Cash-in and cash-out:** bank deposits, bank withdrawals, cash agents, mobile-money connections.
- **Settlement:** prefunding, payout confirmation, failed-payout refunds, liquidity allocation.
- **Customer operations:** recipient directories, transfer tracking, beneficiary verification, limits.

### 5. Stellar anchors and financial integrations

- **Deposits and withdrawals:** interactive flows, programmatic flows, deposit instructions, withdrawal instructions.
- **Authentication:** account ownership verification, challenge signing, authenticated sessions.
- **Customer information:** KYC collection, document submission, verification status, information updates.
- **Quotes and transfers:** firm quotes, quote expiry, cross-border transfer instructions, transaction status.
- **Discovery:** stellar.toml, federation addresses, supported assets, service endpoints.
- **Standards integration:** applicable SEP authentication, customer, deposit/withdrawal, quote and payment standards.

### 6. Treasury and organizational finance

- **Fund organization:** operating funds, reserves, departmental funds, project funds.
- **Approvals:** multiple approvers, approval thresholds, approval expiry, separation of duties.
- **Budgets:** departmental budgets, periodic budgets, project allocations, spending ceilings.
- **Disbursement:** payroll, reimbursements, vendor payments, grants, distributions.
- **Financial controls:** timelocks, emergency spending, restricted destinations, asset-specific policies.
- **Reporting:** cash positions, obligations, payment history, reconciliation.

### 7. Vaults and savings

- **Savings models:** personal savings, goal savings, group savings, rotating savings groups.
- **Withdrawal conditions:** fixed locks, notice periods, milestone locks, approval-controlled withdrawals.
- **Reserve management:** minimum reserves, sinking funds, emergency reserves, automatic sweeps.
- **Ownership:** individual balances, pooled ownership, share-based accounting, beneficiary rights.
- **Yield vaults:** strategy deposits, share pricing, strategy allocation, withdrawal queues.
- **Lifecycle:** maturity, rollover, closure, emergency exit, surplus handling.

### 8. Vesting, streaming and scheduled distributions

- **Vesting schedules:** linear vesting, cliffs, stepped vesting, milestone vesting, custom schedules.
- **Funding:** fully funded grants, incremental funding, multiple grants, funding deadlines.
- **Beneficiary operations:** partial claims, accumulated claims, redirected claims, beneficiary changes.
- **Administrator policies:** revocable grants, irrevocable grants, pauses, acceleration.
- **Streaming:** continuous salary, service streams, streaming grants, streaming revenue.
- **Termination:** cancellation, unvested refunds, final settlement, expired claims.

### 9. Tokens and digital asset issuance

- **Asset models:** native Stellar assets, Soroban fungible tokens, application credits, redeemable vouchers.
- **Issuance:** initial supply, controlled minting, capped supply, scheduled issuance.
- **Supply changes:** burning, redemption, supply freezes, issuance shutdown.
- **Transfers:** direct transfers, allowances, delegated transfers, restricted transfers.
- **Metadata:** asset names, symbols, decimals, issuer information, metadata updates.
- **Distribution:** airdrops, allocation claims, allowlisted distributions, distribution deadlines.
- **Stellar-specific controls:** trustlines, authorization flags, clawback-enabled assets, issuer configuration, Stellar Asset Contracts.

### 10. Stablecoins and redeemable money

- **Issuance:** mint requests, issuance approvals, reserve-backed issuance, issuance limits.
- **Redemption:** redemption requests, burn-on-redemption, redemption queues, settlement confirmation.
- **Reserve records:** reserve attestations, reserve composition, outstanding liabilities.
- **Transfer policies:** authorized holders, frozen holders, restricted jurisdictions.
- **Peg mechanisms:** collateral-backed designs, liquidity support, conversion facilities.
- **Operations:** banking integrations, reconciliation, emergency suspension, issuer administration.

### 11. Trading and exchange

- **Order types:** market execution, limit orders, conditional orders, recurring purchases.
- **Order management:** placement, cancellation, expiry, partial fills, minimum fills.
- **Trading venues:** native Stellar offers, Soroban order books, auctions, request-for-quote systems.
- **Execution:** routing, price protection, slippage limits, settlement conditions.
- **Market structures:** spot markets, batch auctions, Dutch auctions, bonding curves.
- **Stellar-specific execution:** SDEX offers, strict-send path payments, strict-receive path payments.

### 12. Liquidity and market making

- **Pool models:** constant-product pools, stable-asset pools, weighted pools, concentrated liquidity.
- **Liquidity positions:** deposits, withdrawals, LP ownership, transferable positions.
- **Fee accounting:** trading fees, protocol fees, fee collection, fee distribution.
- **Pricing:** reserve-based quotes, time-weighted prices, price-impact calculation.
- **Incentives:** liquidity mining, reward schedules, boosted rewards, incentive expiry.
- **Operations:** pool creation, pool discovery, routing, rebalancing.
- **Stellar coverage:** classic liquidity pools and Soroban-based liquidity protocols.

### 13. Lending and borrowing

- **Loan structures:** fixed-term loans, revolving loans, installment loans, credit lines.
- **Collateral:** single-asset collateral, multiple collateral assets, additional collateral, collateral withdrawal.
- **Debt accounting:** principal, fixed interest, accrued interest, repayments, refinancing.
- **Risk controls:** collateral valuation, borrowing limits, health factors, exposure limits.
- **Default:** grace periods, overdue debt, collateral seizure, bad-debt accounting.
- **Liquidation:** partial liquidation, full liquidation, liquidation incentives, auctions.
- **Lending markets:** pooled lending, isolated markets, utilization-based rates, lender withdrawals.

### 14. Credit, receivables and debt markets

- **Receivables:** invoice financing, receivable assignment, repayment collection.
- **Credit agreements:** unsecured credit, guaranteed credit, merchant credit, group credit.
- **Debt instruments:** bonds, notes, debt tokens, transferable loan claims.
- **Servicing:** payment schedules, delinquency tracking, restructuring, early repayment.
- **Credit information:** attestations, payment history, credit limits, external scoring integrations.
- **Guarantees:** co-signers, guarantor obligations, guarantee pools, guarantee claims.

### 15. Staking and rewards

- **Principal accounting:** deposits, stake balances, withdrawals, unstaking queues.
- **Locking:** fixed locks, flexible staking, early-exit penalties, lock extensions.
- **Rewards:** proportional rewards, fixed rewards, scheduled emissions, multiple reward assets.
- **Eligibility:** minimum stake, holding periods, allowlists, participation requirements.
- **Distribution:** accumulated claims, compounding, reward expiry, unallocated rewards.
- **Governance links:** stake-weighted voting, delegation, voting locks.

**Stellar distinction:** Stellar does not provide native proof-of-stake rewards for staking XLM. These would be application-level systems or integrations with other networks.

### 16. Derivatives and structured finance

- **Products:** options, futures, perpetual contracts, forwards.
- **Margin:** collateral deposits, initial margin, maintenance margin, margin calls.
- **Position accounting:** opening, closing, partial closing, realized and unrealized profit.
- **Settlement:** cash settlement, asset delivery, expiry settlement, dispute windows.
- **Risk management:** liquidation, insurance funds, exposure limits, circuit breakers.
- **Structured products:** covered calls, principal-protection structures, tranches, bundled positions.

### 17. Asset management and investment funds

- **Fund structures:** pooled funds, investment clubs, managed portfolios, index products.
- **Investor accounting:** subscriptions, fund shares, redemptions, investor balances.
- **Portfolio operations:** allocation, rebalancing, asset restrictions, concentration limits.
- **Valuation:** net asset value, share pricing, valuation updates.
- **Fees:** management fees, performance fees, entry fees, exit fees.
- **Governance:** manager permissions, investor approvals, reporting, wind-down.

### 18. Escrow and conditional settlement

- **Basic escrow:** buyer–seller escrow, refundable deposits, earnest money.
- **Release conditions:** buyer approval, delivery confirmation, deadlines, milestones.
- **Atomic settlement:** asset-for-asset exchange, delivery versus payment, simultaneous settlement.
- **Disputes:** arbitrators, mediation, evidence references, appeal processes.
- **Multi-party arrangements:** multiple payers, multiple beneficiaries, staged distributions.
- **Failure handling:** expiry refunds, partial refunds, cancellation, abandoned transactions.

### 19. Commerce and marketplaces

- **Sales:** fixed-price listings, auctions, preorders, group purchases.
- **Inventory:** stock limits, reservations, allocation, restocking.
- **Checkout:** accepted assets, discounts, coupons, tax records, payment splitting.
- **Fulfillment:** delivery milestones, shipment references, acceptance, returns.
- **Marketplace finance:** seller balances, commissions, seller payouts, reserves.
- **Customer protection:** refunds, warranties, disputes, seller bonds.

### 20. Subscriptions, memberships and metered services

- **Subscriptions:** recurring charges, prepaid subscriptions, renewal, cancellation.
- **Billing:** fixed fees, tiered pricing, usage pricing, spending caps.
- **Membership:** eligibility, membership duration, membership levels, transfer restrictions.
- **Access:** feature entitlements, usage quotas, credit consumption, expiry.
- **Failure handling:** insufficient funds, grace periods, suspension, reactivation.
- **Revenue sharing:** creator splits, reseller commissions, partner allocations.

### 21. Fundraising, crowdfunding and grants

- **Campaigns:** all-or-nothing funding, flexible funding, matching campaigns, recurring donations.
- **Contributions:** minimum contributions, contribution limits, anonymous/public attribution.
- **Funding release:** immediate release, milestone release, voting-controlled release.
- **Backer rights:** refunds, campaign cancellation, allocation claims.
- **Grants:** applications, review, awards, disbursement schedules, reporting.
- **Community finance:** quadratic-funding mechanisms, matching pools, community allocation.

### 22. Governance and DAOs

- **Membership:** admission, removal, roles, membership credentials.
- **Proposals:** creation, sponsorship, discussion periods, proposal expiry.
- **Voting:** one-person voting, token-weighted voting, stake-weighted voting, delegated voting.
- **Decision rules:** quorum, thresholds, vetoes, ranked choices, multiple voting rounds.
- **Execution:** timelocks, executable proposals, cancellation, one-time execution.
- **Administration:** councils, committees, emergency powers, governance upgrades.

### 23. Identity, credentials and reputation

- **Identity:** account-linked identities, organizational identities, identifiers, name resolution.
- **Credentials:** issuance, verification, expiry, revocation, renewal.
- **Attestations:** employment, education, membership, qualifications, asset ownership.
- **Reputation:** ratings, endorsements, transaction history, dispute history.
- **Consent:** consent grants, purpose restrictions, expiry, withdrawal.
- **Access decisions:** credential-gated participation, role assignment, eligibility proofs.

### 24. Compliance and regulated asset controls

- **Customer eligibility:** KYC status, investor qualifications, geographic eligibility.
- **Transfer restrictions:** allowlists, holding limits, lockups, authorized counterparties.
- **Issuer administration:** holder authorization, freezes, clawback policies.
- **Monitoring:** transaction limits, activity rules, review queues.
- **Records:** compliance attestations, audit trails, policy versions.
- **Regulated products:** restricted securities, compliant distributions, controlled redemption.

### 25. Real-world assets and securities

- **Asset classes:** real estate, commodities, bonds, equities, funds, invoices.
- **Ownership:** fractional interests, ownership registers, beneficial interests.
- **Income:** rent, dividends, coupons, revenue distributions.
- **Lifecycle events:** issuance, transfers, redemption, maturity, corporate actions.
- **Restrictions:** investor eligibility, transfer approvals, holding periods.
- **External dependencies:** custodians, registrars, asset verification, legal enforcement.

### 26. NFTs, collectibles and digital rights

- **Asset creation:** unique items, editions, collections, metadata.
- **Ownership:** transfers, approvals, delegated management, ownership history.
- **Trading:** listings, bids, auctions, royalties.
- **Utility:** access rights, redemption, upgrades, combining items.
- **Temporary rights:** rentals, lending, licenses, expiration.
- **Lifecycle:** burning, replacement, metadata freezing, collection administration.

### 27. Insurance, guarantees and protection

- **Policies:** coverage terms, premiums, deductibles, coverage limits.
- **Risk pools:** contributions, underwriting capacity, capital allocation.
- **Claims:** submission, evidence references, assessment, approval, rejection.
- **Payouts:** fixed payouts, loss-based payouts, parametric payouts.
- **Guarantees:** performance guarantees, payment guarantees, warranty bonds.
- **Operations:** policy renewal, cancellation, reserves, recovery claims.

### 28. Gaming and virtual economies

- **Player systems:** accounts, permissions, progression, achievements.
- **Game assets:** items, currencies, crafting, upgrades, asset trading.
- **Competitions:** tournaments, entry fees, prize pools, rankings.
- **Rewards:** quests, bounties, participation rewards, achievement claims.
- **Game finance:** marketplace fees, revenue sharing, rental assets.
- **Integrity:** externally supplied results, randomness integrations, settlement disputes.

### 29. Social, creator and community systems

- **Communities:** membership, roles, invitations, moderation.
- **Creator finance:** tips, donations, subscriptions, revenue sharing.
- **Content rights:** authorship records, licenses, publication timestamps.
- **Social records:** follows, endorsements, reputation, community voting.
- **Collaborations:** shared ownership, contributor allocations, collective funding.
- **Moderation:** reports, decisions, appeals, administrator succession.

### 30. Events, ticketing and access

- **Ticket issuance:** supply limits, ticket classes, allocations, presales.
- **Ownership:** transfers, resale restrictions, refunds, cancellations.
- **Admission:** check-in, redemption, timed entry, re-entry rules.
- **Reservations:** seats, rooms, sessions, waiting lists.
- **Membership access:** season passes, guest allowances, group entry.
- **Event operations:** attendance records, speaker schedules, exhibitor allocations.

### 31. Employment, payroll and benefits

- **Work agreements:** employment terms, contractor terms, project assignments.
- **Payroll:** periodic salary, streaming salary, bonuses, deductions.
- **Work records:** timesheets, shifts, attendance, leave balances.
- **Benefits:** allowances, reimbursements, employee savings, benefit eligibility.
- **Incentives:** token compensation, vesting grants, performance rewards.
- **Termination:** final payments, accrued obligations, access removal.

### 32. Supply chains, logistics and provenance

- **Item tracking:** batch identifiers, serial numbers, provenance records.
- **Custody:** handovers, custody acceptance, ownership transfers.
- **Shipment:** dispatch, delivery milestones, delivery confirmation.
- **Conditions:** temperature records, inspection results, quality attestations.
- **Commercial settlement:** supplier payments, delivery escrow, penalties.
- **Exceptions:** recalls, damage reports, missing goods, disputed deliveries.

### 33. Manufacturing, inventory and equipment

- **Inventory:** stock movements, reservations, consumption, replenishment.
- **Production:** work orders, material allocation, production milestones.
- **Quality:** inspections, acceptance criteria, defect records, corrective actions.
- **Equipment:** ownership, leasing, maintenance, calibration.
- **Procurement:** purchase orders, supplier bids, approvals, payment milestones.
- **Lifecycle:** warranties, repair history, replacement, retirement.

### 34. Education, certification and research

- **Education records:** enrollment, courses, prerequisites, completion.
- **Assessment:** examinations, grades, assessment attestations.
- **Credentials:** certificates, professional licenses, verification, revocation.
- **Funding:** scholarships, research grants, education savings.
- **Research records:** publication timestamps, contribution records, intellectual-property references.
- **Institutional operations:** equipment loans, mentorship, attendance, access permissions.

### 35. Public services, aid and nonprofit systems

- **Aid distribution:** recipient eligibility, allocations, claims, expiry.
- **Public funding:** grants, participatory budgets, matching funds.
- **Procurement:** public tenders, bids, awards, milestone payments.
- **Public records:** permits, certificates, authorization records.
- **Accountability:** expenditure tracking, delivery attestations, beneficiary reporting.
- **Emergency programs:** rapid disbursement, restricted-use vouchers, replenishment.

### 36. Energy, environment and impact assets

- **Energy markets:** generation records, energy credits, purchase agreements.
- **Environmental assets:** carbon credits, renewable-energy certificates, impact certificates.
- **Project finance:** project funding, milestone release, revenue sharing.
- **Asset lifecycle:** issuance, ownership, transfer, retirement.
- **Verification:** external measurements, verifier attestations, disputed records.
- **Incentives:** conservation rewards, community energy allocations, impact distributions.

### 37. Oracles and external data

- **Data feeds:** prices, exchange rates, interest rates, event results.
- **Publishing:** authorized publishers, multiple publishers, update sequencing.
- **Validation:** freshness, bounds, deviation limits, source agreement.
- **Aggregation:** medians, weighted values, time-weighted values.
- **Failure handling:** stale-data rejection, fallback sources, circuit breakers.
- **External events:** delivery confirmations, weather, insurance triggers, real-world measurements.

### 38. Cross-chain systems and interoperability

- **Asset movement:** lock-and-mint, burn-and-release, liquidity-based transfers.
- **Messaging:** cross-chain messages, acknowledgments, execution requests.
- **Relaying:** relayer permissions, message delivery, fee payment.
- **Settlement:** atomic swaps, cross-chain escrow, destination execution.
- **Failure handling:** timeouts, refunds, duplicate-message prevention.
- **Trust models:** custodian bridges, validator-based bridges, light-client integrations.

### 39. Automation and programmable operations

- **Scheduling:** delayed calls, recurring calls, calendar-based actions.
- **Triggers:** balance thresholds, price conditions, external events.
- **Execution:** task queues, keeper permissions, execution rewards.
- **Reliability:** retries where safe, idempotency, expiry, cancellation.
- **Funding:** execution budgets, fee reserves, automatic replenishment.
- **Workflows:** multi-step processes, approvals, dependent actions, compensation paths.

### 40. Data, records and document workflows

- **Records:** public registers, journals, transaction references, version histories.
- **Documents:** document fingerprints, ownership references, signatures, approvals.
- **Case management:** requests, review, decisions, appeals.
- **Retention:** expiration, archival references, legal holds.
- **Permissions:** readers, writers, reviewers, administrators.
- **Integrity:** sequence enforcement, duplicate prevention, amendment histories.

### 41. Stellar account and transaction infrastructure

- **Account lifecycle:** creation, activation, funding, account merging.
- **Signers:** signer weights, thresholds, signer changes, preauthorized transactions.
- **Transaction construction:** sequence numbers, time bounds, ledger bounds, operation batching.
- **Fee management:** fee estimation, fee-bump transactions, fee sponsorship.
- **Reserve management:** sponsored reserves, sponsorship transfer, sponsorship removal.
- **Routing and balances:** muxed accounts, claimable balances, account data, trustline management.

### 42. Soroban contract infrastructure

- **Contract lifecycle:** WASM installation, deployment, initialization, discovery.
- **Invocation:** simulation, argument encoding, authorization, transaction submission.
- **Storage:** instance storage, persistent storage, temporary storage.
- **Storage maintenance:** TTL inspection, TTL extension, archival restoration.
- **Upgrades:** upgrade authorization, versioned state, migration, compatibility.
- **Composition:** contract-to-contract calls, reusable modules, transaction-level composition.
- **Resource management:** execution budgets, storage costs, resource fees, transaction limits.

### 43. Security and operational controls

- **Authorization policies:** role separation, least privilege, delegated permissions.
- **Emergency controls:** pauses, withdrawal-only modes, spending freezes.
- **Transaction protection:** replay prevention, intent expiry, one-time execution.
- **Financial safeguards:** solvency checks, reserve accounting, bounded amounts, protected outputs.
- **Administration:** administrator replacement, timelocked changes, emergency succession.
- **Operations:** incident records, monitoring alerts, recovery procedures, dependency controls.

### 44. Analytics, accounting and reporting

- **Transaction data:** payment history, contract events, account activity.
- **Financial accounting:** balances, liabilities, receivables, realized income.
- **Protocol analytics:** liquidity, trading volume, utilization, debt exposure.
- **Reconciliation:** on-chain balances versus internal records, unmatched payments.
- **Reporting:** statements, treasury reports, investor reports, compliance exports.
- **Observability:** indexing, event subscriptions, failure tracking, operational telemetry.

### 45. Developer tooling and application integration

- **Language interfaces:** JavaScript/TypeScript, Python, Java, Go, Rust.
- **Developer abstractions:** direct functions, typed contract objects, reusable modules.
- **Deployment tooling:** network selection, configuration, deployment records, reconnection.
- **Application integration:** wallet connections, signing integrations, backend services.
- **Data access:** RPC clients, indexers, event subscriptions, query interfaces.
- **Lifecycle tooling:** version management, compatibility checks, migration tools.
- **Development environments:** local networks, Testnet configuration, Mainnet configuration.

## 3. How to use this handoff

Treat the user's requirements as the product brief. Inspect the actual repository before making claims about what is implemented, tested, deployed or published.

Use the sector map to decompose the work into concrete behaviors and real implementations. Do not turn the map into a set of labels and call the system complete.

Some behaviors use native Stellar operations, some require Soroban contracts, and others require external services or real-world integrations. Identify those implementation requirements honestly while preserving the user's requested end-user simplicity.

The intended end result remains: a broadly covered, production-quality CDC system that developers can use through simple functions in their preferred supported language, without writing the underlying contracts themselves.
