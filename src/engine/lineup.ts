// Formationen, automatische Aufstellung und Prüfung der Aufstellung.
import type { Club, Game, Lineup, Player, Pos, Role, Tactic } from './types';
import { overall, slotRating } from './model';

export interface Formation { id: string; name: string; slots: Pos[]; xy: [number, number][] }

// xy: x 0..100 von links nach rechts, y 0..100 vom eigenen Tor zum gegnerischen Tor
export const FORMATIONS: Formation[] = [
  { id: '4-4-2', name: '4-4-2', slots: ['TW', 'LV', 'IV', 'IV', 'RV', 'LM', 'ZM', 'ZM', 'RM', 'ST', 'ST'],
    xy: [[50, 5], [15, 25], [38, 20], [62, 20], [85, 25], [15, 55], [38, 50], [62, 50], [85, 55], [38, 82], [62, 82]] },
  { id: '4-4-2R', name: '4-4-2 Raute', slots: ['TW', 'LV', 'IV', 'IV', 'RV', 'DM', 'ZM', 'ZM', 'OM', 'ST', 'ST'],
    xy: [[50, 5], [15, 25], [38, 20], [62, 20], [85, 25], [50, 38], [28, 52], [72, 52], [50, 66], [38, 84], [62, 84]] },
  { id: '4-3-3', name: '4-3-3', slots: ['TW', 'LV', 'IV', 'IV', 'RV', 'DM', 'ZM', 'ZM', 'LM', 'ST', 'RM'],
    xy: [[50, 5], [15, 25], [38, 20], [62, 20], [85, 25], [50, 40], [30, 54], [70, 54], [16, 78], [50, 85], [84, 78]] },
  { id: '4-2-3-1', name: '4-2-3-1', slots: ['TW', 'LV', 'IV', 'IV', 'RV', 'DM', 'DM', 'LM', 'OM', 'RM', 'ST'],
    xy: [[50, 5], [15, 25], [38, 20], [62, 20], [85, 25], [36, 42], [64, 42], [16, 66], [50, 64], [84, 66], [50, 86]] },
  { id: '4-5-1', name: '4-5-1', slots: ['TW', 'LV', 'IV', 'IV', 'RV', 'LM', 'DM', 'ZM', 'ZM', 'RM', 'ST'],
    xy: [[50, 5], [15, 25], [38, 20], [62, 20], [85, 25], [14, 58], [50, 40], [32, 55], [68, 55], [86, 58], [50, 84]] },
  { id: '3-5-2', name: '3-5-2', slots: ['TW', 'IV', 'IV', 'IV', 'LM', 'DM', 'ZM', 'ZM', 'RM', 'ST', 'ST'],
    xy: [[50, 5], [28, 20], [50, 18], [72, 20], [12, 52], [50, 40], [32, 56], [68, 56], [88, 52], [38, 84], [62, 84]] },
  { id: '3-4-3', name: '3-4-3', slots: ['TW', 'IV', 'IV', 'IV', 'LM', 'ZM', 'ZM', 'RM', 'LM', 'ST', 'RM'],
    xy: [[50, 5], [28, 20], [50, 18], [72, 20], [12, 50], [38, 48], [62, 48], [88, 50], [18, 78], [50, 86], [82, 78]] },
  { id: '4-1-4-1', name: '4-1-4-1', slots: ['TW', 'LV', 'IV', 'IV', 'RV', 'DM', 'LM', 'ZM', 'ZM', 'RM', 'ST'],
    xy: [[50, 5], [15, 25], [38, 20], [62, 20], [85, 25], [50, 38], [14, 60], [36, 56], [64, 56], [86, 60], [50, 85]] },
  { id: '4-3-2-1', name: '4-3-2-1 Tannenbaum', slots: ['TW', 'LV', 'IV', 'IV', 'RV', 'ZM', 'DM', 'ZM', 'OM', 'OM', 'ST'],
    xy: [[50, 5], [15, 25], [38, 20], [62, 20], [85, 25], [28, 46], [50, 40], [72, 46], [36, 68], [64, 68], [50, 86]] },
  { id: '4-2-2-2', name: '4-2-2-2', slots: ['TW', 'LV', 'IV', 'IV', 'RV', 'DM', 'DM', 'OM', 'OM', 'ST', 'ST'],
    xy: [[50, 5], [15, 25], [38, 20], [62, 20], [85, 25], [36, 42], [64, 42], [24, 66], [76, 66], [40, 85], [60, 85]] },
  { id: '3-4-1-2', name: '3-4-1-2', slots: ['TW', 'IV', 'IV', 'IV', 'LM', 'ZM', 'ZM', 'RM', 'OM', 'ST', 'ST'],
    xy: [[50, 5], [28, 20], [50, 18], [72, 20], [12, 50], [38, 46], [62, 46], [88, 50], [50, 66], [38, 85], [62, 85]] },
  { id: '5-4-1', name: '5-4-1', slots: ['TW', 'LV', 'IV', 'IV', 'IV', 'RV', 'LM', 'ZM', 'ZM', 'RM', 'ST'],
    xy: [[50, 5], [10, 32], [30, 20], [50, 18], [70, 20], [90, 32], [14, 58], [38, 52], [62, 52], [86, 58], [50, 84]] },
  { id: '5-3-2', name: '5-3-2', slots: ['TW', 'LV', 'IV', 'IV', 'IV', 'RV', 'ZM', 'DM', 'ZM', 'ST', 'ST'],
    xy: [[50, 5], [10, 32], [30, 20], [50, 18], [70, 20], [90, 32], [30, 54], [50, 44], [70, 54], [38, 82], [62, 82]] },
];
export function formation(id: string): Formation {
  return FORMATIONS.find((f) => f.id === id) ?? FORMATIONS[0];
}
/** Typische Tiefe einer Position auf dem Feld (0 eigenes Tor, 100 gegnerisches Tor). */
export const POS_DEPTH: Record<Pos, number> = { TW: 5, IV: 20, LV: 26, RV: 26, DM: 40, ZM: 52, LM: 56, RM: 56, OM: 67, ST: 84 };
/** Position aus einem Punkt auf dem Feld: x quer von links (0) nach rechts (100), y Tiefe vom eigenen Tor (0) zum gegnerischen (100). */
export function posFromXY(x: number, y: number): Pos {
  const wide = x < 22 ? 'L' : x > 78 ? 'R' : null;
  if (y < 31) return wide === 'L' ? 'LV' : wide === 'R' ? 'RV' : 'IV';
  if (y < 45) return x < 15 ? 'LV' : x > 85 ? 'RV' : 'DM';
  if (y < 61) return wide === 'L' ? 'LM' : wide === 'R' ? 'RM' : 'ZM';
  if (y < 76) return wide === 'L' ? 'LM' : wide === 'R' ? 'RM' : 'OM';
  return x < 15 ? 'LM' : x > 85 ? 'RM' : 'ST';
}
export function clampSpot(x: number, y: number): [number, number] {
  return [Math.round(Math.max(5, Math.min(95, x))), Math.round(Math.max(12, Math.min(92, y)))];
}
/** Formation einer Taktik inklusive eigener Positionsänderungen. */
export function tacticFormation(t: { formation: string; custom?: Pos[]; customXY?: ([number, number] | null)[] }): Formation {
  const base = formation(t.formation);
  if (!t.custom || t.custom.length !== 11) return base;
  const slots = t.custom.map((p, i) => (i === 0 ? 'TW' : p === 'TW' ? base.slots[i] : p)) as Pos[];
  const xy = slots.map((p, i): [number, number] => {
    const own = t.customXY?.[i];
    if (own && i > 0) return [own[0], own[1]];
    if (p === base.slots[i]) return base.xy[i];
    let x = base.xy[i][0];
    if (p === 'LV' || p === 'LM') x = Math.min(x, 15);
    else if (p === 'RV' || p === 'RM') x = Math.max(x, 85);
    else if (x < 24) x = 30;
    else if (x > 76) x = 70;
    return [x, POS_DEPTH[p]];
  });
  return { id: base.id, name: `${base.name} angepasst`, slots, xy };
}

