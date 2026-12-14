import { createHash } from 'node:crypto';

// Version 2 is a separate immutable collection asset. Version 1 remains served.
export const pagePerformanceHelper = `(() => {
  if (window.curveBehaviour) return;
  const script = document.currentScript;
  const website = script?.dataset.websiteId;
  const host = script?.dataset.hostUrl;
  const domain = script?.dataset.domain;
  if (!website || !host || !domain || (location.host !== domain && location.hostname !== domain)) return;
  const actions = ['documentation_opened','explorer_search','integration_started','report_downloaded'];
  const optedOut = () => navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true;
  const visible = () => document.visibilityState === 'visible';
  const options = {credentials:'omit', cache:'no-store', redirect:'error', referrerPolicy:'no-referrer', keepalive:true};
  let exposure, frame = false, customInFlight = 0;
  function clock() {
    try { const value = performance.now(); return Number.isFinite(value) && value >= 0 ? value : null; }
    catch { return null; }
  }
  function duration(state) {
    const end = clock();
    return state.startedAt === null || end === null || end < state.startedAt ? null : Math.min(86400000, Math.floor(end-state.startedAt));
  }
  async function request(url, config, readJson = false) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(url, {...config, signal:controller.signal});
      return readJson ? {ok:response.ok, data:response.ok ? await response.json() : null} : response;
    } finally { clearTimeout(timer); }
  }
  async function challenge() {
    if (optedOut()) return null;
    try {
      const response = await request(host + '/api/web-challenge?website=' + encodeURIComponent(website), options, true);
      if (!response.ok || optedOut()) return null;
      const result = response.data;
      return typeof result.token === 'string' ? {token:result.token, expires:Date.now()+25000} : null;
    } catch { return null; }
  }
  function prepare(state) {
    if (!state || state.done || optedOut() || !visible() || state.pending || Date.now() < state.nextAttempt) return;
    if (state.token?.expires > Date.now()) return;
    state.nextAttempt = Date.now()+5000;
    state.pending = challenge().then(token => { state.token = token; state.pending = null; return token; });
  }
  async function send(name, data, path, ready) {
    if (optedOut()) return;
    try {
      const ticket = ready?.expires > Date.now() ? ready : await (ready?.then ? ready : challenge());
      if (!ticket || ticket.expires <= Date.now() || optedOut()) return;
      const payload = {website, hostname:location.hostname, url:path, name, curveChallenge:ticket.token};
      if (data) payload.data = data;
      if (typeof navigator.language === 'string' && /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(navigator.language)) payload.language = navigator.language.slice(0,35);
      const dimensions = typeof screen === 'object' ? screen.width+'x'+screen.height : '';
      if (/^\\d{1,5}x\\d{1,5}$/.test(dimensions)) payload.screen = dimensions;
      await request(host + '/api/send', {...options, method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({type:'event',payload})});
    } catch { /* Analytics failure is nonblocking and is never retried. */ }
  }
  function snapshot(state) {
    const ms = duration(state);
    const ready = state.token?.expires > Date.now() ? state.token : state.pending;
    void send(ms === null ? 'curve_scroll_v1' : 'curve_exposure_v2',
      ms === null ? {depth:state.depth} : {depth:state.depth,activeVisibleMs:ms},state.path,ready);
  }
  function sample(finalGeometry = false) {
    if (!exposure || exposure.done || (!visible() && !finalGeometry) || optedOut()) return;
    const height = Math.max(document.documentElement?.scrollHeight || 0, document.body?.scrollHeight || 0, window.innerHeight || 0);
    if (height > 0 && window.innerHeight > 0) {
      const percent = Math.min(100, Math.max(0, ((window.scrollY || 0)+window.innerHeight)/height*100));
      exposure.depth = Math.max(exposure.depth, ...[0,25,50,75,100].filter(n => n <= percent));
    }
    prepare(exposure);
  }
  function schedule() {
    if (frame || !visible() || optedOut()) return;
    frame = true;
    requestAnimationFrame(() => { frame = false; sample(); });
  }
  function begin() {
    const started = visible() && !optedOut();
    exposure = {path:location.pathname, depth:0, done:false, started, startedAt:started ? clock() : null, token:null, pending:null, nextAttempt:0};
    if (started) { sample(); prepare(exposure); }
  }
  function finalize() {
    if (!exposure || exposure.done) return;
    sample(true);
    exposure.done = true;
    if (exposure.started && !optedOut()) snapshot(exposure);
  }
  function routeChanged() {
    if (location.pathname === exposure.path) return;
    const previous = exposure;
    exposure = null;
    if (!previous.done && previous.started && !optedOut()) { previous.done = true; snapshot(previous); }
    begin(); schedule();
  }
  for (const method of ['pushState','replaceState']) {
    const original = history[method];
    history[method] = function(...args) {
      sample();
      const result = original.apply(this,args);
      routeChanged();
      return result;
    };
  }
  window.addEventListener('popstate',routeChanged);
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule,{passive:true});
  if (typeof ResizeObserver === 'function' && document.documentElement) new ResizeObserver(schedule).observe(document.documentElement);
  window.addEventListener('pagehide',finalize);
  document.addEventListener('visibilitychange',() => {
    if (!visible()) finalize();
    else if (exposure && !exposure.done && !exposure.started && !optedOut()) { exposure.started = true; exposure.startedAt = clock(); sample(); }
  });
  window.curveBehaviour = Object.freeze({version:2, track:function(action) {
    if (arguments.length !== 1 || !actions.includes(action) || optedOut() || !visible() || customInFlight >= 8) return false;
    customInFlight++;
    void send(action, null, location.pathname).finally(() => {customInFlight--;});
    return true;
  }});
  begin();
})();`;

export const pagePerformanceHelperIntegrity='sha384-'+createHash('sha384').update(pagePerformanceHelper).digest('base64');
export const pagePerformanceHelperPath='/vendor/curve-behaviour-v2-'+createHash('sha256').update(pagePerformanceHelper).digest('hex').slice(0,16)+'.js';
export function mountPagePerformanceHelper(app) {
  app.get(pagePerformanceHelperPath,(_req,res)=>res.set({'Access-Control-Allow-Origin':'*','Cache-Control':'public, max-age=31536000, immutable'}).type('application/javascript').send(pagePerformanceHelper));
}
