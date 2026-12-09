// Saisonprognose: bereits gebuchte Beträge plus eine Hochrechnung aller Einnahmen und Ausgaben bis Saisonende,
// dazu Kontostand und das in Tagesgeld, Festgeld, Aktien und Immobilien gebundene Kapital.
import type { Club, FinCat, Game, LeagueComp } from './types';
import { INCOME_CATS } from './types';
import {
  gateForecast, sponsorBase, boardSlots, boardValue, salariesTotal, staffTotal, upkeep, youthFunding, seasonEvents, coefOf, GIRO_RATE, SAVINGS_RATE, depositInterest,
} from './economy';
import { moodFactor } from './fans';
import { depotValue, propsValue } from './invest';
import { table } from './schedule';

export interface OutlookLine { cat: FinCat | 'gesamt'; label: string; booked: number; rest: number; note?: string }
export interface SeasonOutlook {
  /** Noch abzurechnende Termine dieser Saison. */
  remaining: number;
  homeGamesLeft: number;
  ticketPerGame: number;
  spectatorsPerGame: number;
  income: OutlookLine[];
  expense: OutlookLine[];
  incomeBooked: number; incomeRest: number;
  expenseBooked: number; expenseRest: number;
  /** Ergebnis der ganzen Saison: gebucht plus Hochrechnung. */
  result: number;
  /** Hochrechnung nur für den Rest der Saison. */
  restNet: number;
  balance: number;
  balanceEnd: number;
  savings: number;
  deposits: number;
  depositInterest: number;
  stocks: number;
  realty: number;
  loan: number;
  /** In Tagesgeld, Festgeld, Aktien und Immobilien gebunden. */
  tied: number;
  /** Konto plus gebundenes Kapital minus Kredit. */
  netWorth: number;
  netWorthEnd: number;
}

const LABEL: Partial<Record<FinCat, string>> = {
  zuschauer: 'Eintrittsgelder', tv: 'Fernsehgeld', sponsor: 'Hauptsponsor', werbung: 'Bandenwerbung', namensrecht: 'Stadionname',
  fanartikel: 'Fanartikel', gastro: 'Gastronomie und Parken', erlebnis: 'Hotel und Museum', praemien: 'Prämien und Preisgelder',
  zinsertrag: 'Zinsen', anlagen: 'Geldanlagen und Toto', transfer_ein: 'Transfererlöse', schummel: 'Schummelmodus',
  gehalt_spieler: 'Spielergehälter und Siegprämien', gehalt_stab: 'Mitarbeiter', unterhalt: 'Stadionunterhalt', jugend: 'Jugendförderung',
  zinsen: 'Kreditzinsen', bau: 'Bauarbeiten', transfer_aus: 'Ablösen', trainingslager: 'Trainingslager', abfindung: 'Abfindungen', scouting: 'Scouting', sonstiges: 'Sonstiges',
};

