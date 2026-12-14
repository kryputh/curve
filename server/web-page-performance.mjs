import { normalizePath } from './core.mjs';
import { parseWebPageQuery, WEB_PAGE_SOURCE_LIMIT } from './web-pages.mjs';
import { MAX_ACTIVE_VISIBLE_MS } from './web-behaviour.mjs';

const numericFields=['views','visitors','visits','landing_visits','mature_landing_visits','bounces','reported_exposures','valid_duration_samples','duration_sum_ms','capped_duration_samples','invalid_duration_samples','legacy_duration_samples'];
const lexical=(a,b)=>a<b?-1:a>b?1:0;
export function pagePerformanceCount(value) {
  const n=typeof value==='number'?value:typeof value==='string' && /^\d+$/.test(value)?Number(value):NaN;
  if (!Number.isSafeInteger(n) || n<0) throw new Error('Invalid page performance count.');
  return n;
}
function add(a,b) {const n=a+b;if(!Number.isSafeInteger(n))throw new Error('Page performance count overflow.');return n;}

/** Pure grouped-source transformation. Paths must already be privacy normalized. */
export function buildWebPagePerformance(rows,query={},metadata={},diagnostics={leftCensoredVisits:0,ambiguousLandingVisits:0}) {
  const parsed=parseWebPageQuery(query);
  if (!Array.isArray(rows) || rows.length>WEB_PAGE_SOURCE_LIMIT) throw new Error('Invalid page performance rows.');
  const groups=new Map();
  for(const row of rows) {
    if (!row || typeof row!=='object' || Array.isArray(row) || typeof row.path!=='string' || row.path!==normalizePath(row.path)) throw new Error('Invalid safe page performance path.');
    const values=Object.fromEntries(numericFields.map(field=>[field,pagePerformanceCount(row[field])]));
    if (values.visitors>values.visits || values.visits>values.views || values.landing_visits>values.visits || values.mature_landing_visits>values.landing_visits || values.bounces>values.mature_landing_visits) throw new Error('Inconsistent page performance counts.');
    const sampleTotal=add(add(values.valid_duration_samples,values.capped_duration_samples),add(values.invalid_duration_samples,values.legacy_duration_samples));
    if (sampleTotal!==values.reported_exposures || BigInt(values.duration_sum_ms)>BigInt(values.valid_duration_samples)*BigInt(MAX_ACTIVE_VISIBLE_MS-1)) throw new Error('Inconsistent page duration samples.');
    let group=groups.get(row.path);
    if(!group){group={path:row.path,contributions:0,...Object.fromEntries(numericFields.map(field=>[field,0]))};groups.set(row.path,group);}
    group.contributions++;
    for(const field of numericFields)group[field]=add(group[field],values[field]);
  }
  const pages=[...groups.values()].map(row=>{
    const collision=row.contributions>1;
    const validDuration=row.valid_duration_samples>0 && row.invalid_duration_samples===0;
    const bounceRate=row.mature_landing_visits?row.bounces/row.mature_landing_visits*100:null;
    const avgDuration=validDuration?row.duration_sum_ms/row.valid_duration_samples/1000:null;
    return {path:row.path,name:row.path,views:row.views,visitors:collision?null:row.visitors,visits:collision?null:row.visits,bounceRate,avgDuration,
      unavailable:{visitors:collision?'normalized-path-collision-unique-union-unavailable':null,visits:collision?'normalized-path-collision-unique-union-unavailable':null,bounceRate:row.mature_landing_visits?null:'no-mature-observed-landing-cohort',avgDuration:validDuration?null:row.invalid_duration_samples?'invalid-or-incomplete-duration-properties':'no-valid-reported-visible-duration-samples'},
      measurementScope:{views:'complete-normalized-path',sourcePathContributions:row.contributions},
      bounce:{definition:'single-page-observed-source-landing-visit-cohort',landingVisits:row.landing_visits,matureLandingVisits:row.mature_landing_visits,singlePageVisits:row.bounces,rightCensoredVisits:row.landing_visits-row.mature_landing_visits,maturityMinutes:30,provisional:true},
      duration:{definition:'reported-finalized-visible-exposure-mean',sampleCount:row.valid_duration_samples,totalActiveVisibleMs:row.duration_sum_ms,reportedExposures:row.reported_exposures,excludedCapped:row.capped_duration_samples,excludedInvalid:row.invalid_duration_samples,excludedLegacy:row.legacy_duration_samples,provisional:true,allVisitsMeasured:false},
    };
  }).filter(row=>!parsed.search || row.path.toLowerCase().includes(parsed.search.toLowerCase()));
  pages.sort((a,b)=>{const left=a[parsed.sort],right=b[parsed.sort];if(left===null && right!==null)return 1;if(right===null && left!==null)return -1;return (typeof left==='number'?Math.sign(left-right):lexical(left,right))*(parsed.direction==='asc'?1:-1)||lexical(a.path,b.path);});
  const selected=pages.slice(parsed.offset,parsed.offset+parsed.limit);
  return {sourceStatus:'connected',pages:selected,total:pages.length,selectedTotal:pages.length,limit:parsed.limit,offset:parsed.offset,nextOffset:parsed.offset+selected.length<pages.length?parsed.offset+selected.length:null,
    filter:{search:parsed.search},sort:{field:parsed.sort,direction:parsed.direction},
    coverage:{sourceRows:rows.length,sourceLimit:WEB_PAGE_SOURCE_LIMIT,truncated:false,scope:'all-source-paths',orderingScope:'all-matching-normalized-paths',completePagePerformance:false,sourceContract:metadata.sourceContract??null,sourceEngineVerified:metadata.sourceEngineVerified??false,observedThrough:metadata.observedThrough??null,asOf:metadata.asOf??null,
      leftCensoredVisits:pagePerformanceCount(diagnostics.leftCensoredVisits),ambiguousLandingVisits:pagePerformanceCount(diagnostics.ambiguousLandingVisits)},
    units:{views:'pageviews',visitors:'estimated-unique-visitors',visits:'unique-source-visits',bounceRate:'percent',avgDuration:'seconds',activeVisibleMs:'milliseconds'},
    limitations:[
      'Visitors are distinct anonymous source-session estimates within this page/window, not people; daily privacy identifiers are not linked across days.',
      'Normalized-path collisions withhold visitor/visit unions; views, exclusive landing cohorts and duration sums/counts can be merged without summing unique estimates.',
      'Bounce is a provisional stored-source landing-visit cohort with a 30-minute inactivity maturity heuristic, not completed visits. Visits starting before the window and ambiguous first-path ties are excluded.',
      'All bounce context is website-scoped retained pageviews before observedThrough; missing history, late events and source retention can change cohorts. Recent visits are right censored.',
      'Duration is the mean of valid reported finalized visible-exposure samples, not all visits or inter-page gaps. Valid zero is included; 24-hour-capped and legacy samples are excluded; malformed samples withhold the mean.',
      'First hidden state finalizes the sample; idle foreground exposure counts, hidden time and later activity on the same finalized route do not. Open/lost/old instrumentation is missing and coverage is unknown.',
      'No raw paths, query strings, source identifiers, page titles, IP addresses or user agents are returned.',
    ]};
}
