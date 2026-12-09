// Spielsimulation. Minutenweise, deterministisch über einen gespeicherten Zufallszustand.
// Ein Spielzustand ist reines JSON und kann jederzeit gespeichert, übertragen oder fortgesetzt werden.
import { Rng } from './rng';
import type { Attrs, Fixture, FixtureEvent, MatchPlan, Pos, Role, Tactic, TickerLine, ShotInfo, Game, Club } from './types';
import { posRating, fitFor, clamp, shortName, MATCH_BONUS, overall as overallOf } from './model';
import { formation, tacticFormation, posFromXY, clampSpot } from './lineup';
import { isDerby, moodOf, chantFor } from './fans';

export interface PInfo { id: string; n: string; pos: Pos; attr: Attrs; fit: number; form: number; mor: number; learned?: Pos[] }
export interface OnPitch { pid: string; slot: number; role: Role; cond: number; out: '' | 'rot' | 'verletzt' }
export interface Part { side: 0 | 1; from: number; to: number; g: number; a: number; sv: number; y: number; r: boolean; inj: null | { w: number; name: string }; endCond: number; miss: number }
export type Control = 'live' | 'plan' | 'ai';
export interface SideState {
  club: string; name: string;
  slots: Pos[];
  on: OnPitch[];
  bench: string[];
  subsLeft: number;
  tactic: Tactic;
  plan: MatchPlan;
  control: Control;
  manualTactic: boolean;
  goals: number;
  shots: number; onT: number; poss: number; fouls: number;
  pk: string | null; fk: string | null;
  pendingInjury: string[];
  /** Leistungsplus durch eine ausgelobte Siegprämie (1 = keine). */
  boost?: number;
}
export interface MatchState {
  fid: string;
  ko: boolean;
  agg: [number, number] | null;
  neutral: boolean;
  att: number;
  s: [SideState, SideState];
  minute: number;
  done: boolean;
  pens: [number, number] | null;
  rng: number;
  info: Record<string, PInfo>;
  part: Record<string, Part>;
  log: TickerLine[];
  evs: FixtureEvent[];
  verbose: boolean;
  /** Außenseiter im Landespokal mit Extramotivation */
  cupFight?: 0 | 1;
  /** Derby zwischen Rivalen */
  derby?: boolean;
  /** Heimvorteil inklusive Derby und Fanstimmung */
  homeF?: number;
  /** Seite in Ballbesitz in der letzten Minute (für die Spielszene) */
  ball?: 0 | 1;
}

export type MatchCmd =
  | { t: 'sub'; out: string; in: string }
  | { t: 'tactic'; tactic: Partial<Tactic> }
  | { t: 'role'; slot: number; role: Role }
  | { t: 'swap'; a: number; b: number }
  | { t: 'move'; slot: number; x: number; y: number };

const LINE_W: Record<Pos, [number, number, number]> = {
  TW: [0, 0, 0], IV: [1, 0.1, 0], LV: [0.8, 0.3, 0.15], RV: [0.8, 0.3, 0.15], DM: [0.5, 0.8, 0.1],
  ZM: [0.2, 1, 0.3], LM: [0.15, 0.6, 0.6], RM: [0.15, 0.6, 0.6], OM: [0.05, 0.7, 0.8], ST: [0, 0.2, 1],
};
const BASE = (() => {
  const s = [0, 0, 0];
  for (const p of formation('4-4-2').slots) for (let i = 0; i < 3; i++) s[i] += LINE_W[p][i];
  return s;
})();
const SHOOT_W: Record<Pos, number> = { TW: 0, IV: 0.07, LV: 0.08, RV: 0.08, DM: 0.12, ZM: 0.3, LM: 0.45, RM: 0.45, OM: 0.6, ST: 1 };
const HEAD_W: Record<Pos, number> = { TW: 0, IV: 0.45, LV: 0.08, RV: 0.08, DM: 0.2, ZM: 0.2, LM: 0.2, RM: 0.2, OM: 0.3, ST: 1 };

export function snapshotPlayer(g: Game, id: string): PInfo {
  const p = g.players[id];
  return { id, n: shortName(p), pos: p.pos, attr: { ...p.attr }, fit: p.fit, form: p.form, mor: p.mor, ...(p.learned?.length ? { learned: [...p.learned] } : {}) };
}

/** Grobe Mannschaftsstärke aus der Startelf für den Pokalfaktor. */
function cupStrength(g: Game, clubId: string): number {
  const c = g.clubs[clubId];
  const ids = c.lineup.xi.filter(Boolean) as string[];
  if (!ids.length) return 50;
  return ids.reduce((s, id) => s + (g.players[id] ? overallOf(g.players[id]) : 40), 0) / ids.length;
}

/** Fordernde Ansage in der Pressekonferenz für dieses Spiel. */
function pressOn(g: Game, clubId: string, fid: string): boolean {
  const pc = g.press?.[clubId];
  return !!pc && pc.fid === fid && pc.answered !== undefined && pc.opts[pc.answered]?.tag === 'fordernd';
}

