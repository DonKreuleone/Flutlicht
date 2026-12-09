// Flutlicht-Server: liefert die Web-App aus, verwaltet Benutzerkonten, Cloud-Spielstände und Online-Ligen.
// Der Server ist für Ergebnisse, Finanzen, Transfers und den verbindlichen Spielzustand allein zuständig.
import http from 'node:http';
import { createHash, randomBytes, scryptSync, timingSafeEqual, randomUUID } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, tx, type DB } from './db';

/** Ältere Online-Ligen beim Laden auf das aktuelle Spielformat bringen. */
function upgrade(game: any): any {
  const v = typeof game?.v === 'number' ? game.v : 0;
  // migrate läuft auch beim aktuellen Format, um Altlasten wie zu junge Spieler zu bereinigen
  return v <= SAVE_VERSION ? migrate(game, v) : game;
}
import { fetchFootballData, FD_COMPS } from './footballdata';
import {
  createGame, generateSampleDataset, execute, addHuman, prepareEvent, finishRun, completeEvent, startSeason, newSeason,
  repairLineup, stepRun, applyCmd, squadStrength, acceptJob, type Game, type Command, type MatchdayRun, type MatchCmd, type LeagueComp, validateDataset,
  migrate, SAVE_VERSION,
} from '../engine';

declare const __APP_VERSION__: string;
declare const __BUILD_STAMP__: string;
const BUILD = typeof __BUILD_STAMP__ !== 'undefined' ? __BUILD_STAMP__ : 'Entwicklung';
const VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

