// Training, Fitness, Form, Moral, Spielerentwicklung, Alterung, Jugend und Trainingslager.
import type { AttrKey, Club, Game, Player, TrainingFocus } from './types';
import { ATTR_KEYS } from './types';
import { Rng, hashSeed } from './rng';
import { POS_WEIGHTS, age, clamp, overall, posRating, salaryDemand, modelValue } from './model';
import { genAttrs } from './dataset';
import { FIRST, LAST } from './names';
import { staffLvl, book, news, tierOf, youthQuality, prodigyChance } from './economy';
import { emptyStats } from './world';
import { invalidateSquads } from './lineup';

const FOCUS: Record<TrainingFocus, Partial<Record<AttrKey, number>>> = {
  ausgewogen: {},
  kondition: { sta: 2, pac: 1.4 },
  technik: { tec: 2, pas: 1.6 },
  abwehr: { def: 2, hea: 1.5 },
  angriff: { sho: 2, pac: 1.3, hea: 1.2 },
  torwart: { gk: 2.2 },
};
export const FOCUS_NAMES: Record<TrainingFocus, string> = {
  ausgewogen: 'Ausgewogen', kondition: 'Kondition und Tempo', technik: 'Technik und Passspiel', abwehr: 'Zweikampf und Kopfball', angriff: 'Abschluss', torwart: 'Torwarttraining',
};
export const INTENSITY_NAMES = ['Locker', 'Normal', 'Hart'];

function develop(p: Player, amount: number, focus: TrainingFocus): void {
  if (amount === 0) return;
  const w = POS_WEIGHTS[p.pos];
  const f = FOCUS[focus];
  let total = 0;
  const mult: Partial<Record<AttrKey, number>> = {};
  for (const k of ATTR_KEYS) {
    const base = (w[k] ?? 0) + 0.04;
    const m = base * (f[k] ?? 1);
    mult[k] = m;
    total += m * (w[k] ?? 0);
  }
  // so skalieren, dass die Positionsstärke um etwa amount steigt
  const scale = total > 0 ? amount / total : 0;
  for (const k of ATTR_KEYS) {
    if (p.pos !== 'TW' && k === 'gk') continue;
    p.attr[k] = clamp(Math.round((p.attr[k] + (mult[k] ?? 0) * scale) * 100) / 100, 1, 99);
  }
}

function decline(p: Player, ag: number): void {
  if (ag < 30) return;
  const d = (ag - 29) * 0.02;
  p.attr.pac = Math.max(1, Math.round((p.attr.pac - d * 1.6) * 100) / 100);
  p.attr.sta = Math.max(1, Math.round((p.attr.sta - d * 1.3) * 100) / 100);
  for (const k of ATTR_KEYS) {
    if (k === 'pac' || k === 'sta') continue;
    if (p.pos === 'TW' && k === 'gk' && ag < 34) continue;
    p.attr[k] = Math.max(1, Math.round((p.attr[k] - d * 0.35) * 100) / 100);
  }
}

/** Höchstzahl der Einzeltrainingspläne, abhängig vom Co-Trainer. */
export function maxIndiv(club: Club): number {
  return 3 + staffLvl(club, 'co');
}
/** Wochen für eine Umschulung auf eine neue Position. */
export function retrainWeeks(club: Club): number {
  return 13 - staffLvl(club, 'co');
}
/** Mentor ist ein erfahrener Spieler desselben Vereins. */
/** Mindestalter für Mentoren. */
export const MENTOR_MIN_AGE = 22;

export function canMentor(g: Game, mentor: Player, young: Player): string | null {
  if (mentor.id === young.id) return 'Ein Spieler kann sich nicht selbst betreuen.';
  if (!mentor.club || mentor.club !== young.club) return 'Mentor und Talent müssen im selben Verein spielen.';
  if (age(young, g.season) > 21) return 'Mentoren gibt es nur für Spieler bis 21 Jahre.';
  if (age(mentor, g.season) < MENTOR_MIN_AGE) return `Ein Mentor muss mindestens ${MENTOR_MIN_AGE} Jahre alt sein.`;
  return null;
}

