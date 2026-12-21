# UI connection handoff

Production builds use the owner's layout (`src/main.tsx`). Run `npm run dev:layout`
on localhost:5174 with the isolated, unseeded API on 3002. This uses temporary
storage. `npm run dev` on 5173 remains a separate test client on port 3001.
The table inventories server capabilities. A route listed here does not by
itself mean every control for it is present in the dashboard.

Project-scoped paths below use `/api/projects/:id` as their base.

| UI | Connection points | Contract |
|---|---|---|
| Overview | `GET /overview`, `GET /growth` | [Metrics](api-metrics-contract.md), [growth](metric-growth-contract.md) |
| Web analytics | `GET /overview`, `GET /web-history` | [Web metrics](web-metrics-contract.md) |
| API analytics | `GET /services`, `GET /endpoints`, `GET /endpoint-history`, `GET /overview` | [Services](api-services-contract.md), [endpoints](api-endpoints-contract.md), [interval history](endpoint-history-contract.md) |
| Page detail | `GET /web-pages` | [Pages](web-pages-contract.md); SQL source + SDK2 provide measured duration and provisional landing-cohort bounce; legacy expanded API retains explicit unavailable fields |
| Behaviour detail | `GET /web-behaviour`; snippet SDK `curveBehaviour.track(action)` | [Behaviour](web-behaviour-contract.md); finalized delivered exposure snapshots, not all visits; explicit semantic events and unknown instrumentation states |
| Technology detail | `GET /web-technology` | [Technology](web-technology-contract.md); measured screen width, not viewport; anonymous source-session estimates, not visit totals |
| Audience detail | `GET /web-audience` | [Audience](web-audience-contract.md); visit frequency/language/identifier-creation cohorts; earlier-day new/returning unavailable under daily identity rotation; optional read-only source connection |
| Live geography | `GET /web-live` | [Recent activity](web-live-contract.md); separate recent-active/country estimates and availability, not instantaneous online people |
| Source health | `GET /collection-health` | [Collection health](collection-health-contract.md) |
| Integration setup | `GET /integration`, `POST /web`, key management routes | [Existing integration contract](contract.md) |
| Additional providers | `/integrations`, nested provider config/disconnect/refresh; explicit Slack test/source-notice send | [Providers](provider-integrations-contract.md); encrypted server credentials, safe observed results and explicit send confirmation |
| Collection privacy | `GET /privacy`, `PATCH /privacy` | [Privacy](project-privacy-contract.md) |
| Reports | `/reports`, `/reports/preview`, nested generation/snapshots/export/shares | [Reports](reports-contract.md) |
| Scheduled reports | `/report-schedules`, nested `/runs` | [Schedules](report-schedules-contract.md) |
| Evidence uploads | `/evidence-items`, nested content/verify/shares | [Evidence artifacts](evidence-artifacts-contract.md) |
| Team membership | `/members`, `/members/:userId` | [Project access](project-access-contract.md) |
| Project read keys | `/read-keys`; bearer-only `/read/metrics`, `/read/evidence` | [Scoped keys](project-read-keys-contract.md); secret returned once, never store it in browser-local preview-key storage |
| Notifications | `/notifications`, nested read/read-all; `/notification-settings` | [Inbox](project-notifications-contract.md); real project/report events and per-user read state, no seeded fake notices |
| Workspace settings | `GET/PATCH /workspace-settings` | [Settings](workspace-settings-contract.md); shared version, display-only timezone, operational alerts and confirmed raw-retention changes; default8days |
| Stellar network feeds | `/stellar/transactions`, `/stellar/ledgers` | [Stellar activity](stellar-activity-contract.md); project-network context, never project adoption or usage; bounded upstream requests |
| Invitations | `/invitations`, nested resend/revoke; `/api/project-invitations/accept` | [Invitations](project-invitations-contract.md) |
| Erasure | `/erasure`, receipt inspection/confirmation routes | [Erasure](project-erasure-contract.md) |

Project listing/creation is at `/api/projects`; project configuration is scoped
to its ID. Follow each contract for methods, permissions, pagination and errors.

## Values the UI must preserve

- `null` means unknown/unavailable; display an explicit unknown state rather
  than converting it to zero. A measured zero remains zero.
- Preserve source status and synthetic labels. Uploads are user-supplied and
  never become measured telemetry or an invented confidence percentage.
- Error, success and bounce rates use percent values; latency is milliseconds;
  average duration is seconds. Visitor estimates are not verified people.
- Growth compares completed UTC windows. An incomplete period, unavailable
  baseline or zero baseline must retain its declared state.
- Send calendar selections as UTC `YYYY-MM-DD`; converting a local midnight to
  ISO can shift the selected day. Apply display timezone separately.
- Treat permission decisions and HTTP 401/403/404/409/413/415 as actionable
  results; do not show a success notification after a failed mutation.
- Use returned versions for CAS updates and deletes. Never reuse another
  project's child IDs, credentials or selected state.
- Ecosystem metrics read keys are operator credentials. Do not expose them in
  tenant settings or treat a telemetry collection key as a metrics-read key.
- Growth is available through `/growth`; generated reports, previews and
  scheduled outputs now include selected-source calculated comparisons for
  eligible completed UTC periods. Partial periods and missing/retention-limited
  baselines retain explicit unavailable reasons. Do not insert UI sample trends.

## Connection dependencies and unfinished work

Required Umami/OTLP integration logic exists; live web data requires actual
Umami configuration and API data requires a real instrumented exporter.
Schedule execution is callable/operator-triggered; no recurring host timer or
live email transport is configured. Hosted infrastructure is deferred.

Invitation lifecycle is implemented; a verified-recipient identity adapter is
required for real acceptance. Without it, acceptance explicitly returns 503;
client-supplied email is not identity proof. GitHub/Slack/Datadog logic now exists;
real use requires provider-issued credentials and a server encryption key.
Slack delivery is explicit, not an automatic inbox subscription. Server-generated
PDF is unavailable; the report reader exports PDF in the browser.

Historical combined backend
verification passed237/237 across53 files with unchanged source. Fixtures and
compatible temporary stores were used; this is not a live Umami/provider,
production scale or hosted-service verification claim. See the logic ledger
for the exact scope and owner-approved daily privacy decision.
