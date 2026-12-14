import { useEffect, useRef, useState, type RefObject } from "react";
import { Swirl, Warp, MeshGradient } from "@paper-design/shaders-react";
import createGlobe from "cobe";
import type { BannerVariant } from "./HeroBanner";
import { ShaderBackground } from './ui/ribbed';
import { IntegrationBannerTiles } from './IntegrationBannerTiles';
import { isPageScrolling } from '../lib/webgl-program';

type ArtVariant = Exclude<BannerVariant, "web">;

// Visual references selected from 21st.dev; renderers use public open-source
// Paper Shaders / COBE and Curve's original canvas ribbon and contour drawing.
const references: Record<ArtVariant, string> = {
  api: "https://21st.dev/@scosic99/components/main-shader-for-ai",
  evidence: "https://21st.dev/@paper-design/components/swirl",
  integrations: "https://21st.dev/@paper-design/components/mesh-gradient",
  projects: "https://21st.dev/@shuding/components/cobe-globe",
  reports: "https://21st.dev/@admin-pstzxid/components/contour-line-light",
};

function useArtPlayback(ref: RefObject<HTMLDivElement | null>) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let inView = false;
    const update = () =>
      setPlaying(inView && !motion.matches && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer.observe(node);
    motion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [ref]);
  return playing;
}

function FlowCanvas({
  kind,
  playing,
}: {
  kind: "ribbons" | "contours";
  playing: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const playback = useRef(playing);
  const wake = useRef<(() => void) | null>(null);
  playback.current = playing;
  useEffect(() => { wake.current?.(); }, [playing]);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    const banner = canvas?.closest(".hero-banner");
    if (!canvas || !context || !banner) return;
    let width = 1,
      height = 1,
      frame = 0,
      last = 0,
      phase = 1.4;
    let x = 0,
      y = 0,
      targetX = 0,
      targetY = 0;
    const draw = (now: number) => {
      frame = 0;
      if (isPageScrolling() || (last && now - last < 32)) { frame = requestAnimationFrame(draw); return; }
      const elapsed = last ? Math.min(50, now - last) : 0;
      last = now;
      if (playback.current) phase += elapsed * 0.00012;
      x += (targetX - x) * 0.1;
      y += (targetY - y) * 0.1;
      context.clearRect(0, 0, width, height);
      if (kind === "ribbons") {
        const colours = ["204,223,207", "103,169,152", "224,200,146"];
        for (let ribbon = 0; ribbon < 3; ribbon++) {
          const centre = (t: number) =>
            height *
              (0.36 +
                ribbon * 0.16 +
                Math.sin(t * 4.3 + ribbon * 2 + phase) * 0.29) +
            y * 12;
          const halfWidth = (t: number) =>
            height * (0.07 + 0.05 * Math.sin(t * 3 + ribbon + phase));
          context.beginPath();
          for (let i = 0; i <= 120; i++) {
            const t = i / 120,
              px = t * width;
            const py = centre(t) - halfWidth(t);
            if (i === 0) context.moveTo(px, py);
            else context.lineTo(px, py);
          }
          for (let i = 120; i >= 0; i--) {
            const t = i / 120;
            context.lineTo(t * width, centre(t) + halfWidth(t));
          }
          context.closePath();
          const ink = context.createLinearGradient(
            width * 0.08,
            0,
            width,
            height,
          );
          ink.addColorStop(0, `rgba(${colours[ribbon]},0)`);
          ink.addColorStop(0.48, `rgba(${colours[ribbon]},.18)`);
          ink.addColorStop(0.8, `rgba(${colours[ribbon]},.48)`);
          ink.addColorStop(1, `rgba(${colours[ribbon]},.08)`);
          context.fillStyle = ink;
          context.fill();
          context.strokeStyle = `rgba(${colours[ribbon]},.28)`;
          context.lineWidth = 0.8;
          context.stroke();
        }
      } else {
        const cx = width * 0.67 + x * 12,
          cy = height * 0.62 + y * 10;
        const glow = context.createRadialGradient(
          cx,
          cy,
          0,
          cx,
          cy,
          width * 0.4,
        );
        glow.addColorStop(0, "#f6be737a");
        glow.addColorStop(0.38, "#b47a3855");
        glow.addColorStop(1, "#040c0800");
        context.fillStyle = glow;
        context.fillRect(0, 0, width, height);
        for (let ring = 0; ring < 24; ring++) {
          context.beginPath();
          for (let step = 0; step <= 150; step++) {
            const angle = (step / 150) * Math.PI * 2;
            const warp =
              1 +
              0.1 * Math.sin(angle * 3 + phase) +
              0.045 * Math.cos(angle * 5 + ring * 0.08);
            const px =
              cx + Math.cos(angle) * width * (0.08 + ring * 0.017) * warp;
            const py =
              cy + Math.sin(angle) * height * (0.16 + ring * 0.042) * warp;
            if (step === 0) context.moveTo(px, py);
            else context.lineTo(px, py);
          }
          context.closePath();
          context.strokeStyle = `rgba(250,235,200,${0.78 - ring * 0.022})`;
          context.lineWidth = ring % 6 === 0 ? 1.3 : 0.65;
          context.stroke();
        }
      }
      canvas.dataset.ready = "true";
      if (playback.current || Math.abs(targetX - x) + Math.abs(targetY - y) > 0.005)
        frame = requestAnimationFrame(draw);
      else last = 0;
    };
    const kick = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    wake.current = kick;
    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      kick();
    };
    const pointer = (event: Event) => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const bounds = banner.getBoundingClientRect(),
        point = event as PointerEvent;
      targetX = (point.clientX - bounds.left) / bounds.width - 0.5;
      targetY = (point.clientY - bounds.top) / bounds.height - 0.5;
      kick();
    };
    const leave = () => {
      targetX = 0;
      targetY = 0;
      kick();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    banner.addEventListener("pointermove", pointer);
    banner.addEventListener("pointerleave", leave);
    resize();
    return () => {
      wake.current = null;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      banner.removeEventListener("pointermove", pointer);
      banner.removeEventListener("pointerleave", leave);
    };
  }, [kind]);
  return (
    <canvas ref={ref} className="workspace-art-canvas" aria-hidden="true" />
  );
}

