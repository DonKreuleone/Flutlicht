// Spieltagsablauf, Wochenverarbeitung, Saisonende und Saisonwechsel.
import type { Club, CupComp, Fixture, Game, Human, LeagueComp, Player, Pos, SeasonSummary } from './types';
import { Rng, hashSeed, rngFor } from './rng';
import { age, clamp, overall, playerName, slotRating, updateValue, fmtMoney, roundMoney, MATCH_BONUS } from './model';
import { autoLineup, repairLineup, checkLineup, squad, formation, tacticFormation, fillSpecialRoles, beginSquadCache, endSquadCache, invalidateSquads } from './lineup';
import { createMatch, step, runToEnd, grades, type MatchState, type Control } from './sim';
import { attendance, book, boardAfterMatch, news, progressBuilds, resetAcc, getAcc, salariesTotal, staffTotal, upkeep, youthFunding, seasonEvents, loanLimit, GIRO_RATE, bankWeekly, bankSeasonEnd, matchBonusCost, refPrices, setObjective, makeSponsorOffers, makeBoardOffers, fillBoards, newBoardOffer, makeNamingOffers, endNaming, boardSlots, coefOf, OBJ_NAMES, staffLvl } from './economy';
import { buildSeasonSchedule, cups, drawCupRound, eventFixtures, leagues, lowerLeague, table, tieWinner, newId } from './schedule';
import { weeklyTraining, youthIntake } from './training';
import { makeIssue, schedulePress, settlePress } from './press';
import { recordsAfterMatch, seasonRecords, weeklyAchievements } from './records';
import { investWeekly, settleToto, payDividends, realtySeason } from './invest';
import { groupCupProgress, setupIntlCups, INTL_DEFS } from './intl';
import { playReserveRound } from './reserve';
import { evaluateChallenges } from './challenges';
import { isDerby, moodAfterMatch, moodWeekly, moodFactor, assignRivals } from './fans';
import { aiTransfers, aiOffersForListed, aiRenewals, aiSeasonStart, aiFinancialEmergency, releaseSurplus, ensureSquadMinimum } from './ai';
import { windowOpen } from './transfers';
import { setupIntlCup, setupPlayoffs, emptyStats } from './world';
import { genAttrs, genPotential } from './dataset';
import { FIRST, LAST, FOREIGN_POOL } from './names';
import { modelValue } from './model';

export interface MatchdayRun {
  idx: number;
  label: string;
  matches: MatchState[];
  quick: string[];
  seeds: Record<string, number>;
}

export function humanOf(g: Game, clubId: string): Human | undefined {
  return g.humans.find((h) => h.club === clubId);
}

function isActive(g: Game, f: Fixture): boolean {
  const comp = g.comps[f.comp];
  if (comp.type === 'cup' && comp.scope !== 'national') return true;
  const c = g.countries.find((x) => x.id === g.clubs[f.h].country);
  return !!c?.active || g.clubs[f.h].human || g.clubs[f.a].human;
}

/** Gründe, warum ein menschlicher Manager noch nicht weiterspielen kann. */
export function blockers(g: Game, clubId: string): string[] {
  const out: string[] = [];
  const h = humanOf(g, clubId);
  if (h?.sacked) out.push('Sie wurden entlassen. Wählen Sie ein neues Angebot oder beenden Sie die Karriere.');
  if (g.phase === 'season') {
    const club = g.clubs[clubId];
    const f = eventFixtures(g, g.ev).find((x) => x.h === clubId || x.a === clubId);
    if (club && f && !f.played) {
      const chk = checkLineup(g, club);
      out.push(...chk.errors.map((e) => `Aufstellung: ${e}`));
    }
  }
  return out;
}

function aiMatchSetup(g: Game, club: Club, opp: Club, rng: Rng): void {
  autoLineup(g, club, !rng.chance(0.35));
  const diff = club.rep - opp.rep;
  club.tactic.mentality = diff > 15 ? 1 : diff < -15 ? -1 : 0;
  if (rng.chance(0.1)) club.tactic.style = rng.pick(['ausgewogen', 'kurzpass', 'fluegel', 'konter', 'lange_baelle'] as const);
}

function ensurePlayoff(g: Game): void {
  for (const c of cups(g)) {
    if (c.scope !== 'playoff' || c.rounds[0]) continue;
    const upper = g.comps[c.id.replace('-REL', '')] as LeagueComp;
    const lower = lowerLeague(g, upper);
    if (!upper || !lower) continue;
    const tu = table(g, upper.id);
    const tl = table(g, lower.id);
    const up = tu[tu.length - upper.relegate - 1]?.club;
    const low = tl[lower.promote]?.club;
    if (!up || !low) continue;
    const f1: Fixture = { id: newId(g, 'f'), comp: c.id, round: 0, h: low, a: up, played: false, hg: 0, ag: 0 };
    const f2: Fixture = { id: newId(g, 'f'), comp: c.id, round: 0, h: up, a: low, played: false, hg: 0, ag: 0, first: f1.id };
    g.fixtures[f1.id] = f1;
    g.fixtures[f2.id] = f2;
    c.entrants = [up, low];
    c.rounds[0] = { name: 'Relegation', fixtures: [f1.id, f2.id], byes: [], drawn: true, twoLegs: true };
  }
}

/** Bereitet ein Kalenderereignis vor. liveClubs sind menschliche Vereine, deren Spiel live verfolgt wird. */
export function prepareEvent(g: Game, liveClubs: string[] = []): MatchdayRun | null {
  beginSquadCache(g);
  try { return prepareEventInner(g, liveClubs); } finally { endSquadCache(); }
}
function prepareEventInner(g: Game, liveClubs: string[]): MatchdayRun | null {
  if (g.phase !== 'season' || g.ev >= g.cal.length) return null;
  const e = g.cal[g.ev];
  if (e.kind === 'cup') for (const ref of e.cups ?? []) drawCupRound(g, g.comps[ref.id] as CupComp, ref.round);
  if (e.kind === 'playoff') ensurePlayoff(g);
  const fixtures = eventFixtures(g, g.ev).filter((f) => !f.played);
  const rng = rngFor(g, 'prep');
  const run: MatchdayRun = { idx: g.ev, label: e.label, matches: [], quick: [], seeds: {} };
  for (const f of fixtures) {
    const h = g.clubs[f.h];
    const a = g.clubs[f.a];
    for (const [c, o] of [[h, a], [a, h]] as const) {
      if (c.human) { repairLineup(g, c); fillSpecialRoles(g, c); }
      else aiMatchSetup(g, c, o, rng);
    }
    // Die Saat hängt auch von Aufstellung und Taktik menschlicher Manager ab: andere Entscheidungen ergeben einen anderen Spielverlauf
    const prep = [h, a].filter((c) => c.human).map((c) => `${c.lineup.xi.join(',')}|${c.lineup.bench.join(',')}|${c.lineup.roles.join(',')}|${JSON.stringify(c.tactic)}|${c.matchBonus?.fid === f.id ? c.matchBonus.level : 0}`).join('#');
    const seed = prep ? hashSeed(g.seed, g.season, f.id, 'match', prep) : hashSeed(g.seed, g.season, f.id, 'match');
    run.seeds[f.id] = seed;
    if (isActive(g, f)) {
      const att = f.neutral ? Math.round(Math.min(60000, (h.fans + a.fans) * 0.6)) : attendance(g, h, a, f, new Rng(seed ^ 0x5bd1e995)).total;
      const ctl = (c: Club): Control => (c.human ? (liveClubs.includes(c.id) ? 'live' : 'plan') : 'ai');
      run.matches.push(createMatch(g, f, seed, [ctl(h), ctl(a)], h.human || a.human, att));
    } else run.quick.push(f.id);
  }
  return run;
}

