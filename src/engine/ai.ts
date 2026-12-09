// KI-Vereine. Sie nutzen dieselben Transfer-, Vertrags- und Finanzregeln wie menschliche Manager.
import type { Club, Game, Player, Pos } from './types';
import { Rng } from './rng';
import { age, overall, roundMoney, yearsLeft, playerName, fmtMoney, clamp } from './model';
import { squad, invalidateSquads } from './lineup';
import { askingPrice, wageDemand, executeTransfer, windowOpen, AI_MAX_SQUAD, MIN_SQUAD, removeFromLineup } from './transfers';
import { budgetForecast, loanLimit, news, startBuild, capacity, tierOf, makeSponsorOffers, fillBoards, aiNaming } from './economy';
import { posGroup, type Group } from './model';

const TARGET: Record<Group, number> = { TOR: 3, ABW: 8, MIT: 9, ANG: 4 };
const GROUP_POS: Record<Group, Pos[]> = { TOR: ['TW'], ABW: ['IV', 'LV', 'RV'], MIT: ['DM', 'ZM', 'LM', 'RM', 'OM'], ANG: ['ST'] };

export function transferBudget(g: Game, club: Club): number {
  const fc = budgetForecast(g, club);
  const reserve = Math.max(300_000, fc.wages * 0.25);
  return Math.max(0, (club.fin.bal - reserve) * 0.6 + Math.max(0, fc.net) * 0.3);
}

function clubLevel(sq: Player[]): number {
  const o = sq.map(overall).sort((a, b) => b - a).slice(0, 14);
  return o.length ? o.reduce((a, b) => a + b, 0) / o.length : 50;
}

interface Market { byGroup: Record<Group, Player[]>; listed: Record<Group, Player[]> }
function buildMarket(g: Game): Market {
  const byGroup: Record<Group, Player[]> = { TOR: [], ABW: [], MIT: [], ANG: [] };
  const listed: Record<Group, Player[]> = { TOR: [], ABW: [], MIT: [], ANG: [] };
  for (const id in g.players) {
    const p = g.players[id];
    if (p.retired || p.youth || p.loan) continue;
    if (p.club && g.clubs[p.club]?.human && !p.listed) continue;
    byGroup[posGroup(p.pos)].push(p);
    if (p.listed && p.club && !g.clubs[p.club]?.human) listed[posGroup(p.pos)].push(p);
  }
  return { byGroup, listed };
}