function ProjectGlobe({ playing }: { playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const playback = useRef(playing);
  const wake = useRef<(() => void) | null>(null);
  playback.current = playing;
  useEffect(() => { wake.current?.(); }, [playing]);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let frame = 0,
      phi = 0.65,
      last = 0,
      target = 0,
      drag = 0;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    const globe = createGlobe(canvas, {
      width: 660,
      height: 660,
      devicePixelRatio: ratio,
      phi,
      theta: -0.05,
      dark: 1,
      diffuse: 1.7,
      mapSamples: 18000,
      mapBrightness: 5,
      baseColor: [0.3, 0.46, 0.34],
      glowColor: [0.18, 0.31, 0.2],
      markerColor: [0.88, 0.77, 0.38],
      mapBaseBrightness: 0.025,
      markers: [
        { location: [6.52, 3.38], size: 0.045 },
        { location: [51.5, -0.12], size: 0.035 },
        { location: [1.35, 103.82], size: 0.035 },
        { location: [40.71, -74.01], size: 0.035 },
      ],
      arcs: [
        { from: [6.52, 3.38], to: [51.5, -0.12] },
        { from: [51.5, -0.12], to: [40.71, -74.01] },
        { from: [6.52, 3.38], to: [1.35, 103.82] },
      ],
      arcColor: [0.71, 0.83, 0.49],
      arcWidth: 0.4,
      arcHeight: 0.24,
    });
    const draw = (now: number) => {
      frame = 0;
      if (isPageScrolling() || (last && now - last < 32)) { frame = requestAnimationFrame(draw); return; }
      const elapsed = last ? Math.min(50, now - last) : 0;
      last = now;
      if (playback.current) phi += elapsed * 0.000025;
      drag += (target - drag) * 0.08;
      globe.update({ phi: phi + drag });
      canvas.dataset.ready = "true";
      if (playback.current || Math.abs(target - drag) > 0.001)
        frame = requestAnimationFrame(draw);
      else last = 0;
    };
    const kick = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    wake.current = kick;
    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      globe.update({
        width: Math.round(bounds.width * ratio),
        height: Math.round(bounds.height * ratio),
      });
      kick();
    };
    const banner = canvas.closest(".hero-banner");
    const pointer = (event: Event) => {
      if (!banner || matchMedia("(prefers-reduced-motion: reduce)").matches)
        return;
      const bounds = banner.getBoundingClientRect();
      target =
        (((event as PointerEvent).clientX - bounds.left) / bounds.width) * 0.3 -
        0.15;
      kick();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    banner?.addEventListener("pointermove", pointer);
    resize();
    return () => {
      wake.current = null;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      banner?.removeEventListener("pointermove", pointer);
      globe.destroy();
    };
  }, []);
  return (
    <canvas ref={ref} className="workspace-project-globe" aria-hidden="true" />
  );
}