export function seasonOutlook(g: Game, club: Club): SeasonOutlook {
  const E = seasonEvents(g);
  const remaining = g.phase === 'pre' ? E : g.phase === 'season' ? Math.max(0, g.cal.length - g.ev) : 0;
  const share = remaining / E;
  const season = club.fin.season as Partial<Record<FinCat, number>>;
  // Offene Spiele des Vereins: Heimspiele bringen Eintritt und Gastronomie, Ligaspiele Fernsehgeld
  const open = Object.values(g.fixtures).filter((f) => !f.played && (f.h === club.id || f.a === club.id));
  const home = open.filter((f) => f.h === club.id && !f.neutral);
  const l = g.comps[club.league] as LeagueComp | undefined;
  const leagueOpen = open.filter((f) => f.comp === club.league).length;
  // Fernsehgeld je Ligaspiel in jedem Ligawettbewerb mit offenen Spielen
  let tvGames = 0;
  for (const f of open) { const c = g.comps[f.comp]; if (c?.type === 'league') tvGames += c.tv / Math.max(1, (c.clubs.length - 1) * 2); }
  const gate = gateForecast(g, club, club.prices, 'schnitt');
  const st = club.stadium;
  const gastroPer = gate.total * (1.2 + 1.3 * st.food) + gate.total * 0.25 * st.parking;
  // Tabellenlage für Fanartikel und Platzierungsprämie
  // Vor dem ersten Spiel zählt das Saisonziel des Vorstands, danach der aktuelle Tabellenplatz
  let pos01 = 0.5, place = 0, byTable = false;
  const n = l?.clubs.length ?? 0;
  if (l) {
    const t = table(g, l.id);
    const i = t.findIndex((r) => r.club === club.id);
    byTable = i >= 0 && t[i].p > 0;
    const target = Math.min(n, Math.max(1, club.board.target || Math.ceil(n / 2)));
    // die ersten Spieltage sagen wenig, deshalb wiegt der Tabellenplatz erst nach und nach voll
    const w = byTable ? Math.min(1, t[i].p / 10) : 0;
    place = Math.min(n, Math.max(1, Math.round(w * (i + 1) + (1 - w) * target)));
    pos01 = 1 - (place - 1) / Math.max(1, n - 1);
  }
  const tvPlace = l && g.phase !== 'end' ? l.tv * 0.6 * (n - place) / Math.max(1, n - 1) : 0;
  const succ = 0.75 + 0.5 * pos01;
  const coef = coefOf(g, club);
  const sav = club.fin.savings ?? 0;
  const deps = club.fin.deposits ?? [];
  const depAmt = deps.reduce((s, d) => s + d.amt, 0);
  const depInt = deps.reduce((s, d) => s + depositInterest(g, d), 0);
  const dividends = (() => { let v = 0; for (const id in club.depot ?? {}) { const s = g.market?.find((x) => x.id === id); if (s && s.div > 0) v += s.price * s.div * club.depot![id].n; } return v; })();
  const rentNet = (club.props ?? []).reduce((s, p) => s + p.rent - p.upkeep, 0);
  const placePrize = l && g.phase !== 'end' && place >= 1 && place <= 3 ? l.tv * [0.35, 0.15, 0.08][place - 1] : 0;
  const bal = club.fin.bal;

  const rest: Partial<Record<FinCat, number>> = {
    zuschauer: home.length * gate.income,
    gastro: home.length * gastroPer,
    tv: tvGames + tvPlace,
    sponsor: club.sponsor ? club.sponsor.perSeason * share + (club.sponsor.winBonus ?? 0) * leagueOpen * 0.4 + (club.sponsor.goalBonus ?? 0) * leagueOpen * 1.4 : sponsorBase(g, club) * share,
    werbung: ((club.boards ?? []).reduce((s, b) => s + b.perSeason, 0) + Math.max(0, boardSlots(club) - (club.boards ?? []).length) * boardValue(g, club) * 0.8) * share,
    namensrecht: (club.naming?.perSeason ?? 0) * share,
    erlebnis: ((st.hotel ?? 0) * (900_000 + club.rep * 18_000) + (st.museum ?? 0) * (250_000 + club.fans * 6)) * coef * share,
    fanartikel: club.fans * 1.5 * (1 + 0.35 * st.shop) * succ * coef * moodFactor(club) * remaining,
    praemien: placePrize,
    zinsertrag: (Math.max(0, bal) * GIRO_RATE + sav * SAVINGS_RATE) * share + deps.reduce((s, d) => s + d.amt * d.rate, 0) * share,
    anlagen: (remaining > 0 ? dividends : 0) + rentNet * share,
  };
  const restExp: Partial<Record<FinCat, number>> = {
    gehalt_spieler: salariesTotal(g, club) * share,
    gehalt_stab: staffTotal(club) * share,
    unterhalt: upkeep(club) * share,
    jugend: youthFunding(g, club) * share,
    zinsen: (club.fin.loan * club.fin.loanRate + Math.max(0, -bal) * 0.1) * share,
  };
  const notes: Partial<Record<FinCat, string>> = {
    zuschauer: home.length ? `${home.length} Heimspiele mit je etwa ${Math.round(gate.total).toLocaleString('de-DE')} Zuschauern zu den aktuellen Preisen` : undefined,
    tv: l && g.phase !== 'end' ? `${leagueOpen} Ligaspiele und Fernsehgeld für etwa Platz ${place}` : undefined,
    sponsor: club.sponsor ? undefined : 'noch kein Vertrag, geschätzt',
    werbung: boardSlots(club) > (club.boards ?? []).length ? 'freie Flächen geschätzt' : undefined,
    praemien: placePrize ? `bei Platz ${place} zum Saisonende, Pokalprämien kommen nach dem Weiterkommen dazu` : 'Pokalprämien kommen nach dem Weiterkommen dazu',
    anlagen: dividends || rentNet ? 'Dividenden und Mieten' : undefined,
  };
  const incomeCats: FinCat[] = INCOME_CATS.filter((c) => c !== 'schummel' || (season.schummel ?? 0) > 0);
  const income: OutlookLine[] = incomeCats
    .map((cat) => ({ cat, label: LABEL[cat] ?? cat, booked: Math.max(0, season[cat] ?? 0), rest: Math.max(0, rest[cat] ?? 0), note: notes[cat] }))
    // Geldanlagen können im Minus stehen (Toto-Einsatz, Kursverlust), das gehört zu den Ausgaben
    .filter((x) => x.booked || x.rest || ['zuschauer', 'tv', 'sponsor', 'fanartikel'].includes(x.cat as string));
  const expenseCats: FinCat[] = ['gehalt_spieler', 'gehalt_stab', 'unterhalt', 'jugend', 'zinsen', 'bau', 'transfer_aus', 'trainingslager', 'abfindung', 'scouting', 'sonstiges', 'anlagen'];
  const expense: OutlookLine[] = expenseCats
    .map((cat) => ({ cat, label: cat === 'anlagen' ? 'Verluste aus Anlagen und Toto' : LABEL[cat] ?? cat, booked: Math.max(0, -(season[cat] ?? 0)), rest: Math.max(0, restExp[cat] ?? 0) }))
    .filter((x) => x.booked || x.rest);
  const sum = (xs: OutlookLine[], k: 'booked' | 'rest') => xs.reduce((s, x) => s + x[k], 0);
  const incomeBooked = sum(income, 'booked'), incomeRest = sum(income, 'rest');
  const expenseBooked = sum(expense, 'booked'), expenseRest = sum(expense, 'rest');
  const restNet = incomeRest - expenseRest;
  const stocks = depotValue(g, club);
  const realty = propsValue(club);
  const tied = sav + depAmt + depInt + stocks + realty;
  const netWorth = bal + tied - club.fin.loan;
  return {
    remaining, homeGamesLeft: home.length, ticketPerGame: gate.income, spectatorsPerGame: gate.total,
    income, expense, incomeBooked, incomeRest, expenseBooked, expenseRest,
    result: incomeBooked - expenseBooked + restNet, restNet,
    balance: bal, balanceEnd: bal + restNet,
    savings: sav, deposits: depAmt, depositInterest: depInt, stocks, realty, loan: club.fin.loan,
    tied, netWorth, netWorthEnd: netWorth + restNet,
  };
}
