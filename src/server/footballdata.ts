// Datenanschluss an football-data.org (offizielle Schnittstelle, kostenloser Schlüssel nötig).
// Der Schlüssel bleibt auf dem Server. Fehlende Werte werden nachvollziehbar abgeleitet und gekennzeichnet.
import type { DatasetFile, DsClub, DsPlayer, DsCountry } from '../engine/dataset';
import { genAttrs } from '../engine/dataset';
import { clampBorn } from '../engine/model';
import { fetchCapacities, type VenueResult } from './wikidata';
import { Rng, hashSeed } from '../engine/rng';
import type { Pos } from '../engine/types';

export interface FdTeam {
  id: number; name: string; shortName?: string; tla?: string; clubColors?: string; venue?: string; founded?: number;
  area?: { name?: string; code?: string };
  squad?: { id: number; name: string; position?: string | null; dateOfBirth?: string | null; nationality?: string | null; marketValue?: number | null; contract?: { until?: string | null } | null }[];
}
export interface FdStanding { team: { id: number; name: string }; position: number }

export interface CompCfg { code: string; country: string; countryName: string; tier: number; name: string; level: [number, number]; rep: [number, number]; euro: number; tv: number }
export const FD_COMPS: CompCfg[] = [
  { code: 'BL1', country: 'GER', countryName: 'Deutschland', tier: 1, name: 'Bundesliga', level: [81, 64], rep: [92, 60], euro: 4, tv: 20_000_000 },
  { code: 'PL', country: 'ENG', countryName: 'England', tier: 1, name: 'Premier League', level: [83, 67], rep: [95, 66], euro: 4, tv: 34_000_000 },
  { code: 'ELC', country: 'ENG', countryName: 'England', tier: 2, name: 'Championship', level: [68, 58], rep: [64, 45], euro: 0, tv: 7_000_000 },
  { code: 'PD', country: 'ESP', countryName: 'Spanien', tier: 1, name: 'Primera División', level: [83, 64], rep: [95, 58], euro: 4, tv: 26_000_000 },
  { code: 'SA', country: 'ITA', countryName: 'Italien', tier: 1, name: 'Serie A', level: [81, 64], rep: [92, 58], euro: 4, tv: 24_000_000 },
  { code: 'FL1', country: 'FRA', countryName: 'Frankreich', tier: 1, name: 'Ligue 1', level: [81, 62], rep: [92, 55], euro: 3, tv: 17_000_000 },
  { code: 'DED', country: 'NED', countryName: 'Niederlande', tier: 1, name: 'Eredivisie', level: [74, 58], rep: [82, 45], euro: 2, tv: 8_000_000 },
  { code: 'PPL', country: 'POR', countryName: 'Portugal', tier: 1, name: 'Primeira Liga', level: [76, 58], rep: [84, 45], euro: 2, tv: 8_000_000 },
];

const NAT: Record<string, string> = {
  Germany: 'GER', England: 'ENG', Spain: 'ESP', Italy: 'ITA', France: 'FRA', Netherlands: 'NED', Portugal: 'POR', Brazil: 'BRA', Poland: 'POL', Croatia: 'CRO',
  Denmark: 'DEN', Sweden: 'SWE', Austria: 'AUT', Switzerland: 'SUI', Turkey: 'TUR', Serbia: 'SRB', Argentina: 'ARG', Nigeria: 'NGA', Senegal: 'SEN', Japan: 'JPN', 'United States': 'USA',
};
const COLOR: Record<string, string> = {
  red: '#c8102e', white: '#ffffff', black: '#111111', blue: '#1d4e9e', navy: '#14213d', 'navy blue': '#14213d', 'sky blue': '#87ceeb', 'light blue': '#7fb5e8', yellow: '#ffd100',
  gold: '#d4a017', green: '#007a3d', orange: '#ff7a00', purple: '#5b2c83', claret: '#7a263a', maroon: '#7a1f2b', grey: '#8a8d91', gray: '#8a8d91', silver: '#b8bcc2', amber: '#ffbf00', brown: '#6b4423', burgundy: '#800020', violet: '#7f3fbf', pink: '#e75480', 'royal blue': '#2251b5',
};
export function parseColors(s?: string): [string, string] {
  const parts = (s ?? '').toLowerCase().split(/[\/,&]| and /).map((x) => x.trim()).filter(Boolean);
  const c = parts.map((p) => COLOR[p] ?? COLOR[p.split(' ').pop() ?? ''] ?? null).filter(Boolean) as string[];
  return [c[0] ?? '#1f5130', c[1] ?? (c[0] === '#ffffff' ? '#111111' : '#ffffff')];
}

