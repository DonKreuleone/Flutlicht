// Zeitung nach jedem Spieltag und Pressekonferenzen vor den Spielen.
import type { Club, Fixture, Game, LeagueComp, PaperItem, PressConf, TransferLogEntry } from './types';
export type { PaperItem, PaperIssue, PressOption, PressConf, TransferLogEntry } from './types';
import { hashStr } from './rng';
import { clamp, playerName } from './model';
import { table, eventFixtures, nextFixture } from './schedule';
import { squad } from './lineup';
import { isDerby, changeMood } from './fans';

export const PAPER_NAME = 'Flutlicht-Kurier';

const pick = <T>(list: T[], seed: string): T => list[(hashStr(seed) >>> 0) % list.length];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));

function scorers(g: Game, f: Fixture, side: 0 | 1): string[] {
  const out: string[] = [];
  for (const e of f.ev ?? []) {
    if ((e.t === 'g' || e.t === 'pg') && e.side === side) { const p = g.players[e.p]; if (p) out.push(p.last); }
  }
  return out;
}

const WIN_BIG = ['{c} fegt {o} vom Platz', 'Gala! {c} zerlegt {o}', '{c} in Torlaune, {o} chancenlos'];
const WIN = ['{c} bezwingt {o}', 'Dreier für {c} gegen {o}', '{c} setzt sich gegen {o} durch'];
const DRAW = ['Remis zwischen {c} und {o}', 'Punkteteilung bei {c} gegen {o}', '{c} und {o} trennen sich unentschieden'];
const LOSS = ['Bittere Pleite für {c}', '{o} entzaubert {c}', '{c} geht gegen {o} leer aus'];
const LOSS_BIG = ['Debakel für {c} gegen {o}', '{c} unter die Räder gekommen', 'Rabenschwarzer Tag für {c}'];
const DERBY_WIN = ['Derbysieg! {c} beherrscht die Region', '{c} gewinnt das Derby gegen {o}'];
const DERBY_LOSS = ['Derbypleite für {c}', '{o} jubelt im Derby, {c} am Boden'];

function matchStory(g: Game, f: Fixture, club: Club, seed: string): PaperItem {
  const home = f.h === club.id;
  const opp = g.clubs[home ? f.a : f.h];
  const my = home ? f.hg : f.ag, their = home ? f.ag : f.hg;
  const derby = isDerby(g, f);
  const diff = my - their;
  const list = derby && diff > 0 ? DERBY_WIN : derby && diff < 0 ? DERBY_LOSS : diff >= 3 ? WIN_BIG : diff > 0 ? WIN : diff === 0 ? DRAW : diff <= -3 ? LOSS_BIG : LOSS;
  const sc = scorers(g, f, home ? 0 : 1);
  const osc = scorers(g, f, home ? 1 : 0);
  const v = { c: club.short, o: opp?.short ?? '' };
  let t = `${home ? 'Vor heimischer Kulisse' : 'Auswärts'} hieß es am Ende ${my}:${their}${f.pen ? ' nach Elfmeterschießen' : f.et ? ' nach Verlängerung' : ''}.`;
  const names = (l: string[]) => { const u = [...new Set(l)]; return u.length > 1 ? `${u.slice(0, -1).join(', ')} und ${u[u.length - 1]}` : u[0]; };
  if (sc.length) t += ` Für ${club.short} ${new Set(sc).size > 1 ? 'trafen' : 'traf'} ${names(sc)}${sc.length > new Set(sc).size ? ' (mehrfach)' : ''}.`;
  if (osc.length) t += ` Auf der anderen Seite ${new Set(osc).size > 1 ? 'waren' : 'war'} ${names(osc)} erfolgreich.`;
  if (f.att) t += ` ${f.att.toLocaleString('de-DE')} Zuschauer sahen die Partie.`;
  return { kind: 'top', h: fill(pick(list, seed), v), t, club: club.id };
}

