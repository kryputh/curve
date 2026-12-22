import { createHash } from 'node:crypto';
import { buildWebMetrics } from './web-metrics.mjs';
import { buildWebPages, WEB_PAGE_SOURCE_LIMIT } from './web-pages.mjs';
import { buildWebTechnology, TECHNOLOGY_SOURCE_LIMIT } from './web-technology.mjs';
import { buildWebLive, WEB_LIVE_COUNTRY_LIMIT, WEB_LIVE_WINDOW_SECONDS } from './web-live.mjs';

let cachedSession;

export class UmamiError extends Error {
  constructor(status) {
    super('Umami request failed');
    this.status = status;
  }
}

export function umamiConfigured() {
  return Boolean(process.env.UMAMI_BASE_URL && process.env.UMAMI_USERNAME && process.env.UMAMI_PASSWORD);
}

// Server-to-server adapter. Credentials and upstream response bodies stay on the server.
async function umamiSession() {
  const timeoutMs = Number(process.env.UMAMI_REQUEST_TIMEOUT_MS || 5000);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 120000) throw new Error('Invalid Umami request timeout');
  const base = new URL(process.env.UMAMI_BASE_URL);
  if (!['http:','https:'].includes(base.protocol) || base.username || base.password) throw new Error('Invalid Umami URL');
  async function request(path, {method='GET',body,token}={}) {
    const res = await fetch(new URL(path,base), {
      method,redirect:'error',signal:AbortSignal.timeout(timeoutMs),
      headers:{...(body && {'Content-Type':'application/json'}),...(token && {Authorization:`Bearer ${token}`})},
      body:body && JSON.stringify(body),
    });
    if (!res.ok) throw new UmamiError(res.status);
    return res;
  }
  const username = process.env.UMAMI_USERNAME, password = process.env.UMAMI_PASSWORD;
  const fingerprint = createHash('sha256').update(JSON.stringify([base.href,username,password])).digest('hex');
  function token() {
    if (!cachedSession || cachedSession.fingerprint !== fingerprint || cachedSession.expires <= Date.now()) {
      const pending = request('/api/auth/login',{method:'POST',body:{username,password}})
        .then(response=>response.json()).then(login=>{
          if (!login.token || login.user?.passwordChangeRequired) throw new Error('Umami account must be initialized');
          return login.token;
        });
      const entry = {fingerprint,expires:Date.now()+240_000,pending};
      cachedSession = entry;
      pending.catch(()=>{if(cachedSession === entry)cachedSession = undefined;});
    }
    return cachedSession.pending;
  }
  return async (path,options) => {
    try { return await request(path,{...options,token:await token()}); }
    catch (error) {
      if (!(error instanceof UmamiError) || error.status !== 401) throw error;
      if (cachedSession?.fingerprint === fingerprint) cachedSession = undefined;
      return request(path,{...options,token:await token()});
    }
  };
}

export async function provisionUmami(project) {
  const request = await umamiSession();
  const path = '/api/websites/'+encodeURIComponent(project.id);
  const name = `Curve ${project.id} — ${project.name}`.slice(0,100);
  const domain = project.domain;
  let website;
  try {
    website = await (await request('/api/websites',{method:'POST',body:{id:project.id,name,domain}})).json();
  } catch (error) {
    if (!(error instanceof UmamiError) || ![400,409].includes(error.status)) throw error;
    // Recover only the property allocated to this project after a lost response or DB rollback.
    website = await (await request(path)).json();
  }
  if (website?.id !== project.id || website.domain !== domain || website.name !== name) {
    throw new Error('Unexpected Umami website');
  }
  return website.id;
}

export async function removeManagedUmami(websiteId) {
  const request = await umamiSession();
  try { await request('/api/websites/'+encodeURIComponent(websiteId),{method:'DELETE'}); }
  catch (error) {
    if (!(error instanceof UmamiError) || error.status !== 404) throw error;
  }
}

export async function fetchUmami(websiteId, startAt, endAt, { hourly = false } = {}) {
  const base=process.env.UMAMI_BASE_URL;
  if(!base || !websiteId) return {status:'not-configured',data:null};
  try {
    const request = await umamiSession();
    const query=`startAt=${new Date(startAt).getTime()}&endAt=${new Date(endAt).getTime()}`;
    const get=async path=>(await request(`/api/websites/${encodeURIComponent(websiteId)}/${path}`)).json();
    const [rawStats,pageviews,pages,referrers,countries,devices,browsers]=await Promise.all([
      get(`stats?${query}`),get(`pageviews?${query}&unit=${hourly ? 'hour' : 'day'}&timezone=UTC`),...['path','referrer','country','device','browser'].map(type=>get(`metrics?${query}&type=${type}&limit=50`))
    ]);
    return {status:'connected',data:buildWebMetrics({
      stats: rawStats,
      pageviews,
      pages,
      referrers,
      countries,
      devices,
      browsers,
    }, {hourly})};
  } catch { return {status:'unavailable',data:null}; }
}

