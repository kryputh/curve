import { useEffect, useRef, type RefObject } from 'react';

export interface CanvasSurface {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
  dpr: number;
}

export function useCanvas(ref: RefObject<HTMLCanvasElement | null>, onResize: (surface: CanvasSurface) => void, options: { maxDpr: number }) {
  const surface = useRef<CanvasSurface | null>(null);
  const callback = useRef(onResize);
  callback.current = onResize;
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const resize = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, options.maxDpr);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      surface.current = { context, width, height, dpr };
      callback.current(surface.current);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    return () => { observer.disconnect(); surface.current = null; };
  }, [ref, options.maxDpr]);
  return surface;
}

export function localPoint(element: HTMLElement, clientX: number, clientY: number) {
  const bounds = element.getBoundingClientRect();
  return { x: (clientX - bounds.left) * element.clientWidth / bounds.width, y: (clientY - bounds.top) * element.clientHeight / bounds.height };
}

export function fillSquare(context: CanvasRenderingContext2D, x: number, y: number, size: number, dpr: number) {
  context.fillRect(Math.round((x - size / 2) * dpr) / dpr, Math.round((y - size / 2) * dpr) / dpr, size, size);
}
