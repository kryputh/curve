# Evidence artifact contract

Evidence artifacts are project-scoped, user-supplied binary receipts. The API
stores the original bytes in PostgreSQL (`BYTEA`) together with validated
metadata, SHA-256, byte size, creator and optimistic version. Uploads are not
independent verification: every returned item has `trust: "user-supplied"`
and `confidence: null`. The artifact helper may report document-integrity
states, but that does not establish provenance, schema validity, or usage.

## Routes

`POST /api/projects/:id/evidence-items` accepts an `application/octet-stream`
body up to 10 MiB and the `X-Curve-Evidence-Metadata` base64url JSON header.
Owners, editors and operators may write; viewers may read. Metadata fields are
`title`, `type`, `source`, `notes`, `filename`, and `mime`; the helper defines
the allowed values and MIME/extension checks. Project storage is capped at
100 MiB and 1,000 items under the project row lock. Upload authorization and the
erasure generation are captured before receiving the body, then checked again
at commit. Erasure in between returns 409 and stores no file.

`GET /api/projects/:id/evidence-items` returns bounded, stable, metadata-only
pages. `type`, `source`, `search`, `limit`, `offset`, `sort`, `from` and `to` are
strict filters. Search matches literal title text. Limit is 1..50, offset
0..100000; sort is `newest` (default), `oldest` or `name`. Dates use UTC
`YYYY-MM-DD`, inclusive at both ends. Unknown, repeated and invalid fields
return 400. Missing/foreign scope returns 404; denied writes return 403.
`GET /:itemId` returns metadata; `/content` returns the exact bytes as a
forced octet-stream attachment after a SHA/size integrity check. `/verify`
returns inspection only via POST. `PATCH` changes title/notes with a positive
integer `expectedVersion` in its JSON body; stale versions return 409.
`DELETE` accepts only `{ "expectedVersion": 1 }` and rechecks write permission
under the project lock.

Shares use the common hash-only 64-hex token flow: create with
`expiresInHours` 1..720, list without token/hash, revoke, or fetch via
`GET /api/shared-evidence/:token`. Expiry, revocation, project/artifact joins,
and content integrity are checked before a public download.
Create at `POST /:itemId/shares`; list at `GET /:itemId/shares` with the same
bounded limit/offset; revoke at `DELETE /:itemId/shares/:shareId`.

An example decoded upload header is:

```json
{"title":"Usage receipt","type":"Report","source":"Web + API","notes":"","filename":"usage.json","mime":"application/json"}
```

Encode its UTF-8 bytes as unpadded base64url. A successful upload returns HTTP
201 with `{ "item": { "id": "...", "version": 1, "trust": "user-supplied",
"confidence": null, "sha256": "...", "size": 123 } }` plus scoped metadata.
Byte signatures are checked, not full image/PDF decoding or malware scanning.
Uploads never import their contents into measured analytics counters.

Project erasure deletes artifacts and shares and reports `evidenceArtifacts`
in its counts. Existing erasure receipts remain; no artifact bytes are copied
into JSON or external/cloud storage.

Development verification used controlled files and temporary storage. No
customer artifacts were read, shared or uploaded. Focused validation and API
tests passed 6/6, including upload/erasure concurrency and a real oversize body.
