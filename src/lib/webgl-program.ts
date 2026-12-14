/** Yield the initial paint and let drivers compile without blocking navigation. */
export function afterPaint(signal: AbortSignal): Promise<boolean> {
  return new Promise(resolve => {
    let frame = 0;
    const abort = () => { cancelAnimationFrame(frame); resolve(false); };
    signal.addEventListener('abort', abort, { once:true });
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        signal.removeEventListener('abort', abort);
        resolve(!signal.aborted);
      });
    });
    if (signal.aborted) abort();
  });
}

export async function createWebGLProgram(gl: WebGLRenderingContext | WebGL2RenderingContext, vertexSource: string, fragmentSource: string, signal: AbortSignal) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const vertex = gl.createShader(gl.VERTEX_SHADER);
  const fragment = gl.createShader(gl.FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    if (program) gl.deleteProgram(program);
    return null;
  }
  gl.shaderSource(vertex, vertexSource); gl.compileShader(vertex);
  gl.shaderSource(fragment, fragmentSource); gl.compileShader(fragment);
  gl.attachShader(program, vertex); gl.attachShader(program, fragment);
  gl.linkProgram(program);
  // COMPILE_STATUS / LINK_STATUS queries before completion synchronously stall
  // Intel drivers. Poll the non-blocking completion flag instead.
  if (parallel) {
    while (!signal.aborted && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      await new Promise(resolve => setTimeout(resolve, 16));
    }
  }
  gl.deleteShader(vertex); gl.deleteShader(fragment);
  if (signal.aborted || gl.isContextLost() || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

export const isPageScrolling = () => document.documentElement.hasAttribute('data-curve-scrolling');
