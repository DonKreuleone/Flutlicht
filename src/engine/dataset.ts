// Datensatzformat (Import und Beispieldaten) und der Generator für den fiktiven Beispieldatensatz.
import { Rng } from './rng';
import type { Attrs, AttrKey, Pos } from './types';
import { ATTR_KEYS } from './types';
import { POS_WEIGHTS, posRating, clamp, modelValue, salaryDemand } from './model';
import { FIRST, LAST, FOREIGN_POOL, CITIES, CLUB_PATTERNS, COLORS } from './names';

export interface DsLeague { id: string; name: string; short?: string; tier: number; promote?: number; relegate?: number; playoff?: boolean; euro?: number; tv?: number }
export interface DsCountry { id: string; name: string; coef?: number; leagues: DsLeague[]; cup?: { id?: string; name: string; short?: string } | null }
export interface DsClub {
  id: string; name: string; short?: string; city?: string; country: string; league: string;
  rep?: number; colors?: [string, string]; fans?: number; capacity?: number; stadium?: string; balance?: number; crest?: string;
}
export interface DsPlayer {
  id?: string; first: string; last: string; nat?: string; born?: number; age?: number; pos: string; club: string | null;
  value?: number; contractUntil?: number; salary?: number; attr?: Partial<Attrs>; pot?: number;
  /** true, wenn die Attribute nicht aus der Quelle stammen, sondern abgeleitet wurden */
  derived?: boolean;
}
export interface DatasetFile {
  format: 'flutlicht-dataset';
  version: 1;
  info: { name: string; source: string; asOf: string; fictional: boolean; license: string; season: number; notes?: string };
  countries: DsCountry[];
  clubs: DsClub[];
  players: DsPlayer[];
}

interface TierCfg { name: string; short: string; size: number; promote: number; relegate: number; playoff: boolean; euro: number; tv: number; level: [number, number]; rep: [number, number] }
interface CountryCfg { id: string; name: string; coef: number; tiers: TierCfg[]; cup: string; cupShort: string }

// Konfigurierbare Wettbewerbsstruktur des Beispieldatensatzes. Weitere Länder und Ligen lassen sich hier ergänzen.
export const SAMPLE_WORLD: CountryCfg[] = [
  { id: 'GER', name: 'Deutschland', coef: 1.0, cup: 'Landespokal Deutschland', cupShort: 'Pokal', tiers: [
    { name: 'Erste Liga', short: '1. Liga', size: 18, promote: 0, relegate: 2, playoff: true, euro: 4, tv: 20_000_000, level: [78, 64], rep: [90, 60] },
    { name: 'Zweite Liga', short: '2. Liga', size: 18, promote: 2, relegate: 2, playoff: true, euro: 0, tv: 7_000_000, level: [64, 56], rep: [58, 42] },
    { name: 'Dritte Liga', short: '3. Liga', size: 20, promote: 2, relegate: 0, playoff: false, euro: 0, tv: 1_800_000, level: [56, 48], rep: [40, 26] },
  ] },
  { id: 'ENG', name: 'England', coef: 1.08, cup: 'Landespokal England', cupShort: 'Pokal ENG', tiers: [
    { name: 'Premier Division', short: 'Premier Div.', size: 20, promote: 0, relegate: 0, playoff: false, euro: 4, tv: 34_000_000, level: [80, 66], rep: [94, 64] },
  ] },
  { id: 'ESP', name: 'Spanien', coef: 1.04, cup: 'Landespokal Spanien', cupShort: 'Pokal ESP', tiers: [
    { name: 'Liga Primera', short: 'Liga Primera', size: 20, promote: 0, relegate: 0, playoff: false, euro: 3, tv: 26_000_000, level: [80, 63], rep: [93, 58] },
  ] },
  { id: 'ITA', name: 'Italien', coef: 1.0, cup: 'Landespokal Italien', cupShort: 'Pokal ITA', tiers: [
    { name: 'Lega Prima', short: 'Lega Prima', size: 20, promote: 0, relegate: 0, playoff: false, euro: 3, tv: 24_000_000, level: [78, 63], rep: [90, 58] },
  ] },
  { id: 'FRA', name: 'Frankreich', coef: 0.94, cup: 'Landespokal Frankreich', cupShort: 'Pokal FRA', tiers: [
    { name: 'Division Une', short: 'Div. Une', size: 18, promote: 0, relegate: 0, playoff: false, euro: 2, tv: 17_000_000, level: [77, 61], rep: [88, 55] },
  ] },
];

