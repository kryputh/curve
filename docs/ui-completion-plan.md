# UI completion pass — 1 December 2026

## Direction

- Product: web and API analytics and inspectable evidence for Stellar project teams.
- Character: precise, compact, confident.
- World: instrumentation, event histories and review desks.
- Moments: the existing Web folded-glass banner, Overview ribbed visual, and data-led charts.
- Signature: black ink, exact lime #C3E648, consistent squircle controls and aligned activity ticks.

## Research applied

- Linear filters and search: https://linear.app/docs/filters and https://linear.app/docs/search — scoped filtering, useful empty states, keyboard search and meaningful inspector navigation.
- PostHog web analytics: https://posthog.com/docs/web-analytics/dashboard — consistent date context and drilldowns rather than decorative controls.
- Vercel Geist tables: https://vercel.com/geist/table — aligned numeric columns, sortable headers, descriptive metadata and actionable empty states.

Preserve the user's specific designs over generic reference conventions. No image generation, authentication work or backend-service claims.

## Ownership

- Analytics agent: Overview, Web Analytics, Endpoints and their page components.
- Workspace agent: Projects, Integrations, directory and configuration workflows.
- Records agent: Evidence, Reports, saved views and genuine file exports.
- Root: shell, search, notifications, workspace switching, settings, team/access, confidence, documentation/support, shared modals, banner consistency and final cross-page verification.

## Completion criteria

- Every visible control has a meaningful state change, navigation target, inspector, form or valid download; no generic action-triggered messages.
- All sidebar destinations exist. Search, keyboard shortcuts, notification actions and workspace controls work.
- Forms validate, show success through changed data, and preserve browser-local UI state on reload.
- No fake live connections, mail delivery, auth enforcement or server persistence. Backend integration remains a subsequent task.
- Preserve the established light workspace, black sidebar, #F4F6F7 panels, black text, small/medium controls and readable Inter typography.
- Endpoints remain banner-free, with 30px rows, uniform 3px × 14px ticks and status arrows adjacent to their badges.
- Unapproved banner artwork is brought into the established frosted dark-green visual family without altering the two user-shaped banners.
- Browser checks cover the main workflows, keyboard operation, empty states, modals and local persistence at 1366×768 and 1600×1000; TypeScript passes.

## Initial audit

- App actions include generic “Action triggered” and export-success messages without actual results.
- Global project form closes without creating a directory row.
- Integration picker claims connections without configuration or visible data mutation.
- Team/access routes to Projects; Data confidence routes to Evidence; Settings and Support have no destinations.
- Topbar theme buttons only change their own styling; search only focuses an input; notifications do not render a panel.
- Remaining banners use different unrelated motifs and palettes instead of the user's established visual language.

Individual page audits and verification are recorded in ui-audit-analytics.md, ui-audit-workspace.md and ui-audit-records.md.

## Latest owner revision: banner chrome

- Removed the shared top navigation bar. Banners now begin 8px from the page top.
- Notifications live in the upper-right corner of each banner. Banner-free pages retain a small corner control beside their page heading.
- The Overview banner uses a thin base fade and three low-opacity light wisps at different heights. The wisps rise and dip gently over 22 seconds within a 64px field; reduced-motion disables their drift. The feather ends 32px after the subtitle's measured text edge, with no broad white plateau; the right-side artwork and other banners retain their normal finish.
- Notification read state persists across routes. The existing Ctrl/Cmd+K search shortcut remains available.
- TypeScript passes. Browser checks passed Overview, Web Analytics and Endpoints with no runtime errors, including notification opening, marking read, route persistence and search shortcut.
- Visual captures: output/playwright/banner-chrome/.

## Latest owner revision: Overview metric cards

- Integrated the supplied CornerFrame design in src/components/ui/corner-frame.tsx, with @radix-ui/react-slot declared directly.
- Four tinted metric cards have distinct coloured Phosphor icons, black angular sparklines and tabular metric values. The old trailing navigation arrows are removed.
- Removed Overview activity, collection health, project activity, recent changes and report panels, leaving the area beneath the cards empty.
- Browser checks at 1366×768 and 1600×1000 passed: four cards, sixteen corner brackets, distinct icon colours, navigation and CSV export, no runtime errors. Desktop retains over 350px of empty space below the cards.
- Visual captures: output/playwright/overview-corner-cards/.

