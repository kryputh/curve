const fs = require('node:fs');
const path = require('node:path');
const { playwright } = require('../scripts/export.cjs');

(async () => {
  const { chromium } = playwright();
  const browser = await chromium.launch({channel:'chrome',headless:true});
  const directory = path.join(__dirname, 'signal');
  fs.mkdirSync(directory, {recursive:true});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2});
    await page.emulateMedia({reducedMotion:'reduce'});
    for (const [route, name] of [['web-analytics','web-analytics'],['api-analytics','api-analytics']]) {
      await page.goto(`http://127.0.0.1:5174/#${route}`,{waitUntil:'commit'});
      await page.getByRole('button',{name:route==='web-analytics'?'Web analytics':'API analytics',exact:true}).click();
      await page.locator('main').waitFor({state:'visible'});
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForTimeout(1300);
      await page.screenshot({path:path.join(directory,`${name}-2x.png`),animations:'disabled'});
      console.log(`Captured ${name}: 2880 x 1800 real UI pixels`);
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
