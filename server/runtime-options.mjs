const DEV_INCOMPATIBLE_ENV = [
  'CURVE_DATABASE_URL', 'CURVE_DATA_DIR', 'CURVE_LISTEN_HOST', 'CURVE_PUBLIC_ORIGIN',
  'CURVE_TRUSTED_PROXY', 'CURVE_WEB_GATE_SECRET', 'CURVE_TRACKER_FILE',
  'UMAMI_BASE_URL', 'UMAMI_USERNAME', 'UMAMI_PASSWORD',
  'CURVE_OPERATOR_USERNAME', 'CURVE_OPERATOR_PASSWORD',
];

function present(env, name) {
  return typeof env[name] === 'string' && env[name] !== '';
}

function portValue(value, fallback) {
  const port = value === undefined || value === '' ? fallback : Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be an integer from 0 through 65535.');
  return port;
}

/** Resolve startup options without opening a database or binding a socket. */
export function resolveRuntimeOptions({ argv = [], env = process.env } = {}) {
  const layout = argv.includes('--layout');
  const dev = argv.includes('--dev');
  const demo = argv.includes('--demo');
  const service = argv.includes('--service');
  const previewModes = [layout, dev, demo].filter(Boolean).length;
  if (previewModes > 1 || (service && previewModes)) throw new Error('Choose only one of --dev, --demo, --layout, or --service.');
  if (env.NODE_ENV === 'production' && !dev && !layout && !demo && !service && !env.CURVE_DATABASE_URL) throw new Error('NODE_ENV=production requires explicit --service with production configuration.');
  if ((dev || layout) && env.NODE_ENV === 'production') throw new Error('Preview modes --dev and --layout are disabled when NODE_ENV=production.');

  if (dev) {
    const incompatible = DEV_INCOMPATIBLE_ENV.filter(name => present(env, name));
    if (incompatible.length) throw new Error(`--dev requires isolated temporary settings; unset ${incompatible.join(', ')}.`);
    return {
      mode: 'development', dataDir: 'memory://', databaseUrl: undefined,
      host: '127.0.0.1', port: portValue(env.PORT, 3001),
      frontendDevOrigin: 'http://127.0.0.1:5173', publicOrigin: undefined, enrollmentMode: 'open', temporary: true,
    };
  }

  const databaseUrl = layout ? undefined : env.CURVE_DATABASE_URL;
  const mode = layout ? 'layout' : demo ? 'local-demo' : databaseUrl || service ? 'service' : 'development';
  if (mode === 'local-demo' && databaseUrl) throw new Error('Demo mode cannot use a shared service database.');
  if (env.NODE_ENV === 'production' && mode !== 'service') throw new Error('NODE_ENV=production requires service mode; previews and local modes are disabled.');
  const host = layout ? '127.0.0.1' : env.CURVE_LISTEN_HOST || '127.0.0.1';
  if ((mode !== 'service' || !databaseUrl) && host !== '127.0.0.1') throw new Error('Local development must bind to loopback.');
  return {
    mode,
    dataDir: layout ? 'memory://' : env.CURVE_DATA_DIR || (mode === 'local-demo' ? 'data/curve-postgres' : 'data/curve-service'),
    databaseUrl,
    host,
    port: layout ? 3002 : portValue(env.PORT, 3001),
    frontendDevOrigin: layout || mode === 'local-demo' ? (layout ? 'http://127.0.0.1:5174' : 'http://127.0.0.1:5173') : undefined,
    publicOrigin: layout ? undefined : env.CURVE_PUBLIC_ORIGIN,
    enrollmentMode: layout ? 'open' : env.CURVE_ENROLLMENT,
    temporary: layout,
  };
}