## Sidebar and card refinements

- Sidebar uses locally hosted Clear Sans at 14px for navigation. This is the closest visual match inferred from the screenshot; StellarExpert's published CSS confirms it uses the Clear Sans family, but the screenshot alone cannot prove an exact font identity. Upstream licensing is included in public/licenses/.
- All four Overview cards share one 180px height token. Padding and chart heights are reduced together, and the heatmap remains square with no content overflow.
- Reports uses a report-document icon. Documentation uses a forward arrow.
- Footer identifies Kryputh as Account owner.
- Shared notification controls use a high-contrast lime squircle, dark bell and unread count; read-state behavior is preserved.
- TypeScript and browser checks passed: local font loaded, all four cards measure 180px without overflow, owner/arrow/icon present, Documentation navigation and notification read actions work, no runtime errors. Captures: output/playwright/sidebar-refinements/.

## Workspace selector and chart interactions

- Workspace selector now matches the 32px navigation row, with a quiet border, 15px emblem, single-line name and stacked up/down chevrons. Existing workspace actions still open from its menu.
- Three comparison percentages occupy the right side below each arrow without moving the charts. Activity pulse displays its actual sample active-day share beside the arrow.
- Replaced static chart rendering with MetricMiniChart: nearest-point hover readouts, crosshairs, click/touch pinning, arrow/Home/End keyboard navigation and Escape clearing. Chart clicks do not trigger card navigation.
- Heatmap cell selection opens an inspectable detail dialog. Its default date now follows the current day rather than a fixed date.
- Backend inspection found only sample projects; no genuine live traffic claim or random simulated streaming was added. Preview data remains labelled as sample.
- TypeScript and browser verification passed all three chart modes, selection/pinning/keyboard flows, workspace menu, percentage placement, heatmap detail and CTA navigation with zero runtime errors. Captures: output/playwright/interactive-cards/.

## Growth badges, branding and reporting period

- Positive comparison badges use vertical up arrows, strong #15803D fills and bold Clear Sans. Negative comparisons use a down arrow; unavailable comparisons remain unknown.
- Restored the original #D1E7B1 SVG logo stroke by removing the white filter. The emblem is 28px, with a 27px cream Inter wordmark, visually distinct from 14px navigation.
- Replaced Overview Export with a compact downward-chevron date control: 24 hours, 7 days, 1 month and a custom calendar range.
- Date selections update the three period metrics, equal-period comparisons and chart data. Explicit sample observations preserve the existing one-month totals, with 24 hourly points, seven daily points and thirty daily points for the corresponding presets. This remains sample data, not live traffic.
- Browser verification passed preset transitions, custom calendar application, restored monthly totals, vertical arrows, native logo colour, green badge typography and selection reset after a range change. TypeScript passed; no runtime errors. Captures: output/playwright/overview-period/.

## Latest number styling revision

- Main readings now use bold 700-weight Inter to approximate the owner's supplied numeral reference; exact font identity cannot be confirmed from the raster alone.
- Removed percentage fills, borders and arrow-button fills. Percentages now sit beside the top-right navigation arrows, matching Activity pulse. A larger 25px green growth arrow remains in the right-hand reading area.
- Kept the accepted light card tints, charts and interactions. Negative comparisons remain red/down; unavailable comparisons are not presented as growth.
- Browser and TypeScript checks passed: plain transparent percentage/arrow backgrounds, correct placement and weight, vertical arrows, working chart hover and no runtime errors. Capture: output/playwright/overview-numerals/desktop.png.

## Current owner correction: badges, arrow stems and avatar

