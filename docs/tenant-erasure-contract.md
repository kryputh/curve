# Tenant-triggered analytics erasure

`POST /api/projects/:id/erasure` accepts only:

```json
{ "confirmation": "<project-id>", "requestId": "<optional UUID>" }
```

The confirmation is matched to the URL project ID. A missing request ID is
generated; a supplied ID is a project-scoped idempotency key. Owners and
operators may request erasure; viewers, editors and non-members cannot. A
repeated request ID returns the original sanitized receipt and does not erase
data collected after that request. `localErasedAt` identifies when the
original local erasure occurred; `localErased: true` on a replay is not a
claim that the project has remained empty since then.

The operation preserves the project, owner, name, domain, network, enrollment,
accounts and memberships. It deletes only project-scoped analytics data from
records, quality, instruments, API daily rollups, web daily rollups and web
gate diagnostics; revokes the project key, pauses both collection paths and
unlinks the website. The response contains a sanitized counts summary and no
raw visitor payloads, IP addresses, key hashes or secrets.

If Curve manages the linked Umami property, the existing provider delete is
attempted before local writes. Provider failure returns 502 and leaves local
database changes rolled back. If the linked property is externally managed,
local erasure completes with HTTP 202 and `status: "pending-external"`; Curve
does not delete that provider property. Operators can later attest manually at
`POST /api/projects/:id/erasure/:requestId/confirm-external` with
`{externalErasureConfirmed:true,confirmation:<requestId>}`. This records
`operator-attested`, not verified provider API proof, and does not rewrite
project data collected after the local erasure.

`GET /api/projects/:id/erasure` returns bounded, sanitized receipts for an
owner or operator. Operators can use
`GET /api/operator/erasure-requests?status=pending-external|completed&limit=1..50&offset=...`
to review the bounded queue. This workflow is not a claim of GDPR or other
legal compliance; external-property deletion remains a deliberate operator
responsibility.
