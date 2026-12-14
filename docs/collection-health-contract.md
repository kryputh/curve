# Collection health contract

`buildCollectionHealth(overview, {now})` is a pure transformation of an
already calculated project overview. `GET /api/projects/:id/collection-health`
uses the existing project authorization and overview period selection, then
returns this result. It does not query a new source, change storage, or score
trust.

The result includes:

```js
{
  evaluatedAt,
  period: {start, end, days},
  sourceAvailability: {
    web: {state, measured, hasReportedData, synthetic, counts: {pageviews}},
    api: {state, measured, hasReportedData, synthetic, counts: {apiRequests}},
  },
  counts: {pageviews, apiRequests, acceptedEvents},
  observedTraffic: {observedDays, periodDays, observedDayShare, scope},
  exclusions: {
    duplicate: {count, scope:'lifetime'},
    invalid: {count, scope:'lifetime'},
    bot: {count:null, scope:'not-imported'},
    total: {count, scope:'lifetime'},
    accepted: {count, scope:'selected-period'},
    qualityScope,
  },
  freshness: {lastEventAt, lastEventAtScope, webLastEventAt, overall:'unknown'},
  warnings: [{code, message}],
  limitations: [{code, message}],
}
```

Web states are `synthetic`, `connected`, `not-configured`, or `unavailable`;
API states are `synthetic`, `connected`, or `awaiting-data`. Connected zero is
a measured zero. Synthetic is explicitly flagged and reported via
`hasReportedData`, but `measured` is reserved for actual connected
measurements. Not-configured, unavailable, and awaiting-data sources expose
`null` source counts rather than fabricated zeroes; a mixed-source accepted
count is also `null` when either source is unknown. Bot filtering is not
imported, so its exclusion count is `null`, not a measured zero. Excluded
totals are lifetime-scoped quality counters; accepted counts are selected
period values only when both sources report data.

`observedDays` counts selected UTC calendar days whose series has positive
pageviews or API requests. `observedDayShare` is traffic-day proportion only;
it is not a coverage percentage, confidence score, or completeness claim.
Duplicate and invalid counts are lifetime quality counters, while accepted and
web-gate diagnostics (when present in the overview) are selected-period
values. `quality.lastEventAt` is limited to recent selected observations;
web-specific last-event freshness remains unknown. The result never labels the
whole collection up or down from a missing timestamp or a historical period.
