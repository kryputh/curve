export const WEB_LIVE_WINDOW_SECONDS = 300;
export const WEB_LIVE_COUNTRY_LIMIT = 1000;
export class WebLiveQueryError extends Error { status = 400; }
const isoCountries = new Set('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' '));
const states = new Set(['connected','not-configured','unavailable','synthetic']);

export function parseWebLiveQuery(query = {}) {
  if(!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).length) throw new WebLiveQueryError('Live web results use a fixed five-minute window and accept no query parameters.');
  return {};
}
function timestamp(value) {
  if(!(value instanceof Date) || !Number.isFinite(value.getTime())) throw new Error('Invalid live source clock.');
  return value.toISOString();
}
function count(value) {
  const raw=value && typeof value === 'object' && !Array.isArray(value) && Object.hasOwn(value,'value') ? value.value : value;
  if(!['number','string'].includes(typeof raw) || typeof raw === 'string' && !/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < 0) throw new Error('Invalid live source count.');
  return Number(raw);
}
function add(left,right) {
  const total=left+right;
  if(!Number.isSafeInteger(total)) throw new Error('Live source count exceeds safe integer range.');
  return total;
}
function activeValue(value) {
  if(!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid active visitor response.');
  return count(value.visitors);
}
function countryValues(rows,truncated) {
  if(!Array.isArray(rows) || rows.length > WEB_LIVE_COUNTRY_LIMIT) throw new Error('Invalid live country response.');
  const groups=new Map(),seen=new Set();let selectedVisitors=0;
  for(const row of rows) {
    if(!row || typeof row !== 'object' || Array.isArray(row) || typeof row.x !== 'string' || !row.x || row.x.length > 128 || seen.has(row.x)) throw new Error('Invalid or repeated live country row.');
    seen.add(row.x);
    const label=isoCountries.has(row.x.toUpperCase()) ? row.x.toUpperCase() : 'Other',visitors=count(row.y);
    groups.set(label,add(groups.get(label) ?? 0,visitors));selectedVisitors=add(selectedVisitors,visitors);
  }
  return {rows:[...groups].map(([country,visitors])=>({country,visitors:truncated ? null : visitors,observedVisitors:visitors,measurementScope:truncated ? 'selected-source-contribution-lower-bound' : 'known-country-session-estimate'})).sort((a,b)=>b.observedVisitors-a.observedVisitors || (a.country < b.country ? -1 : a.country > b.country ? 1 : 0)),knownCountryVisitors:truncated ? null : selectedVisitors,selectedSourceVisitors:selectedVisitors,totalCountries:truncated ? null : groups.size,coverage:{sourceRows:rows.length,sourceLimit:WEB_LIVE_COUNTRY_LIMIT,truncated,orderingScope:truncated ? 'bounded-source-subset' : 'all-known-country-groups'}};
}

/** Independent availability preserves a valid aggregate when the other source read fails. */
export function buildWebLive({active,countries} = {},{now = new Date(),completedAt = now,activeStatus = 'connected',countriesStatus = 'connected',countriesTruncated = false} = {}) {
  const asOf=timestamp(now),completed=timestamp(completedAt);
  if(completedAt < now || !states.has(activeStatus) || !states.has(countriesStatus) || typeof countriesTruncated !== 'boolean') throw new Error('Invalid live source metadata.');
  const window={start:new Date(now.getTime()-WEB_LIVE_WINDOW_SECONDS*1000).toISOString(),end:asOf};
  let visitors=null,countryResult=null;
  if(activeStatus === 'connected') {
    try {visitors=activeValue(active);} catch {activeStatus='unavailable';}
  }
  if(countriesStatus === 'connected') {
    try {countryResult=countryValues(countries,countriesTruncated);} catch {countriesStatus='unavailable';}
  }
  const connected=Number(activeStatus === 'connected')+Number(countriesStatus === 'connected');
  const sourceStatus=connected === 2 ? countriesTruncated ? 'partial' : 'connected' : connected === 1 ? 'partial' : activeStatus === countriesStatus ? activeStatus : 'unavailable';
  return {
    sourceStatus,asOf,intervalSec:WEB_LIVE_WINDOW_SECONDS,recommendedRefreshSeconds:10,window,
    active:{status:activeStatus,visitors,unavailable:activeStatus === 'connected' ? null : activeStatus,measurementScope:'distinct-source-sessions-with-any-website-event-since-upstream-clock-minus-five-minutes',window:{seconds:WEB_LIVE_WINDOW_SECONDS,clock:'upstream-at-query-time',start:null,end:null,upperBoundEnforced:false}},
    countries:{status:countriesStatus === 'connected' && countriesTruncated ? 'partial' : countriesStatus,...(countryResult ?? {rows:[],knownCountryVisitors:null,selectedSourceVisitors:null,totalCountries:null,coverage:{sourceRows:null,sourceLimit:WEB_LIVE_COUNTRY_LIMIT,truncated:false,orderingScope:'unavailable'}}),unavailable:countriesStatus === 'connected' ? null : countriesStatus,window,measurementScope:'distinct-source-session-estimates-with-qualifying-pageview-events-and-known-country'},
    freshness:{readStartedAt:asOf,readCompletedAt:completed,cache:'none',lastEventAt:null,upstreamIngestionLagSeconds:null},
    measurement:{sourceContract:'pinned-umami-postgresql',sourceEngineVerified:false,instantaneousPresence:false,peopleVerified:false,countryPercentages:null},
    limitations:['Active visitors estimate recently active anonymous sessions, not instantaneous online people.','Active and country reads are independent snapshots with different clocks and event scopes; their counts need not agree.','Pinned active SQL uses the upstream clock minus five minutes and has no upper timestamp bound; Curve cannot assert exact active source bounds.','Country metrics exclude custom/performance events and blank geography; active metrics include all website event types.','Country labels describe anonymous-session geography, not precise location or verified identity.','Read completion does not prove event freshness, ingestion completeness or continuous collection.'],
  };
}
