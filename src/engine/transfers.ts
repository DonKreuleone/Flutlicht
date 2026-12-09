// Transfers, Leihen, Vertragsverhandlungen und Scouting. Gleiche Regeln für Menschen und KI.
import type { Club, Game, Player, TransferOffer } from './types';
import { age, clamp, overall, roundMoney, salaryDemand, yearsLeft, fmtMoney, playerName, posRating } from './model';
import { book, news, tierOf, staffLvl, loanLimit, budgetForecast, logTransfer } from './economy';
import { squad, invalidateSquads } from './lineup';
import { hashSeed, Rng } from './rng';
import { changeMood } from './fans';
import { recordsAfterTransfer } from './records';

/** Höchstgröße des Kaders menschlicher Manager. Groß genug für Profikader und zweite Mannschaft. */
export const MAX_SQUAD = 45;
/** KI-Vereine halten ihre Kader kleiner. */
export const AI_MAX_SQUAD = 32;
export function squadMax(c: { human: boolean }): number { return c.human ? MAX_SQUAD : AI_MAX_SQUAD; }
export const MIN_SQUAD = 16;

export function windowOpen(g: Game): boolean {
  if (g.phase === 'pre') return true;
  if (g.phase !== 'season') return false;
  const e = g.cal[g.ev];
  if (!e) return false;
  if (e.kind === 'pause') return true;
  const W = g.cal.filter((x) => x.kind === 'league').length;
  const half = Math.floor(W / 2);
  return e.week < 3 || (e.week >= half - 1 && e.week <= half + 1);
}

export function windowText(g: Game): string {
  if (windowOpen(g)) return g.phase === 'pre' ? 'Sommer-Transferfenster geöffnet' : 'Transferfenster geöffnet';
  return 'Transferfenster geschlossen (vereinslose Spieler sind jederzeit verpflichtbar)';
}

/** Verein, dem der Spieler gehört. Bei Leihspielern der verleihende Verein. */
export function ownerOf(p: Player): string | null {
  return p.loan ? p.loan.from : p.club;
}

function importance(g: Game, p: Player): number {
  if (!p.club) return 0;
  if (p.loan) return 0; // der Eigentümer hat ihn verliehen, er spielt dort keine Rolle
  const sq = squad(g, p.club).map(overall).sort((a, b) => b - a);
  const rank = sq.indexOf(overall(p));
  return rank < 11 ? 1 : rank < 16 ? 0.5 : 0;
}

/** Ablöseforderung eines Vereins. */
export function askingPrice(g: Game, p: Player): number {
  if (!p.club) return 0;
  if (p.listed) return p.listed;
  const yl = yearsLeft(p, g.season);
  let f = 0.95 + 0.25 * importance(g, p);
  if (yl >= 2) f += 0.1;
  if (yl <= 0) f -= 0.35;
  const seller = g.clubs[ownerOf(p) ?? p.club];
  if (seller && seller.fin.bal < 0) f -= 0.15;
  if (p.loan) f -= 0.1;
  return roundMoney(p.val * Math.max(0.45, f));
}

/** Gehaltsforderung eines Spielers gegenüber einem Verein. */
export function wageDemand(g: Game, p: Player, buyer: Club): number {
  let d = salaryDemand(overall(p), age(p, g.season), buyer.rep);
  // Bisheriges Gehalt zählt mit, aber begrenzt, damit sich Gehälter nicht endlos hochschaukeln
  if (p.club && p.con && p.club !== buyer.id) d = Math.max(d, Math.min(p.con.sal * 1.1, d * 1.4));
  if (p.club === buyer.id && p.con) d = Math.max(d, Math.min(p.con.sal * (p.mor < 40 ? 1.15 : 1.03), d * 1.25));
  if (p.mor < 35) d *= 1.1;
  // Spieler verhandeln härter mit Vereinen, die viel Geld auf dem Konto haben
  const fc = budgetForecast(g, buyer);
  d *= 1 + 0.3 * clamp(buyer.fin.bal / Math.max(1, fc.income * 2), 0, 1);
  return roundMoney(d);
}

function vague(v: number): string {
  return fmtMoney(roundMoney(v * 1.0));
}

export interface BidResult { ok: boolean; msg: string; pending?: boolean; clubOk?: boolean; playerOk?: boolean }

function talkKey(buyer: string, pid: string): string { return `${buyer}:${pid}`; }

export function canAffordWage(g: Game, club: Club, sal: number): boolean {
  void g; void sal;
  return club.fin.bal > -loanLimit(club) * 0.5;
}

