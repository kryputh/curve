# Detailed page results

## Preferred pinned PostgreSQL measurement path (feature #20)

When the existing optional `UMAMI_DATABASE_URL` is configured in service mode,
`GET /api/projects/:id/web-pages` prefers the bounded read-only page-performance
adapter. The legacy expanded-API path described below is used only when this
source is absent. A configured source failure never silently falls back to
older partial data: it returns generic HTTP 503 `unavailable`, pages `[]`,
total null. Synthetic projects remain synthetic. Layout/local-demo do not
inherit this source; no-login development never inherits its production
environment configuration. Test adapters may be explicitly injected outside
layout/local-demo. Injected adapters remain caller-owned.

`createWebPagePerformanceSource({query, now})` and pure
`buildWebPagePerformance(rows, query, metadata, diagnostics)` are independently
callable. The existing read-only executor is reused: fixed parameterized SQL,
maximum two pool connections, five-second acquisition/query/statement bounds,
`BEGIN READ ONLY`, rollback/release and explicit application shutdown. No
schema, migration, provisioning or persistent identifiers are added.

The adapter captures `asOf` once, computes
`observedThrough=min(endExclusive,asOf)`, and uses that same bound for all event
reads and maturity calculations. Requested period fields retain `start` and
`end` and add `endExclusive`; `coverage.asOf`/`observedThrough` disclose the
actual source cutoff. Historical windows use their exclusive end; current
windows use the captured clock. A future/unobserved source window is an error,
never measured zero. Normal API future dates are rejected by the existing
strict UTC query validation.

Views count actual source event-type-1 pageviews. Visitors count distinct
anonymous source `session_id` values per source path/window, and visits count
distinct source `visit_id` values. This measures source estimates, not people;
daily privacy salt identities are not stitched across days. Raw path aggregates
are privacy normalized **inside** the source adapter, which returns only safe
paths and aggregate counts. Already canonical Curve-gate paths retain exact
SQL distinct unions. Distinct external/raw paths collapsing to one normalized
path sum views but withhold visitor/visit unions with the existing collision
reason. SQL source rows are capped at 1000 paths plus one diagnostic row, with
an extra probe; overflow fails closed rather than claiming subset completeness.
Repeated raw path rows, malformed counts and unsafe integer sums also fail.

The explicitly defined bounce metric is a **single-page observed source
landing-visit cohort**. For source visit IDs with a pageview in the reporting
window, SQL reads all retained pageviews for that website/visit before
`observedThrough`, with no path filter applied before constructing visits.
The earliest retained pageview must be inside the reporting window. If its
earliest timestamp ties across different raw paths, landing attribution is
ambiguous and excluded. Visits whose first retained pageview predates the
window are left censored; their in-window pageviews still count. Global
`coverage.leftCensoredVisits` and `ambiguousLandingVisits` report exclusions.

A landing visit is considered mature only when its last observed pageview is
at least 30 minutes before `observedThrough`. The bounce numerator is mature
landing visits having exactly one retained source pageview; its denominator is
all mature landing visits for that landing page. Per-page `bounce` exposes
`landingVisits`, `matureLandingVisits`, `singlePageVisits`,
`rightCensoredVisits`, `maturityMinutes:30`, and `provisional:true`.
`bounceRate=singlePageVisits/matureLandingVisits*100`; no mature denominator
means null. This is an explicit inactivity heuristic, **not completed visits**
or a path-filtered session statistic. Source retention, missing history, late
arrivals and daily source identifiers can change these provisional cohorts.
Landing cohorts are mutually exclusive by source visit, so their counts may
be summed when privacy normalization merges raw landing paths; ambiguous
ties remain excluded even if their paths would normalize together.

Average duration is **actually reported finalized visible exposure time**,
never an inter-page/session event gap. New integration snippets replace the
old third SDK tag with a separate integrity-hashed SDK2 asset. The original
gate helper, pinned Umami tracker and SDK1 bytes/hash routes stay unchanged
and served. Replace the old third tag; do not run both SDK versions. An
existing SDK global prevents duplicate loading; whichever version loads first
owns collection. Old snippets continue pageviews/scroll but cannot supply
duration. No owner UI integration is added.

