# Project-scoped machine read credentials

Project read keys grant immutable `metrics:read` and/or `evidence:read`
capabilities for one project. They are separate from existing collection keys
and operator global metrics keys. No account identity, owner role or operator
authority is synthesized from a read key. Existing collection and global key
contracts remain unchanged.

## Management contract

Authenticated owner, project admin and operator actors can manage keys using
existing `manageKeys` permissions. Editors/viewers return 403; foreign projects
return 404. The project row is locked in the existing database transaction and
the actor identity/role and membership are freshly resolved inside that lock
before create, list or revoke. A stale middleware permission cannot authorize
a mutation after a concurrent downgrade/revocation.

- `POST /api/projects/:id/read-keys`: JSON `{name, scopes, expiresInDays?}`.
  Name is trimmed, printable, 1–80 characters. Scopes must be a unique nonempty
  subset of `metrics:read`, `evidence:read`. Expiry defaults to 90 days; explicit
  expiresInDays must be an integer 1–365. Unknown fields/coercions are rejected.
  Returns 201 `{key, token, oneTimeToken:true}`. The token is returned only here.
- `GET /api/projects/:id/read-keys`: optional strict limit 1–50 (default 50),
  offset 0–100000. Returns metadata keys, total, active, quota=50, pagination.
  Expired/revoked metadata remains inspectable. Unknown/array controls fail 400.
- `DELETE /api/projects/:id/read-keys/:keyId`: project-scoped revocation,
  idempotent for an existing key. Foreign/nonexistent key IDs return 404.
  No update operation exists: name, scopes, token and expiry are immutable.

Create/revoke accept no query parameters. The active-key quota is 50 per project;
concurrent create requests serialize on the existing project lock. At quota,
create returns 409. Revocation or expiry frees an active slot without deleting
history. List reads return at most 50 entries, with exact scoped totals.

Public metadata contains id, projectId, name, scopes, createdAt, expiresAt,
revokedAt and derived active/expired/revoked status. No token, token hash,
creator identity or credential material appears in list/revoke metadata.

## Cryptographic and storage boundary

`createProjectReadCredential` uses cryptographic randomBytes(32), encoding
`cvpr_` followed by 64 lowercase hex digits (256 random bits). Only its SHA-256
digest is stored in `project_read_keys`, with immutable scope/configuration and
lifecycle metadata. Tokens cannot be recovered from list endpoints and cannot
be copied later from storage. Owners must copy the creation response once or
revoke and issue a replacement. No token is placed in a URL.

The feature requires one narrow table in the existing PostgreSQL-compatible
adapter, with a cascading project foreign key and unique token hash. It does
not migrate/delete existing data, create another database, add login, provision
infrastructure or change the existing collector.

## Machine read contract

Only these two machine GET routes accept a project read key:

| Route | Required scope | Result |
|---|---|---|
| `/api/projects/:id/read/metrics` | metrics:read | Existing overview's measured analytics through an explicit safe-field allowlist. |
| `/api/projects/:id/read/evidence` | evidence:read | Existing buildEvidenceReport output and reproducible digest. |

Both always require `Authorization: Bearer cvpr_<64hex>`, even with an existing
session or in no-login development mode. Authentication checks hash, expiry,
revocation, stored project and required scope. Invalid/expired/revoked keys
return 401. A valid key addressing another project returns 404. A valid scoped
key lacking the endpoint's scope returns 403. Collection/global operator tokens
are not project read credentials and return 401 here.

Read controls are strict `days`, or `from`/`to`, plus optional existing `service`
selector. UTC bounds, supported day presets and attribution semantics reuse
existing reportingPeriod/service logic; unknown fields and arrays fail 400.
The routes invoke the existing overview/evidence functions as callbacks rather
than implementing parallel calculations. Measured/null values, source status,
filters, project/period scope, service attribution and evidence digest retain
the existing semantics.

Metrics output includes only project, period/days, filter, metrics, web source
results, sourceStatus, daily/hourly series and availability, page/endpoint
aggregates, service aggregates/coverage and status-code counts. It omits raw
recentEvents and diagnostic quality records. Evidence is the existing
privacy-minimized evidence report; evidence scope does not grant stored evidence
artifact/team/draft access. No capability grants `/events`, membership,
configuration, report drafts, key management or other mutations.

A `cvpr_` bearer context is rejected by ordinary authenticated-user routes,
including when local development supplies its normal operator identity or a
cookie is also supplied. Existing ingestion/global endpoints check their own
separate credential stores and reject project read keys. No read key grants
collection capability, and metrics scope never grants evidence scope.

## Revocation and erasure semantics

Credential validity is checked once at request authorization time. Revocation
prevents subsequent authorization; a previously authorized in-flight read can
finish. The service cannot unsend a response already being computed/delivered.
No claim of cancellation or retrospective access removal is made.

Tenant erasure revokes all unrevoked project read-key rows inside the existing
project-locked erasure transaction. New receipts optionally include
counts.projectReadKeysRevoked; old receipts without it remain valid. Idempotent
erasure replay retains its original receipt and does not revoke a newly issued
post-erasure key or erase resumed data again. Old keys stay revoked after
collection resumes. Deleting a project cascades all its read-key metadata.

## Inspectable example and verification boundary

Creating `{name:'CI metrics',scopes:['metrics:read']}` returns metadata and a
single token. A controlled OTLP fixture containing alpha:10 and beta:20 requests
produces metrics.apiRequests=10 at `/read/metrics?service=alpha`; unknown web
measurements remain null. An evidence-scoped key selecting beta returns 20
requests and the existing independently reproducible document digest. The
metrics-only token receives 403 at `/read/evidence` and 401 at ingestion/global
metrics routes.

Focused tests exercise validation/entropy, actual authenticated OTLP and scoped
HTTP responses, hash-only storage, permissions/actor races, independent scopes,
expiry/revocation, quotas, project deletion, erasure/resume and no-login
development boundaries using the existing temporary adapter. They verify
application logic and controlled persistence; no live provider, customer traffic,
hosted identity service, UI or production readiness is claimed.
