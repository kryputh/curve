import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export function useReducedMotion() {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return reduced;
}

export function useLazyRef<T>(create: () => T) {
  const value = useRef<T | null>(null);
  const factory = useRef(create);
  factory.current = create;
  return useMemo(() => ({
    get current(): T {
      if (value.current === null) value.current = factory.current();
      return value.current;
    },
  }), []);
}

export function useInView(ref: RefObject<HTMLElement | null>, rootMargin = '0px') {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(entries => setVisible(entries.some(entry => entry.isIntersecting)), { rootMargin });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, rootMargin]);
  return visible;
}

export function useInterval(callback: () => void, delay: number | null, enabled = true) {
  const latest = useRef(callback);
  latest.current = callback;
  useEffect(() => {
    if (delay === null || !enabled) return;
    const timer = window.setInterval(() => latest.current(), delay);
    return () => window.clearInterval(timer);
  }, [delay, enabled]);
}

export function useAnimationLoop(ref: RefObject<HTMLElement | null>, step: (time: number, delta: number) => boolean) {
  const latest = useRef(step);
  latest.current = step;
  const controls = useMemo(() => {
    let frame = 0;
    let previous = 0;
    let enabled = false;
    let visible = true;
    const tick = (now: number) => {
      frame = 0;
      if (!enabled || !visible || document.hidden) { previous = 0; return; }
      const delta = previous ? Math.min((now - previous) / 1000, .05) : 1 / 60;
      previous = now;
      if (latest.current(now, delta)) frame = requestAnimationFrame(tick);
    };
    return {
      kick() { if (enabled && visible && !document.hidden && !frame) frame = requestAnimationFrame(tick); },
      start() { enabled = true; this.kick(); },
      stop() { enabled = false; cancelAnimationFrame(frame); frame = 0; previous = 0; },
      visible(value: boolean) { visible = value; if (value) this.kick(); },
    };
  }, []);
  useEffect(() => {
    controls.start();
    const observer = new IntersectionObserver(entries => controls.visible(entries.some(entry => entry.isIntersecting)));
    if (ref.current) observer.observe(ref.current);
    const wake = () => controls.kick();
    document.addEventListener('visibilitychange', wake);
    return () => { controls.stop(); observer.disconnect(); document.removeEventListener('visibilitychange', wake); };
  }, [controls, ref]);
  return controls;
}

export interface Spring { position: number; velocity: number }
export function settleSpring(spring: Spring, target: number, delta: number, reduced: boolean, options: { stiffness: number; damping: number; epsilon: number; velocityEpsilon: number }) {
  if (reduced) { spring.position = target; spring.velocity = 0; return false; }
  const time = Math.min(delta, .04);
  const omega = Math.sqrt(options.stiffness);
  const difference = spring.position - target;
  const c = spring.velocity + omega * difference;
  const decay = Math.exp(-omega * time);
  spring.position = target + (difference + c * time) * decay;
  spring.velocity = (spring.velocity - omega * c * time) * decay;
  const moving = Math.abs(spring.position - target) > options.epsilon || Math.abs(spring.velocity) > options.velocityEpsilon;
  if (!moving) { spring.position = target; spring.velocity = 0; }
  return moving;
}
