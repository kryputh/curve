'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');const {playwright}=require('../../scripts/export.cjs');
const root=path.resolve(__dirname,'../..'),previewOnly=process.argv.includes('--preview');const only=process.argv.find(x=>x.startsWith('--only='))?.slice(7);
const server=http.createServer((req,res)=>{let f;try{f=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname))}catch{res.writeHead(400).end();return}if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(f,(e,b)=>{if(e){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'})[path.extname(f)]||'application/octet-stream'});res.end(b)})});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const {chromium}=playwright();const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const stamp=new Date().toISOString().replace(/[:.]/g,'-');
 for(const item of [{name:'cdk',width:1600,height:800,dpr:2.56,label:'cdk-glass'},{name:'traffic',width:1200,height:1140,dpr:3,label:'stellar-app-traffic'}]){
  if(only&&only!==item.name)continue;
  const page=await browser.newPage({viewport:{width:item.width,height:item.height},deviceScaleFactor:previewOnly?1:item.dpr});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/06-working/two-launch-posts/${item.name}.html`,{waitUntil:'load'});
  await page.waitForFunction(()=>window.__artReady||window.__artError,null,{timeout:90000});
  const checks=await page.evaluate(async()=>{await document.fonts.ready;return {ready:window.__artReady,error:window.__artError,fonts:document.fonts.check('400 72px Inter'),...window.__checks}});
  if(!checks.ready||checks.error||errors.length||!checks.fonts)throw Error(JSON.stringify({errors,checks}));
  const out=previewOnly?path.join(__dirname,`${item.name}-proof.png`):path.join(root,'05-exports/x',`curve-${item.label}-${stamp}.png`);
  await page.screenshot({path:out});
  let preview=out;if(!previewOnly){preview=out.replace('.png','-preview.png');await page.screenshot({path:preview,scale:'css'});fs.writeFileSync(out.replace('.png','.json'),JSON.stringify({pixels:[Math.round(item.width*item.dpr),Math.round(item.height*item.dpr)],checks,method:item.name==='cdk'?'Original Three.js glass and exact Curve arc geometry; editable HTML typography':'Original native-resolution Canvas illustration; real browser SVGs; editable type',preview},null,2))}
  console.log(JSON.stringify({name:item.name,out,preview,bytes:fs.statSync(out).size,checks}));await page.close();
 }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e.stack);server.close();process.exitCode=1});