/** One bounded expanded-path request; existing server authentication/401 recovery applies. */
export async function fetchUmamiPages(websiteId, startAt, endAt, query = {}) {
  if (!umamiConfigured() || !websiteId) return {status:'not-configured',data:null};
  try {
    const start = new Date(startAt).getTime(), end = new Date(endAt).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) throw new Error('Invalid page period.');
    const request = await umamiSession();
    const params = new URLSearchParams({type:'path',startAt:String(start),endAt:String(end),limit:String(WEB_PAGE_SOURCE_LIMIT+1),offset:'0'});
    const rows = await (await request(`/api/websites/${encodeURIComponent(websiteId)}/metrics/expanded?${params}`)).json();
    if (!Array.isArray(rows) || rows.length > WEB_PAGE_SOURCE_LIMIT+1) throw new Error('Invalid expanded page response.');
    // An extra row detects the cap without a second source page or unbounded fanout.
    const data = buildWebPages(rows.slice(0,WEB_PAGE_SOURCE_LIMIT),query,{truncated:rows.length > WEB_PAGE_SOURCE_LIMIT});
    return {status:'connected',data};
  } catch { return {status:'unavailable',data:null}; }
}

/** Bounded OS and screen session metrics, independently of the existing overview calls. */
export async function fetchUmamiTechnology(websiteId,startAt,endAt,query = {}) {
  if(!umamiConfigured() || !websiteId) return {status:'not-configured',data:null};
  try {
    const start=new Date(startAt).getTime(),end=new Date(endAt).getTime();
    if(!Number.isFinite(start) || !Number.isFinite(end) || start > end) throw new Error('Invalid technology period.');
    const request=await umamiSession();
    const get=async type=>{
      const params=new URLSearchParams({type,startAt:String(start),endAt:String(end),limit:String(TECHNOLOGY_SOURCE_LIMIT+1),offset:'0'});
      const rows=await(await request(`/api/websites/${encodeURIComponent(websiteId)}/metrics?${params}`)).json();
      if(!Array.isArray(rows) || rows.length > TECHNOLOGY_SOURCE_LIMIT+1) throw new Error('Invalid technology response.');
      return {rows:rows.slice(0,TECHNOLOGY_SOURCE_LIMIT),truncated:rows.length > TECHNOLOGY_SOURCE_LIMIT};
    };
    const [os,screen]=await Promise.all([get('os'),get('screen')]);
    return {status:'connected',data:buildWebTechnology({os:os.rows,screen:screen.rows},query,{osTruncated:os.truncated,screenTruncated:screen.truncated})};
  } catch {return {status:'unavailable',data:null};}
}

/** Aggregate-only recent activity; source parts retain independent failure states. */
export async function fetchUmamiLive(websiteId,{now = new Date()} = {}) {
  if(!umamiConfigured() || !websiteId) {
    const data=buildWebLive({}, {now,activeStatus:'not-configured',countriesStatus:'not-configured'});
    return {status:data.sourceStatus,data};
  }
  try {
    const request=await umamiSession(),base=`/api/websites/${encodeURIComponent(websiteId)}`;
    const params=new URLSearchParams({type:'country',startAt:String(now.getTime()-WEB_LIVE_WINDOW_SECONDS*1000),endAt:String(now.getTime()),limit:String(WEB_LIVE_COUNTRY_LIMIT+1),offset:'0'});
    const [active,countries]=await Promise.allSettled([
      request(`${base}/active`).then(response=>response.json()),
      request(`${base}/metrics?${params}`).then(response=>response.json()).then(rows=>{
        if(!Array.isArray(rows) || rows.length > WEB_LIVE_COUNTRY_LIMIT+1) throw new Error('Invalid live country response.');
        return {rows:rows.slice(0,WEB_LIVE_COUNTRY_LIMIT),truncated:rows.length > WEB_LIVE_COUNTRY_LIMIT};
      }),
    ]);
    const data=buildWebLive({active:active.status === 'fulfilled' ? active.value : undefined,countries:countries.status === 'fulfilled' ? countries.value.rows : undefined},{now,completedAt:new Date(),activeStatus:active.status === 'fulfilled' ? 'connected' : 'unavailable',countriesStatus:countries.status === 'fulfilled' ? 'connected' : 'unavailable',countriesTruncated:countries.status === 'fulfilled' && countries.value.truncated});
    return {status:data.sourceStatus,data};
  } catch {
    const data=buildWebLive({}, {now,completedAt:new Date(),activeStatus:'unavailable',countriesStatus:'unavailable'});
    return {status:data.sourceStatus,data};
  }
}
