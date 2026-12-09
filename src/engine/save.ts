// Spielstandsformat: Versionierung, Prüfsumme, Validierung und Migration.
import type { Game } from './types';
import { SAVE_VERSION, CUP_PRIZES, INTL_PRIZES } from './world';
import { updateValue, clampBorn } from './model';
import { makeSponsorOffers, makeBoardOffers, fillBoards } from './economy';
import { hashStr } from './rng';
import { assignRivals } from './fans';
import { ensureMarket, refreshRealty } from './invest';

export const SAVE_FORMAT = 'flutlicht-save';

export interface SaveMeta {
  career: string;
  manager: string;
  club: string;
  clubName: string;
  season: number;
  label: string;
  savedAt: string;
  mode: 'single' | 'online';
  dataset: string;
  cheat?: boolean;
}

export interface SaveEnvelope {
  format: string;
  version: number;
  app: string;
  meta: SaveMeta;
  checksum: string;
  size: number;
  game: Game;
}

export function checksum(s: string): string {
  // zwei unabhängige FNV-Läufe ergeben eine 64-Bit-Prüfsumme
  const a = hashStr(s);
  const b = hashStr(s, 0x811c9dc5 ^ 0x5f3759df);
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

export function metaOf(g: Game): SaveMeta {
  const h = g.humans[0];
  const club = h ? g.clubs[h.club] : undefined;
  const label = g.phase === 'pre' ? 'Vorbereitung' : g.phase === 'end' ? 'Saisonende' : g.cal[g.ev]?.label ?? '';
  return {
    career: g.name, manager: h?.name ?? '', club: h?.club ?? '', clubName: club?.name ?? '', season: g.season, label,
    savedAt: new Date().toISOString(), mode: g.mode, dataset: g.data.name, cheat: !!g.cheats?.count,
  };
}

/** Erzeugt eine Spielstandsdatei als Text. */
export function serialize(g: Game, app = 'Flutlicht'): string {
  const gameStr = JSON.stringify(g);
  const meta = metaOf(g);
  const head = { format: SAVE_FORMAT, version: SAVE_VERSION, app, meta, checksum: checksum(gameStr), size: gameStr.length };
  const headStr = JSON.stringify(head);
  return headStr.slice(0, -1) + ',"game":' + gameStr + '}';
}

export class SaveError extends Error {
  constructor(msg: string, public code: 'kaputt' | 'format' | 'version' | 'pruefsumme' | 'inhalt') {
    super(msg);
  }
}

type Migration = (g: any) => void;
// Migrationen: Schlüssel ist die Ausgangsversion. Version 0 war das Vorabformat ohne Gesprächszähler.
export const MIGRATIONS: Record<number, Migration> = {
  0: (g) => {
    g.talks = g.talks ?? {};
    g.cmdCount = g.cmdCount ?? 0;
    g.lastResults = g.lastResults ?? [];
    for (const id in g.clubs) g.clubs[id].scouted = g.clubs[id].scouted ?? {};
  },
  // Version 2: neue Wirtschaft (mehr TV-Geld, höhere Sponsoren und Prämien, niedrigere Marktwerte, Bandenwerbung)
  1: (g) => {
    for (const id in g.comps) {
      const c = g.comps[id];
      if (c.type === 'league') c.tv = Math.max(c.tier >= 3 ? 1_800_000 : 0, Math.round((c.tv * 2.4) / 100_000) * 100_000);
      else if (c.scope === 'national') c.prize = [...CUP_PRIZES];
      else if (c.scope === 'intl') c.prize = [...INTL_PRIZES];
    }
    for (const id in g.clubs) {
      const c = g.clubs[id];
      if (c.sponsor) {
        c.sponsor.perSeason = Math.round((c.sponsor.perSeason * 1.65) / 10_000) * 10_000;
        c.sponsor.winBonus = Math.round((c.sponsor.winBonus * 1.65) / 1_000) * 1_000;
        c.sponsor.goalBonus = Math.round((c.sponsor.goalBonus * 1.65) / 1_000) * 1_000;
      }
      c.boards = c.boards ?? [];
      if (!c.sponsor && c.sponsorOffers) c.sponsorOffers = makeSponsorOffers(g, c);
      if (c.human) c.boardOffers = makeBoardOffers(g, c); else fillBoards(g, c);
    }
    for (const id in g.players) updateValue(g, g.players[id]);
  },
};

export function migrate(g: any, from: number): Game {
  let v = from;
  while (v < SAVE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new SaveError(`Keine Migration von Version ${v} verfügbar.`, 'version');
    m(g);
    v++;
  }
  g.v = SAVE_VERSION;
  // Mindestalter: fehlerhafte Geburtsjahre aus älteren Importen korrigieren
  if (g.clubs && g.comps && Object.values(g.clubs).some((c: any) => !c.rivals)) assignRivals(g);
  if (g.clubs && typeof g.seed === 'number' && !g.market?.length) { ensureMarket(g); if (!g.realty) refreshRealty(g); }
  if (g.players && typeof g.season === 'number') for (const id in g.players) { const p = g.players[id]; if (p && typeof p.born === 'number') p.born = clampBorn(p.born, g.season); }
  return g as Game;
}

/** Liest und prüft eine Spielstandsdatei. Wirft SaveError mit verständlicher Meldung. */
export function deserialize(text: string): { game: Game; meta: SaveMeta; migratedFrom: number | null } {
  if (typeof text !== 'string' || text.length < 20) throw new SaveError('Die Datei ist leer oder zu klein.', 'kaputt');
  if (text.length > 60_000_000) throw new SaveError('Die Datei ist zu groß.', 'kaputt');
  let env: SaveEnvelope;
  try {
    env = JSON.parse(text);
  } catch {
    throw new SaveError('Die Datei ist beschädigt und kann nicht gelesen werden.', 'kaputt');
  }
  if (!env || typeof env !== 'object' || env.format !== SAVE_FORMAT) throw new SaveError('Das ist keine Flutlicht-Spielstandsdatei.', 'format');
  if (typeof env.version !== 'number') throw new SaveError('Die Versionsangabe fehlt.', 'format');
  if (env.version > SAVE_VERSION) throw new SaveError(`Der Spielstand stammt aus einer neueren Spielversion (Format ${env.version}). Bitte aktualisieren Sie das Spiel.`, 'version');
  if (!env.game || typeof env.game !== 'object') throw new SaveError('Der Spielstand enthält keine Spieldaten.', 'inhalt');
  const gameStr = JSON.stringify(env.game);
  if (env.checksum && checksum(gameStr) !== env.checksum) throw new SaveError('Die Prüfsumme stimmt nicht. Die Datei wurde verändert oder ist beschädigt.', 'pruefsumme');
  const migratedFrom = env.version < SAVE_VERSION ? env.version : null;
  const game = migrate(env.game, env.version);
  const errs = validateGame(game);
  if (errs.length) throw new SaveError(`Der Spielstand ist inkonsistent. ${errs.slice(0, 3).join(' ')}`, 'inhalt');
  return { game, meta: env.meta ?? metaOf(game), migratedFrom };
}

/** Strukturprüfung des Spielzustands. */
export function validateGame(g: Game): string[] {
  const e: string[] = [];
  const need = ['id', 'name', 'seed', 'season', 'phase', 'cal', 'countries', 'comps', 'clubs', 'players', 'fixtures', 'humans'];
  for (const k of need) if ((g as any)[k] === undefined) e.push(`Feld „${k}“ fehlt.`);
  if (e.length) return e;
  if (!['pre', 'season', 'end'].includes(g.phase)) e.push('Ungültige Saisonphase.');
  if (typeof g.seed !== 'number' || typeof g.serial !== 'number') e.push('Simulationszustand fehlt.');
  if (g.ev < 0 || g.ev > g.cal.length) e.push('Ungültiger Spieltag.');
  if (!g.humans.length) e.push('Kein Manager im Spielstand.');
  for (const h of g.humans) if (!g.clubs[h.club]) e.push('Der Verein des Managers fehlt.');
  for (const id in g.clubs) {
    const c = g.clubs[id];
    if (!g.comps[c.league]) { e.push(`Liga von ${c.name} fehlt.`); break; }
    if (!c.fin || typeof c.fin.bal !== 'number' || !Number.isFinite(c.fin.bal)) { e.push(`Finanzen von ${c.name} sind ungültig.`); break; }
  }
  let bad = 0;
  for (const id in g.players) {
    const p = g.players[id];
    if (!p || !p.attr || typeof p.attr.gk !== 'number') { bad++; continue; }
    if (p.club && !g.clubs[p.club]) bad++;
  }
  if (bad) e.push(`${bad} Spieler sind beschädigt.`);
  for (const id in g.fixtures) {
    const f = g.fixtures[id];
    if (!g.clubs[f.h] || !g.clubs[f.a] || !g.comps[f.comp]) { e.push('Der Spielplan verweist auf unbekannte Vereine.'); break; }
  }
  return e;
}

export function cloneGame(g: Game): Game {
  return JSON.parse(JSON.stringify(g));
}
