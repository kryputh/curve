import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {loadConfigFromFile} from 'vite';
import {customReportingPeriod} from '../src/dev/reportingPeriod.ts';

const configFile = fileURLToPath(new URL('../vite.config.ts', import.meta.url));
const indexHtml = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('normal development and layout use separate entries and API ports', async () => {
  for (const mode of ['development', 'demo', 'layout']) {
    const loaded = await loadConfigFromFile({command: 'serve', mode}, configFile);
    assert.ok(loaded);
    const {config} = loaded;
    const entryPlugin = config.plugins.find(plugin => plugin.name === 'curve-development-entry');
    assert.equal(entryPlugin.transformIndexHtml.order, 'pre');
    const html = entryPlugin.transformIndexHtml.handler(indexHtml);
    const layout = mode === 'layout';
    const entry = layout ? '/src/main.tsx' : '/src/dev/main.tsx';
    const otherEntry = layout ? '/src/dev/main.tsx' : '/src/main.tsx';
    assert.ok(html.includes(`src="${entry}"`), `${mode} entry`);
    assert.ok(!html.includes(`src="${otherEntry}"`), `${mode} must not load the other UI`);
    assert.equal(config.server.port, layout ? 5174 : 5173);
    assert.equal(config.server.strictPort, true);
    assert.equal(config.server.proxy['/api'], `http://127.0.0.1:${layout ? 3002 : 3001}`);
    assert.equal(config.server.proxy['/tracker.js'], config.server.proxy['/api']);
  }
});

test('custom reporting periods use inclusive UTC dates and reject invalid ranges', () => {
  assert.deepEqual(customReportingPeriod('2026-11-01', '2026-11-30'), {
    from: '2026-11-01', to: '2026-11-30', days: 30, query: 'from=2026-11-01&to=2026-11-30',
  });
  assert.equal(customReportingPeriod('2026-12-02', '2026-12-02').days, 1);
  assert.equal(customReportingPeriod('2024-02-29', '2026-02-28').days, 731);
  for (const [from, to] of [
    ['2026-02-30', '2026-03-01'], ['invalid', '2026-12-02'],
    ['2026-12-02', '2026-12-01'], ['2024-01-01', '2026-12-02'],
  ]) assert.throws(() => customReportingPeriod(from, to));
});
