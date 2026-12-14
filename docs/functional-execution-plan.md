# Core dashboard execution

**Superseded approach:** follow `AGENTS.md` and
`docs/development-approach.md` for current work. The table below is historical
status, not authorization to restart infrastructure or a separate frontend.
Engineering now delivers independently testable application logic one feature
at a time; the owner retains frontend ownership.

The owner directs work in the normal development application until collection,
reporting and dashboard behavior are complete. The production visual design is
the independent `dev:layout` preview. Data will be wired into that design later.

## Protected boundary

`src/App.tsx`, `src/main.tsx`, `src/pages/`, `src/components/`, existing styling,
brand assets and the layout preview are owner-designed. Do not redesign or
reformat them for backend implementation. Normal functional development uses
`src/dev/`, the backend modules and isolated functional tests. The Vite entry
selection preserves the layout entry at port 5174 and its separate API at 3002.
Normal development uses port 5173 and API 3001.

## Current acceptance work

| Work | Status and evidence |
|---|---|
| Core baseline | Current unmodified baseline passed all 24 backend tests. This is not evidence of real integration or production readiness. |
| Separate functional development entry | Implemented in `src/dev/` with original functional styles; entry/date tests 2/2, TypeScript, and styled browser create → OTLP → analytics → custom dates → evidence/CSV → role switch → delete passed. Default startup now uses non-synthetic persistent development. Disk database initialization repair remains required. |
| Custom reporting periods | Implemented; 2/2 focused tests passed, including database-backed selection through overview, comparison, evidence, CSV, machine metrics and stored web history. Historical expired hourly data is explicitly unavailable rather than zero-filled. See `docs/reporting-ranges.md`. |
| OTLP stream identity | Implemented; focused regression 18/18 passed, final dedicated verification 5/5 passed. Covers distinct streams, exact retries, changed-value conflicts, canonical JSON/protobuf identity, persistence minimization and legacy aliases. |
| Real Collector dual export | Verified locally using official SHA256-checked Collector Contrib 0.166.0. Existing smoke preserved cumulative exports at its synthetic APM destination and reconciled seven delta requests in Curve. This is not a real-project pilot. |
| Real Umami tracking | Verified: pinned tracker → actual Chrome → official Umami 3.5.0 → Curve overview, backed by separate PostgreSQL 17.6 databases. Isolated smoke resources were cleaned and cleanup verified. This is not real-project adoption evidence. |
| Full dashboard workflow inventory | Audit remaining registration, integration configuration, analytics filters, operator comparison, reports, project settings, privacy and access-management behavior after entry restoration. |
| Recovery and operations | Revalidate shared PostgreSQL persistence, restore, representative mixed load, monitoring and operational documentation. Existing historical results must be refreshed where the implementation changed. |
| Production and external acceptance | Production authentication/security, real project pilots, deployment/publication, jurisdiction/privacy review, hosting/support and handover require separate evidence and owner actions where applicable. They are not claimed complete. |

## Completion rule

Use `docs/rfp-checklist.md` and the full owner goal as the requirement ledger.
Track implemented, locally verified and externally dependent work separately.
Complete no requirement solely because a control renders or a mock returns data.
Keep the goal active until the full authorized objective is proven.