export function stepRun(run: MatchdayRun): boolean {
  let all = true;
  for (const m of run.matches) {
    if (!m.done) step(m);
    if (!m.done) all = false;
  }
  return all;
}

export function finishRun(run: MatchdayRun): void {
  for (const m of run.matches) runToEnd(m);
}

const strCache = new Map<string, number>();
function quickStrength(g: Game, clubId: string): number {
  const k = `${g.serial}:${clubId}`;
  const c = strCache.get(k);
  if (c !== undefined) return c;
  const club = g.clubs[clubId];
  const f = tacticFormation(club.tactic);
  let s = 0;
  let n = 0;
  club.lineup.xi.forEach((pid, i) => {
    if (!pid || !g.players[pid]) return;
    const p = g.players[pid];
    s += slotRating(p, f.slots[i]) * (0.75 + 0.25 * p.fit / 100);
    n++;
  });
  const v = n ? (s / n) * (n / 11) : 40;
  if (strCache.size > 5000) strCache.clear();
  strCache.set(k, v);
  return v;
}

function isKo(g: Game, f: Fixture): boolean {
  const comp = g.comps[f.comp];
  if (comp.type !== 'cup' || comp.rounds[f.round]?.group) return false;
  return !!f.first || !comp.rounds[f.round]?.twoLegs;
}

function quickResult(g: Game, f: Fixture, seed: number): void {
  const rng = new Rng(seed);
  const sh = quickStrength(g, f.h);
  const sa = quickStrength(g, f.a);
  const diff = sh - sa + (f.neutral ? 0 : 2.5);
  const lh = 1.45 * Math.exp(diff / 19);
  const la = 1.12 * Math.exp(-diff / 19);
  f.hg = rng.poisson(lh);
  f.ag = rng.poisson(la);
  if (isKo(g, f)) {
    let th = f.hg, ta = f.ag;
    if (f.first) { const f1 = g.fixtures[f.first]; th += f1.ag; ta += f1.hg; }
    if (th === ta) {
      f.et = true;
      const eh = rng.poisson(lh / 3);
      const ea = rng.poisson(la / 3);
      f.hg += eh; f.ag += ea;
      if (eh === ea) {
        const ph = rng.chance(0.5 + (sh - sa) / 200);
        f.pen = ph ? [rng.int(4, 5), rng.int(2, 3)] : [rng.int(2, 3), rng.int(4, 5)];
      }
    }
  }
  f.played = true;
  f.ev = [];
  const scorers = (clubId: string, goals: number, side: 0 | 1) => {
    const club = g.clubs[clubId];
    const fm = tacticFormation(club.tactic);
    const xi = club.lineup.xi.map((pid, i) => ({ pid, pos: fm.slots[i] })).filter((x) => x.pid && g.players[x.pid!]);
    for (const x of xi) { const p = g.players[x.pid!]; p.st.apps++; p.st.mins += 90; p.car.apps++; p.fit = clamp(p.fit - 14, 30, 100); }
    const W: Record<string, number> = { TW: 0, IV: 0.07, LV: 0.08, RV: 0.08, DM: 0.12, ZM: 0.3, LM: 0.45, RM: 0.45, OM: 0.6, ST: 1 };
    for (let i = 0; i < goals; i++) {
      const s = rng.weighted(xi, xi.map((x) => W[x.pos] * Math.pow(g.players[x.pid!].attr.sho / 50, 1.6)));
      if (!s) continue;
      const p = g.players[s.pid!];
      p.st.goals++; p.car.goals++;
      f.ev!.push({ m: rng.int(1, 90), t: 'g', side, p: p.id });
    }
    if (rng.chance(0.12) && xi.length) {
      const p = g.players[rng.pick(xi).pid!];
      if (!p.inj) p.inj = { w: rng.int(1, 5), name: rng.pick(['Zerrung', 'Prellung', 'Muskelfaserriss']) };
    }
  };
  scorers(f.h, f.hg, 0);
  scorers(f.a, f.ag, 1);
  f.ev.sort((a, b) => a.m - b.m);
  const h = g.clubs[f.h];
  const a = g.clubs[f.a];
  if (!f.neutral) {
    const att = attendance(g, h, a, f, rng);
    f.att = att.total;
    f.gate = { s: att.standing, t: att.seated, v: att.vip, inc: Math.round(att.income) };
    book(g, h, 'zuschauer', att.income);
    book(g, h, 'gastro', att.total * (1.2 + 1.3 * h.stadium.food) + att.total * 0.25 * h.stadium.parking);
  }
  matchMoney(g, f, h, a);
}

