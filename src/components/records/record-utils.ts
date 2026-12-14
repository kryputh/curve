import { useEffect, useState } from 'react';

export function useRecordStorage<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    try { const saved = localStorage.getItem(key); if (saved) return JSON.parse(saved) as T; } catch { /* Use the initial state if browser storage is unavailable. */ }
    return typeof initial === 'function' ? (initial as () => T)() : initial;
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* The open session remains usable. */ } }, [key, value]);
  return [value, setValue] as const;
}

export const recordId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
export const escapeHtml = (value: unknown) => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
export const displayDate = (value: string) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const csvText = (rows: unknown[][]) => rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');

export function downloadRecord(filename: string, content: Blob | string, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printRecordDocument(html: string) {
  const popup = window.open('', '_blank', 'width=1000,height=800');
  if (!popup) return false;
  popup.document.open(); popup.document.write(html); popup.document.close();
  popup.focus();
  setTimeout(() => popup.print(), 250);
  return true;
}

export function activity(message: string) {
  window.dispatchEvent(new CustomEvent('curve:activity', { detail: { message, time: new Date().toISOString() } }));
}

async function fileDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('curve-record-files', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function storeEvidenceFile(id: string, file: File) {
  const db = await fileDatabase();
  try { await new Promise<void>((resolve, reject) => { const transaction = db.transaction('files', 'readwrite'); transaction.objectStore('files').put(file, id); transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error); }); }
  finally { db.close(); }
}

export async function readEvidenceFile(id: string) {
  const db = await fileDatabase();
  try { return await new Promise<File | undefined>((resolve, reject) => { const request = db.transaction('files').objectStore('files').get(id); request.onsuccess = () => resolve(request.result as File | undefined); request.onerror = () => reject(request.error); }); }
  finally { db.close(); }
}

export async function removeEvidenceFile(id: string) {
  const db = await fileDatabase();
  try { await new Promise<void>((resolve, reject) => { const transaction = db.transaction('files', 'readwrite'); transaction.objectStore('files').delete(id); transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error); }); }
  finally { db.close(); }
}
