import { createHash } from 'node:crypto';
import { TextDecoder } from 'node:util';
import { digest } from './core.mjs';

export const MAX_ARTIFACT_BYTES = 10 * 1024 * 1024;
const TYPES = new Set(['Report', 'Integration', 'Verification', 'Activity', 'Data export']);
const SOURCES = new Set(['Web + API', 'Web analytics', 'API analytics', 'System']);
const MIME = {pdf:'application/pdf',csv:'text/csv',json:'application/json',txt:'text/plain',md:'text/markdown',html:'text/html',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
export class ArtifactInputError extends Error {
  constructor(message, status = 400) { super(message); this.name = 'ArtifactInputError'; this.status = status; }
}
const fail = message => { throw new ArtifactInputError(message); };
const object = value => value && typeof value === 'object' && !Array.isArray(value);
function text(value, field, max, required = true) {
  if (typeof value !== 'string' || !value.isWellFormed() || value.length > max || (required && !value.trim()) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) fail(`${field} is invalid.`);
  return value.trim();
}
function extension(filename) { return filename.split('.').at(-1).toLowerCase(); }

export function validateArtifactMetadata(input) {
  if (!object(input) || Object.keys(input).some(key => !['title','type','source','notes','filename','mime'].includes(key))) fail('Unsupported artifact metadata.');
  const title = text(input.title, 'title', 160);
  const notes = text(input.notes ?? '', 'notes', 5000, false);
  const filename = text(input.filename, 'filename', 180);
  if (filename === '.' || filename === '..' || /[<>:"/\\|?*\u0000-\u001f\u007f]/.test(filename) || !filename.includes('.')) fail('Use a plain supported filename.');
  const mime = Object.hasOwn(MIME, extension(filename)) ? MIME[extension(filename)] : undefined;
  if (!mime || input.mime !== mime) fail('Filename and supported MIME type must agree.');
  if (!TYPES.has(input.type) || !SOURCES.has(input.source)) fail('Artifact type or source is invalid.');
  return { title, type:input.type, source:input.source, notes, filename, mime };
}

export function decodeArtifactMetadataHeader(header) {
  if (typeof header !== 'string' || header.length === 0 || header.length > 12000 || !/^[A-Za-z0-9_-]+$/.test(header)) fail('Provide canonical base64url X-Curve-Evidence-Metadata.');
  try {
    const bytes = Buffer.from(header, 'base64url');
    if (bytes.toString('base64url') !== header) fail('Metadata encoding is invalid.');
    const decoded = new TextDecoder('utf-8', { fatal:true }).decode(bytes);
    return validateArtifactMetadata(JSON.parse(decoded));
  } catch (error) {
    if (error instanceof ArtifactInputError) throw error;
    fail('Metadata must contain valid UTF-8 JSON.');
  }
}

export const artifactHash = bytes => createHash('sha256').update(bytes).digest('hex');
function utf8(bytes) {
  try { return new TextDecoder('utf-8', { fatal:true }).decode(bytes); }
  catch { fail('Text artifact must contain valid UTF-8.'); }
}
function boundedJson(value) {
  const stack = [[value,0]]; let visited = 0;
  while (stack.length) {
    const [item,depth] = stack.pop();
    if (++visited > 100000 || depth > 64) fail('JSON artifact is too complex.');
    if (item && typeof item === 'object') {
      const children = Object.values(item);
      if (children.length > 100000 - visited) fail('JSON artifact is too complex.');
      for (const child of children) stack.push([child,depth+1]);
    }
  }
}
function documentIntegrity(bytes, mime) {
  if (mime !== 'application/json') return 'not-applicable';
  let value;
  try { value = JSON.parse(utf8(bytes)); } catch (error) { if (error instanceof ArtifactInputError) throw error; fail('JSON artifact is malformed.'); }
  boundedJson(value);
  if (!object(value) || !['curve-report/1','curve-evidence/1'].includes(value.schemaVersion)) return 'not-claimed';
  const {digest:supplied,...content} = value;
  return typeof supplied === 'string' && /^[a-f0-9]{64}$/.test(supplied) && digest(content) === supplied ? 'digest-valid' : 'digest-mismatch';
}

/** Header/signature checks are not a malware scan, image decode or provenance attestation. */
export function validateArtifactContent(input, metadata) {
  const normalized = validateArtifactMetadata(metadata);
  if (!(input instanceof Uint8Array) || input.byteLength === 0 || input.byteLength > MAX_ARTIFACT_BYTES) fail('Artifact must contain 1 byte through 10 MiB.');
  const bytes = Buffer.from(input);
  const ext = extension(normalized.filename);
  if (ext === 'pdf' && (!bytes.subarray(0,5).equals(Buffer.from('%PDF-')) || !bytes.subarray(Math.max(0,bytes.length-1024)).includes(Buffer.from('%%EOF')))) fail('PDF header/footer is missing.');
  if (ext === 'png' && (bytes.length < 24 || !bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) || bytes.toString('ascii',12,16) !== 'IHDR')) fail('PNG signature is invalid.');
  if ((ext === 'jpg' || ext === 'jpeg') && (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)) fail('JPEG signature is invalid.');
  if (ext === 'webp' && (bytes.length < 12 || bytes.toString('ascii',0,4) !== 'RIFF' || bytes.toString('ascii',8,12) !== 'WEBP' || bytes.readUInt32LE(4) !== bytes.length-8)) fail('WebP signature is invalid.');
  if (normalized.mime.startsWith('text/') || ext === 'json') {
    const value = utf8(bytes);
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) fail('Text artifact contains binary control characters.');
  }
  return { sha256:artifactHash(bytes), size:bytes.length, documentIntegrity:documentIntegrity(bytes, normalized.mime) };
}

export function inspectArtifact(input, expected) {
  const bytes = input instanceof Uint8Array ? Buffer.from(input) : Buffer.alloc(0);
  const actualSha256 = artifactHash(bytes);
  let claimed = 'invalid-format';
  try {
    const metadata = {title:'Inspection',type:'Report',source:'System',notes:'',filename:expected.filename,mime:expected.mime};
    claimed = validateArtifactContent(bytes, metadata).documentIntegrity;
  } catch (error) { if (!(error instanceof ArtifactInputError)) throw error; }
  return {
    storageIntegrity: bytes.length === expected.size && actualSha256 === expected.sha256 ? 'match' : 'mismatch',
    documentIntegrity:claimed, actualSha256, confidence:null, trust:'user-supplied',
    limitation:'Storage hashes and self-declared document digests do not verify genuine usage, document provenance, schema conformance or malware safety.',
  };
}
