// Aufbau einer Spielwelt aus einem Datensatz. Der Datenstand wird beim Karrierestart eingefroren.
import type { Club, CupComp, DatasetInfo, Game, LeagueComp, Player, Pos, Attrs } from './types';
import { ATTR_KEYS } from './types';
import type { DatasetFile, DsClub, DsPlayer } from './dataset';
import { genAttrs, genPotential } from './dataset';
import { Rng, hashSeed, rngFor } from './rng';
import { clamp, modelValue, salaryDemand, overall, posRating, clampBorn, MIN_AGE } from './model';
import { autoLineup, defaultTactic } from './lineup';
import { refPrices, makeStaff, setObjective, makeSponsorOffers, news, tierOf, fillBoards, makeBoardOffers, makeNamingOffers, aiNaming, endNaming } from './economy';
import { buildSeasonSchedule } from './schedule';
import { assignRivals } from './fans';
import { ensureMarket, refreshRealty } from './invest';
import { setupIntlCups } from './intl';
import { applyChallenge } from './challenges';

export const SAVE_VERSION = 2;
/** Prämien je gewonnener Runde im nationalen Pokal und im Kontinentalpokal. */
export const CUP_PRIZES = [300_000, 500_000, 900_000, 1_600_000, 2_800_000, 4_800_000, 8_000_000];
export const INTL_PRIZES = [5_000_000, 8_000_000, 12_000_000, 18_000_000, 28_000_000];

const POS_MAP: Record<string, Pos> = {
  tw: 'TW', torwart: 'TW', goalkeeper: 'TW', gk: 'TW', keeper: 'TW',
  iv: 'IV', innenverteidiger: 'IV', 'centre-back': 'IV', 'center-back': 'IV', cb: 'IV', abwehr: 'IV', verteidiger: 'IV', defender: 'IV', defence: 'IV', defense: 'IV',
  lv: 'LV', 'linker verteidiger': 'LV', 'left-back': 'LV', lb: 'LV',
  rv: 'RV', 'rechter verteidiger': 'RV', 'right-back': 'RV', rb: 'RV',
  dm: 'DM', 'defensives mittelfeld': 'DM', 'defensive midfield': 'DM', cdm: 'DM',
  zm: 'ZM', 'zentrales mittelfeld': 'ZM', 'central midfield': 'ZM', cm: 'ZM', mittelfeld: 'ZM', midfield: 'ZM',
  lm: 'LM', 'linkes mittelfeld': 'LM', 'left midfield': 'LM', linksaußen: 'LM', 'left winger': 'LM', lw: 'LM',
  rm: 'RM', 'rechtes mittelfeld': 'RM', 'right midfield': 'RM', rechtsaußen: 'RM', 'right winger': 'RM', rw: 'RM',
  om: 'OM', 'offensives mittelfeld': 'OM', 'attacking midfield': 'OM', cam: 'OM',
  st: 'ST', mittelstürmer: 'ST', stürmer: 'ST', 'centre-forward': 'ST', 'center-forward': 'ST', 'hängende spitze': 'ST', 'second striker': 'ST', cf: 'ST', sturm: 'ST', attack: 'ST', forward: 'ST', offence: 'ST', offense: 'ST', angriff: 'ST',
};
export function mapPos(s: string): Pos | null {
  return POS_MAP[s.trim().toLowerCase()] ?? null;
}

export interface NewCareerOptions {
  name: string;
  managerName: string;
  club: string;
  active: string[];
  difficulty: 0 | 1 | 2;
  seed?: number;
  mode?: 'single' | 'online';
  extraHumans?: { club: string; name: string; uid?: string }[];
  /** Optionale Herausforderung für den ersten menschlichen Manager. */
  challenge?: string;
}

/** Leitet eine Spielstärke aus dem Marktwert ab, falls keine Attribute vorliegen. */
export function deriveOverall(value: number, ag: number): number {
  const ageF = ag <= 21 ? 1.25 : ag <= 27 ? 1 : ag === 28 ? 0.9 : ag === 29 ? 0.8 : ag === 30 ? 0.68 : ag === 31 ? 0.55 : ag === 32 ? 0.42 : ag === 33 ? 0.3 : 0.2;
  let eff = 40 + (10 * Math.log(Math.max(10_000, value) / (80_000 * ageF))) / Math.log(5.5);
  if (ag <= 21) eff -= 6; else if (ag <= 23) eff -= 3;
  return clamp(Math.round(eff), 30, 92);
}

