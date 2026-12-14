import { useEffect, useRef, type RefObject } from 'react';
import type { Rgb } from './math';

export type Palette = Record<string, Rgb>;
export function usePalette(ref: RefObject<HTMLElement | null>, tokens: Record<string, string>, onChange: () => void) {
  const palette = useRef<Palette | null>(null);
  const callback = useRef(onChange);
  callback.current = onChange;
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const sample = document.createElement('span');
    sample.hidden = true;
    root.append(sample);
    const read = () => {
      const next: Palette = {};
      for (const [name, token] of Object.entries(tokens)) {
        sample.style.color = `var(${token})`;
        const rgb = getComputedStyle(sample).color.match(/[\d.]+/g)?.slice(0, 3).map(Number);
        next[name] = (rgb?.length === 3 ? rgb : [80, 110, 70]) as unknown as Rgb;
      }
      palette.current = next;
      callback.current();
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
    return () => { observer.disconnect(); sample.remove(); };
  }, [ref, tokens]);
  return palette;
}
