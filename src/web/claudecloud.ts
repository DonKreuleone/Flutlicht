// Cloud im Claude-Konto: läuft Flutlicht als Seite in Claude (Browser oder Claude-App), liegen die
// Spielstände privat im eigenen Bereich der Seitendatenbank. So geht es auf jedem Gerät weiter,
// auf dem die Seite geöffnet wird, ganz ohne eigenen Server.
// Ablage je Spielstand: data/users/<id>/<slot> mit Kopfdaten, der Inhalt komprimiert in Teilen
// unter data/users/<id>/<slot>/chunks/<n>. Jeder Upload hat eine eigene Kennung (gen), damit nie
// Teile verschiedener Stände gemischt werden.

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ClaudeCloudEntry { slot: string; rev: number; meta: any; updatedAt: string; device: string }
interface Conn { db: any; uid: string }

let conn: Promise<Conn | null> | null = null;

/** Läuft die Seite in Claude? (synchron, ohne auf die Freigabe zu warten) */
export function inClaude(): boolean {
  return typeof (globalThis as any).claude?.use === 'function';
}

/** Verbindung zur Seitendatenbank, oder null außerhalb von Claude und ohne Anmeldung. */
export function claudeCloud(): Promise<Conn | null> {
  if (conn) return conn;
  const c = (globalThis as any).claude;
  if (!c || typeof c.use !== 'function') return (conn = Promise.resolve(null));
  conn = (async () => {
    try {
      const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
      if (!db || !user) return null;
      const uid = await user.id();
      return uid ? { db, uid } : null;
    } catch {
      return null;
    }
  })();
  return conn;
}

const CHUNK_GZ = 190_000; // Zeichen Base64 je Teil, ein Dokument darf 256 KiB haben
const CHUNK_RAW = 110_000; // unkomprimiert, Anführungszeichen werden beim Speichern maskiert

function toB64(buf: Uint8Array): string {
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(buf.subarray(i, i + 0x8000)));
  return btoa(s);
}
function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
function split(s: string, n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n));
  return out.length ? out : [''];
}

async function pack(text: string): Promise<{ enc: 'gz64' | 'raw'; parts: string[] }> {
  if (typeof CompressionStream !== 'undefined') {
    try {
      const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
      const buf = new Uint8Array(await new Response(stream).arrayBuffer());
      return { enc: 'gz64', parts: split(toB64(buf), CHUNK_GZ) };
    } catch { /* ohne Kompression weiter */ }
  }
  return { enc: 'raw', parts: split(text, CHUNK_RAW) };
}
async function unpack(enc: string, joined: string): Promise<string> {
  if (enc !== 'gz64') return joined;
  if (typeof DecompressionStream === 'undefined') throw new Error('Dieser Browser kann den komprimierten Cloud-Spielstand nicht öffnen. Bitte den Browser aktualisieren.');
  const stream = new Blob([fromB64(joined) as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).text();
}

async function need(): Promise<Conn> {
  const c = await claudeCloud();
  if (!c) throw new Error('Die Cloud im Claude-Konto ist hier nicht verfügbar. Sie funktioniert, wenn Flutlicht angemeldet in Claude geöffnet ist.');
  return c;
}
const slotRef = (c: Conn, slot: string) => c.db.collection(`data/users/${c.uid}`).doc(slot);
const errText = (e: any): string => (e?.code === 'quota_exceeded' ? 'Der Speicher in Claude ist voll. Bitte alte Cloud-Spielstände löschen.' : e?.message ?? String(e));

export async function ccList(): Promise<ClaudeCloudEntry[]> {
  const c = await need();
  const snap = await c.db.collection(`data/users/${c.uid}`).get();
  return snap.docs.filter((d: any) => d.exists).map((d: any) => {
    const x = d.data() ?? {};
    return { slot: d.id, rev: x.rev ?? 0, meta: x.meta ?? {}, updatedAt: x.updatedAt ?? '', device: x.device ?? '' };
  }).sort((a: ClaudeCloudEntry, b: ClaudeCloudEntry) => (b.updatedAt > a.updatedAt ? 1 : -1));
}

/** Kopfdaten eines Cloud-Spielstands oder null. */
export async function ccHead(slot: string): Promise<ClaudeCloudEntry | null> {
  const c = await need();
  const d = await slotRef(c, slot).get();
  if (!d.exists) return null;
  const x = d.data() ?? {};
  return { slot, rev: x.rev ?? 0, meta: x.meta ?? {}, updatedAt: x.updatedAt ?? '', device: x.device ?? '' };
}

/** Lädt hoch. baseRev wie beim Server, -1 überschreibt bewusst. Gibt die neue Version oder den Konflikt zurück. */
export async function ccPut(slot: string, text: string, meta: any, baseRev: number, device: string): Promise<{ rev: number } | { conflict: ClaudeCloudEntry }> {
  const c = await need();
  const ref = slotRef(c, slot);
  try {
    const cur = await ref.get();
    const old = cur.exists ? cur.data() ?? {} : null;
    const curRev = old?.rev ?? 0;
    if (baseRev >= 0 && old && curRev !== baseRev) return { conflict: { slot, rev: curRev, meta: old.meta ?? {}, updatedAt: old.updatedAt ?? '', device: old.device ?? '' } };
    const { enc, parts } = await pack(text);
    const gen = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    for (let i = 0; i < parts.length; i++) await ref.collection('chunks').doc(String(i)).set({ gen, i, d: parts[i] });
    const rev = curRev + 1;
    await ref.set({ rev, gen, n: parts.length, enc, meta, updatedAt: new Date().toISOString(), device });
    // übrig gebliebene Teile eines früheren, größeren Stands entfernen
    for (let i = parts.length; i < (old?.n ?? 0); i++) { try { await ref.collection('chunks').doc(String(i)).delete(); } catch { /* egal */ } }
    return { rev };
  } catch (e) {
    throw new Error(errText(e));
  }
}

export async function ccGet(slot: string): Promise<{ rev: number; meta: any; text: string }> {
  const c = await need();
  const ref = slotRef(c, slot);
  const head = await ref.get();
  if (!head.exists) throw new Error('Dieser Spielstand liegt nicht mehr in der Cloud.');
  const h = head.data() ?? {};
  const parts: string[] = [];
  for (let i = 0; i < (h.n ?? 0); i++) {
    const d = await ref.collection('chunks').doc(String(i)).get();
    const x = d.exists ? d.data() ?? {} : null;
    if (!x || x.gen !== h.gen) throw new Error('Der Cloud-Spielstand wird gerade von einem anderen Gerät aktualisiert. Bitte gleich noch einmal versuchen.');
    parts.push(x.d ?? '');
  }
  return { rev: h.rev ?? 0, meta: h.meta ?? {}, text: await unpack(h.enc, parts.join('')) };
}

export async function ccDelete(slot: string): Promise<void> {
  const c = await need();
  const ref = slotRef(c, slot);
  const head = await ref.get();
  const n = head.exists ? head.data()?.n ?? 0 : 0;
  await ref.delete();
  for (let i = 0; i < n; i++) { try { await ref.collection('chunks').doc(String(i)).delete(); } catch { /* egal */ } }
}

/** Datei anbieten: in Claude über die Download-Freigabe, sonst über einen normalen Link. */
export async function claudeSaveFile(name: string, text: string): Promise<boolean> {
  const c = (globalThis as any).claude;
  if (!c?.use) return false;
  try {
    const dl = await c.use('downloads');
    if (!dl) return false;
    await dl.save({ filename: name, data: text });
    return true;
  } catch {
    return true; // abgelehnt oder abgebrochen, kein zweiter Weg
  }
}