/** Bewertet ein Angebot (Ablöse plus Vertragsangebot) und führt es bei Einigung sofort aus. */
export function makeBid(g: Game, buyer: Club, p: Player, fee: number, sal: number, yrs: number, loan: boolean): BidResult {
  if (p.retired) return { ok: false, msg: 'Der Spieler hat seine Karriere beendet.' };
  if (ownerOf(p) === buyer.id) return { ok: false, msg: 'Der Spieler gehört bereits zu Ihrem Verein.' };
  if (p.youth && !p.club) return { ok: false, msg: 'Dieser Jugendspieler ist nicht verfügbar.' };
  const free = !p.club;
  // Eigene Leihspieler lassen sich jederzeit fest verpflichten
  const ownLoan = !!p.loan && p.club === buyer.id;
  // Abwerben nur im Transferfenster. Wer auf der Transferliste steht, ist jederzeit zu haben.
  if (!free && !ownLoan && !windowOpen(g) && !p.listed) return { ok: false, msg: 'Das Transferfenster ist geschlossen. Außerhalb des Fensters können Sie nur vereinslose Spieler, Spieler von der Transferliste und Ihre eigenen Leihspieler verpflichten.' };
  if (loan && !windowOpen(g)) return { ok: false, msg: 'Leihgeschäfte sind nur im Transferfenster möglich.' };
  if (loan && free) return { ok: false, msg: 'Vereinslose Spieler können nicht ausgeliehen werden.' };
  if (p.loan && loan) return { ok: false, msg: 'Der Spieler ist bereits ausgeliehen. Kaufen können Sie ihn aber.' };
  if (!ownLoan && squad(g, buyer.id).length >= squadMax(buyer)) return { ok: false, msg: `Ihr Kader ist voll (höchstens ${squadMax(buyer)} Spieler).` };
  yrs = Math.round(yrs);
  if (!loan && (yrs < 1 || yrs > 5)) return { ok: false, msg: 'Die Vertragslaufzeit muss zwischen 1 und 5 Jahren liegen.' };
  if (fee < 0 || sal < 0) return { ok: false, msg: 'Ungültige Beträge.' };
  if (buyer.fin.bal - fee < -loanLimit(buyer) * 0.5) return { ok: false, msg: 'Diese Ablöse können Sie sich nicht leisten. Prüfen Sie Kontostand und Kreditrahmen.' };
  const key = talkKey(buyer.id, p.id);
  const tries = (g.talks[key] ?? 0) + 1;
  if (tries > 3) return { ok: false, msg: 'Die Gespräche sind für dieses Transferfenster abgebrochen.' };
  g.talks[key] = tries;
  const ownerId = ownerOf(p);
  const seller = ownerId ? g.clubs[ownerId] : null;
  if (seller && p.club === seller.id && squad(g, seller.id).length <= MIN_SQUAD) return { ok: false, msg: `${seller.name} gibt keine Spieler mehr ab, der Kader ist zu klein.` };
  if (seller && seller.rep - buyer.rep > 35 && !loan && !ownLoan) return { ok: false, msg: `${p.last} möchte nicht zu einem deutlich kleineren Verein wechseln.` };
  // Spieler
  let playerOk = true;
  let playerMsg = '';
  if (loan) {
    if (sal < 0.5 || sal > 1) return { ok: false, msg: 'Der Gehaltsanteil bei einer Leihe muss zwischen 50 und 100 Prozent liegen.' };
  } else {
    const demand = wageDemand(g, p, buyer) * (age(p, g.season) >= 30 && yrs < 2 ? 1.1 : 1);
    if (sal < demand) { playerOk = false; playerMsg = `${p.last} erwartet ein Jahresgehalt von etwa ${vague(demand)}.`; }
  }
  // Verein
  if (seller && seller.human) {
    if (!playerOk) return { ok: false, playerOk, msg: playerMsg };
    const offer: TransferOffer = { id: `o${g.nextId++}`, player: p.id, buyer: buyer.id, seller: seller.id, fee, sal, yrs, loan, status: 'offen', created: g.serial, expires: g.serial + 2 };
    g.offers.push(offer);
    news(g, seller.id, 'transfer', `Angebot für ${p.last}`, `${buyer.name} bietet ${fmtMoney(fee)} für ${playerName(p)}${loan ? ' als Leihe' : ''}. Antworten Sie unter Transfers, Angebote.`);
    return { ok: true, pending: true, msg: `Ihr Angebot wurde an ${seller.name} übermittelt. Der Manager entscheidet selbst.` };
  }
  let clubOk = true;
  let clubMsg = '';
  if (seller) {
    if (loan) {
      const top = squad(g, seller.id).map((x) => ({ id: x.id, o: overall(x) })).sort((a, b) => b.o - a.o).slice(0, 13).map((x) => x.id);
      if (top.includes(p.id)) { clubOk = false; clubMsg = `${seller.name} verleiht keine Stammspieler.`; }
      else if (fee < roundMoney(p.val * 0.05)) { clubOk = false; clubMsg = `${seller.name} verlangt eine Leihgebühr von etwa ${vague(p.val * 0.05)}.`; }
    } else {
      const ask = askingPrice(g, p);
      if (fee < ask) { clubOk = false; clubMsg = `${seller.name} verlangt mindestens etwa ${vague(ask)}.`; }
    }
  }
  if (!clubOk || !playerOk) {
    return { ok: false, clubOk, playerOk, msg: [clubMsg, playerMsg].filter(Boolean).join(' ') + (tries >= 3 ? ' Das war der letzte Versuch in diesem Transferfenster.' : '') };
  }
  executeTransfer(g, p, buyer, fee, sal, yrs, loan);
  return { ok: true, clubOk: true, playerOk: true, msg: free ? `${playerName(p)} unterschreibt bei ${buyer.name}.` : `Einigung! ${playerName(p)} wechselt ${loan ? 'leihweise ' : ''}für ${fmtMoney(fee)} zu ${buyer.name}.` };
}

