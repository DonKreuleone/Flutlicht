// Vereinsrekorde, Hall of Fame und Erfolge der Manager.
import type { Club, Fixture, Game, Human, LeagueComp, SeasonSummary } from './types';
import { overall, playerName, fmtMoney } from './model';
import { squad } from './lineup';
import { capacity, news, bankAssets } from './economy';

export interface RecordEntry { v: number; text: string; season: number }
export type RecordKey = 'bigWin' | 'worstLoss' | 'attendance' | 'buy' | 'sell' | 'scorer' | 'unbeaten' | 'points';
export const RECORD_NAMES: Record<RecordKey, string> = {
  bigWin: 'Höchster Sieg', worstLoss: 'Höchste Niederlage', attendance: 'Zuschauerrekord', buy: 'Rekordeinkauf', sell: 'Rekordverkauf',
  scorer: 'Meiste Saisontore eines Spielers', unbeaten: 'Längste Serie ohne Niederlage', points: 'Meiste Punkte in einer Saison',
};

export interface Achievement { id: string; name: string; desc: string }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'ersterSieg', name: 'Der erste Dreier', desc: 'Das erste Pflichtspiel gewonnen.' },
  { id: 'derbysieg', name: 'Herrscher der Region', desc: 'Ein Derby gewonnen.' },
  { id: 'kantersieg', name: 'Schützenfest', desc: 'Mit fünf oder mehr Toren Unterschied gewonnen.' },
  { id: 'serie10', name: 'Unbezwingbar', desc: 'Zehn Pflichtspiele in Folge ohne Niederlage.' },
  { id: 'ausverkauft', name: 'Volles Haus', desc: 'Ein Heimspiel vor ausverkauftem Stadion.' },
  { id: 'arena50', name: 'Arena', desc: 'Ein Stadion mit mindestens 50.000 Plätzen.' },
  { id: 'tempel', name: 'Fußballtempel', desc: 'Ein Stadion mit mindestens 100.000 Plätzen.' },
  { id: 'rekordtransfer', name: 'Großeinkauf', desc: 'Einen Spieler für mindestens 30 Mio. € verpflichtet.' },
  { id: 'millionen', name: 'Schatzmeister', desc: 'Mindestens 100 Mio. € Vermögen bei der Bank.' },
  { id: 'talent', name: 'Juwelenschleifer', desc: 'Ein Ausnahmetalent aus der eigenen Jugend im Kader.' },
  { id: 'europa', name: 'Europäische Nächte', desc: 'Ein Spiel im Kontinentalpokal bestritten.' },
  { id: 'pokal', name: 'Pokalheld', desc: 'Den Landespokal gewonnen.' },
  { id: 'aufstieg', name: 'Fahrstuhl nach oben', desc: 'Mit dem eigenen Verein aufgestiegen.' },
  { id: 'meister', name: 'Meistermacher', desc: 'Eine Meisterschaft gewonnen.' },
  { id: 'meisterOben', name: 'Die Schale', desc: 'Meister in der höchsten Liga.' },
  { id: 'treue', name: 'Vereinslegende', desc: 'Fünf Saisons beim selben Verein.' },
  { id: 'challenge', name: 'Krisenmanager', desc: 'Eine Herausforderung gemeistert.' },
];

function setRecord(c: Club, k: RecordKey, v: number, text: string, season: number, lower = false): void {
  const r = c.records ?? {};
  const cur = r[k];
  if (!cur || (lower ? v < cur.v : v > cur.v)) { r[k] = { v, text, season }; c.records = r; }
}

export function unlock(g: Game, h: Human, id: string): void {
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a) return;
  const got = h.ach ?? {};
  if (got[id]) return;
  got[id] = { season: g.season };
  h.ach = got;
  news(g, h.club, 'verein', `Erfolg freigeschaltet: ${a.name}`, a.desc);
}

