# Project event inbox and personal read state

Notifications are persisted project events, with separate read markers for each
authenticated identity. The existing owner UI is unchanged; its browser-local
sample items are not seeded into this store. There is no client publication API,
network delivery, email, timer or background notification service.

## Event and integration contract

`buildProjectNotification` is a pure strict source-event transform:

| Source event | Deterministic event key | Safe destination |
|---|---|---|
| setup-required | setup-required:projectId | Integrations |
| report-ready | report-ready:snapshotId | Reports |

The first event accepts only type/projectId; the second additionally requires
reportId/snapshotId. Existing project scope IDs use the same safe 1–128 ASCII
identifier boundary as memberships and preserve exact identity/case, including
demo-project and legacy IDs. Report/snapshot IDs are strict UUIDs. The builder
returns fixed title/description text and a safe subject identifying the project
or report snapshot. It accepts no arbitrary URL, custom title, raw analytics,
credential, account or visitor metadata. AppView destinations are exact existing
Integrations and Reports values.

`publishProjectNotification(tx,event)` is an internal existing-adapter helper.
It takes the project row FOR UPDATE before preference/source checks, preserving
project-first lock order even when called independently. Existing source hooks
can re-acquire their already-held lock. A report-ready event additionally verifies
that the snapshot exists in the stated project/report. Insert uses a unique
(project_id,event_key) constraint and ON CONFLICT DO NOTHING for replay safety.
The caller supplies its source transaction; no separate publication commit occurs.

The actual app now creates the project and setup-required event in the same
transaction. Actual report snapshot generation inserts its report-ready event
in the existing snapshot-persistence transaction. A publication storage failure
rolls back its source write; a failed source has no phantom notice. No startup
notice is generated for existing/demo projects. A newly generated synthetic demo
report is still a real created artifact, so it can emit report-ready without
representing customer traffic.

## Inbox and read markers

All existing project read roles (viewer/editor/admin/owner/operator) can inspect
the inbox and mark their own read state. Foreign/revoked membership returns 404;
missing authentication returns 401. Project read machine credentials grant no
notification access. There is no owner/admin action for another user's markers.

- `GET /api/projects/:id/notifications`: strict limit 1–50 (default 50), offset
  0–100000, optional unread=true/false. Unknown/array controls fail 400. Returns
  projectId, total matching items, unreadCount across this user's entire project
  inbox, items, filter and paging. Read counts and pages use the same project-
  locked transaction and current actor/membership resolution. Ordering is stable
  createdAt descending, then ID descending; filtering precedes pagination.
- `POST /api/projects/:id/notifications/:notificationId/read`: empty body/query.
  Validates the notice belongs to this project and inserts only the current
  identity's marker. Repeats keep the original readAt and return the read item.
  Unknown/foreign/erased notices return 404 rather than being recreated.
- `POST /api/projects/:id/notifications/read-all`: empty body/query. Inserts
  missing markers for current inbox items and this identity, returning newly
  markedCount and unreadCount=0 at commit. New future notices remain unread.

Read markers are idempotent, not ownership changes. Private writes lock the
project and freshly resolve actor role/membership before inspecting or inserting
markers; revoked access between middleware and mutation cannot write state.
User IDs supplied in bodies or query fields are rejected. Items contain only
id, projectId, type, title, description, view, subject, createdAt, read and readAt.
Other users' identities/markers and internal event keys are not returned.

## Notification preferences

Projects have notifications_enabled default true. The project
`GET /api/projects/:id/notification-settings` route returns enabled to readers.
`PATCH` accepts only
`{enabled:boolean}` and requires the existing administrator manageKeys permission
(owner/admin/operator); editors/viewers cannot silence project event publication.
It rechecks current authority under the project lock. Both routes reject query
parameters.

Disabled preferences suppress future publication, without deleting existing
inbox/read state or preventing the underlying project/report action. There is
no backfill when re-enabled and no network-delivery claim. This single project
column is available for the later workspace settings workflow to reuse.

## Persistence, erasure and lifecycle

The feature adds project_notifications and project_notification_reads to the
existing PostgreSQL-compatible adapter. Project deletion cascades notices, and
notice deletion cascades personal markers. It adds no database engine or external
store. Durability follows the existing selected adapter: temporary tests are
explicit fixtures, while configured persistent storage retains inbox state.

Tenant erasure deletes project notices in the existing project-locked erasure
transaction, cascading their markers. New receipts optionally include
counts.projectNotifications; older receipts remain valid without it. An old
read marker cannot resurrect an erased notice. The independent report publisher
cannot recreate a notice for an erased/missing snapshot because its source
check occurs under the same project lock. Preferences are configuration and
remain after analytics erasure; erasure replay does not erase subsequent events.

## Inspectable example and verification boundary

Creating a project emits one unread setup-required item. A viewer marking it
read sees unreadCount=0 while the owner's unreadCount stays 1. Successfully
generating a saved report snapshot adds one report-ready item with its safe
report/snapshot subject. Replaying that internal event adds nothing. Disabling
notifications leaves existing items while further report snapshots still save.

Focused tests exercise pure validation, actual project/report source transactions,
per-user state/filtering/paging, source/publication rollback, preference effects,
event replay, project-ID compatibility, fresh permission races, deletion/erasure
and old-marker rejection with existing temporary storage. Existing report and
tenant erasure checks run alongside this feature after review. This proves
database-backed application behavior with fixtures; no customer event stream,
email delivery, frontend connection or production availability is claimed.
