// Zentraler App-Zustand. Die Oberfläche verändert den Spielzustand nur über Befehle (execute) oder den Server.
import { useSyncExternalStore } from 'react';
import {
  execute, serialize, deserialize, metaOf, prepareEvent, completeEvent, startSeason, newSeason, blockers, applyCmd,
  type Command, type CmdResult, type Game, type MatchdayRun, type MatchCmd, SaveError,
} from '../engine';
import * as storage from './storage';
import { api, ApiError, getSession, deviceName, subscribe } from './api';
import { claudeCloud, ccPut, ccGet, ccList, claudeSaveFile, inClaude } from './claudecloud';

export type Screen =
  | 'start' | 'new' | 'slots' | 'office' | 'squad' | 'lineup' | 'training' | 'transfers' | 'finance' | 'stadium'
  | 'club' | 'league' | 'news' | 'match' | 'review' | 'help' | 'settings' | 'online' | 'data' | 'replay';

export interface Toast { id: number; text: string; kind: 'ok' | 'bad' | 'info' }
export interface OnlineLeague {
  id: string; name: string; code: string; host: string; status: string; deadline: number | null;
  members: { uid: string; name: string; club: string; ready: boolean; online: boolean; away: boolean }[];
  allowLive: boolean; deadlineHours: number; live: null | { ev: number; minute: number }; rev: number;
}
export interface Settings { speed: number; autosave: boolean; theme: 'auto' | 'light' | 'dark'; tutorialDone: boolean; liveTicker: boolean; officeWindow?: boolean; scenes?: 'alle' | 'tore' | 'aus' }

export interface DialogReq { kind: 'confirm' | 'text'; text: string; value?: string; ok?: string; resolve: (v: any) => void }
export interface AppState {
  game: Game | null;
  slot: string | null;
  slotName: string;
  screen: Screen;
  params: Record<string, any>;
  run: MatchdayRun | null;
  runDone: boolean;
  lastSave: { at: string; ok: boolean; msg?: string } | null;
  toasts: Toast[];
  player: string | null;
  clubView: string | null;
  online: { league: OnlineLeague; uid: string; connected: boolean; read: number[] } | null;
  liveFeed: any[];
  busy: string | null;
  settings: Settings;
  menuOpen: boolean;
  cloudTick: number;
  /** Cloud im Claude-Konto: unbekannt (null), verfügbar oder nicht. */
  claudeCloud: boolean | null;
  dialog: DialogReq | null;
  /** Stand beim letzten Besuch, solange der Tagesbericht offen ist. */
  /** Der Server läuft mit einem anderen Stand als die App. */
  serverOld?: string | null;
  report: { serial: number; season: number; ev: number; bal: number; pos: number; fans: number; newsId: number; at: number } | null;
  v: number;
}

const listeners = new Set<() => void>();
export const S: AppState = {
  game: null, slot: null, slotName: '', screen: 'start', params: {}, run: null, runDone: false, lastSave: null, toasts: [], player: null, clubView: null,
  online: null, liveFeed: [], busy: null, menuOpen: false, cloudTick: 0, claudeCloud: inClaude() ? null : false, dialog: null, report: null, v: 0,
  settings: storage.lsGet<Settings>('settings', { speed: 2, autosave: true, theme: 'auto', tutorialDone: false, liveTicker: true }),
};
let snapshot = { ...S };
export function bump(): void {
  S.v++;
  snapshot = { ...S };
  for (const l of listeners) l();
}
export function useApp(): AppState {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => snapshot);
}

/** Eigene Rückfrage im Spiel (Browserdialoge sind in eingebetteten Ansichten gesperrt). */
export function askConfirm(text: string, ok = 'Ja'): Promise<boolean> {
  return new Promise((resolve) => { S.dialog = { kind: 'confirm', text, ok, resolve }; bump(); });
}
export function askText(text: string, value = ''): Promise<string | null> {
  return new Promise((resolve) => { S.dialog = { kind: 'text', text, value, resolve }; bump(); });
}
export function closeDialog(v: any): void {
  const d = S.dialog;
  S.dialog = null;
  bump();
  d?.resolve(v);
}

