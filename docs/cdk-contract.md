# Curve Development Kit integration contract

Scope: Node.js HTTP/HTTPS and Express server telemetry. Owner frontend remains unchanged. CDK implements automatic incoming request observation and an isolated OpenTelemetry metrics pipeline. No hosted infrastructure, user-run Collector, UI wiring or npm publication is part of this feature.

## Consumer contract

`initCurve(options?) -> CurveHandle`; `@curve-analytics/cdk/register` initializes from environment. Configuration, defaults, supported runtimes and examples are in [the package README](../packages/cdk/README.md). Types ship with the package.

- `getStatus()` returns a snapshot: `active`, `serviceName`, `observedRequests`, `trackedSeries`, `overflowRequests`, `exportedBatches`, `failedBatches`, `lastSuccessAt`, `lastErrorCode`.
- `flush() -> Promise<CurveStatus>` flushes observed completions, serializes concurrent explicit flushes and rejects on failed delivery. No effect on application request handling.
- `shutdown() -> Promise<void>` stops new observations, restores owned HTTP hooks, flushes and shuts down the reader/exporter. Idempotent; drain application requests first.
- Invalid/missing configuration: `CurveConfigError`, code `CURVE_CONFIG_INVALID`, thrown before installing observation hooks.
- Delivery failure: `CurveExportError`, code `CURVE_EXPORT_FAILED`; generic diagnostic text excludes raw transport errors, credentials and response bodies.

There is one process-wide instance across CommonJS and ESM. No global OTel provider registration, signal takeover, external data store, user identity tracking, browser bundling or automatic instrumentation of outgoing requests.

## Wire contract

`POST <CURVE_ENDPOINT>` (normally `/api/otlp/v1/metrics`), `Content-Type: application/json`, `Authorization: Bearer <project write key>`.

Standard `resourceMetrics[].scopeMetrics[].metrics[]` OTLP JSON:

- Resource: `service.name`, random UUID `service.instance.id` (new per process).
- Scope: `@curve-analytics/cdk`, version `0.1.0`.
- Exactly one metric: `http.server.request.duration`, unit `s`, histogram `aggregationTemporality: 1` (DELTA).
- Point dimensions: `http.route`, `http.request.method`, `http.response.status_code`.
- Point fields: start/end timestamps, count, sum, explicit bounds and bucket counts; min/max as provided by the SDK. No exemplars.
- Bounds (seconds): `.005, .01, .025, .05, .1, .25, .5, 1, 2.5, 5, 10`; twelve buckets.
- A duration observation also supplies request count. Do not send a second count metric for the same traffic.

Curve authenticates the project key and validates/normalizes points using the existing ingestion implementation. JSON or protobuf intake already exists; CDK uses JSON. Successful export means accepted HTTP transport response; inspect the project report to verify reported metrics. Invalid/expired key produces an export failure; never substitute sample success.

## Observable result

For three actual completed app requests, two `201 /orders/<numeric-id>` and one `503 /failure`, then a flush and an empty second flush:

```json
{
  "metrics": { "apiRequests": 3 },
  "statusCodes": [{ "status": 201, "count": 2 }, { "status": 503, "count": 1 }],
  "paths": ["/orders/:id", "/failure"]
}
```

Read via the existing authenticated `GET /api/projects/:projectId/overview` reporting API. The key is installed server-side; reporting authentication is separate. The test uses the already-supported demo authentication only to create an isolated test project; CDK itself has no login dependency.

## Real versus simulated

`tests/cdk-integration.test.mjs` uses actual Node request traffic, actual OTel serialization, actual Curve HTTP ingestion, and actual report calculations against the existing isolated temporary database adapter. No fabricated metric fixture is substituted. It does not verify a hosted deployment, a production PostgreSQL instance, every Node framework, browser tracking or durable offline delivery. Unit test sinks are test-only receivers. No existing data or database configuration is changed.

CDK startup/flush/shutdown, privacy, cardinality, HTTP/HTTPS, Express routing, delta counting, failure handling and packed-package consumption are independently testable. Background export is best effort; failure/retry/crash limitations and route privacy caveats are explicit in the package README.

## Verified delivery — December 9, 2026

- Node v24.11.0: 14 CDK checks passed (13 focused checks plus the real intake/report integration). The integration also verifies an invalid project key rejects delivery and does not change reported counts.
- Existing `tests/otlp-http.test.mjs` passed, preserving gzip/protobuf intake behavior.
- A freshly packed tarball was installed into a new temporary consumer directory outside this checkout. Both `node --require @curve-analytics/cdk/register` and `node --import @curve-analytics/cdk/register` delivered one authenticated delta observation and exited cleanly.
- The installed package's TypeScript declarations passed strict NodeNext compilation, including side-effect register imports.
- Artifact: `output/cdk/curve-analytics-cdk-0.1.0.tgz`. Packaging metadata: `output/cdk/pack.json`. Not published to any registry.

Reproduce package consumption after installing the tarball into a separate directory:

```sh
node packages/cdk/scripts/verify-consumer.cjs /path/to/fresh-consumer-directory
```

This checks the public package exports, preloads, shared initialization, request observation, authenticated wire delivery and process shutdown. It does not read package source from the Curve checkout.

## Standards references

- [OpenTelemetry JavaScript setup](https://opentelemetry.io/docs/languages/js/getting-started/nodejs/)
- [OpenTelemetry exporters](https://opentelemetry.io/docs/languages/js/exporters/)
- [HTTP metrics semantic conventions](https://opentelemetry.io/docs/specs/semconv/http/http-metrics/)
