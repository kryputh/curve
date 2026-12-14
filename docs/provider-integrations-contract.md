# GitHub, Slack and Datadog integration logic

Feature #30 implements the existing advertised roles: GitHub deployments and
releases, Slack alerts/notifications, and Datadog infrastructure monitoring.
This is project-scoped configuration and explicit provider actions. No UI,
external account setup, OAuth installation, deployment, background collection or
automatic message dispatch is included. An existing provider-issued credential
is required; browser preview keys are never provider credentials.

## Routes, roles and versions

All routes are under `/api/projects/:id/integrations`. Existing project read
access applies; foreign/missing projects return 404 and missing identity 401.
Owners, project admins and operators manage. Viewers/editors can read safe
configuration/results but receive 403 for changes and provider actions. Writes
and actions re-resolve the current actor and permissions under the project lock.

| Method and suffix | Contract |
| --- | --- |
| GET `/` | Safe list of GitHub/Slack/Datadog state; includes `credentialEncryptionAvailable`. No provider requests. |
| GET `/:provider` | Safe config and last saved observation. No provider requests. |
| PATCH `/:provider` | Sparse `{expectedVersion, config?, credentials?, enabled?}`. At least one setting. Initial version 0. Each accepted change increments version and clears observations. Save never verifies or sends. |
| POST `/:provider/disconnect` | `{expectedVersion}`; purges credentials, public config and observations, retaining a versioned disconnected tombstone. Missing initial config is a harmless disconnected version 0. |
| POST `/github/refresh` | `{expectedVersion, page?, limit?}`; explicit bounded deployment/release reads. |
| POST `/datadog/refresh` | Same body; validates keys, then reads bounded monitor metadata. |
| POST `/slack/test-notification` | `{expectedVersion, confirmSend: true}`. Explicitly sends fixed test text and records the observed response. |
| POST `/slack/notifications/:notificationId/send` | Same confirmed body; explicitly delivers an existing genuine project notice as fixed allowlisted source-event text. |

All query parameters and unknown body fields are rejected. Expected versions
are JSON integers 0..2147483646. Page is an integer 1..1000, default 1; limit is
1..30, default 20. The independently callable page parser also accepts canonical
numeric strings. Arrays, coercions and fractions fail. Version mismatches return
409 `version-conflict`. Responses use `Cache-Control: no-store`.

Safe state includes `provider`, `version`, `configured`, `credentialsPresent`,
`enabled`, `config`, `state`, `observation`, `updatedAt`. Configured means public
configuration exists; it does **not** mean verified. States are `disconnected`,
`paused`, `configured-unverified`, `observed`, or `unavailable`. Observed results
contain `startedAt`, `checkedAt`, `configVersion`, and `status: "observed"`.
They are timestamped observations, never an everlasting connected status or a
guarantee of provider freshness. There is no TTL-based background refresh.

## Provider-specific configuration

| Provider | Public config | Secret credential input |
| --- | --- | --- |
| github | `{owner, repo}` names, no URL or `.git` suffix | `{token}` provider-issued access token |
| slack | `{}` | `{webhookUrl}` |
| datadog | `{site}` enum below | `{apiKey, applicationKey}` |

Secrets must be bounded nonempty credential text without control characters.
GitHub/Datadog credential strings use 20..512 ASCII letters/digits/underscore/
period/hyphen; Curve collection/read keys and `crv_preview_*`/`cr_preview_*`
values are rejected. Validation is format validation; a provider response is
required to observe whether credentials actually work. Public configuration
cannot contain the supplied credential text.

GitHub uses only `https://api.github.com/repos/{owner}/{repo}/deployments` and
`/releases`, with `per_page`, `page`, `Accept: application/vnd.github+json`,
`X-GitHub-Api-Version: 2026-03-10`, and Bearer authentication. The token needs
repository Deployments read and Contents read permissions for these results.
There are two GETs and no GitHub writes. Source results apply to the configured
repository, which is an administrator's binding rather than independently proven
project ownership.

GitHub deployment DTOs contain ID string, SHA, ref, environment, created/updated
times, and `status: null`. A deployment object is a deployment request; success
is **not** inferred and deployment status endpoints are not fetched. Release
DTOs contain ID string, tag, bounded name (nullable), draft/prerelease booleans,
created time and nullable published time. Bodies, payloads, descriptions, people,
assets and provider links are omitted. Empty valid pages are empty observations;
no total/traffic/adoption/volume is inferred. Page-length flags mean only that a
page may have more, not proof of another record.

