import * as THREE from 'three';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';
try{
RectAreaLightUniformsLib.init();const W=1600,H=800;
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.round(devicePixelRatio*1000)/1000);renderer.setSize(W,H);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;document.querySelector('#scene').appendChild(renderer.domElement);
const scene=new THREE.Scene();
const bg=document.createElement('canvas');bg.width=3200;bg.height=1600;const b=bg.getContext('2d');b.scale(2,2);b.fillStyle='#030201';b.fillRect(0,0,W,H);
const amber=b.createRadialGradient(1190,400,20,1190,400,680);amber.addColorStop(0,'#251906');amber.addColorStop(.5,'#0A0702');amber.addColorStop(1,'#030201');b.fillStyle=amber;b.fillRect(0,0,W,H);
const flare=b.createRadialGradient(1530,65,0,1530,65,400);flare.addColorStop(0,'#302A16');flare.addColorStop(1,'transparent');b.fillStyle=flare;b.fillRect(0,0,W,H);
const phrases=['POST /transactions','GET /payments','Request duration','http.server.request.duration','HTTP 201','OTLP / metrics','service.name','GET /orders/:id','Mean latency','POST /accounts','API requests','Status codes'];
b.save();b.filter='blur(3.5px)';for(let r=0;r<8;r++)for(let q=0;q<3;q++){const x=706+q*287+(r%2)*27,y=-10+r*117;const text=phrases[(r*3+q)%phrases.length];b.fillStyle='#0E0F0D';b.beginPath();b.roundRect(x,y,267,89,23);b.fill();b.fillStyle='#67645C';b.font='500 25px Inter';b.textAlign='center';b.fillText(text,x+133,y+56,245)}b.restore();
const fade=b.createLinearGradient(450,0,1050,0);fade.addColorStop(0,'#030201');fade.addColorStop(.4,'#030201EE');fade.addColorStop(1,'#03020100');b.fillStyle=fade;b.fillRect(0,0,W,H);
const bgt=new THREE.CanvasTexture(bg);bgt.colorSpace=THREE.SRGBColorSpace;scene.background=bgt;
const env=document.createElement('canvas');env.width=2048;env.height=1024;const e=env.getContext('2d');e.fillStyle='#050403';e.fillRect(0,0,2048,1024);
const grad=e.createLinearGradient(0,0,0,1024);for(const [p,col] of [[0,'#030201'],[.21,'#030201'],[.32,'#6D4010'],[.38,'#FFF9E7'],[.43,'#FEFAE9'],[.46,'#332110'],[.49,'#020101'],[.53,'#D6890D'],[.565,'#FFFFFF'],[.58,'#241000'],[.68,'#030201'],[1,'#030201']])grad.addColorStop(p,col);e.fillStyle=grad;e.fillRect(0,0,2048,1024);e.fillStyle='#FFFFFF';e.fillRect(190,50,160,570);e.fillStyle='#FFA509';e.fillRect(1500,450,110,500);
const tex=new THREE.CanvasTexture(env);tex.mapping=THREE.EquirectangularReflectionMapping;tex.colorSpace=THREE.SRGBColorSpace;const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromEquirectangular(tex).texture;
scene.environmentIntensity=1.3;
const camera=new THREE.OrthographicCamera(-9.6,9.6,4.8,-4.8,.1,100);camera.position.set(0,0,20);camera.lookAt(0,0,0);
function contour(w,h,r){const s=new THREE.Shape();s.moveTo(-w/2+r,-h/2);s.lineTo(w/2-r,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);s.lineTo(w/2,h/2-r);s.quadraticCurveTo(w/2,h/2,w/2-r,h/2);s.lineTo(-w/2+r,h/2);s.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);s.lineTo(-w/2,-h/2+r);s.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);return s}
const group=new THREE.Group();group.position.set(3.58,.08,0);group.rotation.set(.14,-.18,-.115);scene.add(group);
const geometry=new THREE.ExtrudeGeometry(contour(6.1,6.1,.91),{depth:.32,bevelEnabled:true,bevelSize:.16,bevelThickness:.19,bevelSegments:18,curveSegments:72,steps:1});geometry.translate(0,0,-.16);
const glass=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:0,roughness:.045,transmission:1,thickness:.9,ior:1.48,attenuationColor:0xffffff,attenuationDistance:100,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:2.6});const tile=new THREE.Mesh(geometry,glass);group.add(tile);
const backingGeo=new THREE.ShapeGeometry(contour(5.88,5.88,.84),64);const backing=new THREE.Mesh(backingGeo,new THREE.MeshPhysicalMaterial({color:0x080907,metalness:0,roughness:.23,clearcoat:.8,envMapIntensity:.2,transparent:true,opacity:.22,depthWrite:false}));backing.position.z=-.22;group.add(backing);
const rimShape=contour(6.23,6.23,1.0);const hole=contour(6.15,6.15,.96);rimShape.holes.push(new THREE.Path(hole.getPoints(200).reverse()));
const rimGeo=new THREE.ExtrudeGeometry(rimShape,{depth:.13,bevelEnabled:true,bevelSize:.017,bevelThickness:.025,bevelSegments:6,curveSegments:80});rimGeo.translate(0,0,-.06);
const rim=new THREE.Mesh(rimGeo,new THREE.MeshPhysicalMaterial({color:0xffc042,metalness:.95,roughness:.085,clearcoat:1,envMapIntensity:3.1}));group.add(rim);
// Sample the original SVG's three arcs and apply its exact transforms, preserving the emblem.
const rad=d=>d*Math.PI/180;function rotate(x,y,a,cx,cy){return[(x-cx)*Math.cos(a)-(y-cy)*Math.sin(a)+cx,(x-cx)*Math.sin(a)+(y-cy)*Math.cos(a)+cy]}
const arrays=[];for(let k=0;k<3;k++){const points=[];for(let i=0;i<=160;i++){const a=-Math.PI/4+Math.PI*i/160;let [x,y]=rotate(11+10*Math.cos(a),11+10*Math.sin(a),rad(16),11,11);x+=k*3;y+=k*4;[x,y]=rotate(x,y,rad(-16),13,14);points.push(new THREE.Vector3(x,-y,0))}arrays.push(points)}
const bounds=new THREE.Box3().setFromPoints(arrays.flat()),center=bounds.getCenter(new THREE.Vector3()),scale=4.35/Math.max(bounds.max.x-bounds.min.x,bounds.max.y-bounds.min.y);
const enamel=new THREE.MeshPhysicalMaterial({color:0xd1e7b1,metalness:.08,roughness:.16,emissive:0x526c37,emissiveIntensity:.13,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.35});
for(const arr of arrays){const points=arr.map(p=>p.clone().sub(center).multiplyScalar(scale));const curve=new THREE.CatmullRomCurve3(points);const tube=new THREE.Mesh(new THREE.TubeGeometry(curve,240,scale,24,false),enamel);tube.position.set(0,.04,.105);group.add(tube)}
const key=new THREE.RectAreaLight(0xffffff,5.5,7,3);key.position.set(-1,6,7);key.lookAt(group.position);scene.add(key);
const warm=new THREE.RectAreaLight(0xffa608,8,1.5,8);warm.position.set(8,1,5);warm.lookAt(group.position);scene.add(warm);
const bottom=new THREE.RectAreaLight(0xffd66a,4,7,1);bottom.position.set(3,-5,4);bottom.lookAt(group.position);scene.add(bottom);
const white=new THREE.RectAreaLight(0xffffff,3.2,1,5);white.position.set(-1,-2,5);white.lookAt(group.position);scene.add(white);
await document.fonts.ready;renderer.render(scene,camera);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));renderer.render(scene,camera);
window.__artReady=true;window.__checks={native3D:true,originalEmblemArcs:arrays.length,transmission:glass.transmission,outputPixels:[renderer.domElement.width,renderer.domElement.height]};
}catch(error){window.__artError=error.stack;console.error(error)}


