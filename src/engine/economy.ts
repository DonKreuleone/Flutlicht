// Finanzen, Zuschauer, Stadion, Sponsoren, Mitarbeiter und Vorstand.
import type { BoardDeal, BuildKind, Deposit, TransferLogEntry, Club, Construction, FinCat, Fixture, Game, LeagueComp, NamingDeal, NewsCat, ObjectiveKey, Sponsor, Staff, StaffRole } from './types';
import { Rng, rngFor, hashStr } from './rng';
import { clamp, roundMoney, fmtMoney, MATCH_BONUS } from './model';
import { SPONSORS, STAFF_FIRST, LAST, BOARD_SPONSORS, BOARD_COLORS, GLOBAL_SPONSORS, NAMING_SPONSORS, ARENA_STYLES } from './names';
import { table } from './schedule';
import { squad, loanedOut } from './lineup';
import { isDerby, moodFactor } from './fans';

// ---------- Buchungen ----------
const acc = new Map<string, { inc: number; exp: number }>();
export function resetAcc(): void { acc.clear(); }
export function getAcc(id: string) { return acc.get(id) ?? { inc: 0, exp: 0 }; }

export function book(g: Game, club: Club, cat: FinCat, amt: number, text?: string): void {
  amt = Math.round(amt);
  if (!amt) return;
  club.fin.bal += amt;
  club.fin.season[cat] = (club.fin.season[cat] ?? 0) + amt;
  const a = acc.get(club.id) ?? { inc: 0, exp: 0 };
  if (amt > 0) a.inc += amt; else a.exp -= amt;
  acc.set(club.id, a);
  if (club.human) {
    club.fin.log.push({ s: g.serial, label: eventLabel(g), cat, amt, text });
    if (club.fin.log.length > 150) club.fin.log.splice(0, club.fin.log.length - 150);
  }
}

export function eventLabel(g: Game): string {
  if (g.phase === 'pre') return `Vorbereitung ${g.season}/${String(g.season + 1).slice(2)}`;
  if (g.phase === 'end') return `Saisonende ${g.season}/${String(g.season + 1).slice(2)}`;
  return g.cal[g.ev]?.label ?? '';
}

export const CAT_NAMES: Record<FinCat, string> = {
  zuschauer: 'Zuschauereinnahmen', tv: 'Fernsehgelder', sponsor: 'Sponsoring', werbung: 'Bandenwerbung', erlebnis: 'Hotel, Museum und Führungen', fanartikel: 'Fanartikel', gastro: 'Gastronomie und Parken',
  praemien: 'Prämien und Preisgelder', namensrecht: 'Namensrechte Stadion', transfer_ein: 'Transfererlöse', zinsertrag: 'Zinserträge', anlagen: 'Geldanlagen und Toto', schummel: 'Schummelmodus',
  gehalt_spieler: 'Spielergehälter', gehalt_stab: 'Gehälter Mitarbeiter', unterhalt: 'Stadionunterhalt', bau: 'Baumaßnahmen',
  transfer_aus: 'Ablösesummen', zinsen: 'Zinsen', jugend: 'Jugendarbeit', trainingslager: 'Trainingslager', abfindung: 'Abfindungen',
  scouting: 'Scouting', sonstiges: 'Sonstiges',
};

export function news(g: Game, club: string | null, cat: NewsCat, title: string, text: string): void {
  if (club && !g.clubs[club]?.human) return;
  g.news.push({ id: ++g.newsId, serial: g.serial, label: eventLabel(g), club, cat, title, text });
  if (g.news.length > 250) g.news.splice(0, g.news.length - 250);
}

// ---------- Liga- und Ländergrößen ----------
export function tierOf(g: Game, club: Club): number {
  const l = g.comps[club.league] as LeagueComp | undefined;
  return l?.tier ?? 1;
}
export function coefOf(g: Game, club: Club): number {
  return g.countries.find((c) => c.id === club.country)?.coef ?? 1;
}
export function seasonEvents(g: Game): number {
  return Math.max(30, g.cal.length || 46);
}

// ---------- Zuschauer ----------
export function refPrices(g: Game, club: Club) {
  const t = tierOf(g, club);
  const f = (t === 1 ? 1 : t === 2 ? 0.7 : 0.45) * coefOf(g, club);
  return { standing: Math.round(16 * f), seated: Math.round(42 * f), vip: Math.round(160 * f) };
}

export function capacity(club: Club): number {
  const s = club.stadium;
  return s.standing + s.seated + s.vip;
}

export function attendance(g: Game, club: Club, opp: Club, f: Fixture, rng: Rng) {
  const s = club.stadium;
  let success = 0.5;
  const comp = g.comps[f.comp];
  if (comp.type === 'league') {
    const t = table(g, club.league);
    const pos = t.findIndex((r) => r.club === club.id);
    if (t[pos]?.p) success = 1 - pos / Math.max(1, t.length - 1);
    const form = t[pos]?.form ?? [];
    success += form.filter((x) => x === 'S').length * 0.04 - form.filter((x) => x === 'N').length * 0.03;
  } else success = 0.7;
  const oppF = 0.85 + opp.rep / 260;
  const comfort = 1 + 0.02 * (s.pitch - 1) + (s.lights ? 0.03 : 0) + (s.board ? 0.02 : 0) + 0.05 * s.road + 0.02 * s.parking;
  const cupF = comp.type === 'cup' ? 1.1 + 0.05 * f.round : 1;
  const diffF = [1.05, 1, 0.95][g.difficulty];
  const D = club.fans * (0.55 + 0.55 * clamp(success, 0, 1.2)) * oppF * comfort * cupF * diffF * moodFactor(club) * (isDerby(g, f) ? 1.15 : 1) * rng.range(0.94, 1.06);
  return gateSplit(g, club, D, club.prices);
}

