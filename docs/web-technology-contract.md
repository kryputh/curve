# Operating system and screen-width results

`GET /api/projects/:id/web-technology` returns measured technology distributions
for the authenticated project. Viewers can read; foreign projects return 404;
missing authentication returns 401. Existing overview responses and UI are unchanged.

## Input and error contract

UTC period controls match existing analytics: `days` (1, 7, 30, 90, 365, 731;
default 30), or calendar `from`/`to` with at most 731 days and no future dates.
Optional `search` is a literal case-insensitive safe-label search, maximum
120 characters; `sort` is `name` or `visitors` (default visitors), `direction`
is asc/desc (default desc), `limit` 1–50 (default 25), `offset` 0–100000.
The same controls independently select each distribution. Search/sort happen
before paging. Unknown fields, arrays/duplicate controls, invalid dates, unsafe
ordering and bounds return 400 before source access.

`parseWebTechnologyQuery`, `screenWidth` and `buildWebTechnology` are pure
functions. They require no UI, persistence or network. Source failures, malformed
rows, duplicate raw dimension labels, unsafe counts and aggregate overflow
become unavailable results; no bad count is rounded or replaced with zero.

## Supported source and count semantics

This contract targets the repository's required pinned PostgreSQL Umami v3.5.0
commit `d3c62a805beda8643cb468924dda38617fb4c286`.
`measurement.sourceContract` states that assumption; `sourceEngineVerified:false`
explicitly says this API does not inspect or attest the configured host's engine.
Deployments must honor the pinned PostgreSQL contract for disjoint group sums.

- [SESSION_COLUMNS, lines 62–72](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/lib/constants.ts#L62-L72)
  explicitly supports `os` and `screen`.
- [Metrics route, lines 45–54](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/app/api/websites/%5BwebsiteId%5D/metrics/route.ts#L45-L54)
  sends both types to `getSessionMetrics` with limit/offset and selected dates.
- [Session metrics SQL, lines 45–62](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/queries/sql/sessions/getSessionMetrics.ts#L45-L62)
  counts distinct event session IDs grouped by the selected session dimension;
  custom/performance events and blank dimension strings are excluded.
- [Session schema, lines 49–76](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/prisma/schema.prisma#L49-L76)
  stores one OS/screen value per primary session ID; [createSession, lines 22–50](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/queries/sql/sessions/createSession.ts#L22-L50)
  inserts once and ignores duplicate session IDs. Separate source dimension
  groups are therefore disjoint within each distribution, allowing safe sums
  when aliasing OS names or grouping resolutions into width bins.
- [Tracker, lines 240–242 and 303–304](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/tracker/index.ts#L240-L242)
  uses window.screen width/height. These describe screen pixels in the browser's
  CSS coordinate system, not viewport size or physical device pixels.

The `visitors` field means distinct source anonymous-session ID estimates with
qualifying events in the requested period. It is neither visit ID count nor
verified people. Distributions can have different known-dimension totals:
missing/blank source OS or screen values are not measured by these queries.
No percentages, whole-project unique total or cross-dimension sum is fabricated.
`measurement.crossDimensionTotal` is null and `viewportMeasured` is false.

Connection correction for the owner-controlled UI: the existing screen panel's
viewport wording must be corrected when wiring these results; it is screen
width. Its Sessions label must identify source session-ID/visitor estimates,
not visit counts. This implementation does not modify UI wording or design.

## Result contract and privacy

Each response includes projectId, UTC period, sourceStatus, filter/sort,
`operatingSystems` and `screenWidths`. Each distribution has rows, total matching
groups, selectedTotal, knownDimensionVisitors, selectedSourceVisitors,
limit/offset/nextOffset, and source coverage metadata.

OS rows contain only a bounded known OS label and count. Known aliases
Android OS/Chrome OS/Mac OS/Sun OS become Android/ChromeOS/macOS/SunOS.
Unrecognized labels become Other; arbitrary strings and user-agent content are
never echoed. Source count strings and `{value: number|string}` wrappers are
validated as nonnegative exact safe integers. Duplicate source labels fail.

Screen source values must be strict `WIDTHxHEIGHT`, 0–99999 per axis (no
leading zeros). Zero on either axis means unknown screen dimensions, including
privacy/headless `0x0`; it is excluded from the four known width bins, without
discarding valid OS data. `observedUnknownScreenVisitors` records loaded unknown
counts, `unknownScreenVisitors` is null if capped, and exclusionReason is
`source-reported-zero-screen-dimensions`. No raw unknown resolution is returned.
Positive dimensions are reduced to four fixed width bins:

| Key | CSS screen width |
|---|---|
| below-768 | 1–767 |
| 768-1023 | 768–1023 |
| 1024-1439 | 1024–1439 |
| 1440-and-above | 1440+ |

Rows expose name/key and minWidth/maxWidth (null upper bound on the last bin),
not exact screen resolutions. Bins exist even with zero measured known-screen
sessions. No raw user agent, IP, session ID or exact screen resolution is
returned or newly persisted. Device/browser results remain in the existing
overview contract; this endpoint adds only the missing OS and screen widths.

## Bounds, truncation and availability

The adapter reuses existing server authentication, session caching, one 401
retry and 5-second timeouts. It issues exactly two independent metrics queries,
`type=os` and `type=screen`, with exact startAt/endAt, limit=1001, offset=0.
An extra source row detects truncation; each builder receives at most 1000
rows. No pagination/fanout follows. Responses exceeding the requested cap fail.

Per-distribution truncation is explicit. Complete visitor counts and total
matching groups become null. Every row's `visitors` becomes null because omitted
raw labels/resolutions could contribute to the normalized group; `observedVisitors`
retains the loaded count contribution as a lower bound. `measurementScope`
identifies selected-source-contribution-lower-bound, and orderingScope says
bounded-source-subset. selectedTotal/selectedSourceVisitors describe only the
loaded source groups; nextOffset paginates only this bounded set. Source ordering
is count-descending, but regrouped subset ordering cannot prove global ranks.

Connected empty source returns HTTP 200, knownDimensionVisitors=0, empty OS rows
and four zero known-screen bins. Missing property/configuration returns HTTP 200,
not-configured, empty rows and null totals. Demo projects return synthetic with
no invented dimensions. Failed or malformed source returns HTTP 503 unavailable,
empty rows and null totals. No token, credential, upstream body or failure detail
is returned. Connected describes source reachability, not collection completeness.

## Inspectable example and verification boundary

OS input `Windows 10:10, Mac OS:6, Android OS:4` returns measured Windows 10:10,
macOS:6, Android:4. Screen input `1920x1080:10, 1366x768:6, 390x844:4` returns
1440+:10, 1024–1439:6, below-768:4 and 768–1023:0. Each distribution has 20
known-dimension anonymous-session estimates; adding them to 40 visitors is wrong.

Focused tests use deterministic transformations, the real HTTP Umami adapter
with mocked source responses, and the actual authenticated app/access middleware.
They verify source contract, scope, parsing, zero/unknown/capped states and
viewer/foreign isolation. No database is needed for the calculation; app tests
use existing temporary storage only for project access. This is fixture-backed
logic/transport evidence, not new live collection or production traffic.
