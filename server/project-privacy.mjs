const SOURCES = new Set(['web', 'api']);
const FIELDS = ['webCollectionEnabled', 'apiCollectionEnabled'];

export const PRIVACY_SAFEGUARDS = Object.freeze({
  respectDoNotTrack: true,
  respectGlobalPrivacyControl: true,
  anonymousWebOnly: true,
  rawTracesStored: false,
  rawLogsStored: false,
});

export class PrivacyConfigurationError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'PrivacyConfigurationError';
    this.status = status;
  }
}

export class CollectionPausedError extends PrivacyConfigurationError {
  constructor(source) {
    super(403, `${source === 'web' ? 'Web' : 'API'} collection is paused for this project.`);
    this.name = 'CollectionPausedError';
    this.source = source;
  }
}

function invalid() {
  throw new PrivacyConfigurationError(400, 'Privacy preferences must contain at least one boolean collection setting.');
}

/** Validate a strict partial privacy preference patch without coercion. */
export function validatePrivacyPatch(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) invalid();
  const keys = Object.keys(input);
  if (!keys.length || keys.some(key => !FIELDS.includes(key)) || keys.some(key => typeof input[key] !== 'boolean')) invalid();
  return Object.fromEntries(keys.map(key => [key, input[key]]));
}

/** Read persisted preferences, retaining true defaults for pre-migration rows. */
export function getCollectionPreferences(project) {
  if (!project || typeof project !== 'object' || Array.isArray(project)) {
    throw new PrivacyConfigurationError(400, 'Project is required.');
  }
  const web = project.web_collection_enabled;
  const api = project.api_collection_enabled;
  if ((web !== undefined && typeof web !== 'boolean') || (api !== undefined && typeof api !== 'boolean')) {
    throw new PrivacyConfigurationError(400, 'Persisted privacy preferences are invalid.');
  }
  return { webCollectionEnabled: web === undefined ? true : web, apiCollectionEnabled: api === undefined ? true : api };
}

/** Enforce a source pause at the application collection boundary. */
export function requireCollectionEnabled(project, source) {
  if (!SOURCES.has(source)) throw new PrivacyConfigurationError(400, 'Collection source is invalid.');
  const preferences = getCollectionPreferences(project);
  if (!preferences[`${source}CollectionEnabled`]) throw new CollectionPausedError(source);
  return true;
}

