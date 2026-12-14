# Stellar public network activity

Feature #27 provides bounded transaction and ledger pages for the network saved
on an authorized project. These are **network context**, not project usage,
adoption, payment volume, application activity or SCF evidence. No address has
been attributed to a project. There is no signing or transaction submission.

## Requests and access

- `GET /api/projects/:id/stellar/transactions`
- `GET /api/projects/:id/stellar/ledgers`

Existing session/development identity and project `read` permission apply.
Viewers can read; foreign/missing projects return 404; missing identity returns
401. The normal development mode requires no login. Project metrics/evidence
read credentials do not grant these routes. Responses use `Cache-Control:
no-store`. No UI connection is included.

Only `limit`, `order`, and `cursor` query parameters are accepted. Limit is a
canonical integer 1..100, default 20; order is `asc` or `desc`, default `desc`.
Cursor is opaque decimal text, 1..20 digits, bounded by uint64 maximum
`18446744073709551615`; it never passes through JavaScript Number. Leading
zeros are preserved. Repeated/unknown parameters, streaming `now`, client URLs,
network overrides and `include_failed` overrides are rejected with 400.

Saved project `mainnet` selects `https://horizon.stellar.org`; `testnet` selects
`https://horizon-testnet.stellar.org`. The transaction adapter always sends
`include_failed=true`. Ledger queries do not send that parameter. These GETs
make one bounded JSON request and do not follow redirects or any upstream link.

## Result

Each successful response contains `projectId`, `network`, `kind`,
`scope: "network-context-not-project-usage"`, `asOf`, `source`, `items` and
`pagination`. Source reports `provider: "stellar-horizon"`, the selected
`origin`, and `status: "available"`. `asOf` is retrieval completion time; it
does not assert current network freshness, Horizon synchronization or complete
history. `createdAt`/`closedAt` describe individual records. Empty valid pages
return 200 with empty items; outages never become empty successes.

Transaction items contain only:

| Field | Contract |
| --- | --- |
| hash | lowercase 64-character hex hash |
| pagingToken | numeric string, uint64 bounded |
| ledgerSequence | positive safe integer |
| createdAt | validated UTC date, normalized ISO string |
| successful | upstream boolean; false remains false |
| sourceAccount | public originating account, `G` and 55 base32 characters; format validation, not checksum verification |
| operationCount | nonnegative safe integer or null if historically absent |
| feeChargedStroops | exact nonnegative numeric string or null if absent; safe historical JSON integer fees convert to strings; unsafe numeric fees fail |

Ledger items contain only `hash`, `pagingToken`, positive safe integer
`sequence`, validated `closedAt`, and these nonnegative safe integer counts:
`successfulTransactionCount`, `failedTransactionCount`, `appliedOperationCount`,
`transactionSetOperationCount`. Missing historical count fields return null.
Applied operations come from `operation_count`; transaction-set operations come
from `tx_set_operation_count` and include failed transactions. The deprecated
`transaction_count` is omitted and never used as a total or fallback. Missing
successful/failed counts do not become zero or get inferred from that field.

Memo, memo type/bytes, signatures, all XDR, upstream links, account sequence,
inner/fee-bump objects and arbitrary fields are omitted. Malformed selected
fields fail the whole page; they are not silently skipped. Hash/date/account
validation checks shape; the adapter does not independently verify consensus.

Pagination contains the requested `limit`, `order`, `cursor`, and `next` and
`previous` objects. Each object contains only `cursor`, `order`, `limit` and is
built from validated record tokens. Next uses the last record and same order;
previous uses the first record and reversed order. Both are null for an empty
page. These are navigation controls, not proof another record exists; no total
or has-more claim is made. Upstream ordering must strictly match the requested
direction and exclude the supplied cursor. Clients serialize the returned
object as query parameters; the pure parser also accepts its numeric limit.

## Errors and adapter boundaries

Invalid client queries return `{ "error": "..." }` with 400. An unavailable
feed returns 503, for example:

```json
{
  "error": "Stellar activity is unavailable.",
  "reason": "rate-limited",
  "network": "testnet",
  "scope": "network-context-not-project-usage",
  "source": { "provider": "stellar-horizon", "status": "unavailable" }
}
```

Safe reasons are `rate-limited` (upstream 429), `upstream-error` (other non-2xx),
`unreachable` (connection/redirect failure), `timeout`, `malformed-response`,
`source-response-too-large` (body exceeds the byte cap), or
`unsupported-network`. Upstream response bodies and URLs are never reflected
in errors. Default timeout is 5000 ms, including body reads; server configuration
can choose 1..10000 ms. JSON response size is capped at 2 MiB and records at the
requested limit. Successful responses accept the exact media types
`application/json` or `application/hal+json` (optional parameters allowed).
Unsafe numeric identifiers, invalid dates/counts, duplicate or
out-of-order tokens, invalid JSON or wrong content type fail with 503.

`parseStellarActivityQuery` and `buildStellarActivityPage` are independently
callable pure functions. `createHorizonActivityAdapter` supplies actual HTTP
retrieval. `mountStellarActivity` applies the existing app authorization.
`createApp` accepts server-only `stellarHorizonOrigins` and
`stellarHorizonTimeoutMs` options for isolated tests; HTTPS origins or HTTP
loopback origins only, no credentials/paths/query strings. No client route or
environment provisioning was added. No new database engine, table, timer,
websocket, cache or persisted network collection is required.

## Inspectable deterministic example

This is a fixture, not a live network observation or stored collection:

```js
import {buildStellarActivityPage} from '../server/stellar-activity.mjs';
const result = buildStellarActivityPage({
  kind: 'ledgers', network: 'testnet', asOf: '2026-12-04T10:00:00Z',
  payload: {_embedded: {records: [{
    hash: 'b'.repeat(64), paging_token: '9007199254740993', sequence: 123,
    closed_at: '2026-12-04T09:59:00Z',
    successful_transaction_count: 4, failed_transaction_count: 2,
    operation_count: 8, tx_set_operation_count: 11
  }]}}
});
// result.items[0].pagingToken === '9007199254740993'
// result.items[0].appliedOperationCount === 8
// result.items[0].transactionSetOperationCount === 11
// result.pagination.next.cursor === '9007199254740993'
```

Tests use local mock Horizon HTTP servers and isolated temporary `createApp`
stores. They do not call public Horizon, persist network records, touch existing
user stores or establish production readiness. Live retrieval is available when
an authorized caller requests a route; it is not continuous collection.

## Primary schema references

Verified against official Stellar documentation on 2026-12-04:

- [List all transactions](https://developers.stellar.org/docs/data/apis/horizon/api-reference/list-all-transactions): transaction collection and `include_failed` query parameter. Its query description says failed operations; the returned transaction object's `successful` boolean is retained without reinterpretation.
- [Transaction object](https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/transactions/object): transaction identity, creation, originating account, fees and contained operation count.
- [List all ledgers](https://developers.stellar.org/docs/data/apis/horizon/api-reference/list-all-ledgers): ledger collection and paging-token examples.
- [Ledger object](https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/ledgers/object): separate transaction outcomes and applied versus transaction-set operation counts.
- [Page arguments](https://developers.stellar.org/docs/data/apis/horizon/api-reference/structure/pagination/page-arguments): record tokens, ordering and pagination. Curve deliberately caps pages at 100, below Horizon's maximum of 200.
- [Horizon render package](https://pkg.go.dev/github.com/stellar/stellar-horizon/internal/render): JSON and HAL JSON media types, with HAL negotiation as the default.