function matchMoney(g: Game, f: Fixture, h: Club, a: Club): void {
  const comp = g.comps[f.comp];
  if (comp.type === 'league') {
    const per = comp.tv / Math.max(1, (comp.clubs.length - 1) * 2);
    book(g, h, 'tv', per);
    book(g, a, 'tv', per);
    boardAfterMatch(g, h, a, f.hg, f.ag, true);
    boardAfterMatch(g, a, h, f.ag, f.hg, false);
  }
  const derby = isDerby(g, f);
  for (const [c, gf, ga, pi] of [[h, f.hg, f.ag, 0], [a, f.ag, f.hg, 1]] as const) {
    const won = gf > ga || (gf === ga && !!f.pen && f.pen[pi] > f.pen[1 - pi]);
    moodAfterMatch(c, gf, ga, derby, pi === 0);
    if (c.human) settlePress(g, c, f, won);
    if (pi === 0) recordsAfterMatch(g, f, derby);
    if (derby) {
      const opp = pi === 0 ? a : h;
      if (won) {
        c.board.conf = clamp(c.board.conf + 3, 0, 100);
        for (const p of squad(g, c.id)) p.mor = clamp(p.mor + 4, 0, 100);
        if (c.human) news(g, c.id, 'spiel', 'Derbysieg!', `${c.name} gewinnt das Derby gegen ${opp.name} ${gf}:${ga}. Die Fans feiern bis tief in die Nacht, der Vorstand ist begeistert.`);
      } else if (gf < ga && c.human) news(g, c.id, 'spiel', 'Derby verloren', `Die Niederlage gegen ${opp.name} schmerzt. Die Fans sind enttäuscht, die nächste Woche wird unruhig.`);
    }
    if (c.matchBonus?.fid === f.id) {
      const lvl = c.matchBonus.level;
      if (won) {
        const cost = matchBonusCost(g, c, lvl);
        book(g, c, 'gehalt_spieler', -cost, 'Siegprämie Mannschaft');
        for (const p of squad(g, c.id)) p.mor = clamp(p.mor + 2, 0, 100);
        if (c.human) news(g, c.id, 'finanzen', 'Siegprämie ausgezahlt', `Die Mannschaft hat gewonnen und erhält die ${MATCH_BONUS[lvl].name.toLowerCase()} über ${fmtMoney(cost)}.`);
      } else if (c.human) news(g, c.id, 'finanzen', 'Keine Siegprämie fällig', `Ohne Sieg wird die ausgelobte ${MATCH_BONUS[lvl].name.toLowerCase()} nicht ausgezahlt.`);
      c.matchBonus = null;
    }
    if (!c.sponsor) continue;
    if (gf > ga && c.sponsor.winBonus) book(g, c, 'sponsor', c.sponsor.winBonus, 'Siegprämie Sponsor');
    if (gf && c.sponsor.goalBonus) book(g, c, 'sponsor', c.sponsor.goalBonus * gf, 'Torprämie Sponsor');
  }
}

function applyResult(g: Game, f: Fixture, ms: MatchState, seed: number): void {
  const h = g.clubs[f.h];
  const a = g.clubs[f.a];
  const comp = g.comps[f.comp];
  f.played = true;
  f.hg = ms.s[0].goals;
  f.ag = ms.s[1].goals;
  if (ms.minute > 90) f.et = true;
  if (ms.pens) f.pen = ms.pens;
  f.ev = ms.evs;
  f.att = ms.att;
  const gr = grades(ms, seed);
  const tot = ms.s[0].poss + ms.s[1].poss || 1;
  if (h.human || a.human) {
    f.ticker = ms.log;
    f.grades = gr;
  }
  f.stats = { shots: [ms.s[0].shots, ms.s[1].shots], onT: [ms.s[0].onT, ms.s[1].onT], poss: [Math.round((ms.s[0].poss / tot) * 100), Math.round((ms.s[1].poss / tot) * 100)] };
  for (const pid in ms.part) {
    const p = g.players[pid];
    if (!p) continue;
    const part = ms.part[pid];
    const mins = Math.max(0, part.to - part.from);
    if (mins > 0 || part.g) {
      p.st.apps++; p.st.mins += mins; p.car.apps++;
    }
    p.st.goals += part.g; p.car.goals += part.g; p.st.assists += part.a; p.st.yel += part.y; if (part.r) p.st.red++;
    if (gr[pid] !== undefined) { p.st.gradeSum += gr[pid]; p.st.gradeN++; p.form = clamp(p.form + (3.5 - gr[pid]) * 10, 0, 100); }
    p.fit = clamp(part.endCond - 2, 25, 100);
    if (comp.type === 'league' && !part.r && part.y) {
      p.yel += part.y;
      if (p.yel % 5 === 0) { p.sus = Math.max(p.sus, 1); news(g, p.club, 'spiel', `${p.last} gesperrt`, `${playerName(p)} hat die fünfte Gelbe Karte gesehen und ist für ein Spiel gesperrt.`); }
    }
    if (part.r) {
      p.sus = Math.max(p.sus, part.y >= 2 ? 1 : 3);
      news(g, p.club, 'spiel', `${p.last} gesperrt`, `${playerName(p)} ist nach dem Platzverweis für ${p.sus} ${p.sus === 1 ? 'Spiel' : 'Spiele'} gesperrt.`);
    }
    if (part.inj) {
      const club = p.club ? g.clubs[p.club] : null;
      const physio = club ? staffLvl(club, 'physio') : 2;
      const w = Math.max(1, Math.round(part.inj.w * (1.24 - 0.08 * physio)));
      p.inj = { w, name: part.inj.name };
      if (part.inj.name === 'Kreuzbandriss' && age(p, g.season) >= 33) {
        p.retiring = true;
        news(g, p.club, 'verletzung', `Karriereende für ${p.last}`, `${playerName(p)} wird nach dem ${part.inj.name} seine Karriere am Saisonende beenden.`);
      } else news(g, p.club, 'verletzung', `${p.last} verletzt`, `${playerName(p)} fällt mit ${part.inj.name} etwa ${w} ${w === 1 ? 'Woche' : 'Wochen'} aus.`);
    }
  }
  // Sperren der nicht beteiligten Spieler abbauen, Moral anpassen
  for (const club of [h, a]) {
    const gf = club.id === h.id ? f.hg : f.ag;
    const ga = club.id === h.id ? f.ag : f.hg;
    const res = gf > ga ? 4 : gf < ga ? -4 : 0;
    for (const p of squad(g, club.id)) {
      if (p.sus > 0 && !ms.part[p.id]) p.sus--;
      p.mor = clamp(p.mor + res + (ms.part[p.id] ? 1 : !p.inj && overall(p) > 0 ? -0.6 : 0), 0, 100);
    }
  }
  if (!f.neutral) {
    const att = attendance(g, h, a, f, new Rng(seed ^ 0x5bd1e995));
    f.gate = { s: att.standing, t: att.seated, v: att.vip, inc: Math.round(att.income) };
    book(g, h, 'zuschauer', att.income, `${a.short}, ${att.total.toLocaleString('de-DE')} Zuschauer`);
    book(g, h, 'gastro', att.total * (1.2 + 1.3 * h.stadium.food) + att.total * 0.25 * h.stadium.parking);
  }
  matchMoney(g, f, h, a);
  for (const c of [h, a]) {
    if (!c.human) continue;
    const opp = c === h ? a : h;
    const gf = c === h ? f.hg : f.ag;
    const ga = c === h ? f.ag : f.hg;
    const word = f.pen ? (tieWinner(g, f) === c.id ? 'Sieg im Elfmeterschießen' : 'Niederlage im Elfmeterschießen') : gf > ga ? 'Sieg' : gf < ga ? 'Niederlage' : 'Unentschieden';
    g.lastResults.push(`${h.short} ${f.hg}:${f.ag} ${a.short}`);
    news(g, c.id, 'spiel', `${word} gegen ${opp.short}`, `${h.name} ${f.hg}:${f.ag} ${a.name}${f.et ? ' n. V.' : ''}${f.pen ? `, i. E. ${f.pen[0]}:${f.pen[1]}` : ''}. ${f.att ? `${f.att.toLocaleString('de-DE')} Zuschauer.` : ''}`);
  }
}