/** Verteilt eine Nachfrage auf Steh-, Sitz- und VIP-Plätze bei gegebenen Preisen. */
export function gateSplit(g: Game, club: Club, D: number, prices: { standing: number; seated: number; vip: number }) {
  const s = club.stadium;
  const ref = refPrices(g, club);
  const pf = (price: number, r: number) => clamp(Math.pow(Math.max(1, price) / r, -1.3), 0.12, 1.8);
  const coveredShare = s.seated ? s.covered / s.seated : 0;
  const standing = Math.round(Math.min(s.standing, D * 0.42 * pf(prices.standing, ref.standing)));
  const seated = Math.round(Math.min(s.seated, D * 0.6 * pf(prices.seated, ref.seated) * (0.9 + 0.2 * coveredShare)));
  const vip = Math.round(Math.min(s.vip, D * 0.025 * pf(prices.vip, ref.vip) * (club.rep / 55)));
  const total = standing + seated + vip;
  const income = standing * prices.standing + seated * prices.seated + vip * prices.vip;
  return { total, standing, seated, vip, income };
}

/**
 * Erwartete Zuschauer und Einnahmen eines Ligaheimspiels bei bestimmten Preisen.
 * Gegner 'schnitt' ist ein durchschnittlicher Ligagegner, 'top' der namhafteste, 'klein' der schwächste.
 */
export function gateForecast(g: Game, club: Club, prices: { standing: number; seated: number; vip: number }, opp: 'schnitt' | 'top' | 'klein' = 'schnitt') {
  const s = club.stadium;
  const l = g.comps[club.league] as LeagueComp | undefined;
  const reps = (l?.clubs ?? []).filter((id) => id !== club.id).map((id) => g.clubs[id]?.rep ?? 50);
  const oppRep = !reps.length ? 50 : opp === 'top' ? Math.max(...reps) : opp === 'klein' ? Math.min(...reps) : reps.reduce((a, b) => a + b, 0) / reps.length;
  let success = 0.5;
  if (l) {
    const t = table(g, club.league);
    const pos = t.findIndex((r) => r.club === club.id);
    if (t[pos]?.p) success = 1 - pos / Math.max(1, t.length - 1);
  }
  const comfort = 1 + 0.02 * (s.pitch - 1) + (s.lights ? 0.03 : 0) + (s.board ? 0.02 : 0) + 0.05 * s.road + 0.02 * s.parking;
  const D = club.fans * (0.55 + 0.55 * clamp(success, 0, 1.2)) * (0.85 + oppRep / 260) * comfort * [1.05, 1, 0.95][g.difficulty];
  return gateSplit(g, club, D, prices);
}

