# Verification scope

CDC contains 158 Rust contract implementations, including 146 products in the products directory and 12 earlier implementations. Four of the earlier designs also support 4,096 selectable binaries. These figures exclude presets and language bindings.

The recovered expansion adds 39 implementations. Six market contracts have local ledger behavior tests. Twenty event and business record contracts and thirteen settlement contracts have deployment, reconnection and cross-account client tests. Additional behavior tests cover reimbursement authorization and replay, balanced bookkeeping reversals, recording consent, wristband scans, seat swaps, group capacity and sequential milestone payments. Deployment tests do not establish complete lifecycle correctness for those contracts. Full authorization, deadline and conservation coverage remains unfinished for the recovered expansion.

The package includes the compiled products and direct-call bindings. The generator checks compiled method signatures, configured signer arguments, distinct artifact hashes, registration completeness and generated file consistency. The offline suite skips ledger-dependent tests. Local verification uses Stellar Quickstart. No public deployment or independent security audit is recorded for this expansion.

Run `CURVE_LOCAL=1 node --test markets.test.mjs recovered.test.mjs events.test.mjs` for the recovered expansion. Run `npm test` for offline verification and `CURVE_LOCAL=1 npm test` for all local integration suites. The language tests and their prerequisites are defined in the CDC GitHub workflow.
