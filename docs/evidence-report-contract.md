# Evidence report and CSV contract

`buildEvidenceReport(overview, {generatedAt})` and
`buildMetricsCsv(overview)` are pure application-logic functions. They accept
already calculated overview data and do not query storage, collect traffic, or
depend on the UI.

The evidence builder requires an explicit clock value (`Date` or a valid date
string) so callers can make generated dates deterministic. It returns the
existing JSON shape and digest:

```js
{
  schemaVersion: 'curve-evidence/1',
  generatedAt,
  project, period, metrics, statusCodes, quality, web,
  methodology, sourceStatus, limitations,
  digest,
}
```

The digest is SHA-256 over the same report object without `digest`, using
Curve's canonical JSON representation. The output is safe to JSON-round-trip:
optional project fields are omitted rather than emitted as `undefined`.
Project output is an allowlist of `id`, `name`, `domain`, `network`, `isDemo`,
`createdAt`, optional `umamiWebsiteId`, and optional `enrollment`. Fields such
as `owner_id`, `key_hash`, raw records, recent events, endpoints and pages are
never exported. The fixed limitations explicitly state that integrity is not
proof of genuine users and that synthetic fixtures do not constitute an SCF
endorsement.

`web.sessions` is the period-scoped Umami session count in session units. It is
numeric for connected sources, null for unknown sources, and null for current
synthetic fixtures without an explicit session observation. It is not derived
from pageviews or visitor-days. This additive `web` field remains compatible
with schema version `curve-evidence/1`.

Periods must have valid, ordered `start` and `end` dates. Counts are finite
non-negative safe integers when measured; source-dependent pageviews, visitors,
API requests, accepted events, rates and duration may be `null` when the
corresponding source is unavailable or awaiting data. Null p50/p95 values
remain null. Bot counts remain null because they are not imported. Status codes
are unique integers from 100 through 599. The builder applies the shared
availability transform before validation, so an unavailable source cannot be
exported as a legacy numeric zero. Invalid input throws an error prefixed
`Invalid evidence input:`; no partial report is produced.

`buildMetricsCsv` returns the existing daily export with the exact header
`date,pageviews,api_requests`, CRLF separators, and the existing final CRLF
trailer. Series dates are validated UTC calendar dates inside the report
period; duplicate dates, malformed/injection-prone dates and invalid counts
are rejected. Valid rows are emitted in ascending date order. Null web/API
series values are empty CSV fields (never the literal `null` or fabricated
zero). Empty series preserves the existing header-plus-CRLF output.

These are deterministic transformations of supplied overview results. The
overview may contain collected or synthetic observations, but this boundary
does not claim that either source represents genuine users or persist any new
data.
