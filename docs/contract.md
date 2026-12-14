# Curve application API contract

`npm run dev` serves the API on `127.0.0.1:3001` and Vite on `127.0.0.1:5173`, with the existing temporary PostgreSQL-compatible test adapter. No hosted database or login is required; state resets on restart. Service-mode persistence targets PostgreSQL through the existing adapter. Explicit synthetic fixtures are separate from normal development and newly enrolled projects. Working logic and tests do not establish production readiness or legal compliance.

## Access modes and authorization

- Normal `--dev` opens directly with the controlled `local-developer` operator identity. It is loopback-only, temporary and rejects production database/credential configuration. `--layout` remains isolated from this API workflow.
- Existing service mode uses account/session authorization through `/api/auth/register`, `/api/auth/login`, `/api/auth/me` and `/api/auth/logout`. Registration cannot choose an operator role. This work adds no authentication provider or login requirement to ordinary development.
- `POST /api/auth/demo {role:'operator'|'tenant'}` exists only in explicit local-demo mode; it is not a production login endpoint. Production startup rejects development/demo modes.
- Project owners and operators manage members and ingestion keys. Editors may read/configure their assigned projects; viewers may read them. Project listing includes owned and assigned projects. Nonmembers receive 404; known members requesting forbidden actions receive 403. Only operators access global analytics, enrollment approval and project removal.
- See [project access](project-access-contract.md), [development runtime](development-runtime.md) and [credential lifecycle](project-credentials-contract.md) for exact results and limitations.

## Projects and dashboard

- GET /api/projects -> {projects:[{id,name,domain,network,isDemo,createdAt,umamiWebsiteId,accessRole,permissions}]}.
- POST /api/projects {name,domain,network,umamiWebsiteId?} -> 201 {project,apiKey}. Domain is a hostname without scheme/path; network mainnet/testnet. Only operator may bind Umami website UUID after external ownership verification. Tenant-supplied Umami UUID returns 403. Key hashes stored; raw key returned once.
- `CURVE_ENROLLMENT=approval` makes new tenant projects pending and blocks web provisioning and OTLP collection until the operator calls POST /api/projects/:id/approve. Default mode is open.
- GET /api/projects/:id/overview?days=7|30|90|365|731 -> {project,days,metrics,series,pages,endpoints,sources,quality,recentEvents,methodology,web,sourceStatus,period,countries,devices,browsers,referrers}.
- metrics: {pageviews,visitors,apiRequests,acceptedEvents,excludedEvents,errorRate,successRate,p50Latency,p95Latency,activeDays,bounceRate,avgDuration}. Rates percentages; API latency milliseconds; web duration seconds. Percentiles may be null: absent histogram or percentile in unbounded overflow bucket. Source-dependent values are also null when web is not-configured/unavailable or API is awaiting-data; only connected or explicitly synthetic zeroes are measured zero. Never render null as zero.
- series: [{date,web,api}] spanning UTC midnight today minus days-1 through now. A source-unknown daily/hourly value is null. pages [{path,views}]; endpoints [{path,requests,errorRate,successRate,p50Latency,p95Latency}]; sources [{name,events}], with unknown source event counts null.
- The overview, each endpoint, and the evidence report include `statusCodes` as `[{status,count}]`. Each count is the number of requests, summed from the ingested points for that status in the reporting period. Global machine-access metrics include each project's distribution.
- quality: {duplicate,bot,invalid,accepted,coverageDays,lastEventAt,scope}. Duplicate/invalid counts are lifetime; accepted is selected-period and null unless both sources are reported. Bot count is always null because it is not imported. Live web freshness/coverage unknown; coverage concerns local API/demo observations.
- GET /api/projects/:id/events?limit=50 -> {events:[{id,type,path,count,status,duration,timestamp,source,disposition,...}]}. These are aggregated observations, NOT individual requests. Maximum limit 100.
- API reports read UTC daily aggregates by project, service, HTTP method, route, status and histogram layout. Only first-time accepted points increment the aggregates. Percentiles combine compatible bucket bounds across days. Service mode retains raw diagnostics and replay keys for eight days and daily API aggregates for 24 calendar months. This policy does not configure Umami's web retention.
- web: {visitors,sessions,bounceRate,avgDuration,countries,devices,browsers,referrers}; `sessions` is the period-scoped Umami visit/session count and is null when unavailable or not explicitly present in synthetic fixtures. It is not a sum of visitor-days. Arrays are [{name,events}], also top-level.
- sourceStatus.web: synthetic|connected|not-configured|unavailable; sourceStatus.api: synthetic|connected|awaiting-data. Unavailable values are null, never zero placeholders.

