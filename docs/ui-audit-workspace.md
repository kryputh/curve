# Projects and Integrations UI audit

## Direction and research

Research preceded the page changes. The existing Curve shell and dark banner direction remain. The work uses black text, white content surfaces, #F4F6F7 secondary surfaces and #C3E648 selected accents. Controls use the shared accessible dropdown and small squircle buttons; branded source symbols come from the existing public/brands SVGs.

- [Linear projects](https://linear.app/docs/projects): directory rows, editable project details, archive/restore and contextual actions.
- [Linear filters](https://linear.app/docs/filters): persistent data paired with explicit filtered views and filter resets.
- [Vercel integration configuration](https://vercel.com/docs/integrations/install-an-integration/add-a-connectable-account): a source has its own configuration and settings; disconnect is explicit and confirmed.
- Setup guides link to the actual documentation for OpenTelemetry, Umami, Stellar, GitHub, Slack and Datadog.

## Projects

The directory supports search, project type, numerical event sorting, name sorting, last-updated sorting, CSV export and eight-row pagination. Details can edit name, domain, description, category and network. Archive/restore changes the appropriate directory view. Delete requires confirmation. Activity records use aligned event/project/time columns. Banner counters now derive from the directory instead of fixed sample totals.

Global Add project dispatches `curve:project-created` with a project object; `curve:open-project` opens its details by id. Browser storage `curve.ui.projects.v1` contains records with id, name, domain, description, type, network, events, growth, users, userGrowth, updated, updatedAt, mark, archived and configured. Activity uses `curve.ui.project-activity.v1`.

## Integrations

Every listed source has configuration, metric schema, logs, usage and settings views. Catalogue search, source search, category/state filters and sorting change the visible source list. Endpoint editing, URL format checks, clipboard actions, preview key visibility/rotation, local collection policy, pause and disconnect all have visible results. Configuration changes create activity records. Logs filter by time range and export as JSON. Provider setup uses source-specific official documentation. An empty catalogue or log range has an explicit empty state.

`curve:integration-configure` selects a source by id or opens the catalogue when no id is supplied. Configurations use `curve.ui.integrations.v1`; activity uses `curve.ui.integration-logs.v1`.

## Verification

Headless Chrome, 1366 x 768, isolated browser context, Vite development server on 127.0.0.1:5174. Browser-flow results are recorded in `output/playwright/ui-finish-workspace/flows.json`:

1. Global project-created event, detail view and name edit.
2. Archive and restore move the row between filtered views.
3. Project search, category filtering, reset and CSV download.
4. Confirmed delete and persisted project state.
5. Global provider selection event and configuration save.
6. Clipboard round-trip, key visibility and confirmed preview key replacement.
7. Collection policy and Needs attention filtered state.
8. Disconnect confirmation, activity log and JSON download.
9. Catalogue search/selection, correct official guide URL and empty activity state.
10. Provider endpoint persists after unmount/remount.

All ten flow groups passed with no browser page errors. Integrated before/after desktop screenshots are in the same output folder. TypeScript passes for the project after shared page files returned from concurrent rewrites; it is rerun by the root agent during final integration.

## Scope

This pass completes browser-local UI behavior. Usage charts, directory metrics and initial activity are sample data. Source configuration does not authenticate an external provider; preview keys are explicitly identified and cannot authenticate production ingestion. Endpoint format checks validate syntax only. The integration panel says delivery is not verified. Backend ingestion, provider credentials and authentication remain separate application-logic work.
