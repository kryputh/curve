import test from 'node:test';
import assert from 'node:assert/strict';
import { ProjectConfigurationError, validateProjectConfiguration } from '../server/project-configuration.mjs';

function throwsStatus(fn, status, label) {
  assert.throws(fn, error => error instanceof ProjectConfigurationError && error.status === status, label);
}

test('normalizes valid project configuration and applies the testnet default', () => {
  assert.deepEqual(validateProjectConfiguration({ name: '  Payment App  ', domain: 'Api.Example.TEST:443' }, { role: 'operator' }), {
    name: 'Payment App', domain: 'api.example.test:443', network: 'testnet',
  });
  assert.deepEqual(validateProjectConfiguration({ name: 'Local', domain: 'LOCALHOST:3001', network: 'mainnet' }, { role: 'operator' }), {
    name: 'Local', domain: 'localhost:3001', network: 'mainnet',
  });
  assert.deepEqual(validateProjectConfiguration({ name: 'IP', domain: '127.0.0.1:65535' }, { role: 'operator' }), {
    name: 'IP', domain: '127.0.0.1:65535', network: 'testnet',
  });
});

test('allows operator-only website binding and normalizes its UUID', () => {
  const id = '12345678-1234-1234-1234-123456789ABC';
  assert.deepEqual(validateProjectConfiguration({ name: 'Bound', domain: 'bound.example', umamiWebsiteId: id }, { role: 'operator' }), {
    name: 'Bound', domain: 'bound.example', network: 'testnet', umamiWebsiteId: id.toLowerCase(),
  });
  throwsStatus(() => validateProjectConfiguration({ name: 'Bound', domain: 'bound.example', umamiWebsiteId: id }, { role: 'tenant' }), 403, 'tenant binding');
});

test('rejects ambiguous values, invalid names, hostnames, ports, networks and UUIDs without echoing input', () => {
  const cases = [
    [{ name: '', domain: 'example.test' }, 'blank name'],
    [{ name: ' '.repeat(81), domain: 'example.test' }, 'long trimmed name'],
    [{ name: ['name'], domain: 'example.test' }, 'array name'],
    [{ name: 'Name', domain: 'https://example.test' }, 'scheme'],
    [{ name: 'Name', domain: 'example.test/path' }, 'path'],
    [{ name: 'Name', domain: 'bad_label.example.test' }, 'underscore'],
    [{ name: 'Name', domain: '-bad.example.test' }, 'leading hyphen'],
    [{ name: 'Name', domain: 'example.test:0' }, 'zero port'],
    [{ name: 'Name', domain: 'example.test:65536' }, 'large port'],
    [{ name: 'Name', domain: 'example.test:not-a-port' }, 'invalid port'],
    [{ name: 'Name', domain: '999.999.999.999' }, 'invalid IPv4 range'],
    [{ name: 'Name', domain: '001.2.3.4' }, 'ambiguous IPv4 leading zero'],
    [{ name: 'Name', domain: '123' }, 'numeric-only hostname'],
    [{ name: 'Name', domain: 'example.test', network: true }, 'boolean network'],
    [{ name: 'Name', domain: 'example.test', network: 'production' }, 'invalid network'],
    [{ name: 'Name', domain: 'example.test', umamiWebsiteId: [] }, 'array UUID'],
    [{ name: 'Name', domain: 'example.test', umamiWebsiteId: 'not-a-uuid' }, 'invalid UUID'],
  ];
  for (const [input, label] of cases) {
    assert.throws(() => validateProjectConfiguration(input, { role: 'operator' }), error => error.status === 400 && !error.message.includes(JSON.stringify(input)), label);
  }
  throwsStatus(() => validateProjectConfiguration(null, { role: 'operator' }), 400, 'null body');
});

test('does not coerce optional website values or permit empty binding values', () => {
  throwsStatus(() => validateProjectConfiguration({ name: 'Name', domain: 'example.test', umamiWebsiteId: '' }, { role: 'operator' }), 400, 'empty UUID');
  throwsStatus(() => validateProjectConfiguration({ name: 'Name', domain: 'example.test', umamiWebsiteId: false }, { role: 'operator' }), 400, 'boolean UUID');
  assert.deepEqual(validateProjectConfiguration({ name: 'Name', domain: 'example.test', umamiWebsiteId: null }, { role: 'operator' }), {
    name: 'Name', domain: 'example.test', network: 'testnet',
  });
});

