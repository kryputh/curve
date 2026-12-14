import { reportingPeriod, ReportingPeriodError } from './reporting-period.mjs';

export const SCROLL_EVENT = 'curve_scroll_v1';
export const EXPOSURE_EVENT = 'curve_exposure_v2';
export const MAX_ACTIVE_VISIBLE_MS = 86400000;
export const SCROLL_DEPTHS = Object.freeze([0,25,50,75,100]);
export const BEHAVIOUR_ACTIONS = Object.freeze(['documentation_opened','explorer_search','integration_started','report_downloaded']);
const LABELS = ['Documentation opened','Explorer search','Integration started','Report downloaded'];
export const BEHAVIOUR_ROW_LIMIT = 11;

export function parseWebBehaviourQuery(query = {}, now = new Date()) {
  if (!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).some(key => !['days','from','to'].includes(key)) || Object.values(query).some(value => typeof value !== 'string')) throw new ReportingPeriodError('Invalid behaviour query.');
  if (query.days !== undefined && !['1','7','30','90','365','731'].includes(query.days)) throw new ReportingPeriodError('Invalid behaviour days.');
  return reportingPeriod(query,now);
}

function count(value) {
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Invalid behaviour count.');
  return n;
}
function add(a,b) {const n=a+b; if (!Number.isSafeInteger(n)) throw new Error('Behaviour count overflow.'); return n;}

function empty(status,metadata={}) {
  return {
    sourceStatus:status,
    scroll:{availability:'unknown',unavailableReason:'no-recorded-snapshots-or-instrumentation',finalizedInstrumentedExposures:null,observedValidSnapshots:status==='connected'?0:null,invalidSnapshots:status==='connected'?0:null,thresholds:[25,50,75,100].map(depth=>({depth,exposures:null,percent:null}))},
    events:BEHAVIOUR_ACTIONS.map((action,i)=>({action,label:LABELS[i],count:null,availability:'unknown',unavailableReason:'no-recorded-occurrences-or-instrumentation'})),
    measurement:{sourceContract:metadata.sourceContract ?? null,sourceEngineVerified:metadata.sourceEngineVerified ?? false,
      denominator:'delivered-finalized-instrumented-exposures',unit:'exposure-snapshots',provisional:true,allVisitsMeasured:false,peopleMeasured:false,persistentExposureIdentifiers:false,
      limitations:[
        'A snapshot finalizes each route exposure at its first hidden state, pagehide or pathname navigation. Returning to the same hidden-finalized route does not reopen it.',
        'Open exposures, delivery loss, expired challenges and old snippets are missing. No total-visit or instrumentation coverage is inferred.',
        'Counts are delivered snapshots, not unique visits or people. Refresh starts another exposure; SDK memory deduplicates only this document and route exposure.',
        'Depth is the maximum viewport bottom as a share of document height; short pages reach 100 without a scroll gesture. Later content growth cannot undo an earlier threshold.',
        'Snapshot time is collection time at finalization, which may differ from exposure start. Queries use snapshot collection time.',
        'Custom events require an explicit semantic SDK call and count occurrences. Absence cannot distinguish zero usage from missing caller instrumentation.',
      ]},
  };
}

/** Pure transformation of grouped source rows; no identifiers or raw paths. */
export function buildWebBehaviour(rows,metadata={}) {
  if (!Array.isArray(rows) || rows.length > BEHAVIOUR_ROW_LIMIT) throw new Error('Invalid behaviour aggregates.');
  const result=empty('connected',metadata),seen=new Set(),depths=new Map();
  let invalid=0,total=0;
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Invalid behaviour row.');
    const {kind,bucket}=row,key=kind+'|'+bucket,n=count(row.count);
    if (seen.has(key)) throw new Error('Repeated behaviour aggregate.');
    seen.add(key);
    if (kind==='scroll' && SCROLL_DEPTHS.map(String).includes(bucket)) {depths.set(Number(bucket),n);total=add(total,n);}
    else if (kind==='scroll' && bucket==='invalid') invalid=add(invalid,n);
    else if (kind==='action' && BEHAVIOUR_ACTIONS.includes(bucket)) {
      if (n) Object.assign(result.events[BEHAVIOUR_ACTIONS.indexOf(bucket)],{count:n,availability:'observed',unavailableReason:null});
    } else if (kind==='action' && bucket==='invalid') {
      if (n) result.measurement.invalidCustomEvents=n;
    } else throw new Error('Invalid behaviour bucket.');
  }
  Object.assign(result.scroll,{observedValidSnapshots:total,invalidSnapshots:invalid});
  if (invalid) result.scroll.unavailableReason='invalid-or-incomplete-snapshot-properties';
  else if (total) Object.assign(result.scroll,{availability:'observed',unavailableReason:null,finalizedInstrumentedExposures:total,
    thresholds:[25,50,75,100].map(depth=>{let reached=0;for(const [value,n]of depths)if(value>=depth)reached=add(reached,n);return {depth,exposures:reached,percent:reached/total*100};})});
  return result;
}

export function unavailableWebBehaviour(status='unavailable',metadata={}) {
  if (!['unavailable','not-configured','synthetic'].includes(status)) throw new Error('Invalid behaviour status.');
  const result=empty(status,metadata);
  result.scroll.unavailableReason=status;
  result.events.forEach(row=>{row.unavailableReason=status;});
  return result;
}