/** Erstellt die Ausgabe zum gerade beendeten Termin. Muss vor dem Weiterschalten des Kalenders laufen. */
export function makeIssue(g: Game, idx: number): void {
  const ev = g.cal[idx];
  if (!ev || ev.kind === 'pause') return;
  const fixtures = eventFixtures(g, idx).filter((f) => f.played);
  if (!fixtures.length) return;
  const items: PaperItem[] = [];
  const seed = `${g.seed}:${g.season}:${idx}`;
  const humanClubs = [...new Set(g.humans.filter((h) => !h.sacked).map((h) => h.club))];
  for (const id of humanClubs) {
    const f = fixtures.find((x) => x.h === id || x.a === id);
    if (f && g.clubs[id]) items.push(matchStory(g, f, g.clubs[id], `${seed}:${id}`));
  }
  // Ligen der menschlichen Manager
  const leaguesShown = [...new Set(humanClubs.map((id) => g.clubs[id]?.league).filter(Boolean))] as string[];
  if (ev.kind === 'league') for (const lid of leaguesShown) {
    const l = g.comps[lid] as LeagueComp;
    const t = table(g, lid);
    if (t.length < 2 || !t[0].p) continue;
    const lead = g.clubs[t[0].club], second = g.clubs[t[1].club];
    const gap = t[0].pts - t[1].pts;
    items.push({ kind: 'liga', h: gap === 0 ? `Spannung pur in der ${l.short}` : `${lead.short} führt die ${l.short} an`, t: gap === 0 ? `${lead.short} und ${second.short} liegen punktgleich an der Spitze, nur die Tordifferenz trennt sie.` : `Mit ${gap} ${gap === 1 ? 'Punkt' : 'Punkten'} Vorsprung vor ${second.short} steht ${lead.name} an der Tabellenspitze. Am Tabellenende steckt ${g.clubs[t[t.length - 1].club].short} in der Krise.`, club: lead.id });
    // Sensation des Spieltags
    let best: { f: Fixture; d: number } | null = null;
    for (const f of fixtures) {
      if (f.comp !== lid || f.hg === f.ag) continue;
      const w = f.hg > f.ag ? g.clubs[f.h] : g.clubs[f.a];
      const lo = f.hg > f.ag ? g.clubs[f.a] : g.clubs[f.h];
      const d = lo.rep - w.rep;
      if (d >= 12 && (!best || d > best.d)) best = { f, d };
    }
    if (best) {
      const f = best.f;
      const w = f.hg > f.ag ? g.clubs[f.h] : g.clubs[f.a];
      const lo = f.hg > f.ag ? g.clubs[f.a] : g.clubs[f.h];
      items.push({ kind: 'sensation', h: `Sensation! ${w.short} schlägt ${lo.short}`, t: `Mit dem ${Math.max(f.hg, f.ag)}:${Math.min(f.hg, f.ag)} gegen den hohen Favoriten sorgte ${w.name} für die Überraschung des Spieltags.`, club: w.id });
    }
    // Torjäger
    const sc = Object.values(g.players).filter((p) => p.club && g.clubs[p.club]?.league === lid && p.st.goals > 0).sort((a, b) => b.st.goals - a.st.goals)[0];
    if (sc && sc.st.goals >= 3 && (hashStr(seed + lid) % 3 === 0)) items.push({ kind: 'tore', h: `${sc.last} jagt die Torjägerkanone`, t: `${playerName(sc)} von ${g.clubs[sc.club!].short} steht bei ${sc.st.goals} Saisontoren und führt die Torjägerliste der ${l.short} an.`, club: sc.club! });
  }
  // Transfer der Woche
  const tw = (g.tlog ?? []).filter((x) => x.s >= g.serial - 1 && !x.loan && x.fee > 0).sort((a, b) => b.fee - a.fee)[0];
  if (tw) items.push({ kind: 'transfer', h: `${tw.name} wechselt zu ${g.clubs[tw.to]?.short ?? ''}`, t: `${tw.from ? `${g.clubs[tw.from]?.name ?? 'Sein Verein'} kassiert` : 'Es fließt'} eine Ablöse von ${(tw.fee / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Mio. €. Der Transfer der Woche.`, club: tw.to });
  // Zitate aus Pressekonferenzen
  for (const id of humanClubs) {
    const pc = g.press?.[id];
    if (pc && pc.answered !== undefined && pc.quote && fixtures.some((f) => f.id === pc.fid)) {
      const h = g.humans.find((x) => x.club === id);
      items.push({ kind: 'presse', h: `${h?.name ?? 'Der Trainer'} vor dem Spiel`, t: `„${pc.quote}“`, club: id });
    }
  }
  if (!items.length) return;
  const issues = g.paper ?? [];
  issues.push({ serial: g.serial, season: g.season, label: ev.label, items });
  if (issues.length > 14) issues.splice(0, issues.length - 14);
  g.paper = issues;
}

// ---------- Pressekonferenz ----------
function recentForm(g: Game, clubId: string): string[] {
  const c = g.clubs[clubId];
  const row = table(g, c.league).find((r) => r.club === clubId);
  return row?.form ?? [];
}

