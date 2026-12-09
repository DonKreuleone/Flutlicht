// Nebenwirtschaft wie im Original: Börse mit fiktiven Firmen, Immobilien und Toto.
import type { Club, Game, Property, Stock } from './types';
import { Rng, rngFor, hashSeed } from './rng';
import { clamp, fmtMoney, roundMoney } from './model';
import { book, news, seasonEvents } from './economy';
import { eventFixtures } from './schedule';

// ---------- Börse ----------
const COMPANIES: [string, string, number, number, number, number][] = [
  // Name, Branche, Startkurs, Schwankung pro Woche, Trend pro Woche, Dividendenrendite
  ['Nordlicht Energie', 'Energie', 48, 0.028, 0.0012, 0.035],
  ['Brückner Stahlwerke', 'Industrie', 31, 0.035, 0.0006, 0.03],
  ['Kranich Logistik', 'Logistik', 22, 0.04, 0.0015, 0.02],
  ['Helios Pharma', 'Gesundheit', 86, 0.03, 0.0018, 0.018],
  ['Pixelwerk Software', 'Technologie', 64, 0.065, 0.003, 0],
  ['Alpenbank', 'Finanzen', 18, 0.032, 0.0008, 0.045],
  ['Möwe Reisen', 'Tourismus', 12, 0.07, 0.0005, 0.01],
  ['Rheinland Brauerei', 'Konsum', 27, 0.022, 0.001, 0.04],
];
export const STOCK_FEE = 0.005;

export function ensureMarket(g: Game): Stock[] {
  if (g.market?.length) return g.market;
  const rng = new Rng(hashSeed(g.seed, 'boerse'));
  g.market = COMPANIES.map(([name, sector, p, vol, drift, div], i) => {
    const price = Math.round(p * rng.range(0.85, 1.15) * 100) / 100;
    const hist: number[] = [];
    let x = price;
    for (let k = 0; k < 30; k++) { x = Math.max(1, x / (1 + drift + rng.normal(0, vol))); hist.unshift(Math.round(x * 100) / 100); }
    return { id: `s${i}`, name, sector, price, hist: [...hist, price], vol, drift, div };
  });
  return g.market;
}

/** Wöchentliche Kursbewegung mit Marktstimmung und gelegentlichen Ereignissen. */
export function marketWeekly(g: Game): void {
  const m = ensureMarket(g);
  const rng = rngFor(g, 'markt');
  const mood = rng.normal(0, 0.012);
  for (const s of m) {
    let r = s.drift + mood + rng.normal(0, s.vol);
    let event: string | null = null;
    if (rng.chance(0.025)) { const up = rng.chance(0.5); r += up ? rng.range(0.08, 0.22) : -rng.range(0.08, 0.25); event = up ? 'Kurssprung' : 'Kurssturz'; }
    s.price = Math.max(0.5, Math.round(s.price * (1 + clamp(r, -0.4, 0.5)) * 100) / 100);
    s.hist.push(s.price);
    if (s.hist.length > 60) s.hist.splice(0, s.hist.length - 60);
    if (event) for (const h of g.humans) {
      const c = g.clubs[h.club];
      if (c?.depot?.[s.id]?.n) news(g, c.id, 'finanzen', `${event} bei ${s.name}`, `Die Aktie von ${s.name} steht jetzt bei ${s.price.toLocaleString('de-DE', { minimumFractionDigits: 2 })} €. Sie halten ${c.depot[s.id].n.toLocaleString('de-DE')} Stück.`);
    }
  }
}

export function depotValue(g: Game, club: Club): number {
  const m = g.market ?? [];
  let v = 0;
  for (const id in club.depot ?? {}) { const s = m.find((x) => x.id === id); if (s) v += s.price * club.depot![id].n; }
  return Math.round(v);
}

