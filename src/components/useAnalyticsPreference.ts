import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

/** Remember local view preferences; never stores analytics credentials or visitor data. */
export function useAnalyticsPreference<T>(key: string, fallback: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try { const saved = localStorage.getItem(`curve.analytics.${key}`); return saved ? JSON.parse(saved) as T : fallback; }
    catch { return fallback; }
  });
  useEffect(() => {
    try { localStorage.setItem(`curve.analytics.${key}`, JSON.stringify(value)); } catch { /* Storage can be disabled. */ }
  }, [key, value]);
  return [value, setValue];
}