const SQUAD_TEMPLATE: Pos[] = ['TW', 'TW', 'TW', 'IV', 'IV', 'IV', 'IV', 'LV', 'LV', 'RV', 'RV', 'DM', 'DM', 'ZM', 'ZM', 'ZM', 'LM', 'RM', 'OM', 'OM', 'ST', 'ST', 'ST', 'ST'];
const STARTER_COUNT: Partial<Record<Pos, number>> = { TW: 1, IV: 2, LV: 1, RV: 1, DM: 1, ZM: 2, LM: 1, RM: 1, OM: 1, ST: 2 };

export function genAttrs(rng: Rng, pos: Pos, target: number): Attrs {
  const w = POS_WEIGHTS[pos];
  const a = {} as Attrs;
  for (const k of ATTR_KEYS) {
    const key = (w[k] ?? 0) >= 0.1;
    if (k === 'gk') a[k] = pos === 'TW' ? target + rng.normal(0, 3) : rng.range(5, 22);
    else if (pos === 'TW') a[k] = key ? target * 0.75 + rng.normal(0, 6) : target * 0.55 + rng.normal(0, 8);
    else a[k] = key ? target + rng.normal(0, 6) : target * 0.74 + rng.normal(0, 8);
  }
  // auf Zielwert justieren
  for (let it = 0; it < 3; it++) {
    const diff = target - posRating(a, pos);
    for (const k in w) a[k as AttrKey] += diff;
    for (const k of ATTR_KEYS) a[k] = clamp(a[k], 1, 99);
  }
  for (const k of ATTR_KEYS) a[k] = Math.round(a[k]);
  return a;
}

export function genPotential(rng: Rng, ovr: number, ag: number): number {
  let pot = ovr;
  if (ag <= 19) pot += rng.int(6, 26);
  else if (ag <= 21) pot += rng.int(3, 18);
  else if (ag <= 24) pot += rng.int(1, 9);
  else if (ag <= 27) pot += rng.int(0, 3);
  return Math.min(95, Math.round(pot));
}

function pickNat(rng: Rng, home: string, homeShare: number): string {
  if (rng.chance(homeShare)) return home;
  return rng.pick(FOREIGN_POOL.concat(['GER', 'ENG', 'ESP', 'ITA', 'FRA'].filter((n) => n !== home)));
}

function pickName(rng: Rng, nat: string, used: Set<string>): [string, string] {
  const fl = FIRST[nat] ?? FIRST.GER;
  const ll = LAST[nat] ?? LAST.GER;
  for (let i = 0; i < 20; i++) {
    const f = rng.pick(fl);
    const l = rng.pick(ll);
    const key = f + ' ' + l;
    if (!used.has(key)) { used.add(key); return [f, l]; }
  }
  return [rng.pick(fl), rng.pick(ll)];
}

function genAge(rng: Rng, role: 'starter' | 'depth' | 'youth'): number {
  if (role === 'youth') return rng.int(17, 20);
  if (role === 'starter') return Math.round(clamp(rng.normal(26.5, 3.2), 19, 34));
  return Math.round(clamp(rng.normal(25, 4.5), 18, 35));
}

function shortName(name: string): string {
  const parts = name.split(' ').filter((w) => !/^(FC|SV|VfB|TSV|SC|VfL|1\.|SpVgg|FSV|CD|UD|CF|SD|AC|AS|US|RC|FC|Real|Atlético|Deportivo|Racing|Sporting|Olympique|Stade|Club|En|Avant|Pro|Virtus|Unione|Atletico|Calcio|United|City|Rovers|Athletic|Town|Wanderers|Albion|County|Rangers)$/.test(w));
  const base = parts.join(' ') || name;
  return base.length > 12 ? base.slice(0, 11) + '.' : base;
}

