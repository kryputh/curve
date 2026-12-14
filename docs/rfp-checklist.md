# RFP #1 acceptance ledger

Source: [SCF RFP Track — Web and API Analytics for Stellar Ecosystem Projects](https://stellar.gitbook.io/scf-handbook/scf-awards/build-award/rfp-track). This ledger separates code that exists from evidence that the hosted service actually meets the RFP. Update it when a requirement is verified; a passing mock test is not a live pilot.

| Requirement | Current evidence | Remaining acceptance work |
|---|---|---|
| Multi-tenant project enrollment and isolation | Owner/viewer/editor/operator permissions, transactional revocation rechecks, open/approval enrollment and operator removal; access/enrollment/backend tests | Production tenant-isolation review and deployment test |
| SCF global view and comparisons | Operator aggregate API, true filtered-set metric sorting before pagination, weighted web rates, merged histograms, service attribution and scoped read keys | Owner UI connection; live pilot reconciliation and production performance validation |
| Free, open-source monorepo | MIT application license and local Compose/operations files | Public repository and final infrastructure/operational artifacts require owner publication and review |
| Umami or GoatCounter foundation | Umami adapter, managed website provisioning, pinned tracker and SRI; mock integration test | Current live pilot and pinned release/provenance review; controlled tests do not establish deployed collection |
| Browser-only web collection and inflation defenses | Origin-bound challenge, one-use token, coarse network limiter, DNT/GPC, source pause controls and minimized forwarding | Test through production ingress; independent bot/privacy review; document detection limitations |
| Static, SPA and SSR onboarding | Installable tracker snippet and integration instructions | Exercise all three website patterns with actual Umami and browser navigation |
| Web page views, visitors, referrers, session duration, bounce, country, device, browser | Validated Umami results, session count, explicit unknown/zero states, source coverage, reporting periods and evidence tests | Live metric reconciliation, privacy review, and missing-data behavior checks |
| Version-pinned tracker and supply-chain controls | Content-addressed vendored script, byte verification and SRI | Reproducible build provenance, release approval and artifact digest policy |
| OTLP dual export and data minimization | JSON/protobuf OTLP/HTTP metric ingestion; traces/logs discarded; Collector example | Live Collector dual export to Curve and an existing APM |
| API attribution, normalized routes, status, counts and latency | Credential attribution, normalized routes, service/method daily aggregates, error/success rates, histograms, endpoint policies and filter tests | Test against real SDK metric layouts and mixed exporters |
| PostgreSQL aggregates for at least 24 months | Daily API rollups/expiry, exact legacy-preserving service/method migrations and retention/reopen tests; operational load procedure in `docs/operations.md` | Production mixed-load, retention, backup and restore rehearsal |
| Operator-generated and revocable read keys | Tested create/read/revoke API | Operational key rotation, audit and downstream consumer test |
| Privacy, residency, erasure | Data minimization, tenant erasure receipts, managed-provider deletion, explicit external-pending/attestation, rollback and idempotency tests | Actual provider/region and legal assessment; verify production provider/backup erasure and administrative-record policy |
| Availability, support and handover | Database-backed readiness check, Compose stack, runbook and handover plan | Fund and operate 12 months; monitoring/alerts, SLA evidence and independent successor rehearsal |
| Real adoption proof | No real SCF-awarded project is claimed | Owner-led consent and instrumentation of at least three web projects and one API project, then live operator/tenant video |

Logic regression gate: `npm test`, plus recorded running-API checks in `logic-delivery-ledger.md`. Frontend build/connection is a separate owner-owned phase; no design changes are authorized by this ledger. Tests do not prove hosting, legal compliance, real adoption or production availability.

Requirement source rechecked on 2026-12-03. Scope and external dependencies remain distinct from implemented application logic.

Final implemented-logic regression on 2026-12-03: **110/110 passed**, zero
failed/skipped. See the delivery ledger for the corrected earlier test-harness
timeout, injected-data API results and remaining external/owner-phase work.