export default function WorkspaceBannerArt({
  variant,
}: {
  variant: ArtVariant;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const playing = useArtPlayback(ref);
  useEffect(() => {
    const art = ref.current;
    const banner = art?.closest('.hero-banner');
    if (!art || !banner || (variant !== 'api' && variant !== 'evidence')) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const reset = () => { art.style.setProperty('--art-x', '0px'); art.style.setProperty('--art-y', '0px'); };
    const pointer = (event: Event) => {
      if (motion.matches) return;
      const bounds = banner.getBoundingClientRect(), point = event as PointerEvent;
      art.style.setProperty('--art-x', `${((point.clientX - bounds.left) / bounds.width - .5) * 12}px`);
      art.style.setProperty('--art-y', `${((point.clientY - bounds.top) / bounds.height - .5) * 8}px`);
    };
    const changed = () => { if (motion.matches) reset(); };
    banner.addEventListener('pointermove', pointer, { passive: true });
    banner.addEventListener('pointerleave', reset);
    motion.addEventListener('change', changed);
    return () => { banner.removeEventListener('pointermove', pointer); banner.removeEventListener('pointerleave', reset); motion.removeEventListener('change', changed); };
  }, [variant]);
  const speed = playing ? 0.12 : 0;
  return (
    <div
      ref={ref}
      className={`workspace-banner-art workspace-art-${variant}`}
      data-banner-reference={references[variant]}
      aria-hidden="true"
    >
      <div className="workspace-art-surface">
        {variant === "api" && (
          <Warp
            width="100%"
            height="100%"
            colors={["#040c08", "#17482f", "#62a35d", "#e4eeb1"]}
            shape="stripes"
            shapeScale={0.3}
            proportion={0.4}
            softness={0.22}
            distortion={0.32}
            swirl={0.58}
            swirlIterations={5}
            scale={1.25}
            rotation={115}
            speed={speed}
            frame={12}
            minPixelRatio={1}
            maxPixelCount={500000}
          />
        )}
        {variant === "evidence" && (
          <Swirl
            width="100%"
            height="100%"
            colors={["#0a1c14", "#687d70", "#e1e5d3", "#334b3c"]}
            colorBack="#040c08"
            bandCount={4}
            twist={0.58}
            center={0.18}
            proportion={0.36}
            softness={0.42}
            noise={0.025}
            noiseFrequency={0.3}
            scale={1.35}
            rotation={325}
            offsetX={0.12}
            speed={speed * 0.7}
            frame={18}
            minPixelRatio={1}
            maxPixelCount={500000}
          />
        )}
        {variant === "integrations" && <><MeshGradient width="100%" height="100%" colors={["#040c08","#0c3021","#356347","#bacb83"]} distortion={0.8} swirl={0.35} grainMixer={0.12} grainOverlay={0.035} scale={1.15} rotation={15} speed={playing?0.12:0} frame={22} minPixelRatio={1} maxPixelCount={500000}/><div className="integration-verde-glass"><ShaderBackground preset="verde" pointerScope="banner"/></div></>}
        {variant === "reports" && (
          <FlowCanvas kind="contours" playing={playing} />
        )}
        {variant === "projects" && <ProjectGlobe playing={playing} />}
      </div>
      {variant==='integrations'&&<IntegrationBannerTiles/>}
    </div>
  );
}
