'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {spawn,spawnSync}=require('node:child_process');const {once}=require('node:events');
const {playwright}=require('../../scripts/export.cjs');
const root=path.resolve(__dirname,'../..'),encoder=path.join(__dirname,'node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe');
const supplied=process.argv.find(x=>x.startsWith('--audio='));
const audio=supplied?supplied.slice(8):'C:/Users/HP/Downloads/x-twitter-legendtrade-2123477535673520143-launching-legend-capital-detail.mp4';
const preview=process.argv.includes('--preview'),story=process.argv.includes('--story'),referenceCut=process.argv.includes('--reference');
const kind=referenceCut?'reference':story?'story':'short',checks=path.join(__dirname,'checks',kind);
const server=http.createServer((req,res)=>{let f;try{f=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname))}catch{res.writeHead(400).end();return}if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(f,(err,b)=>{if(err){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2','.ttf':'font/ttf','.svg':'image/svg+xml'})[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});res.end(b)})});
function ff(args){const r=spawnSync(encoder,args,{encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024});if(r.status!==0)throw Error(r.stderr)}
(async()=>{
 if(!fs.existsSync(audio))throw Error('Uploaded audio video is missing. Pass --audio=PATH.');
 fs.mkdirSync(checks,{recursive:true});fs.mkdirSync(path.join(root,'05-exports/x'),{recursive:true});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const {chromium}=playwright(),browser=await chromium.launch({channel:'chrome',headless:true});let movie;
 try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/06-working/cdk-film/${referenceCut?'reference':story?'story':'index'}.html`,{waitUntil:'load'});
  const ready=await page.evaluate(()=>window.ready);if(!ready.fontLoaded)throw Error('Inter font failed to load.');
  const fps=30,duration=ready.duration||15,frames=fps*duration;
  const times=ready.previewTimes||[.8,2.7,4.7,6,7.9,10.5,12.8,14.7],observations=[];
  for(let i=0;i<times.length;i++){
   const {data,detail}=await page.evaluate(t=>({detail:window.renderFrame(t),data:document.querySelector('canvas').toDataURL('image/jpeg',.97)}),times[i]);
   fs.writeFileSync(path.join(checks,`${String(i+1).padStart(2,'0')}.jpg`),Buffer.from(data.split(',')[1],'base64'));observations.push(detail);
  }
  if(ready.scenes){for(const scene of ready.scenes){for(const t of [scene.start+.02,scene.end-.02])await page.evaluate(t=>window.renderFrame(t),t)}}
  ff(['-hide_banner','-loglevel','error','-framerate','1','-i',path.join(checks,'%02d.jpg'),'-vf',`scale=640:360,tile=4x${Math.ceil(times.length/4)}`,'-frames:v','1','-y',path.join(checks,'contact.jpg')]);
  fs.writeFileSync(path.join(checks,'preview.json'),JSON.stringify({ready,observations,errors},null,2));
  if(errors.length)throw Error(errors.join('\n'));
  console.log(JSON.stringify({preview:path.join(checks,'contact.jpg'),duration,scenes:ready.scenes?.length||4,fontLoaded:ready.fontLoaded}));
  if(preview)return;
  const stamp=new Date().toISOString().replace(/[:.]/g,'-'),output=path.join(root,'05-exports/x',`cdk-integrate-faster-${duration}s-${referenceCut?"reference-":""}${stamp}.mp4`);
  const args=['-hide_banner','-loglevel','warning','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(fps),'-i','pipe:0','-i',audio,'-map','0:v:0','-map','1:a:0','-t',String(duration),'-c:v','libx264','-preset','fast','-crf','17','-threads','2','-pix_fmt','yuv420p','-vf','setsar=1','-c:a','aac','-b:a','192k','-ar','48000','-af',`afade=t=out:st=${duration-.6}:d=0.6`,'-movflags','+faststart',output];
  movie=spawn(encoder,args,{windowsHide:true,stdio:['pipe','ignore','pipe']});let log='',error;
  movie.stderr.on('data',d=>{log=(log+d.toString()).slice(-6000)});movie.on('error',e=>{error=e});movie.stdin.on('error',e=>{error=e});
  const finished=new Promise((resolve,reject)=>movie.once('close',code=>code===0?resolve():reject(Error('FFmpeg: '+code+' '+log))));finished.catch(()=>{});
  for(let n=0;n<frames;n++){
   if(error)throw error;
   const data=await page.evaluate(t=>{window.renderFrame(t);return document.querySelector('canvas').toDataURL('image/jpeg',.97)},n/fps);
   if(!movie.stdin.write(Buffer.from(data.split(',')[1],'base64')))await once(movie.stdin,'drain');
   if(n%180===0)console.log(`Rendered ${n}/${frames} frames (${(n/fps).toFixed(1)}s)`);
  }
  movie.stdin.end();await finished;
  const report=require('./verify.cjs').verify(output,audio,{duration,fps,times,checks,ready,observations,errors});
  console.log(JSON.stringify({output:report.output,poster:report.poster,seconds:duration,frames:report.decodedFrames,scenes:report.scenes?.length,audioMatch:report.audio.correlation,checks:report.checks},null,2));
 }finally{if(movie&&movie.exitCode===null)movie.kill();await browser.close();server.close()}
})().catch(e=>{console.error(e.stack);server.close();process.exitCode=1});
