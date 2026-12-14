# Analytics UI completion audit

Date: 2026-12-01. Scope: Overview, the six Web Analytics views, Page performance, and API Analytics. This is frontend work using explicitly labeled sample data. No collection service, verification service, or production backend is implied.

## Research used before editing

- [PostHog Web Analytics dashboard](https://posthog.com/docs/web-analytics/dashboard): useful source/path breakdowns, date-sensitive metrics, and opening a detail view from a breakdown.
- [Vercel Geist Table](https://vercel.com/geist/table): semantic headers, readable numeric alignment, compact tables and deliberate pagination.
- [Linear filters](https://linear.app/docs/filters): filters update the current view immediately and remain understandable/resettable.
- Existing user-approved Curve screens were the visual baseline. Existing Web folded-blinds art, Overview orange ribbed artwork/growth dial, black sidebar, lime accent, and the compact endpoint directory were retained.

These are interaction/design-system references, not a claim of a pixel-perfect copy of those products. The parent agent is conducting a separate visual study of actual product screenshots after the user's latest feedback. No additional sections should be added until that study is complete.

## Baseline gaps and implemented behavior

| Area | Baseline | Implemented |
| --- | --- | --- |
| Overview | One activity section and two simple navigation panels | Following the explicit Overview restructure instruction: a linked metric strip, date-sensitive activity beside collection health, compact project detail, recent changes and report/evidence actions. Existing banner art/dial retained. |
| Overview activity | Fixed 30-day range | Working calendar/presets, date-dependent totals/labels, Web/API switching, pointer and keyboard inspection, saved source/range. |
| Web views | Tab/range reset after navigating away | Local view preferences survive navigation/reload. Existing six page layouts preserved. |
| Web exports | No download action | Compact CSV action for Traffic, Pages, Audience, Behaviour and Technology, generated from each view's sample fixtures. Geography retains its existing Stats/Live view. |
| Ranked breakdowns | Static source/referrer/language/browser/event rows | Pointer/keyboard detail inspector with row count, share, rank, total and real detail CSV download. |
| Devices | Static device rows | Keyboard/click inspection; existing arrangement preserved, bars changed to neutral black shades. |
| Page performance | Search/sort/column controls existed, names were static | Page names open detailed metric inspection; search, sort and visible columns persist. Empty state, clear, pagination and sorting retained. |
| API directory | Filters reset; clipboard error silent | Persistent lifecycle/service/method/status/search/order; copy failure has visible feedback. Existing endpoint details, CSV, filters, pagination and close behavior retained. |

## Verification

`node node_modules/typescript/bin/tsc -b` passed after the analytics changes before concurrent App edits. A later whole-repo check encountered transient errors in App/CommandPalette/Reports while other agents were editing; root subsequently confirmed a full TypeScript pass. No build command was required to see changes.

Isolated headless Chrome, 1366 × 768, reduced motion, Vite 5185, same actual components/styles/sidebar/topbar (temporary harness used while the shared App was being edited):

- Traffic source drilldown, native Escape dismissal and CSV download passed.
- Date picker 7-day and 30-day changes update the chart and restore correctly.
- Page detail, search empty/reset, 7+3 pagination and column visibility passed.
- Audience, event, device and browser drilldowns passed with pointer/keyboard interaction.
- Calendar arrow-key selection updates the selected day reading.
- All six Web views render; no desktop horizontal overflow.
- Overview Web/API totals, chart keyboard selection and 7/30-day range changes passed.
- API shows 16 rows at 1366 × 768. All 48 history ticks per row measured exactly 3 × 14 CSS pixels. Existing status/arrow gap remains 5px.
- API detail, route copy, Escape dismissal, no-results/reset, lifecycle tabs, 16+4 pagination and actual CSV download passed.
- Web tab/view preferences survive navigation and reload.

Detailed verification output: `output/playwright/ui-finish-analytics/verification.txt`. Before/after screenshots are in the same directory (`before-*`, `after-*`). CSV samples are `traffic.csv` and `endpoints.csv`.

## Boundaries and remaining verification

- No backend wiring/auth/data-collection implementation was added. All displayed statuses and metrics remain sample workspace fixtures.
- Global create/connect/report actions are owned by the root agent; this scope provides page-specific details/filters/exports.
- The user explicitly asked to stop expanding sections pending a professional visual-reference study. Further aesthetic expansion is paused; the current interaction work is complete.
- Full shared-App smoke screenshots are produced by `curve-analytics-shared.cjs` into `shared-app-*` when the concurrent App edits settle. Root must include the shared App in final acceptance.
- No mobile redesign or dark theme was introduced.

## Development observation

On Windows, truncating a file during a write can briefly cause Vite to transform/cache an empty module. After a complete write, updating its LastWriteTime forces a fresh transform without a production build. Root was informed. This explains some transient blank views during parallel edits, not a React SPA requirement.
