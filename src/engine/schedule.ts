// Spielplan, Kalender, Pokalauslosungen und Tabellen.
import type { CalEvent, CupComp, CupRound, Fixture, Game, LeagueComp } from './types';
import { Rng, rngFor } from './rng';
import { drawGroupCup, groupCupRounds, groupCupRoundName } from './intl';

export function newId(g: Game, prefix: string): string {
  return `${prefix}${g.nextId++}`;
}

export function roundRobin(ids: string[], rng: Rng): [string, string][][] {
  const teams: (string | null)[] = rng.shuffle([...ids]);
  if (teams.length % 2) teams.push(null);
  const n = teams.length;
  const first: [string, string][][] = [];
  const arr = [...teams];
  // Heim und Auswärts möglichst abwechselnd: wer zuletzt auswärts spielte, bekommt das Heimspiel
  const venue: Record<string, 'H' | 'A'> = {};
  const homes: Record<string, number> = {};
  for (let r = 0; r < n - 1; r++) {
    const round: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (!a || !b) continue;
      const la = venue[a], lb = venue[b];
      let aHome: boolean;
      if (la !== lb) aHome = la === 'A' || lb === 'H';
      else if ((homes[a] ?? 0) !== (homes[b] ?? 0)) aHome = (homes[a] ?? 0) < (homes[b] ?? 0);
      else aHome = (r + i) % 2 === 0;
      const [h, w] = aHome ? [a, b] : [b, a];
      round.push([h, w]);
      venue[h] = 'H'; venue[w] = 'A';
      homes[h] = (homes[h] ?? 0) + 1;
    }
    first.push(round);
    // rotieren, erstes Team bleibt fest
    const last = arr.pop()!;
    arr.splice(1, 0, last);
  }
  const second = first.map((round) => round.map(([a, b]) => [b, a] as [string, string]));
  return [...first, ...second];
}

export function leagueRoundsCount(l: LeagueComp): number {
  const n = l.clubs.length + (l.clubs.length % 2);
  return 2 * (n - 1);
}

export function weekOfRound(l: LeagueComp, round: number, W: number): number {
  const R = leagueRoundsCount(l);
  return Math.floor((round * W) / R);
}

export function leagues(g: Game): LeagueComp[] {
  return Object.values(g.comps).filter((c): c is LeagueComp => c.type === 'league');
}
export function cups(g: Game): CupComp[] {
  return Object.values(g.comps).filter((c): c is CupComp => c.type === 'cup');
}

export function cupRoundCount(n: number): number {
  if (n < 2) return 0;
  let p = 1;
  while (p * 2 <= n) p *= 2;
  return Math.log2(p) + (n > p ? 1 : 0);
}

function roundName(teamsInRound: number, idx: number): string {
  if (teamsInRound === 2) return 'Finale';
  if (teamsInRound === 4) return 'Halbfinale';
  if (teamsInRound === 8) return 'Viertelfinale';
  if (teamsInRound === 16) return 'Achtelfinale';
  return `${idx + 1}. Runde`;
}

/** Legt Ligaspielpläne für die Saison an und baut den Kalender. */
/** Länge der Pausen in Wochen. In diesen Wochen wird trainiert, verhandelt und gebaut, aber nicht gespielt. */
export const SUMMER_WEEKS = 4;
export const WINTER_WEEKS = 3;