export function buildDatasetInfo(ds: DatasetFile): DatasetInfo {
  const missing = new Set<string>();
  let noAttr = 0, noCon = 0, noVal = 0, noSal = 0, noBorn = 0, tooYoung = 0;
  const refSeason = parseInt(String(ds.info.asOf ?? '').slice(0, 4), 10) || new Date().getFullYear();
  for (const p of ds.players) {
    if (!p.attr || ATTR_KEYS.some((k) => p.attr![k] === undefined)) noAttr++;
    if (!p.contractUntil) noCon++;
    if (!p.value) noVal++;
    if (!p.salary) noSal++;
    if (!p.born && !p.age) noBorn++;
    else if ((p.age ?? (p.born ? refSeason - p.born : 99)) < MIN_AGE) tooYoung++;
  }
  const n = ds.players.length || 1;
  const pct = (x: number) => `${Math.round((x / n) * 100)} %`;
  if (noAttr) missing.add(`Spielerattribute fehlen bei ${pct(noAttr)} und werden aus Marktwert, Alter und Position abgeleitet`);
  if (noCon) missing.add(`Vertragsende fehlt bei ${pct(noCon)} und wird geschätzt`);
  if (noVal) missing.add(`Marktwert fehlt bei ${pct(noVal)} und wird nach Modell berechnet`);
  if (noSal) missing.add(`Gehälter fehlen bei ${pct(noSal)} und werden nach Modell berechnet`);
  if (tooYoung) missing.add(`${tooYoung} ${tooYoung === 1 ? 'Spieler ist' : 'Spieler sind'} laut Daten jünger als ${MIN_AGE} Jahre und ${tooYoung === 1 ? 'wird' : 'werden'} auf das Mindestalter gesetzt`);
  if (noBorn) missing.add(`Alter fehlt bei ${pct(noBorn)} und wird mit 25 Jahren angenommen`);
  if (!ds.clubs.some((c) => c.balance)) missing.add('Vereinsfinanzen sind nicht enthalten und werden geschätzt');
  const leaguesN = ds.countries.reduce((s, c) => s + c.leagues.length, 0);
  return {
    id: `ds-${hashSeed(ds.info.name, ds.info.asOf, ds.players.length)}`,
    name: ds.info.name,
    source: ds.info.source,
    asOf: ds.info.asOf,
    fictional: ds.info.fictional,
    license: ds.info.license,
    coverage: `${ds.countries.length} Länder, ${leaguesN} Ligen, ${ds.clubs.length} Vereine, ${ds.players.length} Spieler`,
    missing: [...missing],
  };
}

