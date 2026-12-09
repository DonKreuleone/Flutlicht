// Zentrales Datenmodell der Spielwelt. Alles hier ist reines JSON und damit speicherbar.

export type Pos = 'TW' | 'IV' | 'LV' | 'RV' | 'DM' | 'ZM' | 'LM' | 'RM' | 'OM' | 'ST';
export const POSITIONS: Pos[] = ['TW', 'IV', 'LV', 'RV', 'DM', 'ZM', 'LM', 'RM', 'OM', 'ST'];

export type AttrKey = 'gk' | 'def' | 'pas' | 'tec' | 'pac' | 'sho' | 'hea' | 'sta';
export const ATTR_KEYS: AttrKey[] = ['gk', 'def', 'pas', 'tec', 'pac', 'sho', 'hea', 'sta'];
export type Attrs = Record<AttrKey, number>;

/** Herkunft eines Wertes: aus Daten übernommen, aus anderen Werten abgeleitet, oder fiktiv generiert. */
export type ValueSource = 'daten' | 'abgeleitet' | 'generiert' | 'modell';

export interface SeasonStats {
  apps: number; mins: number; goals: number; assists: number; yel: number; red: number;
  gradeSum: number; gradeN: number;
}

export interface Contract { sal: number; until: number }

export interface Player {
  id: string;
  first: string;
  last: string;
  nat: string;
  born: number;
  pos: Pos;
  attr: Attrs;
  pot: number;
  fit: number;
  form: number;
  mor: number;
  inj: { w: number; name: string } | null;
  sus: number;
  yel: number;
  club: string | null;
  con: Contract | null;
  loan?: { from: string; until: number; share: number } | null;
  val: number;
  src: { attr: ValueSource; val: ValueSource; con: ValueSource };
  st: SeasonStats;
  car: { apps: number; goals: number; seasons: number };
  listed?: number | null;
  loanList?: boolean;
  /** Termin, an dem der Spieler auf die Transfer- oder Leihliste kam, und letzter Hinweis ohne Interessenten. */
  listedAt?: number;
  loanAt?: number;
  noBuyerAt?: number;
  youth?: boolean;
  /** Ausnahmetalent aus der eigenen Jugend. */
  prodigy?: boolean;
  retiring?: boolean;
  /** Spielt in der zweiten Mannschaft. */
  reserve?: boolean;
  /** Stärke zu Saisonbeginn, für die Anzeige der Entwicklung. */
  ovrStart?: number;
  /** Einsätze in der zweiten Mannschaft in dieser Saison. */
  resApps?: number;
  /** Einzeltraining: eigener Schwerpunkt, optional Umschulung auf eine neue Position. */
  train?: { focus: TrainingFocus; pos?: Pos; weeks?: number } | null;
  /** Erlernte zusätzliche Positionen. */
  learned?: Pos[];
  /** Mentor (erfahrener Mitspieler) eines jungen Spielers. */
  mentor?: string | null;
  retired?: boolean;
}

export type StaffRole = 'co' | 'tw' | 'physio' | 'scout' | 'jugend';
export const STAFF_ROLES: StaffRole[] = ['co', 'tw', 'physio', 'scout', 'jugend'];
export interface Staff { name: string; lvl: number; sal: number }

export type Mentality = -2 | -1 | 0 | 1 | 2;
export type Style = 'ausgewogen' | 'kurzpass' | 'fluegel' | 'konter' | 'lange_baelle';
export interface Tactic {
  formation: string;
  /** Eigene Positionen je Platz, überschreiben die Grundformation. */
  custom?: Pos[];
  /** Frei gezogene Plätze auf dem Feld je Position ([quer, Tiefe] in Prozent). */
  customXY?: ([number, number] | null)[];
  style: Style;
  mentality: Mentality;
  pressing: 0 | 1 | 2;
  hardness: 0 | 1 | 2;
  offside: boolean;
}
export type Role = 'normal' | 'offensiv' | 'defensiv';
export interface Lineup {
  xi: (string | null)[];
  roles: Role[];
  bench: string[];
  captain: string | null;
  pk: string | null;
  fk: string | null;
}
export interface MatchPlan {
  autoSubs: boolean;
  subFrom: number;
  trailingFrom: number | null;
  leadingFrom: number | null;
}
export type TrainingFocus = 'ausgewogen' | 'kondition' | 'technik' | 'abwehr' | 'angriff' | 'torwart';
export interface Training { intensity: 0 | 1 | 2; focus: TrainingFocus }

