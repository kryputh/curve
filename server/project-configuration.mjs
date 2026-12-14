const INVALID_CONFIGURATION = 'Provide a name, hostname without protocol, mainnet/testnet, and optional Umami website UUID.';
const OPERATOR_BINDING = 'Only an operator may bind an Umami website after verifying ownership.';

export class ProjectConfigurationError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ProjectConfigurationError';
    this.status = status;
  }
}

function invalid() {
  throw new ProjectConfigurationError(400, INVALID_CONFIGURATION);
}

function validIpv4(hostname) {
  const parts = hostname.split('.');
  return parts.length === 4 && parts.every(part => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
}

function validDns(hostname) {
  if (hostname === 'localhost' || validIpv4(hostname)) return true;
  if (/^\d+(?:\.\d+)+$/.test(hostname) || /^\d+$/.test(hostname)) return false;
  if (hostname.length > 253) return false;
  const labels = hostname.split('.');
  return labels.length > 0 && labels.every(label => label.length >= 1 && label.length <= 63
    && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label));
}

function normalizeDomain(value) {
  if (typeof value !== 'string' || !value || value.length > 253 || /[\s/?#@]/.test(value)) invalid();
  let hostname = value;
  let port = '';
  const portMatch = /^(.*):(\d+)$/.exec(value);
  if (portMatch && !value.includes(']')) {
    hostname = portMatch[1];
    const numericPort = Number(portMatch[2]);
    if (!Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) invalid();
    port = `:${numericPort}`;
  }
  hostname = hostname.toLowerCase();
  if (!validDns(hostname)) invalid();
  return `${hostname}${port}`;
}

function normalizeWebsiteId(value, role) {
  const present = value !== undefined && value !== null;
  if (present && role !== 'operator' && typeof value === 'string' && value !== '') {
    throw new ProjectConfigurationError(403, OPERATOR_BINDING);
  }
  if (!present || value === null) return undefined;
  if (typeof value !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value)) invalid();
  return value.toLowerCase();
}

/** Validate and normalize the application-logic portion of project creation. */
export function validateProjectConfiguration(input, { role } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) invalid();
  if (typeof input.name !== 'string') invalid();
  const name = input.name.trim();
  if (!name || name.length > 80) invalid();
  const network = input.network === undefined ? 'testnet' : input.network;
  if (typeof network !== 'string' || !['mainnet', 'testnet'].includes(network)) invalid();
  const configuration = { name, domain: normalizeDomain(input.domain), network };
  const umamiWebsiteId = normalizeWebsiteId(input.umamiWebsiteId, role);
  if (umamiWebsiteId !== undefined) configuration.umamiWebsiteId = umamiWebsiteId;
  return configuration;
}

/** Build a normalized sparse settings patch without resetting omitted fields. */
export function buildProjectUpdate(current, input) {
  if (!current || typeof current !== 'object' || Array.isArray(current) || !input || typeof input !== 'object' || Array.isArray(input)) invalid();
  if (typeof current.name !== 'string' || typeof current.domain !== 'string' || typeof current.network !== 'string') invalid();
  const keys = Object.keys(input);
  if (!keys.length || keys.some(key => !['name', 'domain', 'network'].includes(key)) || keys.some(key => input[key] === undefined)) invalid();
  const normalized = validateProjectConfiguration({ name: current.name, domain: current.domain, network: current.network, ...input }, { role: 'operator' });
  return Object.fromEntries(keys.map(key => [key, normalized[key]]));
}