function makeClub(g: Game, d: DsClub, rng: Rng, tier: number, levelRep: number): Club {
  const rep = clamp(Math.round(d.rep ?? levelRep), 1, 99);
  const fans = d.fans ?? Math.round((rep >= 60 ? 9000 + (rep - 60) * 2400 : 1500 + rep * 140) / 100) * 100;
  const cap = d.capacity ?? Math.round(clamp(fans * 1.1, 4000, 81000) / 500) * 500;
  const vip = Math.round((cap * (tier === 1 ? 0.03 : tier === 2 ? 0.015 : 0.005)) / 10) * 10;
  const standing = Math.round(((cap - vip) * (tier === 1 ? 0.3 : tier === 2 ? 0.45 : 0.6)) / 100) * 100;
  const seated = cap - vip - standing;
  const club: Club = {
    id: d.id, name: d.name, short: d.short ?? d.name.slice(0, 12), city: d.city ?? '', country: d.country, league: d.league, rep,
    col: d.colors ?? ['#1f5130', '#ffffff'], fans,
    stadium: {
      name: d.stadium ?? `Stadion ${d.city ?? d.name}`, standing, seated, covered: Math.round(seated * (tier === 1 ? 0.9 : tier === 2 ? 0.6 : 0.3)), vip,
      pitch: tier === 1 ? 4 : tier === 2 ? 3 : 2, lights: tier <= 2, board: tier === 1, shop: tier === 1 ? 2 : 1, food: tier === 1 ? 2 : 1,
      parking: tier === 1 ? 2 : 1, road: tier === 1 ? 2 : tier === 2 ? 1 : 0, youthCenter: tier === 1 ? 1 : 0, trainingCenter: tier === 1 ? 1 : 0, builds: [],
    },
    fin: {
      bal: d.balance ?? Math.round((rep >= 60 ? 3_000_000 + (rep - 60) * 900_000 : 300_000 + rep * 40_000) / 100_000) * 100_000,
      loan: 0, loanRate: [0.05, 0.07, 0.09][g.difficulty], season: {}, lastSeason: {}, log: [], weeks: [],
    },
    prices: { standing: 0, seated: 0, vip: 0 },
    sponsor: null, sponsorOffers: [], boards: [], boardOffers: [],
    staff: { co: null, tw: null, physio: null, scout: null, jugend: null },
    tactic: defaultTactic(),
    lineup: { xi: new Array(11).fill(null), roles: new Array(11).fill('normal'), bench: [], captain: null, pk: null, fk: null },
    plan: { autoSubs: true, subFrom: 60, trailingFrom: 70, leadingFrom: null },
    training: { intensity: 1, focus: 'ausgewogen' },
    board: { obj: 'mittelfeld', target: 9, conf: 60, warnings: 0 },
    scouted: {}, youthIntake: [], human: false, manager: '', deduct: 0, history: [], camp: false,
    crest: d.crest,
  };
  const base = clamp(Math.round(rep / 22), 1, 5);
  for (const r of ['co', 'tw', 'physio', 'scout', 'jugend'] as const) club.staff[r] = makeStaff(rng, clamp(base + rng.int(-1, 1), 1, 5), tier);
  return club;
}

function makePlayer(g: Game, d: DsPlayer, rng: Rng, fictional: boolean, idx: number, clubRep: number): Player | null {
  const pos = mapPos(d.pos);
  if (!pos) return null;
  const born = clampBorn(d.born ?? (d.age ? g.season - d.age : g.season - 25), g.season);
  const ag = g.season - born;
  let attr: Attrs;
  let attrSrc: Player['src']['attr'];
  const complete = d.attr && ATTR_KEYS.every((k) => typeof d.attr![k] === 'number');
  if (complete) {
    attr = { ...(d.attr as Attrs) };
    attrSrc = d.derived ? 'abgeleitet' : fictional ? 'generiert' : 'daten';
  } else {
    const ovr = d.value ? deriveOverall(d.value, ag) : clamp(Math.round(40 + clubRep * 0.35 + rng.normal(0, 4)), 30, 85);
    attr = genAttrs(new Rng(hashSeed('attr', d.first, d.last, born, idx)), pos, ovr);
    if (d.attr) for (const k of ATTR_KEYS) if (typeof d.attr[k] === 'number') attr[k] = d.attr[k]!;
    attrSrc = 'abgeleitet';
  }
  for (const k of ATTR_KEYS) attr[k] = clamp(Math.round(attr[k]), 1, 99);
  const ovr = Math.round(posRating(attr, pos));
  const pot = d.pot ?? genPotential(new Rng(hashSeed('pot', d.first, d.last, born, idx)), ovr, ag);
  const until = d.contractUntil ?? (d.club ? g.season + 1 + (idx % 3) : g.season);
  const p: Player = {
    id: d.id ?? `p${g.nextId++}`, first: d.first ?? '', last: d.last, nat: d.nat ?? 'GER', born, pos, attr, pot: Math.max(pot, ovr),
    fit: 95, form: 50, mor: 65, inj: null, sus: 0, yel: 0, club: d.club, con: null, val: 0,
    src: { attr: attrSrc, val: d.value ? (fictional ? 'generiert' : 'daten') : 'modell', con: d.contractUntil ? (fictional ? 'generiert' : 'daten') : 'abgeleitet' },
    st: emptyStats(), car: { apps: 0, goals: 0, seasons: 0 },
  };
  if (d.club) p.con = { sal: d.salary ?? salaryDemand(ovr, ag, clubRep), until: Math.max(g.season, until) };
  p.val = d.value ?? modelValue(ovr, p.pot, ag, p.con ? p.con.until - g.season : 0);
  return p;
}

export function emptyStats() {
  return { apps: 0, mins: 0, goals: 0, assists: 0, yel: 0, red: 0, gradeSum: 0, gradeN: 0 };
}