export function executeTransfer(g: Game, p: Player, buyer: Club, fee: number, sal: number, yrs: number, loan: boolean): void {
  const ownerId = ownerOf(p);
  const seller = ownerId ? g.clubs[ownerId] : null;
  // Bei Leihspielern spielt er gerade bei einem dritten Verein
  const holder = p.club && p.club !== ownerId && p.club !== buyer.id ? g.clubs[p.club] : null;
  const fromLoan = !!p.loan;
  if (fee > 0) {
    book(g, buyer, 'transfer_aus', -fee, `${loan ? 'Leihgebühr' : 'Ablöse'} ${playerName(p)}`);
    if (seller) book(g, seller, 'transfer_ein', fee, `${loan ? 'Leihgebühr' : 'Verkauf'} ${playerName(p)}`);
  }
  if (!loan) {
    const ovr = overall(p);
    if (seller) {
      const top = squad(g, seller.id).map(overall).sort((x, y) => y - x);
      if (top.length && ovr >= (top[2] ?? top[top.length - 1])) {
        changeMood(seller, -8);
        if (seller.human) news(g, seller.id, 'verein', 'Fans verärgert', `Der Verkauf von ${playerName(p)} kommt bei den Fans nicht gut an.`);
      }
    }
    const bs = squad(g, buyer.id).map(overall);
    const avg = bs.length ? bs.reduce((x, y) => x + y, 0) / bs.length : 50;
    if (ovr >= avg + 6) changeMood(buyer, 4);
  }
  logTransfer(g, { p: p.id, name: playerName(p), from: seller?.id ?? null, to: buyer.id, fee, loan });
  if (!loan) recordsAfterTransfer(g, playerName(p), fee, buyer, seller);
  p.train = null;
  p.mentor = null;
  p.reserve = false;
  if (seller) for (const x of squad(g, seller.id)) if (x.mentor === p.id) x.mentor = null;
  if (seller) removeFromLineup(seller, p.id);
  if (holder) { removeFromLineup(holder, p.id); if (holder.human) news(g, holder.id, 'transfer', `Leihe von ${p.last} beendet`, `${seller?.name ?? 'Der Eigentümer'} hat ${playerName(p)} an ${buyer.name} verkauft. Die Leihe endet sofort.`); }
  if (loan && seller) {
    p.loan = { from: seller.id, until: g.season, share: sal };
  } else {
    p.con = { sal, until: g.season + Math.max(1, yrs) - 1 + (g.phase === 'end' ? 1 : 0) };
    p.loan = null;
  }
  p.club = buyer.id;
  invalidateSquads();
  p.listed = null;
  p.loanList = false;
  p.mor = clamp(p.mor + 10, 0, 100);
  p.st = { ...p.st };
  for (const o of g.offers) if (o.player === p.id && o.status === 'offen') o.status = 'zurueckgezogen';
  const txt = seller ? (fromLoan && !loan && !holder ? `${buyer.name} verpflichtet den bisherigen Leihspieler ${playerName(p)} fest von ${seller.name}${fee ? ` (${fmtMoney(fee)})` : ''}.` : `${playerName(p)} wechselt ${loan ? 'leihweise ' : ''}von ${seller.name} zu ${buyer.name}${fee ? ` (${fmtMoney(fee)})` : ''}.`) : `${playerName(p)} unterschreibt als vereinsloser Spieler bei ${buyer.name}.`;
  if (buyer.human) news(g, buyer.id, 'transfer', `Neuzugang ${p.last}`, txt);
  if (seller?.human) news(g, seller.id, 'transfer', `Abgang ${p.last}`, txt);
  if (fee >= 15_000_000 && !buyer.human && !seller?.human) news(g, null, 'liga', 'Großer Transfer', txt);
}

