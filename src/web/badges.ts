// Rote Zahlen an den Bereichen der Navigation: ungelesene Neuigkeiten je Bereich und Probleme in der Aufstellung.
import { checkLineup, type News } from '../engine';
import { S, act, bump, myClub, type Screen } from './store';

/** Ordnet eine Nachricht dem Bereich zu, in dem man sich darum kümmert. */
export function newsSection(n: News): Screen {
  const t = n.title;
  if (n.cat === 'verletzung' || n.cat === 'vertrag') return 'squad';
  if (/Stadion|Bandenwerbung|Werbeangebot|Bau fertig|Bauarbeit|Namensrecht/.test(t)) return 'stadium';
  if (/umgeschult|Trainingslager|Einzeltraining|Mentor/.test(t)) return 'training';
  switch (n.cat) {
    case 'transfer': return 'transfers';
    case 'finanzen': return 'finance';
    case 'jugend': case 'verein': return 'club';
    case 'spiel': case 'liga': return 'league';
    default: return 'office';
  }
}

function isRead(n: News): boolean {
  return S.online ? S.online.read.includes(n.id) : !!n.read;
}

function myNews(): News[] {
  const g = S.game;
  if (!g) return [];
  const club = myClub();
  return g.news.filter((n) => n.club === club || n.club === null);
}

/** Zahl für jeden Bereich. Nachrichten zählt alles Ungelesene, die Aufstellung zusätzlich ihre Fehler. */
export function sectionBadges(): Partial<Record<Screen, number>> {
  const out: Partial<Record<Screen, number>> = {};
  const g = S.game;
  if (!g) return out;
  let all = 0;
  for (const n of myNews()) {
    if (isRead(n)) continue;
    all++;
    const s = newsSection(n);
    out[s] = (out[s] ?? 0) + 1;
  }
  out.news = all;
  const club = g.clubs[myClub()];
  if (club && g.phase !== 'end') {
    const errs = checkLineup(g, club).errors.length;
    if (errs) out.lineup = (out.lineup ?? 0) + errs;
  }
  return out;
}

/** Beim Besuch eines Bereichs gelten seine Neuigkeiten als gelesen. */
export function markSectionRead(screen: Screen): void {
  if (!S.game || screen === 'news') return;
  const ids = myNews().filter((n) => !isRead(n) && newsSection(n) === screen).map((n) => n.id);
  if (!ids.length) return;
  if (S.online) {
    S.online.read = [...S.online.read, ...ids].slice(-500);
    try { localStorage.setItem(`fl:read:${S.online.league.id}`, JSON.stringify(S.online.read)); } catch { /* ohne Speicher */ }
    bump();
  } else void act({ t: 'read', ids }, true);
}
