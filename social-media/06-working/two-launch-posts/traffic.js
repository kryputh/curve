'use strict';
(async()=>{try{
const canvas=document.getElementById('art'),c=canvas.getContext('2d');c.scale(3,3);const W=1200,H=1140;
let seed=73519;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const files={curve:'../../01-brand-assets/logos/curve-mark-green.svg',chrome:'assets/chrome.svg',firefox:'assets/firefox.svg',stellar:'assets/stellar-white.svg'};const images={};
await Promise.all(Object.entries(files).map(async([key,url])=>{const img=new Image();img.src=url;await img.decode();images[key]=img}));await document.fonts.load('400 72px Inter');await document.fonts.load('750 40px Inter');
const g=c.createLinearGradient(0,0,0,H);for(const [p,col]of[[0,'#000000'],[.2,'#020304'],[.37,'#080D18'],[.54,'#142A4A'],[.75,'#3B6392'],[.9,'#9AC2D7'],[1,'#F3EEE2']])g.addColorStop(p,col);c.fillStyle=g;c.fillRect(0,0,W,H);
// Fine refracted vertical light threads, denser and brighter toward the horizon.
for(let x=84;x<W+30;){const h=360+Math.sin(x*.007)*42+rand()*80;const grad=c.createLinearGradient(x,h,x,H+50);grad.addColorStop(0,'#C9E5FF00');grad.addColorStop(.18,'#E3F2FF12');grad.addColorStop(.6,'#E3F2FF65');grad.addColorStop(.91,'#E3F2FFBE');grad.addColorStop(1,'#FFFFFF00');c.strokeStyle=grad;c.lineWidth=.4+rand()*.85;c.beginPath();c.moveTo(x,h);c.lineTo(x+(rand()-.5)*2,H+50);c.stroke();x+=4+rand()*10}
for(let i=0;i<110;i++){const x=110+rand()*1100,top=355+rand()*170,gr=c.createLinearGradient(x,top,x,1140);gr.addColorStop(0,'#8EC7FF00');gr.addColorStop(.6,'#82BFFF20');gr.addColorStop(1,'#FFFCEB00');c.save();c.filter='blur(2px)';c.strokeStyle=gr;c.lineWidth=1.5+rand()*1.4;c.beginPath();c.moveTo(x,top);c.lineTo(x,H);c.stroke();c.restore()}
const halo=c.createRadialGradient(600,1195,0,600,1195,720);halo.addColorStop(0,'#FCF9EB99');halo.addColorStop(.65,'#DCEAF222');halo.addColorStop(1,'#FFFFFF00');c.fillStyle=halo;c.fillRect(0,320,W,H);
const readability=c.createRadialGradient(600,569,40,600,569,500);readability.addColorStop(0,'#00040A60');readability.addColorStop(1,'#00000000');c.fillStyle=readability;c.fillRect(0,0,W,H);
// Circle artwork: countries, browsers and devices express traffic without inventing visitor identities.
function circle(x,y,r,draw,back='#0A0F18'){
 c.save();c.shadowColor='#00000066';c.shadowBlur=15;c.shadowOffsetY=8;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=back;c.fill();c.restore();
 c.save();c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.clip();draw(x-r,y-r,r*2,r*2);
 const gloss=c.createLinearGradient(x-r,y-r,x+r,y+r);gloss.addColorStop(0,'#FFFFFF12');gloss.addColorStop(.4,'#FFFFFF00');gloss.addColorStop(.8,'#0000000B');gloss.addColorStop(1,'#00000022');c.fillStyle=gloss;c.fillRect(x-r,y-r,2*r,2*r);const curvature=c.createRadialGradient(x-r*.28,y-r*.35,r*.08,x,y,r);curvature.addColorStop(0,'#FFFFFF12');curvature.addColorStop(.55,'#FFFFFF00');curvature.addColorStop(.94,'#00000013');curvature.addColorStop(1,'#00000035');c.fillStyle=curvature;c.fillRect(x-r,y-r,2*r,2*r);c.restore();
}
function flag(type){return(x,y,w,h)=>{
 c.fillStyle='#FFFFFF';c.fillRect(x,y,w,h);
 if(type==='japan'){c.fillStyle='#BC002D';c.beginPath();c.arc(x+w/2,y+h/2,w*.255,0,Math.PI*2);c.fill()}
 if(type==='nigeria'){c.fillStyle='#008753';c.fillRect(x,y,w/3,h);c.fillRect(x+w*2/3,y,w/3,h)}
 if(type==='germany'){['#111111','#D41221','#F7CE00'].forEach((col,i)=>{c.fillStyle=col;c.fillRect(x,y+i*h/3,w,h/3)})}
 if(type==='uk'){
 c.fillStyle='#012169';c.fillRect(x,y,w,h);c.strokeStyle='#FFFFFF';c.lineWidth=w*.18;c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y+h);c.moveTo(x+w,y);c.lineTo(x,y+h);c.stroke();c.strokeStyle='#C8102E';c.lineWidth=w*.07;c.stroke();
 c.fillStyle='#FFFFFF';c.fillRect(x+w*.37,y,w*.26,h);c.fillRect(x,y+h*.37,w,h*.26);c.fillStyle='#C8102E';c.fillRect(x+w*.43,y,w*.14,h);c.fillRect(x,y+h*.43,w,h*.14);
 }
 if(type==='us'){
  for(let i=0;i<13;i++){c.fillStyle=i%2?'#FFFFFF':'#B22234';c.fillRect(x,y+i*h/13,w,h/13+.3)}c.fillStyle='#3C3B6E';c.fillRect(x,y,w*.57,h*7/13);
  c.fillStyle='#FFFFFF';for(let row=0;row<9;row++)for(let col=0;col<(row%2?5:6);col++){const xx=x+w*(.04+col*.089+(row%2?.044:0)),yy=y+h*(.025+row*.057);c.beginPath();for(let k=0;k<10;k++){const a=k*Math.PI/5-Math.PI/2,rad=k%2?w*.006:w*.014;c.lineTo(xx+Math.cos(a)*rad,yy+Math.sin(a)*rad)}c.closePath();c.fill()}
 }
 // A restrained woven sheen makes these circular flag crops feel like material, not flat stickers.
 c.save();c.globalAlpha=.055;for(let i=0;i<w;i+=2.2){c.fillStyle=i%3?'#FFFFFF':'#000000';c.fillRect(x+i,y,.6,h)}c.restore();
}}
function browser(kind){return(x,y,w,h)=>{const col=kind==='chrome'?'#247BDA':'#100D32';c.fillStyle=col;c.fillRect(x,y,w,h);c.drawImage(images[kind],x+w*.12,y+h*.12,w*.76,h*.76)}}
function device(kind){return(x,y,w,h)=>{
 const bg=c.createLinearGradient(x,y,x+w,y+h);bg.addColorStop(0,kind==='phone'?'#1B1E2A':'#17364D');bg.addColorStop(1,'#020308');c.fillStyle=bg;c.fillRect(x,y,w,h);
 c.strokeStyle='#F7FAFF';c.fillStyle='#0D1929';c.lineWidth=3;
 if(kind==='phone'){c.beginPath();c.roundRect(x+w*.32,y+h*.17,w*.36,h*.66,10);c.fill();c.stroke();c.fillStyle='#317DEB';c.beginPath();c.roundRect(x+w*.35,y+h*.24,w*.30,h*.48,4);c.fill();c.fillStyle='#FFFFFF';c.fillRect(x+w*.45,y+h*.77,w*.1,2);}
 else{c.beginPath();c.roundRect(x+w*.18,y+h*.24,w*.64,h*.42,6);c.fill();c.stroke();c.strokeStyle='#F7FAFF';c.beginPath();c.moveTo(x+w*.5,y+h*.67);c.lineTo(x+w*.5,y+h*.77);c.moveTo(x+w*.34,y+h*.78);c.lineTo(x+w*.66,y+h*.78);c.stroke();c.strokeStyle='#4F9EFF';c.lineWidth=2;c.beginPath();c.moveTo(x+w*.26,y+h*.53);c.lineTo(x+w*.36,y+h*.43);c.lineTo(x+w*.46,y+h*.48);c.lineTo(x+w*.6,y+h*.34);c.lineTo(x+w*.73,y+h*.39);c.stroke()}
}}
circle(498,143,74,flag('japan'));
circle(185,315,75,browser('chrome'));
circle(670,350,74,(x,y,w,h)=>{c.fillStyle='#060606';c.fillRect(x,y,w,h);c.drawImage(images.stellar,x+w*.20,y+h*.20,w*.60,h*.60)});
circle(978,409,76,browser('firefox'));
circle(106,561,74,flag('nigeria'));
circle(1086,682,75,flag('uk'));
circle(299,811,75,flag('germany'));
circle(789,829,74,device('desktop'));
circle(103,991,75,flag('us'));
circle(572,995,75,device('phone'));
circle(1120,1059,75,(x,y,w,h)=>{c.fillStyle='#0A2B31';c.fillRect(x,y,w,h);c.drawImage(images.curve,x+w*.13,y+h*.13,w*.74,h*.74)});
// The headline follows the reference's quiet, open typography and central placement.
c.fillStyle='#FFFFFF';c.font='400 72px Inter';c.textAlign='center';c.textBaseline='alphabetic';c.fillText('Know Your',600,552);c.fillText('Stellar App Traffic',600,646);
// White point lights pick up the vertical ribs.
for(const [x,y,r]of[[975,795,11],[225,691,2.2],[914,816,1.4]]){c.save();c.shadowColor='#E9F6FF';c.shadowBlur=r*2;c.fillStyle='#ECF8FF';c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();c.restore()}
const tail=c.createLinearGradient(980,793,1044,808);tail.addColorStop(0,'#FFFFFF99');tail.addColorStop(1,'#FFFFFF00');c.save();c.filter='blur(2px)';c.strokeStyle=tail;c.lineWidth=3;c.beginPath();c.moveTo(982,795);c.lineTo(1044,808);c.stroke();c.restore();
// Brand mark stays clear of every floating circle.
c.drawImage(images.curve,1011,49,35,35);c.font='750 38px Inter';c.textAlign='left';c.fillStyle='#F4F5E8';c.fillText('curve',1053,80);const ww=c.measureText('curve').width;c.fillStyle='#C3E648';c.fillText('.',1053+ww,80);
window.__artReady=true;window.__checks={nativeCanvas:[canvas.width,canvas.height],headline:'Know Your Stellar App Traffic',circles:11,realBrowserAssets:['Chrome','Firefox'],illustrative:true};
}catch(error){window.__artError=error.stack;console.error(error)}})();

