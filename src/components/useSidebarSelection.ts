import { useCallback, useLayoutEffect, useRef } from 'react';
import type { AppView } from './Sidebar';

/** One composited highlight moves between rows; navigation never remounts it. */
export function useSidebarSelection(currentView: AppView, onNavigate: (view: AppView) => void) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const selected = useRef(currentView);

  const move = useCallback((view: AppView) => {
    const body = bodyRef.current, indicator = indicatorRef.current;
    if (!body || !indicator) return;
    const buttons = Array.from(body.querySelectorAll<HTMLButtonElement>('[data-sidebar-view]'));
    const target = buttons.find(button => button.dataset.sidebarView === view);
    if (!target) return;
    const firstPlacement = !body.hasAttribute('data-selection-ready');
    if (firstPlacement) indicator.style.transition = 'none';
    const parent = body.getBoundingClientRect(), row = target.getBoundingClientRect();
    // Read geometry once; animate only the transform, not top/left or row layout.
    indicator.style.width = `${row.width}px`;
    indicator.style.height = `${row.height}px`;
    indicator.style.transform = `translate3d(${row.left - parent.left}px, ${row.top - parent.top}px, 0)`;
    buttons.forEach(button => button.toggleAttribute('data-sidebar-active', button === target));
    body.dataset.selectionReady = 'true';
    selected.current = view;
    if (firstPlacement) requestAnimationFrame(() => { if (indicator.isConnected) indicator.style.removeProperty('transition'); });
  }, []);

  useLayoutEffect(() => { move(currentView); }, [currentView, move]);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    let active = true;
    const observer = new ResizeObserver(() => move(selected.current));
    observer.observe(body);
    document.fonts.ready.then(() => { if (active) move(selected.current); });
    return () => { active = false; observer.disconnect(); };
  }, [move]);

  const select = useCallback((view: AppView) => {
    move(view); // Immediate feedback, before the destination page starts rendering.
    onNavigate(view);
  }, [move, onNavigate]);

  return { bodyRef, indicatorRef, select };
}
