# Project enrollment contract

Enrollment is an application decision layered onto the existing `projects.enrollment`
column. The only persisted states are `pending` and `approved`.

`initialEnrollment({ mode, role })` accepts the existing modes `open` and
`approval`, and roles `tenant` and `operator`. Open projects are approved for
both roles. Approval mode leaves tenant-created projects `pending`; operator
projects are approved immediately. Invalid mode or role is a typed 400 error.

`POST /api/projects/:id/approve` is operator-only. It locks and re-reads the
project in one transaction, then changes only `enrollment` from `pending` to
`approved`. An already approved project returns the same clean project with a
200 response and no write. Tenants receive 403; an operator approving a missing
project receives 404. Owner, key hash, project metadata, records, rollups and
quality counters are not changed. Project responses never expose key hashes or
one-time secrets.

Pending projects are not an active ingestion or web-provisioning target:
authenticated OTLP ingestion and web connection checks return 403 with an
approval message. After approval, the existing project credential can ingest
metrics. This is an approval gate, not a claim about whether traffic exists;
stored fixtures and real collected data remain distinguished by the existing
source fields.

Example approval response (clean project fields only):

```json
{
  "project": {
    "id": "project-id",
    "name": "Payments",
    "domain": "payments.example",
    "network": "testnet",
    "isDemo": false,
    "createdAt": "2026-12-03T10:00:00.000Z",
    "umamiWebsiteId": null,
    "enrollment": "approved"
  }
}
```

