# Project membership contract

`getProjectPermissions(project, user, membership)` in `server/project-access.mjs` is a pure decision function. Project ownership is the stored `owner_id`; authenticated account roles are the existing `tenant` and `operator` roles. A membership must match both stored project ID and authenticated user ID. Unknown account or membership roles deny access. No request body can assign ownership or global authority.

| Effective role | Read project data | Configure settings/privacy/web | Manage ingestion keys | Manage members | Delete project |
| --- | --- | --- | --- | --- | --- |
| Operator | Yes | Yes | Yes | Yes | Yes |
| Owner | Yes | Yes | Yes | Yes | No |
| Project admin | Yes | Yes | Yes | Yes | No |
| Editor | Yes | Yes | No | No | No |
| Viewer | Yes | No | No | No | No |
| Other identity | No | No | No | No | No |

Operator-only comparison, read keys and enrollment approval retain their existing account-wide authorization. Membership never grants these capabilities.

## Inputs and outputs

- `GET /api/projects` includes owned and member projects once each. Existing fields remain, with `accessRole` and a `permissions` object containing the effective role and boolean capabilities added. Neither owner IDs nor key hashes are exposed.
- Project overview, collection health, web history, events, evidence, CSV export, privacy GET and integration GET accept members. Integration `canProvision` is false for viewers. These responses never return an ingestion key.
- `GET /api/projects/:id/members` requires owner, project admin or operator authority and returns `{projectId,members:[{id,name,role,createdAt?}]}`. The owner appears implicitly with role `owner`. Names are existing account usernames or controlled local identity display names; no credentials or contact details are returned.
- `PUT /api/projects/:id/members/:userId` accepts exactly one `role`: `viewer`, `editor` or `admin`. It inserts or updates membership and returns `{projectId,member:{id,name,role}}` with HTTP 200. Example: assigning an existing account ID `46d12345-1234-1234-1234-123456789abc` as viewer lets that account read this project's export, while a settings PATCH receives 403. Owner and self-membership changes remain forbidden; project admin never grants operator-only ecosystem authority or ownership.
- `DELETE /api/projects/:id/members/:userId` accepts no fields and returns `{projectId,userId,removed:true}` with HTTP 200. Removing an already absent membership is idempotent for a valid existing target identity.
- IDs must be strings of 1–128 ASCII letters, digits, `_` or `-`, beginning with a letter or digit. Service mode resolves IDs against existing `accounts`; it does not create identities. Local demo/layout identities are controlled synthetic IDs (`demo-tenant`, `another-tenant`, `demo-operator`); development/layout additionally supports its existing `local-developer` operator identity.

Unauthenticated requests receive 401. Missing projects and inaccessible projects receive 404. A known member requesting an ungranted action receives 403. Owner or self membership changes, invalid input, unsupported roles, extra fields and attempted ownership transfer receive 400. Unknown target identities receive 404 after project administration is authorized. Errors return `{error:string}` and do not echo credentials or private identity records.

## Mutation ordering and persistence

`project_members` has a composite `(project_id,user_id)` primary key, a `viewer/editor` role constraint, creation time and `ON DELETE CASCADE` project reference. The existing database initialization adds this table; production continues to require the existing PostgreSQL deployment. No database provisioning or data reset is involved.

Membership mutations and project settings, privacy and web provisioning lock the same project row with `SELECT ... FOR UPDATE`. Configuration permissions are then read again using that transaction. A revocation/downgrade committed before the mutation obtains the lock prevents that mutation even if earlier middleware saw access. An operation already holding the lock may complete before revocation; this is the transaction ordering boundary. Key rotation/revocation preserve locked owner/operator checks. List and read operations evaluate current membership per request; previously returned data cannot be recalled.

Membership changes do not rotate keys, change enrollment, invent traffic, or change recorded metrics. Existing project deletion remains operator-only and cascades membership removal. The UI may consume these contracts in a separately authorized integration step.

## Inspectable verification and data truth

Run `node --test --test-concurrency=1 tests/project-access.test.mjs`. It exercises pure permissions, existing service account/login machinery and controlled demo identities against the existing temporary PGlite adapter, with existing test accounts and a mock Umami HTTP provider. A deterministic test interception commits revocation/downgrade between middleware and the locked configuration transaction for settings, privacy and provisioning. This checks stale authorization handling; it is not a multi-client PostgreSQL concurrency test.

The accounts, project and membership rows in this test are persisted only in temporary test memory and disappear on close. Provider calls and traffic are fixtures; this test does not claim real collection or deployed production readiness. No invitations or messages are sent.