Slack webhooks must exactly match HTTPS `hooks.slack.com/services/T.../B.../...`
with bounded token components, no user info, query, fragment, alternate port,
redirect, arbitrary host or channel override. GovSlack and OAuth setup are not
implemented. Save performs no network request. Incoming webhooks have no passive
credential verification endpoint here: the explicit test action posts only:

> Curve integration test notification. This message was explicitly requested by a project administrator.

No project name, report, metric, evidence, user text or secret is included.
HTTP 2xx with a plain `ok` response records `delivery: "accepted-by-slack"`;
this observes webhook acceptance, not recipient reading. Actions never retry
automatically. Failures expose `delivery: "unknown-no-automatic-retry"`, since
an interrupted request might already have delivered. A caller must decide
whether another explicit test is appropriate.

Actual notices use the separate explicit notification-send action. The supplied
notification ID must exist in this project's real inbox. Supported sources are
`setup-required` and `report-ready`; report notices also require the referenced
project/report snapshot to still exist. Missing/foreign/erased notice or source
returns 404. The service does not accept client message text. It posts only
`Curve: collection setup needs review. Open Curve to review it.` or
`Curve: a report is ready. Open Curve to review it.` as appropriate. No report
title, project name, metrics, user text, IDs, secrets or URLs are sent.

Notice/source checks run both at dispatch and completion, together with the
existing role/config/attempt guards. Observation scope is
`explicit-project-notification`, with safe notification ID/type retained locally
alongside timestamp/config version and acceptance or unknown delivery outcome.
This action does not mark inbox notices read. It never dispatches automatically
or retries; repeating a confirmed action may create another Slack message.
An already dispatched message cannot be recalled if its source is erased while
in flight, but that completion cannot recreate a stored result.

Datadog sites are `us1`, `us3`, `us5`, `eu`, `ap1`, `ap2`, `uk1`, mapped only to
the corresponding official API origins (`api.datadoghq.com`,
`api.us3.datadoghq.com`, `api.us5.datadoghq.com`, `api.datadoghq.eu`,
`api.ap1.datadoghq.com`, `api.ap2.datadoghq.com`, `api.uk1.datadoghq.com`).
Government sites are not implemented. The explicit action first GETs
`/api/v2/validate_keys` with `DD-API-KEY` and `DD-APPLICATION-KEY`, requiring
`{"status":"ok"}`, then GETs `/api/v1/monitor/search` (zero-based upstream page)
with the same keys. Monitor reads require `monitors_read` authority.

Monitor DTOs contain ID string, bounded name, nullable type and nullable status.
Reported statuses are retained (`Alert`, `Ignored`, `No Data`, `OK`, `Skipped`,
`Unknown`, `Warn`); missing status stays null, never healthy/OK. Queries,
messages, tags, notification handles, creators, infrastructure attributes and
links are omitted. Scope is the configured Datadog account's bounded monitor
page. It provides actual monitor observations without pretending to collect
host telemetry, calculate infrastructure health, or attribute account-wide
monitors to project usage.

## Encryption, deactivation and concurrency

`CURVE_PROVIDER_ENCRYPTION_KEY` is a server-owned canonical base64 encoding of
exactly 32 random bytes. The server may also receive `providerEncryptionKey`
through `createApp` for isolated tests. No key is generated or written by this
feature. Missing/invalid key leaves the normal app available and reads safe;
enabling/saving usable credentials returns explicit 503
`encryption-key-unavailable`. A wrong/rotated key produces safe
`credential-decryption-failed`; existing ciphertext is not silently replaced.
The key must be retained by the operator to use existing encrypted credentials.

Credentials are encrypted using AES-256-GCM with random 12-byte nonce and an
authentication tag. Project ID plus provider are authenticated associated data;
moving ciphertext between projects/providers or tampering fails. The feature
table stores ciphertext, version, random config revision, public config and
allowlisted observations. Plaintext credentials are never included in config,
results, errors or logs. Selected upstream text is also redacted if it echoes
the supplied credential value. No upstream error body is retained/reflected.
Layout mode ignores inherited/default provider keys; a normal development app
may intentionally configure providers with an operator-supplied server key.