// ---------- Konfiguration ----------
const here = dirname(fileURLToPath(import.meta.url));
function loadEnv(file: string): void {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
loadEnv(resolve(here, '..', '.env'));
loadEnv(resolve(process.cwd(), '.env'));
export interface ServerConfig { port: number; host: string; dataDir: string; webDir: string; tickMs: number; quiet?: boolean }
const defaults: ServerConfig = {
  port: Number(process.env.PORT ?? 8080),
  host: process.env.HOST ?? '0.0.0.0',
  dataDir: resolve(process.env.DATA_DIR ?? resolve(here, '..', 'daten')),
  webDir: resolve(process.env.WEB_DIR ?? resolve(here, 'web')),
  tickMs: Number(process.env.LIVE_TICK_MS ?? 700),
};

// ---------- Hilfsfunktionen ----------
class HttpError extends Error { constructor(public status: number, msg: string, public data?: any) { super(msg); } }
const now = () => Date.now();
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
function hashPw(pw: string, salt: string): string { return scryptSync(pw, salt, 32).toString('hex'); }
function code6(): string {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(randomBytes(6)).map((b) => a[b % a.length]).join('');
}

interface Ctx { req: http.IncomingMessage; res: http.ServerResponse; url: URL; body: any; user: { id: string; name: string } | null; ip: string }

// ---------- Ligazustand im Speicher ----------
interface LeagueSettings { deadlineHours: number; allowLive: boolean }
interface LiveRun { run: MatchdayRun; timer: ReturnType<typeof setInterval>; queue: { club: string; cmd: MatchCmd }[]; sent: Record<string, number> }
interface LeagueRec { id: string; name: string; code: string; host: string; settings: LeagueSettings; game: Game; rev: number; status: 'open' | 'advancing' | 'live'; deadline: number | null; gz: Buffer | null; gzRev: number; live: LiveRun | null }

export function createServer(cfgIn: Partial<ServerConfig> = {}) {
  const cfg = { ...defaults, ...cfgIn };
  const db: DB = openDb(cfg.dataDir);
  const leagues = new Map<string, LeagueRec>();
  const streams = new Map<string, Set<{ uid: string; res: http.ServerResponse }>>();
  const authHits = new Map<string, { n: number; t: number }>();
  const log = (...a: unknown[]) => { if (!cfg.quiet) console.log(new Date().toISOString(), ...a); };

  // Nach einem Neustart sind keine Live-Spieltage mehr aktiv; der zuletzt gespeicherte Stand gilt.
  db.prepare("UPDATE leagues SET status = 'open' WHERE status != 'open'").run();

  function loadLeague(id: string): LeagueRec {
    const c = leagues.get(id);
    if (c) return c;
    const row = db.prepare('SELECT * FROM leagues WHERE id = ?').get(id) as any;
    if (!row) throw new HttpError(404, 'Liga nicht gefunden.');
    const rec: LeagueRec = { id: row.id, name: row.name, code: row.code, host: row.host, settings: JSON.parse(row.settings), game: upgrade(JSON.parse(gunzipSync(row.state).toString('utf8'))), rev: row.rev, status: row.status, deadline: row.deadline, gz: null, gzRev: -1, live: null };
    leagues.set(id, rec);
    return rec;
  }

  function persist(L: LeagueRec): void {
    const data = gzipSync(Buffer.from(JSON.stringify(L.game)));
    const prevRev = L.rev;
    L.rev++;
    const r = db.prepare('UPDATE leagues SET state = ?, rev = ?, status = ?, deadline = ?, updated = ? WHERE id = ? AND rev = ?').run(data, L.rev, L.status, L.deadline, now(), L.id, prevRev);
    if (Number(r.changes) !== 1) { leagues.delete(L.id); throw new HttpError(409, 'Der Ligazustand wurde gleichzeitig geändert. Bitte erneut versuchen.'); }
  }

  function members(L: LeagueRec) {
    const rows = db.prepare('SELECT user_id, club, name, ready, last_seen FROM members WHERE league_id = ? AND left_at IS NULL').all(L.id) as any[];
    const online = new Set([...(streams.get(L.id) ?? [])].map((s) => s.uid));
    const awayAfter = L.settings.deadlineHours * 3600_000;
    return rows.map((r) => ({ uid: r.user_id as string, name: r.name as string, club: r.club as string, ready: !!r.ready, online: online.has(r.user_id), away: now() - r.last_seen > awayAfter }));
  }

  function leagueInfo(L: LeagueRec) {
    return { id: L.id, name: L.name, code: L.code, host: L.host, status: L.status, deadline: L.deadline, members: members(L), allowLive: L.settings.allowLive, deadlineHours: L.settings.deadlineHours, live: L.live ? { ev: L.live.run.idx, minute: L.live.run.matches[0]?.minute ?? 0 } : null, rev: L.rev };
  }

  function broadcast(leagueId: string, event: string, data: unknown): void {
    const set = streams.get(leagueId);
    if (!set) return;
    const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const s of set) { try { s.res.write(msg); } catch { /* Verbindung weg */ } }
  }

  function memberOf(L: LeagueRec, uid: string) {
    const m = db.prepare('SELECT * FROM members WHERE league_id = ? AND user_id = ? AND left_at IS NULL').get(L.id, uid) as any;
    if (!m) throw new HttpError(403, 'Sie sind kein Mitglied dieser Liga.');
    db.prepare('UPDATE members SET last_seen = ? WHERE league_id = ? AND user_id = ?').run(now(), L.id, uid);
    return m;
  }

  /** Verbindlicher Spieltagsschritt. Läuft synchron, daher keine doppelte Berechnung möglich. */
  function advance(L: LeagueRec, reason: string): void {
    if (L.status !== 'open') return;
    L.status = 'advancing';
    try {
      const g = L.game;
      for (const h of g.humans) {
        if (h.sacked) {
          const target = h.sacked.offers[0] ?? Object.values(g.clubs).find((c) => !c.human)?.id;
          if (target) { h.sacked.offers = [target]; acceptJob(g, h, target); db.prepare('UPDATE members SET club = ? WHERE league_id = ? AND user_id = ?').run(target, L.id, h.uid ?? ''); }
        }
        const c = g.clubs[h.club];
        if (c && g.phase === 'season') repairLineup(g, c);
      }
      if (g.phase === 'pre') startSeason(g);
      else if (g.phase === 'end') newSeason(g);
      else {
        const run = prepareEvent(g, []);
        if (run) { finishRun(run); completeEvent(g, run); }
      }
      L.status = 'open';
      L.deadline = now() + L.settings.deadlineHours * 3600_000;
      db.prepare('UPDATE members SET ready = 0 WHERE league_id = ?').run(L.id);
      persist(L);
      log(`Liga ${L.name}: Schritt ausgeführt (${reason}), Saison ${g.season}, Termin ${g.ev}`);
      broadcast(L.id, 'state', { rev: L.rev, kind: 'advance' });
    } catch (e) {
      L.status = 'open';
      leagues.delete(L.id);
      throw e;
    }
  }

  function maybeAdvance(L: LeagueRec): void {
    if (L.status !== 'open') return;
    const ms = members(L);
    if (!ms.length) return;
    const allReady = ms.every((m) => m.ready);
    const expired = L.deadline !== null && now() >= L.deadline;
    if (allReady || expired) advance(L, allReady ? 'alle bereit' : 'Frist abgelaufen');
  }

  const deadlineTimer = setInterval(() => {
    const rows = db.prepare("SELECT id FROM leagues WHERE status = 'open' AND deadline IS NOT NULL AND deadline <= ?").all(now()) as any[];
    for (const r of rows) { try { maybeAdvance(loadLeague(r.id)); } catch (e) { log('Fristfehler', e); } }
  }, 15_000);

  // ---------- Live-Spieltag ----------
  function startLive(L: LeagueRec): void {
    const g = L.game;
    if (g.phase !== 'season') throw new HttpError(400, 'Live-Spieltage gibt es nur während der Saison.');
    if (g.cal[g.ev]?.kind === 'pause') throw new HttpError(400, 'In der Vorbereitung und in der Winterpause finden keine Spiele statt.');
    const ms = members(L);
    if (ms.some((m) => !m.online)) throw new HttpError(400, 'Für einen Live-Spieltag müssen alle Manager online sein.');
    for (const h of g.humans) { const c = g.clubs[h.club]; if (c) repairLineup(g, c); }
    const run = prepareEvent(g, g.humans.map((h) => h.club));
    if (!run) throw new HttpError(400, 'Kein Spieltag verfügbar.');
    L.status = 'live';
    const live: LiveRun = { run, queue: [], sent: {}, timer: setInterval(() => tickLive(L), cfg.tickMs) };
    L.live = live;
    broadcast(L.id, 'state', { rev: L.rev, kind: 'live-start' });
  }

  function tickLive(L: LeagueRec): void {
    const live = L.live;
    if (!live) return;
    for (const q of live.queue.splice(0)) {
      const m = live.run.matches.find((x) => x.s[0].club === q.club || x.s[1].club === q.club);
      if (m && !m.done) applyCmd(m, m.s[0].club === q.club ? 0 : 1, q.cmd);
    }
    const done = stepRun(live.run);
    const humanClubs = new Set(L.game.humans.map((h) => h.club));
    const lines: any[] = [];
    for (const m of live.run.matches) {
      if (!humanClubs.has(m.s[0].club) && !humanClubs.has(m.s[1].club)) continue;
      const from = live.sent[m.fid] ?? 0;
      for (const l of m.log.slice(from)) lines.push({ fid: m.fid, ...l });
      live.sent[m.fid] = m.log.length;
    }
    const scores = live.run.matches.map((m) => ({ fid: m.fid, h: m.s[0].club, a: m.s[1].club, hg: m.s[0].goals, ag: m.s[1].goals }));
    broadcast(L.id, 'live', { minute: Math.max(...live.run.matches.map((m) => m.minute)), scores, lines, done });
    if (done) {
      clearInterval(live.timer);
      L.live = null;
      completeEvent(L.game, live.run);
      L.status = 'open';
      L.deadline = now() + L.settings.deadlineHours * 3600_000;
      db.prepare('UPDATE members SET ready = 0 WHERE league_id = ?').run(L.id);
      persist(L);
      broadcast(L.id, 'state', { rev: L.rev, kind: 'advance' });
    }
  }

  // ---------- Routen ----------
  type Handler = (c: Ctx, p: string[]) => any;
  const routes: [string, RegExp, Handler, boolean][] = [];
  const route = (m: string, path: string, h: Handler, auth = true) => routes.push([m, new RegExp('^' + path.replace(/:\w+/g, '([^/]+)') + '$'), h, auth]);

  route('GET', '/api/health', () => ({ ok: true, version: VERSION, build: BUILD, time: new Date().toISOString() }), false);

  // Konten
  const rateLimit = (ip: string) => {
    const r = authHits.get(ip) ?? { n: 0, t: now() };
    if (now() - r.t > 60_000) { r.n = 0; r.t = now(); }
    r.n++;
    authHits.set(ip, r);
    if (r.n > 20) throw new HttpError(429, 'Zu viele Anmeldeversuche. Bitte eine Minute warten.');
  };
  const newSession = (uid: string) => {
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token_hash, user_id, created, last) VALUES (?, ?, ?, ?)').run(sha(token), uid, now(), now());
    return token;
  };
  route('POST', '/api/auth/register', (c) => {
    rateLimit(c.ip);
    const name = String(c.body?.name ?? '').trim();
    const pw = String(c.body?.password ?? '');
    if (!/^[\p{L}\p{N} ._-]{3,24}$/u.test(name)) throw new HttpError(400, 'Der Benutzername muss 3 bis 24 Zeichen lang sein (Buchstaben, Ziffern, Leerzeichen, Punkt, Bindestrich).');
    if (pw.length < 6) throw new HttpError(400, 'Das Passwort muss mindestens 6 Zeichen haben.');
    if (db.prepare('SELECT 1 FROM users WHERE name = ?').get(name)) throw new HttpError(409, 'Dieser Benutzername ist vergeben.');
    const id = 'u' + randomUUID().replace(/-/g, '').slice(0, 16);
    const salt = randomBytes(16).toString('hex');
    db.prepare('INSERT INTO users (id, name, pw, salt, created) VALUES (?, ?, ?, ?, ?)').run(id, name, hashPw(pw, salt), salt, now());
    return { token: newSession(id), user: { id, name } };
  }, false);
  route('POST', '/api/auth/login', (c) => {
    rateLimit(c.ip);
    const name = String(c.body?.name ?? '').trim();
    const u = db.prepare('SELECT * FROM users WHERE name = ?').get(name) as any;
    const ok = u && timingSafeEqual(Buffer.from(hashPw(String(c.body?.password ?? ''), u.salt), 'hex'), Buffer.from(u.pw, 'hex'));
    if (!ok) throw new HttpError(401, 'Benutzername oder Passwort ist falsch.');
    return { token: newSession(u.id), user: { id: u.id, name: u.name } };
  }, false);
  route('GET', '/api/auth/me', (c) => ({ user: c.user }));

  // Cloud-Spielstände
  route('GET', '/api/cloud', (c) => {
    const rows = db.prepare('SELECT slot, rev, meta, device, updated FROM cloud_saves WHERE user_id = ? ORDER BY updated DESC').all(c.user!.id) as any[];
    return rows.map((r) => ({ slot: r.slot, rev: r.rev, meta: JSON.parse(r.meta), device: r.device, updatedAt: new Date(r.updated).toISOString() }));
  });
  route('GET', '/api/cloud/:slot', (c, [slot]) => {
    const r = db.prepare('SELECT * FROM cloud_saves WHERE user_id = ? AND slot = ?').get(c.user!.id, slot) as any;
    if (!r) throw new HttpError(404, 'Spielstand nicht in der Cloud.');
    return { rev: r.rev, meta: JSON.parse(r.meta), device: r.device, updatedAt: new Date(r.updated).toISOString(), text: gunzipSync(r.data).toString('utf8') };
  });
  route('PUT', '/api/cloud/:slot', (c, [slot]) => {
    const { baseRev, meta, text, device } = c.body ?? {};
    if (typeof text !== 'string' || text.length < 20) throw new HttpError(400, 'Kein Spielstand übermittelt.');
    let env: any;
    try { env = JSON.parse(text); } catch { throw new HttpError(400, 'Der Spielstand ist beschädigt.'); }
    if (env?.format !== 'flutlicht-save') throw new HttpError(400, 'Das ist kein Flutlicht-Spielstand.');
    return tx(db, () => {
      const cur = db.prepare('SELECT rev, meta, device, updated FROM cloud_saves WHERE user_id = ? AND slot = ?').get(c.user!.id, slot) as any;
      if (cur && baseRev !== -1 && cur.rev !== baseRev) {
        throw new HttpError(409, 'Konflikt mit einem neueren Cloud-Spielstand.', { server: { rev: cur.rev, meta: JSON.parse(cur.meta), device: cur.device, updatedAt: new Date(cur.updated).toISOString() } });
      }
      const rev = (cur?.rev ?? 0) + 1;
      db.prepare('INSERT INTO cloud_saves (user_id, slot, rev, meta, data, device, updated) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, slot) DO UPDATE SET rev = excluded.rev, meta = excluded.meta, data = excluded.data, device = excluded.device, updated = excluded.updated')
        .run(c.user!.id, slot, rev, JSON.stringify(meta ?? env.meta ?? {}), gzipSync(Buffer.from(text)), String(device ?? 'unbekannt').slice(0, 40), now());
      return { rev };
    });
  });
  route('DELETE', '/api/cloud/:slot', (c, [slot]) => { db.prepare('DELETE FROM cloud_saves WHERE user_id = ? AND slot = ?').run(c.user!.id, slot); return { ok: true }; });

  // Online-Ligen
  route('GET', '/api/leagues', (c) => {
    const rows = db.prepare('SELECT l.id, l.name, l.code, l.host, m.club FROM members m JOIN leagues l ON l.id = m.league_id WHERE m.user_id = ? AND m.left_at IS NULL ORDER BY l.updated DESC').all(c.user!.id) as any[];
    return rows.map((r) => {
      const L = loadLeague(r.id);
      const g = L.game;
      return { id: r.id, name: r.name, code: r.code, host: r.host === c.user!.id, club: r.club, clubName: g.clubs[r.club]?.name ?? '', status: L.status, season: g.season, label: g.phase === 'pre' ? 'Vorbereitung' : g.phase === 'end' ? 'Saisonende' : g.cal[g.ev]?.label ?? '', members: members(L).length };
    });
  });
  route('POST', '/api/leagues', (c) => {
    const name = String(c.body?.name ?? 'Freundesliga').trim().slice(0, 40) || 'Freundesliga';
    const settings: LeagueSettings = { deadlineHours: Math.max(1, Math.min(168, Number(c.body?.deadlineHours ?? 24))), allowLive: c.body?.allowLive !== false };
    const g = createGame(generateSampleDataset(), { name, managerName: '', club: '', active: ['GER'], difficulty: 1, mode: 'online' });
    const id = 'l' + randomUUID().replace(/-/g, '').slice(0, 14);
    let code = code6();
    while (db.prepare('SELECT 1 FROM leagues WHERE code = ?').get(code)) code = code6();
    db.prepare('INSERT INTO leagues (id, name, code, host, settings, state, rev, status, deadline, created, updated) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)')
      .run(id, name, code, c.user!.id, JSON.stringify(settings), gzipSync(Buffer.from(JSON.stringify(g))), 'open', now() + settings.deadlineHours * 3600_000, now(), now());
    log(`Liga ${name} (${code}) erstellt von ${c.user!.name}`);
    return { id, code };
  });
  route('GET', '/api/leagues/join/:code', (c, [code]) => {
    const row = db.prepare('SELECT id FROM leagues WHERE code = ?').get(code.toUpperCase()) as any;
    if (!row) throw new HttpError(404, 'Kein Liga mit diesem Code gefunden.');
    const L = loadLeague(row.id);
    const g = L.game;
    const taken = new Map(members(L).map((m) => [m.club, m.name]));
    const active = new Set(g.countries.filter((x) => x.active).map((x) => x.id));
    const ls = Object.values(g.comps).filter((x): x is LeagueComp => x.type === 'league' && active.has(x.country)).sort((a, b) => a.tier - b.tier);
    return {
      id: L.id, name: L.name, host: L.host,
      leagues: ls.map((l) => ({ id: l.id, name: l.name })),
      countries: g.countries.map((x) => ({ id: x.id, name: x.name })),
      clubs: ls.flatMap((l) => l.clubs.map((id) => g.clubs[id]).sort((a, b) => b.rep - a.rep).map((cl) => ({ id: cl.id, name: cl.name, league: cl.league, leagueName: l.name, rep: cl.rep, strength: Math.round(squadStrength(g, cl.id)), taken: taken.get(cl.id) ?? null, col: cl.col }))),
    };
  });
  route('POST', '/api/leagues/join', (c) => {
    const code = String(c.body?.code ?? '').toUpperCase();
    const row = db.prepare('SELECT id FROM leagues WHERE code = ?').get(code) as any;
    if (!row) throw new HttpError(404, 'Kein Liga mit diesem Code gefunden.');
    const L = loadLeague(row.id);
    if (L.status !== 'open') throw new HttpError(409, 'Gerade läuft ein Spieltag. Bitte gleich noch einmal versuchen.');
    const g = L.game;
    const clubId = String(c.body?.club ?? '');
    const club = g.clubs[clubId];
    if (!club) throw new HttpError(400, 'Verein nicht gefunden.');
    const mname = String(c.body?.managerName ?? c.user!.name).trim().slice(0, 24) || c.user!.name;
    return tx(db, () => {
      const existing = db.prepare('SELECT * FROM members WHERE league_id = ? AND user_id = ?').get(L.id, c.user!.id) as any;
      if (existing && existing.left_at === null) throw new HttpError(409, 'Sie sind bereits Mitglied dieser Liga.');
      if (club.human) throw new HttpError(409, 'Dieser Verein ist bereits vergeben.');
      const takenRow = db.prepare('SELECT 1 FROM members WHERE league_id = ? AND club = ? AND left_at IS NULL').get(L.id, clubId);
      if (takenRow) throw new HttpError(409, 'Dieser Verein ist bereits vergeben.');
      if (existing) db.prepare('UPDATE members SET club = ?, name = ?, ready = 0, left_at = NULL, joined = ?, last_seen = ? WHERE league_id = ? AND user_id = ?').run(clubId, mname, now(), now(), L.id, c.user!.id);
      else db.prepare('INSERT INTO members (league_id, user_id, club, name, ready, joined, left_at, last_seen) VALUES (?, ?, ?, ?, 0, ?, NULL, ?)').run(L.id, c.user!.id, clubId, mname, now(), now());
      addHuman(g, clubId, mname, c.user!.id);
      persist(L);
      broadcast(L.id, 'state', { rev: L.rev, kind: 'join' });
      return { ok: true, id: L.id };
    });
  });
  route('GET', '/api/leagues/:id/state', (c, [id]) => {
    const L = loadLeague(id);
    memberOf(L, c.user!.id);
    if (L.gzRev !== L.rev || !L.gz) { L.gz = gzipSync(Buffer.from(JSON.stringify(L.game))); L.gzRev = L.rev; }
    return { __raw: true, league: leagueInfo(L), gameGz: L.gz };
  });
  route('POST', '/api/leagues/:id/cmd', (c, [id]) => {
    const L = loadLeague(id);
    const m = memberOf(L, c.user!.id);
    if (L.status !== 'open') throw new HttpError(409, 'Gerade wird ein Spieltag berechnet. Bitte kurz warten.');
    const cmd = c.body?.cmd as Command;
    if (!cmd || typeof cmd.t !== 'string') throw new HttpError(400, 'Ungültiger Befehl.');
    if (cmd.t === 'cheatMoney') throw new HttpError(403, 'Der Schummelmodus ist in Online-Ligen gesperrt.');
    const r = execute(L.game, m.club, cmd);
    if (cmd.t === 'job' && r.ok) {
      const h = L.game.humans.find((x) => x.uid === c.user!.id);
      if (h) db.prepare('UPDATE members SET club = ? WHERE league_id = ? AND user_id = ?').run(h.club, L.id, c.user!.id);
    }
    persist(L);
    db.prepare('INSERT INTO actions (league_id, user_id, rev, cmd, ok, ts) VALUES (?, ?, ?, ?, ?, ?)').run(L.id, c.user!.id, L.rev, JSON.stringify(cmd).slice(0, 2000), r.ok ? 1 : 0, now());
    broadcast(L.id, 'state', { rev: L.rev, kind: 'cmd', by: c.user!.id, t: cmd.t });
    return { ...r, rev: L.rev };
  });
  route('POST', '/api/leagues/:id/ready', (c, [id]) => {
    const L = loadLeague(id);
    memberOf(L, c.user!.id);
    if (L.status !== 'open') throw new HttpError(409, 'Gerade wird ein Spieltag berechnet.');
    const ready = !!c.body?.ready;
    // Bereitschaft gilt immer nur für den Schritt, den der Client gesehen hat (verhindert doppelte Meldungen)
    if (typeof c.body?.at === 'number' && c.body.at !== L.game.serial) return { ok: false, msg: 'Dieser Schritt wurde bereits berechnet. Der aktuelle Stand wird geladen.' };
    db.prepare('UPDATE members SET ready = ? WHERE league_id = ? AND user_id = ?').run(ready ? 1 : 0, L.id, c.user!.id);
    broadcast(L.id, 'state', { rev: L.rev, kind: 'ready', members: members(L) });
    const before = L.rev;
    maybeAdvance(L);
    return { ok: true, msg: L.rev !== before ? 'Alle sind bereit. Der nächste Schritt wurde berechnet.' : ready ? 'Sie sind bereit. Es geht weiter, sobald alle bereit sind oder die Frist abläuft.' : 'Bereitschaft zurückgenommen.' };
  });
  route('POST', '/api/leagues/:id/live/start', (c, [id]) => {
    const L = loadLeague(id);
    memberOf(L, c.user!.id);
    if (L.host !== c.user!.id) throw new HttpError(403, 'Nur der Gastgeber kann einen Live-Spieltag starten.');
    if (!L.settings.allowLive) throw new HttpError(400, 'Live-Spieltage sind in dieser Liga ausgeschaltet.');
    if (L.status !== 'open') throw new HttpError(409, 'Es läuft bereits ein Spieltag.');
    startLive(L);
    return { ok: true, msg: 'Der Live-Spieltag läuft.' };
  });
  route('POST', '/api/leagues/:id/live/cmd', (c, [id]) => {
    const L = loadLeague(id);
    const m = memberOf(L, c.user!.id);
    if (L.status !== 'live' || !L.live) throw new HttpError(409, 'Es läuft kein Live-Spieltag.');
    const cmd = c.body?.cmd as MatchCmd;
    if (!cmd || !['sub', 'tactic', 'role', 'swap', 'move'].includes(cmd.t)) throw new HttpError(400, 'Ungültige Anweisung.');
    L.live.queue.push({ club: m.club, cmd });
    return { ok: true };
  });
  route('POST', '/api/leagues/:id/leave', (c, [id]) => {
    const L = loadLeague(id);
    const m = memberOf(L, c.user!.id);
    if (L.status !== 'open') throw new HttpError(409, 'Bitte nach dem laufenden Spieltag erneut versuchen.');
    const g = L.game;
    const club = g.clubs[m.club];
    if (club) { club.human = false; club.manager = ''; }
    g.humans = g.humans.filter((h) => h.uid !== c.user!.id);
    db.prepare('UPDATE members SET left_at = ?, ready = 0 WHERE league_id = ? AND user_id = ?').run(now(), L.id, c.user!.id);
    persist(L);
    broadcast(L.id, 'state', { rev: L.rev, kind: 'leave' });
    maybeAdvance(L);
    return { ok: true, msg: 'Sie haben die Liga verlassen. Ihr Verein wird jetzt von der KI geführt.' };
  });

  // Datensätze
  route('GET', '/api/datasets', () => (db.prepare('SELECT id, name, asof, clubs, players, created FROM datasets ORDER BY created DESC').all() as any[]).map((r) => ({ id: r.id, name: r.name, asOf: r.asof, clubs: r.clubs, players: r.players })));
  route('GET', '/api/datasets/:id', (c, [id]) => {
    const r = db.prepare('SELECT data FROM datasets WHERE id = ?').get(id) as any;
    if (!r) throw new HttpError(404, 'Datensatz nicht gefunden.');
    return JSON.parse(gunzipSync(r.data).toString('utf8'));
  });

  // ---------- HTTP ----------
  const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

  function send(res: http.ServerResponse, status: number, data: unknown, req: http.IncomingMessage): void {
    const accept = String(req.headers['accept-encoding'] ?? '');
    if (data && typeof data === 'object' && (data as any).__raw) {
      // Zustand: Liga-Infos plus vorkomprimierter Spielzustand
      const d = data as any;
      const json = `{"league":${JSON.stringify(d.league)},"game":${gunzipSync(d.gameGz).toString('utf8')}}`;
      const buf = accept.includes('gzip') ? gzipSync(Buffer.from(json)) : Buffer.from(json);
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...(accept.includes('gzip') ? { 'content-encoding': 'gzip' } : {}), 'cache-control': 'no-store' });
      res.end(buf);
      return;
    }
    const body = Buffer.from(JSON.stringify(data ?? null));
    if (body.length > 2048 && accept.includes('gzip')) {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-encoding': 'gzip', 'cache-control': 'no-store' });
      res.end(gzipSync(body));
    } else {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(body);
    }
  }

  function serveStatic(req: http.IncomingMessage, res: http.ServerResponse, path: string): void {
    let p = decodeURIComponent(path.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const file = resolve(cfg.webDir, '.' + p);
    if (!file.startsWith(cfg.webDir)) { res.writeHead(403); res.end(); return; }
    let target = file;
    if (!existsSync(target) || !statSync(target).isFile()) {
      if (extname(p)) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Nicht gefunden'); return; }
      target = join(cfg.webDir, 'index.html');
      if (!existsSync(target)) { res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Die Web-App wurde noch nicht gebaut. Bitte "npm run build" ausführen.'); return; }
    }
    const ext = extname(target);
    const noCache = ext === '.html' || target.endsWith('sw.js') || ext === '.webmanifest';
    const buf = readFileSync(target);
    const gz = String(req.headers['accept-encoding'] ?? '').includes('gzip') && ['.js', '.css', '.html', '.json', '.svg'].includes(ext);
    res.writeHead(200, { 'content-type': MIME[ext] ?? 'application/octet-stream', 'cache-control': noCache ? 'no-cache' : 'public, max-age=31536000, immutable', ...(gz ? { 'content-encoding': 'gzip' } : {}), 'x-content-type-options': 'nosniff' });
    res.end(gz ? gzipSync(buf) : buf);
  }

  function authUser(token: string | null): { id: string; name: string } | null {
    if (!token) return null;
    const row = db.prepare('SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').get(sha(token)) as any;
    if (!row) return null;
    db.prepare('UPDATE sessions SET last = ? WHERE token_hash = ?').run(now(), sha(token));
    return { id: row.id, name: row.name };
  }

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname.startsWith('/api/')) {
      res.setHeader('access-control-allow-origin', origin ?? '*');
      res.setHeader('vary', 'origin');
      res.setHeader('access-control-allow-headers', 'content-type, authorization');
      res.setHeader('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    }
    if (!url.pathname.startsWith('/api/')) { serveStatic(req, res, url.pathname); return; }
    try {
      // Server-Sent Events
      const ev = url.pathname.match(/^\/api\/leagues\/([^/]+)\/events$/);
      if (ev && req.method === 'GET') {
        const user = authUser(url.searchParams.get('token'));
        if (!user) throw new HttpError(401, 'Bitte anmelden.');
        const L = loadLeague(ev[1]);
        memberOf(L, user.id);
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
        res.write(`event: hello\ndata: ${JSON.stringify({ rev: L.rev })}\n\n`);
        const entry = { uid: user.id, res };
        if (!streams.has(L.id)) streams.set(L.id, new Set());
        streams.get(L.id)!.add(entry);
        broadcast(L.id, 'state', { rev: L.rev, kind: 'presence', members: members(L) });
        const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* weg */ } }, 20_000);
        req.on('close', () => { clearInterval(hb); streams.get(L.id)?.delete(entry); try { broadcast(L.id, 'state', { rev: L.rev, kind: 'presence', members: members(L) }); } catch { /* egal */ } });
        return;
      }
      let raw = '';
      if (req.method === 'POST' || req.method === 'PUT') {
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const ch of req) { size += (ch as Buffer).length; if (size > 40_000_000) throw new HttpError(413, 'Anfrage zu groß.'); chunks.push(ch as Buffer); }
        raw = Buffer.concat(chunks).toString('utf8');
      }
      let body: any = null;
      if (raw) { try { body = JSON.parse(raw); } catch { throw new HttpError(400, 'Ungültige Anfrage.'); } }
      const auth = String(req.headers.authorization ?? '');
      const user = authUser(auth.startsWith('Bearer ') ? auth.slice(7) : null);
      for (const [m, re, h, needAuth] of routes) {
        if (m !== req.method) continue;
        const mm = url.pathname.match(re);
        if (!mm) continue;
        if (needAuth && !user) throw new HttpError(401, 'Bitte anmelden.');
        const ip = String(req.socket.remoteAddress ?? '');
        const result = h({ req, res, url, body, user, ip }, mm.slice(1).map(decodeURIComponent));
        send(res, 200, result, req);
        return;
      }
      throw new HttpError(404, 'Unbekannte Adresse.');
    } catch (e) {
      if (e instanceof HttpError) send(res, e.status, { error: e.message, ...(e.data ?? {}) }, req);
      else { log('Fehler', e); send(res, 500, { error: 'Interner Serverfehler.' }, req); }
    }
  });

  return {
    server, db, cfg,
    listen: () => new Promise<void>((r) => server.listen(cfg.port, cfg.host, () => r())),
    close: () => new Promise<void>((r) => {
      clearInterval(deadlineTimer);
      for (const L of leagues.values()) if (L.live) clearInterval(L.live.timer);
      for (const set of streams.values()) for (const s of set) { try { s.res.end(); } catch { /* egal */ } }
      server.closeAllConnections?.();
      server.close(() => { db.close(); r(); });
    }),
    leagues,
    storeDataset: (ds: any) => {
      const id = 'd' + Date.now().toString(36);
      db.prepare('INSERT INTO datasets (id, name, asof, clubs, players, data, created) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, ds.info.name, ds.info.asOf, ds.clubs.length, ds.players.length, gzipSync(Buffer.from(JSON.stringify(ds))), now());
      return id;
    },
  };
}