- All four percentage labels now use #15803D filled badges with white text. This supersedes the unfilled percentage styling above. The existing subtle card backgrounds are preserved.
- Growth arrows sit 7px lower, use a thinner 1.55px stroke and retain the same arrowhead with an 8px longer downward stem (23×29 SVG).
- Sidebar account avatar uses the owner's exact uploaded 640×640 Stealth Foundation image at public/avatars/kryputh.png, displayed in a 30px circle beside Kryputh / Account owner. No generated or substitute image is used.
- TypeScript passed. Browser verification covers the exact photo loading, all four green-filled percentage labels, arrow geometry/position and the account menu; capture: output/playwright/profile-arrow-final/overview.png.

## Current Overview expansion: activity lists and comparison chart

- Supersedes the earlier instruction to leave the area below the four cards empty. The latest supplied references determine the order: two compact activity lists first, one full-width activity chart second.
- Preserved the accepted light theme, banner, sidebar, four tinted cards, green-filled percentage badges, extended growth arrows and exact owner avatar.
- Removed repeated monthly sample text beside Performance and from period-dependent card subtitles. Card totals use whole compact notation (21K, 29K, 275K); comparisons use whole percentages. Exact totals remain available on hover and in chart inspection.
- Website activity and Endpoint activity have aligned columns, six rows each, status indicators, compact counts, expandable detail sections, keyboard controls, route copying and working analytics navigation.
- Usage activity supports Web/API sources, area/bar modes, exact-value hover tooltips, independently toggled selected/previous-period series, shared 7D/30D period controls and analytics navigation. Uses the existing explicit sample observations; no fabricated live traffic claim.
- Visual references: owner-supplied expandable-list/activity-chart images and https://21st.dev/@sean0205/components/area-charts-1 . Recharts is dynamically loaded with the new Overview section. The configured 21st.dev MCP returned HTTP 401; the public component reference was used instead.
- Browser checks passed at 1366px: section order, twelve aligned rows, no horizontal overflow, compact readings, rounded/filled badges, mouse/keyboard row expansion, clipboard, hover details, source/mode/series controls, synchronized period changes and all three navigation routes. Zero page errors. TypeScript passed.
- Captures: output/playwright/overview-systems/desktop.png, top-1366.png, chart-1366.png.

## API card clustered growth revision

- Replaced the API request zigzag sparkline with six clusters of orange bars. Every bar shares the zero baseline, and cumulative request totals build from a low first bar to the full selected-period total.
- Hover, pinning and keyboard inspection now report exact cumulative counts with a requests-so-far label; per-period source observations and total request values are preserved.

## Correction: preserve the API line design

- Supersedes the clustered-bar revision above: restored the original thin orange line and gradient fill. Clustering means more line turns within the same chart width, not a change to bars.
- The monthly sparkline now uses 120 six-hour sample buckets instead of thirty daily points. Its stroke begins at the bottom-left baseline. Hover and keyboard inspection continue to show actual bucket counts, without cumulative conversion.

## Denser, heavier API sparkline

- Increased the line stroke from 1.7px to 2.4px and monthly detail from 120 to 240 points, retaining the orange fill and bottom-left origin.
- API preview observations now distribute uneven bursts within each day instead of repeating a smooth hourly cycle. All sixty original daily totals, the 274,971 monthly total and equal-period comparisons are preserved; these remain explicit sample observations.
- Browser checks passed: 240 line points, baseline origin, no bars, pointer tooltip, Home/End exploration and zero runtime errors. A calculation check confirms deterministic nonnegative hourly counts and preservation of every daily total. Capture: output/playwright/dense-api-line/overview.png.

## Sidebar selection motion

- Sidebar now uses a single persistent lime squircle highlight that slides between rows with a 220ms transform transition. Click feedback starts before destination rendering; hover and icon/text colours transition separately.
- The highlight works across Workspace, Manage and Resources, follows history navigation, adjusts on resize, interrupts smoothly during rapid selection and respects reduced-motion preferences. The sidebar, original brand, sizing and owner avatar are preserved.
- TypeScript passed. Browser verification confirmed actual intermediate transform positions (93px to 346px to 367px), exact final alignment, unchanged 32px rows, one persistent sidebar/highlight, rapid navigation, history, narrow layout and reduced motion, with zero page errors. Capture: output/playwright/sidebar-motion/desktop.png.
- The broader shader-worker performance work remains paused and is not claimed complete by this sidebar change.