Pausing (`enabled:false`) retains encrypted credentials/public config, clears
observations, blocks all new dispatch and increments version. Resuming through
explicit `enabled:true` CAS can reuse the encrypted credential, requires a usable
server key and resets verification to unverified. Pause and disconnect remain
available as local safety operations without an encryption key; credential
rotation and changes to public config with retained credentials still require
the key even while paused, to prevent credential text being copied into public
configuration. Disconnect purges credentials
and public config. Project erasure deletes provider rows/ciphertext/results
and adds optional `providerIntegrations` count to compatible erasure receipts;
project deletion cascades the feature table. No external provider account,
credential, webhook or previously sent Slack message is deleted/revoked.

Provider HTTP calls run outside DB transactions. Dispatch first locks the
project, rechecks current actor/config/version and decrypts credentials, then
records a new random attempt revision. Completion reacquires the project lock,
rechecks authority, enabled state, config revision/version and attempt revision.
Rotated/paused/disconnected/erased/recreated rows cannot receive stale results;
a newer concurrent action wins and an older result is discarded with 409
`newer-provider-attempt`. Configuration changes return 409
`configuration-changed`. Random config revisions prevent erased/recreated
version-1 rows from matching an old request.

Dispatch authority is evaluated at request start. A request already sent to a
provider may complete after pause or permission changes; this cannot unsend a
Slack message. Its old observation will not be saved. No transaction is kept
open across an external request, and no automatic retry/dispatch exists.

## HTTP bounds and failure contract

Each action shares a five-second deadline across all its HTTP calls and body
reads. Redirects are errors. Each response body is limited to 1 MiB, each result
array to the requested page size. Successful JSON must use JSON/GitHub JSON
media type. Dates, IDs, booleans and selected fields are validated; unsafe JSON
numeric IDs fail instead of losing precision. Arbitrary upstream links are never
followed or returned. Tests can inject loopback-only server origins through
`providerTestOrigins`; clients cannot submit endpoints and there is no persisted
custom URL or automatic fallback to a test origin.

Input errors return 400; access failures use existing status codes. Provider
failures return 503 and save a safe unavailable observation containing reason,
timestamps and config version only. Reasons include `rate-limited`,
`authentication-or-permission-rejected`, `not-found`, `upstream-error`,
`timeout`, `unreachable`, `malformed-response`, `source-response-too-large`.
GitHub 403 with zero remaining requests is treated as rate-limited. Failures
never become empty/zero usage. Requests are not retried or automatically paged.

## Integration and verification boundary

The existing client-local seeded Slack Configured state, fake preview key,
arbitrary ingestion endpoint and preview-key regeneration do not represent this
backend. Owner UI wiring must use backend state/versions, provider-specific
credential inputs, explicit action confirmation and timestamped observations.
Rotate by supplying a newly provider-issued credential through the CAS update;
the service does not mint or rotate credentials at the provider. Generic
sampling/retention controls are rejected here rather than claiming operational
effects these provider APIs do not offer. Common OTLP/Umami analytics are
separate integrations and are unchanged.

Tests use deterministic provider responses on loopback HTTP servers and
temporary application stores. They exercise real HTTP request headers, fixed
targets, Slack test payload, encryption/tampering, safe DTOs, errors, roles,
CAS/rotation, deactivation, erasure, concurrent completions and layout isolation.
No test calls a real GitHub/Slack/Datadog account or sends a real message. No live
credentials were supplied or verified in this delivery; fixture success is not
a claim that a real provider is connected. No production availability or UI
integration is claimed.

## Official source contracts

Verified 2026-12-04:

- [GitHub deployments](https://docs.github.com/en/rest/deployments/deployments#list-deployments): list request, read permission, page fields and API version example.
- [GitHub releases](https://docs.github.com/en/rest/releases/releases#list-releases): read permission, published/draft semantics and API version example.
- [Slack incoming webhooks](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/): credential URL, explicit JSON posting, plain `ok` acceptance and possible failures.
- [Datadog key validation](https://docs.datadoghq.com/api/latest/key-management/validate-api-and-application-keys/): `/api/v2/validate_keys`, official sites, headers and required `status: ok` success.
- [Official Datadog Python SDK endpoint security](https://github.com/DataDog/datadog-api-client-python/blob/master/src/datadog_api_client/v2/api/key_management_api.py#L644): `validate_keys` explicitly supports `apiKeyAuth`, `appKeyAuth` and `AuthZ`; the implementation uses the two key headers, not the alternative Bearer example shown on the docs page.
- [Datadog monitor search](https://docs.datadoghq.com/api/latest/monitors/monitors-search/): permission, bounded paging and monitor status fields.
