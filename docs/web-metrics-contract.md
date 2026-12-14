# Web metrics transformation contract

`buildWebMetrics({stats, pageviews, pages, referrers, countries, devices, browsers}, {hourly})` is the application-logic boundary for authenticated Umami website metrics. It accepts one Umami statistics response plus the five metric-dimension responses and returns the data object consumed by the existing server adapter.

The function accepts a statistics object, the existing Umami `[{...}]` response form, or an object containing a `"0"` statistics object. Each statistic may be a number or a numeric SQL string, and may be wrapped as `{value: ...}`. Count fields (`pageviews`, `visitors`, `visits`, `bounces`) and all breakdown/series counts must be finite, non-negative safe integers. `totaltime` is finite and non-negative. Booleans, empty strings, missing values, malformed rows, malformed arrays, invalid dates, and `bounces > visits` are errors. Empty dimension arrays and a measured all-zero report are valid.

For example, the deterministic fixture `{pageviews:12, visitors:8, visits:5, bounces:2, totaltime:100}`, series `{x:"2026-12-03",y:12}`, paths `/accounts/123` and `/accounts/456` with counts `4` and `6`, referrers `https://example.org`, `(direct)`, and an empty label with counts `4`, `1`, and `1`, countries `ng`, empty, and `Nigeria` with counts `3`, `1`, and `2`, plus `Mobile`/long-device and `Chrome`/email-browser rows, produces this exact result:

```json
{
  "pageviews": 12,
  "visitors": 8,
  "visits": 5,
  "bounces": 2,
  "totalDuration": 100,
  "bounceRate": 40,
  "avgDuration": 20,
  "pages": [{"path":"/accounts/:id","views":10}],
  "referrers": [{"name":"example.org","events":4},{"name":"Direct","events":2}],
  "countries": [{"name":"NG","events":3},{"name":"Other","events":3}],
  "devices": [{"name":"Mobile","events":2},{"name":"Other","events":1}],
  "browsers": [{"name":"Chrome","events":2},{"name":"Other","events":1}],
  "series": [{"date":"2026-12-03","web":12}]
}
```

`visits` is the Umami period session count; the overview exposes it as
`web.sessions` in session units. `bounceRate` is `bounces / visits * 100` and
`avgDuration` is `totaltime / visits`; both are zero when visits are zero.
Umami reports `totaltime`, `totalDuration`, and `avgDuration` in seconds. Paths
are normalized with the shared `normalizePath` privacy rules. Referrers retain
only a safe HTTP(S) hostname (or `Direct`); countries are two-letter uppercase
codes or `Other`; devices and browsers use the existing short-label sanitizer.
Series dates are UTC-shaped daily dates, or `YYYY-MM-DDTHH` when `hourly` is
true. Synthetic dashboard fixtures do not invent a session count when no
explicit session observation exists; that overview field remains null.

The Umami adapter owns transport and authentication. It calls this pure function after collecting all responses. Any upstream request failure or transformation error returns the existing unavailable result: `{status:"unavailable", data:null}`. A successful response containing measured zeroes remains `{status:"connected", data:<zero-valued result>}`.

The test fixture above is deterministic mock validation of transformation behavior. It does not prove that a live browser is collecting events, and it does not persist any metrics. Real collection requires a configured/authenticated Umami instance; persistence remains a separate rollup/storage boundary.

Breakdowns and normalized page paths sort by descending count, then by lexical
label/path order for ties. Provider ordering does not change equal-count results.