function cupProgress(g: Game, idx: number): void {
  const e = g.cal[idx];
  if (e.kind !== 'cup') return;
  for (const ref of e.cups ?? []) {
    const c = g.comps[ref.id] as CupComp;
    const r = c.rounds[ref.round];
    if (!r) continue;
    if (c.format === 'groups') { groupCupProgress(g, c, ref.round); continue; }
    for (const fid of r.fixtures) {
      const f = g.fixtures[fid];
      const w = tieWinner(g, f);
      if (!w) continue;
      const prize = c.prize[Math.min(ref.round, c.prize.length - 1)];
      book(g, g.clubs[w], 'praemien', prize, `${c.name}, ${r.name}`);
      const loser = w === f.h ? f.a : f.h;
      if (g.clubs[w].human) news(g, w, 'spiel', `${c.name}, eine Runde weiter`, `Prämie ${fmtMoney(prize)}.`);
      if (g.clubs[loser].human) news(g, loser, 'spiel', `${c.name}, ausgeschieden`, `Das Aus in der Runde „${r.name}“.`);
    }
    const parts = r.byes.length + r.fixtures.length;
    if (parts === 1 && r.fixtures.length === 1) {
      c.winner = tieWinner(g, g.fixtures[r.fixtures[0]]);
      if (c.winner) news(g, null, 'liga', `${g.clubs[c.winner].name} gewinnt den ${c.name}`, `Herzlichen Glückwunsch zum Titel im ${c.name}.`);
    } else drawCupRound(g, c, ref.round + 1);
  }
}

/** Schließt ein Kalenderereignis ab: Ergebnisse, Finanzen, Training, KI, Nachrichten. */
export function completeEvent(g: Game, run: MatchdayRun): void {
  beginSquadCache(g);
  try { completeEventInner(g, run); } finally { endSquadCache(); }
}
function completeEventInner(g: Game, run: MatchdayRun): void {
  resetAcc();
  g.lastResults = [];
  for (const ms of run.matches) {
    if (!ms.done) runToEnd(ms);
    applyResult(g, g.fixtures[ms.fid], ms, run.seeds[ms.fid]);
  }
  for (const fid of run.quick) quickResult(g, g.fixtures[fid], run.seeds[fid]);
  cupProgress(g, run.idx);
  makeIssue(g, run.idx);
  settleToto(g, run.idx);
  playReserveRound(g, run.idx);
  weekly(g);
  investWeekly(g);
  weeklyAchievements(g);
  g.serial++;
  g.ev++;
  if (g.ev >= g.cal.length) endSeason(g);
  else schedulePress(g);
}

function weekly(g: Game): void {
  const E = seasonEvents(g);
  const rng = rngFor(g, 'week');
  const byClub = new Map<string, Player[]>();
  const free: Player[] = [];
  for (const id in g.players) {
    const p = g.players[id];
    if (p.retired || p.youth) continue;
    if (p.club) { const arr = byClub.get(p.club) ?? []; arr.push(p); byClub.set(p.club, arr); }
    else free.push(p);
  }
  const leagueEventsPlayed = g.cal.slice(0, g.ev + 1).filter((e) => e.kind === 'league').length;
  const positions = new Map<string, number>();
  for (const l of leagues(g)) table(g, l.id).forEach((r, i) => positions.set(r.club, 1 - i / Math.max(1, l.clubs.length - 1)));
  for (const club of Object.values(g.clubs)) {
    const ps = byClub.get(club.id) ?? [];
    book(g, club, 'gehalt_spieler', -salariesTotal(g, club) / E);
    book(g, club, 'gehalt_stab', -staffTotal(club) / E);
    book(g, club, 'unterhalt', -upkeep(club) / E);
    book(g, club, 'jugend', -youthFunding(g, club) / E);
    if (club.sponsor) book(g, club, 'sponsor', club.sponsor.perSeason / E);
    for (const b of club.boards ?? []) book(g, club, 'werbung', b.perSeason / E);
    if (club.naming) book(g, club, 'namensrecht', club.naming.perSeason / E);
    const st = club.stadium;
    if (st.museum) club.fans += st.museum * 3;
    if (st.hotel || st.museum) book(g, club, 'erlebnis', ((st.hotel ?? 0) * (900_000 + club.rep * 18_000) + (st.museum ?? 0) * (250_000 + club.fans * 6)) * coefOf(g, club) / E);
    const succ = 0.75 + 0.5 * (positions.get(club.id) ?? 0.5);
    book(g, club, 'fanartikel', club.fans * 1.5 * (1 + 0.35 * club.stadium.shop) * succ * coefOf(g, club) * moodFactor(club));
    { const r = refPrices(g, club); moodWeekly(club, (club.prices.standing / r.standing + club.prices.seated / r.seated) / 2); }
    if (club.fin.loan > 0) book(g, club, 'zinsen', -(club.fin.loan * club.fin.loanRate) / E, 'Kreditzinsen');
    if (club.fin.bal < 0) book(g, club, 'zinsen', (club.fin.bal * 0.1) / E, 'Überziehungszinsen');
    else book(g, club, 'zinsertrag', (club.fin.bal * GIRO_RATE) / E);
    bankWeekly(g, club, E);
    progressBuilds(g, club);
    weeklyTraining(g, club, ps, rng, leagueEventsPlayed);
    for (const p of ps) {
      if (!p.inj) continue;
      const reha = club.stadium.reha ?? 0;
      p.inj.w -= p.inj.w > 1 && (reha >= 2 || (reha === 1 && g.ev % 2 === 0)) ? 2 : 1;
      if (p.inj.w <= 0) { p.inj = null; p.fit = Math.min(p.fit, 75); news(g, club.id, 'verletzung', `${p.last} wieder fit`, `${playerName(p)} steht wieder zur Verfügung.`); }
    }
    if (club.fin.bal < -loanLimit(club) * 0.8) {
      club.board.conf = clamp(club.board.conf - 1.5, 0, 100);
      if (club.human && g.ev % 4 === 0) news(g, club.id, 'finanzen', 'Der Vorstand ist besorgt', `Der Kontostand liegt bei ${fmtMoney(club.fin.bal)}. Ohne Gegenmaßnahmen droht im Lizenzverfahren ein Punktabzug.`);
    }
    aiFinancialEmergency(g, club);
    releaseSurplus(g, club);
  }
  weeklyTraining(g, null, free, rng, 0);
  for (const p of free) if (p.inj) { p.inj.w--; if (p.inj.w <= 0) p.inj = null; }
  // Transfers
  if (windowOpen(g)) {
    aiTransfers(g, rng, 0.16);
    aiOffersForListed(g, rng);
  } else {
    // außerhalb des Fensters nur vereinslose Spieler und Spieler von der Transferliste
    if (rng.chance(0.3)) aiTransfers(g, rng, 0.05);
    aiOffersForListed(g, rng);
  }
  fillSquads(g, rng);
  let faCount = 0;
  for (const id in g.players) if (!g.players[id].club && !g.players[id].youth) faCount++;
  for (let i = faCount; i < 40; i++) addFreeAgent(g, rng);
  // Die Prüfung läuft vor dem Weiterzählen des Termins, deshalb schon bei Gleichstand ablaufen lassen
  for (const o of g.offers) if (o.status === 'offen' && o.expires <= g.serial) o.status = 'abgelaufen';
  if (g.offers.length > 200) g.offers = g.offers.filter((o) => o.status === 'offen' || o.created > g.serial - 10);
  if (g.ev % 6 === 5) for (const id in g.players) updateValue(g, g.players[id]);
  if (g.ev === g.cal.length - 6) aiRenewals(g);
  if (g.ev === g.cal.length - 10) {
    for (const h of g.humans) {
      const exp = squad(g, h.club).filter((p) => p.con && p.con.until <= g.season && !p.loan);
      if (exp.length) news(g, h.club, 'vertrag', 'Auslaufende Verträge', `Am Saisonende laufen ${exp.length} Verträge aus: ${exp.map((p) => p.last).join(', ')}. Verlängern Sie rechtzeitig im Kader.`);
    }
  }
  // Merkliste: melden, wenn ein gemerkter Spieler zu haben ist
  for (const h of g.humans) {
    const c = g.clubs[h.club];
    if (!c?.watch) continue;
    for (const pid in c.watch) {
      const p = g.players[pid];
      if (!p || p.retired) { delete c.watch[pid]; continue; }
      const avail = !p.club || !!p.listed || (!!p.con && p.con.until <= g.season && g.ev >= g.cal.length - 12);
      if (avail && c.watch[pid] === 1 && p.club !== c.id) {
        c.watch[pid] = 2;
        news(g, c.id, 'transfer', 'Spieler der Merkliste ist zu haben', !p.club ? `${p.first} ${p.last} ist vereinslos und kann sofort verpflichtet werden.` : p.listed ? `${p.first} ${p.last} steht bei ${g.clubs[p.club].name} für ${fmtMoney(p.listed)} auf der Transferliste.` : `Der Vertrag von ${p.first} ${p.last} läuft zum Saisonende aus.`);
      } else if (!avail && c.watch[pid] === 2) c.watch[pid] = 1;
    }
  }
  // Zur Winterpause neue vereinslose Spieler (Trainingslager zählen über die ganze Saison)
  const W = g.cal.filter((x) => x.kind === 'league').length;
  if (g.cal[g.ev]?.week === Math.floor(W / 2) - 1 && g.cal[g.ev]?.kind === 'league') {
    const fa = Object.values(g.players).filter((p) => !p.club && !p.youth).length;
    for (let i = fa; i < 60; i++) addFreeAgent(g, rng);
  }
  // Vorstand
  for (const h of g.humans) {
    const club = g.clubs[h.club];
    if (!club || h.sacked) continue;
    weeklyOffers(g, club);
    const a = getAcc(club.id);
    club.fin.weeks.push({ label: g.cal[g.ev]?.label ?? '', inc: a.inc, exp: a.exp, bal: club.fin.bal });
    if (club.fin.weeks.length > 60) club.fin.weeks.shift();
    if (g.ev > g.cal.length / 3 && club.board.conf < 10) sack(g, h, 'Nach der sportlichen Talfahrt hat der Vorstand die Reißleine gezogen.');
  }
}

