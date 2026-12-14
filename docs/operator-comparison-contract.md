# Operator comparison query contract

`parseComparisonQuery(query)` validates metadata and metric ordering inputs for
`GET /api/operator/comparison`; `comparisonSql(query)` additionally returns a
parameterized `WHERE` fragment, values, and a static `ORDER BY` fragment. The
route applies the same predicates to the filtered count and selected page
before running the existing overview comparison work (with the existing
maximum four concurrent overview calculations). Metric ordering instead computes
all filtered project results before sorting and applying pagination.

Supported query fields are:

- `limit`: integer 1–50, default 25
- `offset`: integer 0–100000, default 0
- `search`: optional trimmed string up to 80 characters; case-insensitive
  literal search across project name and domain
- `network`: `mainnet` or `testnet`
- `enrollment`: `approved` or `pending`
- `sort`: `createdAt`, `name`, `domain`, `network`, or `enrollment`; default
  `createdAt`; metric fields `pageviews`, `visitors`, `sessions`, `apiRequests`,
  `errorRate`, `successRate`, `p50Latency`, `p95Latency`, `bounceRate`,
  `avgDuration` are also supported
- `direction`: `asc` or `desc`; default `asc`
- Existing reporting-period fields `days`, `from`, and `to`, which remain
  parsed by `reportingPeriod`.

Duplicate array parameters, unknown fields, malformed types, unsupported
sort fields, and out-of-range pagination return 400. Search uses
parameterized `strpos(lower(...), lower($n))`, so `%` and `_` are literal data,
not wildcard syntax. Metadata sort columns come only from a fixed whitelist and always
use `id ASC` as a stable secondary key. Metric sorts use application logic,
never SQL interpolation: all filtered metrics are sorted, unknown values are
last in either direction, ties use project ID ascending, then paging applies.
Aggregate and metric-sort selections are capped at 1,000 filtered projects
with HTTP 422 asking for narrower filters. Metadata sorts retain SQL paging.
See [ecosystem metrics](ecosystem-metrics-contract.md) for aggregation and limits.

The response preserves the existing `{days, period, total, offset,
nextOffset, projects}` shape and adds `filter` and `sort` metadata. Operator
authorization and the existing comparison project isolation remain unchanged.
