# Reports contract

Reports are project-scoped draft configurations plus immutable generated
snapshots. Drafts use the current UI shape:

```json
{
  "title": "November performance",
  "type": "Project performance",
  "from": "2026-11-01",
  "to": "2026-11-30",
  "web": true,
  "api": true,
  "sections": ["Traffic & engagement", "Data confidence"],
  "charts": true,
  "notes": ""
}
```

Types are `Project performance`, `API reliability`, and `SCF evaluation`.
Sections are the five current report sections. Dates accept UTC `YYYY-MM-DD`
or canonical ISO-Z timestamps and are normalized to UTC calendar dates. Ranges
use the existing maximum of 731 days and cannot end in the future. Draft saves
may be untitled or have no selected source; preview and generation reject those
incomplete states with HTTP 400.

`POST /api/projects/:id/reports/preview` calculates a non-persisted document.
`POST /api/projects/:id/reports/:reportId/generate` stores an immutable
`curve-report/1` snapshot with the selected source metrics, source availability,
synthetic flags, selected chart series, methodology, limitations, and a stable
digest. Unselected source metrics are omitted. Preview, generation and scheduled
execution use the shared independent `composeReport({project,draft,
overviewProvider,clock,signal})` helper. It captures one clock, queries the
selected current period and an equal adjacent previous completed UTC-day period
using the existing metric-growth engine. Direct pure builder calls that do not
request a comparison retain `not-calculated` for backwards compatibility.

Comparison contains current/previous UTC periods, baseline availability, selected
source availability/synthetic flags and only the selected source metric changes.
Web fields: pageviews, visitors, sessions, bounce rate, average duration. API fields:
requests, error/success rates and p50/p95 latency. No raw overview, unselected
metric, quality counter or service-coverage count is copied into comparison.
Each metric records current, previous, delta, direction, relative-change percent,
state and unit. Rates use percentage-point deltas; relative change is percentage
change from baseline. A current count of 30 against 10 yields delta20 and200%.
A positive current value against zero has `zero-baseline` and null relative
percentage. Missing source values remain unknown, not fabricated zero trends.

A period including the current UTC day still returns valid current metrics but
comparison is `unavailable` with `incomplete-utc-period`, without fetching a
baseline. Previous windows before the existing 24-calendar-month retention floor
are not fetched and report `outside-retention`. Failed/incompatible baseline
queries report `previous-source-unavailable`; foreign-project baselines report
`previous-project-mismatch` without exposing their counts. A foreign-project
current overview is rejected entirely. Unavailable selected measurements
remain explicitly unavailable. No trend or data-confidence score is fabricated.
Current source query failures retain the existing error behavior. Composing a
snapshot performs source queries outside project locks; generation/schedule
version, permissions and erasure fences remain in force before persistence.

Draft CRUD is available at `/api/projects/:id/reports` with bounded list
pagination. Updates require `expectedVersion`; stale updates return 409.
Snapshots cannot be edited. Snapshot and report reads require project read
access; saves, edits, deletes, and generation require configure access. Project
erasure deletes snapshots and preserves draft configurations. Operator project
deletion cascades both tables.

Snapshots can be exported by readers at
`GET /api/projects/:id/reports/:reportId/snapshots/:snapshotId/export` with
`format=json|html|csv` (JSON is the default). JSON is the immutable document;
HTML is a print-friendly semantic report with escaped strings, and CSV includes
project/period context, selected metric and series rows, source status,
methodology, limitations and calculated comparison states/changes. Null values are blank in CSV and displayed as
`Unknown` in HTML; no sample values are added.

Configure-authorized owners, editors and operators can create a revocable link with
`POST .../snapshots/:snapshotId/shares` and `{ "expiresInHours": 24 }`.
The response contains the bearer token once; only its SHA-256 hash is stored.
`GET .../shares` lists bounded, sanitized share records and
`DELETE .../shares/:shareId` revokes one. The unauthenticated
`GET /api/shared-reports/:token` returns only the immutable report JSON and
returns 404 for malformed, expired, revoked, missing, or deleted snapshots.
Share links are not an access-control bypass for draft/project data, and
project erasure removes their snapshots and therefore invalidates the links.

Schedule execution has its own [contract](report-schedules-contract.md).
No live delivery transport or recurring timer is configured. Server-generated
PDF is not implemented; the HTML export supports browser print/save as PDF.