// ---------- Stadionausbau ----------
export const MAX_CAPACITY = 150_000;
export const MAX_VIP = 6_000;
export interface BuildDef {
  name: string; desc: string; weeks: number;
  /** Wählbare Mengen (Plätze) für Tribünen, Dach und Logen. */
  amounts?: number[];
  unit?: string;
  cost: (c: Club, amt?: number) => number;
  can: (c: Club, amt?: number) => string | null;
  apply: (c: Club, amt?: number) => void;
  weeksFor?: (amt: number) => number;
}
const lvlCan = (get: (c: Club) => number, max: number) => (c: Club) => (get(c) >= max ? 'Höchste Ausbaustufe erreicht.' : null);
const capCan = (c: Club, amt = 2000) => (capacity(c) + amt > MAX_CAPACITY ? `Höchstens ${MAX_CAPACITY.toLocaleString('de-DE')} Plätze möglich, frei sind noch ${Math.max(0, MAX_CAPACITY - capacity(c)).toLocaleString('de-DE')}.` : null);
/** Mengenrabatt für große Bauabschnitte. */
const bulk = (amt: number) => (amt >= 20_000 ? 0.85 : amt >= 10_000 ? 0.9 : amt >= 5_000 ? 0.95 : 1);
const seatWeeks = (base: number) => (amt: number) => Math.round(base + Math.max(0, amt / 2000 - 1) * 0.9);
export const BUILDS: Record<BuildKind, BuildDef> = {
  steh: { name: 'Stehplätze', desc: 'Günstige Plätze für treue Fans.', weeks: 6, amounts: [2000, 5000, 10000, 20000], unit: 'Plätze', weeksFor: seatWeeks(6), cost: (_c, amt = 2000) => roundMoney(600 * amt * bulk(amt)), can: capCan, apply: (c, amt = 2000) => { c.stadium.standing += amt; } },
  sitz: { name: 'Sitzplätze', desc: 'Höhere Ticketpreise möglich.', weeks: 8, amounts: [2000, 5000, 10000, 20000], unit: 'Plätze', weeksFor: seatWeeks(8), cost: (_c, amt = 2000) => roundMoney(1500 * amt * bulk(amt)), can: capCan, apply: (c, amt = 2000) => { c.stadium.seated += amt; } },
  dach: { name: 'Überdachung', desc: 'Mehr Komfort, mehr Nachfrage nach Sitzplätzen.', weeks: 6, amounts: [2000, 5000, 10000, 20000], unit: 'Plätze', weeksFor: seatWeeks(6), cost: (_c, amt = 2000) => roundMoney(1000 * amt * bulk(amt)), can: (c, amt = 2000) => (c.stadium.seated - c.stadium.covered < amt ? (c.stadium.seated - c.stadium.covered <= 0 ? 'Alle Sitzplätze sind bereits überdacht.' : `Nur noch ${(c.stadium.seated - c.stadium.covered).toLocaleString('de-DE')} Sitzplätze ohne Dach.`) : null), apply: (c, amt = 2000) => { c.stadium.covered = Math.min(c.stadium.seated, c.stadium.covered + amt); } },
  vip: { name: 'VIP-Plätze in Logen', desc: 'Teure Plätze für Geschäftskunden.', weeks: 8, amounts: [200, 500, 1000, 2000], unit: 'Plätze', weeksFor: (amt) => Math.round(8 + Math.max(0, amt / 200 - 1) * 0.6), cost: (_c, amt = 200) => roundMoney(12_500 * amt * bulk(amt * 10)), can: (c, amt = 200) => (c.stadium.vip + amt > MAX_VIP ? `Höchstens ${MAX_VIP.toLocaleString('de-DE')} VIP-Plätze möglich.` : capCan(c, amt)), apply: (c, amt = 200) => { c.stadium.vip += amt; } },
  rasen: { name: 'Rasen verbessern', desc: 'Besserer Platz, zufriedenere Zuschauer.', weeks: 3, cost: (c) => 300_000 * (c.stadium.pitch + 1), can: lvlCan((c) => c.stadium.pitch, 5), apply: (c) => { c.stadium.pitch++; } },
  flutlicht: { name: 'Flutlichtanlage', desc: 'Abendspiele mit Atmosphäre.', weeks: 4, cost: () => 1_500_000, can: (c) => (c.stadium.lights ? 'Bereits vorhanden.' : null), apply: (c) => { c.stadium.lights = true; } },
  anzeige: { name: 'Anzeigetafel', desc: 'Mehr Komfort für Zuschauer.', weeks: 3, cost: () => 800_000, can: (c) => (c.stadium.board ? 'Bereits vorhanden.' : null), apply: (c) => { c.stadium.board = true; } },
  fanshop: { name: 'Fanshop ausbauen', desc: 'Mehr Einnahmen aus Fanartikeln.', weeks: 3, cost: (c) => 500_000 * (c.stadium.shop + 1), can: lvlCan((c) => c.stadium.shop, 3), apply: (c) => { c.stadium.shop++; } },
  gastro: { name: 'Gastronomie ausbauen', desc: 'Imbiss, Restaurant, Vereinsheim mit Biergarten.', weeks: 3, cost: (c) => 400_000 * (c.stadium.food + 1), can: lvlCan((c) => c.stadium.food, 3), apply: (c) => { c.stadium.food++; } },
  parken: { name: 'Parkplätze ausbauen', desc: 'Einnahmen und bessere Erreichbarkeit.', weeks: 4, cost: (c) => 600_000 * (c.stadium.parking + 1), can: lvlCan((c) => c.stadium.parking, 3), apply: (c) => { c.stadium.parking++; } },
  strasse: { name: 'Verkehrsanbindung verbessern', desc: 'Von der Landstraße über die Bundesstraße zur Autobahn mit eigener Ausfahrt.', weeks: 10, cost: (c) => 2_000_000 * (c.stadium.road + 1), can: lvlCan((c) => c.stadium.road, 2), apply: (c) => { c.stadium.road++; } },
  jugendzentrum: { name: 'Jugendzentrum ausbauen', desc: 'Bessere Talente aus der eigenen Jugend. Stufe 3 ist ein Nachwuchsleistungszentrum mit Internat.', weeks: 10, cost: (c) => 1_500_000 * (c.stadium.youthCenter + 1), can: lvlCan((c) => c.stadium.youthCenter, 3), apply: (c) => { c.stadium.youthCenter++; } },
  trainingszentrum: { name: 'Trainingszentrum ausbauen', desc: 'Schnellere Entwicklung der Spieler.', weeks: 10, cost: (c) => 2_000_000 * (c.stadium.trainingCenter + 1), can: lvlCan((c) => c.stadium.trainingCenter, 3), apply: (c) => { c.stadium.trainingCenter++; } },
  hotel: { name: 'Vereinshotel', desc: 'Hotel am Stadion mit Übernachtungen für Fans und Gäste. Bringt jede Woche Einnahmen.', weeks: 26, cost: (c) => 9_000_000 * ((c.stadium.hotel ?? 0) + 1), can: lvlCan((c) => c.stadium.hotel ?? 0, 2), apply: (c) => { c.stadium.hotel = (c.stadium.hotel ?? 0) + 1; } },
  museum: { name: 'Vereinsmuseum mit Stadionführungen', desc: 'Zieht Besucher an, bringt Einnahmen und neue Fans.', weeks: 16, cost: (c) => 3_000_000 * ((c.stadium.museum ?? 0) + 1), can: lvlCan((c) => c.stadium.museum ?? 0, 2), apply: (c) => { c.stadium.museum = (c.stadium.museum ?? 0) + 1; } },
  reha: { name: 'Reha- und Fitnesszentrum', desc: 'Verletzte Spieler werden schneller wieder fit.', weeks: 14, cost: (c) => 4_000_000 * ((c.stadium.reha ?? 0) + 1), can: lvlCan((c) => c.stadium.reha ?? 0, 2), apply: (c) => { c.stadium.reha = (c.stadium.reha ?? 0) + 1; } },
};
export const ROAD_NAMES = ['Landstraße', 'Bundesstraße', 'Autobahn'];