/** Transferaktivität aller KI-Vereine für ein Kalenderereignis. */
export function aiTransfers(g: Game, rng: Rng, intensity: number): void {
  const open = windowOpen(g);
  const market = buildMarket(g);
  const clubs = Object.values(g.clubs).filter((c) => !c.human);
  for (const club of clubs) {
    const sq = squad(g, club.id);
    // Kader zu groß: schwächste ältere Spieler abgeben
    if (sq.length > 27) {
      const worst = [...sq].filter((p) => !p.loan).sort((a, b) => overall(a) - overall(b) || b.born - a.born)[0];
      if (worst && worst.con && open) { worst.listed = roundMoney(worst.val * 0.8); }
    }
    const budget = transferBudget(g, club);
    const rich = budget > budgetForecast(g, club).wages * 1.5;
    if (!rng.chance(rich ? Math.min(0.9, intensity * 2.5) : intensity)) continue;
    const level = clubLevel(sq);
    const groups: Group[] = ['TOR', 'ABW', 'MIT', 'ANG'];
    const counts = Object.fromEntries(groups.map((gr) => [gr, sq.filter((p) => posGroup(p.pos) === gr).length])) as Record<Group, number>;
    // Bedarf: fehlende Breite oder schwacher Stammspieler
    let need: Group | null = null;
    let deficit = 0;
    for (const gr of groups) {
      const d = TARGET[gr] - counts[gr];
      if (d > deficit) { deficit = d; need = gr; }
    }
    let minLevel = level - 6;
    const urgent = !!need;
    if (!need) {
      need = rng.pick(groups.filter((gr) => gr !== 'TOR'));
      const starters = sq.filter((p) => posGroup(p.pos) === need).map(overall).sort((a, b) => b - a);
      const weakest = starters[Math.min(starters.length - 1, need === 'ABW' ? 3 : need === 'MIT' ? 3 : 1)] ?? level - 5;
      minLevel = weakest + 2;
    }
    if (sq.length >= AI_MAX_SQUAD - 2) continue;
    const forecast = budgetForecast(g, club);
    const wageRoom = forecast.income * 0.68 - forecast.wages + Math.min(Math.max(0, club.fin.bal), forecast.income * 2) / 8;
    const cands: { p: Player; price: number; wage: number; score: number }[] = [];
    const pool = market.byGroup[need];
    const sample: Player[] = market.listed[need].slice(0, 12);
    for (let i = 0; i < 40 && pool.length; i++) sample.push(pool[Math.floor(rng.next() * pool.length)]);
    for (const p of sample) {
      if (p.club === club.id || p.retired || p.loan) continue;
      if (!p.club && !true) continue;
      const o = overall(p);
      if (o < minLevel || o > level + 10) continue;
      const ag = age(p, g.season);
      if (ag > 31 || (ag > 29 && o < level)) continue;
      if (p.club) {
        if (!open && !p.listed) continue;
        const seller = g.clubs[p.club];
        if (squad(g, seller.id).length <= MIN_SQUAD + 2) continue;
        if (seller.rep - club.rep > 35) continue;
      }
      const price = p.club ? askingPrice(g, p) : 0;
      if (price > budget) continue;
      const wage = wageDemand(g, p, club);
      // Gehaltsrahmen einhalten. Nur bei echtem Bedarf auf einer Position ist ein günstiger Ergänzungsspieler erlaubt.
      if (wage > (wageRoom > 0 ? wageRoom : urgent ? forecast.income * 0.012 : 0)) continue;
      const score = (o - level) * 2 + (p.pot - o) * 0.3 - price / 2_000_000 - (ag > 28 ? (ag - 28) * 1.5 : 0) + rng.normal(0, 2);
      cands.push({ p, price, wage, score });
    }
    cands.sort((a, b) => b.score - a.score);
    const pick = cands[0];
    if (!pick) continue;
    if (pick.p.club && g.clubs[pick.p.club].human) {
      // Angebot an einen menschlichen Manager
      if (g.offers.some((o) => o.player === pick.p.id && o.buyer === club.id && o.status === 'offen')) continue;
      const fee = roundMoney(Math.min(pick.price, pick.p.val * rng.range(0.85, 1.1)));
      g.offers.push({ id: `o${g.nextId++}`, player: pick.p.id, buyer: club.id, seller: pick.p.club, fee, sal: pick.wage, yrs: 3, loan: false, status: 'offen', created: g.serial, expires: g.serial + 2 });
      news(g, pick.p.club, 'transfer', `Angebot für ${pick.p.last}`, `${club.name} bietet ${fmtMoney(fee)} für ${playerName(pick.p)}. Sie können unter Transfers, Angebote annehmen oder ablehnen.`);
      continue;
    }
    executeTransfer(g, pick.p, club, pick.price, pick.wage, ag3(g, pick.p), false);
  }
}

function ag3(g: Game, p: Player): number {
  const a = age(p, g.season);
  return a >= 31 ? 1 : a >= 28 ? 2 : 3;
}

/** Höchstens so viele gleichzeitige Angebote für einen gelisteten Spieler. */
export const MAX_OPEN_OFFERS = 2;
/** Spätestens nach so vielen Wochen ohne Angebot meldet sich ein Interessent, wenn es einen gibt. */
export const OFFER_GUARANTEE_WEEKS = 3;