let toastId = 0;
export function toast(text: string, kind: Toast['kind'] = 'info'): void {
  if (!text) return;
  const t = { id: ++toastId, text, kind };
  S.toasts = [...S.toasts, t].slice(-3);
  bump();
  setTimeout(() => { S.toasts = S.toasts.filter((x) => x.id !== t.id); bump(); }, kind === 'bad' ? 6000 : 3500);
}

export function go(screen: Screen, params: Record<string, any> = {}): void {
  S.screen = screen;
  S.params = params;
  S.menuOpen = false;
  bump();
  if (typeof window !== 'undefined') window.scrollTo?.({ top: 0 });
}
export function openPlayer(id: string | null): void { S.player = id; bump(); }
/** Öffnet die Vereinsansicht mit Kader. Eine offene Spielerkarte wird dabei geschlossen. */
export function openClub(id: string | null): void { S.clubView = id; if (id) S.player = null; bump(); }
export function setSettings(p: Partial<Settings>): void {
  S.settings = { ...S.settings, ...p };
  storage.lsSet('settings', S.settings);
  applyTheme();
  bump();
}
export function applyTheme(): void {
  if (typeof document === 'undefined') return;
  const t = S.settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
}

export function myClub(): string {
  const g = S.game;
  if (!g) return '';
  if (S.online) return g.humans.find((h) => h.uid === S.online!.uid)?.club ?? '';
  return g.humans[0]?.club ?? '';
}
export function me() {
  const g = S.game;
  if (!g) return null;
  if (S.online) return g.humans.find((h) => h.uid === S.online!.uid) ?? null;
  return g.humans[0] ?? null;
}
export function readOnly(): boolean { return !!S.online; }

// ---------- Speichern ----------
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saving: Promise<void> | null = null;

export async function saveNow(manual = false): Promise<boolean> {
  if (!S.game || !S.slot || S.online) return false;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  if (saving) await saving;
  let okFlag = false;
  saving = (async () => {
    try {
      const text = serialize(S.game!);
      // Gegenprobe: die geschriebene Datei muss wieder lesbar sein
      deserialize(text);
      await storage.writeSlot(S.slot!, text, metaOf(S.game!), { career: S.slotName || S.game!.name });
      S.lastSave = { at: new Date().toISOString(), ok: true };
      storage.lsSet('lastSlot', S.slot);
      okFlag = true;
      if (manual) toast('Spielstand gespeichert.', 'ok');
      void autoCloudSync(manual);
    } catch (e) {
      S.lastSave = { at: new Date().toISOString(), ok: false, msg: (e as Error).message };
      toast(`Speichern fehlgeschlagen. ${(e as Error).message} Ihr letzter gültiger Stand bleibt erhalten.`, 'bad');
    }
    bump();
  })();
  await saving;
  saving = null;
  return okFlag;
}

export function autosave(delay = 600): void {
  if (!S.settings.autosave || S.online) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void saveNow(false); }, delay);
}

export async function newCareer(g: Game, slotName: string): Promise<void> {
  S.online = null;
  S.game = g;
  S.slot = storage.newSlotId();
  S.slotName = slotName;
  S.run = null;
  await saveNow(false);
  go('office');
  if (!S.settings.tutorialDone) S.params = { tour: true };
  bump();
}

