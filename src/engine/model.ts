// Bewertungsmodell. Spielstärke kommt aus Attributen, Marktwert ist nur ein wirtschaftlicher Richtwert.
import type { AttrKey, Attrs, Player, Pos, Game } from './types';

export const POS_WEIGHTS: Record<Pos, Partial<Record<AttrKey, number>>> = {
  TW: { gk: 0.86, pas: 0.04, pac: 0.04, hea: 0.03, sta: 0.03 },
  IV: { def: 0.45, hea: 0.22, pac: 0.11, pas: 0.1, tec: 0.04, sta: 0.08 },
  LV: { def: 0.33, pac: 0.24, pas: 0.16, sta: 0.15, tec: 0.12 },
  RV: { def: 0.33, pac: 0.24, pas: 0.16, sta: 0.15, tec: 0.12 },
  DM: { def: 0.34, pas: 0.29, sta: 0.15, tec: 0.12, hea: 0.1 },
  ZM: { pas: 0.34, tec: 0.24, sta: 0.15, def: 0.14, sho: 0.13 },
  LM: { pac: 0.29, tec: 0.25, pas: 0.24, sta: 0.11, sho: 0.11 },
  RM: { pac: 0.29, tec: 0.25, pas: 0.24, sta: 0.11, sho: 0.11 },
  OM: { tec: 0.34, pas: 0.29, sho: 0.22, pac: 0.15 },
  ST: { sho: 0.44, pac: 0.19, hea: 0.16, tec: 0.15, pas: 0.06 },
};

export const POS_NAMES: Record<Pos, string> = {
  TW: 'Torwart', IV: 'Innenverteidiger', LV: 'Linker Verteidiger', RV: 'Rechter Verteidiger',
  DM: 'Defensives Mittelfeld', ZM: 'Zentrales Mittelfeld', LM: 'Linkes Mittelfeld', RM: 'Rechtes Mittelfeld',
  OM: 'Offensives Mittelfeld', ST: 'Stürmer',
};
export const ATTR_NAMES: Record<AttrKey, string> = {
  gk: 'Torwartspiel', def: 'Zweikampf', pas: 'Passspiel', tec: 'Technik', pac: 'Tempo', sho: 'Abschluss', hea: 'Kopfball', sta: 'Ausdauer',
};
export const ATTR_SHORT: Record<AttrKey, string> = {
  gk: 'TOR', def: 'ZWK', pas: 'PAS', tec: 'TEC', pac: 'TMP', sho: 'ABS', hea: 'KOP', sta: 'AUS',
};

export type Group = 'TOR' | 'ABW' | 'MIT' | 'ANG';
export function posGroup(p: Pos): Group {
  if (p === 'TW') return 'TOR';
  if (p === 'IV' || p === 'LV' || p === 'RV') return 'ABW';
  if (p === 'ST') return 'ANG';
  return 'MIT';
}

// Eignung auf fremden Positionen. 1 = volle Stärke.
const NEAR: Record<Pos, Partial<Record<Pos, number>>> = {
  TW: {},
  IV: { LV: 0.9, RV: 0.9, DM: 0.9 },
  LV: { RV: 0.92, IV: 0.88, LM: 0.9 },
  RV: { LV: 0.92, IV: 0.88, RM: 0.9 },
  DM: { ZM: 0.95, IV: 0.9 },
  ZM: { DM: 0.95, OM: 0.93, LM: 0.88, RM: 0.88 },
  LM: { RM: 0.92, OM: 0.88, LV: 0.86, ZM: 0.88, ST: 0.85 },
  RM: { LM: 0.92, OM: 0.88, RV: 0.86, ZM: 0.88, ST: 0.85 },
  OM: { ZM: 0.93, ST: 0.9, LM: 0.88, RM: 0.88 },
  ST: { OM: 0.88, LM: 0.84, RM: 0.84 },
};
/** Weitere Positionen, die ein Spieler dank seiner Fähigkeiten fast vollwertig spielen kann (höchstens zwei). */
export function altPositions(p: { pos: Pos; attr: Attrs; learned?: Pos[] }): Pos[] {
  const learned = (p.learned ?? []).filter((q) => q !== p.pos);
  if (p.pos === 'TW') return learned;
  const own = posRating(p.attr, p.pos);
  const derived = (Object.keys(NEAR[p.pos]) as Pos[])
    .map((q) => [q, posRating(p.attr, q)] as const)
    .filter(([, r]) => r >= own - 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([q]) => q);
  return [...learned, ...derived.filter((q) => !learned.includes(q))].slice(0, 3);
}
/** Eignung eines Spielers für eine Position unter Berücksichtigung seiner weiteren Positionen. */
export function fitFor(p: { pos: Pos; attr: Attrs; learned?: Pos[] }, slot: Pos): number {
  if (p.pos === slot) return 1;
  if (altPositions(p).includes(slot)) return 0.97;
  return fitFactor(p.pos, slot);
}
export function fitFactor(natural: Pos, slot: Pos): number {
  if (natural === slot) return 1;
  if (natural === 'TW' || slot === 'TW') return 0.45;
  const n = NEAR[natural][slot];
  if (n) return n;
  if (posGroup(natural) === posGroup(slot)) return 0.82;
  return 0.72;
}

