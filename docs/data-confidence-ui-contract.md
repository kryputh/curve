# Data confidence UI

Design reference: Roman Vasnev Analytics Bento, https://21st.dev/@romanvasnev/components/analytics-bento. The public preview and usage are available; complete component source is account-protected. This page is an independent SVG adaptation of its trend/waves/tile/radar layout in Curve's light theme, not a claim that the protected source was installed.

All displayed observations are deterministic sample data. No configuration checkbox or saved connection draft is treated as measured coverage. Existing browser storage is preserved.

- Collection coverage: 1,408 / 1,440 expected sample intervals, displayed as 97.8%. The compact line contains 144 deterministic sample observations across 30 days, with closely spaced peaks. Scrubbing or arrow keys exposes each observation; the primary reading remains the latest value.
- Traffic integrity: Website accepted 29,332, flagged 520, rejected 148; API accepted 274,971, flagged 3,900, rejected 1,129. Accepted total is 304,303 / 310,000 = 98.2%. Mirrored hourly curves are independently normalized and labelled accordingly.
- Validation checks: six independent passing rates, with current/previous selection and definition popovers. The 98.3% / 96.9% summaries are rounded equally weighted means; coloured tiles are check summaries, not parts of a population.
- Quality profile: the same six dimensions, labelled radial scale 80-100%, with current/previous selection and keyboard inspection. Strongest and weakest summaries follow the selected period.
- Create report uses the existing report-studio action. Review source setup / Manage sources use the existing Integrations navigation. No backend, hosting or new data collection is claimed by this UI.

The shared popover focus layer adds a low-opacity frosted texture and 5px backdrop blur behind open notifications, React Aria popovers/listboxes, Radix menus and native popovers. It starts at the measured right edge of the sidebar, updated on resize. Native dialog backdrops are clipped at the same boundary: the sidebar is always excluded from the blur. Original controls remain responsible for focus, Escape and outside-click dismissal. Hover chart tooltips do not open a full-page blur. The notification panel is 360px, bounded to the viewport.
