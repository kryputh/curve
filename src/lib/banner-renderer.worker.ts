/// <reference lib="webworker" />
export {};
type Frame = { width:number;height:number;uniforms:Record<string, {type:string;values:number[]}> };
const scope = self as unknown as DedicatedWorkerGlobalScope;
let canvas:OffscreenCanvas;
let gl:WebGLRenderingContext | WebGL2RenderingContext | null;
let program:WebGLProgram | null = null;
const locations = new Map<string,WebGLUniformLocation|null>();

scope.onmessage = ({data}) => {
  if (data.type === 'init') {
    canvas = data.canvas;
    gl = canvas.getContext(data.version === 2 ? 'webgl2' : 'webgl', {alpha:data.version===1,antialias:false,depth:false,stencil:false,premultipliedAlpha:false}) as typeof gl;
    if (!gl) { scope.postMessage({type:'error'}); return; }
    const vertex=gl.createShader(gl.VERTEX_SHADER)!,fragment=gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(vertex,data.vertex);gl.compileShader(vertex);
    gl.shaderSource(fragment,data.fragment);gl.compileShader(fragment);
    program=gl.createProgram()!;
    gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
    gl.deleteShader(vertex);gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) { scope.postMessage({type:'error'});return; }
    gl.useProgram(program);
    if (data.version===1) {
      const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
      const attribute=gl.getAttribLocation(program,'a_position');
      gl.enableVertexAttribArray(attribute);gl.vertexAttribPointer(attribute,2,gl.FLOAT,false,0,0);
    }
    scope.postMessage({type:'ready'});
  } else if (data.type === 'frame' && gl && program) {
    const frame=data as Frame;
    if(canvas.width!==frame.width)canvas.width=frame.width;
    if(canvas.height!==frame.height)canvas.height=frame.height;
    gl.viewport(0,0,frame.width,frame.height);gl.useProgram(program);
    for(const [name,uniform] of Object.entries(frame.uniforms)) {
      if(!locations.has(name))locations.set(name,gl.getUniformLocation(program,name));
      const location=locations.get(name)!;
      const v=uniform.values;
      if(uniform.type==='1f')gl.uniform1f(location,v[0]);
      else if(uniform.type==='1i')gl.uniform1i(location,v[0]);
      else if(uniform.type==='2f')gl.uniform2f(location,v[0],v[1]);
      else if(uniform.type==='3f')gl.uniform3f(location,v[0],v[1],v[2]);
      else if(uniform.type==='4f')gl.uniform4f(location,v[0],v[1],v[2],v[3]);
      else if(uniform.type==='3fv')gl.uniform3fv(location,v);
      else if(uniform.type==='4fv')gl.uniform4fv(location,v);
    }
    gl.drawArrays(gl.TRIANGLES,0,3);
    scope.postMessage({type:'drawn'});
  }
};
