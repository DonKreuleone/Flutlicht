// Server-Tests mit mehreren getrennten Clients: Konten, Cloud-Konflikte, Online-Liga, gleichzeitige Aktionen, Live-Spieltag.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from '../src/server/index';
import { generateSampleDataset, createGame, serialize, overall } from '../src/engine';

let srv: ReturnType<typeof createServer>;
let base = '';
const dir = mkdtempSync(join(tmpdir(), 'flutlicht-test-'));

before(async () => {
  srv = createServer({ port: 0, host: '127.0.0.1', dataDir: dir, webDir: dir, tickMs: 5, quiet: true });
  await new Promise<void>((r) => srv.server.listen(0, '127.0.0.1', () => r()));
  const a = srv.server.address() as any;
  base = `http://127.0.0.1:${a.port}`;
});
after(async () => { await srv.close(); rmSync(dir, { recursive: true, force: true }); });

class Client {
  token = '';
  uid = '';
  constructor(public name: string) {}
  async call(path: string, body?: unknown, method?: string): Promise<{ status: number; data: any }> {
    const r = await fetch(base + path, { method: method ?? (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', ...(this.token ? { authorization: `Bearer ${this.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => null) };
  }
  async register() {
    const r = await this.call('/api/auth/register', { name: this.name, password: 'geheim123' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    this.token = r.data.token;
    this.uid = r.data.user.id;
  }
}

const A = new Client('Andre');
const B = new Client('Bernd');
const C = new Client('Carla');

test('Konten: Registrierung, Anmeldung, falsches Passwort', async () => {
  await A.register(); await B.register(); await C.register();
  assert.equal((await new Client('x').call('/api/auth/register', { name: 'Andre', password: 'abcdef' })).status, 409);
  assert.equal((await new Client('x').call('/api/auth/login', { name: 'Andre', password: 'falsch!' })).status, 401);
  const ok = await new Client('x').call('/api/auth/login', { name: 'andre', password: 'geheim123' });
  assert.equal(ok.status, 200);
  assert.equal((await new Client('x').call('/api/cloud')).status, 401);
});

test('Cloud: Hochladen, Versionen, Konflikt ohne stilles Überschreiben', async () => {
  const g = createGame(generateSampleDataset(), { name: 'Cloud', managerName: 'A', club: 'GER004', active: ['GER'], difficulty: 1, seed: 1 });
  const text = serialize(g);
  const up1 = await A.call('/api/cloud/slot1', { baseRev: 0, meta: { career: 'Cloud' }, text, device: 'Rechner' }, 'PUT');
  assert.equal(up1.data.rev, 1);
  // Gerät 1 speichert weiter
  const up2 = await A.call('/api/cloud/slot1', { baseRev: 1, meta: { career: 'Cloud', label: 'Rechner' }, text, device: 'Rechner' }, 'PUT');
  assert.equal(up2.data.rev, 2);
  // Gerät 2 hat noch Version 1 und will hochladen: Konflikt
  const conflict = await A.call('/api/cloud/slot1', { baseRev: 1, meta: { career: 'Cloud', label: 'Handy' }, text, device: 'Handy' }, 'PUT');
  assert.equal(conflict.status, 409);
  assert.equal(conflict.data.server.rev, 2);
  assert.equal(conflict.data.server.device, 'Rechner');
  // Nutzer entscheidet sich bewusst für das Handy
  const force = await A.call('/api/cloud/slot1', { baseRev: -1, meta: { career: 'Cloud', label: 'Handy' }, text, device: 'Handy' }, 'PUT');
  assert.equal(force.data.rev, 3);
  const dl = await A.call('/api/cloud/slot1');
  assert.equal(dl.data.text, text);
  assert.equal(dl.data.device, 'Handy');
  // Andere Nutzer sehen nichts
  assert.equal((await B.call('/api/cloud/slot1')).status, 404);
  assert.equal((await A.call('/api/cloud/slot2', { baseRev: 0, text: 'kaputt kaputt kaputt kaputt' }, 'PUT')).status, 400);
});

let leagueId = '';
let code = '';
test('Online-Liga: erstellen, beitreten, Vereine nicht doppelt vergeben', async () => {
  const r = await A.call('/api/leagues', { name: 'Testliga', deadlineHours: 24, allowLive: true });
  assert.equal(r.status, 200);
  leagueId = r.data.id; code = r.data.code;
  const pv = await A.call(`/api/leagues/join/${code}`);
  assert.equal(pv.status, 200);
  const clubs = pv.data.clubs.filter((c: any) => c.league === 'GER-1');
  assert.equal(clubs.length, 18);
  assert.equal((await A.call('/api/leagues/join', { code, club: clubs[0].id, managerName: 'André' })).status, 200);
  assert.equal((await B.call('/api/leagues/join', { code, club: clubs[0].id })).status, 409);
  // gleichzeitig denselben Verein: genau einer gewinnt
  const [rb, rc] = await Promise.all([B.call('/api/leagues/join', { code, club: clubs[1].id }), C.call('/api/leagues/join', { code, club: clubs[1].id })]);
  assert.deepEqual([rb.status, rc.status].sort(), [200, 409]);
  const loser = rb.status === 409 ? B : C;
  assert.equal((await loser.call('/api/leagues/join', { code, club: clubs[2].id })).status, 200);
  const st = await A.call(`/api/leagues/${leagueId}/state`);
  assert.equal(st.data.game.humans.length, 3);
  assert.equal(st.data.league.members.length, 3);
  assert.equal((await new Client('x').call(`/api/leagues/${leagueId}/state`)).status, 401);
});

test('Online-Liga: Befehle gelten nur für den eigenen Verein, kein Hochladen von Zuständen', async () => {
  const st = await B.call(`/api/leagues/${leagueId}/state`);
  const myClub = st.data.game.humans.find((h: any) => h.uid === B.uid).club;
  const r = await B.call(`/api/leagues/${leagueId}/cmd`, { cmd: { t: 'tactic', tactic: { mentality: 2 } } });
  assert.equal(r.data.ok, true);
  const st2 = await A.call(`/api/leagues/${leagueId}/state`);
  assert.equal(st2.data.game.clubs[myClub].tactic.mentality, 2);
  const aClub = st2.data.game.humans.find((h: any) => h.uid === A.uid).club;
  assert.equal(st2.data.game.clubs[aClub].tactic.mentality, 0);
  assert.equal((await A.call(`/api/leagues/${leagueId}/state`, { game: {} }, 'PUT')).status, 404);
  assert.equal((await C.call(`/api/leagues/${leagueId}/cmd`, { cmd: { t: 'sponsor', index: 99 } })).data.ok, false);
  assert.equal((await A.call(`/api/leagues/${leagueId}/cmd`, { cmd: { t: 'cheatMoney', amount: 50_000_000 } })).status, 403, 'Schummelmodus online gesperrt');
});

test('Online-Liga: gleichzeitige Gebote auf denselben Spieler führen zu genau einem Transfer', async () => {
  const st = await A.call(`/api/leagues/${leagueId}/state`);
  const g = st.data.game;
  const aClub = g.humans.find((h: any) => h.uid === A.uid).club;
  const bClub = g.humans.find((h: any) => h.uid === B.uid).club;
  const target = Object.values(g.players).find((p: any) => p.club && g.clubs[p.club].league === 'GER-3' && overall(p as any) > 48) as any;
  const sellerBal = g.clubs[target.club].fin.bal;
  const fee = target.val * 4;
  const bid = { t: 'bid', player: target.id, fee, sal: 30_000_000, yrs: 2 };
  const [ra, rb] = await Promise.all([A.call(`/api/leagues/${leagueId}/cmd`, { cmd: bid }), B.call(`/api/leagues/${leagueId}/cmd`, { cmd: bid })]);
  const st2 = (await A.call(`/api/leagues/${leagueId}/state`)).data.game;
  const owner = st2.players[target.id].club;
  assert.ok(owner === aClub || owner === bClub, 'Spieler gehört genau einem der Bieter');
  const winners = [ra, rb].filter((r) => r.data.ok && !/übermittelt/.test(r.data.msg));
  assert.equal(winners.length, 1, `${ra.data.msg} / ${rb.data.msg}`);
  // Ablöse wurde genau einmal gezahlt
  assert.equal(st2.clubs[target.club === owner ? owner : target.club]?.fin.bal !== undefined, true);
  assert.equal(st2.clubs[g.players[target.id].club].fin.bal, sellerBal + fee);
  // Das zweite Gebot ging als Angebot an den neuen Besitzer oder wurde abgelehnt
  const loser = winners[0] === ra ? rb : ra;
  assert.ok(!loser.data.ok || /übermittelt/.test(loser.data.msg));
});

test('Online-Liga: Bereitschaft, einmalige Berechnung, Frist', async () => {
  const st = await A.call(`/api/leagues/${leagueId}/state`);
  assert.equal(st.data.game.phase, 'pre');
  await A.call(`/api/leagues/${leagueId}/ready`, { ready: true });
  await B.call(`/api/leagues/${leagueId}/ready`, { ready: true });
  let s2 = (await A.call(`/api/leagues/${leagueId}/state`)).data;
  assert.equal(s2.game.phase, 'pre', 'noch nicht alle bereit');
  // letzter Manager meldet sich gleich doppelt und gleichzeitig
  const at = s2.game.serial;
  await Promise.all([C.call(`/api/leagues/${leagueId}/ready`, { ready: true, at }), C.call(`/api/leagues/${leagueId}/ready`, { ready: true, at })]);
  s2 = (await A.call(`/api/leagues/${leagueId}/state`)).data;
  assert.equal(s2.game.phase, 'season');
  assert.equal(s2.game.ev, 0, 'genau ein Schritt');
  assert.ok(s2.league.members.every((m: any) => !m.ready));
  assert.equal(s2.game.cal[0].kind, 'pause', 'Saison beginnt mit der Sommervorbereitung');
  // Alle bereit: genau eine Woche. Die Vorbereitungswochen werden so durchlaufen.
  let evBefore = s2.game.ev;
  for (let k = 0; k < 10; k++) {
    await Promise.all([A, B, C].map((x) => x.call(`/api/leagues/${leagueId}/ready`, { ready: true })));
    s2 = (await A.call(`/api/leagues/${leagueId}/state`)).data;
    assert.equal(s2.game.ev, evBefore + 1, 'genau eine Woche weiter');
    evBefore = s2.game.ev;
    if (s2.game.cal[s2.game.ev - 1].kind !== 'pause') break;
  }
  const myF = Object.values(s2.game.fixtures).find((f: any) => f.played && s2.game.humans.some((h: any) => h.club === f.h || h.club === f.a)) as any;
  assert.ok(myF.ticker && myF.ticker.length > 3, 'Ticker für menschliche Spiele gespeichert');
  // Frist abgelaufen: Spieltag läuft ohne Bereitschaft weiter
  const L = srv.leagues.get(leagueId)!;
  L.deadline = Date.now() - 1000;
  await A.call(`/api/leagues/${leagueId}/ready`, { ready: false });
  s2 = (await A.call(`/api/leagues/${leagueId}/state`)).data;
  assert.equal(s2.game.ev, evBefore + 1);
});

test('Online-Liga: Server-Sent Events, Wiederverbindung und Live-Spieltag', async () => {
  const events: { type: string; data: any }[] = [];
  const connect = (cl: Client) => {
    const ctl = new AbortController();
    void (async () => {
      try {
        const r = await fetch(`${base}/api/leagues/${leagueId}/events?token=${cl.token}`, { signal: ctl.signal });
        const rd = r.body!.getReader();
        let buf = '';
        const dec = new TextDecoder();
        for (;;) {
          const { value, done } = await rd.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
            const t = chunk.match(/^event: (.+)$/m)?.[1];
            const d = chunk.match(/^data: (.+)$/m)?.[1];
            if (t && d && cl === B) events.push({ type: t, data: JSON.parse(d) });
          }
        }
      } catch { /* abgebrochen */ }
    })();
    return ctl;
  };
  let cb = connect(B);
  const ca = connect(A);
  const cc = connect(C);
  await new Promise((r) => setTimeout(r, 150));
  assert.ok(events.some((e) => e.type === 'hello'));
  await A.call(`/api/leagues/${leagueId}/cmd`, { cmd: { t: 'autoLineup' } });
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(events.some((e) => e.type === 'state' && e.data.kind === 'cmd'), 'B erfährt von A\'s Änderung');
  // Verbindung trennen und neu verbinden
  cb.abort();
  await new Promise((r) => setTimeout(r, 100));
  const st = (await A.call(`/api/leagues/${leagueId}/state`)).data;
  assert.equal(st.league.members.find((m: any) => m.uid === B.uid).online, false);
  events.length = 0;
  cb = connect(B);
  await new Promise((r) => setTimeout(r, 150));
  const hello = events.find((e) => e.type === 'hello');
  assert.ok(hello && hello.data.rev === st.league.rev, 'Nach Wiederverbindung aktueller Stand');
  // Live-Spieltag: nur Gastgeber
  assert.equal((await B.call(`/api/leagues/${leagueId}/live/start`, {})).status, 403);
  const ev0 = st.game.ev;
  const ls = await A.call(`/api/leagues/${leagueId}/live/start`, {});
  assert.equal(ls.status, 200, JSON.stringify(ls.data));
  assert.equal((await A.call(`/api/leagues/${leagueId}/ready`, { ready: true })).status, 409, 'während Live gesperrt');
  const lc = await B.call(`/api/leagues/${leagueId}/live/cmd`, { cmd: { t: 'tactic', tactic: { mentality: 1 } } });
  assert.equal(lc.status, 200);
  for (let i = 0; i < 100 && !events.some((e) => e.type === 'live' && e.data.done); i++) await new Promise((r) => setTimeout(r, 50));
  const lives = events.filter((e) => e.type === 'live');
  assert.ok(lives.length > 50, `Live-Minuten empfangen (${lives.length})`);
  assert.ok(lives.some((e) => e.data.lines.some((l: any) => l.k === 'taktik')), 'Taktikänderung im Live-Ticker');
  await new Promise((r) => setTimeout(r, 100));
  const st2 = (await A.call(`/api/leagues/${leagueId}/state`)).data;
  assert.equal(st2.game.ev, ev0 + 1);
  assert.equal(st2.league.status, 'open');
  ca.abort(); cb.abort(); cc.abort();
});

test('Online-Liga: Verlassen, KI-Übernahme und Rückkehr', async () => {
  const st = (await C.call(`/api/leagues/${leagueId}/state`)).data;
  const cClub = st.game.humans.find((h: any) => h.uid === C.uid).club;
  const r = await C.call(`/api/leagues/${leagueId}/leave`, {});
  assert.equal(r.status, 200);
  const st2 = (await A.call(`/api/leagues/${leagueId}/state`)).data;
  assert.equal(st2.game.clubs[cClub].human, false);
  assert.equal(st2.game.humans.length, 2);
  assert.equal((await C.call(`/api/leagues/${leagueId}/state`)).status, 403);
  const back = await C.call('/api/leagues/join', { code, club: cClub });
  assert.equal(back.status, 200);
  const st3 = (await A.call(`/api/leagues/${leagueId}/state`)).data;
  assert.equal(st3.game.clubs[cClub].human, true);
});

test('Datensätze vom Server', async () => {
  const id = srv.storeDataset(generateSampleDataset());
  const list = await A.call('/api/datasets');
  assert.equal(list.data[0].id, id);
  const ds = await A.call(`/api/datasets/${id}`);
  assert.equal(ds.data.format, 'flutlicht-dataset');
});