export function createGame(ds: DatasetFile, opt: NewCareerOptions): Game {
  const seed = (opt.seed ?? hashSeed(opt.name, opt.managerName, Date.now())) >>> 0;
  const rng = new Rng(hashSeed(seed, 'world'));
  const g: Game = {
    v: SAVE_VERSION, id: `k${seed.toString(36)}${Math.floor(rng.next() * 1e6).toString(36)}`, name: opt.name, created: new Date().toISOString(),
    mode: opt.mode ?? 'single', data: buildDatasetInfo(ds), seed, serial: 0, cmdCount: 0, nextId: 1,
    season: ds.info.season, phase: 'pre', ev: 0, cal: [], countries: [], comps: {}, intlCup: null,
    clubs: {}, players: {}, fixtures: {}, humans: [], news: [], newsId: 0, offers: [], talks: {}, history: [], review: null,
    difficulty: opt.difficulty, lastResults: [],
  };
  // Länder und Ligen
  for (const c of ds.countries) {
    const leagues: string[] = [];
    for (const l of [...c.leagues].sort((a, b) => a.tier - b.tier)) {
      const lc: LeagueComp = {
        id: l.id, type: 'league', country: c.id, name: l.name, short: l.short ?? l.name, tier: l.tier, clubs: [], rounds: [],
        promote: l.promote ?? (l.tier > 1 ? 2 : 0), relegate: l.relegate ?? 0, playoff: !!l.playoff, euro: l.euro ?? 0,
        tv: l.tv ?? (l.tier === 1 ? 20_000_000 : l.tier === 2 ? 7_000_000 : 1_800_000),
      };
      g.comps[lc.id] = lc;
      leagues.push(lc.id);
    }
    let cup: string | null = null;
    if (c.cup) {
      const cc: CupComp = { id: c.cup.id ?? `${c.id}-P`, type: 'cup', scope: 'national', country: c.id, name: c.cup.name, short: c.cup.short ?? 'Pokal', entrants: [], rounds: [], winner: null, prize: CUP_PRIZES };
      g.comps[cc.id] = cc;
      cup = cc.id;
    }
    g.countries.push({ id: c.id, name: c.name, active: opt.active.includes(c.id), leagues, cup, coef: c.coef ?? 1 });
  }
  // Vereine
  for (const d of ds.clubs) {
    const l = g.comps[d.league] as LeagueComp | undefined;
    if (!l) continue;
    const tier = l.tier;
    const levelRep = tier === 1 ? 70 : tier === 2 ? 50 : 32;
    const club = makeClub(g, d, rng, tier, levelRep);
    g.clubs[club.id] = club;
    l.clubs.push(club.id);
  }
  // Spieler
  ds.players.forEach((d, i) => {
    if (d.club && !g.clubs[d.club]) return;
    const p = makePlayer(g, d, rng, ds.info.fictional, i, d.club ? g.clubs[d.club].rep : 50);
    if (p) g.players[p.id] = p;
  });
  // nextId hinter alle numerischen IDs setzen
  let maxId = 0;
  for (const id in g.players) { const n = parseInt(id.replace(/\D/g, ''), 10); if (n > maxId) maxId = n; }
  g.nextId = Math.max(g.nextId, maxId + 1);
  for (const id in g.clubs) {
    const c = g.clubs[id];
    c.prices = refPrices(g, c);
    autoLineup(g, c, false);
    setObjective(g, c);
    fillBoards(g, c);
    aiNaming(g, c, rngFor(g, 'naming0', c.id));
  }
  // Pokale
  for (const c of g.countries) {
    if (!c.cup) continue;
    const cup = g.comps[c.cup] as CupComp;
    cup.entrants = c.leagues.flatMap((lid) => (g.comps[lid] as LeagueComp).clubs);
  }
  assignRivals(g);
  ensureMarket(g);
  refreshRealty(g);
  setupIntlCups(g, null, null);
  setupPlayoffs(g);
  buildSeasonSchedule(g);
  // Menschliche Manager (in Online-Ligen kommen sie erst beim Beitritt dazu)
  for (const id in g.players) g.players[id].ovrStart = Math.round(overall(g.players[id]) * 10) / 10;
  if (opt.club) addHuman(g, opt.club, opt.managerName);
  if (opt.club && opt.challenge) applyChallenge(g, g.clubs[opt.club], opt.challenge);
  for (const h of opt.extraHumans ?? []) addHuman(g, h.club, h.name, h.uid);
  news(g, null, 'system', 'Willkommen bei Flutlicht', `Die Karriere „${opt.name}“ beginnt mit der Saison ${g.season}/${String(g.season + 1).slice(2)}. Datenstand ${g.data.asOf}.${g.data.fictional ? ' Alle Vereine und Spieler sind fiktiv.' : ''}`);
  return g;
}

