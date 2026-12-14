# Reporting dates

All reporting endpoints accept either a supported `days` preset or a pair of
`from=YYYY-MM-DD&to=YYYY-MM-DD` UTC calendar dates. Supplying one date, invalid
calendar dates, repeated/array parameters, timestamps, reversed dates, future
dates, more than 731 days, or mixing dates with `days` returns HTTP 400. Existing
requests without explicit dates retain their previous preset/default behavior.

Custom dates include both boundary days. Historical periods end at
23:59:59.999 UTC; a range ending today stops at the current instant. API totals
use retained UTC daily aggregates. Partial-day custom timestamps are deliberately
unsupported because daily retained counts cannot reconstruct them accurately.

The same resolved period is used for a project's overview, evidence digest,
CSV, operator comparison and authorized machine metrics. Comparison and machine
responses now disclose the resolved `period` alongside their results. All
projects in a comparison use a single shared reporting cutoff.

Stored web history has a separate completeness rule: it includes completed UTC
days only and begins no earlier than the property's collection connection date.
A date range ending today is clipped to yesterday. If no requested day has
completed, the response is `awaiting-completed-day`. Missing snapshots remain
missing, and visitor-days are never reported as unique visitors across a range.

Historical single-day API totals remain available after raw diagnostics expire.
Such reports omit `hourlySeries` and return
`hourlyStatus: "outside-raw-retention"`; clients must not invent 24 zero-valued
hours. Recent single-day reports return `available`. Multi-day reports return
`not-requested`. Umami availability remains independently disclosed.

Verification: `node --test tests/reporting-period.test.mjs` exercises strict
validation and selects real test database aggregates through all reporting paths,
including report digest, CSV boundaries, authorization, retained history and
the expired-hourly case.
