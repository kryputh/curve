'use strict';

// Keep the standalone package aligned with Curve's ingestion normalization.
function normalizeRoute(value) {
  if (typeof value !== 'string' || value.length > 2048) return '/:redacted';
  const path = value.split(/[?#]/, 1)[0];
  if (!path.startsWith('/')) return '/:redacted';
  const result = '/' + path.split('/').filter(Boolean).map(segment => {
    let part;
    try { part = decodeURIComponent(segment); } catch { return ':redacted'; }
    if (/^:[a-zA-Z_][\w]*$/.test(part) || /^\{[a-zA-Z_][\w]*\}$/.test(part)) return part;
    if (/^[GCM][A-Z2-7]{39,}$/.test(part)) return ':address';
    if (/^\d+$/.test(part) || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(part)) return ':id';
    if (/^(?:0x)?[0-9a-f]{24,}$/i.test(part)) return ':hash';
    return part.length <= 48 && /^[a-zA-Z][a-zA-Z_-]*$/.test(part) ? part : ':redacted';
  }).join('/');
  return result.length > 1023 ? '/:redacted' : result;
}

module.exports = { normalizeRoute };
