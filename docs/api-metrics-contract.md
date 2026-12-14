# API metrics calculation contract

`buildApiMetrics(rows)` is the pure application-logic boundary for API report
calculations. It accepts the rows returned by `readDailyApi` or explicitly
marked synthetic API fixtures. It does not read the database, perform network
requests, or depend on the UI.

Each row must contain a normalized path string, an integer HTTP status from
100 through 599, and a finite non-negative safe-integer `count`. A `buckets`
array is optional for counter-only rows. When present, every bucket count must
be a non-negative safe integer, finite bounds must be non-negative and strictly
increasing, an unbounded bucket (`bound: null`) must be last when present, and bucket
counts must sum exactly to `count`. Invalid rows throw `Error` with the
`Invalid API metrics:` prefix; no partial or fabricated result is returned.
Grouped totals are also checked for safe-integer overflow.

The result is:

```js
{
  apiRequests,                 // request count
  errorRate,                   // percentage, 0 when apiRequests is zero
  successRate,                 // percentage, null when apiRequests is zero
  p50Latency, p95Latency,      // milliseconds, or null when unavailable
  statusCodes: [{status, count}],
  endpoints: [{
    path, requests, statusCodes, errorRate, successRate,
    p50Latency, p95Latency,
  }],
}
```

Real rows derive errors from HTTP status (`status >= 400`). Success means the
complement of that transport-level error classification: HTTP 100–399
requests count as successful. It is not an application-business success claim.
A legacy `errors` field is ignored for real rows. For `source: "synthetic"` only, the
legacy field is retained as fixture compatibility: those requests are removed
from the row's status count and represented as status 500. Synthetic errors
must not exceed the row count. `successRate` is `(requests - errors) /
requests * 100`; it is `null` when the denominator is zero, never an invented
100%.

Percentiles use histogram bucket upper-bound estimates. A percentile is `null`
for an empty report, counter-only data, histograms with no shared finite bound,
or a quantile that falls into an unbounded overflow bucket. Histograms are
merged across bounds shared by every positive-count row; when layouts differ,
only the compatible-bound intersection is used. This does not invent a finite
latency when there is no compatible boundary or the quantile is unbounded.
Latencies are milliseconds (the ingestion adapter converts seconds to
milliseconds).

For the deterministic fixture:

```js
buildApiMetrics([
  {path:'/payments', status:200, count:10,
   buckets:[{bound:100,count:5},{bound:250,count:4},{bound:null,count:1}]},
  {path:'/payments', status:503, count:2,
   buckets:[{bound:100,count:0},{bound:250,count:1},{bound:null,count:1}]},
])
```

returns 12 API requests, a 16.666666666666668% error rate, an
83.33333333333333% success rate, status counts of 10 for 200 and 2 for 503,
and endpoint `/payments` with the same request and error totals. Its p50 is 250 ms and its p95 is `null` because the requested
quantile is in the unbounded bucket. Empty input returns zero requests and
error rate, a null success rate and percentiles, and empty arrays.

These results are deterministic transformations of supplied rows. Synthetic
rows are fixtures, daily rollup rows are collected API observations, and no
result from this module is persisted by the module itself.
