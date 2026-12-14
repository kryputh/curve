const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const dir=__dirname,ff=path.join(dir,'node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe');
const fractions=[];
for(let n=1;n<=12;n++){
 const file=path.join(dir,'checks/reference',String(n).padStart(2,'0')+'.jpg');
 const r=spawnSync(ff,['-hide_banner','-loglevel','error','-i',file,'-vf','scale=160:90','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{windowsHide:true,maxBuffer:200000});
 if(r.status!==0)throw Error(String(r.stderr));let green=0,all=r.stdout.length/3;
 for(let i=0;i<r.stdout.length;i+=3){let red=r.stdout[i],g=r.stdout[i+1],b=r.stdout[i+2];if(g>red+18&&g>b+18&&g>50)green++}
 fractions.push({scene:n,greenFraction:green/all});
}
if(fractions.some(r=>r.greenFraction>.005))throw Error('Unexpected green surface: '+JSON.stringify(fractions));
fs.writeFileSync(path.join(dir,'checks/reference/palette-check.json'),JSON.stringify({maximumGreenFraction:.005,measured:fractions,note:'Only the unchanged small Curve mark is permitted green.'},null,2));
console.log(JSON.stringify({paletteCheck:'passed',maximumMeasuredGreenFraction:Math.max(...fractions.map(r=>r.greenFraction))}));
