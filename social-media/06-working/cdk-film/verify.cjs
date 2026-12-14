'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const encoder=path.join(__dirname,'node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe');
const reference='C:/Users/HP/Downloads/x-twitter-legendtrade-2123477535673520143-launching-legend-capital-detail.mp4';
function ff(args,binary=false){const r=spawnSync(encoder,['-hide_banner',...args],{windowsHide:true,encoding:binary?undefined:'utf8',maxBuffer:16*1024*1024});if(r.status!==0)throw Error(String(r.stderr));return r}
function durationFrom(s){const m=s.match(/Duration: (\d+):(\d+):(\d+\.\d+)/);if(!m)throw Error('No duration found');return Number(m[1])*3600+Number(m[2])*60+Number(m[3])}
function audioMatch(a,b,seconds){
 const decode=f=>ff(['-loglevel','error','-i',f,'-t',String(seconds),'-vn','-ac','1','-ar','12000','-f','s16le','pipe:1'],true).stdout;
 const x=decode(a),y=decode(b),n=Math.min(x.length,y.length)/2;let dot=0,xx=0,yy=0;
 for(let i=0;i<n;i++){const p=x.readInt16LE(i*2),q=y.readInt16LE(i*2);dot+=p*q;xx+=p*p;yy+=q*q}if(!xx||!yy)throw Error('Silent audio');return dot/Math.sqrt(xx*yy);
}
function verify(file,source=reference,opt={}){
 const duration=opt.duration||15,fps=opt.fps||30,expected=duration*fps;
 const meta=spawnSync(encoder,['-hide_banner','-i',file],{windowsHide:true,encoding:'utf8'}).stderr;
 const container=durationFrom(meta);if(Math.abs(container-duration)>.06||!meta.includes('1920x1080')||!meta.includes(`${fps} fps`)||!meta.includes('Audio: aac'))throw Error('Incorrect output streams: '+meta);
 const decode=ff(['-i',file,'-f','null','-']).stderr;const frames=Number([...decode.matchAll(/frame=\s*(\d+)/g)].at(-1)?.[1]);if(frames!==expected)throw Error(`Decoded ${frames}; expected ${expected}`);
 const correlation=audioMatch(file,source,duration-.8);if(correlation<.98)throw Error('Soundtrack does not match supplied audio: '+correlation);
 const poster=file.replace(/\.mp4$/,'-poster.png'),posterTime=opt.ready?.posterTime||duration-1.2;
 ff(['-loglevel','error','-ss',String(posterTime),'-i',file,'-frames:v','1','-y',poster]);
 const checks=opt.checks||path.join(__dirname,'checks'),times=opt.times||[.8,2.7,4.7,6,7.9,10.5,12.8,14.7];fs.mkdirSync(checks,{recursive:true});
 const picks=times.map(t=>`eq(n\\,${Math.min(expected-1,Math.round(t*fps))})`).join('+');
 ff(['-loglevel','error','-i',file,'-vf',`select=${picks},scale=640:360,tile=4x${Math.ceil(times.length/4)}`,'-frames:v','1','-y',path.join(checks,'encoded-contact.jpg')]);
 const report={name:path.basename(file,'.mp4'),durationSeconds:duration,containerDurationSeconds:container,width:1920,height:1080,fps,decodedFrames:frames,bytes:fs.statSync(file).size,fullName:opt.ready?.fullName,scenes:opt.ready?.scenes,audio:{source:path.basename(source),start:0,end:duration,fadeOutSeconds:.6,correlation,privateReviewDraft:true},reference:{posts:'https://posts.design/we-re-launching-legend-capital-2026-11-19',source:'https://x.com/legendtrade/status/2123477535673520143',borrowed:'Title energy, contrast cuts, scene-specific camera moves and lighting. Original CDK visuals.'},proof:opt.ready?.proof,code:{shown:"import '@curve-analytics/cdk/register';",note:'Current package installs from a tarball; configure endpoint, project write key and service name before startup.'},checks:{fontLoaded:opt.ready?.fontLoaded??'not checked in standalone verification',browserErrors:opt.errors??[],fullDecode:'passed',frameCount:'passed',resolution:'passed',sourceAudioMatch:'passed',sceneBoundaryRender:opt.ready?.scenes?'passed':'not applicable'},output:file,poster};
 fs.writeFileSync(file.replace(/\.mp4$/,'.json'),JSON.stringify(report,null,2));fs.writeFileSync(path.join(checks,'latest-render.json'),JSON.stringify(report,null,2));return report;
}
module.exports={verify};
if(require.main===module){try{console.log(JSON.stringify(verify(path.resolve(process.argv[2]),process.argv[3]||reference,{duration:Number(process.argv[4])||15}),null,2))}catch(e){console.error(e.stack);process.exitCode=1}}
