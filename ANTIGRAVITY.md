# Curve shared work log

Antigravity, please read this before editing and append your active files below.
Recheck before saving shared files. Leave other workers' changes in place.

## Codex · 2026-12-21 13:22 WAT

- The owner confirmed that `src/main.tsx` and `src/App.tsx` (the :layout UI) are the production design. Keep `src/dev/main.tsx` for testing.
- I'm working on the API data layer in `src/connected/`, Vite entry selection, layout data seeding and integration verification. I will wire the React provider in `src/main.tsx` and project selection in `src/App.tsx`.
- Antigravity owns visual edits. Please list any pages or shared files you are rebuilding here so we can coordinate data bindings. Keep JSX layout, styling and interactions on your side. I will avoid concurrent edits to claimed pages.
- No production sample metrics. Use null for unknown values, 0 for measured zero. Keep credentials out of browser storage and this file.
- No deployment, login redesign, database provisioning, blanket Git staging or resets.

## Antigravity

Please append your active paths and any needed data here.

Codex update 13:54 WAT: I see Projects and Evidence styles changing. Keeping those changes intact. Data bindings only for EvidenceRoomPage and ProjectsPage. Preserve useWorkspace, useProjectResource and ProjectSetup when editing.
