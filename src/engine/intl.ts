// Internationale Wettbewerbe mit Gruppenphase, Hin- und Rückspielen und Finale.
// Zwei Wettbewerbe mit eigenen, erfundenen Namen: Kontinentalpokal (die Besten) und Kontinentalschild (die Nächsten).
import type { CupComp, CupRound, Fixture, Game, LeagueComp } from './types';
import { rngFor } from './rng';
import { fmtMoney } from './model';
import { book, news } from './economy';
import { newId, type Row } from './schedule';

export interface IntlDef { id: string; name: string; short: string; startMoney: number; win: number; draw: number; ko: number[] }
export const INTL_DEFS: IntlDef[] = [
  { id: 'INT-K', name: 'Kontinentalpokal', short: 'Kont.-Pokal', startMoney: 4_000_000, win: 500_000, draw: 150_000, ko: [5_000_000, 8_000_000, 12_000_000, 18_000_000, 28_000_000] },
  { id: 'INT-S', name: 'Kontinentalschild', short: 'Kont.-Schild', startMoney: 1_000_000, win: 150_000, draw: 50_000, ko: [1_000_000, 1_500_000, 2_500_000, 4_000_000, 6_000_000] },
];
export const GROUP_ROUNDS = 6;
const GROUP_NAMES = 'ABCDEFGH';
// Spieltage einer Vierergruppe: jede Paarung einmal zu Hause und einmal auswärts
const GROUP_PAIRS: [number, number][][] = [
  [[0, 1], [2, 3]], [[3, 0], [1, 2]], [[0, 2], [3, 1]], [[1, 0], [3, 2]], [[0, 3], [2, 1]], [[2, 0], [1, 3]],
];

export function intlDef(id: string): IntlDef | undefined {
  return INTL_DEFS.find((d) => d.id === id);
}
export function intlCupIds(g: Game): string[] {
  return INTL_DEFS.map((d) => d.id).filter((id) => g.comps[id]);
}

/** Legt beide internationalen Wettbewerbe an. Ohne Vorgaben werden die namhaftesten Vereine gesetzt. */
export function setupIntlCups(g: Game, top: string[] | null, second: string[] | null): void {
  for (const d of INTL_DEFS) delete g.comps[d.id];
  const tops = Object.values(g.comps).filter((c): c is LeagueComp => c.type === 'league' && c.tier === 1 && c.euro > 0);
  const A: string[] = top ? [...top] : [];
  const B: string[] = second ? [...second] : [];
  if (!top || !second) for (const l of tops) {
    const sorted = [...l.clubs].sort((a, b) => g.clubs[b].rep - g.clubs[a].rep);
    if (!top) A.push(...sorted.slice(0, l.euro));
    if (!second) B.push(...sorted.slice(l.euro, l.euro * 2));
  }
  g.intlCup = null;
  for (const [d, entrants] of [[INTL_DEFS[0], A], [INTL_DEFS[1], B]] as const) {
    if (entrants.length < 2) continue;
    // Gruppenphase mit 2, 4 oder 8 Gruppen, sonst klassischer K.-o.-Pokal
    let groups = 0;
    for (const n of [8, 4, 2]) if (entrants.length >= n * 4) { groups = n; break; }
    const ent = groups ? [...entrants].sort((a, b) => g.clubs[b].rep - g.clubs[a].rep).slice(0, groups * 4) : entrants;
    const cup: CupComp = { id: d.id, type: 'cup', scope: 'intl', country: null, name: d.name, short: d.short, entrants: ent, rounds: [], winner: null, prize: d.ko, ...(groups ? { format: 'groups' as const, groups: [] } : {}) };
    g.comps[d.id] = cup;
    if (!g.intlCup) g.intlCup = d.id;
  }
}

/** Anzahl der Termine eines Wettbewerbs mit Gruppenphase. */
export function groupCupRounds(c: CupComp): number {
  const q = (c.groupCount ?? Math.floor(c.entrants.length / 4)) * 2;
  return GROUP_ROUNDS + 2 * Math.log2(Math.max(2, q)) - 1;
}
/** Name eines Termins: Gruppenspieltag, Hin- oder Rückspiel einer K.-o.-Runde oder Finale. */
export function groupCupRoundName(c: CupComp, r: number): string {
  if (r < GROUP_ROUNDS) return `Gruppenphase, ${r + 1}. Spieltag`;
  const q = (c.groupCount ?? Math.floor(c.entrants.length / 4)) * 2;
  const k = r - GROUP_ROUNDS;
  const total = 2 * Math.log2(Math.max(2, q)) - 1;
  if (k >= total - 1) return 'Finale';
  const teams = q / Math.pow(2, Math.floor(k / 2));
  const stage = teams === 2 ? 'Finale' : teams === 4 ? 'Halbfinale' : teams === 8 ? 'Viertelfinale' : teams === 16 ? 'Achtelfinale' : `Runde der letzten ${teams}`;
  return `${stage}, ${k % 2 === 0 ? 'Hinspiel' : 'Rückspiel'}`;
}