export function available(p: Player): boolean {
  return !p.inj && p.sus <= 0 && !p.retired;
}

// Zwischenspeicher für Kader während einer Verarbeitungsrunde (große Welten bleiben so schnell)
let sqActive: Game | null = null;
let sqCache: Map<string, Player[]> | null = null;
let sqLoanOut: Map<string, Player[]> | null = null;
export function beginSquadCache(g: Game): void { sqActive = g; sqCache = null; }
export function endSquadCache(): void { sqActive = null; sqCache = null; sqLoanOut = null; }
export function invalidateSquads(): void { sqCache = null; sqLoanOut = null; }
function buildSquadCache(g: Game): void {
  sqCache = new Map();
  sqLoanOut = new Map();
  for (const id in g.players) {
    const p = g.players[id];
    if (p.retired) continue;
    if (p.club) { let a = sqCache.get(p.club); if (!a) sqCache.set(p.club, (a = [])); a.push(p); }
    if (p.loan) { let a = sqLoanOut.get(p.loan.from); if (!a) sqLoanOut.set(p.loan.from, (a = [])); a.push(p); }
  }
}
export function loanedOut(g: Game, clubId: string): Player[] {
  if (sqActive === g) { if (!sqCache) buildSquadCache(g); return (sqLoanOut!.get(clubId) ?? []).slice(); }
  return Object.values(g.players).filter((p) => p.loan?.from === clubId);
}
export function squad(g: Game, clubId: string): Player[] {
  if (sqActive === g) { if (!sqCache) buildSquadCache(g); return (sqCache!.get(clubId) ?? []).slice(); }
  const out: Player[] = [];
  for (const id in g.players) {
    const p = g.players[id];
    if (p.club === clubId && !p.retired) out.push(p);
  }
  return out;
}

