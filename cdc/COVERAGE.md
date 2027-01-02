# CDC coverage

This inventory covers the registered direct contracts. Core wallets, vaults, treasury, voting, passes, access, escrow, vesting, crowdfunding and splits are documented in CONTRACTS.md. Stellar native operations are documented in STELLAR.md.

| Section | Available direct calls |
|---|---|
| business | `bookkeeping`, `changeorder`, `finding`, `helpdesk`, `legalhold`, `mandate`, `recusal`, `witness` |
| collectibles | `collection`, `fusion`, `rental`, `showcase` |
| community | `attendance`, `directory`, `rota`, `waitlist` |
| education | `bookloan`, `classroom`, `exam`, `gradebook`, `mentorship`, `officehours`, `prerequisite`, `scholarship`, `syllabus` |
| employment | `leavebank`, `shifts`, `timesheet` |
| events | `agenda`, `groupentry`, `plusone`, `recording`, `roomplan`, `seasonpass`, `seating`, `speakerqueue`, `stagecue`, `timedgate`, `workshop`, `wristband` |
| finance | `auction`, `bond`, `bounty`, `dutchsale`, `earnest`, `forwarding`, `groupbuy`, `inspectionpay`, `mediation`, `milestones`, `netting`, `payroll`, `rebate`, `reimbursement`, `rewardpool`, `roundup`, `royalty`, `salary`, `savingsclub`, `sinkingfund`, `sponsorship`, `timebank`, `tipping` |
| gaming | `duel`, `leaderboard`, `quest`, `stamina` |
| governance | `council`, `delegation`, `motion`, `petition`, `quorum`, `referendum`, `veto` |
| infrastructure | `feed`, `heartbeat`, `journal`, `lease`, `routing` |
| inventory | `bundle`, `equipment`, `reservation`, `stockroom` |
| lending | `securedloan` |
| liquidity | `liquiditypool` |
| schedules | `cliffvesting` |
| settlement | `atomictrade` |
| logistics | `checkpoint`, `coldchain`, `manifest`, `procurement`, `railpass`, `recall`, `receipt`, `shipment` |
| manufacturing | `calibration`, `inspection`, `maintenance`, `production`, `warranty` |
| markets | `bonding`, `buyback`, `limitbook`, `preorder` |
| rentals | `mileage` |
| security | `circuit`, `consent`, `handover`, `quota`, `redemption` |
| social | `authorship`, `circle`, `debate`, `endorsements`, `follows`, `forum`, `guestbook`, `moderation`, `newsroom`, `ratings` |
| tokens | `airdrop`, `batchcredit`, `capped`, `loyalty`, `voucherbook` |
| wallets | `allowancewallet`, `clawback`, `cooldown`, `donationbox`, `envelope`, `goalvault`, `guardian`, `inheritance`, `installment`, `matched`, `metered`, `reservevault`, `safelist`, `subscription`, `sweep`, `vaultshares` |

## Remaining platform work

Contract coverage is incomplete. Major missing systems include collateralized lending and liquidation, constant-product liquidity pools and LP shares, standards-compatible fungible tokens, oracle validation and failover, Soroban smart-account authentication and recovery, contract upgrades and state migration, explicit contract and storage TTL renewal, indexing and event subscriptions, transaction sponsorship, and anchor integrations for deposits and withdrawals.

These require protocol-specific integration and lifecycle verification. Existing trusted-publisher feeds and individual custody products do not provide these systems. Anchor services also require external endpoints and credentials.

The recovered expansion has limited lifecycle coverage as documented in VERIFICATION.md. Full verification and core Stellar infrastructure remain part of the implementation work.

Contract writes now restore archived entries once when requested by RPC simulation, then re-simulate with a refreshed account sequence. Read-only calls do not submit restoration transactions. Restoration behavior is checked with transport fixtures; forced archive expiry has not been exercised on a live network.

## Sector-first coverage

[SECTORS.md](SECTORS.md) and [sectors/catalog.json](sectors/catalog.json) track functional sectors, subsectors and use cases with coverage and verification evidence. Counts here are constructor availability, not completed sector coverage. New fixed-collateral lending (`securedloan`), two-asset AMM (`liquiditypool`) and fixed-price atomic settlement (`atomictrade`) address identified gaps. Price-based lending liquidation, standardized tokens and NFTs, smart-account key recovery, threshold treasury execution and other catalog gaps remain separate work.