/** Erzeugt den fiktiven Beispieldatensatz. Gleicher Seed ergibt identische Daten. */
export function generateSampleDataset(seed = 20260701, season = 2026): DatasetFile {
  const rng = new Rng(seed);
  const countries: DsCountry[] = [];
  const clubs: DsClub[] = [];
  const players: DsPlayer[] = [];
  const usedNames = new Set<string>();
  let pid = 1;
  for (const c of SAMPLE_WORLD) {
    const cities = rng.shuffle([...CITIES[c.id]]);
    const usedClubNames = new Set<string>();
    let cityIdx = 0;
    const leagues: DsLeague[] = [];
    c.tiers.forEach((t, ti) => {
      const lid = `${c.id}-${ti + 1}`;
      leagues.push({ id: lid, name: t.name, short: t.short, tier: ti + 1, promote: t.promote, relegate: t.relegate, playoff: t.playoff, euro: t.euro, tv: t.tv });
      for (let i = 0; i < t.size; i++) {
        const frac = t.size > 1 ? i / (t.size - 1) : 0;
        const level = t.level[0] + (t.level[1] - t.level[0]) * frac + rng.normal(0, 1.2);
        const rep = Math.round(t.rep[0] + (t.rep[1] - t.rep[0]) * frac);
        const city = cities[cityIdx++ % cities.length];
        let name = '';
        for (let k = 0; k < 10; k++) {
          name = rng.pick(CLUB_PATTERNS[c.id]).replace('{c}', city);
          if (!usedClubNames.has(name)) break;
        }
        if (usedClubNames.has(name)) name = `${name} ${rng.int(1900, 1925)}`;
        usedClubNames.add(name);
        const cid = `${c.id}${String(clubs.length + 1).padStart(3, '0')}`;
        const fans = Math.round((rep >= 60 ? 9000 + (rep - 60) * 2400 : 1500 + rep * 140) * c.coef / 100) * 100;
        const capacity = Math.round(clamp(fans * rng.range(0.85, 1.25), 4000, 81000) / 500) * 500;
        const balance = Math.round((rep >= 60 ? 3_000_000 + (rep - 60) * 900_000 : 300_000 + rep * 40_000) * rng.range(0.6, 1.4) / 100_000) * 100_000;
        clubs.push({ id: cid, name, short: shortName(name), city, country: c.id, league: lid, rep, colors: COLORS[rng.int(0, COLORS.length - 1)], fans, capacity, stadium: `${rng.pick(['Stadion', 'Arena', 'Sportpark', 'Kampfbahn', 'Waldstadion', 'Volksparkstadion'])} ${city}`, balance });
        // Kader
        const counts: Partial<Record<Pos, number>> = {};
        const template = [...SQUAD_TEMPLATE, rng.pick(['IV', 'ZM', 'ST', 'LM', 'RM', 'DM'] as Pos[])];
        for (const pos of template) {
          counts[pos] = (counts[pos] ?? 0) + 1;
          const isStarter = counts[pos]! <= (STARTER_COUNT[pos] ?? 0);
          const isYouth = !isStarter && rng.chance(0.22);
          const role = isStarter ? 'starter' : isYouth ? 'youth' : 'depth';
          const ag = genAge(rng, role);
          let ovr = isStarter ? level + rng.normal(0, 2.8) : isYouth ? level - rng.range(10, 20) : level - rng.range(3, 9);
          if (ag >= 33) ovr -= rng.range(0, 4);
          ovr = clamp(Math.round(ovr), 25, 92);
          const nat = pickNat(rng, c.id, ti === 0 ? 0.62 : 0.8);
          const [first, last] = pickName(rng, nat, usedNames);
          const attr = genAttrs(rng, pos, ovr);
          const realOvr = Math.round(posRating(attr, pos));
          const pot = genPotential(rng, realOvr, ag);
          const until = season + rng.int(0, 4);
          players.push({
            id: `p${pid++}`, first, last, nat, born: season - ag, pos, club: cid,
            attr, pot, contractUntil: until,
            value: modelValue(realOvr, pot, ag, until - season),
            salary: salaryDemand(realOvr, ag, rep),
          });
        }
      }
    });
    countries.push({ id: c.id, name: c.name, coef: c.coef, leagues, cup: { id: `${c.id}-P`, name: c.cup, short: c.cupShort } });
  }
  // Vereinslose Spieler
  for (let i = 0; i < 90; i++) {
    const nat = rng.pick(['GER', 'GER', 'ENG', 'ESP', 'ITA', 'FRA', ...FOREIGN_POOL]);
    const pos = rng.pick(SQUAD_TEMPLATE);
    const ag = rng.int(19, 34);
    const ovr = clamp(Math.round(rng.normal(55, 8)), 35, 74);
    const [first, last] = pickName(rng, nat, usedNames);
    const attr = genAttrs(rng, pos, ovr);
    const realOvr = Math.round(posRating(attr, pos));
    const pot = genPotential(rng, realOvr, ag);
    players.push({ id: `p${pid++}`, first, last, nat, born: season - ag, pos, club: null, attr, pot, value: modelValue(realOvr, pot, ag, 0) });
  }
  return {
    format: 'flutlicht-dataset',
    version: 1,
    info: {
      name: 'Fiktiver Beispieldatensatz Europa',
      source: 'Automatisch generiert von Flutlicht (keine realen Daten)',
      asOf: `Fiktiv, Saison ${season}/${String(season + 1).slice(2)}`,
      fictional: true,
      license: 'Frei verwendbar, da vollständig fiktiv',
      season,
      notes: 'Alle Vereine, Spieler, Orte, Werte und Verträge sind erfunden. Ähnlichkeiten mit realen Personen oder Vereinen sind zufällig.',
    },
    countries,
    clubs,
    players,
  };
}
