import { parseWebPageQuery } from './web-pages.mjs';

export const TECHNOLOGY_SOURCE_LIMIT = 1000;
export class WebTechnologyQueryError extends Error { status = 400; }
const lexical=(a,b)=>a < b ? -1 : a > b ? 1 : 0;
const osLabels = new Set(['Windows','Windows 10','Windows 10/11','Windows 7','Windows 8','Windows 8.1','Windows XP','Windows Vista','Windows Phone','Windows Mobile','Mac OS','macOS','Android OS','Android','iOS','Linux','Chrome OS','ChromeOS','Ubuntu','Debian','Fedora','FreeBSD','OpenBSD','NetBSD','Sun OS','SunOS','Solaris','BlackBerry OS','BlackBerry','Tizen','KaiOS','HarmonyOS','Fire OS','Firefox OS','webOS','Other']);
const aliases = {'Android OS':'Android','Chrome OS':'ChromeOS','Mac OS':'macOS','Sun OS':'SunOS'};
const widthBins = [
  {key:'below-768',name:'Below 768 px',minWidth:1,maxWidth:767},
  {key:'768-1023',name:'768-1023 px',minWidth:768,maxWidth:1023},
  {key:'1024-1439',name:'1024-1439 px',minWidth:1024,maxWidth:1439},
  {key:'1440-and-above',name:'1440 px and above',minWidth:1440,maxWidth:null},
];

/** Reuse strict UTC dates/bounds; this resource has only label/count ordering. */
export function parseWebTechnologyQuery(query = {}) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) throw new WebTechnologyQueryError('Technology query must be an object.');
  if (query.sort !== undefined && !['name','visitors'].includes(query.sort)) throw new WebTechnologyQueryError('Unsupported technology ordering.');
  try {
    const parsed = parseWebPageQuery({...query,sort:query.sort === 'name' ? 'path' : 'visitors'});
    return {...parsed,sort:query.sort ?? 'visitors'};
  } catch(error) {
    if(error.status === 400) throw new WebTechnologyQueryError(error.message);
    throw error;
  }
}

function count(value) {
  const raw = value && typeof value === 'object' && !Array.isArray(value) && Object.hasOwn(value,'value') ? value.value : value;
  if (!['number','string'].includes(typeof raw) || typeof raw === 'string' && !/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < 0) throw new Error('Invalid technology source count.');
  return Number(raw);
}
function add(left,right) {
  const total=left+right;
  if(!Number.isSafeInteger(total)) throw new Error('Technology source count exceeds safe integer range.');
  return total;
}
function sourceRows(rows) {
  if(!Array.isArray(rows) || rows.length > TECHNOLOGY_SOURCE_LIMIT) throw new Error('Invalid technology source response.');
  const seen=new Set();
  return rows.map(row=>{
    if(!row || typeof row !== 'object' || Array.isArray(row) || typeof row.x !== 'string' || !row.x || row.x.length > 20 || seen.has(row.x)) throw new Error('Invalid or repeated technology source label.');
    seen.add(row.x);return {name:row.x,visitors:count(row.y)};
  });
}

export function screenWidth(value) {
  if(typeof value !== 'string' || !/^(?:0|[1-9]\d{0,4})x(?:0|[1-9]\d{0,4})$/.test(value)) throw new Error('Invalid source screen resolution.');
  const [width,height]=value.split('x').map(Number);
  return width === 0 || height === 0 ? null : width;
}

function dimension(rows,parsed,truncated,sourceCount) {
  const selectedVisitors=rows.reduce((total,row)=>add(total,row.visitors),0);
  const selected=rows.filter(row=>!parsed.search || row.name.toLowerCase().includes(parsed.search.toLowerCase()));
  selected.sort((a,b)=>(parsed.sort === 'visitors' ? Math.sign(a.visitors-b.visitors) : lexical(a.name,b.name))*(parsed.direction === 'asc'?1:-1) || lexical(a.name,b.name));
  const paged=selected.slice(parsed.offset,parsed.offset+parsed.limit).map(row=>({...row,observedVisitors:row.visitors,visitors:truncated ? null : row.visitors,measurementScope:truncated ? 'selected-source-contribution-lower-bound' : 'complete-known-dimension'}));
  return {rows:paged,total:truncated ? null : selected.length,selectedTotal:selected.length,knownDimensionVisitors:truncated ? null : selectedVisitors,selectedSourceVisitors:selectedVisitors,limit:parsed.limit,offset:parsed.offset,nextOffset:parsed.offset+paged.length < selected.length ? parsed.offset+paged.length : null,coverage:{sourceRows:sourceCount,sourceLimit:TECHNOLOGY_SOURCE_LIMIT,truncated,orderingScope:truncated ? 'bounded-source-subset' : 'all-known-dimension-groups',countsScope:truncated ? 'selected-source-contributions' : 'all-known-dimension-sessions'}};
}