/** Erzeugt für jeden menschlichen Manager eine Pressekonferenz vor dem nächsten Spiel. */
export function schedulePress(g: Game): void {
  if (g.phase !== 'season') return;
  const press = g.press ?? {};
  for (const h of g.humans) {
    if (h.sacked) continue;
    const c = g.clubs[h.club];
    const nf = nextFixture(g, c.id);
    if (!nf) { delete press[c.id]; continue; }
    if (press[c.id]?.fid === nf.f.id && !press[c.id]?.settled) continue;
    const opp = g.clubs[nf.f.h === c.id ? nf.f.a : nf.f.h];
    const seed = `${g.seed}:${nf.f.id}:${c.id}`;
    const derby = isDerby(g, nf.f);
    const form = recentForm(g, c.id).slice(-3);
    const losing = form.length >= 3 && !form.includes('S');
    const winning = form.length >= 3 && form.every((x) => x === 'S');
    const gap = opp.rep - c.rep;
    // nicht vor jedem Spiel, außer bei besonderen Anlässen
    if (!derby && !losing && !winning && Math.abs(gap) < 12 && (hashStr(seed) % 100) >= 55) { delete press[c.id]; continue; }
    let q: string;
    let opts: [string, string, string];
    if (derby) {
      q = `Am Wochenende steht das Derby gegen ${opp.name} an. Was erwarten Sie?`;
      opts = ['Das Derby gewinnen wir, die Stadt gehört uns.', 'Ein Derby hat eigene Gesetze, wir sind gut vorbereitet.', 'Ich erwarte von jedem Spieler hundert Prozent Leidenschaft.'];
    } else if (losing) {
      q = 'Ihre Mannschaft wartet seit Wochen auf einen Sieg. Wackelt Ihr Stuhl?';
      opts = ['Am Wochenende platzt der Knoten, versprochen.', 'Wir bleiben ruhig und arbeiten weiter.', 'Einige Spieler müssen jetzt endlich liefern.'];
    } else if (winning) {
      q = 'Ihre Mannschaft ist in Topform. Ist mehr drin als das Saisonziel?';
      opts = ['Wir haben vor niemandem Angst, auch nicht vor den Großen.', 'Wir schauen von Spiel zu Spiel.', 'Wer jetzt nachlässt, sitzt auf der Bank.'];
    } else if (gap >= 12) {
      q = `Gegen ${opp.name} sind Sie klarer Außenseiter. Wie wollen Sie bestehen?`;
      opts = ['Wir fahren nicht hin, um zu verlieren. Wir holen die Punkte.', 'Wir haben nichts zu verlieren und genießen das Spiel.', 'Jeder muss heute über seine Grenzen gehen.'];
    } else if (gap <= -12) {
      q = `Gegen ${opp.name} gelten Sie als klarer Favorit. Unterschätzen Sie den Gegner?`;
      opts = ['Alles andere als ein klarer Sieg wäre eine Enttäuschung.', 'Jeder Gegner verdient Respekt.', 'Wer den Gegner unterschätzt, spielt nicht.'];
    } else {
      q = `Wie sehen Sie das Spiel gegen ${opp.name}?`;
      opts = ['Wir sind besser und werden das zeigen.', 'Ein offenes Spiel, die Tagesform entscheidet.', 'Wir müssen uns gegenüber der letzten Woche steigern.'];
    }
    press[c.id] = {
      fid: nf.f.id, opp: opp.id, q,
      opts: [
        { tag: 'selbstbewusst', text: opts[0], effect: 'Moral und Fans steigen. Ohne Sieg kostet das Vertrauen beim Vorstand und Stimmung bei den Fans.' },
        { tag: 'gelassen', text: opts[1], effect: 'Etwas mehr Moral, kein Risiko.' },
        { tag: 'fordernd', text: opts[2], effect: 'Die Moral sinkt leicht, dafür geht die Mannschaft konzentrierter ins Spiel. Der Vorstand schätzt klare Worte.' },
      ],
    };
  }
  g.press = press;
}

/** Antwort in der Pressekonferenz geben. */
export function answerPress(g: Game, club: Club, choice: number): string | null {
  const pc = g.press?.[club.id];
  if (!pc) return 'Heute ist keine Pressekonferenz.';
  if (pc.settled) return 'Das Spiel ist bereits vorbei.';
  if (pc.answered !== undefined) return 'Sie haben bereits geantwortet.';
  const opt = pc.opts[choice];
  if (!opt) return 'Diese Antwort gibt es nicht.';
  pc.answered = choice;
  pc.quote = opt.text;
  const ps = squad(g, club.id);
  if (opt.tag === 'selbstbewusst') { for (const p of ps) p.mor = clamp(p.mor + 4, 0, 100); changeMood(club, 3); }
  else if (opt.tag === 'gelassen') { for (const p of ps) p.mor = clamp(p.mor + 2, 0, 100); }
  else { for (const p of ps) p.mor = clamp(p.mor - 2, 0, 100); club.board.conf = clamp(club.board.conf + 2, 0, 100); }
  return null;
}

/** Leistungsplus durch eine fordernde Ansage für genau dieses Spiel. */
export function pressBoost(g: Game, clubId: string, fid: string): number {
  const pc = g.press?.[clubId];
  return pc && pc.fid === fid && pc.answered !== undefined && pc.opts[pc.answered]?.tag === 'fordernd' ? 0.015 : 0;
}

/** Nach dem Spiel: großspurige Ansagen werden abgerechnet. */
export function settlePress(g: Game, club: Club, f: Fixture, won: boolean): void {
  const pc = g.press?.[club.id];
  if (!pc || pc.fid !== f.id) return;
  if (pc.answered !== undefined && pc.opts[pc.answered]?.tag === 'selbstbewusst') {
    if (won) changeMood(club, 3);
    else {
      club.board.conf = clamp(club.board.conf - 4, 0, 100);
      changeMood(club, -4);
    }
  }
  pc.settled = true;
}