/** Aktien kaufen (n positiv) oder verkaufen (n negativ). */
export function tradeStock(g: Game, club: Club, id: string, n: number): string | null {
  const s = ensureMarket(g).find((x) => x.id === id);
  if (!s) return 'Diese Aktie gibt es nicht.';
  n = Math.trunc(n);
  if (!n) return 'Bitte eine Stückzahl angeben.';
  const depot = club.depot ?? {};
  const pos = depot[id] ?? { n: 0, cost: 0 };
  if (n > 0) {
    const amt = Math.round(n * s.price * (1 + STOCK_FEE));
    if (club.fin.bal < amt) return `Dafür fehlen Ihnen ${fmtMoney(amt - Math.max(0, club.fin.bal))} auf dem Girokonto.`;
    club.fin.bal -= amt;
    pos.n += n;
    pos.cost += amt;
  } else {
    const k = Math.min(-n, pos.n);
    if (k <= 0) return 'Sie besitzen keine Aktien dieser Firma.';
    const proceeds = Math.round(k * s.price * (1 - STOCK_FEE));
    const basis = Math.round((pos.cost * k) / pos.n);
    club.fin.bal += basis;
    book(g, club, 'anlagen', proceeds - basis, `${proceeds >= basis ? 'Kursgewinn' : 'Kursverlust'} ${s.name}`);
    pos.n -= k;
    pos.cost -= basis;
  }
  if (pos.n > 0) depot[id] = pos; else delete depot[id];
  club.depot = depot;
  return null;
}

/** Dividenden zum Saisonende. */
export function payDividends(g: Game): void {
  for (const c of Object.values(g.clubs)) {
    if (!c.depot) continue;
    for (const id in c.depot) {
      const s = g.market?.find((x) => x.id === id);
      if (s && s.div > 0) book(g, c, 'anlagen', s.price * s.div * c.depot[id].n, `Dividende ${s.name}`);
    }
  }
}

// ---------- Immobilien ----------
const KINDS: [Property['kind'], number, number][] = [
  // Art, Preisspanne in Mio., Mietrendite pro Saison
  ['Wohnhaus', 2.5, 0.055], ['Bürogebäude', 9, 0.065], ['Ladenzeile', 5, 0.07], ['Parkhaus', 4, 0.06], ['Ferienanlage', 14, 0.075], ['Gewerbehalle', 6, 0.08],
];
const STREETS = ['Lindenallee', 'Am Hafen', 'Marktplatz', 'Bahnhofstraße', 'Kastanienweg', 'Uferpromenade', 'Industriering', 'Schlossgarten', 'Rosenhang', 'Am Stadtpark', 'Mühlenweg', 'Seeblick'];

export function refreshRealty(g: Game, n = 5): void {
  const cur = g.realty ?? [];
  const rng = rngFor(g, 'immobilien', cur.length);
  const out = [...cur];
  let k = 0;
  while (out.length < n && k++ < 20) {
    const [kind, base, yieldR] = KINDS[rng.int(0, KINDS.length - 1)];
    const price = roundMoney(base * 1e6 * rng.range(0.6, 1.8));
    const street = STREETS[rng.int(0, STREETS.length - 1)];
    out.push({ id: `im${g.serial}-${out.length}-${rng.int(100, 999)}`, kind, name: `${kind}, ${street} ${rng.int(1, 120)}`, price, value: price, rent: roundMoney(price * yieldR * rng.range(0.8, 1.2)), upkeep: roundMoney(price * 0.012), bought: 0, season: g.season });
  }
  g.realty = out;
}

export function buyProperty(g: Game, club: Club, id: string): string | null {
  const list = g.realty ?? [];
  const p = list.find((x) => x.id === id);
  if (!p) return 'Dieses Angebot ist nicht mehr verfügbar.';
  const fees = Math.round(p.price * 0.06);
  if (club.fin.bal < p.price + fees) return `Kaufpreis und Nebenkosten (${fmtMoney(p.price + fees)}) übersteigen Ihr Guthaben.`;
  club.fin.bal -= p.price;
  book(g, club, 'anlagen', -fees, `Nebenkosten Kauf ${p.name}`);
  club.props = [...(club.props ?? []), { ...p, bought: p.price, season: g.season }];
  g.realty = list.filter((x) => x.id !== id);
  return null;
}

export function sellProperty(g: Game, club: Club, id: string): string | null {
  const p = (club.props ?? []).find((x) => x.id === id);
  if (!p) return 'Diese Immobilie gehört Ihnen nicht.';
  const proceeds = Math.round(p.value * 0.97);
  club.fin.bal += p.bought;
  book(g, club, 'anlagen', proceeds - p.bought, `${proceeds >= p.bought ? 'Gewinn' : 'Verlust'} Verkauf ${p.name}`);
  club.props = (club.props ?? []).filter((x) => x.id !== id);
  return null;
}

export function propsValue(club: Club): number {
  return (club.props ?? []).reduce((s, p) => s + p.value, 0);
}

/** Wöchentlich Mieten abzüglich Unterhalt. */
export function realtyWeekly(g: Game, club: Club, E: number): void {
  if (!club.props?.length) return;
  const net = club.props.reduce((s, p) => s + p.rent - p.upkeep, 0);
  book(g, club, 'anlagen', net / E, 'Mieteinnahmen');
}