export interface Construction { kind: BuildKind; left: number; total: number; cost: number; amt?: number; tips?: number }
export type BuildKind =
  | 'steh' | 'sitz' | 'dach' | 'vip' | 'rasen' | 'flutlicht' | 'anzeige'
  | 'fanshop' | 'gastro' | 'parken' | 'strasse' | 'jugendzentrum' | 'trainingszentrum' | 'hotel' | 'museum' | 'reha';

export interface Stadium {
  name: string;
  standing: number;
  seated: number;
  covered: number;
  vip: number;
  pitch: number;
  lights: boolean;
  board: boolean;
  shop: number;
  food: number;
  parking: number;
  road: number;
  youthCenter: number;
  trainingCenter: number;
  hotel?: number;
  museum?: number;
  reha?: number;
  /** Ursprünglicher Stadionname, solange die Namensrechte verkauft sind. */
  baseName?: string;
  builds: Construction[];
}

export type FinCat =
  | 'zuschauer' | 'tv' | 'sponsor' | 'werbung' | 'fanartikel' | 'erlebnis' | 'gastro' | 'praemien' | 'namensrecht' | 'transfer_ein' | 'zinsertrag' | 'anlagen' | 'schummel'
  | 'gehalt_spieler' | 'gehalt_stab' | 'unterhalt' | 'bau' | 'transfer_aus' | 'zinsen' | 'jugend'
  | 'trainingslager' | 'abfindung' | 'scouting' | 'sonstiges';
export const INCOME_CATS: FinCat[] = ['zuschauer', 'tv', 'sponsor', 'werbung', 'fanartikel', 'erlebnis', 'gastro', 'praemien', 'namensrecht', 'transfer_ein', 'zinsertrag', 'anlagen', 'schummel'];
export const EXPENSE_CATS: FinCat[] = ['gehalt_spieler', 'gehalt_stab', 'unterhalt', 'bau', 'transfer_aus', 'zinsen', 'jugend', 'trainingslager', 'abfindung', 'scouting', 'sonstiges'];

/** Festgeld: angelegt im Spielzug start, fällig am Ende der Saison until. */
export interface Deposit { id: number; amt: number; rate: number; years: number; start: number; until: number }
export interface FinEntry { s: number; label: string; cat: FinCat; amt: number; text?: string }
export interface Finance {
  bal: number;
  loan: number;
  loanRate: number;
  /** Guthaben auf dem Tagesgeldkonto, jederzeit verfügbar, nicht im Kontostand enthalten. */
  savings?: number;
  /** Festgeldanlagen mit fester Laufzeit. */
  deposits?: Deposit[];
  depositId?: number;
  season: Partial<Record<FinCat, number>>;
  lastSeason: Partial<Record<FinCat, number>>;
  log: FinEntry[];
  weeks: { label: string; inc: number; exp: number; bal: number }[];
}

export interface Sponsor { name: string; perSeason: number; winBonus: number; goalBonus: number; years: number; until: number; global?: boolean }
/** Vertrag über Bandenwerbung im Stadion. */
export interface BoardDeal { name: string; perSeason: number; years: number; until: number; col: [string, string]; /** Spielzug, an dem das Angebot eingegangen ist. */ at?: number }
/** Verkauf der Namensrechte am Stadion an einen Partner. */
export interface NamingDeal { sponsor: string; arena: string; perSeason: number; years: number; until: number; col: [string, string]; at?: number }

export type ObjectiveKey = 'meister' | 'europa' | 'oben' | 'mittelfeld' | 'klassenerhalt' | 'aufstieg' | 'pokal';
export interface Board { obj: ObjectiveKey; target: number; conf: number; warnings: number }