export async function loadSlot(id: string): Promise<boolean> {
  try {
    S.busy = 'Spielstand wird geladen';
    bump();
    const r = await storage.loadSlot(id);
    const { game, migratedFrom } = deserialize(r.text);
    const meta = await storage.getMeta(id);
    S.online = null;
    S.game = game;
    S.slot = id;
    S.slotName = meta?.career ?? game.name;
    S.run = null;
    S.lastSave = { at: meta?.savedAt ?? new Date().toISOString(), ok: true };
    storage.lsSet('lastSlot', id);
    if (r.fromBackup) toast(`Der letzte Spielstand war beschädigt (${r.error}). Die letzte gültige Sicherung wurde geladen.`, 'bad');
    if (migratedFrom !== null) { toast(`Spielstand aus Format ${migratedFrom} wurde auf die aktuelle Version umgestellt.`, 'info'); await saveNow(false); }
    go(game.phase === 'end' ? 'review' : 'office');
    return true;
  } catch (e) {
    toast(e instanceof SaveError ? e.message : `Laden fehlgeschlagen. ${(e as Error).message}`, 'bad');
    return false;
  } finally {
    S.busy = null;
    bump();
  }
}

export async function importText(text: string, nameHint = ''): Promise<string | null> {
  const { game, migratedFrom } = deserialize(text);
  const id = storage.newSlotId();
  const re = serialize(game);
  await storage.writeSlot(id, re, metaOf(game), { career: nameHint || game.name, cloud: null });
  if (migratedFrom !== null) toast(`Importierter Spielstand wurde von Format ${migratedFrom} umgestellt.`, 'info');
  return id;
}