export function createMatch(g: Game, f: Fixture, seed: number, controls: [Control, Control], verbose: boolean, att: number): MatchState {
  const comp = g.comps[f.comp];
  const ko = comp.type === 'cup' && !comp.rounds[f.round]?.group && (!!f.first || !(comp.rounds[f.round]?.twoLegs && !f.first));
  const info: Record<string, PInfo> = {};
  const mk = (clubId: string, idx: 0 | 1): SideState => {
    const c: Club = g.clubs[clubId];
    const fm = tacticFormation(c.tactic);
    const on: OnPitch[] = [];
    c.lineup.xi.forEach((pid, slot) => {
      if (!pid) return;
      info[pid] = snapshotPlayer(g, pid);
      on.push({ pid, slot, role: c.lineup.roles[slot] ?? 'normal', cond: info[pid].fit, out: '' });
    });
    for (const pid of c.lineup.bench) info[pid] = snapshotPlayer(g, pid);
    void idx;
    return {
      club: clubId, name: c.short, slots: [...fm.slots], on, bench: [...c.lineup.bench], subsLeft: 5,
      tactic: { ...c.tactic }, plan: { ...c.plan }, control: controls[idx], manualTactic: false,
      goals: 0, shots: 0, onT: 0, poss: 0, fouls: 0, pk: c.lineup.pk, fk: c.lineup.fk, pendingInjury: [],
      ...((c.matchBonus?.fid === f.id || pressOn(g, clubId, f.id)) ? { boost: Math.round((1 + (c.matchBonus?.fid === f.id ? MATCH_BONUS[c.matchBonus.level]?.boost ?? 0 : 0)) * (1 + (pressOn(g, clubId, f.id) ? 0.015 : 0)) * 10000) / 10000 } : {}),
    };
  };
  const ms: MatchState = {
    fid: f.id, ko, agg: null, neutral: !!f.neutral, att,
    s: [mk(f.h, 0), mk(f.a, 1)], minute: 0, done: false, pens: null, rng: seed >>> 0,
    info, part: {}, log: [], evs: [], verbose,
  };
  if (isDerby(g, f)) ms.derby = true;
  // Der Pokal hat eigene Gesetze: im Landespokal kämpft der Außenseiter über sich hinaus, der Favorit nimmt es leichter
  if (comp.type === 'cup' && comp.scope === 'national' && !f.neutral) {
    const sh = cupStrength(g, f.h), sa = cupStrength(g, f.a);
    const gap = Math.abs(sh - sa);
    if (gap >= 6) {
      const und = sh < sa ? 0 : 1;
      const f1 = Math.min(0.05, 0.02 + (gap - 6) * 0.002);
      ms.s[und].boost = Math.round((ms.s[und].boost ?? 1) * (1 + f1) * 10000) / 10000;
      ms.s[1 - und].boost = Math.round((ms.s[1 - und].boost ?? 1) * (1 - f1 / 2) * 10000) / 10000;
      ms.cupFight = und;
    }
  }
  ms.homeF = Math.round((1.05 + (ms.derby ? 0.02 : 0) + (moodOf(g.clubs[f.h]) - 60) * 0.0004) * 10000) / 10000;
  if (f.first) {
    const f1 = g.fixtures[f.first];
    ms.agg = [f1.ag, f1.hg];
  }
  ms.s.forEach((s, si) => s.on.forEach((o) => (ms.part[o.pid] = newPart(si as 0 | 1, 0))));
  return ms;
}

function newPart(side: 0 | 1, from: number): Part {
  return { side, from, to: -1, g: 0, a: 0, sv: 0, y: 0, r: false, inj: null, endCond: 100, miss: 0 };
}

function line(ms: MatchState, side: -1 | 0 | 1, k: string, text: string, withScore = false, x?: ShotInfo): void {
  const l: TickerLine = { m: ms.minute, side, k, text };
  if (withScore) l.score = [ms.s[0].goals, ms.s[1].goals];
  if (x) l.x = x;
  ms.log.push(l);
}

function eff(ms: MatchState, side: SideState, o: OnPitch): number {
  const p = ms.info[o.pid];
  const slot = side.slots[o.slot];
  const base = posRating(p.attr, slot) * fitFor(p, slot);
  const condF = 0.72 + 0.28 * (o.cond / 100);
  const formF = 0.94 + 0.12 * (p.form / 100);
  const morF = 0.96 + 0.08 * (p.mor / 100);
  return base * condF * formF * morF;
}

interface Str { gk: number; def: number; mid: number; att: number; wing: number; pace: number; n: number }
function strength(ms: MatchState, si: 0 | 1): Str {
  const side = ms.s[si];
  let d = 0, m = 0, a = 0, gk = 25, wing = 0, wingN = 0, pace = 0, n = 0;
  for (const o of side.on) {
    if (o.out) continue;
    n++;
    const e = eff(ms, side, o);
    const pos = side.slots[o.slot];
    const p = ms.info[o.pid];
    pace += p.attr.pac;
    if (pos === 'TW') { gk = e; continue; }
    let [wd, wm, wa] = LINE_W[pos];
    if (o.role === 'offensiv') { wa *= 1.3; wd *= 0.75; wa += 0.1; }
    else if (o.role === 'defensiv') { wd *= 1.3; wa *= 0.7; wd += 0.1; }
    d += wd * e; m += wm * e; a += wa * e;
    if (pos === 'LM' || pos === 'RM' || pos === 'LV' || pos === 'RV') { wing += (p.attr.pac + p.attr.pas) / 2; wingN++; }
  }
  d /= BASE[0]; m /= BASE[1]; a /= BASE[2];
  const t = side.tactic;
  a *= 1 + 0.08 * t.mentality;
  d *= 1 - 0.06 * t.mentality;
  m *= 1 + 0.025 * (t.pressing - 1);
  d *= 1 + 0.02 * (t.hardness - 1);
  if (t.style === 'kurzpass') m *= 1.04;
  const home = (!ms.neutral && si === 0 ? (ms.homeF ?? 1.05) : 1) * (side.boost ?? 1);
  return { gk: gk * home, def: d * home, mid: m * home, att: a * home, wing: wingN ? wing / wingN : 30, pace: n ? pace / n : 50, n };
}

