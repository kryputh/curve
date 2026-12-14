import test from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../server/core.mjs';
import {ArtifactInputError, MAX_ARTIFACT_BYTES, validateArtifactMetadata, decodeArtifactMetadataHeader, validateArtifactContent, inspectArtifact} from '../server/evidence-artifact.mjs';
const metadata = (patch={}) => ({title:'Monthly report',type:'Report',source:'Web + API',notes:'',filename:'report.json',mime:'application/json',...patch});

test('artifact metadata/header rejects traversal, MIME mismatch, unsupported fields and noncanonical encoding', () => {
  const input=metadata(),encoded=Buffer.from(JSON.stringify(input)).toString('base64url');
  assert.deepEqual(decodeArtifactMetadataHeader(encoded),input);
  assert.throws(()=>validateArtifactMetadata(metadata({filename:'\ud800.json'})),ArtifactInputError);
  for(const value of [metadata({filename:'../report.json'}),metadata({filename:'x\r\n.txt',mime:'text/plain'}),metadata({mime:'text/html'}),metadata({confidence:99}),metadata({filename:'x.exe',mime:'application/octet-stream'}),metadata({filename:'file.constructor',mime:Object.prototype.constructor})]) assert.throws(()=>validateArtifactMetadata(value),ArtifactInputError);
  for(const value of [encoded+'=', '%', Buffer.from('{bad').toString('base64url'),'a'.repeat(12001)]) assert.throws(()=>decodeArtifactMetadataHeader(value),ArtifactInputError);
});

test('artifact byte validation bounds payloads, UTF8, JSON complexity and supported binary signatures', () => {
  for(const bytes of [Buffer.alloc(0),Buffer.alloc(MAX_ARTIFACT_BYTES+1),Buffer.from([255]),Buffer.from('{bad'),Buffer.from('"\\u0000"')]) {
    // Escaped JSON null is legitimate document text; raw binary controls are not.
    if(bytes.toString()==='"\\u0000"') assert.equal(validateArtifactContent(bytes,metadata()).documentIntegrity,'not-claimed');
    else assert.throws(()=>validateArtifactContent(bytes,metadata()),ArtifactInputError);
  }
  assert.throws(()=>validateArtifactContent(Buffer.from('['.repeat(66)+'0'+']'.repeat(66)),metadata()),ArtifactInputError);
  assert.throws(()=>validateArtifactContent(Buffer.from('not-png'),metadata({filename:'image.png',mime:'image/png'})),ArtifactInputError);
  assert.throws(()=>validateArtifactContent(Buffer.from('%PDF-1.7'),metadata({filename:'file.pdf',mime:'application/pdf'})),ArtifactInputError);
  const pdf=Buffer.from('%PDF-1.7\nopaque test document\n%%EOF\n');
  assert.equal(validateArtifactContent(pdf,metadata({filename:'file.pdf',mime:'application/pdf'})).size,pdf.length);
  assert.throws(()=>validateArtifactContent(Buffer.from([97,0,98]),metadata({filename:'file.txt',mime:'text/plain'})),ArtifactInputError);
});

test('artifact inspection separates stored bytes, self-declared integrity and real provenance', () => {
  const content={schemaVersion:'curve-evidence/1',project:{id:'uploaded'},metrics:{apiRequests:999}};
  const document={...content,digest:digest(content)},bytes=Buffer.from(JSON.stringify(document));
  const accepted=validateArtifactContent(bytes,metadata());
  assert.equal(accepted.documentIntegrity,'digest-valid');
  const expected={...metadata(),...accepted};
  const inspection=inspectArtifact(bytes,expected);
  assert.equal(inspection.storageIntegrity,'match');assert.equal(inspection.confidence,null);assert.equal(inspection.trust,'user-supplied');
  const changed=Buffer.from(JSON.stringify({...document,metrics:{apiRequests:1000}}));
  const mismatch=inspectArtifact(changed,expected);
  assert.equal(mismatch.storageIntegrity,'mismatch');assert.equal(mismatch.documentIntegrity,'digest-mismatch');
  assert.equal(inspectArtifact(Buffer.from('{broken'),expected).documentIntegrity,'invalid-format');
});
