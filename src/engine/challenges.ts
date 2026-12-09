// Herausforderungen: besondere Startbedingungen mit klarem Ziel und Bewertung am Saisonende.
import type { Club, Game, LeagueComp, SeasonSummary } from './types';
import { rngFor } from './rng';
import { overall, fmtMoney } from './model';
import { squad } from './lineup';
import { removeFromLineup } from './transfers';
import { book, news, loanLimit } from './economy';
import { table } from './schedule';

export interface Challenge { id: string; name: string; desc: string; goal: string }
export const CHALLENGES: Challenge[] = [
  { id: 'abstieg', name: 'Abstiegskampf', desc: 'Der Verein startet mit neun Punkten Abzug in die Saison.', goal: 'Klassenerhalt trotz Punktabzug' },
  { id: 'pleite', name: 'Pleiteverein', desc: 'Die Kassen sind leer, der Verein steht tief im Minus.', goal: 'Saisonende ohne Lizenzauflagen, Schulden unter dem Kreditrahmen' },
  { id: 'verletzt', name: 'Verletzungsmisere', desc: 'Die sechs besten Spieler fallen zu Saisonbeginn wochenlang aus.', goal: 'Das Saisonziel des Vorstands erreichen' },
  { id: 'umbruch', name: 'Kader im Umbruch', desc: 'Die acht besten Spieler haben den Verein verlassen. Dafür gibt es 25 Mio. € für den Neuaufbau.', goal: 'Obere Tabellenhälfte' },
  { id: 'titel', name: 'Titeldruck', desc: 'Der Vorstand erwartet die Meisterschaft und ist ungeduldig.', goal: 'Meisterschaft' },
];

export function applyChallenge(g: Game, club: Club, id: string): void {
  const ch = CHALLENGES.find((x) => x.id === id);
  if (!ch) return;
  const rng = rngFor(g, 'challenge', club.id, id);
  const best = squad(g, club.id).sort((a, b) => overall(b) - overall(a));
  if (id === 'abstieg') { club.deduct = 9; club.board.obj = 'klassenerhalt'; }
  if (id === 'pleite') { club.fin.bal = -Math.round(loanLimit(club) * 1.5); club.fin.loan = 0; }
  if (id === 'verletzt') for (const p of best.slice(0, 6)) p.inj = { w: rng.int(6, 14), name: rng.pick(['Kreuzbandzerrung', 'Muskelfaserriss', 'Sprunggelenksverletzung', 'Mittelfußbruch']) };
  if (id === 'umbruch') {
    for (const p of best.slice(0, 8)) { removeFromLineup(club, p.id); p.club = null; p.con = null; p.listed = null; }
    book(g, club, 'sonstiges', 25_000_000, 'Startkapital für den Neuaufbau');
  }
  if (id === 'titel') { club.board.obj = 'meister'; club.board.target = 1; club.board.conf = 35; }
  const h = g.humans.find((x) => x.club === club.id);
  if (h) h.challenge = { id, name: ch.name, goal: ch.goal, season: g.season };
  news(g, club.id, 'vorstand', `Herausforderung: ${ch.name}`, `${ch.desc} Ihr Ziel: ${ch.goal}.`);
}

/** Bewertung am Saisonende: geschafft oder nicht, dazu ein bis drei Sterne. */
export function evaluateChallenges(g: Game, summary: SeasonSummary): void {
  for (const h of g.humans) {
    const ch = h.challenge;
    if (!ch || ch.result || ch.season !== g.season) continue;
    const club = g.clubs[h.club];
    if (!club || h.sacked) { ch.result = { ok: false, stars: 0, text: 'Entlassen vor Saisonende.' }; continue; }
    const l = g.comps[club.league] as LeagueComp;
    const t = table(g, l.id);
    const pos = t.findIndex((r) => r.club === club.id) + 1;
    const n = t.length;
    const safe = n - (l.relegate ?? 0) - (l.playoff ? 1 : 0);
    const relCup = summary.cups.find((c) => c.id === `${l.id}-REL`);
    let ok = false, margin = 0, text = '';
    if (ch.id === 'abstieg') {
      ok = pos <= safe || (pos === safe + 1 && relCup?.winner === club.id);
      margin = safe - pos;
      text = `Platz ${pos} von ${n}.`;
    } else if (ch.id === 'pleite') {
      ok = club.fin.bal >= -loanLimit(club);
      margin = Math.floor((club.fin.bal + loanLimit(club)) / Math.max(1, loanLimit(club)) * 2);
      text = `Kontostand ${fmtMoney(club.fin.bal)}.`;
    } else if (ch.id === 'verletzt') {
      ok = pos <= club.board.target;
      margin = club.board.target - pos;
      text = `Platz ${pos}, Ziel war Platz ${club.board.target}.`;
    } else if (ch.id === 'umbruch') {
      ok = pos <= Math.ceil(n / 2);
      margin = Math.ceil(n / 2) - pos;
      text = `Platz ${pos} von ${n}.`;
    } else if (ch.id === 'titel') {
      ok = pos === 1;
      margin = ok ? t[0].pts - (t[1]?.pts ?? 0) : -1;
      text = ok ? `Meister mit ${margin} Punkten Vorsprung.` : `Platz ${pos}.`;
    }
    const stars = !ok ? 0 : margin >= 6 ? 3 : margin >= 3 ? 2 : 1;
    ch.result = { ok, stars, text };
    news(g, club.id, 'vorstand', ok ? `Herausforderung gemeistert: ${ch.name}` : `Herausforderung verfehlt: ${ch.name}`, `${text} ${ok ? `Bewertung ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}.` : 'Vielleicht klappt es beim nächsten Versuch.'}`);
  }
}
