# Project invitation contract

This feature implements project team configuration independently of the owner
UI. No frontend, authentication replacement, hosted infrastructure or live mail
delivery is included. Existing accounts store usernames and roles, not verified
email addresses. Acceptance therefore depends on an explicitly configured trusted
identity adapter; a request-provided email never proves identity.

## Roles and authority

| Stored role | Read | Configure | Manage members/invitations | Manage keys | Delete project |
|---|---|---|---|---|---|
| viewer | yes | no | no | no | no |
| editor | yes | yes | no | no | no |
| admin | yes | yes | yes | yes | no |
| owner | yes | yes | yes | yes | no |
| account operator | yes | yes | yes | yes | yes |

Project admin is a stored membership role, never an account operator or owner.
The existing member API accepts canonical `admin`, `editor`, `viewer`. Existing
viewer/editor rows are preserved when the role CHECK constraint is expanded.
Stored project ownership and the existing owner/self membership guards remain
authoritative. No API transfers ownership. Tenant analytics erasure preserves
memberships and invitations; project deletion cascades invitation records.

## Scoped lifecycle API

Base: `/api/projects/:id/invitations`. All scoped operations require authenticated
current `manageMembers` authority. Outsiders/foreign project children return 404;
readable project users lacking administration receive 403. Mutations lock the
project briefly and recheck stored permissions.

- `POST /` takes only `{name,email,role}`. Name is nonempty trimmed text, at most
  160 characters; email is normalized lowercase, at most 254 characters, and
  must have a valid basic address shape. Controls and malformed Unicode fail.
  `role` accepts `Admin`, `Editor`, `Viewer` or canonical lowercase equivalents.
  The response is HTTP 201 `{invitation,token}`.
- `GET /` returns `{invitations,total,offset,nextOffset}`. Strict scalar query
  fields: `limit` integer 1–50, `offset` integer 0–100000, optional `status`
  (`pending`, `expired`, `accepted`, `revoked`). Unknown fields and arrays fail.
- `GET /:invitationId` returns `{invitation}`.
- `POST /:invitationId/resend` takes only `{expectedVersion}` (positive integer).
  Pending or expired invitations rotate the token, renew seven-day expiry,
  increment the version and record the current authorized inviter. Returns
  `{invitation,token}`. Old credentials cease to work immediately.
- `DELETE /:invitationId` takes only `{expectedVersion}`. Pending or expired
  invitations become revoked, clear the token hash and increment the version.
  Returns `{invitation,revoked:true}`.

Expiry is seven days from creation/resend using UTC instants. Exact expiry is
expired. Expiry is a computed view of a pending record, requiring no background
timer. A project may retain at most 1000 invitation records and at most 50
unexpired pending invitations. An unexpired pending invitation for the same
normalized email returns 409. Quotas, duplicates and CAS are checked under the
same project lock. Invalid input is 400; stale version, lifecycle conflict and
capacity conflicts are 409. Accepted/revoked invitations cannot be resent.

The 32 cryptographically random bytes produce a 64-character hex credential.
Only SHA-256 token hashes are stored. The raw credential appears once in the
explicit create/resend response and the optional delivery adapter invocation;
read/list/accept metadata never discloses token hashes or raw tokens.

## Acceptance and verified identity dependency

`POST /api/project-invitations/accept` requires authentication and body
`{token}` only. Extra request email or role fields are rejected. A configured
`createApp({invitationIdentity})` callback must resolve the current authenticated
user to `{email,verified:true}` using a trusted verified identity source. The
callback receives `(user,{signal})`, runs outside database locks, and has a
10-second deadline. Missing adapter returns explicit 503; failed or timed-out
adapter returns 503. Unverified, malformed and mismatched identities never grant
membership. The existing local development entry point starts and permits
manual invitation creation without an accounts database or login; acceptance
still returns 503 until the trusted identity connection exists.

After identity lookup, acceptance locks the project and invitation, then
rechecks token hash, target email, pending state, expiry and the inviter's
**current** stored `manageMembers` authority. It grants only the stored invitation
role to the authenticated user ID. It never uses a request-supplied role, changes
ownership or downgrades an existing membership; existing memberships/ownership
return 409. Missing/malformed/foreign/revoked/expired tokens, wrong recipient and
revoked inviter authority receive generic unavailable errors without grants.

First acceptance atomically inserts membership and marks the invitation accepted
with recipient ID, time and incremented version. The same accepted user may
replay the still-valid token and receive `{accepted:true,replayed:true,
membershipRestored:false,membershipActive,projectId}`. `membershipActive` reflects
current access, so a previous acceptance must not be displayed as a new access
grant. Replay never inserts or restores a removed membership. Another user cannot replay it.

## Delivery and inspectable examples

Default creation/resend returns `delivery.state: 'delivery-unconfigured'` and a
manual handoff reason. No message was sent. Configure an optional
`invitationDelivery({invitation,token,signal,idempotencyKey})` callback only for
an authorized transport. Dispatch takes place outside locks with a 10-second
deadline; confirmed `{state:'sent'}` becomes `sent`, confirmed
`{state:'not-sent'}` becomes `delivery-failed`, and exceptions/timeouts/ambiguous
responses become `delivery-unknown`. Adapters should honor abort and implement
their stable per-version idempotency key. There is no automatic retry or claim
of exactly-once delivery. A concurrent revoke/resend invalidates old credentials
even if a previously authorized message later arrives. Adapter completion only
updates the same pending invitation version, never recreates deleted records.

Create example:

```json
{"name":"Project reviewer","email":"reviewer@example.com","role":"Viewer"}
```

The response includes normalized role `viewer`, version `1`, seven-day expiry,
explicit delivery status and the one-time manual credential. Controlled tests
inject verified identity and capture-only transport fixtures. They do not
verify a real identity provider, deliver real messages or connect owner UI.

`createApp({invitationClock})` provides deterministic UTC fixture time without
changing production clock behavior. Stored identity resolution is shared with
schedule execution and handles existing service accounts and controlled
demo/development identities without querying nonexistent local accounts tables.
