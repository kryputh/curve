# Measurement availability contract

`applyMeasurementAvailability(overview)` is the immutable result boundary
between source adapters and report consumers. It validates the existing
`sourceStatus` values and returns a new overview; it does not alter the input.

`connected` and `synthetic` are reported sources. Their measured zeros remain
numeric zero. `not-configured` and `unavailable` web sources, and
`awaiting-data` API sources, are unknown rather than zero.

For an unknown web source, `metrics.pageviews`, `metrics.visitors`,
`metrics.bounceRate`, `metrics.avgDuration`, the corresponding `web` values,
the web source event count, and each daily/hourly `web` value are `null`. For
an unknown API source, `metrics.apiRequests`, `metrics.errorRate`,
`metrics.p50Latency`, `metrics.p95Latency`, the API source event count, and
each daily/hourly `api` value are `null`. `acceptedEvents` and
`quality.accepted` are `null` unless both sources are reported. Active/coverage
day counts and lifetime duplicate/invalid exclusions remain numeric because
they describe observed or persisted counters, not source completeness.

Bot counts are not imported and are always `null` with an explicit
`not-imported` scope in collection health. Invalid negative, non-finite, or
unsafe counts are still rejected before an unknown value is propagated.

`web.sessions` is a period-scoped Umami session count (`visits`), not a sum of
visitor-days. It is numeric for connected sources, including a measured zero;
it is null for unavailable sources and for current synthetic fixtures because
those fixtures do not contain an explicit session observation. No synthetic
session estimate is derived from pageviews or visitors.

The existing two-entry `sources` array is positional: entry zero is the web
source and entry one is the API source. Unknown source event counts are null.
Evidence builders apply the same transform before validation, so direct pure
callers cannot export legacy zero placeholders with an unknown source. CSV
keeps its existing header and CRLF format, emitting an empty field for a null
daily web/API value rather than the literal string `null`.

This is a result-contract clarification, not evidence of collection. A
synthetic report remains explicitly synthetic, and a connected zero remains a
measured zero.


Hourly slots strictly after the requested period end remain present for the
24-hour layout but contain null counts. They are unmeasured future time, not
zero traffic. A reported zero within the elapsed or completed period remains
zero; malformed negative counts are rejected even in future slots.
