# Report schedules

The schedule feature is callable without UI or external infrastructure. It uses
the existing PostgreSQL-compatible adapter. The temporary in-memory adapter
loses configuration and runs on restart; a configured persistent adapter retains
them. Tests use isolated temporary storage and controlled source/transport
fixtures. No real outbound mail was sent, and no recurring background timer is
started. Owner UI is not connected.

## Configuration API

Project-scoped base: `/api/projects/:id/report-schedules`.

- `GET /` lists schedules with `limit` (1–50) and `offset`.
- `POST /` creates a schedule, returning `{schedule}` and HTTP 201.
- `GET /:scheduleId` returns `{schedule}`.
- `PATCH /:scheduleId` merges a partial configuration plus required
  `expectedVersion`; successful writes increment the version.
- `DELETE /:scheduleId` requires `{expectedVersion}` and removes its runs.
- `GET /:scheduleId/runs` returns bounded immutable occurrence documents and
  current execution states, ordered newest first; supports `limit`/`offset`.

Viewers can read. Configuration requires owner/operator/editor permission,
rechecked after locking the project. Unknown/foreign scope returns 404,
insufficient configure permission 403, invalid input 400, stale CAS or the
50-schedules-per-project limit 409. Unknown fields are rejected.

Configuration input (server assigns `id`, project, version and timestamps):

```json
{
  "title": "Weekly API",
  "frequency": "Weekly",
  "recipients": ["owner@example.com"],
  "enabled": true,
  "next": "2026-12-08",
  "draft": {
    "title": "API report", "type": "API reliability",
    "from": "2026-11-01", "to": "2026-11-02",
    "web": false, "api": true, "sections": ["API performance"],
    "charts": false, "notes": ""
  }
}
```

Title is required and at most 160 characters. Frequency is exactly `Weekly`,
`Monthly` or `Quarterly`. There must be 1–20 distinct valid email addresses;
addresses normalize to lowercase. `enabled` is boolean. `draft` follows the
existing fully valid ReportDraft contract; its source selection, sections and
notes are retained while execution replaces its dates. `next` is a real UTC
calendar date or canonical midnight timestamp. Creation, explicit rescheduling
and re-enabling cannot introduce a past due date.

## UTC recurrence and report periods

Recurrence starts at midnight UTC on `next`; weekly advances seven days,
monthly one month, quarterly three months. Month/year boundaries clamp to the
last available calendar day while preserving the original anchor: Jan31,
Feb28/29, Mar31. Explicit `next` or frequency changes reset the anchor.
Execution advances `next` without incrementing configuration version.

Each weekly occurrence covers the seven completed UTC days before its due day.
Monthly covers the prior completed calendar month; quarterly covers the prior
completed calendar quarter, even when due on a later day of the current
month/quarter. For Dec8 weekly: Dec1–7; Mar31 monthly in a leap year: Feb1–29;
Jan31 quarterly: Oct1–Dec31 of the previous year. Late processing uses the due
date, never the processing date. A bounded call processes at most one new
occurrence per selected schedule; repeat calls catch up remaining backlog.

## Callable execution and delivery

`createApp` accepts optional `reportScheduleClock`, `reportScheduleOverview`
and `reportScheduleDelivery` dependencies and returns
`runReportSchedules({limit:10, retryRunId?})`. The same trigger is available as
operator-only `POST /api/report-schedules/run-due`. Limit is an integer 1–25;
unknown fields fail validation. There is no automatic timer or live mail
transport. Overview injection takes `(project, period, {signal})` and returns
the existing overview contract. Source queries run outside locks. Existing
report composition preserves unknown values and source/fixture labels.

A unique `(schedule_id,due_at)` record claims each occurrence under the project
lock. `running` claims have a 60-second lease and changing claim token. A bounded
trigger reclaims expired pre-dispatch claims up to three total attempts; an old
worker cannot commit under a superseded token. Source composition (current and
baseline queries combined) and transport calls each have a 15-second deadline
and AbortSignal; adapters must honor abort
to stop their underlying work. An expired `dispatching` lease becomes
`delivery-unknown` and is never automatically retried. Expired claims that no
longer meet access/configuration/attempt rules are cancelled.

Before output persistence/dispatch authorization the project is briefly locked
again and checks schedule version, enabled state, current creator configure
permission and erasure receipt generation. Changes cancel the occurrence.
Transport executes **outside** the database transaction after persisting
`dispatching` intent and the immutable document. Transport receives
`{document, recipients, signal, idempotencyKey}`; the key remains identical for
all attempts of an occurrence. Return `{state:'sent'}` only after confirmed
delivery, or `{state:'not-sent'}` only after confirmed non-delivery. Exceptions,
timeouts and ambiguous results become `delivery-unknown`. There is no
exactly-once external delivery claim; transport idempotency is its own adapter
responsibility.

Inspectable states: `running`, `generation-failed`, `delivery-unconfigured`,
`dispatching`, `delivery-failed`, `delivery-unknown`, `sent`, `cancelled`.
Missing transport produces `delivery-unconfigured`, retains the generated
document, and explicitly says no message was sent. Only `generation-failed`,
`delivery-unconfigured` and confirmed `delivery-failed` runs can be explicitly
retried with `retryRunId`, up to three total attempts, using the unchanged
schedule version and erasure generation. Retrying delivery reuses the saved
document. Sent, cancelled and uncertain outcomes cannot be retried.

Erasure disables/version-increments schedules and deletes their run documents;
the receipt includes optional `counts.reportScheduleRuns`, while old receipts
remain valid. A finishing worker only updates an existing matching claim and
cannot restore erased output. A delivery authorized before erasure/configuration
change may finish afterward: already dispatched external work cannot be unsent.
The runner reports its observed delivery outcome even if the run was removed.
Re-enabling requires an explicit configuration write. Schedule deletion and
project deletion cascade run outputs. No database repair or data migration is
performed during ordinary execution.
