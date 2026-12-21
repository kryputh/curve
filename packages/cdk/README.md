# Curve Development Kit (CDK)

Automatically collect incoming Node.js HTTP/HTTPS request counts, status codes and latency, and send them directly to Curve. No separate OpenTelemetry Collector, tracing backend or hand-written OTel configuration is needed.

## Install and start

Install the public release with `npm install @curve-analytics/cdk` once published. For pre-release testing, install the packed tarball as shown below.

```sh
npm install /path/to/curve-analytics-cdk-0.1.0.tgz
```

Set these server-side environment variables using your own Curve instance and the write key issued for your project:

```dotenv
CURVE_ENDPOINT=https://your-curve-instance.example/api/otlp/v1/metrics
CURVE_API_KEY=your-project-write-key
CURVE_SERVICE_NAME=payments-api
```

Add one import to your Node application entry point:

```js
import '@curve-analytics/cdk/register';
```

For CommonJS use `require('@curve-analytics/cdk/register')`. Alternatively preload it without changing application code:

```sh
node --import @curve-analytics/cdk/register app.mjs
node --require @curve-analytics/cdk/register app.cjs
```

Send requests to your application. Completed requests are aggregated in memory and exported every 10 seconds. Curve receives standard OTLP/HTTP JSON delta histograms. A project key and a reachable Curve endpoint are still necessary; this package does not host Curve or create an account.

## Supported applications

- Node.js **22.15+**, native `node:http` and `node:https` servers, including Express (named route templates and mounted routers).
- Generic HTTP frameworks receive normalized URL paths; a custom `routeResolver` can supply their route templates. Those frameworks are not individually certified.
- This version does **not** instrument browser page views, Python, HTTP/2, edge runtimes, WebSockets, databases, outgoing requests or background jobs. Serverless runtimes that freeze/terminate immediately require an explicit flush and runtime-specific lifecycle testing.
- Never put the project write key or this server package in a browser/React client bundle. Existing website tracking remains separate.

## Programmatic API

```js
import { initCurve } from '@curve-analytics/cdk';

const curve = initCurve({
  // Each of these can instead come from the CURVE_* environment above.
  endpoint: process.env.CURVE_ENDPOINT,
  apiKey: process.env.CURVE_API_KEY,
  serviceName: 'payments-api',
  ignoredPaths: ['/health', '/ready'],
  onError(error) {
    // Stable code only; this error does not contain credentials or response bodies.
    console.error(error.code);
  },
});

console.log(curve.getStatus());
await curve.flush(); // Resolve with status; reject CURVE_EXPORT_FAILED on failed delivery.
// After closing your application's server and draining requests:
await curve.shutdown();
```

Do not call `shutdown()` after each request. Close your HTTP server first so in-flight completions are observed, then await shutdown in your existing graceful shutdown handler. CDK does not install SIGTERM/SIGINT handlers or call `process.exit`. Natural `beforeExit` triggers a best-effort final flush; abrupt exits cannot be flushed.

| Option | Default | Contract |
| --- | --- | --- |
| `endpoint` | `CURVE_ENDPOINT` | Full metrics URL, no query/fragment/userinfo; HTTPS except loopback |
| `apiKey` | `CURVE_API_KEY` | Project write key, required; no whitespace |
| `serviceName` | `CURVE_SERVICE_NAME` or `node-service` | 1–80 letters, digits, `.`, `_`, `-` |
| `exportIntervalMs` | `10000` | Integer 1000–300000 |
| `exportTimeoutMs` | min(5000, interval) | Integer 100–interval |
| `maxSeries` | `500` | Integer 1–1000; distinct primary route/method/status combinations |
| `ignoredPaths` | `[]` | Exact URL path matches; queries are ignored |
| `routeResolver(req,res)` | Express template or normalized path | Called at response completion; return a route string or undefined |
| `onError(error)` | none | Delivery diagnostics; callback exceptions are contained |
| `allowInsecure` | `false` | Explicit opt-in for non-loopback HTTP in controlled development |

Both entry styles share one instance. Identical repeated initialization returns the same handle; conflicting initialization throws `CURVE_CONFIG_INVALID`. Shutdown is idempotent; await it before initializing again. The package uses its own OTel MeterProvider and does not replace a global APM provider.

## Privacy and measurement

Only `service.name`, a random process `service.instance.id`, normalized route, method and response status are sent. No bodies, cookies, request/response headers, client IPs, query strings, hostnames, trace exemplars or full URLs are collected. Request duration is measured using the monotonic clock until response finish. An aborted response is recorded as status **499** (Curve's observation, not a response sent by the server).

Route normalization follows the existing Curve intake policy: numeric IDs, UUIDs, long hashes, Stellar addresses and unsafe segments are redacted. Alphabetic path segments can still contain sensitive slugs; prefer framework templates or a `routeResolver` and exclude sensitive endpoints. Version segments such as `v1` are redacted under the current intake policy. Normalization is not a guarantee that every possible PII-bearing path is identified.

After `maxSeries` is reached, additional combinations use `/:overflow` while retaining actual method and status. This preserves total requests/error rate but loses route-level detail; `overflowRequests` makes that visible. There are at most 4500 additional overflow combinations (nine method values × 500 HTTP status values). The export URL path and `/api/otlp/*` are excluded to prevent telemetry loops. Health endpoints are counted unless excluded.

## Delivery and limitations

Exports use authenticated OTLP/HTTP JSON **DELTA**, explicit latency buckets in seconds, and at most 100 points per export. Only the supported duration histogram is emitted: no extra request counter that would double-count requests. The OTel transport performs bounded retries for retryable failures. Export deadlines and errors are visible through `getStatus()`, `onError` and explicit `flush()`/`shutdown()` rejection; automatic export errors do not change application responses.

This is **best-effort in-memory telemetry**, not a durable delivery queue. Permanent failures, exhausted retries, process crashes or forced termination can lose a batch. A timeout is an unknown delivery outcome: the receiver may have accepted it. Counters describe local observation/delivery attempts, not independently reconciled reporting. `lastErrorCode` is cleared by a subsequent successful export. Endpoint/key errors never include their raw values in CDK error messages.

## Development checks

From the Curve repository, install this package's dependencies with `npm install --prefix packages/cdk`, then run:

```sh
node --test --test-concurrency=1 packages/cdk/test/*.test.cjs tests/cdk-integration.test.mjs
npm pack ./packages/cdk --pack-destination ./output/cdk
```

The integration check sends real instrumented HTTP traffic through Curve's existing intake and reads the resulting report using its isolated temporary database adapter. It does not provision a hosted database or touch existing project data. See `docs/cdk-contract.md` in the repository for the intake contract.

## License

MIT. See [LICENSE](LICENSE).