function pickWeighted(rng: Rng, side: SideState, ms: MatchState, wf: (o: OnPitch) => number, exclude?: string): OnPitch | null {
  const cands = side.on.filter((o) => !o.out && o.pid !== exclude);
  if (!cands.length) return null;
  return rng.weighted(cands, cands.map(wf));
}

const T = {
  goal: ['TOR! {p} trifft zum {s}!', '{p} vollendet eiskalt. {s}!', 'Was für ein Treffer von {p}! {s}', 'Der Ball zappelt im Netz, {p} war es. {s}', '{p} schiebt locker ein. {s}'],
  head: ['Kopfball {p}, drin! {s}', '{p} steigt am höchsten und köpft ein. {s}'],
  pen: ['{p} verwandelt den Elfmeter sicher. {s}', 'Elfmeter {p}, flach ins Eck. {s}'],
  fk: ['Freistoß {p}, direkt ins Tor! {s}', '{p} zirkelt den Freistoß in den Winkel. {s}'],
  counter: ['Blitzkonter! {p} schließt ab, Tor! {s}', 'Schneller Gegenstoß, {p} bleibt cool. {s}'],
  og: ['Eigentor! {p} lenkt den Ball unglücklich ins eigene Netz. {s}'],
  assist: [' Vorlage {a}.', ' Starke Vorarbeit von {a}.', ' Auflage {a}.'],
  save: ['{k} pariert stark gegen {p}.', 'Glanztat von {k} gegen {p}!', '{p} zieht ab, aber {k} ist zur Stelle.', '{k} hält den Kopfball von {p}.'],
  miss: ['{p} verzieht knapp.', '{p} schießt drüber.', '{p} vergibt die große Chance.', 'Der Abschluss von {p} geht am Tor vorbei.'],
  post: ['Pfosten! {p} hat Pech.', 'Latte! {p} trifft nur das Aluminium.'],
  penMiss: ['{p} scheitert vom Punkt an {k}!', 'Elfmeter verschossen! {p} setzt den Ball neben das Tor.'],
  yellow: ['Gelbe Karte für {p}.', '{p} sieht Gelb nach einem Foul.', 'Verwarnung für {p}.'],
  second: ['Gelb-Rot für {p}! {c} nur noch zu zehnt.'],
  red: ['Rote Karte! {p} muss nach einem groben Foul vom Platz.'],
  inj: ['{p} verletzt sich ({i}) und kann nicht weiterspielen.', 'Bittere Szene, {p} muss verletzt raus ({i}).'],
  sub: ['Wechsel bei {c}, {in} kommt für {out}.'],
  chance: ['{c} drängt auf den nächsten Treffer.', 'Gefährliche Szene im Strafraum von {c}.', 'Ecke für {c}.', '{c} kontrolliert jetzt das Spiel.'],
};

function fill(t: string, v: Record<string, string>): string {
  return t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
}

const INJ: { w: [number, number]; name: string; p: number }[] = [
  { w: [1, 1], name: 'Prellung', p: 30 },
  { w: [1, 2], name: 'Zerrung', p: 25 },
  { w: [2, 4], name: 'Muskelfaserriss', p: 18 },
  { w: [3, 6], name: 'Bänderdehnung', p: 12 },
  { w: [6, 10], name: 'Bänderriss', p: 8 },
  { w: [8, 14], name: 'Mittelfußbruch', p: 4 },
  { w: [20, 34], name: 'Kreuzbandriss', p: 3 },
];

function scoreStr(ms: MatchState): string {
  return `${ms.s[0].goals}:${ms.s[1].goals}`;
}

function doGoal(ms: MatchState, rng: Rng, si: 0 | 1, shooter: OnPitch, kind: string, assist: OnPitch | null): void {
  const side = ms.s[si];
  side.goals++;
  ms.part[shooter.pid].g++;
  if (assist) ms.part[assist.pid].a++;
  ms.evs.push({ m: ms.minute, t: kind === 'pen' ? 'pg' : 'g', side: si, p: shooter.pid, p2: assist?.pid });
  if (ms.verbose) {
    const tpl = kind === 'head' ? T.head : kind === 'pen' ? T.pen : kind === 'fk' ? T.fk : kind === 'counter' ? T.counter : T.goal;
    let text = fill(rng.pick(tpl), { p: ms.info[shooter.pid].n, s: scoreStr(ms) });
    if (assist) text += fill(rng.pick(T.assist), { a: ms.info[assist.pid].n });
    const opp = ms.s[1 - si];
    const gk = opp.on.find((o) => !o.out && opp.slots[o.slot] === 'TW');
    line(ms, si, 'tor', text, true, { kind: kind as ShotInfo['kind'], res: 'tor', p: ms.info[shooter.pid].n, k: gk ? ms.info[gk.pid].n : undefined, big: true });
    if (si === 0 && !ms.neutral) line(ms, si, 'info', chantFor('goal', `${ms.fid}:${ms.minute}:${ms.s[0].goals}`));
  }
}

