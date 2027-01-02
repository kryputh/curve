# Verification scope

CDC contains 162 Rust contract implementations, including 150 products in the products directory and 12 earlier implementations. Four of the earlier designs also support 4,096 selectable binaries. These figures exclude presets and language bindings.

The recovered expansion adds 39 implementations. Six market contracts have local ledger behavior tests. Twenty event and business record contracts and thirteen settlement contracts have deployment, reconnection and cross-account client tests. Additional behavior tests cover sponsorship order replay and beneficiary authorization, seller cancellation of earnest deposits, inspection-period refunds, bounty award authorization and replay, group-buy completion, timebank receipt transfer and redemption, reimbursement authorization and replay, balanced bookkeeping reversals, recording consent, wristband scans, seat swaps, group capacity and sequential milestone payments. Deployment tests do not establish complete lifecycle correctness for those contracts. Full authorization, deadline and conservation coverage remains unfinished for the recovered expansion.

The package includes the compiled products and direct-call bindings. The generator checks compiled method signatures, configured signer arguments, distinct artifact hashes, registration completeness and generated file consistency. The offline suite skips ledger-dependent tests. Local verification uses Stellar Quickstart. A public Stellar Testnet deployment and installed-package round trip passed. The public contract address, source commit and workflow are recorded in verification/testnet.json. The first run verifies the quota smoke case. The issued-asset wallet, deposits, withdrawals and balance checks are recorded separately in verification/testnet-assets.json. These checks do not verify every contract. Mainnet deployment and an independent security audit remain unverified.

Run `CURVE_LOCAL=1 node --test markets.test.mjs recovered.test.mjs events.test.mjs settlement-lifecycle.test.mjs` for the recovered expansion. Run `npm test` for offline verification and `CURVE_LOCAL=1 npm test` for all local integration suites. The language tests and their prerequisites are defined in the CDC GitHub workflow.

## Sector finance verification

[verification/sector-finance.json](verification/sector-finance.json) records six passing private-ledger lifecycle tests with no skips for `securedloan`, `liquiditypool` and `atomictrade`. It includes source and WASM hashes and explicit limits. The checks cover distinct signers, two issued assets, conservation, authorization, rollback, repayment/default, liquidity rounding/slippage and expiry refunds. Subsequent public Testnet smoke paths are recorded in verification/testnet-finance.json. Mainnet and an independent audit remain unverified.

[verification/cliff-vesting.json](verification/cliff-vesting.json) records the passing cliff-grant lifecycle check against source and WASM hashes. The loan now uses custody repayment followed by lender `collect()`; its regression covers a lender deliberately restricting its principal trustline. The initial finance report identifies its older source commit explicitly, rather than asserting those older hashes match the custody fix.

## Public Testnet finance

[Run 53281944207](https://github.com/kryputh/curve/actions/runs/53281944207) passed using the installed 0.6.0 npm archive at source `8a4c883`. [The report](verification/testnet-finance.json) records two issued assets and deployed contract IDs for custody loan repayment/collection, AMM deposit/swap/withdrawal, and atomic exchange. Public-network expiry, default, archival and Mainnet behavior are outside that smoke result.
