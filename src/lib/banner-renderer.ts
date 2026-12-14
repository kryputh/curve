import {createWebGLProgram} from './webgl-program';

type Uniform = {type:string;values:number[]};
type Renderer = {
  width:number;height:number;
  uniform1f:(name:string,x:number)=>void;
  uniform1i:(name:string,x:number)=>void;
  uniform2f:(name:string,x:number,y:number)=>void;
  uniform3f:(name:string,x:number,y:number,z:number)=>void;
  uniform4f:(name:string,x:number,y:number,z:number,w:number)=>void;
  uniform3fv:(name:string,values:Float32Array)=>void;
  uniform4fv:(name:string,values:Float32Array)=>void;
  resize:(width:number,height:number)=>void;
  draw:()=>void;release:()=>void;
};
const workers = new WeakMap<HTMLCanvasElement,{renderer:Renderer;releaseTimer?:ReturnType<typeof setTimeout>}>();

/** Shader compilation and driver calls use a dedicated thread where supported. */
export async function createBannerRenderer(canvas:HTMLCanvasElement,version:1|2,vertex:string,fragment:string,signal:AbortSignal):Promise<Renderer|null> {
  const saved=workers.get(canvas);
  if(saved){clearTimeout(saved.releaseTimer);return saved.renderer;}
  const uniforms:Record<string,Uniform>={};
  let width=1,height=1;
  const setters={
    uniform1f:(name:string,...values:number[])=>{uniforms[name]={type:'1f',values};},
    uniform1i:(name:string,...values:number[])=>{uniforms[name]={type:'1i',values};},
    uniform2f:(name:string,...values:number[])=>{uniforms[name]={type:'2f',values};},
    uniform3f:(name:string,...values:number[])=>{uniforms[name]={type:'3f',values};},
    uniform4f:(name:string,...values:number[])=>{uniforms[name]={type:'4f',values};},
    uniform3fv:(name:string,values:Float32Array)=>{uniforms[name]={type:'3fv',values:Array.from(values)};},
    uniform4fv:(name:string,values:Float32Array)=>{uniforms[name]={type:'4fv',values:Array.from(values)};},
  };
  if(typeof Worker!=='undefined' && typeof canvas.transferControlToOffscreen==='function') {
    const worker=new Worker(new URL('./banner-renderer.worker.ts',import.meta.url),{type:'module'});
    const offscreen=canvas.transferControlToOffscreen();
    let ready=false,inFlight=false,dirty=false;
    const draw=()=>{
      dirty=true;
      if(!ready||inFlight)return;
      inFlight=true;dirty=false;
      worker.postMessage({type:'frame',width,height,uniforms});
    };
    worker.onmessage=({data})=>{
      if(data.type==='ready'){ready=true;draw();}
      else if(data.type==='drawn'){inFlight=false;canvas.dataset.ready='true';if(dirty)draw();}
      else if(data.type==='error'){canvas.dataset.rendererError='true';}
    };
    const renderer:Renderer={...setters,get width(){return width;},get height(){return height;},resize:(w,h)=>{width=w;height=h;},draw,
      release:()=>{const entry=workers.get(canvas);if(entry)entry.releaseTimer=setTimeout(()=>{if(!canvas.isConnected){worker.terminate();workers.delete(canvas);}},0);}};
    workers.set(canvas,{renderer});
    canvas.dataset.renderer='worker';
    worker.postMessage({type:'init',canvas:offscreen,version,vertex,fragment},[offscreen]);
    return renderer;
  }
  // Older browsers retain the same artwork through a non-blocking link fallback.
  const gl=canvas.getContext(version===2?'webgl2':'webgl',{antialias:false}) as WebGLRenderingContext|WebGL2RenderingContext|null;
  if(!gl)return null;
  const program=await createWebGLProgram(gl,vertex,fragment,signal);
  if(!program)return null;
  gl.useProgram(program);
  let buffer:WebGLBuffer|null=null;
  if(version===1){buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const loc=gl.getAttribLocation(program,'a_position');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);}
  const locations=new Map<string,WebGLUniformLocation|null>();
  canvas.dataset.renderer='main';
  return {...setters,get width(){return width;},get height(){return height;},resize:(w,h)=>{width=w;height=h;if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;},draw:()=>{
    gl.viewport(0,0,width,height);gl.useProgram(program);
    for(const[name,u]of Object.entries(uniforms)){
      if(!locations.has(name))locations.set(name,gl.getUniformLocation(program,name));
      const loc=locations.get(name)!,v=u.values;
      if(u.type==='1f')gl.uniform1f(loc,v[0]);else if(u.type==='1i')gl.uniform1i(loc,v[0]);else if(u.type==='2f')gl.uniform2f(loc,v[0],v[1]);else if(u.type==='3f')gl.uniform3f(loc,v[0],v[1],v[2]);else if(u.type==='4f')gl.uniform4f(loc,v[0],v[1],v[2],v[3]);else if(u.type==='3fv')gl.uniform3fv(loc,v);else if(u.type==='4fv')gl.uniform4fv(loc,v);
    }
    gl.drawArrays(gl.TRIANGLES,0,3);canvas.dataset.ready='true';
  },release:()=>{if(buffer)gl.deleteBuffer(buffer);gl.deleteProgram(program);}};
}
