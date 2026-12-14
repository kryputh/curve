# Temporary development runtime

Run `npm run dev` for the normal functional development application. The API
starts with `node --watch server/index.mjs --dev` on loopback and uses the
existing `memory://` PostgreSQL-compatible adapter. It has no sample projects,
login gate, hosted credentials, database URL, disk data directory, retention
worker, or web-maintenance scheduler. The API prints that this state is
temporary; all projects and observations reset when the API process restarts.

`--dev` refuses configured production or persistence settings instead of
silently using them. This includes `CURVE_DATABASE_URL`, `CURVE_DATA_DIR`,
`CURVE_LISTEN_HOST`, `CURVE_PUBLIC_ORIGIN`, service proxy/secrets, Umami
credentials, and operator bootstrap credentials. It always binds `127.0.0.1`.
`NODE_ENV=production` also rejects `--dev` and `--layout`.

The development identity is the existing local operator identity. It is useful
for exercising project creation, synthetic OTLP requests, overview/evidence
reports and CSV export; it is not production authentication or evidence of
real traffic collection. Explicit `--service`, `--demo`, and `--layout` modes
retain their existing persistence or isolated-preview behavior.