/** Name einer Baumaßnahme mit Menge, z. B. „5.000 Sitzplätze“. */
export function buildLabel(kind: BuildKind, amt?: number): string {
  const b = BUILDS[kind];
  return b.amounts ? `${(amt ?? b.amounts[0]).toLocaleString('de-DE')} ${b.name}` : b.name;
}

export function startBuild(g: Game, club: Club, kind: BuildKind, amount?: number): string | null {
  const b = BUILDS[kind];
  if (!b) return 'Unbekannte Baumaßnahme.';
  const amt = b.amounts ? (amount && b.amounts.includes(amount) ? amount : b.amounts[0]) : undefined;
  if (club.stadium.builds.some((x) => x.kind === kind)) return 'Diese Maßnahme läuft bereits.';
  if (club.stadium.builds.length >= 4) return 'Es laufen bereits vier Baustellen.';
  // Bereits laufende Platzerweiterungen zählen bei der Obergrenze mit
  const pending = club.stadium.builds.reduce((s, x) => s + (x.kind === 'steh' || x.kind === 'sitz' || x.kind === 'vip' ? x.amt ?? 0 : 0), 0);
  if ((kind === 'steh' || kind === 'sitz' || kind === 'vip') && capacity(club) + pending + (amt ?? 0) > MAX_CAPACITY) return `Mit den laufenden Bauarbeiten wäre die Obergrenze von ${MAX_CAPACITY.toLocaleString('de-DE')} Plätzen überschritten.`;
  const can = b.can(club, amt);
  if (can) return can;
  const cost = b.cost(club, amt);
  if (club.fin.bal - cost < -loanLimit(club) * 0.25) return `Nicht genug Geld. Benötigt werden ${fmtMoney(cost)}.`;
  const weeks = amt && b.weeksFor ? b.weeksFor(amt) : b.weeks;
  const label = buildLabel(kind, amt);
  book(g, club, 'bau', -cost, label);
  club.stadium.builds.push({ kind, left: weeks, total: weeks, cost, amt });
  news(g, club.id, 'verein', 'Bauarbeiten begonnen', `${label} ${b.amounts ? 'werden' : 'wird'} gebaut. Fertigstellung in etwa ${weeks} Wochen.`);
  return null;
}

/** Trinkgeld für die Bauarbeiter: halbiert die Restbauzeit, höchstens zweimal je Baustelle. */
export const MAX_TIPS = 2;
export function tipCost(b: Construction): number {
  return roundMoney(Math.max(50_000, b.cost * (0.15 + 0.1 * (b.tips ?? 0))));
}
export function tipBuild(g: Game, club: Club, kind: BuildKind): string | null {
  const b = club.stadium.builds.find((x) => x.kind === kind);
  if (!b) return 'Diese Baustelle gibt es nicht.';
  if ((b.tips ?? 0) >= MAX_TIPS) return 'Schneller geht es nicht mehr, die Bauarbeiter arbeiten schon rund um die Uhr.';
  if (b.left <= 1) return 'Die Baustelle ist ohnehin in der nächsten Woche fertig.';
  const cost = tipCost(b);
  if (club.fin.bal - cost < -loanLimit(club) * 0.25) return `Nicht genug Geld. Benötigt werden ${fmtMoney(cost)}.`;
  const before = b.left;
  b.left = Math.max(1, Math.floor(b.left / 2));
  b.tips = (b.tips ?? 0) + 1;
  book(g, club, 'bau', -cost, `Trinkgeld Bauarbeiter, ${buildLabel(b.kind, b.amt)}`);
  news(g, club.id, 'verein', 'Bauarbeiter legen einen Zahn zu', `Dank ${fmtMoney(cost)} Trinkgeld wird ${buildLabel(b.kind, b.amt)} schon in ${b.left} statt ${before} Wochen fertig.`);
  return null;
}

export function progressBuilds(g: Game, club: Club): void {
  for (const b of [...club.stadium.builds]) {
    b.left--;
    if (b.left <= 0) {
      BUILDS[b.kind].apply(club, b.amt);
      club.stadium.builds = club.stadium.builds.filter((x) => x !== b);
      news(g, club.id, 'verein', 'Bau fertiggestellt', `${buildLabel(b.kind, b.amt)} ${BUILDS[b.kind].amounts ? 'sind' : 'ist'} fertig.`);
    }
  }
}

// ---------- Bank ----------
export function loanLimit(club: Club): number {
  return Math.max(1_000_000, roundMoney(club.rep * 150_000));
}

// ---------- Sponsoren ----------
export function sponsorBase(g: Game, club: Club): number {
  const t = tierOf(g, club);
  const tf = t === 1 ? 1 : t === 2 ? 0.5 : 0.22;
  return 2500 * club.rep * club.rep * tf * coefOf(g, club) * [1.1, 1, 0.88][g.difficulty];
}

export function makeSponsorOffers(g: Game, club: Club): Sponsor[] {
  const rng = rngFor(g, 'spons', club.id, g.season);
  const base = sponsorBase(g, club);
  const names = rng.shuffle([...SPONSORS]);
  return [
    { name: names[0], perSeason: roundMoney(base * rng.range(1.0, 1.08)), winBonus: 0, goalBonus: 0, years: 1, until: g.season },
    { name: names[1], perSeason: roundMoney(base * rng.range(0.72, 0.82)), winBonus: roundMoney(base / 34), goalBonus: 0, years: 2, until: g.season + 1 },
    { name: names[2], perSeason: roundMoney(base * rng.range(0.6, 0.7)), winBonus: roundMoney(base / 40), goalBonus: roundMoney(base / 120), years: 3, until: g.season + 2 },
    ...globalOffers(g, club, rng, base),
  ];
}

