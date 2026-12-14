'use strict';

const http = require('node:http');
const https = require('node:https');
const { randomUUID } = require('node:crypto');
const { MeterProvider, PeriodicExportingMetricReader, AggregationType } = require('@opentelemetry/sdk-metrics');
const { resourceFromAttributes } = require('@opentelemetry/resources');
const { OTLPMetricExporter, AggregationTemporalityPreference } = require('@opentelemetry/exporter-metrics-otlp-http');
const { normalizeRoute } = require('./privacy.cjs');

const SLOT = Symbol.for('curve.cdk.node.v1');
const METRIC = 'http.server.request.duration';
class CurveConfigError extends Error {
  constructor(message) { super(message); this.name = 'CurveConfigError'; this.code = 'CURVE_CONFIG_INVALID'; }
}
class CurveExportError extends Error {
  constructor() { super('Curve could not deliver metrics; check the endpoint, project key and collector availability.'); this.name = 'CurveExportError'; this.code = 'CURVE_EXPORT_FAILED'; }
}
function config(options) {
  if (!options || typeof options !== 'object') throw new CurveConfigError('Curve options must be an object.');
  let url;
  try { url = new URL(options.endpoint ?? process.env.CURVE_ENDPOINT); } catch { throw new CurveConfigError('Set CURVE_ENDPOINT to the full Curve metrics endpoint URL.'); }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || !['https:', 'http:'].includes(url.protocol) || (url.protocol === 'http:' && !loopback && options.allowInsecure !== true)) {
    throw new CurveConfigError('Curve requires HTTPS (HTTP is allowed on loopback); endpoint credentials, queries and fragments are forbidden.');
  }
  const apiKey = options.apiKey ?? process.env.CURVE_API_KEY;
  if (typeof apiKey !== 'string' || !apiKey.length || apiKey.length > 512 || /\s/.test(apiKey)) throw new CurveConfigError('Set a valid CURVE_API_KEY issued by your Curve project.');
  const serviceName = options.serviceName ?? process.env.CURVE_SERVICE_NAME ?? 'node-service';
  if (typeof serviceName !== 'string' || !/^[a-zA-Z0-9_.-]{1,80}$/.test(serviceName)) throw new CurveConfigError('Curve serviceName must contain 1–80 letters, digits, dots, underscores or hyphens.');
  const interval = options.exportIntervalMs ?? 10000;
  const timeout = options.exportTimeoutMs ?? Math.min(5000, interval);
  const max = options.maxSeries ?? 500;
  if (!Number.isInteger(interval) || interval < 1000 || interval > 300000 || !Number.isInteger(timeout) || timeout < 100 || timeout > interval || !Number.isInteger(max) || max < 1 || max > 1000) throw new CurveConfigError('Invalid export interval, timeout or maxSeries.');
  if (options.routeResolver !== undefined && typeof options.routeResolver !== 'function') throw new CurveConfigError('routeResolver must be a function.');
  if (options.onError !== undefined && typeof options.onError !== 'function') throw new CurveConfigError('onError must be a function.');
  const ignoredPaths = options.ignoredPaths ?? [];
  if (!Array.isArray(ignoredPaths) || ignoredPaths.some(p => typeof p !== 'string' || !p.startsWith('/') || p.includes('?'))) throw new CurveConfigError('ignoredPaths must contain exact URL paths.');
  return { endpoint: url.href, apiKey, serviceName, interval, timeout, max, ignoredPaths: [...ignoredPaths], routeResolver: options.routeResolver, onError: options.onError };
}