## Exports, keys and administration

- GET /api/projects/:id/evidence?days=30 -> downloadable {schemaVersion,generatedAt,project,period,metrics,quality,methodology,sourceStatus,limitations,digest}. SHA-256 canonical sorted JSON, excluding digest; Dates ISO serialized. Integrity only, not independent authenticity or human traffic proof.
- GET /api/projects/:id/export?days=30 -> CSV date,pageviews,api_requests; unknown source cells are blank rather than zero or literal `null`.
- POST /api/projects/:id/web -> {project}. Owners, editors or operators can provision a managed Umami site. The stable property ID and locked binding make retry safe. Existing external bindings are reused.
- GET /api/projects/:id/integration -> {script,canProvision,serverExample,endpoint,privacyNotes,umamiConfigured}. The snippet is null until a site is bound and the operator has configured the gate and pinned tracker.
- GET /vendor/:filename serves only valid content-addressed tracker assets with CORS and immutable caching.
- The pinned helper obtains a one-use token from GET /api/web-challenge. The tracker submits a pageview to POST /api/send. These endpoints admit the registered site's origin, apply privacy settings and rate limits, and relay sanitized events to private Umami. Project evidence includes period-level web gate outcomes where configured.
- POST /api/projects/:id/keys/rotate -> {apiKey}; DELETE /api/projects/:id/keys -> {revoked:true}.
- DELETE /api/projects/:id -> operator-only deletion including retained metrics; fixtures cannot be deleted.
- GET /api/operator/comparison?days=30&limit=25&offset=0 -> operator-only, paginated `{days,total,offset,nextOffset,projects}`. Each project includes summary metrics, web referrer/country/device/browser breakdowns, page paths, API status and normalized endpoint metrics, source status and observed-day coverage. Limit must be 1–50. This endpoint excludes recent event records and ingestion secrets.
- POST /api/operator/read-keys -> operator-only {id,apiKey,scope:'global:metrics:read'}.
- DELETE /api/operator/read-keys/:keyId -> revoke; GET /api/metrics?days=30 with read-key Bearer -> {projects:[{project,metrics,web:{sessions},sourceStatus}]}. `web.sessions` is the period-scoped Umami session count or null when unavailable/not explicitly measured; the daily CSV does not include it.

## OTLP/HTTP

POST /api/otlp/v1/metrics with Bearer project ingestion key. Supports `application/x-protobuf` and `application/json`, including gzip requests. The body limit is 512 KB after decoding. Each project can send 120 exports per minute and up to 2000 supported data points per request.

- resourceMetrics[].scopeMetrics[].metrics[] containing explicit-bound histogram or sum. Supported names: http.server.request.duration, http.server.duration, http.client.duration, http.server.request.count, http.server.requests.
- Ingests delta temporality for explicit-bound histograms and sums. For cumulative SDKs, use the dedicated Collector Contrib branch in `examples/otel-collector.yaml` to convert without modifying the existing APM export. Exponential histograms are outside the implemented subset.
- Attributes: tenant.id must match key project, service.name, http.route preferred (url.path/http.target fallback), http.response.status_code or http.status_code required.
- Use ONE canonical instrument per service/route/status. Histogram already counts requests. Mixed counter/histogram and different duration instruments rejected in batch AND across exports. Migrations require deliberate operator data migration.
- Timestamp maximum age 7 days, future allowance 5 minutes. Non-negative integer counts max 10 million. Histogram bounds/counts validated. Unit s converted to milliseconds; otherwise supply milliseconds.
- Numeric IDs, G/C/M addresses, UUIDs, hashes, query strings normalized/redacted. Prefer route templates. Arbitrary attributes, exemplars, trace IDs, IPs, logs, URLs and request bodies not persisted.
- SHA-256 observation IDs include canonical typed point, resource and instrumentation-scope attributes before route normalization, plus metric identity and interval timestamps. Distinct HTTP methods, original routes and exporter streams therefore count separately before reporting combines their normalized routes. Attribute order and JSON/protobuf encoding do not change replay identity. Raw attribute maps remain discarded. A bounded canonical HTTP method is retained as a reporting dimension; unlisted attributes contribute only to the observation digest. Attribute sets allow at most 80 entries, nested values at most eight levels, and reject duplicate keys or invalid typed values instead of silently truncating identity.
- Exact retries from both earlier ID formats remain suppressed while their eight-day raw records exist. Earlier rows did not retain stream dimensions, so colliding historical streams cannot be reconstructed: a retry matching an older alias is conservatively suppressed or rejected if its values conflict. The oldest payload-derived IDs also cannot detect changed-value retries. After the seven-day admission window closes, those old intervals cannot be resubmitted. New stream IDs reject conflicting values for an already received interval. Authorized fabricated traffic remains possible and explicitly disclosed.
- Response {partialSuccess:{rejectedDataPoints,errorMessage},accepted,duplicate}. Unknown metric names discarded/count rejected; invalid input 400. Subset does not claim full OTLP conformance.
- POST /api/otlp/v1/traces and /logs authenticated then discarded without persistence.
- POST /api/collect returns 400; GET /tracker.js returns 410. Web metrics must use Umami frontend instrumentation, no independent replacement tracker.

