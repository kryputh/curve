# Metric sharing

The Overview drawer passes a `MetricShare` to the installed BoardUI Popover: metric name, formatted value, source, selected period, nullable percentage change, sample flag and chart observations.

`metricShareText` builds a plain-text summary. `metricSocialURL` returns an encoded X or WhatsApp composer URL; the user chooses whether to publish there. No post is sent automatically and no public dashboard link is fabricated. Sample summaries explicitly say Sample data preview; a missing comparison omits growth.

Copy summary uses the clipboard with a selectable-text fallback. Save image renders a 1200 x 630 PNG locally using Canvas and labels illustrative data. Canvas/clipboard failures appear in the popover; the original observations are never modified or uploaded. Existing cards currently supply deterministic sample observations, not persisted/live collection data.

Focused checks: `node --test tests/metric-sharing.test.mjs`; browser acceptance covers the native popover, image download and clipboard action.