/** Lässt sich der Spieler bei diesem Verein unterbringen (Kaderplatz, Gehalt, Niveau)? */
function canTake(g: Game, c: Club, p: Player, hc: Club, wide: boolean): boolean {
  const sq = squad(g, c.id);
  if (sq.length >= AI_MAX_SQUAD - 1) return false;
  const lvl = clubLevel(sq);
  const o = overall(p);
  const ag = age(p, g.season);
  const talent = ag <= 21 && p.pot >= lvl - 2;
  // Schwächere Vereine greifen gern nach besseren Spielern, stärkere nur nach Verstärkungen, Ergänzungen oder Talenten
  if (!talent && (o < lvl - (wide ? 10 : 5) || o > lvl + (wide ? 18 : 12))) return false;
  if (!wide && ag > 32 && o < lvl + 2) return false;
  if (!wide && c.rep - hc.rep > 45) return false;
  const fc = budgetForecast(g, c);
  return wageDemand(g, p, c) <= Math.max(fc.income * (wide ? 0.12 : 0.08), fc.income * (wide ? 0.82 : 0.75) - fc.wages);
}

/**
 * KI-Angebote für Spieler menschlicher Manager auf der Transfer- und der Leihliste.
 * Je günstiger die Forderung, desto mehr Angebote. Bleibt ein Spieler drei Wochen ohne Angebot,
 * meldet sich der passendste Interessent, notfalls mit einem Gebot unter der Forderung.
 * Findet sich niemand, gibt es einen Hinweis mit dem Marktwert.
 */
export function aiOffersForListed(g: Game, rng: Rng): void {
  // Spieler auf der Transferliste sind jederzeit zu haben, Leihen nur im Fenster
  const open = windowOpen(g);
  const humans = Object.values(g.clubs).filter((c) => c.human);
  const ai = Object.values(g.clubs).filter((c) => !c.human);
  const lastOffer = (p: Player, loan: boolean, hc: Club): number => {
    let last = loan ? p.loanAt ?? -99 : p.listedAt ?? -99;
    for (const o of g.offers) if (o.player === p.id && o.seller === hc.id && o.loan === loan && o.created > last) last = o.created;
    return last;
  };
  for (const hc of humans) {
    for (const p of squad(g, hc.id)) {
      if (!p.listed || p.loan) continue;
      const openOffers = g.offers.filter((o) => o.player === p.id && o.status === 'offen' && !o.loan);
      if (openOffers.length >= MAX_OPEN_OFFERS) continue;
      const ratio = p.listed / Math.max(10_000, p.val);
      const due = g.serial - lastOffer(p, false, hc) >= OFFER_GUARANTEE_WEEKS && !openOffers.length;
      // Je günstiger die Forderung im Verhältnis zum Marktwert, desto eher kommen Angebote
      if (!due && !rng.chance(clamp(0.8 - 0.35 * (ratio - 1), 0.1, 0.9) * (openOffers.length ? 0.4 : 1))) continue;
      const taken = new Set(openOffers.map((o) => o.buyer));
      let buyers = ai.filter((c) => !taken.has(c.id) && canTake(g, c, p, hc, false) && transferBudget(g, c) >= p.listed! * 0.6);
      let below = false;
      if (!buyers.length && due) {
        // Notfalls ein Gebot unter der Forderung von einem Verein, der den Spieler gebrauchen kann
        buyers = ai.filter((c) => !taken.has(c.id) && canTake(g, c, p, hc, true) && transferBudget(g, c) >= Math.min(p.listed!, p.val) * 0.45);
        below = true;
      }
      if (!buyers.length) {
        if (due && (p.noBuyerAt ?? -99) < g.serial - 6) {
          p.noBuyerAt = g.serial;
          news(g, hc.id, 'transfer', `Kein Interesse an ${p.last}`, `Für ${playerName(p)} findet sich bei einer Forderung von ${fmtMoney(p.listed)} derzeit kein Abnehmer. Der Marktwert liegt bei ${fmtMoney(p.val)}. Mit einer niedrigeren Forderung steigen die Chancen.`);
        }
        continue;
      }
      // Der finanzstärkste Interessent bietet am ehesten, mit etwas Zufall
      buyers.sort((x, y) => transferBudget(g, y) - transferBudget(g, x));
      const b = buyers[Math.min(buyers.length - 1, Math.floor(rng.next() * Math.min(4, buyers.length)))];
      const cap = transferBudget(g, b);
      let fee = Math.min(p.listed, cap) * rng.range(0.88, 1.0);
      if (below) fee = Math.min(cap, Math.max(p.val * rng.range(0.6, 0.85), Math.min(p.listed, cap) * 0.7));
      fee = roundMoney(Math.max(10_000, fee));
      g.offers.push({ id: `o${g.nextId++}`, player: p.id, buyer: b.id, seller: hc.id, fee, sal: wageDemand(g, p, b), yrs: ag3(g, p), loan: false, status: 'offen', created: g.serial, expires: g.serial + 3 });
      news(g, hc.id, 'transfer', `Angebot für ${p.last}`, `${b.name} bietet ${fmtMoney(fee)} für ${playerName(p)} (Ihre Forderung ${fmtMoney(p.listed)}).${openOffers.length ? ' Es liegt bereits ein weiteres Angebot vor.' : ''}`);
    }
    // Leihliste, nur im Transferfenster
    if (!open) continue;
    for (const p of squad(g, hc.id)) {
      if (!p.loanList || p.loan) continue;
      if (g.offers.some((o) => o.player === p.id && o.status === 'offen' && o.loan)) continue;
      const due = g.serial - lastOffer(p, true, hc) >= OFFER_GUARANTEE_WEEKS - 1;
      if (!due && !rng.chance(0.4)) continue;
      const o = overall(p);
      let takers = ai.filter((c) => Math.abs(clubLevel(squad(g, c.id)) - o - 3) < 7 && squad(g, c.id).length < AI_MAX_SQUAD - 2);
      if (!takers.length && due) takers = ai.filter((c) => Math.abs(clubLevel(squad(g, c.id)) - o) < 14 && squad(g, c.id).length < AI_MAX_SQUAD - 1);
      if (!takers.length) continue;
      const b = rng.pick(takers);
      g.offers.push({ id: `o${g.nextId++}`, player: p.id, buyer: b.id, seller: hc.id, fee: roundMoney(p.val * 0.05), sal: 1, yrs: 1, loan: true, status: 'offen', created: g.serial, expires: g.serial + 3 });
      news(g, hc.id, 'transfer', `Leihanfrage für ${p.last}`, `${b.name} möchte ${playerName(p)} bis Saisonende ausleihen und das volle Gehalt zahlen.`);
    }
  }
}