/** Pinned PostgreSQL sessions have exactly one OS and screen per session ID. */
export function buildWebTechnology({os,screen},query = {},{osTruncated=false,screenTruncated=false} = {}) {
  const parsed=parseWebTechnologyQuery(query);
  if(typeof osTruncated !== 'boolean' || typeof screenTruncated !== 'boolean') throw new Error('Invalid technology source coverage.');
  const operatingSystemRows=sourceRows(os),screenRows=sourceRows(screen),systems=new Map(),widths=widthBins.map(bin=>({...bin,visitors:0}));
  let unknownScreenVisitors=0,unknownScreenRows=0;
  for(const row of operatingSystemRows) {
    const label=osLabels.has(row.name) ? aliases[row.name] ?? row.name : 'Other';
    systems.set(label,add(systems.get(label) ?? 0,row.visitors));
  }
  for(const row of screenRows) {
    const width=screenWidth(row.name);
    if(width === null) {unknownScreenVisitors=add(unknownScreenVisitors,row.visitors);unknownScreenRows++;continue;}
    const bin=widths.find(bin=>width >= bin.minWidth && (bin.maxWidth === null || width <= bin.maxWidth));
    bin.visitors=add(bin.visitors,row.visitors);
  }
  return {
    sourceStatus:'connected',operatingSystems:dimension([...systems].map(([name,visitors])=>({name,visitors})),parsed,osTruncated,os.length),screenWidths:{...dimension(widths,parsed,screenTruncated,screen.length),unknownScreenVisitors:screenTruncated ? null : unknownScreenVisitors,observedUnknownScreenVisitors:unknownScreenVisitors,excludedSourceRows:unknownScreenRows,exclusionReason:unknownScreenRows ? 'source-reported-zero-screen-dimensions' : null},
    filter:{search:parsed.search},sort:{field:parsed.sort,direction:parsed.direction},
    measurement:{count:'distinct-source-session-estimates',sourceContract:'pinned-umami-postgresql',sourceEngineVerified:false,screen:'window.screen.width',widthUnit:'CSS screen pixels',viewportMeasured:false,peopleMeasured:false,crossDimensionTotal:null},
    limitations:['Counts are distinct source session ID estimates with qualifying pageview events, not visits or verified people.','Missing/blank source dimensions are excluded by Umami; known-dimension counts are not the entire project audience.','Operating system and screen dimensions are separate distributions and must not be added together.','Screen width is reported screen size, not browser viewport width.','Truncated distributions expose observed contributions only; complete group counts and global ordering are unknown.'],
  };
}

export function unavailableWebTechnology(status,query = {}) {
  if(!['not-configured','unavailable','synthetic'].includes(status)) throw new Error('Invalid technology availability state.');
  const parsed=parseWebTechnologyQuery(query);
  const missing=()=>({rows:[],total:null,selectedTotal:null,knownDimensionVisitors:null,selectedSourceVisitors:null,limit:parsed.limit,offset:parsed.offset,nextOffset:null,coverage:{sourceRows:null,sourceLimit:TECHNOLOGY_SOURCE_LIMIT,truncated:false,orderingScope:'unavailable',countsScope:'unavailable'}});
  return {sourceStatus:status,operatingSystems:missing(),screenWidths:{...missing(),unknownScreenVisitors:null,observedUnknownScreenVisitors:null,excludedSourceRows:null,exclusionReason:status},filter:{search:parsed.search},sort:{field:parsed.sort,direction:parsed.direction},unavailable:status === 'synthetic' ? 'synthetic-project-has-no-collected-technology-detail' : status};
}
