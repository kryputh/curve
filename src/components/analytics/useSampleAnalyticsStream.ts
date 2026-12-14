import { createContext, useContext, useEffect, useState } from "react";

export const PreviewInterval = createContext<number | undefined>(undefined);
export const defaultRefresh = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 3000;

/** One timer per visible analytics page; no network or synthetic live-data claim. */
export function useSampleAnalyticsStream(enabled = true) {
  const interval = useContext(PreviewInterval) ?? defaultRefresh();
  const [running, setRunning] = useState(
    interval > 0,
  );
  useEffect(() => setRunning(interval > 0), [interval]);
  const [frame, setFrame] = useState({ tick: 0, updatedAt: Date.now() });
  useEffect(() => {
    if (!running || !enabled) return;
    const timer = window.setInterval(() => {
      if (!document.hidden)
        setFrame((value) => ({ tick: value.tick + 1, updatedAt: Date.now() }));
    }, interval || 3000);
    return () => clearInterval(timer);
  }, [running, enabled, interval]);
  return { ...frame, running, setRunning };
}