/** Vertragsverlängerungen der KI kurz vor Saisonende. */
export function aiRenewals(g: Game): void {
  for (const club of Object.values(g.clubs)) {
    if (club.human) continue;
    const sq = squad(g, club.id);
    const level = clubLevel(sq);
    for (const p of sq) {
      if (!p.con || p.loan || yearsLeft(p, g.season) > 0) continue;
      const ag = age(p, g.season);
      const o = overall(p);
      const keep = (o >= level - 4 && ag <= 32) || (ag <= 23 && p.pot >= level);
      const fc = budgetForecast(g, club);
      const dem = wageDemand(g, p, club);
      const affordable = fc.wages + dem - p.con.sal < fc.income * 0.72 || (o >= level + 2 && fc.wages + dem - p.con.sal < fc.income * 0.85);
      if (keep && affordable && sq.length <= 30) {
        p.con = { sal: dem, until: g.season + (ag >= 30 ? 1 : 2) };
      }
    }
  }
}

const fc0 = (g: Game, club: Club) => budgetForecast(g, club).income;

export function aiSeasonStart(g: Game, club: Club, rng: Rng): void {
  if (!club.sponsor) {
    const offers = makeSponsorOffers(g, club);
    club.sponsor = offers[rng.int(0, offers.length - 1)];
  }
  fillBoards(g, club);
  aiNaming(g, club, rng);
  // Ticketpreise grob an Auslastung anpassen
  // Stadionausbau bei hoher Auslastung und genug Geld
  const cap = capacity(club);
  if (club.fans > cap * 0.95 && club.fin.bal > 8_000_000 && tierOf(g, club) <= 2 && rng.chance(0.4)) {
    // Reiche Vereine bauen in großen Schritten
    const amt = club.fin.bal > 120_000_000 ? 10000 : club.fin.bal > 40_000_000 ? 5000 : 2000;
    startBuild(g, club, rng.chance(0.5) ? 'sitz' : 'steh', amt);
  }
  // Viel Geld auf dem Konto: in Nachwuchs und Mitarbeiter investieren
  if (club.fin.bal > fc0(g, club) * 2) club.youthBudget = 2; else if (club.fin.bal > fc0(g, club)) club.youthBudget = 1;
  const fc = budgetForecast(g, club);
  for (let i = 0; i < 4 && club.fin.bal > Math.max(15_000_000, fc.income * 1.2); i++) {
    startBuild(g, club, rng.pick(['fanshop', 'gastro', 'trainingszentrum', 'jugendzentrum', 'rasen', 'sitz', 'dach', 'vip', 'parken', 'strasse', 'hotel', 'museum', 'reha'] as const));
  }
  // Kredit tilgen
  if (club.fin.loan > 0 && club.fin.bal > club.fin.loan + 2_000_000) {
    club.fin.bal -= club.fin.loan;
    club.fin.loan = 0;
  }
  // Notfall: Kredit aufnehmen
  if (club.fin.bal < -500_000 && club.fin.loan < loanLimit(club)) {
    const amt = Math.min(loanLimit(club) - club.fin.loan, -club.fin.bal + 500_000);
    club.fin.loan += amt;
    club.fin.bal += amt;
  }
}