/** Nach jedem Pflichtspiel: Rekorde und Erfolge. */
export function recordsAfterMatch(g: Game, f: Fixture, derby: boolean): void {
  const h = g.clubs[f.h], a = g.clubs[f.a];
  for (const [c, o, gf, ga, home] of [[h, a, f.hg, f.ag, true], [a, h, f.ag, f.hg, false]] as const) {
    const label = `${gf}:${ga} ${home ? 'gegen' : 'bei'} ${o.short}`;
    if (gf - ga >= 2) setRecord(c, 'bigWin', gf - ga + gf / 100, label, g.season);
    if (ga - gf >= 2) setRecord(c, 'worstLoss', ga - gf + ga / 100, label, g.season);
    const runs = c.runs ?? { unbeaten: 0 };
    runs.unbeaten = gf >= ga ? runs.unbeaten + 1 : 0;
    c.runs = runs;
    if (runs.unbeaten >= 5) setRecord(c, 'unbeaten', runs.unbeaten, `${runs.unbeaten} Spiele`, g.season);
    if (home && f.att) setRecord(c, 'attendance', f.att, `${f.att.toLocaleString('de-DE')} gegen ${o.short}`, g.season);
    if (!c.human) continue;
    for (const hu of g.humans) {
      if (hu.club !== c.id || hu.sacked) continue;
      if (gf > ga) unlock(g, hu, 'ersterSieg');
      if (gf > ga && derby) unlock(g, hu, 'derbysieg');
      if (gf - ga >= 5) unlock(g, hu, 'kantersieg');
      if (runs.unbeaten >= 10) unlock(g, hu, 'serie10');
      if (home && f.att && f.att >= capacity(c) * 0.995) unlock(g, hu, 'ausverkauft');
      { const cc = g.comps[f.comp]; if (cc?.type === 'cup' && cc.scope === 'intl') unlock(g, hu, 'europa'); }
    }
  }
}

/** Nach einem Transfer. */
export function recordsAfterTransfer(g: Game, name: string, fee: number, buyer: Club, seller: Club | null): void {
  if (fee <= 0) return;
  setRecord(buyer, 'buy', fee, `${name} für ${fmtMoney(fee)}${seller ? ` von ${seller.short}` : ''}`, g.season);
  if (seller) setRecord(seller, 'sell', fee, `${name} für ${fmtMoney(fee)} an ${buyer.short}`, g.season);
  if (fee >= 30_000_000) for (const h of g.humans) if (h.club === buyer.id && !h.sacked) unlock(g, h, 'rekordtransfer');
}

/** Wöchentliche Prüfung von Zustands-Erfolgen. */
export function weeklyAchievements(g: Game): void {
  for (const h of g.humans) {
    if (h.sacked) continue;
    const c = g.clubs[h.club];
    if (!c) continue;
    const cap = capacity(c);
    if (cap >= 50_000) unlock(g, h, 'arena50');
    if (cap >= 100_000) unlock(g, h, 'tempel');
    if (bankAssets(c) >= 100_000_000) unlock(g, h, 'millionen');
    if (squad(g, c.id).some((p) => p.prodigy)) unlock(g, h, 'talent');
  }
}

/** Zum Saisonende: Torjäger- und Punkterekorde, Titel als Erfolge. */
export function seasonRecords(g: Game, sum: SeasonSummary): void {
  for (const l of sum.leagues) {
    l.table.forEach((r) => { const c = g.clubs[r.club]; if (c) setRecord(c, 'points', r.pts, `${r.pts} Punkte in der ${(g.comps[l.id] as LeagueComp)?.short ?? l.name}`, g.season); });
  }
  for (const c of Object.values(g.clubs)) {
    const best = squad(g, c.id).sort((a, b) => b.st.goals - a.st.goals)[0];
    if (best && best.st.goals >= 5) setRecord(c, 'scorer', best.st.goals, `${playerName(best)}, ${best.st.goals} Tore`, g.season);
    void overall;
  }
  for (const h of g.humans) {
    if (h.sacked) continue;
    const c = g.clubs[h.club];
    for (const l of sum.leagues) {
      if (l.champion === c.id) { unlock(g, h, 'meister'); if ((g.comps[l.id] as LeagueComp)?.tier === 1) unlock(g, h, 'meisterOben'); }
      if (l.promoted.includes(c.id)) unlock(g, h, 'aufstieg');
    }
    for (const cup of sum.cups) { const cc = g.comps[cup.id]; if (cup.winner === c.id && cc?.type === 'cup' && cc.scope === 'national') unlock(g, h, 'pokal'); }
    const same = [...h.history].reverse();
    let n = 0;
    for (const x of same) { if (x.club === c.id) n++; else break; }
    if (n >= 4) unlock(g, h, 'treue');
    if (h.challenge?.result?.ok) unlock(g, h, 'challenge');
    // Hall of Fame: besondere Saisons
    const champ = sum.leagues.find((l) => l.champion === c.id);
    const cupW = sum.cups.find((x) => { const cc = g.comps[x.id]; return x.winner === c.id && cc?.type === 'cup' && cc.scope !== 'playoff'; });
    if (champ || cupW) {
      const hof = c.fame ?? [];
      hof.push({ season: g.season, text: [champ ? `Meister ${champ.name}` : '', cupW ? `Sieger ${cupW.name}` : ''].filter(Boolean).join(', '), manager: h.name });
      c.fame = hof.slice(-30);
    }
  }
}