function mk(g: Game, c: CupComp, round: number, h: string, a: string, extra: Partial<Fixture> = {}): Fixture {
  const f: Fixture = { id: newId(g, 'f'), comp: c.id, round, h, a, played: false, hg: 0, ag: 0, ...extra };
  g.fixtures[f.id] = f;
  return f;
}

/** Auslosung: Gruppen zu Beginn, später die K.-o.-Runden. */
export function drawGroupCup(g: Game, c: CupComp, round: number): void {
  if (c.rounds[round]?.drawn) return;
  if (round === 0) {
    const n = Math.floor(c.entrants.length / 4);
    c.groupCount = n;
    const rng = rngFor(g, 'gruppen', c.id, g.season);
    const sorted = [...c.entrants].sort((a, b) => g.clubs[b].rep - g.clubs[a].rep);
    // Lostöpfe nach Ansehen, möglichst keine zwei Vereine aus demselben Land in einer Gruppe
    let best: string[][] = [];
    let bestScore = Infinity;
    for (let t = 0; t < 40; t++) {
      const groups: string[][] = Array.from({ length: n }, () => []);
      for (let pot = 0; pot < 4; pot++) {
        const potClubs = rng.shuffle(sorted.slice(pot * n, pot * n + n));
        potClubs.forEach((id, i) => groups[i].push(id));
      }
      const score = groups.reduce((s, gr) => s + gr.length - new Set(gr.map((id) => g.clubs[id].country)).size, 0);
      if (score < bestScore) { best = groups; bestScore = score; }
      if (!score) break;
    }
    c.groups = best.map((clubs, i) => ({ name: `Gruppe ${GROUP_NAMES[i]}`, clubs }));
    for (let md = 0; md < GROUP_ROUNDS; md++) {
      const fixtures: string[] = [];
      for (const gr of c.groups) for (const [x, y] of GROUP_PAIRS[md]) fixtures.push(mk(g, c, md, gr.clubs[x], gr.clubs[y]).id);
      c.rounds[md] = { name: groupCupRoundName(c, md), fixtures, byes: [], drawn: true, group: true };
    }
    return;
  }
  if (round < GROUP_ROUNDS) return;
  const k = round - GROUP_ROUNDS;
  if (k % 2 === 1) return; // Rückspiele entstehen mit den Hinspielen
  const parts = koParticipants(g, c, round);
  if (parts.length < 2) { if (parts.length === 1) c.winner = parts[0]; return; }
  const rng = rngFor(g, 'kolos', c.id, round, g.season);
  const pairs: [string, string][] = [];
  if (k === 0 && c.groups) {
    // Gruppensieger gegen Zweite anderer Gruppen, Rückspiel beim Gruppensieger
    const winners = c.groups.map((_, i) => groupTable(g, c, i)[0].club);
    const seconds = c.groups.map((_, i) => groupTable(g, c, i)[1].club);
    let order = rng.shuffle([...seconds.keys()]);
    for (let t = 0; t < 30 && order.some((j, i) => j === i); t++) order = rng.shuffle([...seconds.keys()]);
    winners.forEach((w, i) => pairs.push([seconds[order[i]], w]));
  } else {
    const pool = rng.shuffle([...parts]);
    for (let i = 0; i + 1 < pool.length; i += 2) pairs.push([pool[i], pool[i + 1]]);
  }
  if (parts.length === 2) {
    const f = mk(g, c, round, pairs[0][0], pairs[0][1], { neutral: true });
    c.rounds[round] = { name: 'Finale', fixtures: [f.id], byes: [], drawn: true };
    return;
  }
  const first: string[] = [], second: string[] = [];
  for (const [h, a] of pairs) {
    const f1 = mk(g, c, round, h, a);
    const f2 = mk(g, c, round + 1, a, h, { first: f1.id });
    first.push(f1.id);
    second.push(f2.id);
  }
  c.rounds[round] = { name: groupCupRoundName(c, round), fixtures: first, byes: [], drawn: true, twoLegs: true };
  c.rounds[round + 1] = { name: groupCupRoundName(c, round + 1), fixtures: second, byes: [], drawn: true };
}

function koParticipants(g: Game, c: CupComp, round: number): string[] {
  if (round === GROUP_ROUNDS) {
    if (!c.groups) return [];
    for (let md = 0; md < GROUP_ROUNDS; md++) for (const fid of c.rounds[md]?.fixtures ?? []) if (!g.fixtures[fid]?.played) return [];
    return c.groups.flatMap((_, i) => groupTable(g, c, i).slice(0, 2).map((r) => r.club));
  }
  const prev: CupRound | undefined = c.rounds[round - 1];
  if (!prev) return [];
  const out: string[] = [];
  for (const fid of prev.fixtures) {
    const f = g.fixtures[fid];
    if (!f?.played) return [];
    const w = tieWinnerAgg(g, f);
    if (w) out.push(w);
  }
  return out;
}

