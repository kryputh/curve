# Analytics widget workspace

Reference: https://21st.dev/@carolinaraulino/components/draggable-widget-grid. Its public usage and preview were inspected. The protected grid source was not installed: Curve uses an independent layout implementation and adapts all eight widget patterns to relevant analytics dimensions.

| Reference pattern | Curve placement | User action |
| --- | --- | --- |
| Runs heatmap | Web / Traffic: visit activity | Inspect any observed interval; jump to the detailed traffic chart |
| Evaluation summary | Web / Traffic: collection checks | Inspect check definitions and export the snapshot |
| Tool-call rankings | Web / Traffic, beside referrers: traffic sources | Inspect a source, inspect all five ranks, export details |
| Model-share stack | Web / Technology: browser mix | Inspect a browser or the full distribution |
| System status | API, above directory: service health | Inspect a status-strip endpoint or filter slow endpoints |
| Cost histogram | API, above directory: request volume | Inspect an interval or endpoint totals; no billing/cost claim |
| Failures | API, above directory: request errors | Inspect an endpoint or filter erroring endpoints |
| Recent traces | API, beside directory: endpoint request feed | Open the same endpoint inspector or export endpoint aggregates |

The feed is a rotating illustrative selection of endpoint aggregates, not a record of individual retained request traces. Its top value is the arithmetic mean of the displayed endpoints' p50 values, labelled accordingly; it is not a combined percentile. Request failures are rounded estimates from each endpoint's sample request count and error rate. Request-success percentage uses those same estimates. The health strip shows endpoint status, not invented daily uptime.

## Inputs and results

`AnalyticsWidgetBoard` consumes a page-owned frame (`tick`, `updatedAt`, `running`), selected-period Web days, or the currently filtered API endpoint rows. It emits navigation, endpoint selection and health-filter callbacks. Single widgets in the Web panels reuse that same frame; they do not start extra timers. The frame is held in React state, advances every three seconds while enabled and visible, and can be paused/resumed. Reduced-motion preference starts the stream paused. No refresh is required.

`src/lib/analytics-widget-model.ts` is independent of React and storage:

- `webWidgetSample(tick, days)` returns sample totals, a five-day/32-slot activity grid and exact-partition source/browser counts. Negative/noninteger ticks and periods outside 1–731 days fail with `RangeError`. Future heatmap slots remain absent.
- `advanceEndpointSamples(rows, tick)` produces new cumulative sample rows for active endpoints without mutating input fixtures. Inactive rows do not accumulate requests.
- `requestSampleIntervals(total)` partitions an integer total across fourteen illustrative volume intervals without rounding drift. Invalid totals fail with `RangeError`.
- `apiWidgetSummary(rows)` derives selected-row totals, estimated failures, success rate, attention counts and error rankings. Empty request selections yield `success: null` rather than an invented healthy percentage.
- `widgetOrder` sanitizes saved IDs and appends missing allowed widgets. `moveWidget` reorders only known IDs and preserves its input.

Web traffic headline values, detailed chart buckets, source ranks and CSV exports use the same frame revision. API widgets, table exports and open endpoint details use the same advanced rows. Layout order and visibility are browser preferences scoped to each workspace/group. They are not server-persisted team settings.

## Data boundary

The page labels these updates **Sample stream**. All changing observations are deterministic UI samples; they do not establish collector connectivity, uptime, production traffic or verified coverage. No HTTP polling, hosted database, authentication or new backend endpoint was introduced. Production connection must replace this sample adapter with a project-scoped observation source; it must not infer live collection from animated numbers or silently mix sample data into measured results.

Existing collector integrations, backend contracts and stored records remain unchanged. Actual Connect service and Create report actions use the existing integration setup and report-studio routes. CSV files contain the currently displayed sample snapshot, with sample labels on aggregate board exports.

## API sizing refinement

The three API summary tiles use Overview's 180px height, quarter-grid width and Inter 700 numbers. Their existing white surfaces, borders, squircle edges, uppercase headings, drag handles and footer actions are retained. They do not copy Overview's coloured backgrounds, icons or corner frames. Service health reuses only `MetricMiniChart` uniform page-view pills; request volume reuses only its visitor histogram with 40 exact-partition intervals and a spikier deterministic profile. Empty selections show no histogram bars.

API export buttons were removed. The request-feed footer opens an inspectable snapshot instead. Its detail inspector retains the shared export capability only after opening the detail. The banner and summaries use normal workspace gutters; only the endpoint panel retains its flush-left/base exception. The endpoint table's original external heading, flat surface, columns, filters, row typography and pagination are retained. Request feed alignment is applied outside the table: its panel shares the table panel's top edge with a 16px gap.