export function sack(g: Game, h: Human, reason: string): void {
  const old = g.clubs[h.club];
  old.human = false;
  old.manager = '';
  old.board.conf = 55;
  h.rep = clamp(h.rep - 10, 1, 99);
  const rng = rngFor(g, 'jobs', h.name);
  const active = new Set(g.countries.filter((c) => c.active).map((c) => c.id));
  const cands = Object.values(g.clubs).filter((c) => !c.human && c.id !== old.id && active.has(c.country) && c.rep <= h.rep + 12).sort((a, b) => b.rep - a.rep).slice(0, 12);
  const offers = rng.shuffle(cands).slice(0, 3).map((c) => c.id);
  h.sacked = { offers };
  h.history.push({ season: g.season, club: old.id, league: old.league, pos: 0, note: 'Entlassen' });
  g.news.push({ id: ++g.newsId, serial: g.serial, label: g.cal[g.ev]?.label ?? '', club: old.id, cat: 'vorstand', title: 'Entlassen', text: `${reason} Sie sind nicht mehr Manager von ${old.name}.${offers.length ? ' Es liegen Angebote anderer Vereine vor.' : ''}` });
}

export function acceptJob(g: Game, h: Human, clubId: string): string | null {
  if (!h.sacked || !h.sacked.offers.includes(clubId)) return 'Dieses Angebot liegt nicht vor.';
  const club = g.clubs[clubId];
  if (club.human) return 'Dieser Verein hat bereits einen Manager.';
  const oldClub = h.club;
  club.human = true;
  club.manager = h.name;
  h.club = clubId;
  h.sacked = null;
  club.board.conf = 60;
  if (!club.sponsor) club.sponsorOffers = makeSponsorOffers(g, club);
  for (const n of g.news) if (n.club === oldClub) n.read = true;
  news(g, clubId, 'vorstand', `Willkommen bei ${club.name}`, `Ihr neues Ziel lautet „${OBJ_NAMES[club.board.obj]}“ (mindestens Platz ${club.board.target}).`);
  return null;
}

