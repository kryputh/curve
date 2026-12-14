const HORIZON_ORIGINS=Object.freeze({mainnet:'https://horizon.stellar.org',testnet:'https://horizon-testnet.stellar.org'});
const MAX_TOKEN=18446744073709551615n;
const MAX_BYTES=2*1024*1024;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
export class StellarActivityError extends Error {
  constructor(message,status=400,reason=null){super(message);this.status=status;this.reason=reason;}
}
const invalid=message=>{throw new StellarActivityError(message);};
const unavailable=reason=>{throw new StellarActivityError('Stellar activity is unavailable.',503,reason);};
function token(value){return typeof value==='string'&&/^\d{1,20}$/.test(value)&&BigInt(value)<=MAX_TOKEN;}

/** UI/infrastructure-independent input contract; numeric cursor text stays opaque. */
export function parseStellarActivityQuery(query={}){
  if(!object(query)||Object.keys(query).some(key=>!['limit','order','cursor'].includes(key)))invalid('Unsupported Stellar activity query.');
  const {limit='20',order='desc',cursor=null}=query;
  if(!(typeof limit==='number'?Number.isSafeInteger(limit)&&limit>=1&&limit<=100:typeof limit==='string'&&/^[1-9]\d{0,2}$/.test(limit)&&Number(limit)<=100))invalid('limit must be an integer from 1 to 100.');
  if(!['asc','desc'].includes(order))invalid('order must be asc or desc.');
  if(cursor!==null&&!token(cursor))invalid('cursor must be a numeric paging token of at most 20 digits within uint64 range.');
  // Explicit null is not an HTTP query value and must not bypass validation.
  if(Object.hasOwn(query,'cursor')&&cursor===null)invalid('cursor must be a numeric paging token.');
  return {limit:Number(limit),order,cursor};
}
function integer(value,{nullable=false,positive=false}={}){
  if(nullable&&(value===undefined||value===null))return null;
  if(!Number.isSafeInteger(value)||value<(positive?1:0))unavailable('malformed-response');
  return value;
}
function decimal(value){
  if(value===undefined||value===null)return null;
  // Some historical Horizon examples encode fees as JSON numbers. Only exact
  // safe integers can be converted; large identifiers must arrive as strings.
  if(Number.isSafeInteger(value)&&value>=0)value=String(value);
  if(!token(value))unavailable('malformed-response');return value;
}
function timestamp(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value))unavailable('malformed-response');
  const parsed=new Date(value);
  const canonical=value.includes('.')?value.replace(/\.(\d{1,3})Z$/,(_match,fraction)=>'.'+fraction.padEnd(3,'0')+'Z'):value.replace(/Z$/,'.000Z');
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString()!==canonical)unavailable('malformed-response');
  return parsed.toISOString();
}
function hash(value){if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))unavailable('malformed-response');return value;}
function mapRecord(kind,row){
  if(!object(row)||!token(row.paging_token))unavailable('malformed-response');
  const common={hash:hash(row.hash),pagingToken:row.paging_token};
  if(kind==='transactions'){
    if(typeof row.successful!=='boolean'||typeof row.source_account!=='string'||!/^G[A-Z2-7]{55}$/.test(row.source_account))unavailable('malformed-response');
    return {...common,ledgerSequence:integer(row.ledger,{positive:true}),createdAt:timestamp(row.created_at),successful:row.successful,sourceAccount:row.source_account,
      operationCount:integer(row.operation_count,{nullable:true}),feeChargedStroops:decimal(row.fee_charged)};
  }
  return {...common,sequence:integer(row.sequence,{positive:true}),closedAt:timestamp(row.closed_at),
    successfulTransactionCount:integer(row.successful_transaction_count,{nullable:true}),failedTransactionCount:integer(row.failed_transaction_count,{nullable:true}),
    appliedOperationCount:integer(row.operation_count,{nullable:true}),transactionSetOperationCount:integer(row.tx_set_operation_count,{nullable:true})};
}

