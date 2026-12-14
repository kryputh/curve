# Per-endpoint 24-hour observation history

`GET /api/projects/:id/endpoint-history?path=/orders/:id` returns 48 half-hour
intervals from retained, deduplicated API telemetry. Existing authenticated
project reads apply: viewer allowed, foreign project 404, no session 401.
This supplies the existing UI's 48-bar history data without modifying that UI.

## Query and time boundaries

- Required `path`: the exact canonical privacy-minimized endpoint path, at most
  1023 characters. Raw identifiers, queries, URLs and noncanonical paths fail 400.
- Optional `service`: existing safe service selector or `:unattributed`.
- Optional `method`: existing canonical method selector (case normalized) or
  `:unattributed`; omission selects all methods.
- Optional `day=YYYY-MM-DD`: one exact UTC calendar day, including a future day
  whose intervals all report future/unknown. Default is rolling preceding 24
  hours ending at one captured `asOf` timestamp, matching “Last 24 hours.”
- Optional `latencyThresholdMs`: existing policy range greater than zero and
  at most 60000, default 500.

Unknown fields, duplicate/array values, malformed dates or selectors return
400 before reading raw telemetry. `from`, `to` and general analytics `days`
controls are not part of this dedicated exact-24-hour contract.

The response identifies `period.mode` (`rolling-24h` or `utc-day`), start,
end, `endExclusive:true`, and `asOf`. Each slot has explicit start/end half-open
bounds: start is included, end belongs to the next slot; a point exactly at the
window's end is excluded. Rolling slot boundaries follow the captured clock,
so they need not fall on calendar half-hours. Calendar-day slots do.

## Measurements and states

Pure `parseEndpointHistoryQuery` and `buildEndpointHistory` accept an injected
clock and do not require UI, persistence or a server. The builder accepts API
observation rows, validates counts and histograms with existing `buildApiMetrics`,
normalizes legacy unknown service/method dimensions as the retained rollup
migration does, and selects the exact path/dimensions/window.

Each observed slot reports request, HTTP 400–599 error, and success counts;
error/success rates in percent; merged p95 histogram upper-bound estimate in
milliseconds; and `health` under the existing observed policy. Counters,
incompatible boundaries and unbounded percentile results return null latency.
Percentiles are calculated from merged histograms, never averaged percentiles.
Positive error counts take precedence over latency warnings. “Healthy” means
only the selected observed error/latency policy, never uptime or an SLA.

Slot states:

| State | Meaning |
|---|---|
| observed | At least one retained selected observation exists; exact observed summary counts are returned, including a real zero-count point. |
| missing-observations | No selected point; counts/rates/p95 null and health unknown. |
| future | Slot begins at or after asOf; values null, even if input contains future observations. |
| outside-raw-retention | Entire slot precedes the retained raw horizon; values null. |
| partial-raw-retention | Slot overlaps the horizon; only observedContribution count lower bounds are returned, full-slot metrics null. |
| truncated | Source read cap reached; observedContribution count lower bounds only, rates/p95/full-slot counts null. |
| synthetic-unavailable | Demo project has no collected per-endpoint history. |
| unavailable | Source read or validation failed; HTTP 503 and unknown metrics. |

`partial` marks a slot crossing asOf; `observedThrough` reports its current
observed boundary. `retentionPartial` separately marks a retention intersection.
An elapsed slot with zero-count telemetry is distinguishable from a slot with
no telemetry. Points are assigned to their exporter observation timestamp;
delta summaries are not spread across inferred request times or intervals.

`summary.observedRequests` sums selected retained observations, or is null
when none exist; a selected zero-count point produces 0. `totalRequests` is
always null because collection completeness is not established by these raw
records. `rawCoverage.collectionCompleteness` explicitly says `not-established`.
`queryWindowFullyRetained` only means that the requested time bounds fall
within the retained elapsed horizon and the raw query was uncapped; it does
not establish successful or continuous collection.

## Source boundary and resource bounds

The actual route reads existing `records` with project scope first, API type,
exact path, timestamp bounds and requested service/method predicates. The
canonical database `ts` is used as observation time. Legacy unknown dimensions
remain unattributed; they are never assigned to a requested named service or
method. Raw data already uses existing replay deduplication; this endpoint
does not ingest or rebuild it.

The retention horizon matches the project's policy used by `expireMetrics` in
`server/rollups.mjs`: API raw records default to 192 hours (8 days); workspace
settings can select 30, 90, 365 or 730 fixed days. `rawCoverage.retentionHours`
reports the configured policy. The effective `retentionFloor` is the later of
that clock-derived cutoff and the persisted `knownHistoryFloor`; increasing
retention cannot backfill previously expired history. See
[workspace settings](workspace-settings-contract.md) for the policy and explicit
reduction confirmation contract. Daily aggregates retain totals longer but cannot reconstruct
half-hour history and are not used as a substitute. There is no data migration.

The source query reads at most 50001 rows, ordered by timestamp and record ID;
the extra row detects truncation, and at most 50000 rows reach the pure builder.
`rawCoverage.truncated` and sourceStatus `partial` disclose this case. No capped
or expired window claims complete counts, latency or healthy empty slots.
No additional source requests, pagination or unbounded raw reads occur.

Response filter and raw coverage expose selected dimensions and unknown
attribution observation counts. `sourceStatus` is connected for measured
selected points, awaiting-data for absent points, partial for a capped query,
synthetic for demo projects, and unavailable for source failure. No credentials,
arbitrary OTLP attributes, raw user identifiers or upstream error bodies are
returned.

## Example and verification boundary

Two valid selected `/pay` observations at 01:05 UTC containing 98 HTTP 200
requests and 2 HTTP 503 requests produce one 01:00–01:30 observed slot with
100 requests, 2 errors, 98 successes, 2% error rate, and an errors policy state.
Other empty slots remain unknown. Compatible latency buckets merge using
the existing percentile calculation, not sample UI bars or an average.

`tests/endpoint-history.test.mjs` verifies deterministic calculations and an
actual authenticated OTLP → existing temporary storage → scoped HTTP response
flow, including replay, dimensions and access checks. Legacy and malformed raw
rows are explicitly inserted test fixtures. This proves callable logic and
adapter behavior with controlled telemetry, not production traffic or measured
uptime. Existing endpoint regression tests run beside these tests. No hosted
database, Docker, frontend edits or additional collection service is required.
