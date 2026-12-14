import { useEffect, useState } from 'react';

export function useBrowserState<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    try { const stored = localStorage.getItem(key); if (stored) return JSON.parse(stored) as T; } catch { /* Storage may be unavailable. */ }
    return typeof initial === 'function' ? (initial as () => T)() : initial;
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Keep the current session usable. */ } }, [key, value]);
  return [value, setValue] as const;
}

export function downloadFile(filename: string, content: string, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const newId = () => crypto.randomUUID();