export function buildSeasonSchedule(g: Game): void {
  // alte Spiele entfernen
  g.fixtures = {};
  const ls = leagues(g);
  for (const l of ls) {
    const rng = rngFor(g, 'rr', l.id, g.season);
    const rr = roundRobin(l.clubs, rng);
    l.rounds = rr.map((round, ri) => round.map(([h, a]) => {
      const f: Fixture = { id: newId(g, 'f'), comp: l.id, round: ri, h, a, played: false, hg: 0, ag: 0 };
      g.fixtures[f.id] = f;
      return f.id;
    }));
  }
  for (const c of cups(g)) {
    c.rounds = [];
    c.winner = null;
  }
  const W = Math.max(...ls.map(leagueRoundsCount));
  const nat = cups(g).filter((c) => c.scope === 'national');
  const Rn = Math.max(0, ...nat.map((c) => cupRoundCount(c.entrants.length)));
  const intls = cups(g).filter((c) => c.scope === 'intl');
  const intlRounds = (c: CupComp) => (c.format === 'groups' ? groupCupRounds(c) : cupRoundCount(c.entrants.length));
  const Ri = Math.max(0, ...intls.map(intlRounds));
  const intl = intls[0] ?? null;
  const after: Record<number, CalEvent[]> = {};
  for (let k = 0; k < Rn; k++) {
    const w = Math.max(1, Math.floor(((k + 1) * W) / (Rn + 1)) - 1);
    (after[w] ??= []).push({ kind: 'cup', label: `Landespokal, ${k + 1}. Runde`, week: w, cups: nat.map((c) => ({ id: c.id, round: k - (Rn - cupRoundCount(c.entrants.length)) })).filter((x) => x.round >= 0) });
  }
  for (let k = 0; k < Ri && intl; k++) {
    const w = Math.min(W - 2, Math.floor(((k + 1) * W) / (Ri + 1)) + 1);
    const refs = intls.filter((c) => k < intlRounds(c)).map((c) => ({ id: c.id, round: k }));
    const grp = intls.find((c) => c.format === 'groups' && k < intlRounds(c));
    (after[w] ??= []).push({ kind: 'cup', label: grp ? `${intls.length > 1 ? 'Kontinentalpokale' : grp.name}, ${groupCupRoundName(grp, k)}` : `Kontinentalpokal, Runde ${k + 1}`, week: w, cups: refs, ...(grp ? { fixed: true } : {}) });
  }
  const cal: CalEvent[] = [];
  // Sommervorbereitung vor dem ersten Spieltag und Winterpause zur Saisonmitte
  for (let k = 0; k < SUMMER_WEEKS; k++) cal.push({ kind: 'pause', label: `Sommervorbereitung, Woche ${k + 1} von ${SUMMER_WEEKS}`, week: -1 });
  const half = Math.floor(W / 2);
  for (let w = 0; w < W; w++) {
    cal.push({ kind: 'league', label: `${w + 1}. Spieltag`, week: w });
    for (const e of after[w] ?? []) cal.push(e);
    if (w === half - 1) for (let k = 0; k < WINTER_WEEKS; k++) cal.push({ kind: 'pause', label: `Winterpause, Woche ${k + 1} von ${WINTER_WEEKS}`, week: w });
  }
  if (ls.some((l) => l.playoff && lowerLeague(g, l))) {
    cal.push({ kind: 'playoff', label: 'Relegation, Hinspiel', week: W });
    cal.push({ kind: 'playoff', label: 'Relegation, Rückspiel', week: W });
  }
  // Rundennamen nachtragen
  for (const e of cal) {
    if (e.kind !== 'cup' || !e.cups?.length || e.fixed) continue;
    const c = g.comps[e.cups[0].id] as CupComp;
    const n = c.entrants.length;
    let p = 1;
    while (p * 2 <= n) p *= 2;
    const total = cupRoundCount(n);
    const r = e.cups[0].round;
    const teams = n > p ? (r === 0 ? 2 * (n - p) : p / Math.pow(2, r - 1)) : p / Math.pow(2, r);
    const nm = n > p && r === 0 ? 'Qualifikationsrunde' : roundName(teams, r);
    e.label = `${c.scope === 'intl' ? 'Kontinentalpokal' : 'Landespokal'}, ${nm}`;
    void total;
  }
  g.cal = cal;
  g.ev = 0;
  // erste Pokalrunden auslosen
  for (const c of cups(g)) if (c.scope !== 'playoff' && c.entrants.length >= 2) drawCupRound(g, c, 0);
}

export function lowerLeague(g: Game, l: LeagueComp): LeagueComp | null {
  return leagues(g).find((x) => x.country === l.country && x.tier === l.tier + 1) ?? null;
}

function tierOf(g: Game, clubId: string): number {
  const c = g.clubs[clubId];
  const l = g.comps[c.league];
  return l && l.type === 'league' ? l.tier : 1;
}

/** Teilnehmer einer Pokalrunde: Sieger der Vorrunde plus Freilose. */
export function cupParticipants(g: Game, c: CupComp, round: number): string[] {
  if (round === 0) return [...c.entrants];
  const prev = c.rounds[round - 1];
  if (!prev) return [];
  const out = [...prev.byes];
  for (const fid of prev.fixtures) {
    const f = g.fixtures[fid];
    if (!f || !f.played) return [];
    if (f.first) continue;
    const w = tieWinner(g, f);
    if (w) out.push(w);
  }
  return out;
}

export function drawCupRound(g: Game, c: CupComp, round: number): void {
  if (c.rounds[round]?.drawn) return;
  if (c.format === 'groups') { drawGroupCup(g, c, round); return; }
  const parts = cupParticipants(g, c, round);
  if (parts.length < 2) {
    if (parts.length === 1) c.winner = parts[0];
    return;
  }
  const rng = rngFor(g, 'draw', c.id, round, g.season);
  let p = 1;
  while (p * 2 <= parts.length) p *= 2;
  const byes: string[] = [];
  let pool = parts;
  if (parts.length > p) {
    // die nach Ansehen stärksten Teams erhalten Freilose
    const sorted = [...parts].sort((a, b) => g.clubs[b].rep - g.clubs[a].rep);
    const nPlay = 2 * (parts.length - p);
    byes.push(...sorted.slice(0, parts.length - nPlay));
    pool = sorted.slice(parts.length - nPlay);
  }
  rng.shuffle(pool);
  const fixtures: string[] = [];
  const teams = pool.length;
  for (let i = 0; i + 1 < pool.length; i += 2) {
    let h = pool[i];
    let a = pool[i + 1];
    if (c.scope === 'national' && tierOf(g, a) > tierOf(g, h)) [h, a] = [a, h];
    const f: Fixture = { id: newId(g, 'f'), comp: c.id, round, h, a, played: false, hg: 0, ag: 0 };
    if (c.scope === 'intl' && teams === 2) f.neutral = true;
    if (c.scope === 'national' && teams === 2) f.neutral = true;
    g.fixtures[f.id] = f;
    fixtures.push(f.id);
  }
  const name = parts.length > p ? 'Qualifikationsrunde' : roundName(teams, round);
  const r: CupRound = { name, fixtures, byes, drawn: true };
  c.rounds[round] = r;
}