/** Finanzsteuerung der KI: bei Schulden oder zu hohen Gehältern teure Spieler abgeben. */
export function aiFinancialEmergency(g: Game, club: Club): void {
  if (club.human) return;
  const fc = budgetForecast(g, club);
  const overWages = fc.wages > fc.income * 0.72;
  if (club.fin.bal < 0 && club.fin.loan < loanLimit(club)) {
    const amt = Math.min(loanLimit(club) - club.fin.loan, -club.fin.bal);
    club.fin.loan += amt;
    club.fin.bal += amt;
  }
  if (club.fin.bal > -loanLimit(club) * 0.2 && !overWages) return;
  const sq = squad(g, club.id).filter((p) => !p.loan && p.con).sort((a, b) => b.con!.sal - a.con!.sal);
  const listed = sq.filter((p) => p.listed).length;
  if (listed >= 3 || sq.length <= MIN_SQUAD + 3) return;
  const p = sq.find((x) => !x.listed);
  if (p) p.listed = roundMoney(p.val * (club.fin.bal < 0 ? 0.7 : 0.95));

}

export function releaseSurplus(g: Game, club: Club): void {
  const sq = squad(g, club.id);
  if (club.human || sq.length <= 30) return;
  const worst = [...sq].filter((p) => !p.loan).sort((a, b) => overall(a) - overall(b))[0];
  if (worst) { removeFromLineup(club, worst.id); invalidateSquads(); worst.club = null; worst.con = null; worst.listed = null; }
}

/** Hält jeden KI-Kader spielfähig: fehlen Spieler, werden vereinslose Spieler verpflichtet. */
export function ensureSquadMinimum(g: Game, club: Club, rng: Rng, makeFree: (pos: Pos) => Player): void {
  if (club.human) return;
  let sq = squad(g, club.id);
  let guard = 0;
  while (sq.length < 22 && guard++ < 10) {
    const counts: Record<Group, number> = { TOR: 0, ABW: 0, MIT: 0, ANG: 0 };
    for (const p of sq) counts[posGroup(p.pos)]++;
    const need = (['TOR', 'ABW', 'MIT', 'ANG'] as Group[]).map((gr) => [gr, TARGET[gr] - counts[gr]] as const).sort((a, b) => b[1] - a[1])[0][0];
    const level = clubLevel(sq);
    let best: Player | null = null;
    let bv = -1e9;
    for (const id in g.players) {
      const p = g.players[id];
      if (p.club || p.youth || p.retired || posGroup(p.pos) !== need) continue;
      const v = -Math.abs(overall(p) - (level - 4)) - Math.max(0, age(p, g.season) - 30) * 2;
      if (v > bv) { bv = v; best = p; }
    }
    if (!best || bv < -12) best = makeFree(rng.pick(GROUP_POS[need]));
    executeTransfer(g, best, club, 0, wageDemand(g, best, club), 2, false);
    sq = squad(g, club.id);
  }
}