export function exportCurrent(): void {
  if (!S.game) return;
  const text = serialize(S.game);
  downloadText(text, `Flutlicht_${(S.slotName || S.game.name).replace(/[^\wäöüÄÖÜß-]+/g, '_')}_${S.game.season}.flutlicht.json`);
}
export function downloadText(text: string, name: string, type = 'application/json'): void {
  // In Claude laufen Downloads über die Freigabe der Seite
  if (inClaude()) { void claudeSaveFile(name, text).then((done) => { if (!done) plainDownload(text, name, type); }); return; }
  plainDownload(text, name, type);
}
function plainDownload(text: string, name: string, type: string): void {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ---------- Befehle ----------
const IMPORTANT = new Set(['bid', 'respond', 'renew', 'release', 'youth', 'build', 'loan', 'sponsor', 'hire', 'camp', 'job', 'list', 'scout']);

export async function act(cmd: Command, quiet = false): Promise<CmdResult> {
  if (!S.game) return { ok: false, msg: 'Kein Spiel geladen.' };
  if (S.online) {
    try {
      const r = await api<CmdResult & { rev: number }>(`/api/leagues/${S.online.league.id}/cmd`, { body: { cmd } });
      await refreshOnline();
      if (!r.ok && r.msg === 'Unbekannter Befehl.') r.msg = 'Der Server kennt diese Funktion noch nicht. Bitte Flutlicht auf dem Rechner, der die Liga bereitstellt, beenden und neu starten.';
      if (!quiet || !r.ok) toast(r.msg, r.ok ? 'ok' : 'bad');
      return r;
    } catch (e) {
      toast((e as Error).message, 'bad');
      return { ok: false, msg: (e as Error).message };
    }
  }
  const r = execute(S.game, myClub(), cmd);
  bump();
  if (r.msg && (!quiet || !r.ok)) toast(r.msg, r.ok ? 'ok' : 'bad');
  if (r.ok) autosave(IMPORTANT.has(cmd.t) ? 300 : 2500);
  return r;
}

// ---------- Spielablauf ----------
export function canContinue(): string[] {
  if (!S.game) return ['Kein Spiel geladen.'];
  return blockers(S.game, myClub());
}

export async function next(): Promise<void> {
  const g = S.game;
  if (!g || S.busy) return;
  if (S.online) { await toggleReady(); return; }
  if (S.run) { go('match'); return; }
  const b = canContinue();
  if (b.length) {
    toast(b[0], 'bad');
    if (b[0].startsWith('Aufstellung')) go('lineup');
    return;
  }
  if (g.phase === 'pre') {
    startSeason(g);
    toast('Die Saison beginnt!', 'ok');
    bump();
    await saveNow(false);
    go('office');
    return;
  }
  if (g.phase === 'end') {
    newSeason(g);
    bump();
    await saveNow(false);
    go('office');
    toast(`Willkommen in der Saison ${g.season}/${String(g.season + 1).slice(2)}.`, 'ok');
    return;
  }
  const club = myClub();
  const run = prepareEvent(g, [club]);
  if (!run) return;
  S.run = run;
  S.runDone = false;
  const mine = run.matches.find((m) => m.s[0].club === club || m.s[1].club === club);
  if (mine && S.settings.liveTicker) { go('match'); return; }
  finishMatchday();
}

export function matchCmd(cmd: MatchCmd): string | null {
  if (!S.run) return 'Kein laufendes Spiel.';
  const club = myClub();
  const m = S.run.matches.find((x) => x.s[0].club === club || x.s[1].club === club);
  if (!m) return 'Kein eigenes Spiel.';
  const side = m.s[0].club === club ? 0 : 1;
  const err = applyCmd(m, side, cmd);
  bump();
  return err;
}

export function finishMatchday(): void {
  const g = S.game;
  if (!g || !S.run) return;
  const run = S.run;
  completeEvent(g, run);
  S.run = null;
  S.runDone = false;
  bump();
  void saveNow(false);
  if (g.phase === 'end') go('review');
  else go('office', { results: run.idx });
}

// ---------- Online ----------
let unsub: (() => void) | null = null;
export async function enterLeague(id: string): Promise<void> {
  const s = getSession();
  if (!s) { toast('Bitte zuerst anmelden.', 'bad'); return; }
  S.busy = 'Liga wird geladen';
  bump();
  try {
    const r = await api<{ game: Game; league: OnlineLeague }>(`/api/leagues/${id}/state`);
    S.game = r.game;
    S.slot = null;
    S.run = null;
    S.online = { league: r.league, uid: s.user.id, connected: false, read: storage.lsGet<number[]>(`read:${id}`, []) };
    unsub?.();
    unsub = subscribe(id, (type, data) => {
      if (type === 'state' && S.online) {
        if (data.members) { S.online.league.members = data.members; bump(); }
        if (data.kind === 'live-start') S.liveFeed = [];
        if (data.rev !== S.online.league.rev || data.kind === 'live-start') void refreshOnline();
      }
      if (type === 'live') { S.liveFeed = [...S.liveFeed, data].slice(-400); if (data.done) void refreshOnline(); bump(); }
    }, (c) => { if (S.online) { S.online.connected = c; if (c) void refreshOnline(); bump(); } });
    go('office');
  } catch (e) {
    toast((e as Error).message, 'bad');
  } finally {
    S.busy = null;
    bump();
  }
}
export async function refreshOnline(): Promise<void> {
  if (!S.online) return;
  try {
    const r = await api<{ game: Game; league: OnlineLeague }>(`/api/leagues/${S.online.league.id}/state`);
    if (!S.online) return;
    S.game = r.game;
    S.online.league = r.league;
    bump();
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) { leaveOnlineView(); toast(e.message, 'bad'); }
  }
}
export function leaveOnlineView(): void {
  unsub?.();
  unsub = null;
  S.online = null;
  S.game = null;
  S.liveFeed = [];
  go('online');
}
export async function toggleReady(): Promise<void> {
  if (!S.online || !S.game) return;
  const meM = S.online.league.members.find((m) => m.uid === S.online!.uid);
  const b = blockers(S.game, myClub());
  if (!meM?.ready && b.length) { toast(b[0] + ' Bei Fristablauf wird die Aufstellung automatisch ergänzt.', 'bad'); }
  try {
    const r = await api<{ ok: boolean; msg: string }>(`/api/leagues/${S.online.league.id}/ready`, { body: { ready: !meM?.ready, at: S.game.serial } });
    toast(r.msg, 'ok');
    await refreshOnline();
  } catch (e) { toast((e as Error).message, 'bad'); }
}