/** Wöchentliche Trainingswirkung für alle Spieler eines Vereins (oder vereinslose Spieler bei club = null). */
export function weeklyTraining(g: Game, club: Club | null, players: Player[], rng: Rng, matchesPlayed: number): void {
  const intensity = club ? club.training.intensity : 0;
  const focus = club ? club.training.focus : 'ausgewogen';
  const co = club ? staffLvl(club, 'co') : 1;
  const tw = club ? staffLvl(club, 'tw') : 1;
  const physio = club ? staffLvl(club, 'physio') : 1;
  const facility = club ? 1 + 0.06 * club.stadium.trainingCenter : 0.8;
  for (const p of players) {
    const ag = age(p, g.season);
    const ovr = posRating(p.attr, p.pos);
    // Entwicklung
    if (ag <= 29 && p.pot > ovr) {
      const base = ag <= 19 ? 0.13 : ag <= 21 ? 0.11 : ag <= 23 ? 0.075 : ag <= 26 ? 0.04 : 0.015;
      const gap = clamp((p.pot - ovr) / 10, 0, 1);
      const intF = [0.75, 1, 1.25][intensity];
      const coachF = 1 + 0.08 * ((p.pos === 'TW' ? tw : co) - 3);
      const playF = club ? 0.8 + 0.4 * clamp((p.st.apps + 0.7 * (p.resApps ?? 0)) / Math.max(1, matchesPlayed), 0, 1) : 0.6;
      const injF = p.inj ? 0.2 : 1;
      const indivF = p.train ? 1.15 : 1;
      const m = p.mentor ? g.players[p.mentor] : null;
      const mentorF = m && m.club === p.club && ag <= 21 ? 1.2 + clamp((overall(m) - overall(p)) / 100, 0, 0.15) : 1;
      develop(p, base * gap * intF * coachF * facility * playF * injF * indivF * mentorF, p.train?.focus ?? focus);
    }
    if (club && p.mentor) {
      const m = g.players[p.mentor];
      if (!m || m.club !== p.club || ag > 21) p.mentor = null;
      else { p.mor = clamp(p.mor + 0.6, 0, 100); m.mor = clamp(m.mor + 0.3, 0, 100); }
    }
    // Umschulung auf eine neue Position
    if (club && p.train?.pos && p.train.pos !== p.pos && !p.inj) {
      p.train.weeks = (p.train.weeks ?? 0) + 1;
      if (p.train.weeks >= retrainWeeks(club)) {
        const np = p.train.pos;
        p.learned = [...new Set([...(p.learned ?? []), np])];
        p.train = { focus: p.train.focus };
        if (club.human) news(g, club.id, 'verein', `${p.last} hat umgeschult`, `${p.first} ${p.last} beherrscht jetzt auch die Position ${np}.`);
      }
    }
    decline(p, ag);
    // Fitness, Form, Moral
    if (!p.inj) p.fit = clamp(p.fit + 13 - 4 * intensity + physio * 0.8 + (focus === 'kondition' ? 2 : 0), 20, 100);
    p.form = clamp(p.form + (50 - p.form) * 0.15, 0, 100);
    p.mor = clamp(p.mor + (62 - p.mor) * 0.08, 0, 100);
    // Trainingsverletzungen
    if (club && !p.inj && rng.chance((0.0012 + 0.0016 * intensity) * (1.25 - physio * 0.08))) {
      const w = rng.int(1, 3);
      p.inj = { w, name: rng.pick(['Zerrung', 'Prellung', 'Muskelverhärtung']) };
      news(g, club.id, 'verletzung', `${p.last} im Training verletzt`, `${p.first} ${p.last} fällt mit einer ${p.inj.name} etwa ${w} ${w === 1 ? 'Woche' : 'Wochen'} aus.`);
    }
  }
}

export interface CampOption { id: number; name: string; cost: number; fit: number; mor: number; dev: number }
export function campOptions(g: Game, club: Club): CampOption[] {
  const t = tierOf(g, club);
  const f = t === 1 ? 1 : t === 2 ? 0.5 : 0.25;
  return [
    { id: 0, name: 'Sportschule im Inland', cost: Math.round(150_000 * f), fit: 6, mor: 4, dev: 1 },
    { id: 1, name: 'Höhentrainingslager in den Alpen', cost: Math.round(550_000 * f), fit: 12, mor: 5, dev: 2 },
    { id: 2, name: 'Trainingslager im sonnigen Süden', cost: Math.round(850_000 * f), fit: 9, mor: 14, dev: 2 },
  ];
}

export function doCamp(g: Game, club: Club, players: Player[], opt: CampOption): void {
  book(g, club, 'trainingslager', -opt.cost, opt.name);
  const rng = new Rng(hashSeed(g.seed, g.serial, 'camp', club.id));
  for (let i = 0; i < opt.dev; i++) weeklyTraining(g, club, players, rng, 1);
  for (const p of players) {
    p.fit = clamp(p.fit + opt.fit, 0, 100);
    p.mor = clamp(p.mor + opt.mor, 0, 100);
  }
  club.camps = campsUsed(club) + 1;
  club.campSerial = g.serial;
  club.camp = false;
}