export function removeFromLineup(club: Club, pid: string): void {
  club.lineup.xi = club.lineup.xi.map((x) => (x === pid ? null : x));
  club.lineup.bench = club.lineup.bench.filter((x) => x !== pid);
  if (club.lineup.captain === pid) club.lineup.captain = null;
  if (club.lineup.pk === pid) club.lineup.pk = null;
  if (club.lineup.fk === pid) club.lineup.fk = null;
}

export function respondOffer(g: Game, seller: Club, offerId: string, accept: boolean): BidResult {
  const o = g.offers.find((x) => x.id === offerId);
  if (!o || o.seller !== seller.id) return { ok: false, msg: 'Angebot nicht gefunden.' };
  if (o.status !== 'offen') return { ok: false, msg: 'Dieses Angebot ist nicht mehr gültig.' };
  if (o.expires < g.serial) { o.status = 'abgelaufen'; return { ok: false, msg: 'Das Angebot ist abgelaufen.' }; }
  const p = g.players[o.player];
  const buyer = g.clubs[o.buyer];
  if (!accept) {
    o.status = 'abgelehnt';
    if (buyer.human) news(g, buyer.id, 'transfer', 'Angebot abgelehnt', `${seller.name} lehnt Ihr Angebot für ${playerName(p)} ab.`);
    return { ok: true, msg: 'Angebot abgelehnt.' };
  }
  if (!p || ownerOf(p) !== seller.id) { o.status = 'abgelaufen'; return { ok: false, msg: 'Der Spieler steht nicht mehr zur Verfügung.' }; }
  // Spieler von der Transferliste dürfen wie beim Kauf auch außerhalb des Fensters abgegeben werden
  if (!windowOpen(g) && !(p.loan && p.club === o.buyer) && !(p.listed && !o.loan)) return { ok: false, msg: 'Das Transferfenster ist geschlossen.' };
  if (squad(g, buyer.id).length >= squadMax(buyer)) { o.status = 'abgelaufen'; return { ok: false, msg: `Der Kader von ${buyer.name} ist voll.` }; }
  if (squad(g, seller.id).length <= MIN_SQUAD) return { ok: false, msg: 'Ihr Kader wäre danach zu klein.' };
  if (buyer.fin.bal - o.fee < -loanLimit(buyer) * 0.5) { o.status = 'abgelaufen'; return { ok: false, msg: `${buyer.name} kann die Ablöse nicht mehr bezahlen.` }; }
  let sal = o.sal;
  if (!buyer.human && !o.loan) sal = Math.max(sal, wageDemand(g, p, buyer));
  o.status = 'angenommen';
  executeTransfer(g, p, buyer, o.fee, sal, o.yrs, o.loan);
  return { ok: true, msg: `${playerName(p)} wechselt zu ${buyer.name}.` };
}

export function renewContract(g: Game, club: Club, p: Player, sal: number, yrs: number): BidResult {
  if (p.club !== club.id || p.loan) return { ok: false, msg: 'Nur eigene, nicht ausgeliehene Spieler.' };
  yrs = Math.round(yrs);
  const ag = age(p, g.season);
  if (yrs < 1 || yrs > 5) return { ok: false, msg: 'Die Laufzeit muss zwischen 1 und 5 Jahren liegen.' };
  if (ag >= 33 && yrs > 2) return { ok: false, msg: `${p.last} bekommt in seinem Alter höchstens zwei Jahre.` };
  const key = talkKey(club.id, p.id) + ':v';
  const tries = (g.talks[key] ?? 0) + 1;
  if (tries > 3) return { ok: false, msg: `${p.last} möchte vorerst nicht mehr verhandeln.` };
  g.talks[key] = tries;
  const demand = wageDemand(g, p, club);
  if (p.mor < 25) return { ok: false, msg: `${p.last} ist unzufrieden und lehnt Gespräche ab.` };
  if (sal < demand) return { ok: false, msg: `${p.last} erwartet etwa ${vague(demand)} pro Jahr.${tries >= 3 ? ' Letzter Versuch.' : ''}` };
  const base = g.phase === 'end' ? g.season + 1 : g.season;
  p.con = { sal, until: Math.max(p.con?.until ?? 0, base + yrs - 1) };
  p.src.con = 'modell';
  p.mor = clamp(p.mor + 8, 0, 100);
  news(g, club.id, 'vertrag', `Vertrag verlängert`, `${playerName(p)} verlängert bis ${p.con.until + 1} für ${fmtMoney(sal)} pro Jahr.`);
  return { ok: true, msg: `${playerName(p)} verlängert bis Sommer ${p.con.until + 1}.` };
}

