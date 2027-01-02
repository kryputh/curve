import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const home=mkdtempSync(join(tmpdir(),'cdc-package-'));
const run=(bin,args,options={})=>execFileSync(bin,args,{cwd:root,maxBuffer:16*1024*1024,encoding:'utf8',stdio:['ignore','pipe','pipe'],...options});
try {
 const [pack]=JSON.parse(run('npm',['pack','--ignore-scripts','--json','--pack-destination',home]));
 const archive=join(home,pack.filename);
 writeFileSync(join(home,'package.json'),JSON.stringify({private:true,type:'module'}));
 run('npm',['install','--offline','--ignore-scripts','--no-audit','--no-fund',archive],{cwd:home});
 const files=new Set(pack.files.map(f=>f.path));
 assert(files.has('index.d.ts')&&files.has('cli.mjs')&&files.has('direct.mjs'));
 assert(![...files].some(f=>f.includes('/target/')||f.includes('__pycache__')));
 const consumer=`import CDC,* as api from '@curve/cdc';
import {direct} from './node_modules/@curve/cdc/direct.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
assert.equal(CDC,api.CDC);
for(const [name,spec] of Object.entries(direct)){
 assert.equal(typeof api[name],'function',name);
 const code=readFileSync('./node_modules/@curve/cdc/products/'+name+'.wasm');
 assert(WebAssembly.validate(code),name);
 assert(CDC.inspect(code).methods.some(m=>m.name==='__constructor'));
}
assert.equal(CDC.library.size,4096);
assert(CDC.sectors.list().length>0);
assert(CDC.sectors.find({coverage:'gap'}).every(u=>u.implementations.length===0));
assert.equal(CDC.sectors.contracts('lending').securedloan,api.securedloan);
if(process.env.CURVE_LOCAL==='1'){
 const q=await CDC.quota('package-check',{capacity:3,duration:'1 day'});
 const me=await CDC.account();await q.charge(me,1);assert.equal(await q.left(me),2);
}
console.log('Installed package verified',Object.keys(direct).length,'direct contracts');`;
 writeFileSync(join(home,'consumer.mjs'),consumer);
 const env={...process.env,CURVE_HOME:join(home,'profile')};
 process.stdout.write(run(process.execPath,['consumer.mjs'],{cwd:home,env}));
 const result=JSON.parse(run(process.execPath,['node_modules/@curve/cdc/cli.mjs','library'],{cwd:home,env}));
 assert(result);
 const sector=JSON.parse(run(process.execPath,['node_modules/@curve/cdc/cli.mjs','sectors','wallets'],{cwd:home,env}));
 assert.equal(sector.id,'wallets');
 assert.equal(JSON.parse(run(process.execPath,['node_modules/@curve/cdc/cli.mjs','--version'],{cwd:home,env})),pack.version);
 if(env.CURVE_LOCAL==='1'){
  const made=JSON.parse(run(process.execPath,['node_modules/@curve/cdc/cli.mjs','deploy','quota','cli-check',JSON.stringify({capacity:5,duration:'1 day'})],{cwd:home,env}));
  assert.equal(made.kind,'quota');
  assert.equal(JSON.parse(run(process.execPath,['node_modules/@curve/cdc/cli.mjs','call','cli-check','left',JSON.parse(run(process.execPath,['node_modules/@curve/cdc/cli.mjs','account'],{cwd:home,env}))],{cwd:home,env})),5);
 }
 const info={name:pack.name,version:pack.version,sha512:pack.integrity,size:pack.size,files:pack.entryCount};
 if(process.env.CDC_PACKAGE_REPORT)writeFileSync(resolve(process.env.CDC_PACKAGE_REPORT),JSON.stringify(info,null,2)+'\n');
 console.log(JSON.stringify(info));
}finally{rmSync(home,{recursive:true,force:true});}