/** Pure page projection. Links and all non-allowlisted upstream content are ignored. */
export function buildStellarActivityPage({kind,network,payload,query={},asOf}){
  if(!['transactions','ledgers'].includes(kind))invalid('Unsupported Stellar activity kind.');
  if(!Object.hasOwn(HORIZON_ORIGINS,network))unavailable('unsupported-network');
  const parsed=parseStellarActivityQuery(query);
  if(!object(payload)||!object(payload._embedded)||!Array.isArray(payload._embedded.records)||payload._embedded.records.length>parsed.limit)unavailable('malformed-response');
  const items=payload._embedded.records.map(row=>mapRecord(kind,row));
  let previous=parsed.cursor===null?null:BigInt(parsed.cursor);
  for(const item of items){const current=BigInt(item.pagingToken);if(previous!==null&&(parsed.order==='asc'?current<=previous:current>=previous))unavailable('malformed-response');previous=current;}
  const first=items[0],last=items.at(-1);
  return {network,scope:'network-context-not-project-usage',kind,asOf:timestamp(asOf),items,
    pagination:{...parsed,next:last?{cursor:last.pagingToken,order:parsed.order,limit:parsed.limit}:null,
      previous:first?{cursor:first.pagingToken,order:parsed.order==='asc'?'desc':'asc',limit:parsed.limit}:null}};
}

function configuredOrigins(overrides={}){
  if(!object(overrides)||Object.keys(overrides).some(key=>!Object.hasOwn(HORIZON_ORIGINS,key)))throw new Error('Invalid Horizon origins.');
  return Object.fromEntries(Object.entries({...HORIZON_ORIGINS,...overrides}).map(([network,value])=>{
    const url=new URL(value);
    if(url.origin!==value||url.username||url.password||!(url.protocol==='https:'||(url.protocol==='http:'&&['127.0.0.1','[::1]','localhost'].includes(url.hostname))))throw new Error('Horizon origin must be HTTPS or a loopback HTTP test origin.');
    return [network,url.origin];
  }));
}
async function boundedJson(response){
  const mediaType=response.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase();
  if(!['application/json','application/hal+json'].includes(mediaType))unavailable('malformed-response');
  const length=response.headers.get('content-length');
  if(length!==null){if(!/^\d+$/.test(length))unavailable('malformed-response');if(Number(length)>MAX_BYTES)unavailable('source-response-too-large');}
  const reader=response.body?.getReader();if(!reader)unavailable('malformed-response');
  const chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES)unavailable('source-response-too-large');chunks.push(value);}}
  finally{await reader.cancel().catch(()=>{});}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{unavailable('malformed-response');}
}

/** Server-only origins allow isolated HTTP mocks; clients cannot select a URL. */
export function createHorizonActivityAdapter({origins,timeoutMs=5000}={}){
  const selectedOrigins=configuredOrigins(origins);
  if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>10000)throw new Error('Horizon timeout must be 1..10000 ms.');
  return async({kind,network,query={}})=>{
    if(!['transactions','ledgers'].includes(kind))invalid('Unsupported Stellar activity kind.');
    if(!Object.hasOwn(selectedOrigins,network))unavailable('unsupported-network');
    const parsed=parseStellarActivityQuery(query),url=new URL('/'+kind,selectedOrigins[network]);
    url.searchParams.set('limit',String(parsed.limit));url.searchParams.set('order',parsed.order);
    if(parsed.cursor!==null)url.searchParams.set('cursor',parsed.cursor);
    if(kind==='transactions')url.searchParams.set('include_failed','true');
    const signal=AbortSignal.timeout(timeoutMs);
    try{
      const response=await fetch(url,{headers:{Accept:'application/hal+json, application/json'},redirect:'error',signal});
      if(!response.ok){await response.body?.cancel();unavailable(response.status===429?'rate-limited':'upstream-error');}
      const payload=await boundedJson(response);
      return {...buildStellarActivityPage({kind,network,payload,query,asOf:new Date().toISOString()}),source:{provider:'stellar-horizon',origin:selectedOrigins[network],status:'available'}};
    }catch(error){if(error instanceof StellarActivityError)throw error;unavailable(signal.aborted?'timeout':'unreachable');}
  };
}

export function mountStellarActivity({app,requireAuth,access,origins,timeoutMs}){
  const read=createHorizonActivityAdapter({origins,timeoutMs});
  for(const kind of ['transactions','ledgers'])app.get(`/api/projects/:id/stellar/${kind}`,requireAuth,access,async(req,res)=>{
    res.set('Cache-Control','no-store');
    try{res.json({projectId:req.project.id,...await read({kind,network:req.project.network,query:req.query})});}
    catch(error){if(error instanceof StellarActivityError)return res.status(error.status).json({error:error.message,...(error.reason?{reason:error.reason,network:req.project.network,scope:'network-context-not-project-usage',source:{provider:'stellar-horizon',status:'unavailable'}}:{})});throw error;}
  });
}
