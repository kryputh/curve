import { useEffect, useRef, useState, useId } from 'react';
import { Users } from 'lucide-react';
import fragment from './team-mosaic.frag';

function TeamMosaic() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
    if (!gl) return;
    const compile = (kind: number, source: string) => {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteShader(shader); return null; }
      return shader;
    };
    const vertex = compile(gl.VERTEX_SHADER, 'attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.,1.);}');
    const pixel = compile(gl.FRAGMENT_SHADER, fragment);
    const program = gl.createProgram();
    if (!vertex || !pixel || !program) { if (vertex) gl.deleteShader(vertex); if (pixel) gl.deleteShader(pixel); if (program) gl.deleteProgram(program); return; }
    gl.attachShader(program, vertex); gl.attachShader(program, pixel); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); gl.deleteShader(vertex); gl.deleteShader(pixel); return; }
    gl.useProgram(program);
    const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program, 'aPos'); gl.enableVertexAttribArray(pos); gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const res = uniform('uRes'), time = uniform('uTime'), pointer = uniform('uPtr'), pointerOn = uniform('uPtrOn');
    gl.uniform3f(uniform('uAccent'), .765, .902, .282);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, last = -Infinity, visible = true, mouse: [number, number] = [.5, .5], over = false;
    const resize = () => { const r = canvas.getBoundingClientRect(); const dpr = Math.min(devicePixelRatio, 1.5); canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr)); gl.viewport(0, 0, canvas.width, canvas.height); };
    const draw = (now: number) => {
      frame = 0;
      if (visible && !document.hidden && now - last >= 40) {
        last = now; gl.uniform2f(res, canvas.width, canvas.height); gl.uniform1f(time, reduced.matches ? 18 : now / 1000);
        gl.uniform2f(pointer, mouse[0], mouse[1]); gl.uniform1f(pointerOn, over ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (!reduced.matches && visible && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const wake = () => { if (!frame) { last = -Infinity; frame = requestAnimationFrame(draw); } };
    const observer = new ResizeObserver(() => { resize(); wake(); }); observer.observe(canvas);
    const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); }); intersection.observe(canvas);
    const move = (event: PointerEvent) => { const r = canvas.getBoundingClientRect(); mouse = [(event.clientX - r.left) / r.height, 1 - (event.clientY - r.top) / r.height]; over = true; wake(); };
    const leave = () => { over = false; wake(); };
    const parent = canvas.parentElement!;
    parent.addEventListener('pointermove', move); parent.addEventListener('pointerleave', leave);
    document.addEventListener('visibilitychange', wake); reduced.addEventListener('change', wake);
    resize(); wake();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); intersection.disconnect(); parent.removeEventListener('pointermove', move); parent.removeEventListener('pointerleave', leave); document.removeEventListener('visibilitychange', wake); reduced.removeEventListener('change', wake); gl.deleteBuffer(buffer); gl.deleteProgram(program); gl.deleteShader(vertex); gl.deleteShader(pixel); };
  }, []);
  return <canvas ref={ref} className="team-mosaic" aria-hidden="true"/>;
}

// Motion geometry adapted from Ruixen's Tilted Grid Hero (MIT):
// https://21st.dev/@ruixen.ui/components/tilted-grid-hero
// Each card is divided into 16 strips along a cylindrical arc, rather than
// spinning the whole card. The offscreen reset is hidden for a seamless stream.
const STRIPS = 16;
const ASPECT = 76 / 118;
const TILE_HEIGHT = 32;
const CURVE = 80 * Math.PI / 180;
const PERSPECTIVE_RATIO = 1.6;
const RADIUS = (PERSPECTIVE_RATIO - 1 + Math.cos(CURVE)) / (2 * PERSPECTIVE_RATIO * Math.sin(CURVE));
function measureReel(width: number, height: number) {
  const tile = Math.min(TILE_HEIGHT / 100 * height, .55 * width / ASPECT);
  const unit = tile / (width * RADIUS) * 180 / Math.PI;
  const pitch = (ASPECT + .12) * unit;
  const limit = CURVE * 180 / Math.PI + ASPECT * unit / 2;
  const columns = Math.min(40, Math.max(2, Math.ceil(2 * limit / pitch)));
  return { columns, sweep: columns * pitch / 2, unit, limit };
}
function TeamArtCard({ tone }: { tone: number }) {
  return <div className={`team-art-card team-art-tone-${tone}`}>
    <span className="team-art-band"><span/></span>
    <span className="team-art-symbol"><Users size={25} strokeWidth={1.4}/></span>
    <strong>Team</strong><span className="team-art-rule"/>
    <span className="team-art-barcode"/><span className="team-art-wordmark">curve.</span>
  </div>;
}
function TiltedTeamReel() {
  const ref = useRef<HTMLDivElement>(null);
  const animation = `team-reel-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [geometry, setGeometry] = useState(() => measureReel(440, 230));
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setGeometry(measureReel(width, height));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const size = (units: number) => `calc(${units} * min(${TILE_HEIGHT}cqh, ${55 / ASPECT}cqw))`;
  const turn = (angle: number) => `translateZ(${100 * RADIUS}cqw) rotateY(${angle}deg) translateZ(-${100 * RADIUS}cqw)`;
  const hidden = Math.max(0, (geometry.sweep - geometry.limit) / (2 * geometry.sweep) * 100);
  const duration = geometry.columns * 3.5;
  const slice = ASPECT / STRIPS;
  return <div ref={ref} className="team-tilted-reel" aria-hidden="true">
    <style>{`@keyframes ${animation}{from{transform:${turn(-geometry.sweep)}}to{transform:${turn(geometry.sweep)}}0%,${hidden}%,${100-hidden}%,100%{visibility:hidden}${hidden+.001}%,${100-hidden-.001}%{visibility:visible}}`}</style>
    <div className="team-reel-perspective" style={{ perspective: `${100 * RADIUS * PERSPECTIVE_RATIO}cqw` }}>
      {Array.from({ length: geometry.columns }, (_, column) => <div className="team-reel-column" key={column} style={{ left:`calc(50% - ${size(ASPECT / 2)})`, top:`calc(49% - ${size(.5)})`, width:size(ASPECT), height:size(1), animation:`${animation} ${duration}s linear ${-column * 3.5}s infinite` }}>
        {Array.from({ length: STRIPS }, (_, strip) => <div className="team-reel-slice" key={strip} style={{ left:size((ASPECT-slice)/2), width:strip===STRIPS-1?size(slice):`calc(${size(slice)} + 1px)`, height:size(1), transform:turn((ASPECT/2-(strip+.5)*slice)*geometry.unit) }}>
          <div className="team-reel-card-image" style={{ left:size(-strip*slice),width:size(ASPECT),height:size(1) }}><TeamArtCard tone={column % 3}/></div>
        </div>)}
      </div>)}
    </div>
  </div>;
}

export function TeamBannerArt() {
  return <>
    <TeamMosaic/>
    <div className="team-banner-scrim" aria-hidden="true"/>
    <TiltedTeamReel/>
  </>;
}