## Umami and limitations

UMAMI_BASE_URL, UMAMI_USERNAME and UMAMI_PASSWORD stay server-side. Operator-bound website UUID read through Umami stats/pageviews/metrics endpoints. All use same UTC range as API data. Missing config -> not-configured; upstream error/timeout -> unavailable, never fabricated traffic. Live Umami adapter requires validation against a running instance.

GET /api/health reports database readiness and storage mode. Normal development returns `{status:'ok',mode:'development',storage:'temporary',resetsOnRestart:true,productionReady:false}`; database failure returns 503.

Production acceptance still requires configured production identities and ownership review, hosted PostgreSQL operations/load validation, independent privacy/security assessment, backups/monitoring, actual provider/residency decisions and real adoption/handover evidence. These are not claims established by temporary-adapter tests.


## Verified logic endpoint index

| Area | API | Detailed contract |
|---|---|---|
| Project settings | `PATCH /api/projects/:id` | [Configuration](project-configuration-contract.md) |
| Team permissions | `GET /api/projects/:id/members`, `PUT/DELETE /api/projects/:id/members/:userId` | [Access](project-access-contract.md) |
| Collection controls | `GET/PATCH /api/projects/:id/privacy` | [Privacy preferences](project-privacy-contract.md) |
| Measurement availability | `GET /api/projects/:id/collection-health` | [Health](collection-health-contract.md), [unknown values](measurement-results-contract.md) |
| Endpoint controls | `GET /api/projects/:id/endpoints` | [Method, status, search and health policy](api-endpoints-contract.md) |
| Observed API services | `GET /api/projects/:id/services` | [Service attribution](api-services-contract.md) |
| Growth | `GET /api/projects/:id/growth` | [Completed UTC windows](metric-growth-contract.md) |
| Ecosystem aggregation | `GET /api/operator/overview` | [Aggregates](ecosystem-metrics-contract.md) |
| Global comparison | `GET /api/operator/comparison` | [Filters and sorting](operator-comparison-contract.md) |
| Evidence and CSV | `GET /api/projects/:id/evidence`, `GET /api/projects/:id/export` | [Evidence](evidence-report-contract.md) |
| Tenant erasure | `POST/GET /api/projects/:id/erasure` | [Erasure workflow](tenant-erasure-contract.md) |
| External erasure acknowledgment | `POST /api/projects/:id/erasure/:requestId/confirm-external` | [Operator attestation](tenant-erasure-contract.md) |
| Erasure queue | `GET /api/operator/erasure-requests` | [Bounded requests](tenant-erasure-contract.md) |
| Project removal | `DELETE /api/projects/:id` | [Operator erasure](project-erasure-contract.md) |

`service=<name>` or `service=:unattributed` consistently selects API observations
across supported reports, comparisons, growth, health, exports and machine access;
web traffic remains project-wide. Reports retain filter context and attribution
coverage. Historical aggregate service names cannot be reconstructed: their
counts remain unattributed, and misleading named-service growth/hourly detail is
withheld. CSV keeps its existing columns and provides service-scope headers.

Success rate complements HTTP errors (status 400?599); it is not application
business success. No-request success rate is null. Global visitor estimates are
property-level estimates summed across reporting projects, not deduplicated
people. Global rates use compatible denominators and latency merges histograms.
Unknown/synthetic sources and incomplete coverage stay explicit. Expensive global
aggregation/metric sorting is capped at 1,000 selected projects and never silently
truncates results. None of these results proves real adoption or a production SLA.

HTTP method/status/search/health/pagination controls belong to the dedicated
endpoint-results resource. Legacy method attribution stays unknown. The
health label describes the returned observed-error/latency policy, not an SLA.
Future hourly slots after the report end are null; elapsed measured zeros
remain zero. See the detailed endpoint and measurement contracts above.