/** Weltkonzerne interessieren sich nur für Vereine mit großem Namen. Sie zahlen deutlich mehr, kündigen aber beim Abstieg. */
export function globalOffers(g: Game, club: Club, rng: Rng, base: number): Sponsor[] {
  if (club.rep < 62 || tierOf(g, club) > 1) return [];
  const n = club.rep >= 80 ? 2 : 1;
  const names = rng.shuffle([...GLOBAL_SPONSORS]);
  const f = 1.5 + (club.rep - 62) / 40;
  return names.slice(0, n).map((name, i) => ({ name, perSeason: roundMoney(base * f * rng.range(0.95, 1.1)), winBonus: roundMoney((base * f) / 30), goalBonus: 0, years: 3 + i, until: g.season + 2 + i, global: true }));
}

// ---------- Bandenwerbung ----------
/** Anzahl der Werbeflächen an den Banden. Größere Stadien haben mehr Platz. */
export function boardSlots(club: Club): number {
  return Math.min(16, 4 + Math.floor(capacity(club) / 8000));
}
/** Richtwert für eine Werbefläche pro Saison. */
export function boardValue(g: Game, club: Club): number {
  return sponsorBase(g, club) * 0.05 * (0.7 + 0.3 * Math.min(1, capacity(club) / 60_000));
}
export function makeBoardOffers(g: Game, club: Club, n = 6): BoardDeal[] {
  const rng = rngFor(g, 'board', club.id, g.season, g.ev, (club.boards ?? []).length);
  const taken = new Set((club.boards ?? []).map((b) => b.name));
  const names = rng.shuffle(BOARD_SPONSORS.filter((x) => !taken.has(x)));
  const base = boardValue(g, club);
  return names.slice(0, n).map((name, i) => {
    const years = 1 + (i % 3);
    const per = base * rng.range(0.8, 1.2) * (years === 1 ? 1.08 : years === 2 ? 1 : 0.93);
    return { name, perSeason: Math.max(10_000, roundMoney(per)), years, until: g.season + years - 1, col: BOARD_COLORS[hashStr(name) % BOARD_COLORS.length], at: g.serial - 3 };
  }).sort((a, b) => b.perSeason - a.perSeason);
}
/** Belegt freie Werbeflächen mit den besten Angeboten. Gibt die Zahl der neuen Verträge zurück. */
export function fillBoards(g: Game, club: Club): number {
  club.boards = club.boards ?? [];
  let offers = club.boardOffers && club.boardOffers.length ? club.boardOffers : makeBoardOffers(g, club, 16);
  let n = 0;
  while (club.boards.length < boardSlots(club) && offers.length) {
    const o = offers.shift()!;
    club.boards.push({ ...o, until: g.season + o.years - 1 });
    n++;
    if (!offers.length && club.boards.length < boardSlots(club)) offers = makeBoardOffers(g, club, 16);
  }
  club.boardOffers = offers;
  return n;
}

/** Ein einzelnes neues Angebot für eine freie Werbefläche, das im Lauf der Saison eingeht. */
export function newBoardOffer(g: Game, club: Club, k = 0): BoardDeal | null {
  const rng = rngFor(g, 'boardweek', club.id, g.season, g.ev, k);
  const taken = new Set([...(club.boards ?? []), ...(club.boardOffers ?? [])].map((b) => b.name));
  let names = BOARD_SPONSORS.filter((x) => !taken.has(x));
  if (!names.length) {
    // Liste erschöpft: neue erfundene Firmen aus Branche und Familienname
    const kinds = ['Autohaus', 'Bäckerei', 'Elektro', 'Getränke', 'Spedition', 'Optik', 'Bauunternehmen', 'Reisebüro', 'Möbelhaus', 'Gärtnerei', 'Metzgerei', 'Sanitär'];
    const fam = ['Brenner', 'Holt', 'Kessler', 'Lorenz', 'Martens', 'Nolte', 'Rieger', 'Seidel', 'Thalmann', 'Voss', 'Wendt', 'Ziegler'];
    names = kinds.flatMap((a) => fam.map((b) => `${a} ${b}`)).filter((x) => !taken.has(x));
    if (!names.length) return null;
  }
  const name = rng.pick(names);
  const years = rng.int(1, 3);
  // Gelegentlich ein besonders lukratives Angebot
  const hot = rng.chance(0.15);
  const per = boardValue(g, club) * rng.range(0.85, 1.2) * (hot ? 1.45 : 1) * (years === 1 ? 1.08 : years === 2 ? 1 : 0.93);
  return { name, perSeason: Math.max(10_000, roundMoney(per)), years, until: g.season + years - 1, col: BOARD_COLORS[hashStr(name) % BOARD_COLORS.length], at: g.serial };
}