function chance(ms: MatchState, rng: Rng, si: 0 | 1, A: Str, D: Str): void {
  const side = ms.s[si];
  const opp = ms.s[1 - si];
  const st = side.tactic.style;
  side.shots++;
  // Art der Chance
  const wHead = 0.17 * (st === 'fluegel' ? 1.7 : st === 'lange_baelle' ? 1.5 : st === 'kurzpass' ? 0.7 : 1);
  const wCounter = 0.06 * (st === 'konter' ? 2.6 : 1) * (1 + 0.4 * Math.max(0, opp.tactic.mentality));
  const kinds = ['normal', 'head', 'fk', 'counter', 'pen'];
  const kind = rng.weighted(kinds, [0.68, wHead, 0.08, wCounter, 0.012]);
  let shooter: OnPitch | null;
  if (kind === 'pen' && side.pk && side.on.some((o) => o.pid === side.pk && !o.out)) shooter = side.on.find((o) => o.pid === side.pk)!;
  else if (kind === 'fk' && side.fk && side.on.some((o) => o.pid === side.fk && !o.out) && rng.chance(0.6)) shooter = side.on.find((o) => o.pid === side.fk)!;
  else if (kind === 'head') shooter = pickWeighted(rng, side, ms, (o) => HEAD_W[side.slots[o.slot]] * Math.pow(ms.info[o.pid].attr.hea / 50, 2) * (o.role === 'offensiv' ? 1.4 : 1));
  else shooter = pickWeighted(rng, side, ms, (o) => SHOOT_W[side.slots[o.slot]] * Math.pow(ms.info[o.pid].attr.sho / 50, 1.6) * (o.role === 'offensiv' ? 1.5 : o.role === 'defensiv' ? 0.6 : 1));
  if (!shooter) return;
  const sp = ms.info[shooter.pid];
  const condF = 0.75 + 0.25 * shooter.cond / 100;
  const gkO = opp.on.find((o) => !o.out && opp.slots[o.slot] === 'TW');
  const G = D.gk;
  let S: number;
  let q: number;
  const u = rng.next();
  if (kind === 'pen') { S = sp.attr.sho * 0.6 + sp.attr.tec * 0.4; q = 0; }
  else if (kind === 'head') { S = sp.attr.hea; q = 0.05 + 0.22 * u; }
  else if (kind === 'fk') { S = sp.attr.tec * 0.6 + sp.attr.sho * 0.4; q = 0.03 + 0.12 * u; }
  else if (kind === 'counter') { S = sp.attr.sho * 0.6 + sp.attr.pac * 0.4; q = 0.1 + 0.33 * u * clamp(A.pace / Math.max(30, D.pace), 0.7, 1.3); }
  else { S = sp.attr.sho * 0.7 + sp.attr.tec * 0.3; q = 0.04 + 0.3 * Math.pow(u, 1.3); }
  S *= condF;
  // Tief stehende Abwehr lässt weniger klare Chancen zu, offenes Spiel mehr
  if (kind !== 'pen') q *= clamp(1 + 0.11 * opp.tactic.mentality, 0.75, 1.25);
  // Abseitsfalle
  if (opp.tactic.offside && kind === 'normal' && rng.chance(0.06 * (1.3 - D.pace / 100))) {
    q = 0.35 + 0.2 * rng.next();
    if (ms.verbose) line(ms, si, 'info', `Die Abseitsfalle von ${opp.name} versagt, ${sp.n} ist frei durch!`);
  }
  const pGoal = kind === 'pen' ? clamp(0.62 + (S - G * 0.6) / 250, 0.6, 0.88) : q * (0.3 + 0.7 * S / (S + G));
  if (rng.chance(pGoal)) {
    let assist: OnPitch | null = null;
    if ((kind === 'normal' || kind === 'head' || kind === 'counter') && rng.chance(0.72)) {
      assist = pickWeighted(rng, side, ms, (o) => (side.slots[o.slot] === 'TW' ? 0.02 : 1) * Math.pow(ms.info[o.pid].attr.pas / 50, 2) * (kind === 'head' && (side.slots[o.slot] === 'LM' || side.slots[o.slot] === 'RM' || side.slots[o.slot] === 'LV' || side.slots[o.slot] === 'RV') ? 2 : 1), shooter.pid);
    }
    if (kind !== 'pen' && rng.chance(0.015)) {
      const dfd = pickWeighted(rng, opp, ms, (o) => (opp.slots[o.slot] === 'IV' ? 3 : opp.slots[o.slot] === 'TW' ? 0 : 1));
      if (dfd) {
        side.goals++;
        ms.evs.push({ m: ms.minute, t: 'og', side: si, p: dfd.pid });
        if (ms.verbose) line(ms, si, 'tor', fill(T.og[0], { p: ms.info[dfd.pid].n, s: scoreStr(ms) }), true, { kind: 'og', res: 'tor', p: ms.info[dfd.pid].n, k: gkO ? ms.info[gkO.pid].n : undefined, big: true });
        side.onT++;
        return;
      }
    }
    side.onT++;
    doGoal(ms, rng, si, shooter, kind, assist);
    return;
  }
  const onTarget = kind === 'pen' ? rng.chance(0.6) : rng.chance(0.42);
  if (onTarget) {
    side.onT++;
    if (gkO) ms.part[gkO.pid].sv++;
    if (ms.verbose && (q > 0.15 || kind === 'pen' || rng.chance(0.35))) {
      const t = kind === 'pen' ? T.penMiss : T.save;
      const text = fill(rng.pick(t), { p: sp.n, k: gkO ? ms.info[gkO.pid].n : 'der Torwart' });
      line(ms, si, kind === 'pen' ? 'elfer' : 'chance', text, false, { kind: kind as ShotInfo['kind'], res: text.includes('neben') ? 'vorbei' : 'gehalten', p: sp.n, k: gkO ? ms.info[gkO.pid].n : undefined, big: kind === 'pen' || q > 0.15 });
    }
  } else {
    if (q > 0.2) ms.part[shooter.pid].miss++;
    if (ms.verbose && (q > 0.15 || kind === 'pen' || rng.chance(0.25))) {
      const t = kind === 'pen' ? T.penMiss : rng.chance(0.12) ? T.post : T.miss;
      const text = fill(rng.pick(t), { p: sp.n, k: gkO ? ms.info[gkO.pid].n : 'der Torwart' });
      const res: ShotInfo['res'] = text.startsWith('Latte') ? 'latte' : text.startsWith('Pfosten') ? 'pfosten' : text.includes('drüber') ? 'drueber' : text.includes('scheitert') ? 'gehalten' : 'vorbei';
      line(ms, si, kind === 'pen' ? 'elfer' : 'chance', text, false, { kind: kind as ShotInfo['kind'], res, p: sp.n, k: gkO ? ms.info[gkO.pid].n : undefined, big: kind === 'pen' || q > 0.2 });
    }
  }
}