export function releasePlayer(g: Game, club: Club, p: Player): BidResult {
  if (p.club !== club.id) return { ok: false, msg: 'Nur eigene Spieler.' };
  if (p.loan) return { ok: false, msg: 'Leihspieler können nicht entlassen werden.' };
  if (squad(g, club.id).length <= MIN_SQUAD) return { ok: false, msg: `Mindestens ${MIN_SQUAD} Spieler müssen im Kader bleiben.` };
  const comp = releaseCost(g, p);
  book(g, club, 'abfindung', -comp, `Abfindung ${playerName(p)}`);
  removeFromLineup(club, p.id);
  p.club = null;
  invalidateSquads();
  p.con = null;
  p.listed = null;
  news(g, club.id, 'vertrag', 'Vertrag aufgelöst', `Der Vertrag mit ${playerName(p)} wurde aufgelöst. Abfindung ${fmtMoney(comp)}.`);
  return { ok: true, msg: `Vertrag aufgelöst, Abfindung ${fmtMoney(comp)}.` };
}
export function releaseCost(g: Game, p: Player): number {
  if (!p.con) return 0;
  const seasonsLeft = Math.max(0.5, p.con.until - g.season + (g.phase === 'pre' ? 1 : 0.5));
  return Math.round(p.con.sal * seasonsLeft * 0.5);
}

// ---------- Scouting ----------
export function scoutCost(g: Game, club: Club, p: Player): number {
  const t = tierOf(g, club);
  const foreign = p.club ? g.clubs[p.club].country !== club.country : false;
  return Math.round((t === 1 ? 12_000 : t === 2 ? 7_000 : 4_000) * (foreign ? 2 : 1));
}
export function scoutsLeft(g: Game, club: Club): number {
  return Math.max(0, staffLvl(club, 'scout') + 1 - (g.talks[`scout:${club.id}:${g.serial}`] ?? 0));
}
export function scoutPlayer(g: Game, club: Club, p: Player): BidResult {
  if (club.scouted[p.id] || p.club === club.id) return { ok: false, msg: 'Dieser Spieler ist bereits bekannt.' };
  if (scoutsLeft(g, club) <= 0) return { ok: false, msg: 'Ihr Scout hat diese Woche keine Zeit mehr. Ein besserer Scout schafft mehr Beobachtungen.' };
  const cost = scoutCost(g, club, p);
  book(g, club, 'scouting', -cost, `Beobachtung ${playerName(p)}`);
  g.talks[`scout:${club.id}:${g.serial}`] = (g.talks[`scout:${club.id}:${g.serial}`] ?? 0) + 1;
  club.scouted[p.id] = 1;
  return { ok: true, msg: `Scoutingbericht zu ${playerName(p)} liegt vor.` };
}

/** Was ein Verein über einen Spieler weiß. Eigene und beobachtete Spieler sind genau bekannt. */
export function knowledge(g: Game, club: Club | null, p: Player): { exact: boolean; ovr: number; lo: number; hi: number; pot: number; potLo: number; potHi: number } {
  const ovr = overall(p);
  if (!club || p.club === club.id || club.scouted[p.id] || p.youth) return { exact: true, ovr, lo: ovr, hi: ovr, pot: Math.round(p.pot), potLo: Math.round(p.pot), potHi: Math.round(p.pot) };
  const lvl = staffLvl(club, 'scout');
  const rng = new Rng(hashSeed('know', club.id, p.id, g.season));
  const err = rng.normal(0, Math.max(1, 6 - lvl));
  const width = Math.max(2, 9 - lvl * 1.4);
  const center = clamp(Math.round(ovr + err), 1, 99);
  const pe = rng.normal(0, Math.max(2, 9 - lvl));
  const pc = clamp(Math.round(p.pot + pe), center, 99);
  return { exact: false, ovr: center, lo: Math.max(1, Math.round(center - width)), hi: Math.min(99, Math.round(center + width)), pot: pc, potLo: Math.max(center, Math.round(pc - width * 1.4)), potHi: Math.min(99, Math.round(pc + width * 1.4)) };
}

export function slotValue(p: Player): number {
  return posRating(p.attr, p.pos);
}
