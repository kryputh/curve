# CDK npm setup and release

## Current package status

`@curve-analytics/cdk@0.1.0` is publicly published on npm with the MIT
license. The npm organization is controlled by kryputh. The package requires
Node.js `>=22.15.0` and ships CommonJS,
ESM, and TypeScript declaration entry points.

## Install from npm

Install the published package in the application that will run the server:

```sh
npm install @curve-analytics/cdk@0.1.0
```

The release was verified from a fresh consumer using both CommonJS and ESM
entry points before publication. The public registry reports the same
SHA-1 (`5b51bf5e4e62e2e2cbff1c5bbd1b09650d193ef3`) and SHA-512 integrity as
the verified archive.

## Build and consume a local tarball

From the repository root, create a tarball in a local output directory:

```sh
mkdir -p output/cdk
npm pack ./packages/cdk --pack-destination ./output/cdk
```

Install that file from the application when testing an unreleased local build
(the path is relative to the consumer, not the Curve repository):

```sh
npm install /path/to/curve-analytics-cdk-0.1.0.tgz
```

Configure the consumer process server-side. `CURVE_ENDPOINT` must be the full
OTLP metrics URL, normally ending in `/api/otlp/v1/metrics`.

```dotenv
CURVE_ENDPOINT=https://your-curve-instance.example/api/otlp/v1/metrics
CURVE_API_KEY=your-project-write-key
CURVE_SERVICE_NAME=payments-api
```

Never put `CURVE_API_KEY` or this package in a browser/React bundle. A Curve
project, write key, and reachable endpoint must already exist; CDK does not
create accounts or host Curve.

## Start instrumentation

Import the register entry point once in the Node server entry point:

```js
import '@curve-analytics/cdk/register'; // ESM
// require('@curve-analytics/cdk/register'); // CommonJS
```

Or preload it without editing the application entry point:

```sh
node --import @curve-analytics/cdk/register app.mjs
node --require @curve-analytics/cdk/register app.cjs
```

The package observes incoming `node:http` and `node:https` requests, batches
delta histograms in memory, and exports every 10 seconds by default. For
graceful shutdown, close the HTTP server first and then await the handle's
`shutdown()`; abrupt process termination can lose an in-memory batch.

## Verify a packed consumer

After installing the package into a fresh consumer directory, run this from
the Curve repository:

```sh
node packages/cdk/scripts/verify-consumer.cjs /path/to/fresh-consumer
```

The check exercises the installed package (not source imports), both CJS and
ESM preloads, authenticated OTLP delivery to a local receiver, privacy of the
query string, and clean shutdown. It does not publish, contact a hosted Curve
instance, or modify repository data.

## Owner release checklist

For a subsequent release, authenticate locally with npm. From the repository
root, review the packed contents and version, run the consumer verification,
and publish only after those checks pass:

```sh
npm pack ./packages/cdk --pack-destination ./output/cdk
node packages/cdk/scripts/verify-consumer.cjs /path/to/fresh-consumer
npm publish ./output/cdk/curve-analytics-cdk-0.1.0.tgz --access public
```

For a scoped public package, use `--access public` and the organization's
release credentials. Bump `version` before each subsequent release and verify
the generated filename and registry integrity after publishing. Never put
registry credentials or `CURVE_API_KEY` in source control.