function foul(ms: MatchState, rng: Rng, si: 0 | 1): void {
  const side = ms.s[si];
  side.fouls++;
  const h = side.tactic.hardness;
  const o = pickWeighted(rng, side, ms, (x) => {
    const pos = side.slots[x.slot];
    return (pos === 'TW' ? 0.05 : pos === 'IV' || pos === 'DM' ? 1.6 : 1) * (0.5 + ms.info[x.pid].attr.def / 100);
  });
  if (!o) return;
  const part = ms.part[o.pid];
  const pRed = 0.005 * (0.6 + 0.4 * h);
  const pYel = 0.12 * (0.7 + 0.3 * h);
  if (rng.chance(pRed)) {
    o.out = 'rot'; part.r = true; part.to = ms.minute;
    ms.evs.push({ m: ms.minute, t: 'r', side: si, p: o.pid });
    if (ms.verbose) line(ms, si, 'rot', fill(rng.pick(T.red), { p: ms.info[o.pid].n }));
  } else if (rng.chance(pYel)) {
    part.y++;
    if (part.y >= 2) {
      o.out = 'rot'; part.r = true; part.to = ms.minute;
      ms.evs.push({ m: ms.minute, t: 'r', side: si, p: o.pid });
      if (ms.verbose) line(ms, si, 'rot', fill(rng.pick(T.second), { p: ms.info[o.pid].n, c: side.name }));
    } else {
      ms.evs.push({ m: ms.minute, t: 'y', side: si, p: o.pid });
      if (ms.verbose) line(ms, si, 'gelb', fill(rng.pick(T.yellow), { p: ms.info[o.pid].n }));
    }
  }
}

function injury(ms: MatchState, rng: Rng, si: 0 | 1): void {
  const side = ms.s[si];
  const o = pickWeighted(rng, side, ms, (x) => 1 + Math.max(0, 75 - x.cond) / 25);
  if (!o) return;
  const t = rng.weighted(INJ, INJ.map((x) => x.p));
  const w = rng.int(t.w[0], t.w[1]);
  ms.part[o.pid].inj = { w, name: t.name };
  ms.part[o.pid].to = ms.minute;
  o.out = 'verletzt';
  side.pendingInjury.push(o.pid);
  ms.evs.push({ m: ms.minute, t: 'i', side: si, p: o.pid });
  if (ms.verbose) line(ms, si, 'verletzung', fill(rng.pick(T.inj), { p: ms.info[o.pid].n, i: t.name }));
}

export function canSub(ms: MatchState, si: 0 | 1, outId: string, inId: string): string | null {
  const side = ms.s[si];
  if (ms.done) return 'Das Spiel ist bereits beendet.';
  if (side.subsLeft <= 0) return 'Alle Wechsel sind aufgebraucht.';
  const o = side.on.find((x) => x.pid === outId);
  if (!o) return 'Dieser Spieler steht nicht auf dem Platz.';
  if (o.out === 'rot') return 'Ein vom Platz gestellter Spieler kann nicht ersetzt werden.';
  if (!side.bench.includes(inId)) return 'Der Einwechselspieler sitzt nicht auf der Bank.';
  return null;
}

