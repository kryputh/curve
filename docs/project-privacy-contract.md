# Project collection privacy contract

Each project has two independent collection switches, both defaulting to
`true` for existing and newly created rows:

- `webCollectionEnabled` controls new anonymous web events sent through the
  challenge/gate and private Umami collector.
- `apiCollectionEnabled` controls new authenticated OTLP metrics, traces and
  logs requests. Traces and logs remain discarded rather than stored.

`GET /api/projects/:id/privacy` returns:

```json
{
  "projectId": "project-id",
  "preferences": {
    "webCollectionEnabled": true,
    "apiCollectionEnabled": true
  },
  "safeguards": {
    "respectDoNotTrack": true,
    "respectGlobalPrivacyControl": true,
    "anonymousWebOnly": true,
    "rawTracesStored": false,
    "rawLogsStored": false
  }
}
```

`PATCH /api/projects/:id/privacy` accepts a non-empty strict partial object
containing only boolean `webCollectionEnabled` and/or
`apiCollectionEnabled`. Unknown keys, arrays, missing bodies, and string or
numeric coercions return 400. Owners and operators may read or update; a
foreign or missing project returns 404. The update locks and rechecks the
project row and changes only the two preference columns.

Pausing returns 403 for new collection and does not erase history, daily
rollups, quality counters, credentials, enrollment, project metadata, or
existing provider configuration. API authorization checks the preference
before parsing and the ingestion transaction checks the freshly locked row
again, so a stale authorized project object cannot write after a pause. Web
challenges and sends perform a fresh project lookup; a token issued before a
pause cannot forward after the pause. Resuming permits new collection with the
same key and existing web configuration.

Do-not-track and Global Privacy Control remain unconditional web opt-outs.
These preferences describe collection availability, not deletion or a claim
that historical data has been removed.