const DEF: Pos[] = ['IV', 'IV', 'LV', 'RV', 'IV', 'LV', 'RV', 'IV', 'IV', 'RV', 'LV'];
const MID: Pos[] = ['ZM', 'DM', 'ZM', 'LM', 'RM', 'OM', 'DM', 'ZM', 'OM', 'LM', 'RM', 'ZM'];
const OFF: Pos[] = ['ST', 'ST', 'LM', 'RM', 'ST', 'OM', 'ST', 'LM', 'RM'];

function ageAdj(age: number): number {
  if (age <= 19) return -9;
  if (age <= 21) return -5;
  if (age <= 23) return -2;
  if (age <= 29) return 1;
  if (age <= 31) return 0;
  return -(age - 31) * 1.2;
}

/** Wandelt Antworten von football-data.org in das Flutlicht-Datensatzformat. */
export function buildDataset(input: { cfg: CompCfg; teams: FdTeam[]; standings: FdStanding[] | null }[], season: number, asOf: string, caps?: Map<string, VenueResult>): DatasetFile {
  const countries = new Map<string, DsCountry>();
  const clubs: DsClub[] = [];
  const players: DsPlayer[] = [];
  for (const { cfg, teams, standings } of input) {
    let c = countries.get(cfg.country);
    if (!c) { c = { id: cfg.country, name: cfg.countryName, leagues: [], cup: { name: `Landespokal ${cfg.countryName}`, short: 'Pokal' } }; countries.set(cfg.country, c); }
    const lid = `${cfg.country}-${cfg.tier}`;
    c.leagues.push({ id: lid, name: cfg.name, short: cfg.name, tier: cfg.tier, euro: cfg.euro, tv: cfg.tv });
    // Rangfolge: Tabelle der Vorsaison, sonst aktuelle Tabelle, sonst Reihenfolge der Antwort
    const rank = new Map<number, number>();
    (standings ?? []).forEach((s) => rank.set(s.team.id, s.position));
    const ordered = [...teams].sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99));
    const n = ordered.length;
    ordered.forEach((t, i) => {
      const frac = n > 1 ? i / (n - 1) : 0;
      const level = cfg.level[0] + (cfg.level[1] - cfg.level[0]) * frac;
      const rep = Math.round(cfg.rep[0] + (cfg.rep[1] - cfg.rep[0]) * frac);
      const id = `fd${t.id}`;
      const cap = caps?.get(id)?.capacity;
      // Mit bekannter Kapazität richtet sich die Fanbasis nach dem Stadion (Spitzenvereine sind fast immer ausverkauft)
      const fans = cap ? Math.round((cap * Math.min(1.05, 0.72 + rep * 0.0035)) / 100) * 100 : undefined;
      clubs.push({ id, name: t.name, short: t.shortName && t.shortName.length <= 14 ? t.shortName : (t.tla ?? t.name.slice(0, 12)), city: '', country: cfg.country, league: lid, rep, colors: parseColors(t.clubColors), stadium: t.venue ?? undefined, capacity: cap, fans });
      const counters: Record<string, number> = { D: 0, M: 0, O: 0 };
      const squad = (t.squad ?? []).filter((p) => p.name);
      // Reihenfolge innerhalb des Vereins stabil halten
      squad.forEach((p) => {
        const rng = new Rng(hashSeed('fd', p.id, p.name));
        const born = clampBorn(p.dateOfBirth ? parseInt(p.dateOfBirth.slice(0, 4), 10) : season - 25, season);
        const age = season - born;
        let pos: Pos;
        const raw = (p.position ?? '').toLowerCase();
        if (raw.includes('goal')) pos = 'TW';
        else if (raw.includes('def') || raw.includes('back')) pos = DEF[counters.D++ % DEF.length];
        else if (raw.includes('mid')) pos = MID[counters.M++ % MID.length];
        else if (raw.includes('off') || raw.includes('forward') || raw.includes('wing') || raw.includes('striker')) pos = OFF[counters.O++ % OFF.length];
        else pos = MID[counters.M++ % MID.length];
        const ovr = Math.round(Math.max(30, Math.min(92, level + ageAdj(age) + rng.normal(0, 4.5))));
        const parts = p.name.trim().split(/\s+/);
        players.push({
          id: `fdp${p.id}`, first: parts.length > 1 ? parts.slice(0, -1).join(' ') : '', last: parts[parts.length - 1], nat: NAT[p.nationality ?? ''] ?? (p.nationality ?? '').slice(0, 3).toUpperCase(),
          born, pos, club: id, value: p.marketValue ?? undefined,
          contractUntil: p.contract?.until ? parseInt(p.contract.until.slice(0, 4), 10) - 1 : undefined,
          attr: genAttrs(rng, pos, ovr), derived: true,
        });
      });
    });
  }
  for (const c of countries.values()) {
    c.leagues.sort((a, b) => a.tier - b.tier);
    c.leagues.forEach((l, i) => { const lower = i < c.leagues.length - 1; l.relegate = lower ? 3 : 0; l.promote = i > 0 ? 3 : 0; l.playoff = false; });
  }
  return {
    format: 'flutlicht-dataset', version: 1,
    info: {
      name: `Echte Kader ${season}/${String(season + 1).slice(2)} (football-data.org)`, source: 'football-data.org, kostenloser Zugang', asOf, fictional: false,
      license: 'Nutzung nach den Bedingungen von football-data.org, nur privat', season,
      notes: `Namen, Geburtsjahre, Nationalitäten, Vereinszugehörigkeit und Stadionnamen stammen von football-data.org. ${caps && caps.size ? `Stadionkapazitäten für ${caps.size} von ${clubs.length} Vereinen stammen aus Wikidata (CC0), die übrigen sind geschätzt.` : 'Stadionkapazitäten sind geschätzt.'} Genaue Positionen, Spielstärke, Marktwerte, Verträge und Finanzen sind abgeleitet.`,
    },
    countries: [...countries.values()], clubs, players,
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Ruft die Daten ab. Beachtet das Anfragelimit des kostenlosen Zugangs (etwa 10 pro Minute). */
export async function fetchFootballData(token: string, codes: string[], log: (s: string) => void): Promise<DatasetFile> {
  const base = 'https://api.football-data.org/v4';
  const get = async (path: string): Promise<any> => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const r = await fetch(base + path, { headers: { 'X-Auth-Token': token } });
      if (r.status === 429) { log('Anfragelimit erreicht, warte 30 Sekunden …'); await sleep(30_000); continue; }
      if (r.status === 403) throw new Error(`Kein Zugriff auf ${path}. Ist der Wettbewerb in Ihrem Paket enthalten?`);
      if (!r.ok) throw new Error(`Fehler ${r.status} bei ${path}`);
      return r.json();
    }
    throw new Error('Zu viele Anfragen, bitte später erneut versuchen.');
  };
  const input: { cfg: CompCfg; teams: FdTeam[]; standings: FdStanding[] | null }[] = [];
  let season = new Date().getFullYear();
  for (const code of codes) {
    const cfg = FD_COMPS.find((c) => c.code === code);
    if (!cfg) { log(`Unbekannter Wettbewerb ${code}, übersprungen.`); continue; }
    log(`Lade ${cfg.name} …`);
    const t = await get(`/competitions/${code}/teams`);
    if (t.season?.startDate) season = parseInt(String(t.season.startDate).slice(0, 4), 10);
    await sleep(6500);
    let st: FdStanding[] | null = null;
    try {
      const s = await get(`/competitions/${code}/standings?season=${season - 1}`);
      st = (s.standings?.find((x: any) => x.type === 'TOTAL') ?? s.standings?.[0])?.table ?? null;
    } catch {
      try { const s = await get(`/competitions/${code}/standings`); st = (s.standings?.find((x: any) => x.type === 'TOTAL') ?? s.standings?.[0])?.table ?? null; } catch { st = null; }
    }
    await sleep(6500);
    input.push({ cfg, teams: t.teams ?? [], standings: st });
    log(`${cfg.name}: ${t.teams?.length ?? 0} Vereine, ${(t.teams ?? []).reduce((s: number, x: FdTeam) => s + (x.squad?.length ?? 0), 0)} Spieler.`);
  }
  // Stadionkapazitäten aus Wikidata ergänzen, ohne den Abruf scheitern zu lassen
  let caps: Map<string, VenueResult> | undefined;
  try {
    caps = await fetchCapacities(input.flatMap(({ cfg, teams }) => teams.map((t) => ({ key: `fd${t.id}`, team: t.name, venue: t.venue ?? undefined, country: cfg.country }))), log);
  } catch (e) { log(`Stadionkapazitäten nicht abrufbar (${(e as Error).message}), es werden Schätzwerte verwendet.`); }
  return buildDataset(input, season, new Date().toLocaleDateString('de-DE'), caps);
}