// ---------- Saisonende ----------
function endSeason(g: Game): void {
  g.phase = 'end';
  const summary: SeasonSummary = { season: g.season, leagues: [], cups: [], topScorers: [] };
  const lines: string[] = [];
  for (const l of leagues(g)) {
    const t = table(g, l.id);
    const n = t.length;
    // Fernsehgeld nach Platzierung
    t.forEach((r, i) => book(g, g.clubs[r.club], 'tv', l.tv * 0.6 * (n - 1 - i) / Math.max(1, n - 1), 'Fernsehgeld nach Platzierung'));
    // Prämien für besondere Erfolge: Meister und Plätze direkt dahinter
    [0.35, 0.15, 0.08].forEach((share, i) => { if (t[i]) book(g, g.clubs[t[i].club], 'praemien', roundMoney(l.tv * share), i === 0 ? 'Meisterprämie' : `Prämie für Platz ${i + 1}`); });
    const lower = lowerLeague(g, l);
    const relegated = l.relegate && lower ? t.slice(n - l.relegate).map((r) => r.club) : [];
    const promoted = l.promote ? t.slice(0, l.promote).map((r) => r.club) : [];
    summary.leagues.push({ id: l.id, name: l.name, champion: t[0].club, table: t.map((r) => ({ club: r.club, pts: r.pts, gd: r.gd })), promoted, relegated });
    // Torjäger
    const scorers = Object.values(g.players).filter((p) => p.club && l.clubs.includes(p.club) && p.st.goals > 0).sort((a, b) => b.st.goals - a.st.goals).slice(0, 3);
    for (const p of scorers) summary.topScorers.push({ player: p.id, name: playerName(p), club: p.club!, goals: p.st.goals, league: l.id });
    for (const r of t) g.clubs[r.club].history.push({ season: g.season, league: l.id, pos: t.indexOf(r) + 1 });
  }
  for (const c of cups(g)) summary.cups.push({ id: c.id, name: c.name, winner: c.scope === 'playoff' ? (c.rounds[0] ? tieWinner(g, g.fixtures[c.rounds[0].fixtures[1]]) : null) : c.winner });
  g.history.push(summary);
  evaluateChallenges(g, summary);
  seasonRecords(g, summary);
  payDividends(g);
  if (g.history.length > 30) g.history.shift();
  const sackedNames: string[] = [];
  for (const h of g.humans) {
    if (h.sacked) continue;
    const club = g.clubs[h.club];
    const l = g.comps[club.league] as LeagueComp;
    const t = table(g, l.id);
    const pos = t.findIndex((r) => r.club === club.id) + 1;
    const met = pos <= club.board.target;
    lines.push(`${club.name} beendet die Saison in der ${l.name} auf Platz ${pos}.`);
    lines.push(`Saisonziel „${OBJ_NAMES[club.board.obj]}“ (Platz ${club.board.target}) ${met ? 'erreicht' : 'verfehlt'}.`);
    club.board.conf = clamp(club.board.conf + (met ? 15 + (club.board.target - pos) * 2 : -10 - (pos - club.board.target) * 4), 0, 100);
    h.rep = clamp(h.rep + (met ? 5 : -6) + (pos === 1 ? 8 : 0), 1, 99);
    for (const c of summary.cups) if (c.winner === club.id) { h.rep = clamp(h.rep + 5, 1, 99); lines.push(`Titelgewinn im ${c.name}!`); }
    h.history.push({ season: g.season, club: club.id, league: l.id, pos, note: met ? 'Ziel erreicht' : 'Ziel verfehlt' });
    lines.push(`Kontostand ${fmtMoney(club.fin.bal)}, Vertrauen des Vorstands ${Math.round(club.board.conf)} von 100.`);
    if (club.board.conf < 25) { sack(g, h, 'Der Vorstand ist mit der Saison nicht zufrieden.'); sackedNames.push(h.name); }
  }
  for (const s of summary.leagues) lines.push(`Meister der ${s.name} ist ${g.clubs[s.champion].name}.`);
  for (const c of summary.cups) if (c.winner) lines.push(`${c.name} gewonnen von ${g.clubs[c.winner].name}.`);
  g.review = { season: g.season, lines, verdict: sackedNames.length ? 'Entlassung' : 'Weiter geht es', sacked: sackedNames };
}

