# Project credential lifecycle contract

Project ingestion credentials are one-time secrets with the format
`cv_` followed by 64 lowercase hexadecimal characters (32 random bytes). The
application returns the secret only when a project is created or its key is
rotated. It stores only the SHA-256 hash; project responses, lists, reports and
key metadata never include the hash or secret.

Creation uses the existing project configuration and enrollment flow, then
persists the generated hash with the new project. `POST /api/projects/:id/keys/rotate`
and `DELETE /api/projects/:id/keys` lock and recheck the project row inside a
transaction. Owners and operators may rotate or revoke; foreign or missing
projects return 404. Rotation replaces only `key_hash`, so owner, enrollment,
project metadata, records, daily rollups and quality counters remain intact.
Revocation is idempotent for an authorized existing project and returns
`{revoked:true}` even when already revoked. Rotation after revocation restores
ingestion with a new one-time secret.

Ingestion continues to hash the presented Bearer secret and match the stored
hash. Old secrets fail after rotation or revocation, while the current secret
can submit approved-project metrics. This lifecycle does not create new auth,
delete telemetry, or expose stored credential material.