export interface Club {
  id: string;
  name: string;
  short: string;
  city: string;
  country: string;
  league: string;
  rep: number;
  col: [string, string];
  fans: number;
  stadium: Stadium;
  fin: Finance;
  prices: { standing: number; seated: number; vip: number };
  sponsor: Sponsor | null;
  sponsorOffers: Sponsor[];
  boards?: BoardDeal[];
  /** Jugendförderung: 0 normal, 1 erhöht, 2 maximal. */
  youthBudget?: number;
  boardOffers?: BoardDeal[];
  naming?: NamingDeal | null;
  namingOffers?: NamingDeal[];
  staff: Record<StaffRole, Staff | null>;
  staffOffers?: Partial<Record<StaffRole, Staff[]>>;
  tactic: Tactic;
  lineup: Lineup;
  plan: MatchPlan;
  training: Training;
  board: Board;
  scouted: Record<string, 1>;
  /** Merkliste: 1 gemerkt, 2 bereits als verfügbar gemeldet. */
  watch?: Record<string, 1 | 2>;
  youthIntake: string[];
  human: boolean;
  manager: string;
  deduct: number;
  history: { season: number; league: string; pos: number }[];
  /** Altes Merkmal aus Format 2, nur noch für ältere Spielstände gelesen. */
  camp: boolean;
  /** Woche der letzten Nachfrage nach Werbeangeboten. */
  boardAsk?: number;
  /** Aktiendepot: Stückzahl und Einstandskosten. */
  depot?: Record<string, { n: number; cost: number }>;
  /** Eigene Immobilien. */
  props?: Property[];
  /** Vereinsrekorde. */
  records?: Partial<Record<'bigWin' | 'worstLoss' | 'attendance' | 'buy' | 'sell' | 'scorer' | 'unbeaten' | 'points', { v: number; text: string; season: number }>>;
  /** Laufende Serien. */
  runs?: { unbeaten: number };
  /** Hall of Fame: Titel mit Manager. */
  fame?: { season: number; text: string; manager: string }[];
  /** Rivalen für Derbys. */
  rivals?: string[];
  /** Fanstimmung 0 bis 100. */
  mood?: number;
  /** Ausgelobte Siegprämie für ein bestimmtes Spiel. */
  matchBonus?: { level: 1 | 2 | 3; fid: string } | null;
  /** Trainingslager in dieser Saison. */
  camps?: number;
  /** Woche (serial) des letzten Trainingslagers. */
  campSerial?: number;
  crest?: string;
}

export interface LeagueComp {
  id: string;
  type: 'league';
  country: string;
  name: string;
  short: string;
  tier: number;
  clubs: string[];
  rounds: string[][];
  promote: number;
  relegate: number;
  playoff: boolean;
  euro: number;
  tv: number;
}
export interface CupRound { name: string; fixtures: string[]; byes: string[]; drawn: boolean; twoLegs?: boolean; group?: boolean }
export interface CupComp {
  id: string;
  type: 'cup';
  scope: 'national' | 'intl' | 'playoff';
  country: string | null;
  name: string;
  short: string;
  entrants: string[];
  rounds: CupRound[];
  winner: string | null;
  prize: number[];
  /** Wettbewerb mit Gruppenphase. */
  format?: 'groups';
  groups?: { name: string; clubs: string[] }[];
  groupCount?: number;
}
export type Competition = LeagueComp | CupComp;

export interface FixtureEvent { m: number; t: 'g' | 'y' | 'r' | 'i' | 's' | 'og' | 'pg'; side: 0 | 1; p: string; p2?: string }
export interface Fixture {
  id: string;
  comp: string;
  round: number;
  h: string;
  a: string;
  played: boolean;
  hg: number;
  ag: number;
  et?: boolean;
  pen?: [number, number];
  ev?: FixtureEvent[];
  att?: number;
  /** Zuschauer je Kategorie und Ticketeinnahmen des Heimvereins. */
  gate?: { s: number; t: number; v: number; inc: number };
  first?: string;
  neutral?: boolean;
  grades?: Record<string, number>;
  ticker?: TickerLine[];
  stats?: { shots: [number, number]; onT: [number, number]; poss: [number, number] };
}
/** Angaben zu einer Torszene für die Darstellung (Art, Ausgang, Schütze, Torwart). */
export interface ShotInfo { kind: 'normal' | 'head' | 'fk' | 'counter' | 'pen' | 'og'; res: 'tor' | 'gehalten' | 'vorbei' | 'drueber' | 'pfosten' | 'latte'; p: string; k?: string; big: boolean; so?: boolean }
export interface TickerLine { m: number; side: -1 | 0 | 1; k: string; text: string; score?: [number, number]; x?: ShotInfo }

export interface CalEvent {
  /** Name steht fest und wird nicht aus der Pokalgröße abgeleitet. */
  fixed?: boolean;
  kind: 'league' | 'cup' | 'playoff' | 'pause';
  label: string;
  week: number;
  cups?: { id: string; round: number }[];
}

export interface Country {
  id: string;
  name: string;
  active: boolean;
  leagues: string[];
  cup: string | null;
  coef: number;
}