// ---------- Saisonwechsel ----------
export function newSeason(g: Game): void {
  if (g.phase !== 'end') return;
  const rng = rngFor(g, 'newseason');
  // Auf- und Abstieg inklusive Relegation
  const moves: { club: string; to: string }[] = [];
  for (const l of leagues(g)) {
    const lower = lowerLeague(g, l);
    if (!lower) continue;
    const tu = table(g, l.id);
    const tl = table(g, lower.id);
    const down = tu.slice(tu.length - l.relegate).map((r) => r.club);
    const up = tl.slice(0, lower.promote).map((r) => r.club);
    for (const c of down) moves.push({ club: c, to: lower.id });
    for (const c of up) moves.push({ club: c, to: l.id });
    const rel = g.comps[`${l.id}-REL`] as CupComp | undefined;
    if (rel?.rounds[0]) {
      const w = tieWinner(g, g.fixtures[rel.rounds[0].fixtures[1]]);
      const [upper, low] = rel.entrants;
      if (w === low) { moves.push({ club: low, to: l.id }); moves.push({ club: upper, to: lower.id }); }
    }
  }
  for (const m of moves) {
    const c = g.clubs[m.club];
    const from = g.comps[c.league] as LeagueComp;
    from.clubs = from.clubs.filter((x) => x !== c.id);
    (g.comps[m.to] as LeagueComp).clubs.push(c.id);
    const up = (g.comps[m.to] as LeagueComp).tier < from.tier;
    c.league = m.to;
    c.rep = clamp(c.rep + (up ? 6 : -6), 1, 99);
    c.fans = Math.round(c.fans * (up ? 1.12 : 0.9));
    if (up) book(g, c, 'praemien', roundMoney((g.comps[m.to] as LeagueComp).tv * 0.25), 'Aufstiegsprämie');
    if (!up && c.sponsor?.global) {
      news(g, c.id, 'finanzen', 'Weltkonzern steigt aus', `${c.sponsor.name} beendet den Vertrag nach dem Abstieg. Wählen Sie einen neuen Hauptsponsor.`);
      c.sponsor = null;
    }
    news(g, c.id, 'liga', up ? 'Aufstieg!' : 'Abstieg', up ? `${c.name} spielt in der kommenden Saison in der ${(g.comps[m.to] as LeagueComp).name}.` : `${c.name} muss in die ${(g.comps[m.to] as LeagueComp).name}.`);
  }
  // Kontinentalpokal Qualifikation
  const qualified: string[] = [];
  const qualified2: string[] = [];
  for (const l of leagues(g)) if (l.tier === 1 && l.euro > 0) {
    const t = table(g, l.id);
    qualified.push(...t.slice(0, l.euro).map((r) => r.club));
    qualified2.push(...t.slice(l.euro, l.euro * 2).map((r) => r.club));
  }
  for (const id of qualified) book(g, g.clubs[id], 'praemien', INTL_DEFS[0].startMoney, `Startgeld ${INTL_DEFS[0].name}`);
  for (const id of qualified2) book(g, g.clubs[id], 'praemien', INTL_DEFS[1].startMoney, `Startgeld ${INTL_DEFS[1].name}`);
  // Lizenzverfahren
  for (const c of Object.values(g.clubs)) {
    bankSeasonEnd(g, c);
    c.deduct = 0;
    if (c.fin.bal < -2 * loanLimit(c)) {
      // Insolvenzverfahren: Gläubiger verzichten auf einen Teil, Spieler auf Gehalt, dafür Punktabzug
      const before = c.fin.bal;
      c.fin.bal = -Math.round(loanLimit(c) * 0.5);
      for (const p of squad(g, c.id)) if (p.con) p.con.sal = Math.round(p.con.sal * 0.75);
      c.deduct = 9;
      c.rep = clamp(c.rep - 8, 1, 99);
      c.board.conf = clamp(c.board.conf - 30, 0, 100);
      news(g, c.id, 'finanzen', 'Insolvenzverfahren', `${c.name} musste Insolvenz anmelden. Schulden von ${fmtMoney(before)} wurden teilweise erlassen, alle Spieler verzichten auf 25 % ihres Gehalts, und die neue Saison beginnt mit 9 Punkten Abzug.`);
      if (!c.human) news(g, null, 'liga', `Insolvenz bei ${c.name}`, `${c.name} startet nach einem Insolvenzverfahren mit 9 Punkten Abzug.`);
    } else if (c.fin.bal < -loanLimit(c)) {
      c.deduct = 6;
      c.board.conf = clamp(c.board.conf - 15, 0, 100);
      news(g, c.id, 'finanzen', 'Lizenz nur unter Auflagen', `Wegen hoher Schulden (${fmtMoney(c.fin.bal)}) startet ${c.name} mit 6 Punkten Abzug in die neue Saison.`);
    }
  }
  // Verträge, Leihen, Karriereende
  const season = g.season;
  for (const id of Object.keys(g.players)) {
    const p = g.players[id];
    if (p.youth && !p.club) { delete g.players[id]; continue; }
    if (p.loan && p.loan.until <= season) {
      const back = g.clubs[p.loan.from];
      const cur = p.club ? g.clubs[p.club] : null;
      if (cur) removeFrom(cur, p.id);
      p.club = back ? back.id : null;
      p.loan = null;
      if (back?.human) news(g, back.id, 'transfer', `${p.last} kehrt zurück`, `Die Leihe von ${playerName(p)} ist beendet.`);
    }
    const ag = age(p, season + 1);
    let retire = !!p.retiring;
    if (!retire && ag >= 34) retire = rng.chance(0.3 + 0.18 * (ag - 34));
    if (!retire && ag >= 31 && overall(p) < 45) retire = rng.chance(0.35);
    if (!retire && !p.club && ag >= 33) retire = rng.chance(0.5);
    if (retire) {
      if (p.club) { removeFrom(g.clubs[p.club], p.id); news(g, p.club, 'verein', `${p.last} hört auf`, `${playerName(p)} beendet mit ${ag} Jahren seine Karriere.`); }
      delete g.players[id];
      continue;
    }
    if (p.club && p.con && p.con.until <= season) {
      const c = g.clubs[p.club];
      removeFrom(c, p.id);
      news(g, c.id, 'vertrag', `${p.last} verlässt den Verein`, `Der Vertrag von ${playerName(p)} ist ausgelaufen.`);
      p.club = null; p.con = null; p.listed = null; p.loanList = false;
    }
    // Saisonstatistik zurücksetzen
    if (p.st.apps) p.car.seasons++;
    p.st = emptyStats();
    p.resApps = 0;
    p.ovrStart = Math.round(overall(p) * 10) / 10;
    p.yel = 0;
    p.sus = 0;
    p.listed = p.listed ?? null;
    if (age(p, season + 1) <= 23) p.pot = clamp(p.pot + rng.int(-3, 3), overall(p), 95);
  }
  for (const c of Object.values(g.clubs)) {
    c.fin.lastSeason = c.fin.season;
    c.fin.season = {};
    c.scouted = {};
    c.camp = false;
    c.camps = 0;
    c.mood = Math.round(60 + (((c.mood ?? 60) - 60) * 0.5));
    c.campSerial = undefined;
    if (c.sponsor && c.sponsor.until < season + 1) c.sponsor = null;
    c.boards = (c.boards ?? []).filter((b) => b.until >= season + 1);
    c.boardOffers = [];
    if (c.naming && c.naming.until < season + 1) {
      const old = c.naming.arena;
      endNaming(c);
      news(g, c.id, 'finanzen', 'Namensrechte ausgelaufen', `Der Vertrag für „${old}“ ist ausgelaufen. Das Stadion heißt wieder ${c.stadium.name}. Neue Partner melden sich bestimmt.`);
    }
  }
  g.season++;
  assignRivals(g);
  realtySeason(g);
  g.offers = [];
  g.talks = {};
  // Jugend
  for (const c of Object.values(g.clubs)) {
    const youth = youthIntake(g, c, rng);
    if (c.human) {
      c.youthIntake = youth.map((p) => p.id);
      news(g, c.id, 'jugend', 'Neue Talente aus der Jugend', `${youth.length} Nachwuchsspieler warten auf eine Entscheidung. Übernehmen Sie sie unter Verein, Jugend, bevor die Saison beginnt.`);
    } else {
      const sorted = youth.sort((a, b) => b.pot - a.pot);
      for (const p of sorted.slice(0, squad(g, c.id).length < 22 ? 2 : 1)) { p.club = c.id; p.youth = false; p.con = { sal: 20_000, until: g.season + 2 }; }
      for (const p of sorted) if (p.youth) delete g.players[p.id];
    }
  }
  // Vereinslose auffüllen
  const freeAgents = Object.values(g.players).filter((p) => !p.club && !p.youth).sort((a, b) => overall(b) - overall(a) || b.born - a.born);
  for (const p of freeAgents.slice(160)) delete g.players[p.id];
  const freeCount = Math.min(160, freeAgents.length);
  for (let i = freeCount; i < 120; i++) addFreeAgent(g, rng);
  for (const id in g.players) updateValue(g, g.players[id]);
  // Wettbewerbe
  for (const c of g.countries) if (c.cup) (g.comps[c.cup] as CupComp).entrants = c.leagues.flatMap((lid) => (g.comps[lid] as LeagueComp).clubs);
  if (g.intlCup) delete g.comps[g.intlCup];
  setupIntlCups(g, qualified, qualified2);
  setupPlayoffs(g);
  buildSeasonSchedule(g);
  for (const c of Object.values(g.clubs)) {
    setObjective(g, c);
    c.board.conf = clamp(50 + (c.board.conf - 50) * 0.5, 30, 80);
    if (c.human) {
      if (!c.sponsor) c.sponsorOffers = makeSponsorOffers(g, c);
      c.boardOffers = makeBoardOffers(g, c);
      c.namingOffers = c.naming ? [] : makeNamingOffers(g, c);
      repairLineup(g, c);
    } else autoLineup(g, c, false);
  }
  fillSquads(g, rng);
  for (const c of Object.values(g.clubs)) if (!c.human) autoLineup(g, c, false);
  g.phase = 'pre';
  g.ev = 0;
  g.review = null;
  g.serial++;
  for (const h of g.humans) {
    if (h.sacked) continue;
    const c = g.clubs[h.club];
    news(g, c.id, 'vorstand', `Saison ${g.season}/${String(g.season + 1).slice(2)}`, `Neues Saisonziel „${OBJ_NAMES[c.board.obj]}“ (mindestens Platz ${c.board.target}).${c.sponsor ? '' : ' Wählen Sie einen Hauptsponsor.'}`);
  }
}