/** Höchstzahl der Trainingslager je Saison. */
export const MAX_CAMPS = 3;
/** Bisher gebuchte Trainingslager in dieser Saison (ältere Spielstände zählen das alte Merkmal mit). */
export function campsUsed(club: Club): number {
  return (club.camps ?? 0) + (club.camp ? 1 : 0);
}
/** Grund, warum gerade kein Trainingslager möglich ist, sonst null. */
export function campBlock(g: Game, club: Club, open: boolean): string | null {
  if (campsUsed(club) >= MAX_CAMPS) return `Die Mannschaft war in dieser Saison schon ${MAX_CAMPS}-mal im Trainingslager. Mehr sind erst in der nächsten Saison möglich.`;
  if (club.campSerial === g.serial && g.phase === 'season') return 'Diese Woche war die Mannschaft schon im Trainingslager. Das nächste ist frühestens in der kommenden Woche möglich.';
  if (club.campSerial === g.serial && g.phase === 'pre') return 'In der Saisonvorbereitung war die Mannschaft schon im Trainingslager. Weitere sind in den Vorbereitungswochen und der Winterpause möglich.';
  if (!open) return 'Ein Trainingslager ist nur in der Vorbereitung, in der Winterpause und während des Transferfensters möglich.';
  return null;
}

/** Erzeugt Nachwuchsspieler für einen Verein zu Saisonbeginn. */
export function youthIntake(g: Game, club: Club, rng: Rng): Player[] {
  const lvl = staffLvl(club, 'jugend');
  const n = 2 + (lvl >= 4 ? 1 : 0) + (club.stadium.youthCenter >= 2 ? 1 : 0) + (rng.chance(0.3) ? 1 : 0);
  const out: Player[] = [];
  const natHome = club.country;
  const q = youthQuality(club);
  const prodigy = rng.chance(prodigyChance(club)) ? rng.int(0, n - 1) : -1;
  for (let i = 0; i < n; i++) {
    const pos = rng.pick(['TW', 'IV', 'IV', 'LV', 'RV', 'DM', 'ZM', 'ZM', 'LM', 'RM', 'OM', 'ST', 'ST'] as const);
    const ag = rng.int(16, 18);
    let ovr = clamp(Math.round(26 + club.rep * 0.22 + lvl * 1.8 + club.stadium.youthCenter * 1.5 + (club.youthBudget ?? 0) * 1.5 + rng.normal(0, 4)), 25, 62);
    let pot = clamp(Math.round(ovr + 11 + lvl * 2.5 + club.stadium.youthCenter * 2 + (club.youthBudget ?? 0) * 2 + rng.normal(0, 7)), ovr + 4, 92);
    if (i === prodigy) {
      // Ausnahmetalent: deutlich stärker und mit sehr hohem Potenzial
      ovr = clamp(Math.round(52 + q * 10 + rng.normal(0, 3)), 48, 68);
      pot = clamp(Math.round(86 + q * 6 + rng.normal(0, 2.5)), 84, 97);
    }
    const nat = rng.chance(0.85) ? natHome : rng.pick(['NED', 'POL', 'TUR', 'CRO', 'AUT', 'SUI', 'DEN']);
    const fl = FIRST[nat] ?? FIRST.GER;
    const ll = LAST[nat] ?? LAST.GER;
    const attr = genAttrs(rng, pos, ovr);
    const id = `p${g.nextId++}`;
    const realOvr = Math.round(posRating(attr, pos));
    const p: Player = {
      id, first: rng.pick(fl), last: rng.pick(ll), nat, born: g.season - ag, pos, attr, pot, fit: 90, form: 50, mor: 70,
      inj: null, sus: 0, yel: 0, club: null, con: null, val: modelValue(realOvr, pot, ag, 3),
      src: { attr: 'generiert', val: 'modell', con: 'generiert' }, st: emptyStats(), car: { apps: 0, goals: 0, seasons: 0 }, youth: true,
    };
    if (i === prodigy) {
      p.prodigy = true;
      if (club.human) news(g, club.id, 'verein', 'Ausnahmetalent in der Jugend!', `Der Jugendtrainer schwärmt von ${p.first} ${p.last} (${ag} Jahre, ${p.pos}). So ein Talent sieht man selten. Unterschreiben Sie schnell, bevor andere Vereine aufmerksam werden.`);
    }
    g.players[id] = p;
    out.push(p);
  }
  return out;
}

export function signYouth(g: Game, club: Club, p: Player): void {
  p.club = club.id;
  invalidateSquads();
  p.youth = false;
  p.con = { sal: Math.max(salaryDemand(overall(p), age(p, g.season), club.rep) * 0.6, 15_000), until: g.season + 2 };
  club.youthIntake = club.youthIntake.filter((x) => x !== p.id);
}

export function releaseYouth(g: Game, club: Club, p: Player): void {
  club.youthIntake = club.youthIntake.filter((x) => x !== p.id);
  delete g.players[p.id];
}
