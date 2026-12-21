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

  let browser;
  try{
    browser=await playwright().chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
    const p=await browser.newPage({viewport:{width:1366,height:768}});
    p.setDefaultTimeout(12000);
    const errors=[];
    p.on('pageerror',err=>{console.log(err.message);errors.push(err.message)});
    p.on('response',response=>{if(response.status()>=400&&response.url().includes('/api/'))errors.push(response.status()+' '+new URL(response.url()).pathname)});
    const go=async hash=>{console.log(hash);await p.evaluate(value=>location.hash=value,hash)};
    const click=async name=>p.getByRole('button',{name,exact:true}).first().click();
    await p.goto(base+'/#overview',{timeout:90000});
    await p.locator('.overview-growth-dial').waitFor();
    assert.match(await p.locator('.overview-growth-dial').getAttribute('aria-label'),/0 percent/);
    await go('reports');
    await p.getByText(/^No reports available/).first().waitFor();
    await p.getByText('Scheduled Reports',{exact:true}).first().click();
    await p.locator('.ri-library').waitFor();
    assert.equal(await p.getByText('No reports available.',{exact:true}).count(),0);
    await p.getByRole('button',{name:'Add schedule'}).first().click();
    await p.getByText('No reports available.',{exact:true}).first().waitFor();
    await go('team-access');
    await p.getByRole('button',{name:'Invite members'}).waitFor();
    await go('web-analytics');
    await p.locator('.wa-traffic').waitFor();
    for(const name of ['Pages','Audience','Behaviour','Technology','Geography']){
      await p.getByText(name,{exact:true}).first().click();
      await p.waitForTimeout(250);
    }
    await go('api-analytics');
    await p.getByText('No endpoints yet').waitFor();
    await go('evidence-room');
    await p.locator('.evidence-room-view').waitFor();
    assert.doesNotMatch(await p.locator('.evidence-room-view').innerText(),/Sample|API Integration Proof/);
    await go('data-confidence');
    await p.locator('.cf-profile').waitFor();
    assert.doesNotMatch(await p.locator('.confidence-view').innerText(),/Sample|Preview/);
    console.log('Empty workspace, zero dial, reports, team, web tabs, API, evidence and confidence passed');
    await go('projects');
    await click('Add project');
    await p.getByLabel('Project name').fill('Orbit Payments');
    await click('Continue');
    await p.getByLabel('Domain').fill('orbit.example.org');
    await click('Continue');await click('Testnet');await click('Continue');
    await p.getByRole('button',{name:/API telemetry Track/}).click();
    await click('Continue');await click('Create project');
    const secret=await p.getByLabel('Project write key').inputValue();
    await p.getByRole('checkbox').first().check();
    await p.getByRole('button',{name:/Set up API/}).first().click();
    await p.locator('.source-grid').waitFor();
    console.log('Project creation, key confirmation and setup passed');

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
    await go('overview');
    await p.locator('.overview-metric-card').nth(2).getByText('12',{exact:true}).first().waitFor();
    await go('api-analytics');
    await p.locator('.api-endpoint-identity').first().waitFor();
    await p.locator('.api-request-history i').first().waitFor({state:'attached'});
    await p.locator('.api-endpoint-identity').first().click();
    await p.locator('.api-endpoint-dialog[open]').waitFor();
    console.log('12 CDK requests on Overview and endpoint history passed');
    await p.keyboard.press('Escape');
    await go('reports');
    await click('Generate Report');
    await p.getByLabel('Report name').fill('Traffic review');
    await click('Generate');
    await p.locator('.ri-reader h2').filter({hasText:'Traffic review'}).first().waitFor();
    assert.equal(await p.locator('.ri-api tr:has(th:text-is("Requests")) td').innerText(),'12');
    assert.equal(await p.locator('.ri-web tr:has(th:text-is("Page views")) td').innerText(),'Unavailable');
    const [file]=await Promise.all([p.waitForEvent('download',{timeout:60000}),click('Save PDF')]);
    assert.equal(await file.failure(),null);
    assert.equal(require('node:fs').readFileSync(await file.path()).subarray(0,5).toString(),'%PDF-');
    await p.getByRole('tab',{name:'Saved Reports',exact:true}).click();
    await p.getByRole('button',{name:'View report'}).first().waitFor();
    console.log('Report generation, API counts, unavailable web metrics, PDF and saved library passed');
    await go('team-access');
    await p.locator('main').getByText('Account owner',{exact:true}).first().waitFor();
    await go('web-analytics');
    for(const name of ['Pages','Audience','Behaviour','Technology','Geography']){
      await p.getByText(name,{exact:true}).first().click();
      await p.waitForTimeout(500);
    }
    await go('data-confidence');
    await p.locator('.cf-integrity').getByText('12 requests').waitFor();
    await go('evidence-room');
    await p.locator('.evidence-room-view').waitFor();
    await p.waitForTimeout(500);
    const another=await fetch(base+'/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Second project',domain:'second.example.org'})});
    assert.ok(another.ok);
    const other=(await another.json()).project;
    await p.goto(base+'/?project='+other.id+'#overview');
    const value=p.locator('.overview-metric-card').nth(2);
    await value.getByText('0',{exact:true}).first().waitFor();
    await p.getByRole('button',{name:'Projects: Second project'}).click();
    await p.getByRole('button',{name:'Orbit Payments',exact:true}).click();
    await value.getByText('12',{exact:true}).first().waitFor();
    console.log('Switch from empty project to measured project passed');
    assert.deepEqual(errors,[]);

  }catch(e){console.log((await browser?.contexts()[0]?.pages()[0]?.locator("main").last().innerText({timeout:1000}))?.slice(-280));throw e}finally{
    await browser?.close();
    listener.closeAllConnections();
    await new Promise(resolve=>listener.close(resolve));
    await close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