function removeFrom(c: Club, pid: string): void {
  c.lineup.xi = c.lineup.xi.map((x) => (x === pid ? null : x));
  c.lineup.bench = c.lineup.bench.filter((x) => x !== pid);
}

function addFreeAgent(g: Game, rng: Rng, fixedPos?: Pos, level?: number): Player {
  const nat = rng.pick(['GER', 'ENG', 'ESP', 'ITA', 'FRA', ...FOREIGN_POOL]);
  const pos = fixedPos ?? rng.pick(['TW', 'IV', 'IV', 'LV', 'RV', 'DM', 'ZM', 'ZM', 'LM', 'RM', 'OM', 'ST', 'ST'] as const);
  const ag = rng.int(22, 33);
  const ovr = clamp(Math.round(rng.normal(level ?? 54, level ? 3 : 8)), 35, level ? 80 : 72);
  const attr = genAttrs(rng, pos, ovr);
  const pot = genPotential(rng, ovr, ag);
  const id = `p${g.nextId++}`;
  g.players[id] = {
    id, first: rng.pick(FIRST[nat] ?? FIRST.GER), last: rng.pick(LAST[nat] ?? LAST.GER), nat, born: g.season - ag, pos, attr, pot,
    fit: 85, form: 50, mor: 55, inj: null, sus: 0, yel: 0, club: null, con: null, val: modelValue(ovr, pot, ag, 0),
    src: { attr: 'generiert', val: 'modell', con: 'generiert' }, st: emptyStats(), car: { apps: 0, goals: 0, seasons: 0 },
  };
  invalidateSquads();
  return g.players[id];
}

function fillSquads(g: Game, rng: Rng): void {
  for (const c of Object.values(g.clubs)) {
    if (c.human) continue;
    const lvl = squad(g, c.id).map(overall).sort((a, b) => b - a).slice(0, 14);
    const level = lvl.length ? lvl.reduce((a, b) => a + b, 0) / lvl.length : 50;
    ensureSquadMinimum(g, c, rng, (pos) => addFreeAgent(g, rng, pos, level - 5));
  }
}

/** Wechsel von der Vorbereitung in die Saison. */
export function startSeason(g: Game): void {
  if (g.phase !== 'pre') return;
  beginSquadCache(g);
  try { startSeasonInner(g); } finally { endSquadCache(); }
}
function startSeasonInner(g: Game): void {
  const rng = rngFor(g, 'start');
  for (const c of Object.values(g.clubs)) {
    if (c.human) {
      if (!c.sponsor) {
        const offers = c.sponsorOffers.length ? c.sponsorOffers : makeSponsorOffers(g, c);
        c.sponsor = offers[0];
        news(g, c.id, 'finanzen', 'Sponsor automatisch gewählt', `Da kein Sponsor gewählt war, hat der Vorstand ${c.sponsor.name} unterschrieben.`);
      }
      if ((c.boards ?? []).length === 0) {
        const n = fillBoards(g, c);
        if (n) news(g, c.id, 'finanzen', 'Bandenwerbung vergeben', `Da keine Werbeflächen vergeben waren, hat der Vorstand ${n} Verträge für Bandenwerbung abgeschlossen.`);
      }
      for (const pid of [...c.youthIntake]) delete g.players[pid];
      c.youthIntake = [];
    } else aiSeasonStart(g, c, rng);
  }
  aiTransfers(g, rng, 0.85);
  aiTransfers(g, rng, 0.6);
  fillSquads(g, rng);
  g.phase = 'season';
  g.ev = 0;
  g.serial++;
  for (const c of Object.values(g.clubs)) if (!c.human) autoLineup(g, c, false);
}

/** Ein Schritt im Spielablauf ohne Live-Ansicht. */
/** Laufend neue Angebote für freie Werbeflächen und für die Namensrechte am Stadion. */
function weeklyOffers(g: Game, club: Club): void {
  const rng = rngFor(g, 'offers', club.id, g.season, g.ev);
  const free = boardSlots(club) - (club.boards ?? []).length;
  // ältere Angebote verfallen nach etwa acht Wochen
  club.boardOffers = (club.boardOffers ?? []).filter((o) => (o.at ?? g.serial) > g.serial - 8);
  // Solange Flächen frei sind, kommt jede Woche ein Angebot, sonst gelegentlich eines zum Austausch
  const count = free > 0 ? (rng.chance(0.3) ? 2 : 1) : rng.chance(0.45) ? 1 : 0;
  for (let k = 0; k < count; k++) {
    const o = newBoardOffer(g, club, k);
    if (o) {
      club.boardOffers = [...(club.boardOffers ?? []), o];
      // höchstens acht offene Angebote, die ältesten verfallen
      if (club.boardOffers.length > 8) club.boardOffers = [...club.boardOffers].sort((x, y) => (y.at ?? 0) - (x.at ?? 0)).slice(0, 8);
      club.boardOffers.sort((x, y) => y.perSeason - x.perSeason);
      if (o.perSeason > (club.boards ?? []).reduce((m, b) => Math.max(m, b.perSeason), 0) * 1.15 && rng.chance(0.6)) {
        news(g, club.id, 'finanzen', 'Lukratives Werbeangebot', `${o.name} möchte für ${fmtMoney(o.perSeason)} pro Saison eine Bandenfläche mieten. ${free === 1 ? 'Eine Fläche ist' : `${free} Flächen sind`} noch frei.`);
      }
    }
  }
  if (!club.naming && rng.chance(0.12)) {
    const offers = club.namingOffers ?? [];
    const o = makeNamingOffers(g, club, 1, offers.length)[0];
    if (o && !offers.some((x) => x.sponsor === o.sponsor)) {
      club.namingOffers = [...offers, o].sort((x, y) => (y.at ?? 0) - (x.at ?? 0)).slice(0, 4).sort((x, y) => y.perSeason - x.perSeason);
      news(g, club.id, 'finanzen', 'Angebot für den Stadionnamen', `${o.sponsor} bietet ${fmtMoney(o.perSeason)} pro Saison über ${o.years} Jahre, wenn Ihr Stadion künftig „${o.arena}“ heißt.`);
    }
  }
}

export function advance(g: Game): MatchdayRun | null {
  if (g.phase === 'pre') { startSeason(g); return null; }
  if (g.phase === 'end') { newSeason(g); return null; }
  const run = prepareEvent(g, []);
  if (!run) return null;
  finishRun(run);
  completeEvent(g, run);
  return run;
}

export { roundMoney };