/** Sieger einer K.-o.-Paarung. Bei Hin- und Rückspiel zählt das Gesamtergebnis des Rückspiels. */
export function tieWinner(g: Game, f: Fixture): string | null {
  if (!f.played) return null;
  let hg = f.hg;
  let ag = f.ag;
  if (f.first) {
    const f1 = g.fixtures[f.first];
    hg += f1.ag;
    ag += f1.hg;
  }
  if (f.pen) return f.pen[0] > f.pen[1] ? f.h : f.a;
  if (hg > ag) return f.h;
  if (ag > hg) return f.a;
  return null;
}

export interface Row { club: string; p: number; w: number; d: number; l: number; gf: number; ga: number; gd: number; pts: number; form: ('S' | 'U' | 'N')[] }

export function table(g: Game, leagueId: string): Row[] {
  const l = g.comps[leagueId] as LeagueComp;
  const rows: Record<string, Row> = {};
  for (const c of l.clubs) rows[c] = { club: c, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: -(g.clubs[c]?.deduct ?? 0), form: [] };
  for (const round of l.rounds) {
    for (const fid of round) {
      const f = g.fixtures[fid];
      if (!f || !f.played) continue;
      const h = rows[f.h];
      const a = rows[f.a];
      if (!h || !a) continue;
      h.p++; a.p++;
      h.gf += f.hg; h.ga += f.ag; a.gf += f.ag; a.ga += f.hg;
      if (f.hg > f.ag) { h.w++; a.l++; h.pts += 3; h.form.push('S'); a.form.push('N'); }
      else if (f.hg < f.ag) { a.w++; h.l++; a.pts += 3; a.form.push('S'); h.form.push('N'); }
      else { h.d++; a.d++; h.pts++; a.pts++; h.form.push('U'); a.form.push('U'); }
    }
  }
  const out = Object.values(rows);
  for (const r of out) { r.gd = r.gf - r.ga; r.form = r.form.slice(-5); }
  out.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || g.clubs[a.club].name.localeCompare(g.clubs[b.club].name));
  return out;
}

export function position(g: Game, clubId: string): number {
  const c = g.clubs[clubId];
  const t = table(g, c.league);
  return t.findIndex((r) => r.club === clubId) + 1;
}

/** Spiele eines Kalenderereignisses. */
export function eventFixtures(g: Game, idx: number): Fixture[] {
  const e = g.cal[idx];
  if (!e) return [];
  const out: Fixture[] = [];
  if (e.kind === 'league') {
    const W = g.cal.filter((x) => x.kind === 'league').length;
    for (const l of leagues(g)) {
      const R = leagueRoundsCount(l);
      for (let r = 0; r < R; r++) {
        if (weekOfRound(l, r, W) === e.week) for (const fid of l.rounds[r] ?? []) out.push(g.fixtures[fid]);
      }
    }
  } else if (e.kind === 'cup') {
    for (const ref of e.cups ?? []) {
      const c = g.comps[ref.id] as CupComp;
      const r = c.rounds[ref.round];
      if (r) for (const fid of r.fixtures) out.push(g.fixtures[fid]);
    }
  } else if (e.kind === 'playoff') {
    const leg = g.cal.slice(0, idx + 1).filter((x) => x.kind === 'playoff').length - 1;
    for (const c of cups(g)) {
      if (c.scope !== 'playoff') continue;
      const r = c.rounds[0];
      if (r && r.fixtures[leg]) out.push(g.fixtures[r.fixtures[leg]]);
    }
  }
  return out.filter(Boolean);
}

export function clubFixtures(g: Game, clubId: string): Fixture[] {
  return Object.values(g.fixtures).filter((f) => f.h === clubId || f.a === clubId);
}

/** Nächstes Spiel eines Vereins ab dem aktuellen Kalenderereignis. */
export function nextFixture(g: Game, clubId: string): { f: Fixture; idx: number } | null {
  for (let i = g.ev; i < g.cal.length; i++) {
    const f = eventFixtures(g, i).find((x) => x.h === clubId || x.a === clubId);
    if (f && !f.played) return { f, idx: i };
  }
  return null;
}
