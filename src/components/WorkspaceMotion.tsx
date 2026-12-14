import { useEffect } from 'react';

/** Native scrolling stays native. Decorative work yields while the viewport moves. */
export function useWorkspaceScrolling() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const root = document.documentElement;
    const scroll = () => {
      if (!root.hasAttribute('data-curve-scrolling')) root.setAttribute('data-curve-scrolling','');
      clearTimeout(timer);
      timer = setTimeout(() => root.removeAttribute('data-curve-scrolling'), 140);
    };
    window.addEventListener('scroll', scroll, { capture:true,passive:true });
    return () => { window.removeEventListener('scroll', scroll, true); clearTimeout(timer); root.removeAttribute('data-curve-scrolling'); };
  }, []);
}