export function addHuman(g: Game, clubId: string, name: string, uid?: string): void {
  const club = g.clubs[clubId];
  if (!club) throw new Error('Verein nicht gefunden');
  if (club.human) throw new Error('Dieser Verein wird bereits von einem Menschen geführt.');
  club.human = true;
  club.manager = name;
  club.sponsorOffers = club.sponsor ? [] : makeSponsorOffers(g, club);
  // Bandenwerbung vergibt der neue Manager selbst
  club.boards = [];
  club.boardOffers = makeBoardOffers(g, club);
  // Vor dem ersten Saisonstart vermarktet der neue Manager den Stadionnamen selbst
  if (club.naming && g.phase === 'pre') endNaming(club);
  club.namingOffers = club.naming ? [] : makeNamingOffers(g, club);
  g.humans.push({ club: clubId, name, uid, rep: 50, history: [], sacked: null });
  const l = g.comps[club.league] as LeagueComp;
  news(g, clubId, 'vorstand', 'Ihr neuer Arbeitgeber', `Der Vorstand von ${club.name} begrüßt Sie. Saisonziel in der ${l.name} ist „${objText(club)}“ (mindestens Platz ${club.board.target}). Wählen Sie vor dem Saisonstart einen Hauptsponsor.`);
}

export function objText(club: Club): string {
  const m: Record<string, string> = { meister: 'Meisterschaft', europa: 'Platz im Kontinentalpokal', oben: 'Obere Tabellenhälfte', mittelfeld: 'Gesichertes Mittelfeld', klassenerhalt: 'Klassenerhalt', aufstieg: 'Aufstieg', pokal: 'Pokalerfolg' };
  return m[club.board.obj];
}

/** Kontinentalpokal. Qualifikation über die Platzierungen der Vorsaison, in der ersten Saison über das Ansehen. */
export function setupIntlCup(g: Game, qualified: string[] | null): void {
  const tops = Object.values(g.comps).filter((c): c is LeagueComp => c.type === 'league' && c.tier === 1 && c.euro > 0);
  let entrants: string[] = [];
  if (qualified) entrants = qualified;
  else for (const l of tops) entrants.push(...[...l.clubs].sort((a, b) => g.clubs[b].rep - g.clubs[a].rep).slice(0, l.euro));
  if (entrants.length < 2) { g.intlCup = null; return; }
  const id = 'INT-K';
  const cup: CupComp = { id, type: 'cup', scope: 'intl', country: null, name: 'Kontinentalpokal', short: 'Kont.-Pokal', entrants, rounds: [], winner: null, prize: INTL_PRIZES };
  g.comps[id] = cup;
  g.intlCup = id;
}

export function setupPlayoffs(g: Game): void {
  for (const id of Object.keys(g.comps)) if ((g.comps[id] as CupComp).scope === 'playoff') delete g.comps[id];
  for (const l of Object.values(g.comps)) {
    if (l.type !== 'league' || !l.playoff) continue;
    const lower = Object.values(g.comps).find((x): x is LeagueComp => x.type === 'league' && x.country === l.country && x.tier === l.tier + 1);
    if (!lower || !l.relegate || !lower.promote) continue;
    const cup: CupComp = { id: `${l.id}-REL`, type: 'cup', scope: 'playoff', country: l.country, name: `Relegation ${l.short} und ${lower.short}`, short: 'Relegation', entrants: [], rounds: [], winner: null, prize: [0] };
    g.comps[cup.id] = cup;
  }
}

export function clubTier(g: Game, c: Club): number { return tierOf(g, c); }
export function squadStrength(g: Game, clubId: string): number {
  const ps = Object.values(g.players).filter((p) => p.club === clubId).map(overall).sort((a, b) => b - a).slice(0, 14);
  return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0;
}