// ---------- Namensrechte am Stadion ----------
/** Richtwert für die Namensrechte pro Saison. Hängt vom Sponsorwert und von der Stadiongröße ab. */
export function namingValue(g: Game, club: Club): number {
  const capF = Math.pow(clamp(capacity(club) / 60_000, 0.3, 2.5), 0.7);
  return sponsorBase(g, club) * 0.55 * capF;
}
export function arenaName(sponsor: string, style: number): string {
  const brand = sponsor.split(' ')[0];
  return ARENA_STYLES[style % ARENA_STYLES.length].replace('{b}', brand);
}
export function makeNamingOffers(g: Game, club: Club, n = 3, salt = 0): NamingDeal[] {
  const rng = rngFor(g, 'naming', club.id, g.season, g.ev, salt);
  const names = rng.shuffle([...NAMING_SPONSORS]);
  const base = namingValue(g, club);
  return names.slice(0, n).map((sponsor, i) => {
    const years = [3, 5, 8, 10, 4, 6][(i + rng.int(0, 5)) % 6];
    const per = base * rng.range(0.85, 1.15) * (1.12 - 0.025 * years);
    return { sponsor, arena: arenaName(sponsor, rng.int(0, 99)), perSeason: Math.max(50_000, roundMoney(per)), years, until: g.season + years - 1, col: BOARD_COLORS[hashStr(sponsor) % BOARD_COLORS.length], at: g.serial };
  }).sort((a, b) => b.perSeason - a.perSeason);
}
/** Schließt einen Namensrechte-Vertrag ab und benennt das Stadion um. */
export function signNaming(g: Game, club: Club, d: NamingDeal): void {
  const st = club.stadium;
  st.baseName = st.baseName ?? st.name;
  club.naming = { ...d, until: g.season + d.years - 1 };
  st.name = d.arena;
  club.namingOffers = [];
}
/** KI-Vereine mit größeren Stadien verkaufen die Namensrechte häufig. */
export function aiNaming(g: Game, club: Club, rng: Rng): void {
  if (club.naming || club.human || capacity(club) < 15_000 || !rng.chance(0.45)) return;
  const o = makeNamingOffers(g, club, 2)[0];
  if (o) signNaming(g, club, o);
}
/** Beendet einen Namensrechte-Vertrag und stellt den alten Namen wieder her. */
export function endNaming(club: Club): void {
  if (club.stadium.baseName) club.stadium.name = club.stadium.baseName;
  delete club.stadium.baseName;
  club.naming = null;
}

// ---------- Mitarbeiter ----------
export const STAFF_NAMES: Record<StaffRole, string> = { co: 'Co-Trainer', tw: 'Torwarttrainer', physio: 'Medizinische Abteilung', scout: 'Chefscout', jugend: 'Jugendtrainer' };
export const STAFF_HELP: Record<StaffRole, string> = {
  co: 'Verbessert die Wirkung des Trainings auf alle Feldspieler.',
  tw: 'Verbessert die Entwicklung der Torhüter.',
  physio: 'Verkürzt Verletzungen, senkt das Verletzungsrisiko und beschleunigt die Erholung.',
  scout: 'Schätzt fremde Spieler genauer ein und ermöglicht mehr Beobachtungen pro Woche.',
  jugend: 'Bringt bessere Talente in die eigene Jugend.',
};
export function staffSalary(lvl: number, tier: number): number {
  return roundMoney([0, 50_000, 100_000, 190_000, 340_000, 600_000][lvl] * (tier === 1 ? 1 : tier === 2 ? 0.6 : 0.35));
}
export function makeStaff(rng: Rng, lvl: number, tier: number): Staff {
  return { name: `${rng.pick(STAFF_FIRST)} ${rng.pick(LAST.GER)}`, lvl, sal: staffSalary(lvl, tier) };
}
export function staffLvl(club: Club, role: StaffRole): number {
  return club.staff[role]?.lvl ?? 0;
}
export function makeStaffOffers(g: Game, club: Club, role: StaffRole): Staff[] {
  const rng = rngFor(g, 'staffoffer', club.id, role, g.cmdCount);
  const t = tierOf(g, club);
  const lv = [1, 2, 3, 4, 5];
  return rng.shuffle(lv).slice(0, 3).sort((a, b) => a - b).map((l) => makeStaff(rng, l, t));
}

// ---------- Vorstand ----------
export const OBJ_NAMES: Record<ObjectiveKey, string> = {
  meister: 'Meisterschaft', europa: 'Platz im Kontinentalpokal', oben: 'Obere Tabellenhälfte', mittelfeld: 'Gesichertes Mittelfeld',
  klassenerhalt: 'Klassenerhalt', aufstieg: 'Aufstieg', pokal: 'Pokalerfolg',
};

export function setObjective(g: Game, club: Club): void {
  const l = g.comps[club.league] as LeagueComp;
  const n = l.clubs.length;
  const rank = [...l.clubs].sort((a, b) => g.clubs[b].rep - g.clubs[a].rep).indexOf(club.id) + 1;
  let obj: ObjectiveKey; let target: number;
  const safe = n - l.relegate - (l.playoff && l.relegate ? 1 : 0);
  if (l.tier > 1 && l.promote > 0 && rank <= l.promote + 1) { obj = 'aufstieg'; target = l.promote + (l.playoff ? 1 : 0); }
  else if (l.tier === 1 && rank <= 2) { obj = 'meister'; target = Math.max(2, rank); }
  else if (l.euro > 0 && rank <= l.euro + 1) { obj = 'europa'; target = l.euro; }
  else if (rank <= Math.ceil(n / 2)) { obj = 'oben'; target = Math.ceil(n / 2); }
  else if (rank <= Math.ceil(n * 0.7)) { obj = 'mittelfeld'; target = Math.ceil(n * 0.72); }
  else { obj = 'klassenerhalt'; target = l.relegate ? safe : n; }
  club.board.obj = obj;
  club.board.target = Math.min(n, target);
}

export function boardAfterMatch(g: Game, club: Club, opp: Club, gf: number, ga: number, home: boolean): void {
  const pts = gf > ga ? 3 : gf === ga ? 1 : 0;
  const exp = clamp(1.35 + (club.rep - opp.rep) / 40 + (home ? 0.3 : -0.2), 0.3, 2.6);
  const strict = [0.8, 1, 1.25][g.difficulty];
  club.board.conf = clamp(club.board.conf + (pts - exp) * 2.2 * (pts < exp ? strict : 1), 0, 100);
}

