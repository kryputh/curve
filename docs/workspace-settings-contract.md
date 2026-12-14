# Operational settings for the current project workspace

Feature #28 treats the existing master project workspace as the current
project's workspace. There is no separate workspace hierarchy, new identity
system or frontend implementation. Settings are stored on `projects`; logic is
callable through `buildWorkspaceSettings`, `validateWorkspaceSettingsPatch` and
`rawRetentionPolicy`, with existing HTTP/storage adapters around it.

## Read and update contract

- `GET /api/projects/:id/workspace-settings`: any current project read role.
- `PATCH /api/projects/:id/workspace-settings`: owner, project admin or operator.
  Editors and viewers receive 403; foreign/missing projects receive 404.

Existing identity/access behavior applies, including no-login development
mode. Both routes reject all query parameters and return `Cache-Control:
no-store`. Writes resolve the current actor and permissions again under a
project row lock. They are sparse, strict JSON updates; omitted fields retain
their values. Unknown fields and coerced booleans/numbers are rejected.

Example read (timestamps are deterministic illustrative fixtures):

```json
{
  "projectId": "example-project",
  "scope": "current-project-workspace",
  "version": 1,
  "name": "Workspace",
  "timeZone": "UTC",
  "retention": "8 days",
  "alerts": true,
  "excludeBots": true,
  "stripQueries": true,
  "retentionPolicy": {
    "rawMetricDays": 8,
    "rawAvailableFrom": "2026-11-26T12:00:00.000Z",
    "knownHistoryFloor": null,
    "rawScope": "api-raw-metrics-and-replay-diagnostics",
    "aggregateCalendarMonths": 24,
    "aggregateWindows": "UTC",
    "collectionCompleteness": "not-established"
  }
}
```

Example update:

```json
{
  "expectedVersion": 1,
  "name": "Team payments",
  "timeZone": "Africa/Lagos",
  "retention": "90 days",
  "alerts": false
}
```

Accepted fields and actual effects:

| Field | Validation and behavior |
| --- | --- |
| expectedVersion | Required JSON integer 1..2147483646 matching the current settings version. Each accepted update increments it. |
| name | Existing project-name validation: string, trimmed, nonempty, maximum 80 characters. Mirrors `projects.name`; ordinary project reads see the new name. |
| timeZone | Nonempty, bounded string accepted by the server's `Intl.DateTimeFormat` time-zone validation. Stored as its resolved zone. Display preference only: reporting windows, dates, daily rollups and endpoint-history bins remain UTC. |
| retention | Exact label: `8 days`, `30 days`, `90 days`, `1 year`, `2 years`. API raw/replay retention is respectively 8, 30, 90, **365**, **730 fixed 24-hour days**. |
| alerts | Boolean; uses the existing `notifications_enabled` source-publication setting. False suppresses future project/report notices; existing inbox/read state is retained and source operations still run. Re-enabling does not backfill missed notifications. |
| excludeBots, stripQueries | Compatibility inputs accept only `true`. Both remain mandatory existing collection safeguards; `false` is rejected with an explicit 400 instead of pretending that protection was disabled. |
| confirmRetentionReduction | Optional boolean alongside `retention`; true explicitly authorizes the raw deletion described below. It is never stored as a setting. |

UI connection must map the UI's workspace name to `name`, its timezone value to
**`timeZone`** (capital Z), retention label to `retention` and alerts toggle to
`alerts`. The persisted storage column is `display_timezone`. The UI must first
read the backend state/version. The old UI's 90-day local default is not the
backend's policy: existing and new backend projects default to **8 days**. Help
text must explain that this setting affects API raw summaries/replay diagnostics
only, while aggregate history uses 24 calendar months. This contract does not
authorize UI edits or claim that UI controls are already connected.

## Shared version and errors

Existing `PATCH /api/projects/:id` name updates and existing
`PATCH /api/projects/:id/notification-settings` updates increment the same
workspace settings version. This prevents a stale settings form from overwriting
their overlapping changes. Domain/network-only project changes do not increment
this version. Raw cleanup updates the history watermark without overwriting
settings and does not increment it. A 409 version conflict returns:

