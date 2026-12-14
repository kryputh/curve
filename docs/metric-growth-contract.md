# Metric growth contract

`GET /api/projects/:id/growth` compares two equal windows of completed UTC
calendar days. The default is 30 days; supported presets are 1, 7, 30, 90,
365, and 731. A custom range uses `from=YYYY-MM-DD&to=YYYY-MM-DD`, must end
before the current UTC day, and may not be mixed with `days`.

The current window ends at yesterday 23:59:59.999 UTC. The previous window is
the immediately preceding window of the same length. This is an observed
telemetry comparison, not a claim of complete collection, genuine users, or
adoption improvement.

Each `metrics` field and `web.sessions` has the shape:

```json
{
  "current": 20,
  "previous": 10,
  "delta": 10,
  "relativeChangePercent": 100,
  "direction": "up",
  "state": "available",
  "unit": "count"
}
```

Counts use `count` (sessions uses `sessions`), rates use percentage points,
`avgDuration` uses seconds, and latency uses milliseconds. A positive current
value against a zero previous value has `state: "zero-baseline"` and a null
relative percentage. Two zero values are an available flat result. If either
source is unavailable, the affected field has `state: "unavailable"` and null
change values. Synthetic source identity remains in `source`; synthetic data is
not an endorsement of real traffic.

The prior window must remain within the retained 24-calendar-month boundary.
If it does not, `baseline.available` is false with
`baseline.reason: "outside-retention"`; previous values and changes are null.
Invalid query values return HTTP 400. Project authorization and existing
read-access rules still apply.

Numeric preset strings must be canonical integers. Resolved windows must be
adjacent and equal, and any supplied snapshot period must match its window.
