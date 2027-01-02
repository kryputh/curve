# CDC release procedure

Run `npm ci`, then `CURVE_LOCAL=1 npm test` against the private Stellar Quickstart configured by the CDC workflow. The same workflow exercises Python, Go, Java and Rust. Run `CURVE_LOCAL=1 npm run verify:package` to install the actual packed archive in a fresh directory, validate all direct contracts and make a deployed quota call from that installation. Use `CDC_PACKAGE_REPORT=/absolute/report.json` to save the package integrity and size.

The package requires Node 22.12 or newer. Python, Go, Java and Rust bindings share the installed Node runtime. See their language guides for prerequisites.

Publishing is explicitly requested by running the `Curve CDC` GitHub workflow on `master` with the `publish` input enabled. Its publish job runs only after verification succeeds. npm authorization must come from the repository's `NPM_TOKEN` secret or npm trusted publishing configured for this repository and workflow. Keep tokens out of source and chat. Access to GitHub alone does not authorize publishing under the `@curve` npm scope.

The public scope and version must be available to the publishing npm account. This checkout does not establish ownership of that scope. A registry 404 for `@curve/cdc` only means that this account cannot currently see a published package.

Use the verification report and COVERAGE.md to assess launch scope. The 158 implementations are not all verified through complete financial lifecycles, and the library has no independent security audit. Public Testnet and Mainnet verification are separate from local Quickstart verification. Mainnet opt-in and fee ceilings remain explicit runtime settings.

The recorded release attempt passed all 192 ledger tests, the language bindings and the installed-package check. npm rejected publication with ENEEDAUTH. See verification/release.json for the exact source commit and run. Configure NPM_TOKEN as a GitHub Actions secret using an npm credential authorized to publish @curve/cdc, then rerun the failed publish job in that run. This repository has not published the package successfully.

The working tree has advanced beyond the recorded v0.3.0 attempt. After configuring npm authorization, run the Curve CDC workflow on master with publish enabled to verify and publish the current version. Rerunning the earlier failed publish job would publish its older source snapshot.
