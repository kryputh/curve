# Logic delivery ledger

## 2026-12-22 - Hosted Umami deployment and browser collection

Final deployed verification: Curve deploy dep-dcks6s3l550s73fdoe90 is live. Its tracker endpoint returned 200 with byte-for-byte SHA384 matching the pinned source, web challenge route rejected an invalid request with 403, and health returned persistent PostgreSQL storage. Production connection settings and tracker delivery are verified. Browser measurement verification used the isolated Curve test service as documented below.

Created separate umami database in existing Neon project/production branch. Deployed free Render service srv-dcks23i9lscs73aa6ou0 in Ohio from the reviewed official Umami 3.5.0 image digest b64f40400d77bcadd39cf5c62a1e368c99524ca442024f96e1133355a19a5dbc. Added container startup wrapper that migrates, secures the admin, and starts the server only after success. The first attempt correctly stopped because standalone image lacked bcryptjs; supplied an isolated pinned bcryptjs dependency and redeployed successfully. Default admin login returns 401.

Extended the existing smoke test with an explicit exact-origin hosted mode. Real Chromium page -> isolated Curve API -> hosted Umami -> Curve project overview passed. Test property deleted by the existing cleanup; a hosted SQL check confirmed zero websites and zero default-admin accounts afterward. No test account/project was added to Curve's production database. The initial provisioning request timed out on the free instance; direct provisioning succeeded after startup. Added bounded optional UMAMI_REQUEST_TIMEOUT_MS (default unchanged at 5 seconds) and configured production to 30 seconds. Existing Umami adapter test passed.

Pinned tracker signal-3.5.0-673c7f43732f4b1b.js with SRI metadata and included it in Docker builds. Set production backend's server-only Umami and collection-gate settings via a merge and triggered deploy dep-dcks6s3l550s73fdoe90. These results verify the hosted Umami/browser adapter path with isolated Curve storage. Full production user signup, project provisioning and collection still require deployed user-flow verification. Free services may sleep; continuous collection reliability is not established.

## 2026-12-21 - Hosted authentication and persistence launch gate

Render checkpoint: owner authorized Kryputh's workspace and free service creation. Pushed committed source e088589 to curve-launch-20261221 without changing master. Created free Docker web service curvein-api in Ohio with production Neon configured server-side, healthCheckPath /api/health and auto-deploy off. Deploy dep-dckrhkjl550s73fautm0 became live. External verification returned 200 HTML at /, 200 PostgreSQL persistent health at /api/health, and 401 at unauthenticated /api/auth/me. This verifies deployed application/database reachability and the basic auth boundary. It does not verify customer signup UI, deployed telemetry collection, Umami, scheduled jobs on sleeping free instances, or Firebase routing. ProductionReady remains false. Existing local uncommitted UI changes were not uploaded or included in the deployment.

Additional checks: existing tests/service.test.mjs passed against the isolated hosted branch, verifying enrollment, authenticated intake, duplicate handling, project authorization and operator permissions. Added configurable service session cookie with an allowlist of curve_session and __session. Re-ran hosted restart test with __session and passed. This supports Firebase Hosting's cookie forwarding requirement while preserving the existing default. Prepared Firebase Hosting rewrites to an as-yet undeployed curve-api Cloud Run service and made the existing container listen on all interfaces. Firebase CLI project enumeration is blocked by expired OAuth credentials (HTTP 401); reauthentication is pending. Cloud Run billing and Umami hosting are still unresolved. These preparations do not establish a live deployment.

Acceptance passed against the existing Curve Neon project on isolated verification branch `br-rapid-tree-bdban3q1`. Added `tests/launch-persistence.test.mjs` which runs only with `CURVE_LAUNCH_TEST_DATABASE_URL`. It registers a real tenant, creates a project, closes and reopens the application, confirms persisted session and project, denies a second tenant access, checks invalid credentials, logs out and confirms session revocation, then signs in again. One test passed with hosted PostgreSQL. No existing accounts or data were reset. Verification records remain isolated on that branch.

Added `scripts/initialize-service.mjs` to reuse existing schema upgrades without listening, fixture seeding or background retention. Executed against initially empty production branch `br-misty-water-bd4zzsgi`, returning schema initialized, PostgreSQL storage, zero accounts and fixtures false. Connections are kept only in ignored server-side output files. Added a credential-free production environment example.

Cloudflare account inspection found one unrelated Worker, zero Pages projects and zero DNS zones. Hosting selection is pending for the existing Node container and private Umami instance. No public release or production website collection has been verified. Antigravity's UI work and final deployed auth flow remain separate acceptance gates.

This is the single execution ledger for application logic. Follow AGENTS.md.
The full owner goal remains the scope; this ledger does not declare completion.
Frontend, infrastructure migration and UI connection are separate boundaries.

## Counted logic coverage correction - 2026-12-03

The previous conversational claim that all UI-required logic was complete was
incorrect. The 143-test result remains valid for implemented behavior, but is
not a completeness denominator. The following inventory counts 30 functional
areas from existing requirements and visible UI. All thirty are implemented and
verified through focused and combined backend gates: **30 / 30 = 100%**.
The combined current-source run passed237/237. This percentage is not a
production-readiness or UI-connection claim.

This is equal-weight functional-area coverage, not effort, time remaining or
production readiness. Hosting, deployment, frontend design and UI wiring are
excluded. Partial areas receive no completion credit. This is a concrete
inventory of identified areas, not a claim that every individual UI action has
been exhaustively audited. Do not declare visible features outside scope just
because their backend is missing. Keep this denominator explicit when reporting.

| # | Functional area | Status | Implementation or gap |
|---|---|---|---|
| 1 | Project creation and configuration updates | Verified | project-configuration; project settings API/tests |
| 2 | Enrollment and approval decisions | Verified | project-enrollment; enrollment API/tests |
| 3 | Managed website setup and pinned tracker contract | Verified | umami, tracker, web-gate; onboarding tests |
| 4 | Core web totals, sessions, bounce and duration | Verified | web-metrics; availability and web tests |
| 5 | Country, device, browser and referrer breakdowns | Verified | web-metrics; validated dimension results |
| 6 | OTLP metrics intake and replay/privacy safeguards | Verified | core, ingestion, otlp-http; ingestion tests |
| 7 | Retained API service/method attribution | Verified | rollups, api-services; migration/attribution tests |
| 8 | API counts and status/error/success distributions | Verified | api-metrics; calculation and HTTP tests |
| 9 | Compatible histogram latency percentiles | Verified | api-metrics; histogram tests |
| 10 | Endpoint selection, policy health, sorting/pagination | Verified | api-endpoints; endpoint tests; excludes timeline below |
| 11 | UTC periods, activity series and measured growth | Verified | reporting-period, metric-growth; period/growth tests |
| 12 | Source health, exclusions and availability results | Verified | collection-health, measurement-results; tests |
| 13 | Operator ecosystem comparison and aggregate results | Verified | comparison-query, ecosystem-metrics; operator tests |
| 14 | Membership, project roles and invitation lifecycle | Verified | project-access, project-invitations; identity adapter contract tested |
| 15 | Collection keys and operator ecosystem read keys | Verified | project-credentials and read-key routes; excludes tenant read scopes below |
| 16 | Collection privacy, retention and erasure semantics | Verified | project-privacy, project-erasure, rollups; tests |
| 17 | Report drafts, snapshots, comparison, export and sharing | Verified | report-builder/composition/export/sharing; tests |
| 18 | Schedule configuration and callable execution engine | Verified | report-schedules; recovery/delivery-state tests; live transport is connection work |
| 19 | Evidence upload, metadata, integrity, download and sharing | Verified | evidence-artifact/store; lifecycle tests |
| 20 | Detailed per-page visitors, duration and bounce results | Verified | Scoped DISTINCT page counts, provisional landing-cohort bounce, SDK2 measured visible-exposure duration; focused23 pass + corrected failed2 pass |
| 21 | Audience frequency/language and explicit returning availability | Verified | Owner approved daily privacy and unavailable earlier-day returning; measured frequency/language/identifier-creation cohorts implemented, focused9/9 plus final projection2/2 |
| 22 | Behaviour analysis including scroll depth | Verified | Actual versioned collection SDK, privacy gate, atomic delivered-exposure scroll snapshots and explicit semantic events; source SQL/scoped API; focused10/10 |
| 23 | Operating-system and screen-width technology results | Verified | web-technology provides measured OS/screen-width estimates with known-unknown/truncation states; focused tests13/13 |
| 24 | Per-endpoint 24-hour interval/history bars | Verified | endpoint-history provides measured 48-bin rolling/day history with explicit unknown states; focused tests 11/11 |
| 25 | Live visitor presence/geography feed | Verified | web-live provides recent-active and country aggregates with independent availability/windows; focused tests12/12 |
| 26 | Notification event/inbox/read-state workflow | Verified | Real project/report events, scoped persistent inbox, per-user read state and preferences; focused13/13 |
| 27 | Stellar transaction and ledger feeds | Verified | stellar-activity provides bounded project-network transaction/ledger feeds; focused14/14 including regressions |
| 28 | Workspace-wide operational settings | Verified | Scoped name/display-zone/alerts, shared CAS, confirmed raw-retention reductions and history floors; focused18/18 |
| 29 | Project-scoped read-metrics/read-evidence credentials | Verified | project-read-keys enforces independent project-bound read scopes, hash-only lifecycle and erasure revocation; focused13/13 |
| 30 | Additional provider connection actions | Verified | Encrypted scoped configuration, GitHub releases/deployments, Datadog monitor checks and explicit Slack source-notice delivery; focused18/18 plus added1/1 |

Evidence checked: existing server modules/routes; src/components/WebAnalyticsPanels.tsx
(pageRows, AudiencePanel, BehaviourPanel, TechnologyPanel),
src/pages/ApiAnalyticsPage.tsx (RequestHistory),
src/components/WorkspaceNotifications.tsx,
src/pages/WorkspaceAdminPage.tsx and src/pages/IntegrationsPage.tsx.
No UI or application source was changed for this count and no passing tests were
rerun. No new implementation workstream is started by recording this inventory.

## Current status - 2026-12-03