```json
{
  "error": "Workspace settings changed. Read the current settings and retry.",
  "reason": "version-conflict",
  "currentVersion": 2
}
```

Bad requests return 400 with `{ "error": "..." }`. Permission failures use the
existing 401/403/404 contracts. No client controls storage column names, raw
day counts, aggregate retention, version increments or history watermarks.

## Retention operation and explicit deletion confirmation

The previous default was 192 hours, now represented as 8 days. Eight remains
the minimum because raw records also enforce deduplication/replay admission
beyond the existing seven-day ingestion window. This feature does not widen
the ingestion admission window.

`expireMetrics` uses each non-demo project's current raw policy under that
project's row lock. Only `records` rows with `data.type === "api"` older than
the cutoff are removed. The periodic caller remains the existing runtime
cleanup mechanism; this feature adds no timer, startup prune or infrastructure.
Synthetic fixtures and raw web records keep their existing treatment. Daily
API aggregates and web quality still use the unchanged **24 calendar month**
cleanup cutoff; changing raw retention never invokes aggregate cleanup.

A shorter policy is calculated under the same lock as the settings write.
When existing raw API rows would be deleted, the unconfirmed PATCH returns 409
with concrete, current-project impact, for example:

```json
{
  "error": "Reducing raw retention would delete existing API raw records. Review the impact and confirm this reduction.",
  "reason": "retention-reduction-confirmation-required",
  "impact": {
    "projectId": "example-project",
    "scope": "api-raw-metrics-and-replay-diagnostics",
    "previousDays": 90,
    "nextDays": 8,
    "cutoff": "2026-11-26T12:00:00.000Z",
    "recordsToDelete": 7,
    "oldestRecord": "2026-11-04T12:00:00.000Z",
    "newestRecord": "2026-11-20T12:00:00.000Z",
    "aggregateRecordsDeleted": 0
  }
}
```

That response changes neither settings/version nor records. The caller can
review it and resubmit the same settings/version with
`confirmRetentionReduction: true`. Impact is recalculated against current data
under the lock. Confirmed policy update, raw prune and history-floor update are
one transaction; a storage failure rolls everything back. Successful reductions
include `retentionChange` with the impact and `deletedRecords`. A zero-impact
reduction succeeds without confirmation. Other projects, source bindings,
credentials, membership, ownership and daily aggregates are preserved.

## Historical availability floor

Raw policy and available history are distinct. `rawAvailableFrom` is the later
of the current policy cutoff and the persisted `knownHistoryFloor`. It is an
eligibility boundary, **not a promise that collection was complete after it**.

Raw pruning advances the watermark monotonically to its cutoff. On extension,
the old effective boundary is preserved as the watermark before the longer
policy is saved. This captures the previously reported boundary without pruning
anything on extension. For example, extending 8 to 90 days does not suddenly
claim that already expired 9..90-day history exists. As time passes, the longer
policy's cutoff eventually overtakes that floor. No record, interval or aggregate
is reconstructed from the new preference.

Endpoint-history SQL and pure interval logic both use the current project
policy plus this floor. `rawCoverage.retentionHours` reports the selected policy;
`retentionFloor` reports the effective boundary, and `knownHistoryFloor` exposes
the preserved watermark. Earlier intervals stay `outside-raw-retention` and
partial bins stay explicitly partial. Missing observations and aggregate data
never become raw interval history.

## Verification boundary

Tests use isolated temporary stores and deterministic raw fixtures. They cover
pure validation/policy, actual scoped settings routes, live shared-version
conflicts, actual report-ready publication suppression, raw pruning versus
aggregate preservation, reduction confirmation and transaction rollback,
project isolation and non-backfilling history. Existing rollup and endpoint
history tests form the focused regression boundary. This is callable logic and
adapter behavior; no UI connection, hosted database, production reliability or
real traffic collection is claimed.
