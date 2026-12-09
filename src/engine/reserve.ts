// Zweite Mannschaft: Spielpraxis für Talente und Ergänzungsspieler in einer Reserverunde der eigenen Liga.
import type { Club, Game, LeagueComp, ReserveTable } from './types';
import { rngFor } from './rng';
import { clamp, overall } from './model';
import { squad, available } from './lineup';
import { eventFixtures } from './schedule';

export const MAX_RESERVE = 22;

/** Spieler, die in der zweiten Mannschaft auflaufen. */
export function reserveSquad(g: Game, club: Club): string[] {
  const inFirst = new Set([...club.lineup.xi, ...club.lineup.bench].filter(Boolean) as string[]);
  const ps = squad(g, club.id).filter((p) => available(p) && !inFirst.has(p.id));
  const pool = club.human ? ps.filter((p) => p.reserve) : ps;
  return pool.sort((a, b) => overall(b) - overall(a)).slice(0, 11).map((p) => p.id);
}

export function reserveStrength(g: Game, club: Club): number {
  const ids = reserveSquad(g, club);
  let s = 0;
  for (const id of ids) s += overall(g.players[id]);
  s += (11 - ids.length) * 35;
  return s / 11;
}

/** Spielt die Reserverunde zu einem Ligaspieltag für alle Ligen mit menschlichen Managern. */
export function playReserveRound(g: Game, idx: number): void {
  const e = g.cal[idx];
  if (!e || e.kind !== 'league') return;
  const leaguesWithHumans = new Set(g.humans.filter((h) => !h.sacked).map((h) => g.clubs[h.club]?.league).filter(Boolean) as string[]);
  if (!leaguesWithHumans.size) return;
  const all = g.reserve ?? {};
  for (const lid of leaguesWithHumans) {
    const l = g.comps[lid] as LeagueComp;
    let t: ReserveTable = all[lid];
    if (!t || t.season !== g.season) {
      t = { season: g.season, rows: {}, last: [] };
      for (const id of l.clubs) t.rows[id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
    }
    const fx = eventFixtures(g, idx).filter((f) => f.comp === lid);
    const results: ReserveTable['last'] = [];
    for (const f of fx) {
      const h = g.clubs[f.h], a = g.clubs[f.a];
      const sh = reserveStrength(g, h), sa = reserveStrength(g, a);
      const rng = rngFor(g, 'reserve', f.id);
      const d = sh - sa + 1.5;
      const hg = rng.poisson(1.35 * Math.exp(d / 14));
      const ag = rng.poisson(1.1 * Math.exp(-d / 14));
      results.push({ h: f.h, a: f.a, hg, ag, label: e.label });
      const rh = (t.rows[f.h] ??= { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
      const ra = (t.rows[f.a] ??= { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
      rh.p++; ra.p++; rh.gf += hg; rh.ga += ag; ra.gf += ag; ra.ga += hg;
      if (hg > ag) { rh.w++; ra.l++; rh.pts += 3; } else if (hg < ag) { ra.w++; rh.l++; ra.pts += 3; } else { rh.d++; ra.d++; rh.pts++; ra.pts++; }
      // Spielpraxis für die eingesetzten Spieler menschlicher Vereine
      for (const c of [h, a]) {
        if (!c.human) continue;
        for (const id of reserveSquad(g, c)) {
          const p = g.players[id];
          p.resApps = (p.resApps ?? 0) + 1;
          p.mor = clamp(p.mor + 1, 0, 100);
        }
      }
    }
    // die eigenen Ergebnisse merken
    const mine = results.filter((r) => g.clubs[r.h]?.human || g.clubs[r.a]?.human);
    t.last = [...mine, ...t.last].slice(0, 12);
    all[lid] = t;
  }
  g.reserve = all;
}

export function reserveRows(g: Game, lid: string): { club: string; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }[] {
  const t = g.reserve?.[lid];
  if (!t || t.season !== g.season) return [];
  return Object.entries(t.rows).map(([club, r]) => ({ club, ...r })).sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
}
