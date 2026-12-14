# Curve

Website and API analytics for Stellar projects, built on Umami, OpenTelemetry and PostgreSQL. Project owners register, enroll their application, install a pinned browser tracker and export HTTP metrics. Operators approve enrollment, compare usage and issue read-only reporting keys. Reports include metric definitions and collection limitations.

## Run locally

Requires Node.js 24 or later.

```sh
npm ci
npm run dev
```

Open [Curve](http://127.0.0.1:5173) for the backend-connected development application. It starts without sample projects or a login gate, uses temporary in-memory state, and explicitly resets projects and observations when the API restarts. Configure the collection sources below to receive actual usage. Missing sources are shown as unavailable. `npm run dev:empty` is an alias for this mode; see [the development runtime contract](docs/development-runtime.md).

Synthetic fixtures and role-switching are optional: `npm run dev:demo` uses the separate `data/curve-postgres` database. They are never mixed with service data. The owner-designed `npm run dev:layout` preview remains a separate design workspace; its mock data is not production analytics.

Local PGlite supports one application process per database. Both local modes are limited to loopback. Account authentication is reserved for explicit service mode and is not required while building the application.

For shared deployment, set `CURVE_DATABASE_URL` to a separate PostgreSQL database. Set `CURVE_PUBLIC_ORIGIN` to the HTTPS origin behind a configured reverse proxy. Run `npm run build` and `npm start`. See [operations](docs/operations.md) for the complete container setup and enrollment policy.

In Evidence room, download a report and check its digest:

```sh
node scripts/verify-evidence.mjs path/to/report.json
```

The digest can detect edits relative to a saved digest. Publisher authenticity and traffic validity require separate evidence.

To connect API collection, use [the complete dual-export configuration](examples/otel-collector.yaml) with your existing OpenTelemetry Collector and the project's ingestion key. Curve accepts OTLP/HTTP JSON and gzip protobuf delta histograms. Keep your existing APM destination. To check a test project, set `CURVE_PROJECT_ID` and `CURVE_PROJECT_KEY` and run `node examples/send-metrics.mjs`; that example sends a synthetic ten-request histogram.

## Connect Umami

Follow [operations.md](docs/operations.md) to start private Umami and PostgreSQL. Configure `UMAMI_BASE_URL`, `UMAMI_USERNAME`, `UMAMI_PASSWORD` and `CURVE_WEB_GATE_SECRET`. Pin the tracker using `scripts/pin-umami-tracker.mjs`, set `CURVE_TRACKER_FILE`, and restart Curve. In Integrations, select **Connect website analytics** and install the generated snippet. The browser gate minimizes payloads and rejects invalid origins and challenge replays. Bot filtering does not prove personhood.

Use `npm test` and `npm run build` for automated validation. `npm start` serves the built client and API on port 3001. The live checks are `scripts/smoke-umami.mjs` and `scripts/smoke-otel.mjs`; see operations for their configuration. [Restore verification](docs/restore.md) requires PostgreSQL client utilities.

Daily API aggregates and stored web totals have a 24-month retention policy. Web history shows captured and missing days separately. Daily visitor estimates are never presented as unique visitors over a longer period; detailed web reports still depend on Umami's retained data.

To review and rearrange the populated dashboard, run `npm run dev:layout` and open [Layout preview](http://127.0.0.1:5174). It opens directly with two sample projects. The preview uses a temporary database and resets when its server restarts.

Implementation and local validation are ongoing. Production hosting, recovery rehearsal, privacy review, actual pilots and support ownership remain acceptance gates. No funding, adoption or availability guarantee is claimed.

- [RFP and competitor research](docs/research.md)
- [Proposal and submission gates](docs/submission-plan.md)
- [Architecture and production gates](docs/architecture.md)
- [Full-service delivery plan](docs/delivery-plan.md)
- [RFP requirement and acceptance ledger](docs/rfp-checklist.md)
- [API and integration contract](docs/contract.md)
