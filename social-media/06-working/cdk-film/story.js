'use strict';
const canvas=document.getElementById('film'),c=canvas.getContext('2d',{alpha:false});
const W=1920,H=1080,BLACK='#080A09',WHITE='#FFFFFF',LIME='#C3E648',GREEN='#15803D',DEEP='#10271D',BLUE='#2563EB';
const IMPORT="import '@curve-analytics/cdk/register';";
let cfg,proof,pattern,labels=[];
const mark=new Image();mark.src='../../01-brand-assets/logos/curve-mark-green.svg';
const clamp=v=>Math.max(0,Math.min(1,v)),mix=(a,b,p)=>a+(b-a)*p;
const ease=p=>1-Math.pow(1-clamp(p),4),smooth=p=>{p=clamp(p);return p*p*(3-2*p)};
const at=(t,a,b)=>clamp((t-a)/(b-a));
const noise=document.createElement('canvas');noise.width=noise.height=256;
const nx=noise.getContext('2d'),pix=nx.createImageData(256,256);let seed=4101;
for(let i=0;i<pix.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=seed>>>24;pix.data.set([n,n,n,255],i)}nx.putImageData(pix,0,0);
function box(x,y,w,h,r=12,fill=BLACK,stroke){c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=1.5;c.stroke()}}
function txt(s,x,y,size=40,weight=600,color=WHITE,align='left',max=1688,font='Inter'){
 c.font=`${weight} ${size}px ${font}`;
 const natural=c.measureText(s).width;if(natural>max){size*=max/natural;c.font=`${weight} ${size}px ${font}`}
 c.textBaseline='alphabetic';c.textAlign=align;c.fillStyle=color;c.fillText(s,x,y);
 const width=c.measureText(s).width;
 labels.push({text:s,size,width});return width;
}
function mono(s,x,y,size=38,color=WHITE,max=1640){return txt(s,x,y,size,500,color,'left',max,'Consolas, "Courier New", monospace')}
function caps(s,x,y,size=18,color=WHITE){return txt(s.toUpperCase(),x,y,size,700,color)}
function wide(s,x,y,size=160,stretch=1.2,color=WHITE){c.save();c.translate(x,y);c.scale(stretch,1);txt(s,0,0,size,900,color,'center',1550/stretch);c.restore()}
function light(x,y,r,color,alpha=.25){c.save();c.globalAlpha=alpha;const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(0,0,W,H);c.restore()}
function bg(color,t,variant='none'){
 c.fillStyle=color;c.fillRect(0,0,W,H);
 if(variant==='blue')light(1430+Math.sin(t*.5)*90,390,1000,BLUE,.34);
 if(variant==='green')light(1330+Math.sin(t*.7)*170,450,1100,GREEN,.31);
 if(variant==='white'){const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,'#FFFFFF');g.addColorStop(1,'#E7ECED');c.fillStyle=g;c.fillRect(0,0,W,H)}
 c.save();c.globalAlpha=color===WHITE?.016:.037;c.fillStyle=pattern;c.fillRect(0,0,W,H);c.restore();
}
function brand(lightSurface=false){
 if(lightSurface)box(1588,62,253,85,12,BLACK);
 c.drawImage(mark,1610,80,45,45);txt('curve',1669,119,48,800,'#F4F5E8','left',170);txt('.',1803,119,48,800,LIME);
}
function footer(i,dark=true){const col=dark?WHITE:BLACK;caps('CDK / API TELEMETRY',112,1011,17,col);txt(`${String(i+1).padStart(2,'0')} / ${cfg.scenes.length}`,1808,1011,18,600,col,'right');}
function corner(x,y,w,h,color=LIME){c.fillStyle=color;[[x,y],[x+w-8,y],[x,y+h-8],[x+w-8,y+h-8]].forEach(p=>c.fillRect(p[0],p[1],8,8))}
function line(x1,y1,x2,y2,color,width=2){c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=width;c.stroke()}
function check(x,y,col=LIME){c.beginPath();c.moveTo(x,y+8);c.lineTo(x+8,y+16);c.lineTo(x+24,y-3);c.strokeStyle=col;c.lineWidth=4;c.lineCap='round';c.stroke();c.lineCap='butt'}
function codeIcon(x,y,col=LIME,size=40){mono('</>',x,y,size,col)}
function enter(t,delay=0){const p=ease(at(t,delay,delay+.55));c.translate(0,(1-p)*38);c.globalAlpha*=p;}
function heading(s,x,y,t,color=WHITE,size=88,delay=0){c.save();enter(t,delay);txt(s,x,y,size,800,color);c.restore()}
function panelHeader(name,x,y,w,dark=true){const col=dark?WHITE:BLACK;box(x,y,w,64,[14,14,0,0],dark?'#161C19':'#E8EDEF');caps(name,x+28,y+40,18,col);line(x,y+64,x+w,y+64,dark?'#35453A':'#B9C3C7',1)}
function ribbon(t,col=LIME){
 c.save();c.transform(1,.12,-.65,.4,980,500);c.strokeStyle=col;c.lineWidth=1;c.globalAlpha=.11;
 for(let i=-20;i<=20;i++){line(i*70,-1100,i*70,1100,col,1);line(-1500,i*70,1500,i*70,col,1)}
 c.restore();
}
function sceneHook(t){
 bg(WHITE,t,'white');brand(true);caps('DEVELOPERS BUILDING APIS',112,232,22,BLACK);
 heading('You wanted API telemetry.',112,414,t,BLACK,102);
 heading('Not another setup project.',112,546,t,BLACK,88,.24);
 const p=ease(at(t,.55,1.4));box(112,662,1696*p,122,8,LIME);
 if(p>.72){c.save();c.globalAlpha=at(p,.72,1);txt('Requests. Errors. Latency.',152,741,51,650,BLACK);c.restore()}
 footer(0,false);
}
function sceneProblem(t){
 bg(BLACK,t,'green');brand();heading('OpenTelemetry setup adds up.',112,257,t,WHITE,80);
 const cards=[{x:112,y:366,w:526,label:'INSTRUMENT REQUESTS',lines:['http.createServer(...)','response.on(\'finish\', ...)','histogram.record(duration)']},{x:697,y:391,w:526,label:'CONFIGURE METRICS',lines:['new MeterProvider(...)','createHistogram(...)','http.server.request.duration']},{x:1282,y:366,w:526,label:'WIRE THE EXPORTER',lines:['new OTLPMetricExporter(...)','PeriodicExportingMetricReader','exportIntervalMillis: 10000']}];
 cards.forEach((p,i)=>{c.save();const q=ease(at(t,.15+i*.2,.65+i*.2));c.globalAlpha=q;c.translate(0,(1-q)*70+Math.sin(t*.7+i)*7);box(p.x,p.y,p.w,337,13,'#101713','#405242');panelHeader(p.label,p.x,p.y,p.w);p.lines.forEach((l,j)=>mono(l,p.x+26,p.y+135+j*61,25,j===2?LIME:WHITE,p.w-52));c.restore()});
 heading('Instrumentation. Metrics. Exporters.',112,853,t,WHITE,44,.8);footer(1);
}
function sceneReveal(t){
 bg(LIME,t);brand(true);
 const p=ease(at(t,0,.65));c.save();c.translate(W/2,H/2);c.scale(mix(1.22,1,p),mix(1.22,1,p));c.translate(-W/2,-H/2);
 wide('CDK',960,608,408,1.2,BLACK);corner(407,245,1106,401,BLACK);c.restore();
 c.save();enter(t,.38);txt(cfg.fullName,960,760,63,650,BLACK,'center');txt('API telemetry for Node.js.',960,849,37,550,BLACK,'center');c.restore();footer(2,false);
}
function sceneKit(t){
 bg('#07101A',t,'blue');ribbon(t,BLUE);brand();heading('Your app. One kit. Connected.',112,253,t,WHITE,82);
 const xs=[112,720,1328],names=['YOUR NODE APP','CDK','CURVE'],sub=['Incoming requests','Built on OpenTelemetry','Receive API metrics'];
 xs.forEach((x,i)=>{
  const q=ease(at(t,.18+i*.16,.7+i*.16));c.save();c.globalAlpha=q;c.translate(0,(1-q)*60);
  c.save();c.shadowColor=i===1?LIME:BLUE;c.shadowBlur=i===1?35:10;box(x,409,480,273,15,i===1?'#1C2D19':'#101C2A',i===1?LIME:'#445974');c.restore();
  if(i===1){wide('CDK',x+240,551,105,1.05,LIME)}else if(i===0){codeIcon(x+202,544,WHITE,60)}else{c.drawImage(mark,x+203,472,73,73)}
  caps(names[i],x+28,456,19);txt(sub[i],x+240,635,28,550,WHITE,'center',432);c.restore();
 });
 for(let i=0;i<2;i++){const x=xs[i]+480;line(x+19,548,x+108,548,'#63757F',2);for(let k=0;k<3;k++){const p=(t*.45+k/3)%1;c.fillStyle=LIME;c.beginPath();c.arc(x+20+p*86,548,3.5,0,Math.PI*2);c.fill()}}
 heading('Automatically collect request counts, errors and latency.',112,854,t,WHITE,39,.6);footer(3);
}
function sceneInstall(t){
 bg(BLACK,t,'green');brand();caps('01 / ADD THE KIT',112,233,22,LIME);heading('Install CDK.',112,382,t,WHITE,104);
 const x=112,y=483,w=1696;box(x,y,w,260,13,'#101713','#41533F');panelHeader('TERMINAL / CURRENT PACKAGE',x,y,w);
 const cmd='npm install ./curve-analytics-cdk-0.1.0.tgz';
 mono('$',149,642,42,LIME);const count=Math.floor(ease(at(t,.25,1.35))*cmd.length);mono(cmd.slice(0,count),201,642,43,WHITE,1550);
 if(t<1.5){c.fillStyle=LIME;const cx=201+c.measureText(cmd.slice(0,count)).width;c.fillRect(cx+4,602,3,49)}
 txt('Current build installs from the CDK package file.',112,839,30,550,WHITE);footer(4);
}
function sceneConfig(t){
 bg(WHITE,t,'white');brand(true);caps('02 / CONNECT YOUR PROJECT',112,216,22,BLACK);heading('Set your project connection.',112,330,t,BLACK,83);
 box(112,405,1696,465,14,WHITE,'#ACB7BC');panelHeader('SERVER ENVIRONMENT / .env',112,405,1696,false);
 const rows=[['CURVE_ENDPOINT','<your Curve metrics endpoint>'],['CURVE_API_KEY','<your project write key>'],['CURVE_SERVICE_NAME','payments-api']];
 rows.forEach(([key,value],i)=>{const p=ease(at(t,.25+i*.28,.75+i*.28));c.save();c.globalAlpha=p;const yy=549+i*123;mono(key,151,yy,34,BLACK,690);mono('=',837,yy,34,BLACK);mono(value,894,yy,32,i===2?GREEN:BLACK,851);if(i<2)line(149,yy+42,1771,yy+42,'#D6DDE0',1);c.restore()});
 txt('Your endpoint. Your project key. Your service name.',112,944,29,550,BLACK);footer(5,false);
}
function token(s,x,y,size,color){return x+mono(s,x,y,size,color,1700)}
function sceneImport(t){
 bg(BLACK,t,'green');brand();
 const zoom=ease(at(t,3.8,5.05));c.save();c.translate(960,540);c.scale(1+zoom*.18,1+zoom*.18);c.translate(-mix(960,850,zoom),-mix(540,489,zoom));
 caps('03 / INITIALIZE API TELEMETRY',112,204,21,LIME);heading('Add one import.',112,308,t,WHITE,82);
 box(112,385,1696,483,14,'#0F1611','#42543F');panelHeader('server.mjs',112,385,1696);
 const x=226,y=535,size=43;
 [1,2,3,4,5].forEach((n,i)=>mono(String(n),153,y+i*65,21,'#BDC8BA'));
 const p=at(t,.45,3.25),n=Math.min(IMPORT.length,Math.floor(p*IMPORT.length));let px=x;
 const shown=IMPORT.slice(0,n);px=token(shown.slice(0,7),px,y,size,LIME);if(n>7)px=token(shown.slice(7),px,y,size,WHITE);
 if(t<3.5&&Math.floor(t*3)%2===0){c.fillStyle=LIME;c.fillRect(px+5,y-39,3,48)}
 mono("import { createServer } from 'node:http';",x,y+65,size,WHITE);
 mono('createServer((req, res) =>',x,y+195,size,WHITE);
 mono("  res.end('Hello world')).listen(3000);",x,y+260,size,WHITE);
 if(n===IMPORT.length){const a=ease(at(t,3.25,3.7));line(x,y+18,mix(x,px,a),y+18,LIME,2.5)}
 c.restore();footer(6);return {typedCharacters:n,totalCharacters:IMPORT.length};
}
function sceneRun(t){
 bg(WHITE,t,'white');brand(true);caps('04 / MAKE REQUESTS',112,214,22,BLACK);heading('Run your app. Send requests.',112,321,t,BLACK,83);
 box(112,404,1696,459,14,BLACK);panelHeader('LOCAL REQUEST RUN / payments-api',112,404,1696);
 const lines=[['GET /payments','201 Created'],['GET /orders/101','201 Created'],['GET /payments/failure','503 Service Unavailable']];
 lines.forEach(([s,status],i)=>{const p=ease(at(t,.25+i*.45,.6+i*.45));c.save();c.globalAlpha=p;mono('→',151,539+i*80,33,LIME);mono(s,213,539+i*80,38,WHITE,820);mono(status,1107,539+i*80,34,i===2?'#FF6B6B':LIME,660);c.restore()});
 if(t>1.85){c.save();c.globalAlpha=ease(at(t,1.85,2.3));line(150,752,1770,752,'#415440',1);mono(`${proof.requestCount} requests observed  ·  ${proof.exportedBatches} OTLP batch exported`,151,811,32,LIME);c.restore()}
 txt('Actual requests through the existing CDK. Intentional 503 included.',112,941,28,550,BLACK);footer(7,false);
}
function metricPlot(kind,x,y,w,h,t){
 const p=ease(at(t,.45,1.7)),rows=proof.requests;
 c.save();c.beginPath();c.rect(x,y,w*p,h+10);c.clip();
 if(kind<2){for(let i=0;i<rows.length;i++){const failure=rows[i].status>=500;const hh=kind===0?72:(failure?81:16);c.fillStyle=kind===0?(i===rows.length-1?LIME:'#85C86E'):(failure?'#FF6B6B':'#53885E');c.fillRect(x+i*(w/rows.length),y+h-hh,w/rows.length-10,hh)}}
 else{const max=Math.max(...rows.map(r=>r.durationMs));c.beginPath();rows.forEach((r,i)=>{const xx=x+i*w/(rows.length-1),yy=y+h-r.durationMs/max*(h-10);i?c.lineTo(xx,yy):c.moveTo(xx,yy)});c.strokeStyle=LIME;c.lineWidth=3;c.stroke()}
 c.restore();
}
function sceneMetrics(t){
 bg('#091C12',t,'green');ribbon(t,LIME);brand();heading('See what your API is doing.',112,259,t,WHITE,83);
 const cols=[{x:112,name:'Requests',num:String(proof.requestCount),description:'See which routes receive traffic.'},{x:699,name:'Errors',num:String(proof.errorCount),description:'Find the requests that failed.'},{x:1286,name:'Mean latency',num:proof.meanLatencyMs+' ms',description:'Measure how long responses take.'}];
 cols.forEach((p,i)=>{c.save();const q=ease(at(t,.14+i*.18,.65+i*.18));c.globalAlpha=q;c.translate(0,(1-q)*45);if(i>0)line(p.x-39,369,p.x-39,813,'#4E6C52',1);caps(p.name,p.x,410,25,WHITE);txt(p.num,p.x,599,i===2?140:180,750,WHITE,'left',490);metricPlot(i,p.x,667,489,115,t);txt(p.description,p.x,852,26,500,WHITE,'left',515);c.restore()});
 txt('Recorded local run · payments-api · 12 requests',112,947,25,500,WHITE);footer(8);
}
function sceneSimple(t){
 bg(WHITE,t,'white');brand(true);heading('Built on OpenTelemetry.',112,303,t,BLACK,87);
 heading('No separate Collector to deploy.',112,418,t,BLACK,77,.15);
 const y=552;box(112,y,1696,287,16,BLACK);
 const nodes=[{x:194,w:397,label:'Your Node app',sub:'HTTP / HTTPS / Express'},{x:761,w:397,label:'CDK',sub:'Collect + export'},{x:1328,w:397,label:'Curve',sub:'Receive metrics'}];
 nodes.forEach((n,i)=>{txt(n.label,n.x+n.w/2,y+112,45,700,i===1?LIME:WHITE,'center',n.w);txt(n.sub,n.x+n.w/2,y+184,26,500,WHITE,'center',n.w)});
 for(const x of [626,1193]){line(x,y+128,x+99,y+128,LIME,3);line(x+86,y+116,x+99,y+128,LIME,3);line(x+86,y+140,x+99,y+128,LIME,3)}
 txt('Request metrics. Direct to your configured Curve endpoint.',112,932,29,550,BLACK);footer(9,false);
}
function sceneEnd(t){
 bg(BLACK,t,'green');brand();
 // A moving hard-edged light plane changes the lighting without recycling the wave art.
 const p=smooth(at(t,0,1.4));c.save();c.translate(mix(-900,2100,p),0);c.rotate(.3);const g=c.createLinearGradient(-180,0,180,0);g.addColorStop(0,'transparent');g.addColorStop(.5,'#4F641C');g.addColorStop(1,'transparent');c.globalAlpha=.19;c.fillStyle=g;c.fillRect(-180,-1000,360,3000);c.restore();
 c.save();enter(t,.05);wide('CDK',960,605,366,1.16);corner(465,282,990,377);c.restore();
 c.save();enter(t,.25);txt('Integrate Faster',960,765,80,650,LIME,'center');txt(cfg.fullName,960,856,33,550,WHITE,'center');c.restore();footer(10);
}
const draws=[sceneHook,sceneProblem,sceneReveal,sceneKit,sceneInstall,sceneConfig,sceneImport,sceneRun,sceneMetrics,sceneSimple,sceneEnd];
function draw(i,local){c.save();draws[i](local);c.restore()}
window.renderFrame=t=>{
 labels=[];const i=cfg.scenes.findIndex(s=>t>=s.start&&t<s.end);const idx=i<0?cfg.scenes.length-1:i;const scene=cfg.scenes[idx],local=t-scene.start;
 // Hard cuts are interspersed with a short masked wipe; no long dissolves over code.
 if(idx>0&&local<.32&&idx%3===2){draw(idx-1,cfg.scenes[idx-1].end-cfg.scenes[idx-1].start-.02);c.save();c.beginPath();c.rect(0,0,W*ease(local/.32),H);c.clip();draw(idx,local);c.restore()}else draw(idx,local);
 return {time:t,sceneIndex:idx,scene:scene.name,fullName:cfg.fullName,readableText:labels.filter(l=>l.size>=25).map(l=>l.text)};
};
window.ready=Promise.all([
 fetch('story.json').then(r=>r.json()),fetch('proof.json').then(r=>r.json()),mark.decode(),document.fonts.load('800 100px Inter'),document.fonts.load('500 40px Inter')
]).then(([story,evidence])=>{cfg=story;proof=evidence;pattern=c.createPattern(noise,'repeat');window.renderFrame(0);return {width:W,height:H,fontLoaded:document.fonts.check('800 100px Inter'),import:IMPORT,...cfg,proof:{requestCount:proof.requestCount,errorCount:proof.errorCount,meanLatencyMs:proof.meanLatencyMs,exportedBatches:proof.exportedBatches}}});