// ---------- Start über die Kommandozeile ----------
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const s = createServer();
  if (process.argv.includes('--fetch-data')) {
    const token = process.env.FOOTBALL_DATA_TOKEN;
    if (!token) { console.error('Bitte FOOTBALL_DATA_TOKEN in der Datei .env eintragen (siehe README).'); process.exit(1); }
    const codes = (process.env.FOOTBALL_DATA_COMPETITIONS ?? 'BL1,PL,ELC,PD,SA,FL1').split(',').map((x) => x.trim()).filter(Boolean);
    console.log(`Rufe ${codes.length} Wettbewerbe von football-data.org ab. Das dauert wegen des Anfragelimits etwa ${Math.ceil(codes.length * 13 / 60)} Minuten.`);
    fetchFootballData(token, codes, (m) => console.log(m)).then((ds) => {
      const r = validateDataset(ds);
      if (!r.ok) { console.error('Der erzeugte Datensatz ist fehlerhaft:', r.errors.join(' ')); process.exit(1); }
      const id = s.storeDataset(ds);
      console.log(`Fertig. Datensatz ${id} mit ${ds.clubs.length} Vereinen und ${ds.players.length} Spielern gespeichert. In der App unter Datenquellen übernehmen.`);
      void s.close().then(() => process.exit(0));
    }).catch((e) => { console.error('Abruf fehlgeschlagen:', e.message); process.exit(1); });
  } else {
    void s.listen().then(() => {
      console.log(`Flutlicht-Server ${VERSION} läuft auf http://localhost:${s.cfg.port}`);
      console.log(`Im gleichen WLAN auf dem Smartphone über http://<IP-Adresse dieses Rechners>:${s.cfg.port} erreichbar.`);
      console.log(`Daten liegen in ${s.cfg.dataDir}`);
      if (!process.env.FOOTBALL_DATA_TOKEN) console.log('Hinweis: Für echte Kader von football-data.org FOOTBALL_DATA_TOKEN in .env eintragen und "npm run daten" ausführen.');
    });
    const stop = () => { console.log('Server wird beendet …'); void s.close().then(() => process.exit(0)); };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  }
}
export { FD_COMPS };