SDK2 captures elapsed `performance.now()` time from visible route exposure
start to first hidden state, pagehide or pathname exit, **before** awaiting any
network request. Wall-clock jumps do not affect it. Hidden initial documents
start timing when first visible; later hidden time and reactivation of an
already finalized route do not contribute. Foreground idle time counts;
`activeVisibleMs` does not imply observed attention or interaction. A failed or
unavailable performance clock falls back to the old scroll-only schema rather
than inventing zero. Async failures, bounded keepalive challenge readiness,
five-second aborts, opt-outs, rate/privacy gate, coarse IP, daily salt and
approved coarse language/screen behavior remain as documented for feature #22.

The sole SDK2 snapshot is reserved event `curve_exposure_v2`, with exactly
`data:{depth:0|25|50|75|100,activeVisibleMs:<integer 0..86400000>}`. No arbitrary
properties, user identifiers, search queries, form values or precise timestamps
are accepted. Both values are atomic in one finalized snapshot; SDK2 does not
also emit SDK1. The behaviour source accepts valid v1/v2 snapshots for scroll,
with exact property count/type/enum validation and no duplicate contribution.

For duration, zero is a valid measured sample. Values capped at 86,400,000 ms
are right censored and excluded from the mean, never treated as exact 24 hours.
Missing/duplicate/wrong-type/extra properties, invalid depth or duration, and
upstream partially written v2 properties are invalid. Old v1 snapshots are
excluded legacy samples. Per-page `duration` discloses `reportedExposures`,
`sampleCount`, `totalActiveVisibleMs`, `excludedCapped`, `excludedInvalid`,
`excludedLegacy`, `provisional:true` and `allVisitsMeasured:false`.
`avgDuration=totalActiveVisibleMs/sampleCount/1000` seconds. Raw-path merges
sum sample counts and milliseconds before division, never averages of means.
Any invalid v2 sample withholds the public mean while preserving the separate
valid sample totals; no valid sample also means null. Mixed valid and
old/capped samples can report only the explicitly named valid-sample mean.
Snapshot-only paths retain **zero actual pageviews**; exposure snapshots do not
manufacture pageviews, visitors or visits.

Open exposures, delivery loss, old snippets and first-hidden finalization mean
instrumentation coverage is unknown. `coverage.completePagePerformance:false`
is therefore deliberate, even when the scoped feature contract is verified.
The owner UI must label duration as a reported visible-exposure sample and
bounce as the provisional landing cohort when integrating these fields.

The same existing search/sort/paging controls apply after safe normalization
and grouping: literal case-insensitive search, null-last sort in both
directions, lexical path ties, and then API pagination. `units.avgDuration`
is seconds; source `activeVisibleMs` is milliseconds; bounce is percent.
`sourceEngineVerified:false` distinguishes primary-schema fixture verification
from actually running Umami. The pinned schema/property write references are
in [the behaviour contract](web-behaviour-contract.md).

Inspectable preferred-source example: one mature single-page `/docs` source
visit plus an SDK2 snapshot `{depth:25,activeVisibleMs:1500}` yields one view,
one estimated visitor, one source visit, a provisional bounce rate of 100%,
and average reported visible exposure 1.5 seconds with sampleCount 1. A zero-ms
snapshot produces measured duration 0; only old/capped/missing snapshots
produce duration null. Tests exercise SDK2 VM execution through the actual
privacy gate, an isolated pinned-schema relational collector fixture, the SQL
adapter and scoped API. This is not live Umami/customer/hosted collection.

## Legacy expanded-API fallback (partial source capability)

`GET /api/projects/:id/web-pages` is a read-only project resource. Existing
authentication and project access apply, including viewer access. Foreign
projects return 404; unauthenticated requests return 401. This adds no UI,
database, provisioning or credentials to client responses. The following
paragraphs describe the preserved legacy fallback, not the preferred source.

## Inputs and errors

Controls: `days` (1, 7, 30, 90, 365, 731; default 30), or ordered UTC calendar
`from`/`to` (maximum 731 days, no future dates); `limit` 1–50 (default 25),
`offset` 0–100000 (default 0), `search` at most 120 characters, `sort` one of
`path`, `views`, `visitors`, `visits`, `bounceRate`, `avgDuration`, and
`direction` `asc` or `desc` (default views descending). Duplicate/array controls,
unknown fields and invalid scalar/date/range values return 400 before collection.
Search is case insensitive, literal, and applied only to privacy-normalized paths.

Pure `parseWebPageQuery` and `buildWebPages` are callable without UI, storage,
network or app startup. Invalid upstream rows throw inside the pure builder;
the server adapter converts that failure into an unavailable response.

## Results and measurement limitations

Every response includes `projectId`, exact UTC `period.start`/`period.end`,
`sourceStatus`, `pages`, filter/sort/paging and coverage metadata.