export function applyCmd(ms: MatchState, si: 0 | 1, cmd: MatchCmd, auto = false): string | null {
  const side = ms.s[si];
  if (cmd.t === 'sub') {
    const err = canSub(ms, si, cmd.out, cmd.in);
    if (err) return err;
    const idx = side.on.findIndex((x) => x.pid === cmd.out);
    const o = side.on[idx];
    if (ms.part[o.pid].to < 0) ms.part[o.pid].to = ms.minute;
    ms.part[o.pid].endCond = o.cond;
    side.on[idx] = { pid: cmd.in, slot: o.slot, role: o.role, cond: ms.info[cmd.in].fit, out: '' };
    side.bench = side.bench.filter((b) => b !== cmd.in);
    side.subsLeft--;
    side.pendingInjury = side.pendingInjury.filter((p) => p !== cmd.out);
    ms.part[cmd.in] = newPart(si, ms.minute);
    ms.evs.push({ m: ms.minute, t: 's', side: si, p: cmd.in, p2: cmd.out });
    line(ms, si, 'wechsel', fill(T.sub[0], { c: side.name, in: ms.info[cmd.in].n, out: ms.info[cmd.out].n }));
    return null;
  }
  if (cmd.t === 'tactic') {
    const before = side.tactic;
    side.tactic = { ...side.tactic, ...cmd.tactic };
    if (cmd.tactic.formation && cmd.tactic.formation !== before.formation) {
      const f = formation(cmd.tactic.formation);
      // Spieler behalten ihren Index, nur die Position im System ändert sich
      side.slots = [...f.slots];
      side.tactic.formation = f.id;
      side.tactic.custom = undefined;
      side.tactic.customXY = undefined;
    }
    if (!auto) side.manualTactic = true;
    const parts: string[] = [];
    if (cmd.tactic.mentality !== undefined) parts.push(['sehr defensiv', 'defensiv', 'ausgewogen', 'offensiv', 'sehr offensiv'][cmd.tactic.mentality + 2]);
    if (cmd.tactic.formation) parts.push(`System ${side.tactic.formation}`);
    if (cmd.tactic.style) parts.push(STYLE_NAMES[cmd.tactic.style]);
    if (cmd.tactic.pressing !== undefined) parts.push(['wenig Pressing', 'normales Pressing', 'hohes Pressing'][cmd.tactic.pressing]);
    line(ms, si, 'taktik', `${side.name} stellt um${parts.length ? ', jetzt ' + parts.join(', ') : ''}.`);
    return null;
  }
  if (cmd.t === 'move') {
    if (ms.done) return 'Das Spiel ist bereits beendet.';
    const i = Math.round(cmd.slot);
    if (i < 1 || i > 10 || !Number.isFinite(cmd.x) || !Number.isFinite(cmd.y)) return 'Diese Position lässt sich nicht verschieben.';
    const o = side.on.find((x) => x.slot === i && !x.out);
    if (!o) return 'Auf diesem Platz steht kein Spieler.';
    const [x, y] = clampSpot(cmd.x, cmd.y);
    const pos = posFromXY(x, y);
    const before = side.slots[i];
    side.slots = [...side.slots];
    side.slots[i] = pos;
    const xy = side.tactic.customXY && side.tactic.customXY.length === 11 ? [...side.tactic.customXY] : new Array(11).fill(null);
    xy[i] = [x, y];
    side.tactic = { ...side.tactic, custom: [...side.slots], customXY: xy };
    if (!auto) side.manualTactic = true;
    if (before !== pos) line(ms, si, 'taktik', `${ms.info[o.pid].n} rückt bei ${side.name} von ${before} auf ${pos}.`);
    return null;
  }
  if (cmd.t === 'swap') {
    if (ms.done) return 'Das Spiel ist bereits beendet.';
    if (cmd.a === cmd.b) return 'Bitte zwei verschiedene Plätze wählen.';
    // Aktive Spieler zuerst, sonst der zuletzt auf dem Platz Stehende (z. B. nach Roter Karte)
    const holder = (slot: number) => side.on.find((o) => o.slot === slot && !o.out) ?? [...side.on].reverse().find((o) => o.slot === slot);
    const x = holder(cmd.a);
    const y = holder(cmd.b);
    if (!x || !y) return 'Bitte zwei Plätze mit Spielern wählen.';
    if (x.out && y.out) return 'Auf keinem der beiden Plätze steht noch ein Spieler.';
    [x.slot, y.slot] = [y.slot, x.slot];
    [x.role, y.role] = [y.role, x.role];
    const act = x.out ? y : x;
    const gone = x.out ? x : y;
    if (gone.out) line(ms, si, 'taktik', `${ms.info[act.pid].n} rückt bei ${side.name} auf die Position ${side.slots[act.slot]} und schließt die Lücke von ${ms.info[gone.pid].n}.`);
    else line(ms, si, 'taktik', `${ms.info[x.pid].n} und ${ms.info[y.pid].n} tauschen bei ${side.name} die Positionen.`);
    return null;
  }
  if (cmd.t === 'role') {
    const o = side.on.find((x) => x.slot === cmd.slot);
    if (o) o.role = cmd.role;
    return null;
  }
  return 'Unbekannter Befehl';
}

export const STYLE_NAMES: Record<string, string> = { ausgewogen: 'ausgewogenes Spiel', kurzpass: 'Kurzpassspiel', fluegel: 'Flügelspiel', konter: 'Konterfußball', lange_baelle: 'lange Bälle' };

function bestBenchFor(ms: MatchState, side: SideState, slot: number): string | null {
  const pos = side.slots[slot];
  let best: string | null = null;
  let bv = -1;
  for (const b of side.bench) {
    const p = ms.info[b];
    if (!p) continue;
    if (pos !== 'TW' && p.pos === 'TW') continue;
    const v = posRating(p.attr, pos) * fitFor(p, pos);
    if (v > bv) { bv = v; best = b; }
  }
  return best;
}

