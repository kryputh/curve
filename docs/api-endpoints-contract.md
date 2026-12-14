# HTTP method attribution and endpoint results

This feature provides callable endpoint grouping/filtering logic and a project-scoped API for the existing endpoint controls. It does not edit or connect frontend controls, provision services, or infer activity visuals.

## Retained method contract

Metric point `http.request.method` is preferred when present; legacy `http.method` is accepted when the modern attribute is absent. A safe token matches `[a-zA-Z_][a-zA-Z0-9_-]{0,31}` and is canonicalized to uppercase. This accepts standard methods, `_OTHER` and `M-SEARCH`. Missing, non-string, unsafe or overlong values become null, never an invented `GET`. A present invalid modern value remains unknown rather than substituting a conflicting legacy value. This bounded subset intentionally excludes whitespace, punctuation outside `_`/`-`, URLs and header-like strings.

Only the canonical method joins the previously retained fields. Arbitrary attribute maps, IPs, user/email attributes, bodies, span IDs and exemplars are still discarded. Existing observation digest construction, historical aliases and duplicate/conflict semantics are unchanged: method attributes already contributed to stream identity before this feature, and capturing their safe reporting token does not change the ID algorithm.

Daily aggregation now includes both service and method in grouping/upsert keys. An existing PostgreSQL-compatible transactional `api_daily_method_v3` migration marker adds `method TEXT NOT NULL DEFAULT ''` and replaces the primary key once with `(project_id,day,service,method,path,status,layout)`. Existing buckets, layouts, counts, services, days and last timestamps remain exactly unchanged under unknown method. Partial raw history is never replayed over these aggregates or used to guess their method. New-table backfill can retain method from complete input records through the existing one-time empty-table backfill. Reinitialization, retention, project cascade and erasure behavior remain unchanged. Public unknown method is null, selected by `:unattributed`; stored empty string is reserved for that state.

## Project endpoint resource

`GET /api/projects/:id/endpoints` uses the existing session and project read permission. Owner/operator/viewer/editor can read an accessible project; other identities receive 404 and unsigned requests receive 401. The existing selected-period API reader is reused without an unrelated web fetch. Supported query fields are:

| Field | Accepted values/default |
| --- | --- |
| `days` or `from`/`to` | Existing reporting presets or ordered UTC calendar dates, up to 731 days; the shared reporting resolver rejects future dates |
| `service` | Existing 1–80 character service selector or `:unattributed`; absent means all |
| `method` | Safe token, normalized uppercase, or `:unattributed`; absent means all |
| `status` | Exact `100`–`599`, `1xx`–`5xx`, `success` (100–399), `error` (400–599) |
| `health` | `healthy`, `errors`, `elevated-latency`, `unknown` |
| `search` | Trimmed, literal case-insensitive path/service/method substring, at most 100 characters |
| `limit` / `offset` | Integers 1–100 (default 25) / 0–100000 (default 0) |
| `sort` / `direction` | `path`, `requests` (default), `p95Latency`, `errorRate`, `lastSeenAt` / `asc`, `desc` (default) |
| `latencyThresholdMs` | Positive finite decimal milliseconds, at most 60000; default 500 |

Duplicate arrays, unknown parameters, invalid bounds/types, unsafe methods and unsupported selectors receive 400. User values never become SQL column or order expressions. Method/status/health controls belong only to this dedicated resource. Existing overview, evidence, CSV, growth, global comparison and machine-report defaults remain all methods and keep their established service-filter contract.

`buildApiEndpoints(rows,query,{period})` in `server/api-endpoints.mjs` is pure. Input rows come from the existing period reader. Groups use `(service, method, normalized path)`; IDs are stable JSON tuples of their public keys/path. Two methods on the same normalized route therefore remain separate. Metrics reuse `buildApiMetrics` over each displayed group, with no averaging of percentiles. Each endpoint includes request count, error/success rates, status distribution, p50/p95, last observed timestamp, and policy health. No records/raw attributes/credentials are exposed. Last-seen time follows the displayed status selection; absent timestamps remain null. Missing counter-only or incompatible histogram latency remains null.

The response includes `projectId`, source status (`connected`, `synthetic`, `awaiting-data`, describing period observations before endpoint filters), `scope`, `period`, `filter`, `coverage`, `policy`, `healthScope`, ordering/pagination metadata and bounded `endpoints`. Filters, search, health and ordering apply to the complete matching set before pagination. Null sort values stay last in either direction. Ties sort by service key, method key and normalized path; `total` and `nextOffset` describe the filtered set rather than an unfiltered page.

## Explicit health policy and incomplete attribution

Classification uses every status in a selected service/method/path/window group before the optional status filter:

1. Any observed errors yield `errors` (existing API semantics include 4xx/5xx and explicitly synthetic fixture errors).
2. Zero requests or missing usable p95 yields `unknown`.
3. Positive p95 strictly greater than the selected threshold yields `elevated-latency`.
4. Otherwise the group is `healthy` relative to this policy.

`healthScope` is `all-statuses-in-selected-service/method/window`; policy and threshold are returned. For example, GET 200=10 plus GET 503=2 remains `errors` after `status=2xx` displays only 10 successful requests with a displayed error rate of zero. This health label is an observed policy result, not an SLA, confidence score, availability guarantee or claim of genuine traffic.

Method coverage is calculated over the selected service and period **before** method/status/health/search filters. It exposes total, attributed and unattributed request counts and `partial:true` when method attribution is incomplete. Known GET counts do not silently absorb historical unknown counts. All-method totals remain numerically unchanged; older missing attribution cannot be repaired from retained partial raw records. Synthetic demo observations remain explicitly marked by source status. There are no fabricated activity bars or measurements.

## Verification and limits

`tests/api-endpoints.test.mjs` covers strict controls, GET/POST grouping, status-independent health, unknown/threshold behavior, literal search, null-last stable ordering, pagination, count overflow, legacy migration preservation/idempotence, new method-separated writes, retention/cascade and actual authenticated HTTP intake. HTTP fixtures exercise modern/legacy/invalid/missing method attributes, viewer access/nonmember isolation and private-attribute absence. Existing OTLP stream tests continue checking digest/duplicate/conflict behavior and now assert retained GET/POST rollups instead of treating safe method labels as secrets.

Tests operate on isolated temporary PGlite fixtures and existing authentication/ingestion paths; they do not migrate real stores or deploy infrastructure. Endpoint pages are bounded to 100 rows, while grouping currently evaluates all selected project-period observations. No production-scale benchmark or complete historical method coverage is claimed.
