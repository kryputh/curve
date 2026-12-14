import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from './motion';
export function RollText({ text, direction = 1, animate = true }: { text: string; direction?: number; animate?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!animate || prefersReducedMotion()) return;
    const animation = ref.current?.animate([{ transform: `translateY(${direction * 45}%)`, opacity: .3 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    return () => animation?.cancel();
  }, [text, direction, animate]);
  return <span style={{ display: 'inline-block', overflow: 'hidden', verticalAlign: 'bottom' }}><span ref={ref} style={{ display: 'inline-block' }}>{text}</span></span>;
}
