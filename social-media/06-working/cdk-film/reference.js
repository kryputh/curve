'use strict';
const canvas=document.getElementById('film'),c=canvas.getContext('2d',{alpha:false}),W=1920,H=1080;
const WHITE='#FFFFFF',BLACK='#0B0B0B',AMBER='#F5A512',IMPORT="import '@curve-analytics/cdk/register';";
const clamp=p=>Math.max(0,Math.min(1,p)),mix=(a,b,p)=>a+(b-a)*p,ease=p=>1-Math.pow(1-clamp(p),4),at=(t,a,b)=>clamp((t-a)/(b-a));
let story,proof,texture,wear,ink;const logo=new Image();logo.src='../../01-brand-assets/logos/curve-mark-green.svg';
let randomSeed=81491;function rnd(){randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0;return randomSeed/4294967296}
function makeTexture(){
 texture=document.createElement('canvas');texture.width=W;texture.height=H;const g=texture.getContext('2d');g.fillStyle='#0C0C0C';g.fillRect(0,0,W,H);
 // Original, native-resolution distressed print field, studied from the supplied film.
 for(const [x,w] of [[8,70],[144,125],[294,117],[546,122],[824,115],[1030,88],[1277,108],[1533,112],[1780,98]]){
  const grad=g.createLinearGradient(x,0,x+w,0);grad.addColorStop(0,'#0A0A0A');grad.addColorStop(.49,'#171717');grad.addColorStop(.61,'#101010');grad.addColorStop(1,'#0B0B0B');g.fillStyle=grad;g.fillRect(x,0,w,H);
 }
 for(let y=0;y<H;y+=12)for(let x=0;x<W;x+=11){
  const patch=Math.sin(x*.0047+Math.sin(y*.0027)*1.8)+Math.cos(y*.0061-x*.0022);
  if(patch>.1){g.fillStyle=`rgba(220,220,220,${.025+(patch-.1)*.075})`;for(let k=0;k<4;k++)g.fillRect(x+rnd()*5,y+rnd()*3,1+rnd()*2,.45+rnd()*.65)}
 }
 g.lineWidth=.5;
 for(let y=7;y<H;y+=22)for(let x=7;x<W;x+=22){const p=Math.sin(x*.005)+Math.cos(y*.004);if(p>.35){g.strokeStyle=`rgba(210,210,210,${p*.024})`;g.beginPath();g.moveTo(x-11,y);g.lineTo(x+11,y);g.moveTo(x,y-11);g.lineTo(x,y+11);g.stroke()}}
 const data=g.getImageData(0,0,W,H);for(let i=0;i<data.data.length;i+=4){const n=(rnd()-.5)*5;data.data[i]+=n;data.data[i+1]+=n;data.data[i+2]+=n}g.putImageData(data,0,0);
 wear=document.createElement('canvas');wear.width=W;wear.height=H;const w=wear.getContext('2d');
 for(let n=0;n<1700;n++){w.fillStyle=`rgba(255,255,255,${rnd()*.23})`;w.fillRect(rnd()*W,rnd()*H,.5+rnd()*1.4,.5+rnd()*1.3)}
 ink=document.createElement('canvas');ink.width=W;ink.height=H;const k=ink.getContext('2d');
 for(let n=0;n<13000;n++){k.fillStyle=`rgba(0,0,0,${rnd()*.31})`;k.fillRect(rnd()*W,rnd()*H,.7+rnd()*1.1,.45+rnd()*.8)}
}
function text(s,x,y,size=36,color=WHITE,weight=500,align='left',max=1680,font='Inter'){
 c.font=`${weight} ${size}px ${font}`;const w=c.measureText(s).width;if(w>max)c.font=`${weight} ${size*max/w}px ${font}`;c.fillStyle=color;c.textAlign=align;c.textBaseline='alphabetic';c.fillText(s,x,y);return c.measureText(s).width;
}
function mono(s,x,y,size=34,col=WHITE,max=1640){return text(s,x,y,size,col,500,'left',max,'Consolas, "Courier New", monospace')}
function display(s,x,y,width=1400,height=65,col=WHITE){
 c.save();c.font='900 120px Unbounded';const m=c.measureText(s),a=m.actualBoundingBoxAscent,d=m.actualBoundingBoxDescent;
 c.translate(x,y);c.scale(width/m.width,height/(a+d));c.fillStyle=col;c.textAlign='left';c.textBaseline='alphabetic';c.fillText(s,-m.width/2,(a-d)/2);c.restore();
}
function line(x1,y1,x2,y2,col=WHITE,lw=1){c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=col;c.lineWidth=lw;c.stroke()}
function round(x,y,w,h,col='#111111',r=7){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=col;c.fill()}
function corners(x,y,w,h,col=AMBER,size=23){c.fillStyle=col;[[x,y],[x+w-size,y],[x,y+h-size],[x+w-size,y+h-size]].forEach(([xx,yy])=>c.fillRect(xx,yy,size,size))}
function bg(t,amount=1){c.fillStyle=BLACK;c.fillRect(0,0,W,H);c.save();c.globalAlpha=amount;c.drawImage(texture,-7+Math.sin(t*.055)*7,-4+Math.cos(t*.04)*4,W+14,H+8);c.restore()}
function glow(x,y,r,col=AMBER,a=.2){c.save();c.globalAlpha=a;const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);c.restore()}
function brand(a=.82){c.save();c.globalAlpha=a;c.drawImage(logo,1667,52,34,34);text('curve',1711,84,34,'#F4F5E8',800);text('.',1806,84,34,'#C3E648',800);c.restore()}
function frame(x,y,w,h,t,focus=false){
 round(x,y,w,h,'#080808',4);c.save();c.strokeStyle=focus?AMBER:'#858585';c.lineWidth=1.3;c.strokeRect(x,y,w,h);
 const pts=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];for(const [px,py] of pts){c.strokeStyle=focus?AMBER:'#BFBFBF';c.beginPath();c.moveTo(px-5,py+3);c.lineTo(px+2,py-4);c.lineTo(px+6,py+5);c.stroke()}
 if(focus){c.strokeStyle='#FFF4DF';c.lineWidth=1.5;c.setLineDash([130,2*(w+h)-130]);c.lineDashOffset=-t*350;c.shadowColor=AMBER;c.shadowBlur=25;c.strokeRect(x,y,w,h)}c.restore();
}
function camera(scale,fx=960,fy=540,dx=960,dy=540){c.translate(dx,dy);c.scale(scale,scale);c.translate(-fx,-fy)}
function cursor(x,y,t,click=false){c.save();c.translate(x,y);if(click)c.scale(.94,.94);c.shadowColor='#000';c.shadowBlur=12;c.beginPath();c.moveTo(0,0);c.lineTo(3,43);c.lineTo(15,31);c.lineTo(32,29);c.closePath();c.fillStyle='#030303';c.fill();c.shadowBlur=0;c.strokeStyle=WHITE;c.lineWidth=2.2;c.stroke();c.restore();if(click){c.save();c.globalAlpha=.4;c.strokeStyle=AMBER;c.lineWidth=1.5;c.beginPath();c.arc(x+7,y+18,19+Math.sin(t*20)*2,0,Math.PI*2);c.stroke();c.restore()}}
function streak(x,y,w=400,col=WHITE){c.save();c.shadowColor=col;c.shadowBlur=15;const g=c.createLinearGradient(x-w/2,y,x+w/2,y);g.addColorStop(0,'transparent');g.addColorStop(.5,col);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(x-w/2,y,w,1.4);c.restore()}
function title(s,t,y=172,w=1450,h=60){const p=ease(at(t,0,.4));c.save();c.globalAlpha=p;display(s,960+(1-p)*100,y,w,h);c.restore()}
function stageGhost(t){
 c.save();c.filter='blur(7px)';c.globalAlpha=.37;frame(105,170,1710,760,t,false);
 text('NODE SERVICE / payments-api',151,233,30,WHITE,700);
 for(let i=0;i<7;i++){const yy=318+i*78;mono(proof.requests[i].method+' '+proof.requests[i].path,155,yy,25,'#C6C6C6');mono(String(proof.requests[i].status),1635,yy,25,AMBER);line(150,yy+23,1765,yy+23,'#373737',1)}
 c.restore();
}
function intro(t){
 bg(t);let dx=-ease(at(t,2.1,2.66))*2100;c.save();c.translate(dx,0);
 const str=t<.48?'INTR DUCING':'INTRODUCING';const p=ease(at(t,0,.22));c.globalAlpha=.4+.6*p;
 display(str,960,530+(1-p)*18,1120,86);corners(374,400,1172,260);c.restore();
}
function identity(t){
 bg(t);const p=ease(at(t,0,.32));c.save();c.translate(0,(1-p)*30);display('CDK',960,520,910,160);corners(455,350,1010,340);c.restore();
 if(t>.75&&t<.92){c.save();c.globalAlpha=.8;c.fillStyle='#EAEAEA';c.fillRect(0,0,W,H);display('CDK',960,520,910,160,BLACK);corners(455,350,1010,340,'#252525');c.restore()}
}
function capabilities(t){
 bg(t);title(story.fullName.toUpperCase(),t,147,1530,54);text('API telemetry for Node.js',960,232,32,WHITE,500,'center');
 const focus=ease(at(t,.65,2.7));c.save();camera(1+.075*focus,mix(960,790,focus),mix(540,565,focus));
 const names=['REQUEST COUNTS','ERRORS','LATENCY'],descriptions=['Know which routes get traffic.','See which requests fail.','Measure response time.'];
 for(let i=0;i<3;i++){
  const x=88+i*590,y=312,w=565,h=615;const active=t<1.35?i===0:i===1;
  c.save();if(!active&&t>1.35)c.filter='blur(2px)';c.globalAlpha=ease(at(t,.1+i*.1,.45+i*.1));frame(x,y,w,h,t,active);
  const tile=c.createLinearGradient(x+35,y+42,x+116,y+145);tile.addColorStop(0,'#E3E3E3');tile.addColorStop(.45,'#4A4A4A');tile.addColorStop(.55,'#151515');tile.addColorStop(1,'#B2B2B2');round(x+36,y+42,83,103,tile,4);
  mono(i===0?'{ }':i===1?'!':'~',x+47,y+110,49,WHITE,74);
  display(names[i],x+338,y+93,350,28);text(descriptions[i],x+36,y+223,26,WHITE,500,'left',488);
  round(x+34,y+283,w-68,218,'#151515',9);
  if(i===0){for(let j=0;j<12;j++){c.fillStyle=active?AMBER:'#8F8F8F';c.fillRect(x+62+j*35,y+448-(j%4)*22,19,35+(j%4)*22)}}
  if(i===1){for(let j=0;j<9;j++){c.fillStyle=j===7?AMBER:'#626262';c.fillRect(x+65+j*49,y+353,21,72)}}
  if(i===2){c.beginPath();for(let j=0;j<25;j++){const xx=x+65+j*18,yy=y+405-25*Math.sin(j*.45)-19*Math.sin(j*.97);j?c.lineTo(xx,yy):c.moveTo(xx,yy)}c.strokeStyle=AMBER;c.lineWidth=3;c.stroke()}
  round(x+34,y+527,w-68,52,AMBER,5);display('AUTOMATIC',x+w/2,y+553,w-130,20,BLACK);c.restore();
 }
 c.restore();cursor(mix(330,907,focus),mix(778,837,focus),t,t>2.65);
}
function setup(t){
 bg(t);stageGhost(t);title('LESS OPENTELEMETRY SETUP',t,282,1580,61);
 const p=ease(at(t,.2,2.9));c.save();camera(1+.15*p,960,570);
 const x=125,y=421,w=1670,h=340;frame(x,y,w,h,t,true);
 const labels=['INSTRUMENTATION','METRICS','EXPORTER'];labels.forEach((s,i)=>{const xx=x+40+i*547;display(s,xx+244,y+91,465,29);text(['Observe incoming requests','Record request duration','Send OTLP to Curve'][i],xx,y+159,29,WHITE);if(i<2)line(xx+508,y+55,xx+508,y+273,'#3C3C3C')});
 line(x+45,y+249,x+w-45,y+249,'#333333',7);line(x+45,y+249,mix(x+45,x+w-45,ease(at(t,.45,2.7))),y+249,AMBER,7);
 streak(x+200+(t*260)%(w-400),y,650);c.restore();
 text('CDK configures the metrics pipeline for you.',960,905,33,WHITE,500,'center');brand();
}
function connection(t){
 bg(t);stageGhost(t);title('CONNECT YOUR PROJECT',t,163,1390,58);
 const q=ease(at(t,0,.5));c.save();camera(mix(.93,1.08,ease(at(t,0,4.6))),950,568);c.globalAlpha=q;
 const x=175,y=305,w=1570,h=547;frame(x,y,w,h,t,true);text('SERVER ENVIRONMENT',x+37,y+63,23,WHITE,700);text('.env',x+w-37,y+63,25,AMBER,600,'right');line(x+35,y+95,x+w-35,y+95,'#3A3A3A');
 const rows=[['CURVE_ENDPOINT','<your Curve metrics endpoint>'],['CURVE_API_KEY','<your project write key>'],['CURVE_SERVICE_NAME','payments-api']];
 rows.forEach(([a,b],i)=>{const p=ease(at(t,.3+i*.6,.7+i*.6));c.save();c.globalAlpha=p;const yy=y+178+i*119;mono(a,x+41,yy,30,WHITE,600);mono('=',x+658,yy,30);mono(b,x+717,yy,29,i===2?AMBER:WHITE,810);if(i<2)line(x+37,yy+36,x+w-37,yy+36,'#292929');c.restore()});streak(x+100+(t*330)%(w-200),y,500);c.restore();brand();
}
function install(t){
 bg(t);title('INSTALL CDK',t,252,1020,67);
 c.save();camera(1+.09*ease(at(t,0,2.7)),960,560);const x=120,y=420,w=1680,h=280;frame(x,y,w,h,t,true);
 text('TERMINAL / CURRENT PACKAGE',x+35,y+53,20,WHITE,700);line(x+30,y+79,x+w-30,y+79,'#323232');
 const cmd='npm install ./curve-analytics-cdk-0.1.0.tgz',n=Math.floor(ease(at(t,.15,1.5))*cmd.length);
 mono('$',x+34,y+182,40,AMBER);const end=x+88+mono(cmd.slice(0,n),x+88,y+182,39,WHITE,w-130);if(t<1.8){c.fillStyle=AMBER;c.fillRect(end+6,y+145,3,45)}
 streak(x+w-250,y,570,AMBER);c.restore();text('Install the current CDK package file.',960,837,30,WHITE,500,'center');brand();
}
function oneImport(t){
 bg(t);const p=ease(at(t,0,.27));c.save();camera(mix(1.1,1,p));display('ONE IMPORT.',960,532,1250,92);corners(296,393,1328,279);c.restore();
}
function register(t){
 bg(t);stageGhost(t);title('ADD THE IMPORT',t,210,1175,62);
 const p=ease(at(t,3.35,5.6));c.save();camera(1+p*.22,mix(960,850,p),mix(540,505,p));
 const x=129,y=370,w=1662,h=425;frame(x,y,w,h,t,true);text('server.mjs',x+36,y+55,25,WHITE,600);line(x+30,y+85,x+w-30,y+85,'#3C3C3C');
 const n=Math.min(IMPORT.length,Math.floor(at(t,.4,3.3)*IMPORT.length)),s=IMPORT.slice(0,n),yy=y+202;mono('1',x+36,yy,23,'#C0C0C0');
 let xx=x+103;xx+=mono(s.slice(0,7),xx,yy,47,AMBER);xx+=mono(s.slice(7),xx,yy,47,WHITE);
 if(t<3.5&&Math.floor(t*3)%2===0){c.fillStyle=AMBER;c.fillRect(xx+6,yy-44,3,54)}
 if(n===IMPORT.length)line(x+102,yy+23,mix(x+102,xx,ease(at(t,3.3,3.7))),yy+23,AMBER,2);
 mono('// Your existing Node application continues below.',x+102,y+329,28,'#D3D3D3',w-155);
 streak(x+100+t*190,y,700);c.restore();if(t<.6)cursor(790+100*ease(t/.6),357,t,t>.4);brand();
}
function traffic(t){
 bg(t);stageGhost(t);title('SEND REQUESTS',t,187,1160,61);
 const p=ease(at(t,.1,3.4));c.save();camera(1+p*.07,960,560);
 const x=165,y=341,w=1590,h=507;frame(x,y,w,h,t,true);text('LOCAL REQUEST RUN / payments-api',x+35,y+59,23,WHITE,700);line(x+32,y+90,x+w-32,y+90,'#393939');
 [0,1,11].forEach((n,i)=>{c.save();c.globalAlpha=ease(at(t,.25+i*.45,.6+i*.45));const r=proof.requests[n],yy=y+162+i*78;mono(r.method+' '+r.path,x+36,yy,35,WHITE,920);mono(String(r.status),x+1260,yy,36,r.status>=500?AMBER:WHITE);c.restore()});
 if(t>1.75){c.save();c.globalAlpha=ease(at(t,1.75,2.15));line(x+32,y+366,x+w-32,y+366,'#393939');mono(`${proof.requestCount} requests observed / ${proof.exportedBatches} OTLP batch exported`,x+36,y+433,33,AMBER);c.restore()}
 streak(x+250+t*250,y,700);c.restore();brand();
}
function plot(x,y,w,h,t){const rows=proof.requests,max=Math.max(...rows.map(r=>r.durationMs));c.save();c.beginPath();c.rect(x,y,w*ease(at(t,.5,2)),h+5);c.clip();c.beginPath();rows.forEach((r,i)=>{const xx=x+i*w/(rows.length-1),yy=y+h-r.durationMs/max*(h-12);i?c.lineTo(xx,yy):c.moveTo(xx,yy)});c.strokeStyle=AMBER;c.lineWidth=3;c.stroke();c.restore()}
function results(t){
 bg(t);stageGhost(t);title('REQUESTS. ERRORS. LATENCY.',t,178,1570,53);
 c.save();const p=ease(at(t,.2,3.4));camera(1+.11*p,930,570);
 const x=126,y=341,w=1668,h=463;frame(x,y,w,h,t,true);
 const names=['Requests','Errors','Mean latency'],values=[String(proof.requestCount),String(proof.errorCount),proof.meanLatencyMs+' ms'];
 for(let i=0;i<3;i++){const xx=x+42+i*547;if(i)line(xx-23,y+43,xx-23,y+370,'#3B3B3B');text(names[i],xx,y+70,29,WHITE,600);text(values[i],xx,y+216,i===2?109:137,WHITE,650,'left',475);
  if(i===2)plot(xx,y+262,475,103,t);else for(let j=0;j<12;j++){c.fillStyle=i===1?(j===11?AMBER:'#454545'):(j===11?AMBER:'#BEBEBE');const hh=i===0?63:(j===11?63:12);c.fillRect(xx+j*40,y+364-hh,25,hh)}
 }
 streak(x+400+(t*190)%(w-600),y,760);c.restore();text('Recorded local run / payments-api / 12 requests',960,916,26,WHITE,500,'center');brand();
}
function noCollector(t){
 bg(t);title('BUILT ON OPENTELEMETRY',t,234,1580,56);
 display('NO SEPARATE COLLECTOR',960,366,1550,59,AMBER);
 const p=ease(at(t,.25,2.8));const xs=[300,960,1620];
 ['YOUR NODE APP','CDK','CURVE'].forEach((s,i)=>{display(s,xs[i],642,i===1?280:385,i===1?68:34,i===1?AMBER:WHITE)});
 for(let i=0;i<2;i++){line(xs[i]+216,624,xs[i+1]-216,624,'#777777',1);for(let n=0;n<4;n++){const a=(p+n*.25+t*.18)%1;round(mix(xs[i]+216,xs[i+1]-216,a),620,7,7,AMBER,0)}}
 text('HTTP / HTTPS / Express',960,816,35,WHITE,500,'center');brand();
}
function end(t){
 bg(t);const exit=ease(at(t,3.7,4.25));c.save();c.translate(exit*2100,0);display('CDK',960,490,900,148);display('INTEGRATE FASTER',960,706,1250,60,AMBER);text(story.fullName,960,835,35,WHITE,500,'center');corners(462,323,996,280);c.restore();
 if(t>4){const p=ease(at(t,4,4.4));c.save();c.globalAlpha=p;display('INTEGRATE FASTER',960,500,1430,72);text('CDK / '+story.fullName,960,670,31,WHITE,500,'center');c.restore()}
 if(t>4.6){c.save();c.fillStyle='#EAEAEA';c.fillRect(0,0,W,H);display('INTEGRATE FASTER',960,500,1430,72,BLACK);text('CDK / '+story.fullName,960,670,31,BLACK,500,'center');c.restore()}
}
const scenes=[
 {start:0,end:2.67,name:'Introducing'}, {start:2.67,end:3.9,name:'CDK'}, {start:3.9,end:7,name:'Core Development Kit / API telemetry'},
 {start:7,end:11.5,name:'OpenTelemetry setup'}, {start:11.5,end:16.8,name:'Connection configuration'}, {start:16.8,end:20,name:'Install CDK'},
 {start:20,end:23,name:'One import'}, {start:23,end:29.3,name:'Type the register import'}, {start:29.3,end:33.1,name:'Actual request run'},
 {start:33.1,end:37.5,name:'Measured results'}, {start:37.5,end:43,name:'No separate Collector'}, {start:43,end:48,name:'Integrate Faster'}
];
const draws=[intro,identity,capabilities,setup,connection,install,oneImport,register,traffic,results,noCollector,end];
window.renderFrame=t=>{
 const idx=Math.max(0,scenes.findIndex(s=>t>=s.start&&t<s.end)),s=scenes[idx],local=t-s.start;
 c.save();draws[idx](local);c.restore();
 // Printed imperfections sit above the typography just as in the supplied intro.
 if(!(idx===11&&local>4.6)){c.save();c.globalAlpha=.8;c.drawImage(ink,0,0);c.globalAlpha=.55;c.drawImage(wear,Math.sin(t*.15)*1,0);c.restore()}
 return {time:t,scene:s.name,sceneIndex:idx,palette:'near-black / white / amber'};
};
window.ready=Promise.all([fetch('story.json').then(r=>r.json()),fetch('proof.json').then(r=>r.json()),logo.decode(),document.fonts.load('900 120px Unbounded'),document.fonts.load('600 40px Inter')]).then(([cfg,p])=>{
 story=cfg;proof=p;makeTexture();window.renderFrame(0);
 return {width:W,height:H,fontLoaded:document.fonts.check('900 120px Unbounded')&&document.fonts.check('600 40px Inter'),duration:48,fullName:cfg.fullName,posterTime:44.5,previewTimes:[1,3.25,5.4,9.5,14.8,18.7,21.5,27.4,31.7,35.8,40.1,45],scenes,proof:{requestCount:p.requestCount,errorCount:p.errorCount,meanLatencyMs:p.meanLatencyMs,exportedBatches:p.exportedBatches},import:IMPORT,palette:{background:'#0C0C0C',type:WHITE,accent:AMBER},reference:'https://posts.design/we-re-launching-legend-capital-2026-11-19'};
});