export function salariesTotal(g: Game, club: Club): number {
  let s = 0;
  for (const p of squad(g, club.id)) if (p.con) s += p.loan ? p.con.sal * p.loan.share : p.con.sal;
  for (const p of loanedOut(g, club.id)) if (p.con) s += p.con.sal * (1 - p.loan!.share);
  return s;
}

export function staffTotal(club: Club): number {
  let s = 0;
  for (const r in club.staff) s += club.staff[r as StaffRole]?.sal ?? 0;
  return s;
}

export function upkeep(club: Club): number {
  const s = club.stadium;
  return capacity(club) * 5 + s.vip * 30 + (s.lights ? 60_000 : 0) + (s.shop + s.food + s.parking) * 40_000 + (s.youthCenter + s.trainingCenter) * 120_000 + ((s.hotel ?? 0) * 250_000) + ((s.museum ?? 0) * 80_000) + ((s.reha ?? 0) * 150_000);
}

export function youthFunding(g: Game, club: Club): number {
  const t = tierOf(g, club);
  return (t === 1 ? 400_000 : t === 2 ? 180_000 : 70_000) * (1 + 0.3 * club.stadium.youthCenter) * YOUTH_BUDGET_F[club.youthBudget ?? 0];
}
export const YOUTH_BUDGET_F = [1, 2.2, 4];
export const YOUTH_BUDGET_NAMES = ['Normal', 'Erhöht', 'Maximal'];
/** Qualität der Nachwuchsausbildung von 0 bis 1 aus Jugendzentrum, Jugendtrainer und Förderung. */
export function youthQuality(club: Club): number {
  return (club.stadium.youthCenter / 3) * 0.4 + (staffLvl(club, 'jugend') / 5) * 0.35 + ((club.youthBudget ?? 0) / 2) * 0.25;
}
/** Wahrscheinlichkeit pro Saison für ein Ausnahmetalent. */
export function prodigyChance(club: Club): number {
  const q = youthQuality(club);
  return 0.015 + 0.3 * q * q;
}

/** Erwartete Bilanz einer Saison für Budgetanzeigen und KI-Entscheidungen. */
export function budgetForecast(g: Game, club: Club) {
  const l = g.comps[club.league] as LeagueComp;
  const homeGames = Math.max(1, (l.clubs.length - 1));
  const avgAtt = Math.min(capacity(club), club.fans * 0.85);
  const ticket = avgAtt * (club.prices.standing * 0.35 + club.prices.seated * 0.6) * homeGames;
  const st = club.stadium;
  const boards = ((club.boards ?? []).reduce((s, b) => s + b.perSeason, 0) || boardSlots(club) * boardValue(g, club) * 0.8) + (club.naming?.perSeason ?? 0);
  const extra = ((st.hotel ?? 0) * (900_000 + club.rep * 18_000) + (st.museum ?? 0) * (250_000 + club.fans * 6)) * coefOf(g, club);
  const estimate = ticket + l.tv * 1.3 + (club.sponsor?.perSeason ?? sponsorBase(g, club)) + boards + extra + club.fans * 1.5 * (1 + 0.35 * st.shop) * 46 + avgAtt * (1.2 + 1.3 * st.food) * homeGames;
  // Tatsächliche Einnahmen der letzten Saison ohne Transfers fließen zur Hälfte ein
  const ls = club.fin.lastSeason;
  const actual = (ls.zuschauer ?? 0) + (ls.tv ?? 0) + (ls.sponsor ?? 0) + (ls.werbung ?? 0) + (ls.namensrecht ?? 0) + (ls.fanartikel ?? 0) + (ls.gastro ?? 0) + (ls.erlebnis ?? 0) + (ls.praemien ?? 0) * 0.5;
  const income = actual > estimate * 0.3 ? estimate * 0.5 + actual * 0.5 : estimate;
  const wages = salariesTotal(g, club);
  const costs = wages + staffTotal(club) + upkeep(club) + youthFunding(g, club) + club.fin.loan * club.fin.loanRate;
  return { income, wages, costs, net: income - costs };
}

export { Rng };


// ---------- Bank: Tagesgeld und Festgeld ----------
/** Zins für Guthaben auf dem Girokonto pro Jahr. */
export const GIRO_RATE = 0.004;
/** Zins auf dem Tagesgeldkonto pro Jahr. */
export const SAVINGS_RATE = 0.015;
/** Festgeld je Laufzeit in Saisons, Zins pro Jahr. */
export const DEPOSIT_TERMS: { years: number; rate: number }[] = [
  { years: 1, rate: 0.025 },
  { years: 2, rate: 0.0325 },
  { years: 3, rate: 0.04 },
];
export const DEPOSIT_MIN = 500_000;
export const MAX_DEPOSITS = 6;

/** Gesamtes Geldvermögen bei der Bank (Girokonto, Tagesgeld und Festgeld). */
export function bankAssets(club: Club): number {
  return club.fin.bal + (club.fin.savings ?? 0) + (club.fin.deposits ?? []).reduce((s, d) => s + d.amt, 0);
}

/** Aufgelaufene Zinsen einer Festgeldanlage bis jetzt. */
export function depositInterest(g: Game, d: { amt: number; rate: number; start: number }): number {
  const held = Math.max(0, g.serial - d.start);
  return Math.round((d.amt * d.rate * held) / Math.max(20, seasonEvents(g) + 1));
}

