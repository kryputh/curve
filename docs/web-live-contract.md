# Recently active visitor and country aggregates

`GET /api/projects/:id/web-live` returns an on-demand aggregate snapshot for an
authenticated project. Viewers can read; foreign projects return 404 and missing
authentication returns 401. The fixed window is five minutes. No query fields
are supported: unknown, duplicate or array controls return 400 before source reads.

This supplies real source-backed aggregates for the live-presence/geography
feed. It does not expose individual visitor records, IPs, session IDs, exact
coordinates, movement or instantaneous online status. No UI or polling loop is
created. Clients may refresh on demand; recommendedRefreshSeconds is 10.

## Pinned source semantics

Source contract: required PostgreSQL Umami v3.5.0 commit
`d3c62a805beda8643cb468924dda38617fb4c286`. The API does not inspect or attest
the configured host's engine (`measurement.sourceEngineVerified:false`).

- [Active route, lines 20–22](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/app/api/websites/%5BwebsiteId%5D/active/route.ts#L20-L22)
  returns `getActiveVisitors` directly, an object with `visitors`, not an array
  of identities.
- [getActiveVisitors, lines 18–31](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/queries/sql/getActiveVisitors.ts#L18-L31)
  counts distinct session IDs from events since the upstream clock minus five
  minutes. There is no event-type exclusion or upper timestamp bound. An active
  estimate is recently active anonymous sessions, not instantaneous presence.
- [Country session metrics, lines 45–62](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/queries/sql/sessions/getSessionMetrics.ts#L45-L62)
  groups distinct session IDs by country in the requested startAt/endAt bounds,
  excluding custom/performance events and blank country labels.
- [Session schema, lines 49–76](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/prisma/schema.prisma#L49-L76)
  stores one country per session ID. [Session insertion, lines 22–50](https://github.com/umami-software/umami/blob/d3c62a805beda8643cb468924dda38617fb4c286/src/queries/sql/sessions/createSession.ts#L22-L50)
  ignores duplicate session IDs; disjoint country groups can therefore be safely
  summed within the pinned PostgreSQL contract, including normalized Other labels.

The active and country reads have different event scopes and clocks. They are
independent snapshots and can drift during collection. Counts are never forced
to match and no country percentages are derived from the separate active value.

## Result and availability contract

`buildWebLive` is independent of transport, UI and persistence. It accepts active
and country source responses, injected `now` and completedAt clocks, and
independent source states. Malformed data invalidates only its own component;
a valid other component survives with top-level sourceStatus partial.

Every result contains projectId (route), asOf, intervalSec=300, requested Curve
window start/end, active, countries, freshness, measurement and limitations.
The country query uses these exact captured Curve clock bounds. Active window
metadata instead states upstream-at-query-time, unknown exact start/end and
upperBoundEnforced:false. Curve's requested bounds are not claimed as exact
active SQL bounds.

Active has status and `visitors`: a nonnegative safe integer or null. Count
strings and value wrappers are checked exactly; missing, fractional, negative
or overflowing values invalidate that component. Country rows contain only
recognized ISO alpha-2 labels (uppercase) or Other and anonymous-session visitor
estimates. Unknown strings are never echoed. Counts merge safely with overflow
checks; repeated raw labels fail rather than double count.

Country metadata includes knownCountryVisitors, selectedSourceVisitors,
totalCountries and coverage. These are the selected known-country distribution,
not total project people. Blank countries are absent from the source query.
Full source responses with no rows produce a measured known-country count of 0;
missing or failed responses produce null, never a fake empty audience.

| Condition | HTTP / sourceStatus | Result |
|---|---|---|
| Both sources valid | 200 connected | Measured active and known-country estimates, including actual zero. |
| One source unavailable/malformed | 200 partial | Valid component preserved; failed component null with explicit status. |
| Both unavailable/malformed | 503 unavailable | Both components unknown/null. |
| Missing config/property | 200 not-configured | Both components unknown/null. |
| Demo project | 200 synthetic | No collected live dimensions or fabricated detail. |
| Country read capped | 200 partial | Active survives; country full counts null with observed lower bounds. |

`freshness` records readStartedAt/readCompletedAt and cache:none. These are
request timestamps, not last event or independently verified collection times.
lastEventAt and upstreamIngestionLagSeconds remain null. No stale cache,
freshness score, trust score, cache timer or background polling is introduced.

## Resource and privacy bounds

The adapter reuses existing server authentication, login caching, one 401 retry
and 5-second request timeouts. It performs exactly two independent source reads:
`/active` and `/metrics?type=country&startAt=...&endAt=...&limit=1001&offset=0`.
At most 1000 country source rows enter the pure builder; the extra row detects
truncation, and responses above the requested cap are rejected. No pagination
or fanout follows. Only aggregate country labels/counts are returned.

On truncation every country row's complete `visitors` becomes null;
`observedVisitors` retains the loaded lower-bound contribution, since omitted
source labels may normalize into the same group. knownCountryVisitors and
totalCountries are null, coverage.truncated is true, and orderingScope is
bounded-source-subset. The active estimate retains its independent availability.
Credentials, session IDs, user agent, IPs, precise locations, raw unknown
labels, source response bodies and error internals are never exposed or stored.

## Inspectable fixture and verification boundary

At Curve asOf 12:00 UTC, `{visitors:'7'}` plus country rows NG:6 and US:4
produces active=7 and knownCountryVisitors=10 for the requested 11:55–12:00
country window. That difference is valid: snapshots, clocks and event scopes
differ. Zero active plus an empty valid country response produces measured zero;
a country outage instead preserves active=7 and returns partial/null countries.

Tests exercise pure count/window/privacy/failure rules, the real authenticated
Umami HTTP adapter with deterministic source fixtures, and the actual app route
with viewer/foreign isolation. No database is needed by this calculation; app
tests use existing temporary storage for access only. These checks verify logic
and transport with fixtures, not newly collected live customer traffic,
instantaneous presence, source freshness or production availability.