Each connected page contains `path`, `name` (same safe path; titles are not
collected), `views`, `visitors`, `visits`, `bounceRate`, `avgDuration` and
per-field `unavailable` reasons. Views are exact safe integer pageview counts;
visitors are source estimates of distinct anonymous session IDs, not verified
people. Visits count distinct visit IDs. Wrapped `{value: number|string}` and
integer strings are accepted; missing, negative, fractional or overflowing
counts and repeated raw source paths fail rather than becoming zero.

Path normalization uses the existing privacy function: query/fragment stripping,
identifier/address/hash redaction and bounded safe labels. When distinct source
paths collide, only views are summed. Visitors and visits become null with
`normalized-path-collision-unique-union-unavailable`; summing distinct counts
would double count overlapping visitors. No raw paths, query strings or titles
are retained in the result.

**Bounce and page duration remain unavailable in the pinned source.** Both
fields are null, even if its expanded response contains zeros. Reasons are
`pinned-source-does-not-measure-page-bounces` and
`pinned-source-does-not-measure-page-duration`. Declared future result units are
percent and seconds; no measured value or substitute session span is claimed.
`coverage.completePagePerformance` is false for this legacy fallback.

Pinned primary source, Umami v3.5.0 commit
`d3c62a805beda8643cb468924dda38617fb4c286`:

- [Expanded route](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/app/api/websites/%5BwebsiteId%5D/metrics/expanded/route.ts#L16-L52)
  accepts path type, timestamps, limit and offset and delegates to expanded page queries.
- [Expanded SQL](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/queries/sql/pageviews/getPageviewExpandedMetrics.ts#L91-L121)
  counts visitors and visits, but hardcodes bounces and total time as zero.
  Its ClickHouse branch does the same at lines 176–205.
- [Statistics SQL](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/queries/sql/getWebsiteStats.ts#L87-L116)
  applies a path filter before grouping events by visit. Its duration spans the
  first and last selected-path events; that is not measured time on page.
  Curve does not issue per-page fanout calls or relabel this span.

## Bounded fetching, ordering and availability

The real adapter reuses server-side Umami login caching and one 401 recovery.
It issues one expanded metrics request with `type=path`, exact period timestamps,
`limit=1001`, `offset=0`. The extra row detects truncation; at most 1000 rows
are processed, with no further pagination/fanout. Source responses larger than
requested fail validation. Existing 5-second request timeouts apply.

All loaded paths are normalized, searched and sorted before API pagination.
Nulls sort last in either direction; equal values use lexical normalized path
ties. Under the cap, `total` is the complete matching group count. Above it,
`total` is null; `selectedTotal` counts only loaded matching groups;
`coverage.truncated` is true; scope and orderingScope both say
`bounded-source-subset`. `nextOffset` pages within this selected set only.
Source order is Umami's visitor/visit ordering; a subset sort cannot identify
global highest-view pages, and no global completeness claim is made.
Every truncated-source row labels views with
`measurementScope.views: selected-source-contribution-lower-bound`. Omitted
raw paths could collapse to an included normalized path; all included visitors
and visits therefore become null with
`truncated-source-unique-union-unavailable`, even if only one included raw path
contributes to that group. Complete-source rows label views
`complete-normalized-path`.

Measured empty source: HTTP 200, connected, pages `[]`, total 0. Missing
configuration/property: HTTP 200, not-configured, total null. Demo/synthetic
project: HTTP 200, synthetic, no fabricated detail, total null. Failed,
unsupported or malformed upstream source: HTTP 503, unavailable, pages `[]`,
total null. Unavailable responses never imply zero usage. Source credentials,
tokens, response bodies and failure internals are omitted.

## Inspectable fixture example

`buildWebPages([{name:'/home',pageviews:'12',visitors:'4',visits:'5',bounces:0,totaltime:0}])`
returns one page: `/home`, 12 views, 4 visitor estimates, 5 visits, null bounce
rate and null average duration with the pinned-source reasons above. Inputs
`/accounts/123` (8 views, 4 visitors) and `/accounts/456` (10 views, 5 visitors)
instead return `/accounts/:id`, 18 views and null visitors/visits.

`tests/web-pages.test.mjs` uses deterministic responses through the real Umami
HTTP adapter and the existing actual app. This proves transformation, bounded
transport and scoped route behavior with fixtures. It does not prove new live
collection, customer usage, persistent analytics or completed page bounce/time
measurement. No database is required by this feature's calculation; the app
route fixture uses its existing temporary test adapter only for project access.