function fitnessFactor(p: Player): number {
  return 0.75 + 0.25 * (p.fit / 100);
}

/** Wählt die stärkste verfügbare Elf für eine Formation (gierig, Torwart zuerst). */
export function bestXI(players: Player[], formationId: string | Formation): { xi: (string | null)[]; score: number } {
  const f = typeof formationId === 'string' ? formation(formationId) : formationId;
  const pool = players.filter(available);
  const used = new Set<string>();
  const xi: (string | null)[] = new Array(11).fill(null);
  // Reihenfolge: Torwart, dann Positionen mit wenigen passenden Spielern zuerst
  const order = f.slots.map((s, i) => i).sort((a, b) => {
    const ca = pool.filter((p) => p.pos === f.slots[a]).length;
    const cb = pool.filter((p) => p.pos === f.slots[b]).length;
    if (f.slots[a] === 'TW') return -1;
    if (f.slots[b] === 'TW') return 1;
    return ca - cb;
  });
  let score = 0;
  for (const i of order) {
    let best: Player | null = null;
    let bestV = -1;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      const v = slotRating(p, f.slots[i]) * fitnessFactor(p);
      if (v > bestV) { bestV = v; best = p; }
    }
    if (best) { used.add(best.id); xi[i] = best.id; score += bestV; }
  }
  return { xi, score };
}

export function autoLineup(g: Game, club: Club, keepFormation = true): void {
  const all = squad(g, club.id);
  const first = all.filter((p) => !p.reserve);
  const players = first.filter((p) => !p.inj && p.sus <= 0).length >= 14 ? first : all;
  let fid = club.tactic.formation;
  if (!keepFormation) {
    let best = -1;
    for (const f of ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '4-4-2R', '5-3-2', '4-5-1', '4-1-4-1', '4-3-2-1', '4-2-2-2', '3-4-1-2']) {
      const r = bestXI(players, f);
      if (r.score > best) { best = r.score; fid = f; }
    }
    club.tactic.formation = fid;
    club.tactic.custom = undefined;
    club.tactic.customXY = undefined;
  }
  const { xi } = bestXI(players, keepFormation ? tacticFormation(club.tactic) : fid);
  const used = new Set(xi.filter(Boolean) as string[]);
  const rest = players.filter((p) => available(p) && !used.has(p.id)).sort((a, b) => overall(b) * (0.7 + 0.3 * b.fit / 100) - overall(a) * (0.7 + 0.3 * a.fit / 100));
  const bench: string[] = [];
  const gk = rest.find((p) => p.pos === 'TW');
  if (gk) bench.push(gk.id);
  for (const grp of [['IV', 'LV', 'RV'], ['DM', 'ZM', 'OM', 'LM', 'RM'], ['ST', 'OM', 'LM', 'RM']]) {
    const p = rest.find((q) => grp.includes(q.pos) && !bench.includes(q.id));
    if (p) bench.push(p.id);
  }
  for (const p of rest) {
    if (bench.length >= 7) break;
    if (!bench.includes(p.id) && p.pos !== 'TW') bench.push(p.id);
  }
  const roles: Role[] = new Array(11).fill('normal');
  club.lineup = { xi, roles, bench, captain: null, pk: null, fk: null };
  fillSpecialRoles(g, club);
}

export function fillSpecialRoles(g: Game, club: Club): void {
  const ids = club.lineup.xi.filter(Boolean) as string[];
  const ps = ids.map((id) => g.players[id]).filter(Boolean);
  if (!ps.length) return;
  const keep = (id: string | null) => (id && ids.includes(id) ? id : null);
  club.lineup.captain = keep(club.lineup.captain) ?? [...ps].sort((a, b) => (a.born - b.born) || overall(b) - overall(a))[0].id;
  club.lineup.pk = keep(club.lineup.pk) ?? [...ps].sort((a, b) => (b.attr.sho * 0.6 + b.attr.tec * 0.4) - (a.attr.sho * 0.6 + a.attr.tec * 0.4))[0].id;
  club.lineup.fk = keep(club.lineup.fk) ?? [...ps].sort((a, b) => (b.attr.tec * 0.5 + b.attr.pas * 0.3 + b.attr.sho * 0.2) - (a.attr.tec * 0.5 + a.attr.pas * 0.3 + a.attr.sho * 0.2))[0].id;
}

export interface LineupCheck { errors: string[]; warnings: string[] }