function tieWinnerAgg(g: Game, f: Fixture): string | null {
  if (!f.played) return null;
  let hg = f.hg, ag = f.ag;
  if (f.first) { const f1 = g.fixtures[f.first]; hg += f1.ag; ag += f1.hg; }
  if (f.pen) return f.pen[0] > f.pen[1] ? f.h : f.a;
  return hg > ag ? f.h : ag > hg ? f.a : null;
}

export function groupTable(g: Game, c: CupComp, gi: number): Row[] {
  const gr = c.groups?.[gi];
  if (!gr) return [];
  const rows: Record<string, Row> = {};
  for (const id of gr.clubs) rows[id] = { club: id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0, form: [] };
  for (let md = 0; md < GROUP_ROUNDS; md++) for (const fid of c.rounds[md]?.fixtures ?? []) {
    const f = g.fixtures[fid];
    if (!f?.played || !rows[f.h] || !rows[f.a]) continue;
    const h = rows[f.h], a = rows[f.a];
    h.p++; a.p++; h.gf += f.hg; h.ga += f.ag; a.gf += f.ag; a.ga += f.hg;
    if (f.hg > f.ag) { h.w++; a.l++; h.pts += 3; h.form.push('S'); a.form.push('N'); }
    else if (f.hg < f.ag) { a.w++; h.l++; a.pts += 3; a.form.push('S'); h.form.push('N'); }
    else { h.d++; a.d++; h.pts++; a.pts++; h.form.push('U'); a.form.push('U'); }
  }
  const out = Object.values(rows);
  for (const r of out) r.gd = r.gf - r.ga;
  out.sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || g.clubs[y.club].rep - g.clubs[x.club].rep);
  return out;
}

/** Nach einem Termin: Prämien, Gruppenabschluss, nächste Runde, Sieger. */
export function groupCupProgress(g: Game, c: CupComp, round: number): void {
  const d = intlDef(c.id);
  const r = c.rounds[round];
  if (!d || !r) return;
  if (r.group) {
    for (const fid of r.fixtures) {
      const f = g.fixtures[fid];
      if (!f?.played) continue;
      if (f.hg !== f.ag) book(g, g.clubs[f.hg > f.ag ? f.h : f.a], 'praemien', d.win, `${c.name}, Sieg in der Gruppenphase`);
      else { book(g, g.clubs[f.h], 'praemien', d.draw, `${c.name}, Remis in der Gruppenphase`); book(g, g.clubs[f.a], 'praemien', d.draw, `${c.name}, Remis in der Gruppenphase`); }
    }
    if (round === GROUP_ROUNDS - 1 && c.groups) {
      c.groups.forEach((gr, i) => {
        const t = groupTable(g, c, i);
        t.forEach((row, pos) => {
          const club = g.clubs[row.club];
          if (pos < 2) book(g, club, 'praemien', d.ko[0], `${c.name}, Einzug in die K.-o.-Runde`);
          if (club.human) news(g, club.id, 'spiel', pos < 2 ? `${c.name}: weiter!` : `${c.name}: ausgeschieden`, pos < 2 ? `Platz ${pos + 1} in ${gr.name}. Prämie ${fmtMoney(d.ko[0])}. Jetzt beginnt die K.-o.-Runde.` : `Platz ${pos + 1} in ${gr.name} reicht nicht für die nächste Runde.`);
        });
      });
      drawGroupCup(g, c, GROUP_ROUNDS);
    }
    return;
  }
  if (r.twoLegs) return; // Hinspiele, entschieden wird im Rückspiel
  const k = round - GROUP_ROUNDS;
  const stage = Math.floor(k / 2) + 1;
  for (const fid of r.fixtures) {
    const f = g.fixtures[fid];
    const w = tieWinnerAgg(g, f);
    if (!w) continue;
    const loser = w === f.h ? f.a : f.h;
    if (r.name === 'Finale') {
      c.winner = w;
      book(g, g.clubs[w], 'praemien', d.ko[d.ko.length - 1], `${c.name}, Titel`);
      news(g, null, 'liga', `${g.clubs[w].name} gewinnt den ${c.name}`, `Im Finale gegen ${g.clubs[loser].name} holt ${g.clubs[w].name} den Titel.`);
      continue;
    }
    const prize = d.ko[Math.min(stage, d.ko.length - 2)];
    book(g, g.clubs[w], 'praemien', prize, `${c.name}, ${r.name.replace(', Rückspiel', '')} gewonnen`);
    if (g.clubs[w].human) news(g, w, 'spiel', `${c.name}, eine Runde weiter`, `Prämie ${fmtMoney(prize)}.`);
    if (g.clubs[loser].human) news(g, loser, 'spiel', `${c.name}, ausgeschieden`, `Das Aus in der Runde „${r.name.replace(', Rückspiel', '')}“.`);
  }
  if (r.name !== 'Finale') drawGroupCup(g, c, round + 1);
}