export interface Human {
  club: string;
  name: string;
  uid?: string;
  rep: number;
  history: { season: number; club: string; league: string; pos: number; note: string }[];
  sacked?: { offers: string[] } | null;
  /** Gewählte Herausforderung mit Ergebnis. */
  challenge?: { id: string; name: string; goal: string; season: number; result?: { ok: boolean; stars: number; text: string } };
  /** Freigeschaltete Erfolge. */
  ach?: Record<string, { season: number }>;
  ready?: boolean;
  away?: boolean;
}

export type NewsCat = 'spiel' | 'transfer' | 'verein' | 'finanzen' | 'vorstand' | 'liga' | 'verletzung' | 'jugend' | 'vertrag' | 'system';
export interface News { id: number; serial: number; label: string; club: string | null; cat: NewsCat; title: string; text: string; read?: boolean }

export interface TransferOffer {
  id: string;
  player: string;
  buyer: string;
  seller: string | null;
  fee: number;
  sal: number;
  yrs: number;
  loan: boolean;
  status: 'offen' | 'angenommen' | 'abgelehnt' | 'abgelaufen' | 'zurueckgezogen';
  created: number;
  expires: number;
}

export interface SeasonSummary {
  season: number;
  leagues: { id: string; name: string; champion: string; table: { club: string; pts: number; gd: number }[]; promoted: string[]; relegated: string[] }[];
  cups: { id: string; name: string; winner: string | null }[];
  topScorers: { player: string; name: string; club: string; goals: number; league: string }[];
}

export interface DatasetInfo {
  id: string;
  name: string;
  source: string;
  asOf: string;
  fictional: boolean;
  license: string;
  coverage: string;
  missing: string[];
}

export interface SeasonReview {
  season: number;
  lines: string[];
  verdict: string;
  sacked: string[];
}

export interface PaperItem { kind: 'top' | 'liga' | 'sensation' | 'tore' | 'transfer' | 'presse'; h: string; t: string; club?: string }
export interface PaperIssue { serial: number; season: number; label: string; items: PaperItem[] }
export interface PressOption { tag: 'selbstbewusst' | 'gelassen' | 'fordernd'; text: string; effect: string }
export interface PressConf { fid: string; opp: string; q: string; opts: PressOption[]; answered?: number; quote?: string; settled?: boolean }
export interface TransferLogEntry { s: number; season: number; p: string; name: string; from: string | null; to: string; fee: number; loan: boolean }

export interface Stock { id: string; name: string; sector: string; price: number; hist: number[]; vol: number; drift: number; div: number }
export interface Property { id: string; kind: 'Wohnhaus' | 'Bürogebäude' | 'Ladenzeile' | 'Parkhaus' | 'Ferienanlage' | 'Gewerbehalle'; name: string; price: number; value: number; rent: number; upkeep: number; bought: number; season: number }
export interface TotoTicket { ev: number; season: number; tips: Record<string, '1' | '0' | '2'>; stake: number; result?: { right: number; of: number; win: number } }
export interface ReserveTable { season: number; rows: Record<string, { p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }>; last: { h: string; a: string; hg: number; ag: number; label: string }[] }
export interface Game {
  v: number;
  id: string;
  name: string;
  created: string;
  mode: 'single' | 'online';
  data: DatasetInfo;
  seed: number;
  serial: number;
  cmdCount: number;
  nextId: number;
  season: number;
  phase: 'pre' | 'season' | 'end';
  ev: number;
  cal: CalEvent[];
  countries: Country[];
  comps: Record<string, Competition>;
  intlCup: string | null;
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  fixtures: Record<string, Fixture>;
  humans: Human[];
  news: News[];
  newsId: number;
  offers: TransferOffer[];
  talks: Record<string, number>;
  history: SeasonSummary[];
  review: SeasonReview | null;
  difficulty: 0 | 1 | 2;
  lastResults: string[];
  /** Schummelmodus (nur Einzelspieler). Einmal benutzt, bleibt die Karriere dauerhaft markiert. */
  cheats?: { total: number; count: number };
  /** Ausgaben der Vereinszeitung. */
  paper?: PaperIssue[];
  /** Pressekonferenzen je Verein vor dem nächsten Spiel. */
  press?: Record<string, PressConf>;
  /** Letzte Transfers für Zeitung und Rekorde. */
  tlog?: TransferLogEntry[];
  /** Börse mit fiktiven Firmen. */
  market?: Stock[];
  /** Immobilienangebote. */
  realty?: Property[];
  /** Toto-Scheine je Verein. */
  toto?: Record<string, TotoTicket>;
  /** Reserverunden je Liga. */
  reserve?: Record<string, ReserveTable>;
}