/** Saisonende: Wertentwicklung der Immobilien, neuer Immobilienmarkt. */
export function realtySeason(g: Game): void {
  const rng = rngFor(g, 'immowert');
  const cycle = rng.normal(0.025, 0.05);
  for (const c of Object.values(g.clubs)) for (const p of c.props ?? []) {
    p.value = roundMoney(p.value * (1 + clamp(cycle + rng.normal(0, 0.05), -0.2, 0.25)));
    p.rent = roundMoney(p.rent * (1 + clamp(cycle * 0.5 + rng.normal(0, 0.02), -0.1, 0.1)));
  }
  g.realty = [];
  refreshRealty(g);
}

// ---------- Toto ----------
export const TOTO_MIN = 10_000;
export const TOTO_MAX = 1_000_000;
/** Gewinnfaktoren je nach Anzahl der Fehler (0, 1, 2). */
export const TOTO_ODDS = [150, 10, 2];

/** Nächster Ligaspieltag der eigenen Liga, für den getippt werden kann. */
export function totoEvent(g: Game, club: Club): number | null {
  if (g.phase !== 'season') return null;
  for (let i = g.ev; i < g.cal.length; i++) {
    const e = g.cal[i];
    if (e.kind !== 'league') continue;
    const fx = eventFixtures(g, i).filter((f) => f.comp === club.league && !f.played);
    if (fx.length) return i;
  }
  return null;
}

export function placeToto(g: Game, club: Club, tips: Record<string, '1' | '0' | '2'>, stake: number): string | null {
  const idx = totoEvent(g, club);
  if (idx === null) return 'Gerade gibt es keinen Ligaspieltag zum Tippen.';
  const fx = eventFixtures(g, idx).filter((f) => f.comp === club.league && !f.played);
  if (fx.some((f) => !tips[f.id])) return `Bitte alle ${fx.length} Spiele tippen.`;
  const st = roundMoney(stake);
  if (!(st >= TOTO_MIN && st <= TOTO_MAX)) return `Einsatz zwischen ${fmtMoney(TOTO_MIN)} und ${fmtMoney(TOTO_MAX)}.`;
  const t = g.toto ?? {};
  if (t[club.id] && t[club.id].ev === idx) return 'Für diesen Spieltag haben Sie schon getippt.';
  if (club.fin.bal < st) return 'Nicht genug Geld für den Einsatz.';
  book(g, club, 'anlagen', -st, 'Toto-Einsatz');
  const clean: Record<string, '1' | '0' | '2'> = {};
  for (const f of fx) clean[f.id] = tips[f.id];
  t[club.id] = { ev: idx, season: g.season, tips: clean, stake: st };
  g.toto = t;
  return null;
}

/** Nach dem Spieltag auswerten. */
export function settleToto(g: Game, idx: number): void {
  if (!g.toto) return;
  for (const id in g.toto) {
    const tk = g.toto[id];
    if (tk.ev !== idx || tk.season !== g.season || tk.result) continue;
    const club = g.clubs[id];
    let wrong = 0;
    for (const fid in tk.tips) {
      const f = g.fixtures[fid];
      if (!f?.played) { wrong++; continue; }
      const res = f.hg > f.ag ? '1' : f.hg < f.ag ? '2' : '0';
      if (res !== tk.tips[fid]) wrong++;
    }
    const n = Object.keys(tk.tips).length;
    const factor = wrong < TOTO_ODDS.length ? TOTO_ODDS[wrong] : 0;
    const win = Math.round(tk.stake * factor);
    tk.result = { right: n - wrong, of: n, win };
    if (win) book(g, club, 'anlagen', win, `Toto-Gewinn, ${n - wrong} von ${n} richtig`);
    if (club.human) news(g, id, 'finanzen', win ? 'Toto-Gewinn!' : 'Toto ohne Gewinn', win ? `${n - wrong} von ${n} Tipps richtig. Sie gewinnen ${fmtMoney(win)}.` : `${n - wrong} von ${n} Tipps richtig, das reicht diesmal nicht.`);
  }
}

/** Wöchentliche Pflege für Spielerverein: Mieten und Markt. */
export function investWeekly(g: Game): void {
  marketWeekly(g);
  const E = seasonEvents(g);
  for (const h of g.humans) { const c = g.clubs[h.club]; if (c) realtyWeekly(g, c, E); }
  if ((g.realty?.length ?? 0) < 5 && g.serial % 3 === 0) refreshRealty(g);
}