Resumed 2026-12-04 after the usage limit at24/30 (80%). Stellar feeds (#27),
workspace settings (#28) and provider integrations (#30) subsequently passed
focused acceptance gates, bringing coverage to27/30 (90%). Audience checks
passed9/9, but earlier-day returning conflicts with required daily identity
rotation. The owner then explicitly approved keeping daily privacy with that
result unavailable; #21 meets the revised audience requirement. Current count
is30/30 after detailed pages (#20) passed the focused correction gate.
Final combined verification passed237/237 with unchanged source. Owner UI remains untouched.

The owner authorized continuation through the unfinished areas in the counted
inventory above. Active logic acceptance is complete for all30 identified areas. Combined
current-source verification passed237/237 across53 test files, with112 frozen
server/test/package files unchanged. No feature implementation remains in this
agreed logic inventory. Frontend wiring, actual provider/Umami connection and
hosted production verification remain separate later work. No deployment or UI
work is authorized by this completion.

The current whole-backend run passed **237/237 tests**, zero failures/skips,
in496.70seconds, across53 files with112 frozen source/test/package files
unchanged. The old143/143 run at commit `9886105` is historical evidence.
The normal development API workflow was also verified
using a disposable project and then cleaned up. The earlier 110-test core gate
and its stalled predecessor are historical entries below. These are functional
correctness checks, not production performance/availability benchmarks.

Code and test changes are saved locally, including new untracked modules. A
Git recovery branch, `recovery/curve-logic-progress-20261203`, preserves the current
workspace without switching `master`, modifying its staging index or pushing.
The checkpoint includes earlier owner UI/assets as a backup, not as work claimed
by this logic delivery. Source code was frozen for the final complete test run.

The 110-test gate covered core analytics, not every application workflow.
The earlier statement that only UI connection/production work remained was too
broad. A subsequent page-to-API audit identified missing backend workflows for
saved/generated reports, scheduling/sharing, evidence uploads/metadata and team
invitations. Those workflows now have verified backend implementations below;
their separate browser-local UI behavior has not been wired by this work.
These gaps are being closed before the application-logic phase can be declared
complete. Frontend connection and production/adoption/legal validation remain
separate later phases.

## Control rules

- At most one active feature. Its acceptance gate must close before another opens.
- Coordinator owns prioritization, worker boundaries, review and verification.
  The owner is not responsible for supervising routine implementation choices.
- Workers receive only their feature contract and permitted files; they cannot
  open other workstreams. Default one worker and one test process.
- Inspect existing implementation before changing it; do not rebuild working
  modules. Read only the files needed for the active feature.
- No new plan or architecture replaces this approach without explicit direction.
- A passing isolated test is recorded as such, never as whole-product completion.
- Each handoff records files changed, results, executed checks, remaining errors
  and the exact next action. Pauses preserve that handoff rather than restart work.
- Missing evidence means unverified. Failed acceptance keeps the same feature
  active; it does not justify a redesign or infrastructure detour.

## Full logic coverage

| Area | Required result and acceptance boundary |
|---|---|
| Project configuration | Validated project creation/configuration, enrollment, scoped lookup, credential lifecycle and deletion results; ownership and invalid-input cases tested. |
| Website integration | Version-pinned snippet/configuration contract, source availability and installation errors; actual collection verified separately from simulated observations. |
| Website metrics | Page views, visitor estimates, sessions/duration, bounce, referrers, countries, devices and browsers with explicit units, unavailable states and privacy limitations. |
| API ingestion | Credential attribution, accepted/rejected counts, normalization, stream identity and replay/conflict results; traces/logs excluded. |
| API calculations | Counts, status distributions, error/success rates, compatible histogram merging and p50/p95 including empty/unbounded cases. |
| Reporting periods | UTC presets/custom bounds, consistent filtering, series and comparison periods; missing historical granularity never invented. |
| Collection health | Source state, observations, exclusions, missing coverage and limitations with defined scope; unavailable is distinct from measured zero. |
| Operator logic | Authorized global filtering/sorting/comparison, eligibility decisions and scoped machine-key generation/revocation; tenant isolation tested. |
| Evidence and exports | Standard result schema, methodology, limitations, consistent JSON/CSV values and reproducible integrity verification. |
| Storage boundary | Repository interfaces/transactions, PostgreSQL-compatible schemas, retention and deletion semantics; persistence tests only when relevant. |
| API integration boundary | Defined requests/responses/errors for logic services, authorization and isolation; no frontend rewrite needed to exercise contracts. |

## Evidence already reported

These are historical focused results, not a fresh whole-application acceptance:

- Custom period parsing and database-backed reporting: 2/2 focused tests passed.
- OTLP stream/replay change: focused regression 18/18; final dedicated run 5/5.
- Actual Collector dual-export smoke passed with seven delta requests.
- Actual Chrome/pinned tracker/Umami/PostgreSQL smoke passed; its temporary
  resources were subsequently removed.
- Backend-connected browser workflow passed in the separate development entry.
- Last verified normal runtime was stopped. Existing embedded stores were not
  repaired; no continuously configured tracking service is claimed here.

Revalidate only the evidence needed for the next feature. Do not rerun every
check or reconstruct the whole repository merely to begin work.

## Per-feature acceptance record

Use one short record for the active feature:

    Feature:
    Required behavior:
    Input -> result/error contract:
    Existing implementation and allowed files:
    Deterministic cases and expected outputs:
    Integration/persistence required for this feature? Why:
    Changes made:
    Commands actually run and results:
    Fixture / actual collection / persistent behavior verified:
    Remaining acceptance failure or next action:
    Status: active | verified | externally dependent

## Verified feature: website metric result transformation

- Required behavior: convert upstream website responses into validated metrics,
  privacy-minimized breakdowns and time-series results independently of storage.
- Allowed files: `server/web-metrics.mjs`, the matching extraction in
  `server/umami.mjs`, focused tests and `docs/web-metrics-contract.md`.
- Acceptance: correct rates/grouping, legitimate measured zero, rejection of
  missing or malformed data, privacy minimization and existing adapter compatibility.
- Verification: `node --test --test-concurrency=1 tests/web-metrics.test.mjs tests/umami.test.mjs`.
- Infrastructure: none. Fixtures verify transformations; the existing mock HTTP
  adapter test verifies mapping. Neither is claimed as new live collection proof.
- Changes: pure `buildWebMetrics` module, existing Umami adapter delegation,
  strict source validation, result contract and focused regression cases.
- Verification result: 5/5 passed, including existing HTTP adapter behavior,
  malformed-source `unavailable`, measured-zero `connected`, and unconfigured
  `not-configured` responses. Review corrections were tested before acceptance.
- Example: 12 views, 5 visits, 2 bounces and 100 total seconds produce a 40%
  bounce rate and 20-second average duration. These are deterministic fixture
  results, not newly collected traffic.
- Status: verified at logic and mock HTTP adapter boundaries. No new live
  collection, persistence, frontend wiring or whole-application completion claimed.

## Reset record

The first bounded website-metric transformation delivery is verified above.
That closes one feature, not the full application goal. Continue sequentially
without requiring the owner to prompt each milestone.

## Verified feature: API metric result calculations

- Required behavior: produce request totals, HTTP errors, status distribution,
  endpoint summaries and p50/p95 from validated observation rows.
- Allowed changes: `server/api-metrics.mjs`, narrow existing overview adapter
  integration, focused tests and the result contract.
- Acceptance: correct mixed-status totals, endpoint grouping, empty/counter-only
  states, bounded/unbounded histogram results, validation and overflow handling.
- Infrastructure: none; deterministic observation rows verify application logic.
- Result: `buildApiMetrics` validates and aggregates normalized observation rows;
  the existing overview uses its results. Six focused tests and ten existing
  backend regression tests passed. Root reviewed the integration and inspected
  the actual result for 80 HTTP 200 plus 20 HTTP 503 requests: 100 total, 20%
  errors, matching status/endpoint counts and null counter-only latency.
- Status: verified logic and existing backend adapter regression. No new live
  collection or frontend connection is claimed.

## Verified feature: evidence result and export contract

- Required behavior: produce a deterministic, privacy-minimized report and CSV
  from already calculated overview results, with explicit limitations and digest.
- Acceptance: stable integrity verification, tamper detection, safe project
  fields and output boundaries, consistent period/counts, defined errors.
- Infrastructure: none; deterministic overview results exercise the contract.
- Result: pure evidence/CSV builders integrated into existing routes, with explicit
  clocks, JSON-stable digests, project-field allowlisting and validated periods.
- Verification: evidence/verifier 7/7 and backend 10/10 passed after correcting
  finite-only legacy histogram compatibility found during regression review.
- Status: verified logic and existing endpoint regression, not production proof.

## Verified feature: provision-free development API runtime

- Required behavior: run existing application APIs without hosted credentials,
  login, disk-store repair or an infrastructure bootstrap.
- Approach: reuse the existing temporary test storage adapter; do not build a
  database engine, frontend or alternative application architecture.
- Acceptance: loopback-only development, explicit temporary-state disclosure,
  no connection to production storage, successful project/ingestion/report calls,
  existing data untouched and production behavior preserved.
- Verification: runtime tests 4/4 and existing development/health checks 7/7
  passed. Root independently received HTTP 200 from `/api/health`, `/api/auth/me`,
  `/api/projects` and the normal frontend on 5173. Health explicitly reports
  `storage:temporary`, `resetsOnRestart:true`, `productionReady:false`; projects
  were empty and no login was required. Existing data was not opened or reset.
- Status: verified development runtime, not production persistence or live traffic.

## Verified feature: project configuration input logic

- Required behavior: validate and normalize project creation input and permission
  to bind an external analytics property, independently of database writes.
- Acceptance: clear result/error contract, safe hostname/network/name handling,
  owner/operator permission tests and existing project API compatibility.
- Infrastructure: none for validation; existing temporary adapter only if an
  endpoint regression is necessary.
- Verification: focused checks 4/4 and existing backend checks 10/10 passed.
  Review corrected invalid numeric hosts falling through as DNS names. Root
  exercised the running API: invalid host -> 400; valid configuration -> 201
  with trimmed name, lowercase domain and default testnet; test project deleted.
- Status: verified validation and existing creation endpoint.

## Verified feature: project settings update logic

- Required behavior: authorized partial updates to project name/domain/network
  without changing identity, ownership, enrollment or credentials.
- Acceptance: validated sparse updates, cross-tenant isolation, linked-domain
  consistency, atomic storage updates and clear errors/results.
- Infrastructure: pure transformation tests plus the existing temporary adapter
  for the actual update endpoint. No new storage setup or frontend changes.
- Verification: pure and endpoint tests 2/2 passed. Root reviewed the locked
  transaction and exercised live PATCH: updated name/network -> 200, unchanged
  domain/ID preserved, privileged ownership field -> 400, test cleanup -> 200.
- Status: verified settings logic and temporary-storage endpoint behavior.

## Verified feature: collection-health and measurement-availability results

- Required behavior: describe available, unavailable, awaiting and synthetic
  measurement sources without treating missing data as measured zero or claiming
  observed traffic days prove collection completeness.
- Acceptance: deterministic result contract, clear limitations and scope,
  accurate zero/unknown handling and independently tested reporting logic.
- Infrastructure: none beyond existing temporary endpoint adapter if needed.
- Verification: focused logic/authorization checks 4/4 passed. Root exercised
  the endpoint on a new project: HTTP 200, web not-configured, API awaiting-data,
  unknown counts and bot totals null, and overall freshness unknown. Synthetic
  values are explicitly reported as fixtures rather than actual measurements.
- Status: verified result logic and authorized temporary-runtime endpoint.

## Verified feature: operator comparison query logic

- Required behavior: validate and apply project search, metadata filters, stable
  sorting and pagination before computing comparison results.
- Acceptance: global filtered totals, literal search, stable ordering, bounded
  pages, invalid-query errors and tenant denial. Metadata sorting must not be
  misrepresented as metric-value sorting.
- Infrastructure: pure query tests and the existing temporary adapter.
- Verification: comparison tests 3/3 and backend regression 10/10 passed.
  Review added mixed enrollment/network fixtures, domain search, literal SQL-like
  input, deterministic ID ties and empty pages. Root independently exercised the
  running endpoint and inspected parameterized SQL. Only metadata sorting is
  supported; computed-metric sorting remains outside this completed feature.
- Status: verified pure query logic and temporary-storage endpoint behavior.

## Verified feature: project ingestion credential lifecycle

- Required behavior: issue, rotate and revoke project ingestion keys with explicit
  result contracts, tenant isolation and immediate invalidation of old secrets.
- Acceptance: independent credential helpers, safe one-time secret disclosure,
  hash-only storage, rotation/revocation integration checks and no metric loss.
- Infrastructure: existing temporary test adapter only; no provisioning.
- Verification: focused credential tests 2/2 and backend regression 10/10 passed.
  Root reviewed the locked authorization checks and extended/reran focused tests
  for actual SHA-256 output, fresh entropy and missing-project failures.
- Status: verified credential logic and temporary-adapter ingestion integration.

## Verified feature: project enrollment decision logic

- Required behavior: consistent open/approval enrollment decisions, operator-only
  approval, pending collection denial and idempotent approval without data loss.
- Acceptance: independent decision functions, validated inputs, isolated endpoint
  checks and explicit result/error contract.
- Infrastructure: existing temporary adapter only.
- Verification: enrollment tests 2/2 and backend regression 10/10 passed.
  Root reviewed the locked transition and checks for pending collection denial,
  operator approval, idempotency and preservation of metadata and secrets.
- Status: verified decision logic and temporary-adapter endpoints.

## Verified acceptance gate: integrated logic regression and remaining gaps

- Required behavior: the independently verified changes must preserve existing
  ingestion, reporting, retention, integration and development-runtime contracts.
- Acceptance: one combined existing logic suite, inspect any failures before
  repair, then record concrete unimplemented requirements without claiming full
  completion from a green test suite alone.
- Infrastructure: existing disposable adapters used by current tests only.
- Combined verification: root ran `npm test`: 70/70 passed, zero skipped,
  169.8 seconds. Existing persistence, rollups, OTLP, mock Umami, service
  isolation, onboarding and development-runtime checks are preserved.
- Root live review found an uncovered correctness gap: an unconfigured project
  returns numeric zeroes in overview/evidence despite unavailable sources.
  Collection-health correctly returns null. This must be corrected before
  calling the full reporting logic complete.
- Status: regression verified; gap review found source-null propagation, bot
  unknown counts and deterministic web tie-ordering still need correction.
  Full logic remains incomplete.

## Verified feature: unavailable measurement result propagation

- Required behavior: report unknown source-dependent values as null consistently
  across overview, comparison, machine metrics, evidence, CSV and health while
  retaining numeric zero for actual connected/synthetic zero observations.
- Acceptance: mixed/unknown/measured-zero cases, explicit unknown bot counts,
  reproducible evidence digests and no frontend edits.
- Infrastructure: existing temporary adapter and mock upstream only.
- Verification: measurement 4/4, evidence 6/6, health 4/4, backend 10/10
  and reporting-period 2/2 passed. Root verified live overview/evidence/health
  HTTP 200 with null source-dependent values and blank CSV unknown cells;
  temporary review project deleted. Runtime recovered and health is HTTP 200.
- Status: verified pure transformations, reports and temporary-runtime endpoints.

## Verified feature: deterministic web result ordering

- Required behavior: equal-count dimensions/page paths sort consistently,
  independent of upstream insertion order.
- Acceptance: count-first ordering plus lexical label/path tie-break, shuffled
  fixture regression and existing adapter compatibility.
- Infrastructure: none.
- Verification: web metrics plus existing HTTP adapter 6/6 passed. Shuffling
  equal-count inputs preserves paths, country, referrer, device and browser order.
- Status: verified pure logic and HTTP adapter compatibility.

## Verified acceptance gate: final combined regression after availability migration

- Required behavior: nullable measurement contracts must preserve existing
  integration, retention, ingestion and service behavior beyond focused cases.
- Reason for combined repeat: availability changed results shared by reports,
  comparisons, health and machine consumers after the earlier 70-test run.
- Verification: final combined `npm test` passed 75/75, zero skipped,
  140.7 seconds. Root also exercised actual HTTP project creation -> OTLP
  ingestion -> overview -> evidence digest -> operator comparison -> machine
  read/revoke. Eight injected HTTP-200 observations plus two HTTP-503 observations produced 10 requests
  and 20% errors consistently, with unknown web counts left null. Review
  project removed and read credential revoked; no customer data touched.
- Status: integrated regression verified, not whole-application completion.

## Verified feature: website session count result exposure

- Required behavior: expose the validated upstream visit/session count rather
  than dropping it between the website adapter and reporting API.
- Acceptance: connected counts, measured zero, unknown null and synthetic
  limitations propagate to overview, comparisons and evidence without UI edits.
- Infrastructure: existing temporary adapter and mock Umami only.
- Verification: measurement 4/4, evidence 6/6, adapter 1/1, web onboarding
  2/2 and reporting/machine boundaries 2/2 passed. Connected mock Umami
  sessions=5 reaches overview/evidence; measured upstream zero stays 0,
  unavailable/synthetic sessions stay null. Comparison includes web.sessions;
  machine results add web.sessions. Root reviewed the paths and assertions.
- Status: verified source-to-report session count; no UI changes or deployment.

## Historical checkpoint before continued execution

- Core combined regression after availability/sorting: 75/75 passed. Session
  exposure was added afterward and verified by the focused boundaries above.
- Real injected development HTTP observations were traced through ingestion,
  overview, evidence integrity, comparison and machine-key revocation.
- Do not represent this as proof of full A-Z product acceptance, live customer
  traffic, production persistence or owner UI integration. Those claims have
  not been established. No goal-complete status was set.
- Next required acceptance: reconcile the master logic requirements with these
  concrete result contracts and close uncovered logic, rather than building
  another frontend or provisioning infrastructure.
- Normal development API remains temporary; use `npm run dev`. Owner UI stays
  protected. All workers are idle after this handoff.


## Continued execution: full logic requirement reconciliation

A feature checkpoint does not end the authorized work. Owner reconfirmed
continuous execution on 2026-12-03. Preserve frontend and avoid infrastructure.

Concrete required gaps identified from the master brief:

- API success rate: error rate existed, explicit success-rate result was absent.
  Active implementation; define successful HTTP outcomes and zero denominator.
- Project privacy preferences: mandatory DNT/GPC and sanitization exist, but
  project owners cannot control collection preferences through a result/API.
- Authorized team access: owner/operator isolation exists, but the required
  Team & Access workflow has no membership permissions or management contract.
- Reporting boundary review: OTLP already clamps admitted future-skew timestamps
  to admission time before persistence. This is not a confirmed future-data bug;
  do not launch a repair without reproducing a real boundary violation.

These are application logic gaps, not permission to build UI, authentication,
a new architecture, or production infrastructure. Close each gate sequentially
and extend this same ledger, rather than stop after one feature.

## Verified feature: API success-rate result

- Required behavior: expose non-error request percentage at project/endpoint
  boundaries; preserve null for unknown/zero denominator rather than invent 100%.
- Acceptance: mixed/all-error/no-request/synthetic outcomes, propagation through
  overview/comparison/machine/evidence, documented HTTP definition.
- Infrastructure: existing temporary adapter only.
- Verification: API 6/6, measurement 4/4, evidence 6/6 and backend 10/10
  passed. Root review caught connected zero-count successRate null rejection;
  corrected and regression-tested through actual zero-count OTLP reporting.
- Status: verified pure calculations and reporting adapters.

## Verified feature: project collection privacy preferences

- Required behavior: owners/operators can independently pause/resume web/API
  collection without erasing prior metrics or weakening mandatory privacy rules.
- Acceptance: strict settings inputs, scoped/transactional updates, paused
  ingestion/forwarding denial, resume, existing data preservation and fixed
  DNT/GPC/minimization safeguards.
- Infrastructure: add feature-required PostgreSQL boolean columns using existing
  migration mechanism; tests use the existing temporary adapter only.
- Verification: privacy 2/2, web onboarding 1/1, backend 10/10 and
  rollups 2/2 passed. Root strengthened preservation checks with previously
  received metrics and explicit GPC denial, reran privacy/onboarding 3/3.
  Running API: pause 200 -> intake 403 -> resume 200; review project removed.
- Status: verified independent policy, temporary storage and mock browser gate.

## Verified feature: authorized project team access

- Required behavior: owners/operators grant/revoke project-scoped viewer/editor
  access without changing existing login or weakening tenant isolation.
- Acceptance: independent permission decisions, strict membership inputs,
  least privilege across existing routes, atomic mutation rechecks and real
  temporary-adapter tests for owner/member/nonmember/operator identities.
- Infrastructure: feature-required PostgreSQL membership table through existing
  migration mechanism only; no hosted resources or new authentication system.
- Verification: pure/service/local permission checks 4/4; existing backend,
  settings, privacy, web and service regression batch 16/16 passed. Root reviewed
  the permission matrix, route boundaries and shared locked rechecks. Revocation
  ordering was tested deterministically, not on a hosted PostgreSQL instance.
- Status: verified feature logic and temporary-adapter APIs.

## Verified acceptance gate: project data erasure and rollback

- Required behavior: existing operator deletion removes every project-owned
  record/aggregate/member/credential, preserves other projects, and rolls back
  local data changes on failure. Curve-managed upstream deletion is already
  covered by the mock provider onboarding test; externally managed upstream
  data is outside local erasure authority.
- Infrastructure: current temporary adapter only, no new storage setup.
- Verification: erasure integration 1/1 passed across records, quality,
  instruments, API/web daily aggregates, browser diagnostics and memberships.
  An injected mid-deletion failure preserved every table through rollback;
  successful deletion invalidated the key and preserved a control project.
- Status: verified current erasure behavior in temporary storage.

## Verified feature: observed metric growth comparisons

- Required behavior: provide calculated growth results for the existing UI
  percentages using equal completed UTC windows, not fixed frontend samples.
- Acceptance: prior/current results, explicit units and delta, strict windows,
  zero baseline/unknown handling, retained-baseline limitations and scoped API.
- Infrastructure: existing temporary adapter and deterministic observations only.
- Verification: growth/reporting/measurement/backend checks 21/21 passed.
  Root added strict preset spelling and adjacent/equal snapshot-period guards;
  growth tests rerun 6/6. Completed API windows 20 vs 10 yield 100%; unknown
  web/baselines stay unknown. No current partial-day comparison is invented.
- Status: verified pure logic and authorized reporting endpoint.

## Verified feature: atomic analytics property binding

- Required behavior: a canonical analytics property cannot be linked to two
  projects through concurrent requests or case variations.
- Acceptance: PostgreSQL uniqueness enforcement and HTTP 409 conflict under
  forced concurrent empty pre-checks, with existing rows preserved.
- Infrastructure: existing migration and temporary adapter only.
- Verification: binding/config/backend batch 17/17 passed. Root forced both
  concurrent prechecks to return empty, tightened index-specific error mapping,
  closed the adapter on duplicate-init refusal and reran binding 3/3. One
  project receives 201 and one 409; uppercase legacy rows remain unchanged.
- Status: verified DB-enforced uniqueness and conflict contract.

## Verified feature: ecosystem aggregate and metric comparison results

- Required behavior: operator-scoped standardized aggregate results and true
  metric sorting across all filtered projects before pagination.
- Acceptance: weighted web rates, merged API histograms, explicit source
  coverage/visitor estimate limitations, null-last sorting and tenant denial.
- Infrastructure: existing temporary adapter and mock source data only.
- Verification: ecosystem/comparison/backend/web/evidence batch 29/29 passed.
  Root reviewed exact session weights, request-row reconciliation, histogram
  merge, private-envelope handling and metric-sort-before-page branches. Live
  empty runtime returns HTTP 200 with unknown totals rather than fake zeroes.
- Status: verified aggregate and comparison logic; selected-set cap is 1000,
  not a production throughput benchmark.

## Verified feature: tenant-triggered analytics erasure workflow

- Required behavior: owner/operator requests clear Curve analytics, revoke
  intake credentials, pause collection and unlink sources without deleting
  the project/team. Managed providers are erased through the existing adapter;
  externally managed data stays pending until explicit operator attestation.
- Acceptance: scoped receipts/idempotency, atomic local erasure, managed-provider
  failure rollback, explicit pending/completed scope, no new-data deletion when
  acknowledging an older external request, and tenant/member isolation.
- Infrastructure: feature-required receipt storage via existing migration;
  only temporary test adapters and mock provider calls.
- Verification: tenant/operator erasure, access, privacy, browser onboarding
  and backend batch 22/22 passed. Root reviewed permissions, explicit provider
  ownership, idempotent replay and receipt bounds/count validation; added
  receipt-table cascade coverage to operator deletion and reran 1/1.
- Status: verified local/mock-provider workflow. External erasure attestation
  is explicitly an operator assertion, not provider API proof or legal approval.

## Verified feature: retained service attribution and API service selection

- Required behavior: retain service.name in aggregate keys and provide real
  observed-service metrics/filters consistently across reports.
- Acceptance: old totals preserved as unattributed, no raw re-count/backfill
  duplication, new services separate, filtered reporting/growth/exports and
  project-scoped/global service results with tenant isolation.
- Infrastructure: feature-required PostgreSQL schema migration in the existing
  adapter only, with migration/retention tests; no hosted database provisioning.
- Verification: broad service/rollup/report/growth/erasure/ecosystem/backend
  batch 46/46 passed; after final legacy truth corrections, affected service,
  growth, evidence and health checks passed 19/19. Root reviewed migration
  marker/no-recount behavior, service grouping/filter propagation, selected
  recents/hourly handling and explicit attribution-gap disclosures.
- Status: verified feature SQL migration, pure logic and temporary APIs.

## Verified acceptance gate: integrated RFP logic and service attribution

- Required behavior: all implemented required logic contracts work together
  with no backend regression, while the owner UI remains untouched.
- Acceptance: final complete automated suite and a fresh running-API chain
  covering service-attributed intake, reports/exports, ecosystem metrics, scoped
  keys, privacy and tenant-triggered erasure/idempotency.
- Scope excludes deliberately deferred UI connection, hosted infrastructure,
  real adoption, operational SLA and legal/provider decisions.
- Verification: full `npm test` passed 103/103, zero skipped, 227.5 seconds.
  Fresh running API chain: alpha10/beta20 service counts; alpha error20%,
  success80%, p95 500ms; global alpha15; verified evidence digest/CSV scope,
  sorting before pagination, health/machine scope, erasure old-key401 and
  idempotent replay preserving one new request. Review projects removed and
  read key revoked. Owner UI remained untouched.
- Status: verified integrated checkpoint; existing API method-selector data
  support remains a concrete gap and is handled next, not postponed.

## Verified feature: HTTP-method attribution and endpoint-results API

- Required behavior: current API page method/status/search controls have real
  retained data and independently calculated endpoint results.
- Acceptance: safe optional method capture, unknown historical attribution,
  counts preserved through one-time schema migration, scoped endpoint rows,
  filtering/sorting before pagination and disclosed health policy/limitations.
- Infrastructure: existing temporary adapter/migration only.
- Verification: new endpoint checks 5/5; regression batch 34/35 passed,
  with the sole obsolete combined-method row assertion corrected and affected
  stream/replay checks rerun 5/5. Root reviewed pure filters/health/sorting and
  migration. Live API: POST20, GET10, unknown4; successful-GET filter returns8
  while preserving the group error warning; all-method total remains34.
- Status: verified method/filter feature; final combined regression follows.

## Verified correction: unmeasured future hourly slots

- Root live check found today's future API hour reported as0 despite period
  ending now. Normalize future hourly slots to null, preserving elapsed zero
  and completed historical-day values. Validate inputs before masking.
- Infrastructure: none; deterministic transform test and live API review.
- Verification: measurement checks 5/5 passed; root live API collected2
  requests, preserved their hourly total and returned null for16 future hours.
  Temporary review project removed.
- Status: verified time availability correction.

## Verified final gate: complete implemented logic regression

- All concrete RFP/current API-control logic gaps identified in this review
  have implementations and focused verification. Run the full suite after
  the method and future-hour corrections, then publish the current acceptance
  matrix and precise remaining owner-phase dependencies.
- No additional feature, UI, deployment or infrastructure workstream is open.
- Final verification: fresh `npm test` completed 110/110, zero failed,
  zero skipped, 279.8 seconds. This run includes the corrected startup wait
  and all source/method/service/permission/erasure integration tests.
- Status: verified implemented core-logic gate; no active feature remains.


## Official RFP reconciliation (checked 2026-12-03)

Source: https://stellar.gitbook.io/scf-handbook/scf-awards/build-award/rfp-track

Still-required logic gates after the active growth calculation:

- Global aggregate results and sorting by standardized metric values across
  the filtered ecosystem. Existing metadata sorting is not metric sorting.
  Aggregate latency must merge histograms, never average project percentiles;
  cross-property visitor estimates must not be labeled global unique people.
- Practical tenant-triggered erasure. Existing operator project removal and
  tenant pause controls do not themselves provide a tenant erasure workflow.
  Managed provider deletion and externally bound properties need explicit
  scope/approval handling, not claims of legal compliance.
- Atomic uniqueness of linked analytics properties. Existing pre-insert lookup
  rejects ordinary duplicate binding, but there is no database uniqueness
  constraint for concurrent binding. Preserve data; never auto-delete conflicts.

These extend acceptance of already-required RFP behavior, not UI, hosting,
legal sign-off, public adoption, billing, or an infrastructure workstream.


## Remaining service-attribution acceptance

The API UI has a service selector, and RFP API attributes include service.name.
Raw observations and replay identity preserve it, but api_daily currently
aggregates without a service dimension. Implement retained service breakdowns
and consistent service filters before claiming full API logic coverage. Any
older aggregate whose service cannot be recovered must remain explicitly
unattributed; do not invent names, re-count raw records, or overwrite history.
This is a feature storage-schema requirement, not a database bootstrap.


### Final-gate failure and correction

The first post-method full run did not pass: the development-runtime test hit
its 10-second startup deadline, then hung because its polling loop considered
only exitCode, not a Windows signal exit. The timed-out poller remained alive
with no API child process. Root verified and stopped only that test root/worker;
the normal development server was not stopped. This run is aborted/failed, not
a successful full-suite result.

The test harness now waits on bounded output/exit/error events, cleans listeners
and timers on every outcome, recognizes signal termination, and bounds child
cleanup. Its cold-start allowance is 30 seconds; application assertions were
not removed or skipped. A regression covers timeout/signal cleanup. Focused
runtime checks passed 5/5, including actual startup, intake, reports and export.
This changes integration-test reliability, not a production performance target.
A fresh full-suite run is required and is currently active.


## Core analytics acceptance matrix

| Required application logic | Verified implementation and boundaries |
|---|---|
| Project management | Configuration validation, atomic property uniqueness, settings, open/approval enrollment, scoped lookup and deletion. |
| Authorized team access | Viewer/editor/owner/operator decisions, controlled identity membership, revocation/downgrade rechecks under the project lock. |
| Collection integration | Pinned/SRI browser snippet and privacy gate; authenticated OTLP JSON/protobuf, route minimization, replay/instrument guards, trace/log discard. Source integrations use mock/controlled fixtures in this gate. |
| Privacy controls | Independent source pause/resume with stale-intake protection; mandatory DNT/GPC and no opt-out from fixed safeguards. |
| Website calculations | Views, visitor estimates, sessions, bounce/duration, country/device/browser/referrer/page dimensions, deterministic ordering and unknown-source handling. |
| API calculations | Counts/status/error/success, compatible histogram p50/p95, missing/unbounded latency semantics and safe count validation. |
| Retained attribution | Exact service/method aggregate dimensions; one-time migrations preserve legacy totals as unattributed without raw replay/recount. |
| Endpoint controls | Service/method/status/search/health-policy filtering, stable sorting, bounded pagination and unknown historical attribution. |
| Reporting periods/growth | UTC presets/custom dates, scoped service filters, equal completed growth windows, zero baselines/retention/attribution gaps and future hourly nulls. |
| Collection health | Measured/unknown/synthetic separation, explicit exclusions/freshness/observed coverage; no fabricated confidence score. |
| Operator analytics | Global filtering, weighted web aggregates, merged API histograms, service breakdowns and true metric sorting before pagination with explicit selected-set cap. |
| Evidence and machine access | Scoped JSON/CSV, canonical integrity verification, service/filter context, one-time/hash-only credentials and global read-key revocation. |
| Erasure | Operator project deletion, tenant analytics erasure, managed-provider success/failure, bounded receipts/queue, explicit external attestation and replay-safe resumed data. |
| Storage/runtime boundary | Temporary development adapter with no hosted provisioning/login; PostgreSQL-compatible schema/retention/reopen tests; production configuration safeguards. |

### Running-API evidence from this delivery

All manual checks used isolated temporary development storage and injected
telemetry fixtures, not customer usage:

- Service catalog alpha10/beta20; selected alpha requests10, error20%, success80%,
  p95 500ms; unknown web views remained null. Evidence digest, CSV service scope,
  collection health and machine access agreed with the same selection.
- Global alpha requests15 across two projects; global descending sort returned
  the highest project before limit1.
- Tenant erasure removed three sample records and invalidated the old key401.
  After resume, replaying the same request preserved one newly collected request.
- Endpoint resource retained POST20/GET10/unknown4; status2xx selected eight GET
  requests while its full-group observed policy still disclosed errors.
- Two measured API requests stayed counted while16 future hours returned null.

Every review project was deleted and its temporary machine credential revoked.
Normal API3001 and frontend5173 remain the development entry points. No owner UI
files were edited by these logic features, no existing user stores were opened/repaired,
and no application, repository or infrastructure was published.


## Application-workflow coverage correction - 2026-12-03

The previous core-logic acceptance matrix remains valid for the tested features,
but did not cover all existing application actions. Do not claim full A-Z logic
completion or say engineering is only waiting on frontend.

Confirmed missing backend workflows:

- Reports: validated draft CRUD, source-backed report composition/snapshots,
  existing template selection, schedule execution and scoped share links.
  The owner UI has three built-in templates; it does not request a separate
  custom-template editor or storage system.
- Evidence room: upload/import validation, stored metadata/rename/removal,
  integrity verification and controlled sharing of actual artifacts.
- Team access: existing-account membership exists; invitation lifecycle and
  acceptance workflow are missing. Delivery requires a separately configured
  transport; do not send messages without authorization.

Already implemented but owner UI not connected: analytics, project management,
required Umami/OTLP integration controls, privacy and membership APIs. Optional
third-party provider catalog entries/support drafts are not automatically new
RFP integration commitments.

## Active feature: source-backed reports and saved drafts

- Required behavior: persist validated project-scoped drafts and generate
  immutable report snapshots from existing overview/evidence results, not UI
  sample counts, trends or sine-wave bars.
- Acceptance: independent composition/validation, permissions and optimistic
  concurrency, real-source/fixture labels, unknown measurements, scoped list/
  read/edit/delete and generated snapshot integrity; erase stored analytics
  snapshots with tenant erasure while preserving draft configuration.
- Infrastructure: existing temporary adapter with feature-required PostgreSQL
  tables only; no hosted provisioning, frontend edits or authentication work.
- Status: verified foundation. Reports tests passed 4/4; adjacent evidence,
  collection-health, project-access and tenant-erasure checks passed 18/18.
  Review fixed viewer draft creation, unselected-source disclosure, hourly
  observed-day counting and generation restoring analytics after erasure.
  These checks use controlled fixtures and the temporary adapter, not production
  traffic. Owner UI remains unconnected and unchanged.

## Active feature: report export and revocable snapshot sharing

- Required behavior: download a generated source-backed snapshot as portable
  HTML/JSON/CSV and create explicitly authorized, expiring read-only links to
  immutable snapshots. Revoke links and invalidate them when snapshots are erased.
- Acceptance: independent rendering with escaped user input, consistent actual
  metrics, bounded token lifetime, hash-only tokens, project permissions,
  expiry/revocation/foreign-project checks and no credential disclosure.
- Infrastructure: existing storage adapter only; no public deployment or actual
  outbound delivery. A local shared link is not a publicly hosted report.
- Status: verified. Combined report and export/sharing HTTP tests passed 6/6.
  Root review corrected lost API series in dual-source CSV, omitted HTML section
  context and missing-child scope checks. Runtime health and frontend responded
  HTTP 200. The health response explicitly identifies temporary development
  storage and does not claim production readiness.

## Active feature: report schedule execution

- Required behavior: validated schedule configuration, UTC recurring periods,
  source-backed execution and explicit delivery results, with bounded processing
  and protection against duplicate concurrent execution and erased data.
- Acceptance: independent date calculations, project permissions, paused and
  changed schedules, failure/retry behavior and controlled transport tests.
  An unconfigured delivery transport must never claim to have sent a report.
- Infrastructure: existing adapter; callable runner, no deployment or live email.
- Status: verified. Schedule tests passed 10/10, including UTC/leap anchors,
  permissions/CAS, concurrent claims, restart recovery, ambiguity-safe delivery,
  erasure during source and transport calls, no-login development and isolated
  persistent reopen. Reports/sharing/tenant-erasure regression passed 10/10.
  No background scheduler or real outbound transport is configured; the runner
  is callable and operator-triggerable, and reports that limitation explicitly.

## Active feature: evidence artifact lifecycle

- Required behavior: validated private uploads, stored metadata, bounded
  filtering/read/download/rename/delete, integrity inspection and revocable
  sharing. User uploads must never become verified telemetry or confidence scores.
- Acceptance: byte/format/metadata validation, permissions, version conflicts,
  integrity mismatch, download safety, expiry/revocation and erasure cleanup.
- Infrastructure: existing adapter only; no external object store or deployment.
- Status: verified. Pure validation and API lifecycle checks passed 6/6.
  Includes exact-byte downloads, no metric import, permissions, CAS, strict
  filters, expired/revoked links, hash disclosure prevention, integrity mismatch,
  actual oversized payload rejection and a concurrent erasure upload fence.
  Outputs remain explicitly user-supplied; signatures/digests are not provenance.

## Active feature: invitation lifecycle

- Required behavior: scoped expiring invitations, revocation and identity-bound
  acceptance into existing project permissions; no silently elevated roles or
  false email-delivery claims.
- Acceptance: independently testable policy, intended recipient verification,
  expiration/replay/revocation, inviter permission changes and transaction checks.
- Infrastructure: existing accounts/adapter only; verified identity and delivery
  remain explicit integration contracts rather than new login infrastructure.
- Status: focused gate passed 9/9 (invitations plus project-access checks).
  Includes admin authority without ownership/operator escalation, verified
  recipient acceptance, hash-only tokens, wrong/unconfigured identity, expiry,
  revocation/resend/CAS, changed inviter authority and replay without restoration.
  Root added an explicit current membershipActive result for replay; final
  combined verification must include that additional assertion. Real acceptance
  requires the trusted identity adapter, and no real email transport is configured.

## Active feature: calculated report comparisons

- Required behavior: replace the report foundation's explicit not-calculated
  comparison with the existing growth algorithm for eligible completed periods,
  retaining selected-source boundaries in snapshots and exports.
- Acceptance: actual previous-period values, zero/unknown/incomplete/retention
  states, no unselected-source disclosure, consistent exports and erasure fencing.
- Infrastructure: reuse existing overview/growth services; no new collection,
  storage engine, UI or deployment work.
- Status: verified. Combined comparison/report/sharing/schedule/invitation
  checks passed 27/27, including retained API 30 versus 10 = 200% growth,
  source selection, foreign baseline rejection, partial/retention/unknown states
  and prior erasure/concurrency assertions. No sample trend values are used.

## Final combined backend verification

- Complete: `node --test --test-concurrency=1 tests/*.test.mjs` passed
  **143/143**, zero failures/skips, in 339.51 seconds. The recorded manifest
  confirms all 81 backend source/test files stayed unchanged during the run.
- Actual normal API3001 and frontend5173 both returned HTTP 200. With a disposable
  project, authenticated OTLP fixtures represented 40 API requests across two
  completed days; a generated report contained 30 current versus 10 previous
  requests and calculated 200% growth. Web data remained unknown, not zero.
- HTML/CSV/JSON report logic and shares were verified; the normal runtime CSV
  carried comparison data and the shared report matched its immutable digest.
- Evidence original bytes survived upload/download, remained user-supplied with
  null confidence, and did not change the 40 measured requests. A shared download
  returned the original bytes.
- A weekly run generated a 40-request document and honestly returned
  `delivery-unconfigured`. Invitation creation returned the same explicit
  delivery limitation; acceptance without a verified identity adapter returned503.
- Tenant erasure deleted two raw records, two API daily rows, one instrument,
  one report snapshot, one scheduled output and one evidence artifact. Both
  share links returned404 afterward; schedules were disabled, report draft
  configuration remained, and the former telemetry credential returned401.
- The disposable project was deleted. The normal development project list was
  empty afterward. No customer records, owner UI files, hosted infrastructure,
  external accounts, actual outbound messages or public deployments were changed.

### Connection handoff and readiness boundaries

Use `docs/ui-logic-handoff.md` and the individual API contracts. This completes
the verified analytics/report/evidence/team logic milestones recorded here;
it does not certify every visible mock widget or the broad production goal.
The owner-controlled UI remains unwired by this work. Live Umami/exporter
configuration, hosted PostgreSQL/service operation, verified identity integration,
delivery transport and recurring scheduler invocation still require connection
and operational setup by Curve's team. These are not project-owner hosting duties.
No real-traffic load benchmark or production PostgreSQL deployment was performed.


## Detailed page performance continuation - partial source gate

- Added pure `server/web-pages.mjs`, authenticated source adapter and actual
  `GET /api/projects/:id/web-pages`, plus `docs/web-pages-contract.md`.
- Focused page/Umami/web-metric checks passed 13/13, no failures/skips.
  Uses deterministic source fixtures and mocked Umami HTTP, not customer traffic.
- Results include actual views and visitor/visit estimates, strict selection,
  privacy-normalized paths and bounded pagination. Overlapping normalized paths
  never sum unique visitors. Truncated results null unique totals and explicitly
  label view contributions as lower bounds; sorting is scoped to the subset.
- The pinned Umami v3.5.0 expanded SQL literally returns zero placeholders for
  bounces and total time. These are returned as null with explicit reasons.
  Per-path stats are filtered event-span/session measures, not measured page dwell.
- #20 remains PARTIAL. No completed-area count increase. Producing those missing
  measures requires a suitable source capability/instrumentation contract;
  this is not solved by displaying placeholders or changing a UI label.
- Current subset acceptance closes with that recorded source limitation; proceed
  to independently achievable #24 endpoint interval history using retained telemetry.


## Verified continuation: per-endpoint interval history (#24)

- Added server/endpoint-history.mjs and actual GET /api/projects/:id/endpoint-history,
  docs/endpoint-history-contract.md and tests/endpoint-history.test.mjs.
- Default rolling preceding 24h; optional UTC day; 48 half-hour slots. Missing,
  future, expired and capped intervals are not zero/healthy placeholders. All
  counts represent retained exporter-observation deltas, not independent uptime.
- Request/error/latency reuse existing calculations. Source reads are bounded
  at 50,000 plus probe and constrained by project/path/service/method/time.
- Focused new/history+existing endpoint checks passed 11/11. Authenticated OTLP
  fixture produced 23 observed requests, including filtered method/service,
  latency/error and replay cases; viewer/foreign access also verified.
- Count update: #24 now verified; 20/30 areas complete, 10 partial/incomplete.
  #20 still partial due to the documented source limitation. No hosted service,
  UI, deployment, or actual customer telemetry was involved.


## Verified continuation: operating systems and screen widths (#23)

- Added server/web-technology.mjs, scoped GET /api/projects/:id/web-technology,
  source adapter and docs/web-technology-contract.md.
- New plus existing Umami/web-metrics focused checks passed13/13. Actual mocked
  HTTP adapter and scoped app fixtures cover zero/unknown/truncation/permissions.
- Source proof is the pinned PostgreSQL Umami Session schema/createSession and
  session metrics SQL; within-dimension groups are disjoint source session IDs.
  No verified people, visits, viewport measurements or cross-dimension sums claimed.
- Unknown/zero geometry is excluded explicitly; valid OS/mobile results survive.
  Capped group counts remain unknown with observed lower-bound contributions.
- Frontend remains unchanged. Its viewport/Sessions wording needs a connection
  correction to screen width/anonymous source-session estimates by the UI owner.
- Count update: #23 verified,21/30=70%. #20 remains partial.


## Verified continuation: recent visitor/geography results (#25)

- Added server/web-live.mjs, actual GET /api/projects/:id/web-live and
  docs/web-live-contract.md using the pinned source active/country endpoints.
- Focused new plus existing Umami/web-metrics checks passed12/12. Actual mock
  HTTP adapter and scoped app fixtures preserve independent availability,
  known zero, missing null, cap lower bounds and viewer/foreign boundaries.
- Source-clock active five-minute all-event estimate is distinct from the
  Curve-clock five-minute qualifying-pageview country aggregate. Neither is
  instantaneous presence or verified people. No forced sum or fabricated ratios.
- On-demand only; source request/completion timestamps are not event freshness.
  No visitor IDs, IPs, session details or precise coordinates are exposed.
- #25 verified; current count22/30=73.3%. #20 remains partial.


## Verified continuation: project-scoped read capabilities (#29)

- Added server/project-read-keys.mjs, scoped manager create/list/revoke and
  bearer-only /api/projects/:id/read/metrics and /read/evidence. Contract:
  docs/project-read-keys-contract.md. No account-wide authority is synthesized.
- Named 256-bit cvpr_ credentials are hashed, returned once, immutable in scope,
  independently expired/revoked and bounded by50 active keys per project.
- Existing collection/operator credentials are not repurposed. Metrics projection
  excludes recent records/diagnostics; evidence is the standardized aggregate
  evidence document, not an implicit grant to private uploaded files/team data.
- Focused new plus credential/access/tenant-erasure checks passed13/13. Measured
  authenticated alpha10/beta20 fixture results, service filters, digest, foreign
  project/scope/role denials, creation rechecks, expiry and erase/resume verified.
- No-login development still works; machine endpoints always require a key.
  Erasure revokes project read keys and preserves old receipt compatibility.
- #29 verified; current count23/30=76.7%. #20 still partial.


## Verified continuation: source-event notification inbox (#26)

- Added server/project-notifications.mjs and docs/project-notifications-contract.md.
  Real project-created/setup and committed report-snapshot events publish notices
  atomically with source transactions. No synthetic startup notice/client publish.
- Persistent per-identity read/read-all, unread counts, bounded filtered lists,
  source idempotency and future-notice preference enable/disable are implemented.
  Both publication and read writes enforce the project lock; source rollback
  produces no phantom notification and erased subjects cannot be resurrected.
- Focused new plus report/tenant-erasure regressions passed13/13. Includes actor
  isolation, disabled preferences, role-change rechecks and legacy synthetic
  project IDs without lowercasing valid project identities.
- Erasure removes notices/read markers with backward-compatible receipt counts;
  project deletion cascades. No UI, live email, device push or external messages.
- #26 verified;24/30=80%. #20 still partial.


## Verified continuation: Stellar network context (#27), 2026-12-04

- Added server/stellar-activity.mjs and real scoped /stellar/transactions and
  /stellar/ledgers routes with docs/stellar-activity-contract.md.
- Fixed mainnet/testnet origins derive from saved project network; client URLs,
  streams, arbitrary links and unsafe query values are rejected. Both JSON/HAL,
  deadlines, byte caps, rate limits and malformed source states are handled.
- Allowlisted public metadata omits memos/XDR/signatures. Large cursor/fee
  identifiers retain decimal-string precision; unmeasured historic counts stay
  null. Pagination can be reused without following upstream URLs.
- Explicitly network context, not project usage/adoption or SCF evidence.
- Focused new plus settings/enrollment regressions passed14/14, including scoped
  app/viewer/foreign and no-login development network changes. All network
  data in tests came from isolated HTTP fixtures, no public Horizon test calls.
- Count25/30=83.3%. No UI, deployment or infrastructure changes.


## Verified continuation: operational workspace settings (#28), 2026-12-04

- Added server/workspace-settings.mjs, scoped GET/PATCH routes and a documented
  integration contract. Name uses project validation; display timezone preserves
  UTC metric windows; alerts control actual future notification publication.
- Shared optimistic versions also track legacy name/notification writes.
  Membership is checked again under the project lock. Fixed privacy safeguards
  cannot be silently disabled.
- Raw API/replay retention defaults to8days;30/90/365/730fixed-day policies
  are operational. Aggregate cleanup remains24calendar months. A destructive
  reduction returns409 with scoped impact until explicitly confirmed.
- Prune/settings failures roll back together. Extension preserves the historical
  availability floor rather than claiming deleted history has returned.
- Focused settings10 + rollups2 + endpoint-history6 passed18/18, zero failures
  or skips,56.77s. Isolated temporary stores/fixtures; no owner data, UI or
  hosted infrastructure changed. Count26/30=86.7%.


## Verified continuation: additional providers (#30), 2026-12-04

- Added provider-integrations module, scoped versioned configuration and contract.
  Secrets use project/provider-bound authenticated encryption; absent server key
  blocks credential operations, not ordinary application development.
- GitHub repository deployment/release pages and Datadog key/monitor checks use
  fixed provider origins, bounded HTTP responses/deadlines and safe projections.
  Saved configuration is unverified; failed checks remain explicitly unavailable.
- Slack supports explicit confirmed test delivery and genuine existing project
  setup/report notices, with source/snapshot checks and fixed private-safe text.
  No background dispatch, real provider accounts or external messages were used.
- Pause blocks dispatch; disconnect/erasure remove credentials/results. Version,
  random configuration revision and dispatch-attempt guards prevent stale results
  restoring rotated, erased or recreated state. Project deletion cascades.
- Initial provider14 + tenant-erasure4 passed18/18. Added actual-notice coverage
  passed1/1 after correcting a missing fixture helper; the existing changed Slack
  regression also passed. These are separate focused runs, not a whole-suite run.
- Temporary application stores and loopback source fixtures only. No frontend or
  infrastructure changes. Count27/30=90%; detailed pages, audience and behaviour
  remain unfinished.


## Partial continuation: measured audience (#21), 2026-12-04

- Added pure web-audience calculations and a scoped GET /web-audience route.
  Retained anonymous-identifier creation cohorts, distinct visit frequencies,
  visits/identifier and language groups replace sample ratios in the API.
- Optional fixed parameterized read-only Umami PostgreSQL source queries its
  existing session/event schema; no source migrations or new identity store.
  Normal development needs no source connection; layout ignores real connections.
- Source contract is pinned but actual engine version is not falsely verified.
  Cohorts use stored source-session creation, not lifetime first events/people;
  monthly or configured rotation is never linked. Unknown/zero/cap states differ.
- Root gate new8 + existing Umami1 passed9/9,20.37s, zero failures/skips. Actual
  temporary SQL fixtures prove foreign-website isolation, boundary exclusion,
  rotated identifiers, backdated creation evidence, languages and unknowns.
- Earlier worker6-test/build checks preceded the final semantic patch and are
  not the acceptance evidence. An unrelated frontend build was unnecessary; no
  frontend source was changed. Current whole-suite verification remains pending.
- Gate review found Curve requires a DAILY client HMAC salt, stricter than
  Umami monthly defaults. Earlier-day returning cannot be inferred.
  identifierCreationCohorts is separate from unavailable newReturning.
- #21 remains partial; no completion credit. Count27/30=90%; detailed page
  metrics and behaviour remain unfinished. Completing earlier-day returning
  requires an owner measurement/privacy decision; no safeguard was weakened.

- Final audience projection correction passed2/2 targeted checks (7.60s):
  source creation cohorts remain separate, requested earlier-day classification
  is explicitly unavailable. The preceding9/9 gate was before that projection
  correction; it is not represented as a rerun of the complete current suite.


## Owner audience scope decision, 2026-12-04

The owner selected: "Keep daily privacy; use measured visit frequency and
languages, and mark earlier-day returning unavailable (Recommended)".
Earlier-day recognition is therefore intentionally unavailable, not an unfinished
promise in the accepted audience scope. No identifier/privacy change was made.
#21 is verified against this explicitly revised requirement; the denominator
remains30 functional areas. Count28/30=93.3%. Behaviour and detailed page metrics
remain incomplete. The historical partial-gate discussion above is retained.


## Verified continuation: behaviour collection and calculations (#22), 2026-12-04

- Added versioned server-delivered SDK for finalized route-exposure depth and
  four explicit semantic events. Original gate-helper bytes/URL and pinned
  tracker remain compatible; new snippets include the new SDK separately.
- No persistent exposure/visitor identifier or DOM/form/user text is collected.
  DNT/GPC, challenges/replay/origin/collection controls and coarse daily salt
  remain enforced. Event schemas and numeric depth are strictly allowlisted.
- Each delivered depth snapshot supplies its own denominator contribution.
  Incomplete/malformed source properties make scroll unknown; no invented visit
  population or instrumentation coverage. DTO explicitly says provisional
  finalized instrumented exposures, not all visits or people.
- Fixed read-only source SQL, pure calculations and scoped /web-behaviour route
  are implemented. Calendar uses existing web history, not a new sample engine.
- SDK VM -> real HTTP privacy gate -> isolated collector/pinned-schema SQL ->
  scoped API gate passed new9 + existing onboarding1 =10/10,26.07s,0fail/skip.
  Hidden-before-rAF, SPA, opt-outs, timeouts, source errors/roles and immutable
  helper integrity verified. No real customer/browser or live Umami claim.
- Count29/30=96.7% under owner-approved audience privacy scope. Detailed pages
  are the remaining unfinished area. Whole-suite gate remains pending.


## Verified continuation: detailed page metrics (#20), 2026-12-04

- Added pure page-performance calculations, fixed read-only source SQL and a
  separately versioned SDK2. SDK1 and the original helper remain byte-compatible.
- Scoped /web-pages prefers the optional SQL source; absent source retains the
  earlier expanded-API fallback. Configured source errors do not fake fallback.
- Counts use SQL DISTINCT; privacy-normalization collisions withhold unique
  unions. Bounce uses website-wide retained landing cohorts with explicit
  left/ambiguous/right censoring and a provisional30-minute maturity heuristic.
- Actual performance-clock visible-exposure samples supply duration means.
  Zero is valid; capped24h/legacy samples are excluded; malformed samples make
  the duration unknown. There are no placeholder zeros or page-gap substitutes.
- Initial focused command covering new pages + legacy pages + behaviour +
  onboarding:23pass/2fail,55.74s. Corrected numeric SUM type to validated BIGINT;
  the two affected SQL/pipeline tests then passed2/2,12.15s. The other23 checks
  were not unnecessarily rerun. These are separate focused gates.
- SDK2 -> real privacy gate -> isolated pinned-schema collector -> SQL -> scoped
  API was verified with fixtures; no actual hosted Umami/customer traffic claim.
- All30 agreed areas have focused verification. Final combined suite pending;
  source frozen before running. Frontend design/connection and hosting are
  separate owner/connection work, not silently counted as completed.


## Final combined logic gate, 2026-12-04

- Command: `node --test --test-concurrency=1 tests/*.test.mjs` (the runner
  passed the explicit sorted53-file list for portable Windows execution).
- Node exit0;237tests/237pass/0fail/0cancelled/0skipped/0todo. Node reported
  496499.9251ms; runner wall time496.702s. All112 source/test/package files
  matched before, after and an independent fresh manifest comparison.
- The wrapper failed only while printing Unicode checkmarks to Windowscp1252
  after saving successful Node status. UTF-8 log/summary/source hashes were
  independently read and verified; no tests were rerun for that display issue.
- Evidence lives in the Git recovery folder: current-source-manifest.json,
  current-full-suite.log, current-full-suite-result.json and
  current-verification-proof.json. The recovery checkpoint includes the current
  workspace without changing the owner's branch/staging index or pushing.
- All30 agreed functional areas are implemented and verified under the owner's
  explicit daily-privacy audience decision. This is logic completion: no owner
  UI integration, hosted service/customer collection, live provider credentials,
  production load/SLA or actual Umami-engine validation is claimed.
- SDK collection paths and provider/identity/delivery interfaces were exercised
  with isolated fixtures; contracts state remaining real connection requirements.
  Existing integrations and tests were preserved; no owner data was reset.


## Owner-authorized Team page design, 2026-12-04

- Owner explicitly requested the supplied Illos invitation component on the Team
  page plus a current-members section. This authorizes this scoped frontend
  change; the earlier frontend ownership boundary remains elsewhere.
- Integrated the provided inline animated SVG/component under components/ui,
  retained its license notice and recoloured it with the existing Curve palette.
  Added a separately styled current-members roster, avatars, roles, active status,
  search/filter and confirmed removal. Sidebar and other page layouts preserved.
- Reused existing curve.ui.members.v1 browser data, separated Active members from
  Pending invitation drafts. No seeded fake teammates. Owner identity matches
  the existing sidebar. Drafts never claim email delivery or become active
  automatically; copy-email and revoke work. Server membership/mail wiring was
  not silently added without a selected real project/workspace context.
- Lazy-loaded the Team page so its72KB source illustration is not eagerly loaded
  by unrelated pages. React review covered controlled state, async error handling,
  accessibility, reduced motion and offscreen animation cleanup.
- npx tsc --noEmit passed. Browser workflows passed invitation validation, batch
  entry, roles, duplicate rejection, persistence, separation, search/filter, SPA
  shortcut/navigation, member role editing/removal/cancel, owner protection,
  clipboard and reduced motion. Temporary roster fixtures stayed in an isolated
  automation browser and were restored after checks.
- Desktop screenshots saved under output/playwright/team-access-desktop*.png.
  No backend source, deployment, live invitations or owner roster was changed.
  Earlier237 backend checks are historical backend evidence, not a new UI test run.


## Owner-directed Team polish, 2026-12-04

- Requested corrections: custom brand banner, active members above invitations,
  smaller invitation card and consistent component polish. No sidebar edits.
- Unslop direction: team access for Stellar project workspaces; compact, exact,
  technical character; established Curve green/black/white; banner and original
  scaled illustration as the two visual moments; aligned controls and tabular
  counts. Retained Unslop attribution in the scoped stylesheet.
- Reused the existing workspace banner sizing/typography contract. Notification
  control moved inside this banner; no duplicated corner control. Counts use
  the existing member/invitation state and the banner action focuses the form.
- Members are first; table rows, search, role filters and footer use consistent
  spacing. Illustration is smaller; invitation fields, roles and CTA share
  one compact row with a bounded pending-invitation list.
- Desktop measurements at1366px: banner181.67px (exactly Projects banner),
  title28.003px (same Projects font size), invitation panel229px versus roughly
 475px before. All three sections end654.17px into a768px-high viewport.
- npx tsc --noEmit passed. Browser checks passed order, actual sizes, no overflow,
  banner focus, batch invitations, role choice, member/pending separation, live
  UI count updates, revocation and SPA navigation. Existing local draft semantics
  remain explicit; no server membership/mail wiring or backend changes.
- Team emitted no browser errors. Visiting the unchanged Projects page produced
  an existing cobe/WebGL warning; this task did not modify or repair that renderer.
- Final screenshot: output/playwright/team-polished-desktop-768.png.


### 2026-12-04 ? Owner-directed Team banner mosaic and member orbit
- Scope: Team banner only; preserve sidebar, roster and compact invitation panel.
- Adapted the actual Mosaic Kit preview fragment shader by Kedhareswer Naidu (MIT): full-width grayscale mosaic with Curve lime, softened progressively behind the right-side badges. No screenshot backgrounds.
- Reused owner-supplied TeamLanyardRail badge faces; replaced its linear rail with elliptical rotating entry/exit, hover/focus pause, keyboard/click flip and reduced-motion support. Only actual browser-state members are shown; decorative barcode is not an access credential.
- Reduced banner invite CTA from 32px to 28px. Browser verified banner 181.67px, CTA 28px, member list above invitation panel, invitation panel bottom 654.17px at 1366x768; badge flip and CTA input focus work.
- Shader stops continuous drawing offscreen/hidden, limits frame rate and pixel density, and releases WebGL resources on unmount. CSS fallback remains when WebGL is unavailable.
- No backend/auth/mail integration or data changes. Existing membership/invitation behavior remains browser-local and explicitly labeled.
- Final sizing correction: measured the actual Projects CTA at 30.5px and matched Team to 30.5px (supersedes interim 28px measurement). WebGL active, orbit hover pause confirmed and no horizontal overflow. TypeScript check passed before the final CSS-only sizing adjustment.


### 2026-12-04 ? Team banner animation correction requested by owner
- Replaced the single actual-member badge with seven decorative Team cards (lime, gray and charcoal bands). No member photos, names, fake membership records or flip actions in the artwork.
- All cards follow the same closed curved motion path at constant speed, rising across the middle. The return arc is hidden; entry and exit fade into the existing mosaic background. Reduced-motion users see three stationary cards.
- Preserved banner dimensions, compact CTA, sidebar and members/invitation layout. Fixed the Team search placeholder character encoding.
- TypeScript passed. Browser verified seven cards, three visible simultaneously, no member images or buttons in decoration, and changing offset-distance over 450ms. Screenshot: output/playwright/team-loop-final.png.


### 2026-12-04 ? Replace Team motion with requested Tilted Grid Hero system
- Adapted Ruixen Tilted Grid Hero (MIT), https://21st.dev/@ruixen.ui/components/tilted-grid-hero, using its cylindrical radius/perspective geometry, 16-strip bending per card, continuous linear keyframes and hidden offscreen reset. Removed the previous oval offset-path.
- Retained decorative Team cards without real identities, the mosaic, existing page layout and 30.5px banner CTA. Scaled the conveyor to the compact banner and softened edge fading.
- Browser verified 16 strips per card, active perspective, transforms changing over time and paused motion under prefers-reduced-motion. Screenshot: output/playwright/team-tilted-reel.png (before final compact scale/edge-fade adjustment).

- 2026-12-04 owner sizing correction: reduced Team conveyor tile height from 48 to 32 container-height units (one-third smaller), added 0.65px blur to rotating artwork only. Motion, mosaic and layout preserved. Verified targeted source values; no test rerun for this visual-only adjustment.

- 2026-12-04 owner visibility correction: concealed the decorative conveyor with 9px blur, 24% opacity and a mosaic-grid veil; smaller viewports use lower opacity. Rotation remains atmospheric, with card text and symbols obscured. Source adjustment only; no new runtime verification claimed.

- 2026-12-04 owner-directed Endpoints layout: removed outer page inset and panel rounding/shadow; panel now joins the sidebar and viewport bottom. Browser at 1366x768 verified panel left = sidebar right = 218.546875px, panel bottom = viewport bottom = 768px, radius 0px and no shadow. Existing row sizing, filters and interactions preserved.


### 2026-12-04 ? Owner-directed Reports redesign from Overview and 21st.dev
- Scope: Reports UI only. Sidebar, application logic adapters, other pages and existing stored report data preserved.
- Reference: Victor Mesquita Uai Report Builder (MIT), https://21st.dev/@skovhm/components/uai-report-builder. Adapted its settings/preview workbench composition to existing Curve report state and controls; no unrelated reporting dependency or replacement backend.
- Reused Overview ribbed banner art and shared banner sizing, added a native frosted report illustration, four actionable corner-framed summary cards, compact tabs and settings, aligned preview KPI grid, bounded chart, date labels and two-column methodology/confidence notes. All styles scoped to Reports. Original report heading retained.
- Preserved current title/source/period/content selection, library actions, export formats, templates and schedule configurations. Preview/export data remain sample aggregates; reports and schedule configurations remain browser-local. Automatic email delivery is not connected.
- npx tsc --noEmit passed after TSX implementation. React review: no render side effects or new global listeners; artwork lazy loaded; summary navigation is keyboard accessible; names and counts derive from existing state.
- Browser workflow verified live title changes, source/metric selection, chart toggling, full-preview dialog, save and search, actual CSV download, template application and schedule configuration. Test restored all three original storage keys afterwards. No horizontal page overflow at 1366px.
- Initial test used menuitem instead of the actual Radix menuitemradio role, causing a selector/download timeout. Corrected the test selector; the complete workflow then passed without application changes for that issue.
- Screenshot: output/playwright/reports-redesign-final.png. Final copy and footer-alignment adjustments followed the screenshot; existing button actions retained.
- Final rendered check: shared banner 181.67px; studio ends at 867.17px in 1366x900 viewport, no horizontal overflow and no Vite error overlay. Final screenshot refreshed after copy and alignment adjustments.


### 2026-12-06 ? Owner-directed Team member directory reference
- Preserved the approved banner/sidebar. Added four compact count panels, Members/Invited/Deactivated tabs, denser aligned member/role/team/activity/security columns, row actions, selection and copy-email controls.
- Existing browser-local data retained. Optional teams, lastActive and twoFactorEnabled values display only when present; absent activity/security is unavailable. No seat limit is fabricated; summary bars are decorative and labeled accordingly.
- Browser workflow passed with temporary example fixtures: search/selection, role changes with admin-count updates, deactivate/reactivate, cancel draft and create invitation draft. Original roster storage restored in finally. No horizontal overflow at 1366px. TypeScript passed.
- Owner rejected the added avatar/role palette. Removed synthetic avatar colours and role tints; changed muted greenish neutrals to neutral gray, retained white role controls, bright blue bars and cyan/blue/purple/orange/yellow/lime/pink team labels from the reference's visual palette. This was a visual comparison, not a claim of exact pixel sampling; original reference raster was not present on disk.


### 2026-12-06 ? Owner-directed BoardUI component integration
- Installed the exact requested registry components: data-table, notification-center, modal, drawer, settings-modal, tabs, command-palette and notification. Existing registry files were kept; React Aria and Remix Icon dependencies installed. Adapted generated Next Link usage to a native anchor for Vite; did not add a second frontend or hosting.
- Team: installed table pipeline retained; status is a non-dropdown Active/Invited/Deactivated indicator. Role changes remain in row actions. Removed bottom invite illustration/card; matching banner button and ModalHeader icon now open BoardUI's invite modal. Smooth green gradient uses the original button treatment; submitted invitations remain explicitly browser-local drafts, not delivered email.
- Notification centre: original BoardUI design, Curve content, legacy read-state normalization, persistent mark-all-read, close/outside/Escape dismissal. Added the source notification viewport and its four statuses for actual app/Team/report/settings/integration results, not synthetic periodic activity.
- Overview: all four summary cards open the installed drawer with selected-period details and a footer action to the relevant destination. Existing illustrative data is labeled sample data.
- Settings: sidebar opens the installed settings shell, customized to Workspace, Collection privacy and API access with existing local settings/key draft controls. Removed unrelated stock desktop/billing/AI sections from navigation. Global tokens are scoped and no global BoardUI reset is imported.
- Page tab strips use the source Tabs/TabList/Tab through a controlled-state adapter. Existing inline search fields use the source command search row typography/icons, without its popup, while retaining their original controlled filter callbacks.
- Verified in browser: invite modal opens/submits an invitation draft, bottom card absent, passive status has no dropdown, all three settings pages render with visible navigation labels, notification mark-all-read/close works, report tabs and inline search filter, and all four Overview drawers open. Temporary member/notification test state was restored. TypeScript passed before the final small feedback hook additions; final check follows.
- Source styling initially lacked a Tailwind utilities output directive, causing unstyled registry content. Added utilities in the existing utilities layer, without preflight/global reset; verified white modal surface and Inter font. Test selector collisions for duplicate Close/heading controls were resolved in the tests; no product actions removed.

- Final acceptance passed: TypeScript clean; invite draft submit/read-only status; Settings Workspace/Collection privacy/API access including visible labels; notification read/close; all four Overview drawers; report tabs and inline filter; actual CSV download with notification feedback. Temporary member/notification test storage restored. The notification card selector used for a count was not a source attribute; the actual feedback was confirmed by the report result appearing in both inline feedback and the BoardUI notification. No delivery/hosting/database work performed.


### 2026-12-06 - Correct BoardUI rendering and load complete drawer example
- Earlier interaction-only checks missed visibly broken styling. Fixed Tailwind stylesheet composition and scoped accent registration: native page tabs now render 14px labels, 12px count badges, 16px icons and the original blue underline. Confirmed underline alignment and inline toolbar actions in the browser.
- Moved notifications into a body portal so banner overflow no longer clips the source panel. Integrated its close control alongside Mark all read; category names now All, Activity, System. Browser confirmed the full panel fits the viewport. Screenshots: output/playwright/tabs-reviewed-final.png and notifications-reviewed-final.png.
- Owner rejected the custom Overview drawer body. Replaced it with the complete BoardUI Drawer example composition from https://www.boardui.com/components/drawer: original cover artwork, overlapping circular slot, identity-sized metric label/source, source Chip, four neutral statistic tiles, plain segmented activity selector, purple activity cells, source footer buttons. Contributor identity and token statistics were replaced with Curve metric information; shell and native motion remain unchanged.
- The public documentation example omits its Pro contributions grid implementation; the small activity grid here is an independent rendering of the existing Curve sample observations. It is not represented as installed Pro chart source. Drawer period controls use available 24h/7-day/30-day samples, not unavailable yearly observations. All values remain explicitly sample data.
- Source artwork saved as public/hero-art/boardui-drawer-cover.png. Drawer implementation: src/components/OverviewMetricDrawer.tsx. No backend, deployment or stored-data changes in this correction.
- Final drawer check: TypeScript passed. Browser measured 400px panel, 96px loaded original cover, 16px metric heading, four statistic tiles and 154 activity cells. All four Overview cards open the detail drawer. Changing 30 days to 7 days recalculated Visitors from 21,119 to 4,332; selecting a grid cell exposed its timestamp and sample count. Screenshot: output/playwright/drawer-source-design-final.png. Previous drawer test failed only because it targeted a nonexistent Activity pulse button name; the real Open Evidence Room control was then verified.


### 2026-12-06 - Owner-directed sharing, palette, simplified integrations and banner captures
- Installed the actual free BoardUI Popover through MCP, preserving existing source dependencies. Overview's shared drawer footer now has Share in place of Create report for all four cards. Native anchored popover offers X/WhatsApp composers, copied summary and a local 1200 x 630 PNG export. No post is sent automatically and no public dashboard link is invented. Current sample values are labeled in the text and image. Contract: docs/metric-sharing-contract.md; implementation: src/lib/metric-sharing.ts and src/components/MetricSharePopover.tsx.
- Replaced the legacy global AppDialog search implementation with the installed CommandPalette/Section/Item components, retaining page/project/action callbacks and the existing Ctrl/Cmd+K trigger. Browser measured the source's 14px labels and 32px result rows. Filtered palette settles to 148px, with no leftover empty list height. Existing page-tab labels remain 0.835rem.
- Simplified Integrations to Website tracking, API telemetry and optional Stellar activity. Recreated the supplied compact two-line connector rows with 28px buttons and 13px labels; removed GitHub, Slack, Datadog and user-managed Umami from the displayed catalogue. Existing legacy configurations and integration logic files remain intact. New setup drafts use curve.ui.connection-drafts.v1; they never mark a source live or generate credentials. Native Modal provides input validation, setup instructions, copy and save; global Connect a source actions route directly into that flow.
- Notification count now uses red #dc2626 with white text; browser confirmed the computed colors after a real setup-save result.
- Added Frost and Solar palette props from the original thermal widget reference, matching shader hue and surrounding dial gradient. Normal app remains Ember/red, with unchanged banner structure. Alternate selection is development-only via bannerTheme query parameter; no production theme selector was added. Captured and visually reviewed 4014 x 639 PNGs in social-media/06-working/banner-variants, after the existing shader-ready signal. These are raw banner captures, not final social compositions.
- Verification: node --test tests/metric-sharing.test.mjs passed 3 focused checks; TypeScript passed. Browser verified the native Share panel, copied exact sample summary, encoded X intent without posting, real PNG download, palette filtering/navigation, invalid website rejection, saved website draft, API setup instructions, absent unrelated providers and red notification badge. No page errors. Temporary connection drafts and notification test state restored. Final visual review corrected inherited oversized connector-button typography and captured settled native animations.
- Evidence: output/playwright/overview-share-popover.png, native-command-palette.png, integrations-simple-final.png and curve-shared-stat.png. No infrastructure, deployment or external account changes.


### 2026-12-06 - Compact integration reference, supplied ToolMesh, full Overview captures
- Owner correction: kept all three relevant connector rows in one fixed 318px card, rather than widening separate cards across the page. Preserved 28px/13px Connect buttons, compact icons, 14px names and two-line rows. Browser measured the card/buttons and confirmed labels do not overlap.
- Integrated the owner's pasted ToolMesh at src/components/ui/tool-mesh.tsx, retaining its 2/3/2 layout, 80px tile geometry, fading edges and sequential distant swaps. Used the installed motion/react API instead of installing a duplicate framer-motion package. Local Lucide masks plus the existing Curve logo describe Website, API, Stellar, Curve, Metrics, Privacy and Evidence; they are decorative categories, not additional external connectors. The original Lucide license accompanies the local SVG exports.
- The available tool catalogue did not expose a 21st.dev MCP. Disclosed this and used the public 21st.dev Mesh Gradient reference, https://21st.dev/@paper-design/components/mesh-gradient, rendered through the already installed Apache-2.0 Paper Shaders implementation. Integration banner uses its own forest/olive mesh gradient in place of the old ribbons; other page artwork and sidebar are preserved.
- Owner's follow-up removed the bottom Choose a source / Follow the setup / Check collection section entirely. Removed its unused CSS. Latest integration screenshot: output/playwright/integrations-compact-mesh.png.
- Replaced banner-only social deliverables with two full Overview page captures in social-media/06-working/overview-variants: blue/Frost at 8.4% and red/Ember at 32.6%. Both lossless PNGs are 4320 x 3411, rendered at 3x, showing sidebar, banner, all metric cards, both activity lists and full usage chart. Below-banner image regions are identical; only illustrative export styling/value changes. No generated imagery or upscaling. Existing older captures retained.
- Growth override is development-only, bounded and defaults to the existing 18.7%; normal Overview was verified at 18.7 after capture. No stored metrics changed.
- TypeScript passed. Browser confirmed 7 tiles at 80 x 80, live tile swaps, existing setup modal opening, correct Mesh Gradient reference, no label overlap and zero page errors. Full captures visually inspected. No backend, collection verification, storage migration or deployment work performed.

### 2026-12-06 - Integration artwork, confidence visualization and sidebar-safe focus
- Owner-authorized UI changes only. Removed the integration banner checklist, guide action and extra-account text. The existing-size CTA now reads Connect a source with PlugZap and a softer green. Blended the supplied green fluted-glass preset into the installed mesh renderer, retaining its lifecycle and visibility guards.
- Corrected decorative artwork to use the real Gemini, Replit, Magic UI, VSCodium, MediaWiki and Google PaLM SVGs from the referenced Tailark Integrations Three, with full-colour Gemini from Lobe Icons. Both grids retain Curve in the centre. Original assets and licences are under public/app-logos; these decorative brands are not offered as enabled connectors. The actual compact source list remains Website tracking, API telemetry and optional Stellar activity.
- Replaced Data confidence's configuration-only content with a light, interactive four-panel confidence visualization inspired by the public Analytics Bento preview. Complete reference source is account-protected; this is an independent SVG adaptation. Deterministic samples are explicitly labelled. Added timeline inspection, current/previous check values, native detail popovers, radar inspection and source/report navigation. Integration contract: docs/data-confidence-ui-contract.md.
- Owner refinement: the confidence trend now packs 144 sample observations and 143 curve segments into the existing plot space. All four panels fit within 863px at the verified 1366 x 900 viewport.
- Notifications are 360px wide. Shared popover focus frosting begins at the measured sidebar edge, and native dialog backdrops clip at that boundary. Sidebar design is preserved and stays visibly sharp. Existing dismissal and focus behavior remain with the original controls.
- Verification: TypeScript passed after the final changes. Browser verified all seven banner assets load, all six surrounding body assets retain original SVG colours, centre Curve mask remains green, keyboard trend inspection advances 143 to 142, focus-layer left equals sidebar right (218.547px), and native Add project backdrop uses the same boundary. Earlier focused checks passed notification dismissal, check details, current/previous summaries, date menus and report navigation. No page errors; a WebGL warning from the existing cobe renderer was recorded during Projects navigation.
- Visually reviewed screenshots: output/playwright/integration-real-app-logos.png, data-confidence-clustered.png and notification-sidebar-clear.png. No backend, storage migration, account provisioning or deployment changes.

### 2026-12-06 - Integration banner spacing and feathered edges
- Owner refinement: increased both logo-grid gaps from 5px to 9px while preserving 48px tiles and the shared 182px banner height. Applied the Overview growth dial's elliptical edge fade with a 2px peripheral blur; the central Curve remains sharp. Main-page grid and sidebar are unchanged.
- Browser measured both 9px gaps, 48px tile width, 2px peripheral blur and 181.67px banner height. Visually reviewed output/playwright/integration-banner-spaced-feathered.png. CSS-only change; no logic or storage changes.

### 2026-12-06 - Evidence Room glass-folder resting view
- Owner-authorized feature: show a glass folder in the existing report slot on initial load and after closing evidence details. Ordinary entry now starts without a selected record; explicit evidence share links still open their requested record. The evidence list, banner, sidebar, filters and report actions are preserved.
- Added EvidenceGlassFolder: input is the currently filtered record list; choosing a paper emits its record ID to the existing detail selection. Front control opens/closes a five-paper fan with pointer lean, keyboard traversal, Escape/focus restoration and reduced-motion support. Pure CSS/SVG frosted folder, no generated imagery, dependencies or storage writes. The list continues to expose every filtered record.
- Reference: https://21st.dev/@kedhareswer/components/glass-folder-cards. Full source requires an account; this is an independent adaptation of the public preview, not the installed protected component.
- Browser verified initial folder/no detail, actual mouse paper selection opening the report, close restoring folder, Enter/Tab reaching the report paper, Escape collapsing with focus restored, and reload returning to the folder. Zero page errors. Layout measured 488.95px list, 14px gap and 608.5px right slot at 1366 x 900. An inherited one-column layout conflict was corrected before acceptance.
- Visually reviewed output/playwright/evidence-folder-initial.png and evidence-folder-open.png. Existing data and persistence were not modified. Deterministic sample evidence remains marked as sample in the existing inspector.

### 2026-12-06 - Interactive Web/API widget workspace
- Active acceptance: adapt all eight public reference widget patterns into useful Web/API placements, give them functional inspection/export/filter/navigation actions, remember layout preferences and update samples without refreshing. Preserved sidebar, existing Web tabs, evidence records and collector integrations.
- Implemented page-owned sample stream and pure widget transformations, plus independently scoped drag/keyboard layout ordering, visibility controls, reset and snapshot export. New data is explicitly Sample stream. No live collector, hosted storage or production readiness claim.
- Added a shared-size dark API banner with the existing Connect service and report actions; notifications occur once in the banner. API widgets and endpoint details/exports consume one current sample snapshot. Web traffic/chart/source/export values share a revision.
- Owner rejected the first visual treatment. It squeezed four panels into short rows, shrank type and clipped actions. Corrected the placement and proportions: Web activity/checks above Traffic, source ranking beside referrers, browser mix in Technology; API health/volume/errors above the directory and request feed beside it. Restored 30px values, 12px labels/actions and reference-scale card height; heatmap cells are square. Corrected the browser card's CTA to open its own complete inspector rather than a no-op navigation callback.
- Reference source status, eight-pattern mapping, numerical semantics, interfaces, sample/real boundary and preference persistence are documented in docs/analytics-widget-ui-contract.md. The full protected grid source was not installed; this is an independent implementation based on the public usage/preview.
- Focused logic verification: tests/analytics-widgets.test.mjs passed four tests covering exact partitions, cumulative/immutable endpoint samples, empty/error cases and persisted-order sanitization. Browser checks passed actual mouse dragging, keyboard movement, saved ordering after reload, hide/reset, export downloads, inspection, error/slow filtering, interval selection, pause/resume and integration setup routing. Final visual sizing check found no overflow and visible action rows for all rendered cards. API/Web banner heights both measured 191.52px at 1440px viewport width. No page errors.

- Final acceptance after owner feedback: TypeScript clean. The final browser run confirmed the new group-scoped order survives reload, hide/reset works, interval/check/source/browser inspectors open, every measured card has zero overflow with a visible CTA, error filtering selects Simulate transaction, sample requests advance without reloading and Pause holds the frame. Connection CTA opened the existing API telemetry setup. Screenshots: output/playwright/web-analytics-widgets-final.png, web-browser-widget-final.png and api-analytics-widgets-final.png. No production connection, backend transport or deployment was added.

### 2026-12-06 - Match API summaries to the owner's Overview cards
- Replaced the oversized API summary presentation with the existing Overview hierarchy, corner frame, washes, mini-chart implementation and Inter 700 reading style. API service health uses uniform page-view pills; request volume uses 40 visitor-style histogram bars with more spikes. Kept exact error counts and percentage precision; zero-request filters show an empty message rather than artificial bars.
- Removed API export controls. Moved Endpoints' heading inside its panel; the endpoint panel and request feed now begin on the same horizontal line with a 16px gap. Restored standard banner/summary gutters while retaining the endpoint-only flush-left/base exception. Sidebar unchanged.
- Browser comparison at 1440 x 1000: Overview and all three API cards each measure 284 x 180px, with Inter/Arial sans-serif at weight 700. Both banners measure 191.52px high with 20px 30px inner padding and x=244. Endpoint/feed top-edge delta is 0px, actual gap 16px; endpoint x equals sidebar right at 226px while the banner stays inset. No visible API Export buttons. No card overflow or page errors.
- Verified 40 histogram bars, keyboard inspection from index 39 to 38, uniform 22px health pills, slow/error filtering and volume inspection. Focused model tests pass with new 40-interval exact-sum/spike checks. Latest screenshot: output/playwright/api-overview-sized-cards.png.

### 2026-12-06 - Revert the unrequested API card redesign
- Owner clarified that the Overview reference applied only to dimensions, number font and bar types. Removed the copied gradient cards, circular badges and corner frames, and deleted ApiOverviewSummary. Restored the existing white API cards, borders/squircle corners, headings, grips and footer actions. Kept the requested 284 x 180px desktop size, Inter numbers and only the two requested mini-chart styles.
- Restored the endpoint table's external heading, flat surface, original column widths, 14px row labels, filters and pagination. Applied feed alignment outside the table instead of restructuring the endpoint panel. No endpoint records or lifecycle categories were removed.
- Browser inventory verified all 16 Active records across pagination and all 20 records through All endpoints, including inactive/archived entries. Original Endpoint / Last 24 hours / Status columns, service filter, search and pagination are present. Table/feed top-edge delta is 0px with a 16px actual gap.
- All three API cards measured 284 x 180px, white backgrounds, 24px squircle radius, Inter numbers, no corner frames and no overflow. Footer actions remain visible. Verified 40 volume bars, uniform 22px health pills, volume inspection and no page errors. TypeScript passed. Screenshot: output/playwright/api-original-card-design-restored.png.

### 2026-12-06 - Remove the analytics stream toolbar everywhere
- Removed the shared toolbar markup, including sample-stream indicator, timestamp, Pause/Resume, snapshot export and Widgets controls. Removed its unused handlers/imports. Applied through the shared component to all pages; metric updates, chart interactions and card designs remain unchanged. TSX syntax check passed; verified the toolbar strings/markup are absent from the component.

### 2026-12-06 - Compact Web follow-ups, Evidence date placement and locked sources
- Owner-requested UI edits only. Web Traffic's two cards now measure 180px high, with all 160 heatmap cells and existing actions retained. Compressed spacing and placed the heatmap alongside the reading to preserve square cells within that height; surfaces and card styling remain unchanged.
- Removed the Evidence Room Analytics/Status/Confidence toolbar. Replaced Newest in the evidence list header with the existing working date picker. Kept tabs, search, chronological order, record storage and document actions intact.
- Added Mobile apps, Server logs and Data imports below the three existing Project connections rows. Each has a disabled Coming soon button and a lock icon. Existing Connect actions remain functional; no new provider integration or connection claim was introduced.
- TypeScript passed. Browser verified both Web cards at 180px with zero overflow, no external Evidence filter toolbar/Newest control, one date picker in the list header opening/closing correctly, six connection rows including three disabled locked buttons, and the existing Website tracking setup opening. No page errors. Screenshots: output/playwright/web-compact-followup-cards.png, evidence-date-in-header.png and integrations-coming-soon.png.

## December 9, 2026 — Curve Development Kit (Node HTTP telemetry)

Owner-prioritized feature: installable CDK with one initialization import, automatic incoming API telemetry, no user-run OpenTelemetry Collector. Observable acceptance: real HTTP requests appear as accurate request/status/route metrics through the existing Curve intake and reporting API. Frontend and infrastructure remain outside this feature.

Implemented `packages/cdk`: CommonJS/ESM public APIs and register preloads, declarations, isolated official OTel metrics SDK/exporter, native HTTP/HTTPS observation, Express template resolution, monotonic response durations, delta explicit histograms, key authentication, path normalization, bounded cardinality with visible overflow, interval exports, safe diagnostics, explicit flush and lifecycle shutdown. It does not replace an existing global OTel provider. Added a runnable Node example and `docs/cdk-contract.md` with inputs, outputs, errors, privacy, delivery and integration limits.

Verification: 14 CDK checks passed with `node --test --test-concurrency=1 packages/cdk/test/cdk.test.cjs tests/cdk-integration.test.mjs`. Real instrumentation -> existing HTTP intake -> temporary test persistence -> reporting returned 3 requests, statuses 201x2/503x1, and `/orders/:id` plus `/failure`; an empty second flush did not duplicate counts. Invalid actual project credentials failed export and left project counts unchanged. HTTP/HTTPS, Express routes, aborted response, interval export, timeout, bounded series, duplicate initialization, third-party hook preservation and global OTel coexistence passed. Existing gzip/protobuf intake regression also passed separately in the focused run.

Packed `output/cdk/curve-analytics-cdk-0.1.0.tgz` and installed it into a new temporary directory outside the repository. CJS and ESM preloads each delivered one authenticated observation and exited cleanly. Installed declarations passed strict NodeNext TypeScript compilation. `packages/cdk/scripts/verify-consumer.cjs` reproduces package consumption checks. SHA256 of this artifact: 7DE4CE81CEF459F8BAE5B209CBEE4193F4C0204B81B09C003E275CF88F570F8B.

Data distinction: requests, serialization, intake, rejection and report calculations were real; test project persistence used the existing isolated temporary adapter, not hosted PostgreSQL or existing development data. Delivery is best-effort and in-memory; no durable offline queue. Node HTTP/HTTPS/Express is the supported first scope; browser page tracking, non-Node runtimes, HTTP/2 and individual serverless adapters are not provided by this package. The npm name is a working name; no registry publication, account changes, deployment, hosted database provisioning or frontend edits were performed for this feature.

## December 9, 2026 — owner-authorized Team summary redesign

Replaced the Team page's white four-column metric strip with a compact 21st.dev Stats Bento-inspired composition: dark green member panel, neutral capacity panel, warm invitation panel and pale green admin panel. Removed decorative bars and their obsolete footer label. Preserved existing roster counts, invitation behavior, banner, sidebar and backend. Member and invite panels select the matching roster view and clear old search/role filters. Capacity remains explicitly unconfigured rather than inventing a seat allowance.

Verification: TypeScript project build (`tsc -b --pretty false`) passed. Browser checks verified the invitation panel selects Invited, the member panel returns to Members, the desktop grid uses 136px/64px card heights, zero decorative bars remain and card content does not overflow. Before/after captures are in `output/playwright/team-before.png` and `output/playwright/team-summary-final.png`. This change does not add server-backed membership or invitation delivery; existing browser-state limitations remain visible.

## December 9, 2026 — owner-defined color baseline

Added an explicit Curve color policy to AGENTS.md overriding generic muted/pastel skill advice. Added the reusable palette in src/styles/curve-colors.css and loaded it from the application stylesheet. Ordinary light-surface text uses black; colored surfaces use contrasting black or white. Updated the Team summary to deep green, Curve lime, black and full-strength green without changing its geometry, roster data, banner or sidebar. Team component text tokens now use black instead of grey for ordinary content.

Browser verification confirmed the four summary background/text pairs and no card overflow. Text contrast calculations: black/lime 14.73:1, white/green 5.02:1, white/deep green 15.79:1. Preview: output/playwright/team-sharp-colors.png. CSS-only revision; no backend or CDK changes.

## December 9, 2026 — Posts MCP connection verified

Configured server `posts` at https://posts.design/mcp and removed the mistaken `postiz` alias. Completed browser OAuth without requesting or exposing a personal key in chat. A freshly loaded Codex MCP client successfully called `get_my_access`: allowed=true, Free plan, 100 of 100 credits remaining, refill January 9, 2027. Reference search access is available for launch posts, OG images and X headers; advanced video tooling has plan-specific limits. Future design-reference requests use Posts according to AGENTS.md. No reference searches or save/write actions were performed during verification.
