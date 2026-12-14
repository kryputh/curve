const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {playwright}=require('./export.cjs');

(async()=>{
 const root=path.resolve(__dirname,'..');
 const types={'.html':'text/html','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
 const server=http.createServer((req,res)=>{
  let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{const data=fs.readFileSync(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'}).end(data);}catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const {chromium}=playwright();const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:4096/1920});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/06-working/cdk-render/index.html`,{waitUntil:'load'});
  await page.waitForFunction(()=>window.__artReady||window.__artError,{},{timeout:60000});
  const checks=await page.evaluate(()=>({ready:window.__artReady,error:window.__artError,fonts:document.fonts.check('600 55px Inter'),logoOnRight:document.querySelector('.brand').getBoundingClientRect().x>960,copyInside:document.querySelector('.copy').getBoundingClientRect().right<1000,codeInside:document.querySelector('.code').scrollWidth<=document.querySelector('.code').clientWidth}));
  if(errors.length||!checks.ready||checks.error||!checks.fonts||!checks.codeInside)throw Error(JSON.stringify({errors,checks}));
  const stamp=new Date().toISOString().replace(/[:.]/g,'-');
  const output=path.join(root,'05-exports/x',`curve-cdk-chrome-${stamp}.png`);
  const preview=output.replace('.png','-preview.png');
  await page.screenshot({path:output});await page.screenshot({path:preview,scale:'css'});
  fs.writeFileSync(output.replace('.png','.json'),JSON.stringify({pixels:{width:4096,height:2304},checks,concept:'CDK chrome type; Interfere SDK V12 reference from Posts',reference:'https://posts.design/m/interfere-we-ve-rebuilt-our-sdks-from-the-2026-10-09',method:'Original Three.js 3D typography and editable HTML; no image generation',preview},null,2));
  console.log(JSON.stringify({output,preview,bytes:fs.statSync(output).size,checks}));
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
