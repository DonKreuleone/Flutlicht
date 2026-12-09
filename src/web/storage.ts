// Dauerhafte lokale Speicherung in IndexedDB. Jeder Speichervorgang ist eine atomare Transaktion,
// die den vorherigen gültigen Stand als Sicherung aufbewahrt.
import { deserialize, type SaveMeta, SaveError } from '../engine';

export interface CloudInfo { rev: number; syncedAt: string; base: string }
export interface SlotMeta extends SaveMeta { id: string; savedAt: string; bytes: number; cloud?: CloudInfo | null; dirty?: boolean }

const DB = 'flutlicht';
const VER = 1;
let dbp: Promise<IDBDatabase> | null = null;
let memory: Map<string, any> | null = null; // Rückfall, falls IndexedDB nicht verfügbar ist

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB, VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of ['meta', 'data', 'backup', 'kv']) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Datenbank blockiert'));
    } catch (e) { reject(e); }
  });
  dbp.catch(() => { memory = memory ?? new Map(); });
  return dbp;
}

export async function storageAvailable(): Promise<boolean> {
  try { await open(); return true; } catch { return false; }
}

function p<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error ?? new Error('Transaktion abgebrochen')); });
}

export async function listSlots(): Promise<SlotMeta[]> {
  try {
    const db = await open();
    const tx = db.transaction('meta', 'readonly');
    const all = (await p(tx.objectStore('meta').getAll())) as SlotMeta[];
    return all.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [...(memory?.values() ?? [])].filter((x) => x.kind === 'meta').map((x) => x.v);
  }
}

/** Speichert atomar: alter Stand wandert in die Sicherung, neuer Stand wird Hauptstand. */
export async function writeSlot(id: string, text: string, meta: SaveMeta, extra?: Partial<SlotMeta>): Promise<SlotMeta> {
  const prev = await getMeta(id);
  const m: SlotMeta = { ...meta, id, savedAt: new Date().toISOString(), bytes: text.length, cloud: prev?.cloud ?? null, dirty: true, ...extra };
  try {
    const db = await open();
    const tx = db.transaction(['meta', 'data', 'backup'], 'readwrite');
    const data = tx.objectStore('data');
    const old = await p(data.get(id));
    if (old) tx.objectStore('backup').put(old, id);
    data.put(text, id);
    tx.objectStore('meta').put(m, id);
    await done(tx);
  } catch (e) {
    if (!memory) throw new Error(`Speichern fehlgeschlagen. ${(e as Error)?.message ?? ''}`.trim());
    const old = memory.get('d:' + id);
    if (old) memory.set('b:' + id, old);
    memory.set('d:' + id, text);
    memory.set('m:' + id, { kind: 'meta', v: m });
  }
  return m;
}

export async function getMeta(id: string): Promise<SlotMeta | null> {
  try {
    const db = await open();
    return ((await p(db.transaction('meta').objectStore('meta').get(id))) as SlotMeta) ?? null;
  } catch {
    return memory?.get('m:' + id)?.v ?? null;
  }
}

export async function setMeta(id: string, patch: Partial<SlotMeta>): Promise<void> {
  const m = await getMeta(id);
  if (!m) return;
  const n = { ...m, ...patch };
  try {
    const db = await open();
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put(n, id);
    await done(tx);
  } catch { memory?.set('m:' + id, { kind: 'meta', v: n }); }
}

export async function readText(id: string, which: 'data' | 'backup' = 'data'): Promise<string | null> {
  try {
    const db = await open();
    return ((await p(db.transaction(which).objectStore(which).get(id))) as string) ?? null;
  } catch {
    return memory?.get((which === 'data' ? 'd:' : 'b:') + id) ?? null;
  }
}

/** Lädt einen Spielstand. Ist der Hauptstand beschädigt, wird die letzte gültige Sicherung verwendet. */
export async function loadSlot(id: string): Promise<{ text: string; fromBackup: boolean; error?: string }> {
  const main = await readText(id, 'data');
  if (main) {
    try { deserialize(main); return { text: main, fromBackup: false }; }
    catch (e) {
      const back = await readText(id, 'backup');
      if (back) {
        try { deserialize(back); return { text: back, fromBackup: true, error: (e as SaveError).message }; } catch { /* beide kaputt */ }
      }
      throw e;
    }
  }
  const back = await readText(id, 'backup');
  if (back) return { text: back, fromBackup: true, error: 'Der Hauptspielstand fehlt.' };
  throw new SaveError('Spielstand nicht gefunden.', 'kaputt');
}

export async function deleteSlot(id: string): Promise<void> {
  try {
    const db = await open();
    const tx = db.transaction(['meta', 'data', 'backup'], 'readwrite');
    for (const s of ['meta', 'data', 'backup']) tx.objectStore(s).delete(id);
    await done(tx);
  } catch { for (const k of ['m:', 'd:', 'b:']) memory?.delete(k + id); }
}

export async function kvGet<T>(key: string): Promise<T | null> {
  try { const db = await open(); return ((await p(db.transaction('kv').objectStore('kv').get(key))) as T) ?? null; } catch { return memory?.get('kv:' + key) ?? null; }
}
export async function kvSet(key: string, v: unknown): Promise<void> {
  try { const db = await open(); const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, key); await done(tx); } catch { memory?.set('kv:' + key, v); }
}

export function newSlotId(): string {
  return 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
}

export async function requestPersistence(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}

// Kleine Einstellungen im localStorage (fehlertolerant)
export function lsGet<T>(k: string, d: T): T {
  try { const v = localStorage.getItem('fl:' + k); return v ? (JSON.parse(v) as T) : d; } catch { return d; }
}
export function lsSet(k: string, v: unknown): void {
  try { localStorage.setItem('fl:' + k, JSON.stringify(v)); } catch { /* ignorieren */ }
}
