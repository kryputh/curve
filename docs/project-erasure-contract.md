# Project erasure contract

`DELETE /api/projects/:id` remains operator-only. It returns `{deleted:true}`
after removing the project and its Curve records, quality counters, API/web
rollups, instrument registry, browser diagnostics, memberships and ingestion
credential. Other projects and account sessions are outside this operation.
Missing projects return 404; owners and members cannot invoke operator removal.

The local writes are one transaction. A failure rolls them back rather than
leaving partially erased local data. A Curve-managed Umami website is removed
through the existing provider adapter before local deletion. The provider's
404 is treated as already removed so retries can proceed. External provider
calls and the local transaction are not a distributed transaction: a provider
success followed by a local failure may require retrying local removal.

An operator-bound, externally managed Umami property is not deleted by Curve.
Its owner must handle upstream erasure, backups and retention separately. This
endpoint does not erase account records, unrelated projects, operator-wide
read keys, provider backups or logs outside Curve's authority.

`tests/project-erasure.test.mjs` verifies all local project-owned tables,
rollback after an injected failure, credential rejection and cross-project
preservation in the existing temporary adapter. Managed provider removal is
covered by `tests/web-onboarding.test.mjs` with a mock HTTP provider. These
checks do not claim production backup deletion or live provider erasure.