export function posRating(attr: Attrs, pos: Pos): number {
  const w = POS_WEIGHTS[pos];
  let s = 0;
  for (const k in w) s += attr[k as AttrKey] * (w[k as AttrKey] as number);
  return s;
}
export function overall(p: Player): number {
  return Math.round(posRating(p.attr, p.pos));
}
export function slotRating(p: Player, slot: Pos): number {
  return posRating(p.attr, slot) * fitFor(p, slot);
}
export function age(p: Player, season: number): number {
  return season - p.born;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export { clamp };

export function roundMoney(v: number): number {
  if (v >= 10_000_000) return Math.round(v / 500_000) * 500_000;
  if (v >= 1_000_000) return Math.round(v / 100_000) * 100_000;
  if (v >= 100_000) return Math.round(v / 25_000) * 25_000;
  return Math.max(10_000, Math.round(v / 5_000) * 5_000);
}

/** Wirtschaftlicher Richtwert nach Modell. Nicht gleich Spielstärke. */
export function modelValue(ovr: number, pot: number, ag: number, yearsLeft: number): number {
  const eff = ag <= 23 ? ovr + Math.max(0, pot - ovr) * (ag <= 20 ? 0.55 : 0.4) : ovr;
  let v = 70_000 * Math.pow(4.9, (eff - 40) / 10);
  const ageF = ag <= 21 ? 1.25 : ag <= 27 ? 1 : ag === 28 ? 0.9 : ag === 29 ? 0.8 : ag === 30 ? 0.68 : ag === 31 ? 0.55 : ag === 32 ? 0.42 : ag === 33 ? 0.3 : 0.2;
  const conF = yearsLeft <= 0 ? 0.55 : yearsLeft === 1 ? 0.8 : 1;
  v *= ageF * conF;
  return roundMoney(v);
}

/** Jahresgehalt, das ein Spieler in etwa erwartet. */
export function salaryDemand(ovr: number, ag: number, clubRep: number): number {
  let s = 55_000 * Math.pow(3.2, (ovr - 40) / 10);
  s *= 1 + Math.max(0, ag - 28) * 0.03;
  s *= 0.7 + clubRep / 200;
  return roundMoney(s);
}

export function playerName(p: Player): string {
  return `${p.first} ${p.last}`;
}
export function shortName(p: Player): string {
  return p.first ? `${p.first[0]}. ${p.last}` : p.last;
}

export function yearsLeft(p: Player, season: number): number {
  return p.con ? p.con.until - season : 0;
}

export function updateValue(g: Game, p: Player): void {
  const v = modelValue(overall(p), p.pot, age(p, g.season), yearsLeft(p, g.season));
  if (p.src.val === 'daten') {
    // Datenwert langsam an das Modell angleichen, damit sich die Welt eigenständig entwickelt
    p.val = roundMoney(p.val * 0.6 + v * 0.4);
    p.src.val = 'modell';
  } else p.val = v;
}

export function grade(sum: number, n: number): number | null {
  return n ? Math.round((sum / n) * 10) / 10 : null;
}

export function fmtMoney(v: number): string {
  const neg = v < 0;
  const a = Math.abs(v);
  let s: string;
  if (a >= 1_000_000) s = (a / 1_000_000).toLocaleString('de-DE', { maximumFractionDigits: 2, minimumFractionDigits: a >= 10_000_000 ? 1 : 2 }) + ' Mio. €';
  else if (a >= 1_000) s = Math.round(a / 1_000).toLocaleString('de-DE') + ' Tsd. €';
  else s = Math.round(a).toLocaleString('de-DE') + ' €';
  return (neg ? '−' : '') + s;
}

/** Stufen der Siegprämie: Name, Anteil eines Spieltagsgehalts und Leistungsplus im Spiel. */
export const MATCH_BONUS: { name: string; wageShare: number; boost: number }[] = [
  { name: 'Keine', wageShare: 0, boost: 0 },
  { name: 'Kleine Prämie', wageShare: 0.5, boost: 0.02 },
  { name: 'Große Prämie', wageShare: 1, boost: 0.035 },
  { name: 'Rekordprämie', wageShare: 2, boost: 0.05 },
];

/** Mindestalter eines Spielers in Jahren. */
export const MIN_AGE = 15;
/** Geburtsjahr so begrenzen, dass ein Spieler in der Saison mindestens MIN_AGE und höchstens 45 Jahre alt ist. */
export function clampBorn(born: number, season: number): number {
  if (!Number.isFinite(born)) return season - 25;
  return Math.min(season - MIN_AGE, Math.max(season - 45, Math.round(born)));
}