export function checkLineup(g: Game, club: Club): LineupCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const l: Lineup = club.lineup;
  const f = tacticFormation(club.tactic);
  const seen = new Set<string>();
  let count = 0;
  l.xi.forEach((id, i) => {
    if (!id) return;
    const p = g.players[id];
    if (!p || p.club !== club.id || p.retired) { errors.push(`Ein aufgestellter Spieler gehört nicht mehr zum Kader (Position ${i + 1}).`); return; }
    if (seen.has(id)) errors.push(`${p.last} ist doppelt aufgestellt.`);
    seen.add(id);
    count++;
    if (p.inj) errors.push(`${p.last} ist verletzt (${p.inj.name}).`);
    else if (p.sus > 0) errors.push(`${p.last} ist gesperrt.`);
    else {
      if (p.fit < 60) warnings.push(`${p.last} hat nur ${Math.round(p.fit)} % Fitness.`);
      const slot = f.slots[i];
      if (slot === 'TW' && p.pos !== 'TW') warnings.push(`${p.last} ist kein gelernter Torwart.`);
      else if (slot !== 'TW' && p.pos === 'TW') warnings.push(`Torwart ${p.last} spielt im Feld.`);
    }
  });
  if (l.xi.length !== 11) errors.push('Die Aufstellung muss genau 11 Positionen haben.');
  if (count < 11) errors.push(`Es sind nur ${count} von 11 Startplätzen besetzt.`);
  if (!l.xi[0]) errors.push('Das Tor ist nicht besetzt.');
  if (l.bench.length > 7) errors.push('Höchstens 7 Ersatzspieler sind erlaubt.');
  for (const id of l.bench) {
    const p = g.players[id];
    if (!p || p.club !== club.id) { errors.push('Ein Ersatzspieler gehört nicht mehr zum Kader.'); continue; }
    if (seen.has(id)) errors.push(`${p.last} steht in Startelf und auf der Bank.`);
    seen.add(id);
    if (!available(p)) errors.push(`${p.last} auf der Bank ist nicht einsatzfähig.`);
  }
  if (!l.bench.some((id) => g.players[id]?.pos === 'TW')) warnings.push('Kein Ersatztorwart auf der Bank.');
  return { errors, warnings };
}

/** Repariert eine ungültige Aufstellung möglichst schonend (für Abwesende und KI). */
export function repairLineup(g: Game, club: Club): boolean {
  const chk = checkLineup(g, club);
  if (!chk.errors.length) return false;
  const players = squad(g, club.id);
  const f = tacticFormation(club.tactic);
  const ok = (id: string | null) => !!id && !!g.players[id] && g.players[id].club === club.id && available(g.players[id]);
  const xi = club.lineup.xi.slice(0, 11);
  while (xi.length < 11) xi.push(null);
  // Spieler der zweiten Mannschaft nur, wenn sonst niemand mehr da ist
  const firstTeam = players.filter((p) => !p.reserve && available(p)).length;
  const pool = (p: Player) => !p.reserve || firstTeam < 14;
  const used = new Set<string>();
  for (let i = 0; i < 11; i++) {
    const id = xi[i];
    if (ok(id) && !used.has(id!)) used.add(id!);
    else xi[i] = null;
  }
  for (let i = 0; i < 11; i++) {
    if (xi[i]) continue;
    let best: Player | null = null;
    let bv = -1;
    for (const p of players) {
      if (used.has(p.id) || !available(p) || !pool(p)) continue;
      const v = slotRating(p, f.slots[i]);
      if (v > bv) { bv = v; best = p; }
    }
    if (best) { xi[i] = best.id; used.add(best.id); }
  }
  club.lineup.xi = xi;
  club.lineup.roles = (club.lineup.roles ?? []).slice(0, 11);
  while (club.lineup.roles.length < 11) club.lineup.roles.push('normal');
  club.lineup.bench = club.lineup.bench.filter((id) => ok(id) && !used.has(id)).slice(0, 7);
  const rest = players.filter((p) => available(p) && pool(p) && !used.has(p.id) && !club.lineup.bench.includes(p.id)).sort((a, b) => overall(b) - overall(a));
  if (!club.lineup.bench.some((id) => g.players[id].pos === 'TW')) {
    const gk = rest.find((p) => p.pos === 'TW');
    if (gk && club.lineup.bench.length < 7) club.lineup.bench.push(gk.id);
  }
  for (const p of rest) {
    if (club.lineup.bench.length >= 7) break;
    if (!club.lineup.bench.includes(p.id)) club.lineup.bench.push(p.id);
  }
  club.lineup.captain = null; club.lineup.pk = null; club.lineup.fk = null;
  fillSpecialRoles(g, club);
  return true;
}

export function defaultTactic(): Tactic {
  return { formation: '4-4-2', style: 'ausgewogen', mentality: 0, pressing: 1, hardness: 1, offside: false };
}