function autoDecisions(ms: MatchState, si: 0 | 1): void {
  const side = ms.s[si];
  const ai = side.control === 'ai';
  const autoSubs = ai || side.plan.autoSubs;
  // Verletzungen
  for (const pid of [...side.pendingInjury]) {
    if (side.control === 'live' && !side.plan.autoSubs) continue;
    const o = side.on.find((x) => x.pid === pid);
    if (!o || side.subsLeft <= 0) { side.pendingInjury = side.pendingInjury.filter((x) => x !== pid); continue; }
    const inId = bestBenchFor(ms, side, o.slot);
    if (inId) applyCmd(ms, si, { t: 'sub', out: pid, in: inId }, true);
    side.pendingInjury = side.pendingInjury.filter((x) => x !== pid);
  }
  // Wechsel wegen Müdigkeit
  const from = ai ? 58 : side.plan.subFrom;
  if (autoSubs && ms.minute >= from && ms.minute % 6 === 0 && side.subsLeft > (ms.ko ? 1 : 0) && ms.minute <= 88) {
    const tired = side.on.filter((o) => !o.out && side.slots[o.slot] !== 'TW').sort((a, b) => a.cond - b.cond)[0];
    if (tired && tired.cond < 72) {
      const inId = bestBenchFor(ms, side, tired.slot);
      if (inId) applyCmd(ms, si, { t: 'sub', out: tired.pid, in: inId }, true);
    }
  }
  // Taktische Regeln
  if (side.manualTactic) return;
  const diff = side.goals - ms.s[1 - si].goals + (ms.agg ? ms.agg[si] - ms.agg[1 - si] : 0);
  const trailing = ai ? 65 : side.plan.trailingFrom;
  const leading = ai ? 80 : side.plan.leadingFrom;
  if (trailing !== null && diff < 0 && ms.minute >= trailing && side.tactic.mentality < 1) applyCmd(ms, si, { t: 'tactic', tactic: { mentality: diff <= -2 ? 2 : 1 } }, true);
  else if (leading !== null && diff > 0 && ms.minute >= leading && side.tactic.mentality > -1) applyCmd(ms, si, { t: 'tactic', tactic: { mentality: -1 } }, true);
}

/** Simuliert eine Spielminute. */
export function step(ms: MatchState): void {
  if (ms.done) return;
  const rng = new Rng(ms.rng);
  if (ms.minute === 0) {
    line(ms, -1, 'anpfiff', `Anpfiff! ${ms.s[0].name} gegen ${ms.s[1].name}${ms.att ? `, ${ms.att.toLocaleString('de-DE')} Zuschauer` : ''}.`);
    if (ms.derby && ms.verbose) line(ms, -1, 'info', chantFor('derby', ms.fid));
    if (ms.cupFight !== undefined && ms.verbose) line(ms, -1, 'info', `Der Pokal hat eigene Gesetze! ${ms.s[ms.cupFight].name} ist heftig motiviert und will die Sensation.`);
  }
  ms.minute++;
  for (const si of [0, 1] as const) autoDecisions(ms, si);
  const H = strength(ms, 0);
  const A = strength(ms, 1);
  // Ballbesitz
  let ph = (H.mid * H.mid) / (H.mid * H.mid + A.mid * A.mid);
  const adj = (st: string) => (st === 'kurzpass' ? 0.04 : st === 'konter' ? -0.04 : st === 'lange_baelle' ? -0.03 : 0);
  ph = clamp(ph + adj(ms.s[0].tactic.style) - adj(ms.s[1].tactic.style), 0.2, 0.8);
  const si: 0 | 1 = rng.chance(ph) ? 0 : 1;
  ms.s[si].poss++;
  ms.ball = si;
  const Att = si === 0 ? H : A;
  const Def = si === 0 ? A : H;
  const side = ms.s[si];
  const opp = ms.s[1 - si];
  let cp = 0.25 * Math.pow(Att.att / Math.max(1, Def.def), 1.25);
  if (side.tactic.style === 'fluegel') cp *= 0.92 + 0.16 * clamp(Att.wing / 60, 0.5, 1.5);
  if (side.tactic.style === 'konter') cp *= 0.95 + 0.1 * Math.max(0, opp.tactic.mentality) + 0.08 * clamp((Att.pace - Def.pace) / 15, -1, 1) + (Def.mid > Att.mid ? 0.08 : 0);
  if (side.tactic.style === 'lange_baelle') cp *= 0.97;
  if (opp.tactic.offside) cp *= 0.93;
  if (Att.n < 11) cp *= 0.88;
  cp = clamp(cp, 0.04, 0.6);
  if (rng.chance(cp)) chance(ms, rng, si, Att, Def);
  else if (ms.verbose && rng.chance(0.02)) line(ms, si, 'info', fill(rng.pick(T.chance), { c: side.name }));
  // Fouls
  for (const s2 of [0, 1] as const) {
    const h = ms.s[s2].tactic.hardness;
    const press = ms.s[s2].tactic.pressing;
    if (rng.chance(0.13 * (0.6 + 0.4 * h) * (0.9 + 0.1 * press))) foul(ms, rng, s2);
  }
  // Verletzungen
  for (const s2 of [0, 1] as const) {
    const oppH = ms.s[1 - s2].tactic.hardness;
    if (rng.chance(0.0016 * (0.8 + 0.25 * oppH))) injury(ms, rng, s2);
  }
  // Kondition
  for (const s2 of [0, 1] as const) {
    const sd = ms.s[s2];
    const pf = 1 + 0.2 * (sd.tactic.pressing - 1);
    for (const o of sd.on) {
      if (o.out) continue;
      const p = ms.info[o.pid];
      const dec = 0.24 * (1.55 - p.attr.sta / 100) * pf * (sd.slots[o.slot] === 'TW' ? 0.35 : 1);
      o.cond = Math.max(10, o.cond - dec);
    }
  }
  if (ms.minute === 45) line(ms, -1, 'halbzeit', `Halbzeit. ${ms.s[0].name} ${scoreStr(ms)} ${ms.s[1].name}`, true);
  if (ms.minute === 90 || ms.minute === 120) {
    const tot0 = ms.s[0].goals + (ms.agg ? ms.agg[0] : 0);
    const tot1 = ms.s[1].goals + (ms.agg ? ms.agg[1] : 0);
    if (ms.ko && tot0 === tot1) {
      if (ms.minute === 90) {
        line(ms, -1, 'verlaengerung', `Unentschieden nach 90 Minuten${ms.agg ? ' im Gesamtergebnis' : ''}, es geht in die Verlängerung.`, true);
        for (const s2 of ms.s) s2.subsLeft += 1;
      } else {
        shootout(ms, rng);
        finish(ms);
      }
    } else finish(ms);
  }
  ms.rng = rng.s;
}