// ---------- Cloud ----------
let lastCloud = 0;
let lastCloudPhase = '';
/** Welche Cloud gilt: das Konto auf dem Flutlicht-Server, sonst das Claude-Konto, wenn die Seite in Claude läuft. */
export async function cloudKind(): Promise<'server' | 'claude' | null> {
  if (getSession()) return 'server';
  return (await claudeCloud()) ? 'claude' : null;
}
claudeCloud().then((c) => { if (S.claudeCloud !== !!c) { S.claudeCloud = !!c; bump(); } }).catch(() => {});

export async function cloudList(): Promise<any[]> {
  const k = await cloudKind();
  if (k === 'server') return api('/api/cloud');
  if (k === 'claude') return ccList();
  return [];
}

export async function autoCloudSync(force = false): Promise<void> {
  if (!S.slot || S.online || !S.game) return;
  if (!(await cloudKind())) return;
  if (!storage.lsGet<boolean>('cloudAuto', true)) return;
  const phaseKey = `${S.game.season}:${S.game.phase}`;
  // Die Cloud im Claude-Konto sichert häufiger, damit das Handy den aktuellen Stand findet
  const gap = (await cloudKind()) === 'claude' ? 45_000 : 180_000;
  if (!force && Date.now() - lastCloud < gap && phaseKey === lastCloudPhase) return;
  if (cloudBusy) { cloudAgain = true; return; }
  const meta = await storage.getMeta(S.slot);
  if (force && meta && !meta.dirty) return;
  lastCloud = Date.now();
  lastCloudPhase = phaseKey;
  cloudBusy = true;
  try { await cloudUpload(S.slot, false); } catch { /* still, Status wird in Spielstände angezeigt */ } finally { cloudBusy = false; }
  // während des Hochladens neu gespeichert: gleich den neuen Stand nachschieben
  if (cloudAgain) { cloudAgain = false; void autoCloudSync(true); }
}
let cloudBusy = false;
let cloudAgain = false;

export interface CloudConflict { slot: string; local: storage.SlotMeta; server: { rev: number; meta: any; updatedAt: string; device: string } }
export let pendingConflict: CloudConflict | null = null;

export async function cloudUpload(slot: string, force: boolean): Promise<'ok' | 'conflict'> {
  const meta = await storage.getMeta(slot);
  const text = await storage.readText(slot);
  if (!meta || !text) throw new Error('Spielstand nicht gefunden.');
  if ((await cloudKind()) === 'claude') {
    const r = await ccPut(slot, text, meta, force ? -1 : meta.cloud?.rev ?? 0, deviceName());
    if ('conflict' in r) { pendingConflict = { slot, local: meta, server: r.conflict }; bump(); return 'conflict'; }
    await storage.setMeta(slot, { cloud: { rev: r.rev, syncedAt: new Date().toISOString(), base: meta.savedAt }, dirty: false });
    S.cloudTick++;
    bump();
    return 'ok';
  }
  try {
    const r = await api<{ rev: number }>(`/api/cloud/${slot}`, { method: 'PUT', body: { baseRev: force ? -1 : meta.cloud?.rev ?? 0, meta, text, device: deviceName() } });
    await storage.setMeta(slot, { cloud: { rev: r.rev, syncedAt: new Date().toISOString(), base: meta.savedAt }, dirty: false });
    S.cloudTick++;
    bump();
    return 'ok';
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) {
      pendingConflict = { slot, local: meta, server: e.data.server };
      bump();
      return 'conflict';
    }
    throw e;
  }
}
export function clearConflict(): void { pendingConflict = null; bump(); }

export async function cloudDownload(slot: string, asCopy: boolean): Promise<string> {
  const r = (await cloudKind()) === 'claude' ? await ccGet(slot) : await api<{ rev: number; meta: any; text: string }>(`/api/cloud/${slot}`);
  const id = asCopy ? storage.newSlotId() : slot;
  const { game } = deserialize(r.text);
  await storage.writeSlot(id, r.text, metaOf(game), { career: r.meta?.career ?? game.name, cloud: asCopy ? null : { rev: r.rev, syncedAt: new Date().toISOString(), base: r.meta?.savedAt ?? '' }, dirty: asCopy });
  S.cloudTick++;
  bump();
  return id;
}
