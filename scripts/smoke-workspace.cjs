// Run after npm run build, with Chrome, Playwright and packages/cdk dependencies installed.
// This test uses only an isolated in-memory API. Project keys remain in process.
const { playwright } = require('../social-media/scripts/export.cjs');
const assert = require('node:assert/strict');
(async () => {
  const { createApp } = await import('../server/app.mjs');
  const { app, close } = await createApp({ mode: 'development', dataDir: 'memory://' });
  const listener = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => listener.once('listening', resolve));
  const base = 'http://127.0.0.1:' + listener.address().port;
  process.env.PORT = String(listener.address().port);
  require('node:fs').mkdirSync('output/playwright', { recursive: true });
  const folder = require('node:fs').mkdtempSync('output/playwright/smoke-');
  console.log(folder);
  let b;
  try {
    b = await playwright().chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
    const p = await b.newPage({
      viewport: { width: 1440, height: 874 },
      deviceScaleFactor: process.env.FULL ? 1 : 0.55,
    });
    p.setDefaultTimeout(18000);
    const errors = [];
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message.slice(0, 160));
    });
    p.on('response', (r) => {
      if (r.status() >= 400 && r.url().includes('/api/'))
        console.log('http', r.status(), r.url().split('/').at(-1));
    });
    const get = (s) => p.getByRole('button', { name: s, exact: true }).first();
    const click = async (s) => {
      await get(s).click();
      await p.waitForTimeout(270);
    };
    const shot = async (s) => {
      await p.waitForTimeout(430);
      if (p.viewportSize().width>800 && await p.locator('.overview-ribbed-banner').count()) {
        await p.waitForSelector('.overview-ribbed-art canvas[data-ready]', {timeout:12000});
      }
      await p.screenshot({ path: folder + '/' + s + '.png' });
      console.log(
        s,
        await p
          .locator('.live-scroll')
          .evaluateAll((ns) => ns.map((n) => [n.scrollWidth - n.clientWidth, n.scrollHeight - n.clientHeight])),
      );
    };
    const label = (s) => p.getByLabel(s, { exact: true }).first();
    assert.equal((await (await fetch(base + '/api/health')).json()).mode, 'development');
    await p.goto(base + '/', { waitUntil: 'commit' });
    await p.waitForSelector('.live-ui', { timeout: 50000 });
    await p.waitForTimeout(2100);
    await shot('01-start');
    assert.equal(await p.locator('.signal:disabled').count(), 4);
    await p.locator('.side-projects>button').click();
    await p.locator('.side-projects #project-list').waitFor();
    assert.equal(await p.locator('#project-list button').count(), 1);
    await shot('01-expanded');
    await p.locator('.side-projects>button').click();
    for (const [view, expected] of [
      ['Web analytics', 'Top pages'],
      ['API analytics', 'Endpoint performance'],
      ['Integrations', 'Project connections'],
      ['Reports', 'Report Studio'],
      ['Evidence room', 'Evidence library'],
      ['Team & access', 'Your account'],
      ['Settings', 'Project preferences'],
      ['Data confidence', 'Source coverage'],
      ['Projects', 'Add your first project'],
    ]) {
      await click(view);
      await p.getByText(expected, { exact: true }).filter({ visible: true }).first().waitFor();
      assert.equal(await p.locator('.launch-project').count(), 0);
      if (view === 'Integrations') {
        assert.equal(await get('Create project').count(), 0);
        await click('Website tracking Visits and page views How it works');
      }
      await shot('empty-' + view.split(' ')[0]);
    }
    await click('Add project');
    await click('Cancel');
    await click('Overview');
    await click('Join a project');
    await label('Invitation key').fill('invalid');
    await p.locator('.accept-team button').click();
    await p.locator('.accept-team [role=alert]').waitFor();
    await click('Back to project setup');
    await click('Create project');
    await p.locator('.project-creation').waitFor();
    assert.equal(await p.locator('.curve-sidebar').count(), 1);
    await shot('02-project');
    await click('Continue');
    await p.getByRole('alert').first().waitFor();
    await label('Project name').fill('Orbit Payments');
    await click('Continue');
    await label('Domain').fill('not a host');
    await click('Continue');
    const name = 'orbit.example.org';
    await label('Domain').fill('https://' + name + '/');
    await click('Continue');
    await click('Testnet');
    await click('Continue');
    await shot('03-source');
    await p.getByRole('button', { name: /API telemetry Track/ }).click();
    await click('Continue');
    await shot('04-review');
    await click('Back');
    await click('Back');
    await click('Back');await click('Back');
    assert.equal(await label('Project name').inputValue(), 'Orbit Payments');
    await click('Continue');
    await click('Continue');
    await click('Continue');await click('Continue');
    await click('Create project');
    await label('Project write key').waitFor();
    assert.equal(await label('Project write key').getAttribute('type'), 'password');
    await click('Overview');
    await p.getByText(/Finish saving your private key/).waitFor();
    const secret = await label('Project write key').inputValue();
    await p.getByRole('checkbox').check();
    await click('Set up API');
    await p.waitForSelector('.flow-code');
    await shot('05-connect');
    await click('Installation instructions');
    await shot('06-install');
    await click('Verify connection');
    await click('Check for data');
    await shot('07-check');
    const { initCurve } = require('../packages/cdk');
    const c = initCurve({ endpoint: base + '/api/otlp/v1/metrics', apiKey: secret, serviceName: 'orbit-test' });
    const srv = require('node:http')
      .createServer((req, res) => {
        res.statusCode = req.url === '/status' ? 503 : 200;
        res.end('ok');
      })
      .listen(0, '127.0.0.1');
    await new Promise((r) => srv.once('listening', r));
    try {
      for (let i = 0; i < 12; i++)
        await (
          await fetch(
            'http://127.0.0.1:' + srv.address().port + (i < 8 ? '/accounts' : i === 11 ? '/status' : '/payments'),
          )
        ).text();
      await c.flush();
    } finally {
      srv.close();
      await c.shutdown();
    }
    await click('Check for data');
    await get('Open analytics').waitFor();
    await shot('07-connected');
    await click('Open analytics');
    await p.locator('.signal').first().waitFor();
    assert.equal(await p.locator('.signal>strong').first().innerText(), '12');
    await p.locator('.plot-area').press('ArrowLeft');
    await p.locator('.plot-area').press('End');
    await p.locator('.plot-area').blur();
    await shot('08-traffic');
    await click('Overview');
    await p.waitForSelector('.signal-grid');
    await shot('08-overview');
    await click('Take a tour');
    await shot('08-tour');
    for (let i = 0; i < 8; i++) {
      await p.locator('.tour-pop').getByRole('button', { name: 'Next' }).click();
      await p.waitForTimeout(160);
    }
    await click('Finish tour');
    await click('Projects');
    await shot('09-directory');
    await click('Add project');
    await label('Project name').fill('Wallet');
    await click('Continue');
    await label('Domain').fill('wallet.example.org');
    await click('Continue');await click('Continue');await click('Continue');
    await click('Create project');
    await p.getByRole('checkbox').check();
    await click('Set up website');
    await p.getByText(/Website tracking is unavailable/).waitFor();
    await click('Overview');
    await shot('waiting');
    await click('Projects: Wallet');
    await p.getByRole('button', { name: 'Orbit Payments', exact: true }).click();
    await p.locator('.signal').first().waitFor();
    await p.waitForFunction(() => document.querySelectorAll('.signal>strong')[2]?.innerText === '12');
    await p.locator('.signal').nth(2).click();
    await click('Open analytics');
    await click('Choose date range');
    await click('Last 7 days');
    await p.locator('.plot-area>div:nth-child(7)').waitFor();
    await click('Choose date range');
    const day = (back) => new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);
    const from = day(3),
      to = day(1);
    const selectRange = async () => {
      const start = new Date(from + 'T12:00:00'),
        end = new Date(to + 'T12:00:00');
      const title = p.locator('.report-calendar header strong');
      const month = (d) => d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      if ((await title.innerText()) !== month(start)) await click('Previous month');
      await click(start.toDateString());
      if (month(end) !== month(start)) await click('Next month');
      await click(end.toDateString());
    };
    await selectRange();
    await click('Cancel');
    assert.match(await label('Choose date range').innerText(), /Last 7 days/);
    await click('Choose date range');
    await selectRange();
    await shot('period');
    const request = p.waitForResponse((r) => r.url().includes('/overview?from=' + from + '&to=' + to));
    await click('Apply');
    assert.equal((await request).status(), 200);
    const normalizeSpace = (s) => s.replace(/\s/g, ' ');
    assert.equal(
      normalizeSpace(await label('Choose date range').innerText()),
      normalizeSpace(
        new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).formatRange(
          new Date(from + 'T12:00:00'),
          new Date(to + 'T12:00:00'),
        ),
      ),
    );
    await shot('period-saved');
    await click('Choose date range');
    await click('Last 30 days');
    await p.locator('.plot-area>div:nth-child(30)').waitFor();
    await p.getByRole('button', { name: /Notifications/ }).click();
    await p.getByRole('dialog', { name: 'Workspace notifications' }).waitFor();
    await p.keyboard.press('Escape');

    await click('Team & access');
    await shot('10-team');
    await click('Invite members');
    await label('Full name').fill('Design Review');
    await label('Email address').fill('review@example.org');
    await click('Review invitation');
    await shot('11-invite');
    await click('Create invitation');
    await get('Done').waitFor();
    await click('Done');
    await get('Revoke').waitFor();
    await click('Settings');
    await label('Project name').fill('Orbit Payments Studio');
    await click('Save changes');
    await p.getByText('Preferences saved').first().waitFor();
    await click('Overview');
    await p.reload({ waitUntil: 'commit' });
    await p.getByRole('button', { name: 'Projects: Orbit Payments Studio' }).waitFor();
    await click('Reports');
    const reportTab = name=>p.getByRole('tab',{name,exact:true}).click();
    const generate = async name=>{
      await click('Generate Report');
      await p.getByLabel('Report name').fill(name);
      await click('Generate');
      await p.locator('.ri-reader h2').getByText(name,{exact:true}).or(p.locator('.ri-reader h2').filter({hasText:name})).first().waitFor();
    };
    const download = async name=>{
      const [file]=await Promise.all([p.waitForEvent('download'),get(name).click()]);
      assert.equal(await file.failure(),null);
      assert.match(file.suggestedFilename(),/\.pdf$/);
      assert.equal(require('node:fs').readFileSync(await file.path()).subarray(0,5).toString(),'%PDF-');
    };
    await shot('12-report');
    await generate('Traffic review');
    await shot('13-preview');
    const digest=()=>p.locator('.ri-notes code').textContent();
    const preview=await digest();
    assert.match(preview,/^[\da-f]{64}$/);
    assert.equal(await p.locator('.ri-api tr').first().locator('td').innerText(),'12');
    assert.equal(await p.locator('.ri-web tr').first().locator('td').innerText(),'Unavailable');
    await download('Save PDF');
    await reportTab('Saved Reports');
    await get('View report').waitFor();
    await shot('14-saved');
    await click('View report');
    assert.equal(await digest(),preview);
    await download('Download PDF');
    await reportTab('Report Studio');
    await generate('Service review');
    await download('Save PDF');
    await get('Saved').waitFor();
    const list=p.locator('.ri-list button');
    await list.filter({hasText:'Traffic review'}).click();
    assert.equal(await digest(),preview);
    await download('Download PDF');
    await click('Schedule');
    await p.locator('input[name=recipients]').fill('reports@example.org');
    await click('Save schedule');
    await p.locator('.ri-library strong').filter({hasText:'Traffic review'}).waitFor();
    await shot('14-schedule');
    await p.reload({waitUntil:'commit'});
    await p.locator('.ri-reader h2').filter({hasText:'Service review'}).waitFor();
    await shot('14-studio');
    await p.setViewportSize({width:390,height:844});
    await list.first().waitFor();
    assert.equal(await p.locator('.ri-reader').isVisible(),false);
    await list.filter({hasText:'Traffic review'}).click();
    await get('Back to reports').waitFor();
    assert.equal(await list.first().isVisible(),false);
    await shot('14-mobile-reader');
    assert.equal(await digest(),preview);
    await download('Download PDF');
    await click('Back to reports');
    await list.first().waitFor();
    await shot('14-mobile-list');
    await p.setViewportSize({width:1440,height:874});
    console.log('Report Studio verified');
    for (const [i, v] of [
      'Web analytics',
      'API analytics',
      'Data confidence',
      'Evidence room',
      'Settings',
      'Documentation',
      'Support',
    ].entries()) {
      await click(v);
      await shot(15 + i + '-' + v.split(' ')[0]);
    }
    await click('Overview');
    await p.setViewportSize({ width: 390, height: 844 });
    await shot('mobile');
    await p.locator('.live-menu').click();
    await click('Projects');
    await shot('mobile-directory');
    assert.deepEqual(errors, []);
    console.log('OK');
  } finally {
    await b?.close();
    listener.close();
    await close();
  }
})();