function shootout(ms: MatchState, rng: Rng): void {
  line(ms, -1, 'elfmeterschiessen', 'Elfmeterschießen!');
  const score: [number, number] = [0, 0];
  const takers = ms.s.map((s) => s.on.filter((o) => !o.out).sort((a, b) => ms.info[b.pid].attr.sho - ms.info[a.pid].attr.sho));
  const gks = ms.s.map((s) => s.on.find((o) => !o.out && s.slots[o.slot] === 'TW'));
  for (let i = 0; i < 30; i++) {
    for (const si of [0, 1] as const) {
      const ts = takers[si];
      if (!ts.length) continue;
      const t = ts[i % ts.length];
      const gk = gks[1 - si];
      const S = ms.info[t.pid].attr.sho * 0.6 + ms.info[t.pid].attr.tec * 0.4;
      const G = gk ? ms.info[gk.pid].attr.gk : 30;
      const ok = rng.chance(clamp(0.74 + (S - G) / 300, 0.55, 0.9));
      if (ok) score[si]++;
      line(ms, si, 'elfer', `${ms.info[t.pid].n} ${ok ? 'trifft' : 'verschießt'}. Elfmeterschießen ${score[0]}:${score[1]}`, false,
        { kind: 'pen', res: ok ? 'tor' : (i + si) % 3 === 0 ? 'vorbei' : 'gehalten', p: ms.info[t.pid].n, k: gk ? ms.info[gk.pid].n : undefined, big: true, so: true });
    }
    if (i >= 4 && score[0] !== score[1]) break;
    if (i < 4) {
      const left = 4 - i;
      if (score[0] > score[1] + left || score[1] > score[0] + left) break;
    }
  }
  if (score[0] === score[1]) score[rng.chance(0.5) ? 0 : 1]++;
  ms.pens = score;
}

function finish(ms: MatchState): void {
  ms.done = true;
  for (const s of ms.s) for (const o of s.on) {
    const p = ms.part[o.pid];
    if (p.to < 0) p.to = ms.minute;
    p.endCond = o.cond;
  }
  const winner = ms.pens ? (ms.pens[0] > ms.pens[1] ? ms.s[0].name : ms.s[1].name) : null;
  line(ms, -1, 'abpfiff', `Abpfiff! Endstand ${ms.s[0].name} ${scoreStr(ms)} ${ms.s[1].name}${ms.minute > 90 ? ' nach Verlängerung' : ''}${ms.pens ? `, ${winner} gewinnt im Elfmeterschießen ${ms.pens[0]}:${ms.pens[1]}` : ''}.`, true);
}

export function runToEnd(ms: MatchState): void {
  let guard = 0;
  while (!ms.done && guard++ < 200) step(ms);
}

/** Noten nach Spielende (1 = sehr gut, 6 = ungenügend). */
export function grades(ms: MatchState, seed: number): Record<string, number> {
  const rng = new Rng(seed ^ 0x9e3779b9);
  const out: Record<string, number> = {};
  for (const pid in ms.part) {
    const p = ms.part[pid];
    const mins = p.to - p.from;
    if (mins < 15 && !p.g) continue;
    const si = p.side;
    const own = ms.s[si].goals;
    const conc = ms.s[1 - si].goals;
    const info = ms.info[pid];
    let gr = 3.5 + rng.normal(0, 0.45) - (posRating(info.attr, info.pos) - 62) / 45;
    gr -= p.g ? 1 + (p.g - 1) * 0.6 : 0;
    gr -= p.a * 0.5;
    gr -= Math.min(1, p.sv * 0.2);
    const grp = info.pos === 'TW' ? 1 : ['IV', 'LV', 'RV', 'DM'].includes(info.pos) ? 0.8 : 0.3;
    gr += conc * 0.3 * grp * (mins / 90);
    gr += own > conc ? -0.3 : own < conc ? 0.3 : 0;
    gr += p.y * 0.2 + (p.r ? 1.5 : 0) + p.miss * 0.15;
    out[pid] = clamp(Math.round(gr * 2) / 2, 1, 6);
  }
  return out;
}