/** Geld zwischen Girokonto und Tagesgeld umbuchen (positiv einzahlen, negativ abheben). */
export function moveSavings(club: Club, amount: number): string | null {
  const amt = Math.round(amount);
  if (!Number.isFinite(amt) || amt === 0) return 'Bitte einen Betrag eingeben.';
  const sv = club.fin.savings ?? 0;
  if (amt > 0) {
    if (club.fin.bal < amt) return `Auf dem Girokonto liegen nur ${fmtMoney(Math.max(0, club.fin.bal))}.`;
    club.fin.bal -= amt;
    club.fin.savings = sv + amt;
  } else {
    const out = Math.min(-amt, sv);
    if (out <= 0) return 'Auf dem Tagesgeldkonto liegt nichts.';
    club.fin.savings = sv - out;
    club.fin.bal += out;
  }
  return null;
}

/** Legt Festgeld an. Fällig am Ende der Saison nach der gewählten Laufzeit. */
export function openDeposit(g: Game, club: Club, amount: number, years: number): string | null {
  const term = DEPOSIT_TERMS.find((t) => t.years === years);
  if (!term) return 'Diese Laufzeit gibt es nicht.';
  const amt = roundMoney(Math.round(amount));
  if (!(amt >= DEPOSIT_MIN)) return `Festgeld ab ${fmtMoney(DEPOSIT_MIN)}.`;
  if (club.fin.bal < amt) return `Auf dem Girokonto liegen nur ${fmtMoney(Math.max(0, club.fin.bal))}.`;
  const list = club.fin.deposits ?? [];
  if (list.length >= MAX_DEPOSITS) return `Höchstens ${MAX_DEPOSITS} Festgeldanlagen gleichzeitig.`;
  club.fin.bal -= amt;
  const id = (club.fin.depositId ?? 0) + 1;
  club.fin.depositId = id;
  club.fin.deposits = [...list, { id, amt, rate: term.rate, years, start: g.serial, until: g.season + years - 1 }];
  return null;
}

/** Löst eine Festgeldanlage vorzeitig auf. Es gibt dann nur den Tagesgeldzins. */
export function breakDeposit(g: Game, club: Club, id: number): string | null {
  const list = club.fin.deposits ?? [];
  const d = list.find((x) => x.id === id);
  if (!d) return 'Anlage nicht gefunden.';
  club.fin.deposits = list.filter((x) => x.id !== id);
  club.fin.bal += d.amt;
  book(g, club, 'zinsertrag', depositInterest(g, { ...d, rate: SAVINGS_RATE }), 'Festgeld vorzeitig aufgelöst');
  return null;
}

/** Wöchentliche Zinsen und Dispo-Schutz: ein Minus auf dem Girokonto wird aus dem Tagesgeld ausgeglichen. */
export function bankWeekly(g: Game, club: Club, E: number): void {
  const sv = club.fin.savings ?? 0;
  if (club.fin.bal < 0 && sv > 0) {
    const t = Math.min(sv, -club.fin.bal);
    club.fin.savings = sv - t;
    club.fin.bal += t;
  }
  if (club.fin.savings) book(g, club, 'zinsertrag', (club.fin.savings * SAVINGS_RATE) / E, 'Tagesgeldzinsen');
}

/** Saisonende: fällige Festgelder mit Zinsen auszahlen, Schulden vor dem Lizenzverfahren aus den Rücklagen decken. */
export function bankSeasonEnd(g: Game, club: Club): void {
  const keep: Deposit[] = [];
  for (const d of club.fin.deposits ?? []) {
    if (d.until <= g.season) {
      club.fin.bal += d.amt;
      const z = depositInterest(g, d);
      book(g, club, 'zinsertrag', z, `Festgeld fällig (${d.years} ${d.years === 1 ? 'Saison' : 'Saisons'})`);
      if (club.human) news(g, club.id, 'finanzen', 'Festgeld ausgezahlt', `${fmtMoney(d.amt)} Festgeld sind fällig geworden und mit ${fmtMoney(z)} Zinsen auf das Girokonto zurückgeflossen.`);
    } else keep.push(d);
  }
  club.fin.deposits = keep;
  if (club.fin.bal < 0 && club.fin.savings) {
    const t = Math.min(club.fin.savings, -club.fin.bal);
    club.fin.savings -= t;
    club.fin.bal += t;
  }
  // Bei drohendem Lizenzentzug löst die Bank Festgeld vorzeitig auf
  while (club.fin.bal < -loanLimit(club) && club.fin.deposits.length) {
    const d = club.fin.deposits[0];
    breakDeposit(g, club, d.id);
    if (club.human) news(g, club.id, 'finanzen', 'Festgeld aufgelöst', `Wegen hoher Schulden wurde Festgeld über ${fmtMoney(d.amt)} vorzeitig aufgelöst.`);
  }
}


// ---------- Siegprämie für die Mannschaft ----------
/** Kosten der Siegprämie, fällig nur bei einem Sieg. */
export function matchBonusCost(g: Game, club: Club, level: number): number {
  const b = MATCH_BONUS[level];
  if (!b || !level) return 0;
  return Math.max(10_000, roundMoney((salariesTotal(g, club) / 34) * b.wageShare));
}

/** Merkt Transfers für Zeitung und Rekorde. */
export function logTransfer(g: Game, e: Omit<TransferLogEntry, 's' | 'season'>): void {
  const list = g.tlog ?? [];
  list.push({ ...e, s: g.serial, season: g.season });
  if (list.length > 80) list.splice(0, list.length - 80);
  g.tlog = list;
}

