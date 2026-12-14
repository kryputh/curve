const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

function playwright() {
  try { return require('playwright'); } catch {}
  const cache = path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx');
  if (fs.existsSync(cache)) {
    for (const item of fs.readdirSync(cache)) {
      const candidate = path.join(cache, item, 'node_modules', 'playwright');
      if (fs.existsSync(candidate)) return require(candidate);
    }
  }
  throw new Error('Playwright is required. Install it and local Chrome before exporting.');
}

module.exports = { playwright };

if (require.main === module) (async () => {
  const root = path.resolve(__dirname, '..');
  const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  const presets = read('02-presets/export-presets.json');
  const name = process.argv[2] || 'x-landscape';
  const preset = presets[name];
  if (!preset) throw new Error(`Unknown preset. Choose: ${Object.keys(presets).join(', ')}`);
  const variant = process.argv[3] || 'showcase';
  const templates = { showcase: ['x-product-showcase.html', 'content.json'], momentum: ['x-metrics-momentum.html', 'metrics-momentum.json'], signal: ['x-product-signal.html', 'signal.json'] };
  if (!templates[variant]) throw new Error(`Unknown design: ${variant}`);
  const [template, contentFile] = templates[variant];
  const content = read(`03-templates/${contentFile}`);
  const tokens = read('02-presets/tokens.json');
  const { chromium } = playwright();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: preset.layoutWidth, height: preset.layoutHeight }, deviceScaleFactor: preset.width / preset.layoutWidth });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route(/^https?:/, route => route.abort());
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(root, '03-templates', template)).href);
    await page.evaluate(({ content, tokens }) => {
      for (const [key, value] of Object.entries(content)) {
        const element = document.querySelector(`[data-content="${key}"]`);
        if (!element) continue;
        if (element instanceof HTMLImageElement) element.src = value;
        else element.textContent = value;
      }
      const poster = document.querySelector('.poster');
      for (const [key, value] of Object.entries(tokens.palette)) poster.style.setProperty(`--${key}`, value);
      const heading = document.querySelector('.copy h1');
      heading.style.fontFamily = tokens.typography.headline;
      heading.style.fontWeight = tokens.typography.headlineWeight;
      document.querySelector('.copy p').style.fontFamily = tokens.typography.support;
    }, { content, tokens });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(image => image.decode()));
    });
    const checks = await page.evaluate(() => {
      const logo = document.querySelector('.brand').getBoundingClientRect();
      const title = document.querySelector('.copy h1').getBoundingClientRect();
      const poster = document.querySelector('.poster');
      const copy = document.querySelector('.copy').getBoundingClientRect();
      const screen = document.querySelector('.screen-web').getBoundingClientRect();
      return { logoOnRight: logo.x > innerWidth / 2, titleWithinCanvas: title.bottom < innerHeight && title.right < innerWidth, copyBeforeScreens: copy.bottom <= screen.top - 8, width: poster.clientWidth, height: poster.clientHeight, fontLoaded: document.fonts.check('500 16px Inter') };
    });
    if (errors.length || !checks.logoOnRight || !checks.titleWithinCanvas || !checks.copyBeforeScreens || !checks.fontLoaded) throw new Error(JSON.stringify({ errors, checks }));
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(root, '05-exports/x', `curve-${variant === 'showcase' ? '' : `${variant}-`}${name}-${stamp}.png`);
    await page.screenshot({ path: file, animations: 'disabled' });
    const preview = file.replace(/\.png$/, '-preview.png');
    await page.screenshot({ path: preview, scale: 'css', animations: 'disabled' });
    fs.writeFileSync(file.replace(/\.png$/, '.json'), JSON.stringify({ preset: name, variant, pixels: { width: preset.width, height: preset.height }, content, checks, method: 'Local HTML/CSS rendering with original assets; no image generation' }, null, 2));
    console.log(JSON.stringify({ file, preview, bytes: fs.statSync(file).size, checks }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
