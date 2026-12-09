// Derbys, Rivalen und Fanstimmung.
import type { Club, Fixture, Game } from './types';
import { hashStr } from './rng';
import { clamp } from './model';

/** Rivalen eines Vereins: gleiche Stadt, sonst ein fester Partner in der eigenen Liga. Ergebnis wird am Verein gemerkt. */
export function rivalsOf(g: Game, club: Club): string[] {
  if (club.rivals) return club.rivals;
  const out = new Set<string>();
  const city = (club.city ?? '').trim().toLowerCase();
  if (city) for (const c of Object.values(g.clubs)) if (c.id !== club.id && c.country === club.country && (c.city ?? '').trim().toLowerCase() === city) out.add(c.id);
  if (!out.size) {
    const l = g.comps[club.league];
    const ids = l && l.type === 'league' ? [...l.clubs] : Object.values(g.clubs).filter((c) => c.league === club.league).map((c) => c.id);
    ids.sort((a, b) => hashStr(`rival:${a}`) - hashStr(`rival:${b}`) || a.localeCompare(b));
    const i = ids.indexOf(club.id);
    if (i >= 0 && ids.length > 1) {
      const partner = i % 2 === 0 ? ids[i + 1] ?? ids[i - 1] : ids[i - 1];
      if (partner) out.add(partner);
    }
  }
  club.rivals = [...out].slice(0, 3);
  return club.rivals;
}

/** Legt die Rivalen aller Vereine fest, damit beide Seiten dieselbe Paarung sehen. */
export function assignRivals(g: Game): void {
  for (const c of Object.values(g.clubs)) c.rivals = undefined;
  for (const c of Object.values(g.clubs)) {
    for (const r of rivalsOf(g, c)) {
      const o = g.clubs[r];
      if (o && !(o.rivals ?? []).includes(c.id)) o.rivals = [...(o.rivals ?? []), c.id].slice(0, 3);
    }
  }
}

export function isDerby(g: Game, f: Fixture): boolean {
  const h = g.clubs[f.h], a = g.clubs[f.a];
  if (!h || !a) return false;
  return rivalsOf(g, h).includes(a.id) || rivalsOf(g, a).includes(h.id);
}

export function moodOf(club: Club): number {
  return club.mood ?? 60;
}
export function moodLabel(m: number): string {
  return m >= 85 ? 'Euphorie' : m >= 68 ? 'Begeistert' : m >= 52 ? 'Zufrieden' : m >= 38 ? 'Ruhig' : m >= 24 ? 'Unruhig' : 'Wütend';
}
/** Wirkung der Fanstimmung auf Zuschauer und Fanartikel (0,88 bis 1,08, neutral bei mittlerer Stimmung). */
export function moodFactor(club: Club): number {
  return 1 + 0.2 * ((moodOf(club) - 60) / 100);
}
export function changeMood(club: Club, d: number): void {
  club.mood = clamp(Math.round((moodOf(club) + d) * 10) / 10, 0, 100);
}

/** Fanstimmung nach einem Spiel. Derbys zählen doppelt. */
export function moodAfterMatch(club: Club, gf: number, ga: number, derby: boolean, home: boolean): void {
  const base = gf > ga ? 5 : gf === ga ? (home ? -1 : 1) : -5;
  const big = Math.abs(gf - ga) >= 3 ? 1.5 : 1;
  changeMood(club, base * big * (derby ? 2 : 1));
}

/** Wöchentlich: Stimmung pendelt langsam zur Mitte, überhöhte Preise kosten Stimmung. */
export function moodWeekly(club: Club, priceRatio: number): void {
  const m = moodOf(club);
  let d = (60 - m) * 0.04;
  if (priceRatio > 1.35) d -= Math.min(2, (priceRatio - 1.35) * 4);
  else if (priceRatio < 0.8) d += 0.4;
  changeMood(club, d);
}

/** Erfundene Rufe und Bilder von den Rängen für den Live-Ticker, ohne echte Liedtexte. */
const CHANTS_GOAL = [
  'Die Kurve explodiert, Schals fliegen durch die Luft.',
  'Ohrenbetäubender Jubel, die Fans hüpfen auf den Rängen.',
  'Ein Wechselgesang zieht durchs ganze Stadion.',
  'Die Fans feiern ihren Torschützen mit Sprechchören.',
  'Konfetti regnet von der Tribüne, die Stimmung kocht.',
];
const CHANTS_DERBY = [
  'Derbytime! Choreografie über die ganze Kurve, das Stadion ist ein Hexenkessel.',
  'Gellende Pfiffe für die Gäste, die Heimkurve zeigt ein riesiges Banner.',
  'Beide Fanlager liefern sich schon vor dem Anpfiff ein Duell der Gesänge.',
];
export function chantFor(kind: 'goal' | 'derby', seed: string): string {
  const list = kind === 'goal' ? CHANTS_GOAL : CHANTS_DERBY;
  return list[(hashStr(seed) >>> 0) % list.length];
}