function initCurve(options = {}) {
  const c = config(options);
  const exportPath = new URL(c.endpoint).pathname;
  const existing = globalThis[SLOT];
  if (existing) {
    const same = ['endpoint', 'apiKey', 'serviceName', 'interval', 'timeout', 'max', 'routeResolver', 'onError'].every(k => c[k] === existing.config[k]) && JSON.stringify(c.ignoredPaths) === JSON.stringify(existing.config.ignoredPaths);
    if (!same) throw new CurveConfigError('Curve is already initialized with different options.');
    return existing.handle;
  }
  const state = { active: true, observedRequests: 0, exportedBatches: 0, failedBatches: 0, lastSuccessAt: null, lastErrorCode: null, overflowRequests: 0 };
  const exporter = new OTLPMetricExporter({ url: c.endpoint, headers: { Authorization: `Bearer ${c.apiKey}` }, timeoutMillis: c.timeout, temporalityPreference: AggregationTemporalityPreference.DELTA });
  const fail = () => {
    state.failedBatches++;
    state.lastErrorCode = 'CURVE_EXPORT_FAILED';
    try { c.onError?.(new CurveExportError()); } catch { /* diagnostics must not break the host */ }
  };
  // An isolated provider never replaces an application's existing global OTel provider.
  const safeExporter = {
    selectAggregationTemporality: exporter.selectAggregationTemporality.bind(exporter),
    selectAggregation: exporter.selectAggregation.bind(exporter),
    export(data, callback) {
      // Do not export trace identifiers or sampled request exemplars from another APM.
      for (const scope of data.scopeMetrics) for (const metric of scope.metrics) for (const point of metric.dataPoints) delete point.exemplars;
      let settled = false;
      const timer = setTimeout(() => complete({ code: 1 }), c.timeout);
      function complete(result) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (result.code === 0) { state.exportedBatches++; state.lastSuccessAt = new Date().toISOString(); state.lastErrorCode = null; }
        else fail();
        // Avoid passing potentially sensitive upstream error text to global diagnostics.
        callback(result.code === 0 ? result : { code: result.code, error: new CurveExportError() });
      }
      try { exporter.export(data, complete); } catch { complete({ code: 1 }); }
    },
    forceFlush: () => exporter.forceFlush(),
    shutdown: () => exporter.shutdown(),
  };
  const reader = new PeriodicExportingMetricReader({ exporter: safeExporter, exportIntervalMillis: c.interval, exportTimeoutMillis: c.interval, maxExportBatchSize: 100 });
  const provider = new MeterProvider({
    resource: resourceFromAttributes({ 'service.name': c.serviceName, 'service.instance.id': randomUUID() }),
    readers: [reader],
    views: [{ instrumentName: METRIC, aggregationCardinalityLimit: c.max + 4501, aggregation: { type: AggregationType.EXPLICIT_BUCKET_HISTOGRAM, options: { boundaries: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10] } } }],
  });
  const histogram = provider.getMeter('@curve-analytics/cdk', '0.1.0').createHistogram(METRIC, { unit: 's', description: 'Completed incoming HTTP requests and response duration' });
  const series = new Set();
  const seen = new WeakSet();
  const patches = [];
  function observe(req, res) {
    if (!state.active || seen.has(res)) return;
    seen.add(res);
    const pathname = (req.url ?? '').split(/[?#]/, 1)[0];
    if (pathname.startsWith('/api/otlp/') || pathname === exportPath || c.ignoredPaths.includes(pathname)) return;
    const start = process.hrtime.bigint();
    let done = false;
    function record(aborted) {
      if (done) return;
      done = true;
      res.removeListener('finish', finish);
      res.removeListener('close', close);
      if (!state.active) return;
      let route;
      try { route = c.routeResolver?.(req, res); } catch { /* fall back to safe path */ }
      if (route === undefined && typeof req.route?.path === 'string') route = (req.baseUrl ?? '') + req.route.path;
      route = normalizeRoute(route ?? req.url ?? '/');
      const method = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'CONNECT'].includes(req.method) ? req.method : '_OTHER';
      let status = aborted ? 499 : Number(res.statusCode);
      if (!Number.isInteger(status) || status < 100 || status > 599) status = 500;
      const key = JSON.stringify([route, method, status]);
      if (!series.has(key)) {
        if (series.size >= c.max) { route = '/:overflow'; state.overflowRequests++; }
        else series.add(key);
      }
      histogram.record(Number(process.hrtime.bigint() - start) / 1e9, { 'http.route': route, 'http.request.method': method, 'http.response.status_code': status });
      state.observedRequests++;
    }
    const finish = () => record(false);
    const close = () => record(!res.writableFinished);
    res.once('finish', finish);
    res.once('close', close);
  }
  for (const prototype of [http.Server.prototype, https.Server.prototype]) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'emit');
    const original = prototype.emit;
    function emit(event, ...args) {
      if (event === 'request' && args[0] && args[1]) {
        try { observe(args[0], args[1]); } catch { /* instrumentation must not intercept application errors */ }
      }
      return Reflect.apply(original, this, [event, ...args]);
    }
    Object.defineProperty(prototype, 'emit', { configurable: true, writable: true, value: emit });
    patches.push(() => {
      if (prototype.emit !== emit) return;
      if (descriptor) Object.defineProperty(prototype, 'emit', descriptor);
      else delete prototype.emit;
    });
  }
  let shutdownPromise;
  let flushPromise = Promise.resolve();
  const handle = Object.freeze({
    getStatus: () => ({ ...state, serviceName: c.serviceName, trackedSeries: series.size }),
    flush() {
      const run = async () => {
        if (!state.active) throw new CurveConfigError('Curve has been shut down.');
        const failures = state.failedBatches;
        try { await provider.forceFlush(); } catch { throw new CurveExportError(); }
        if (state.failedBatches > failures) throw new CurveExportError();
        return handle.getStatus();
      };
      const next = flushPromise.then(run, run);
      flushPromise = next.catch(() => {});
      return next;
    },
    shutdown() {
      if (shutdownPromise) return shutdownPromise;
      state.active = false;
      for (const restore of patches.reverse()) restore();
      process.removeListener('beforeExit', beforeExit);
      shutdownPromise = (async () => {
        const failures = state.failedBatches;
        try { await flushPromise; await provider.shutdown(); if (state.failedBatches > failures) throw new CurveExportError(); }
        catch { throw new CurveExportError(); }
        finally { if (globalThis[SLOT]?.handle === handle) delete globalThis[SLOT]; }
      })();
      return shutdownPromise;
    },
  });
  function beforeExit() { handle.shutdown().catch(() => {}); }
  process.once('beforeExit', beforeExit);
  globalThis[SLOT] = { config: c, handle };
  return handle;
}

module.exports = { initCurve, CurveConfigError, CurveExportError };
