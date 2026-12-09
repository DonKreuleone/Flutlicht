// Alle Entscheidungen eines Managers als Befehle. Dieselbe Funktion läuft lokal und auf dem Server.
import type { BuildKind, Game, Lineup, MatchPlan, Pos, StaffRole, Tactic, Training, TrainingFocus } from './types';
import { STAFF_ROLES } from './types';
import { autoLineup, checkLineup, repairLineup, formation, fillSpecialRoles, FORMATIONS, posFromXY, clampSpot } from './lineup';
import { makeBid, respondOffer, renewContract, releasePlayer, scoutPlayer, windowOpen, removeFromLineup, MAX_SQUAD } from './transfers';
import { startBuild, tipBuild, book, loanLimit, makeStaffOffers, news, STAFF_NAMES, tierOf, boardSlots, fillBoards, makeBoardOffers, makeNamingOffers, signNaming, YOUTH_BUDGET_NAMES, youthFunding, moveSavings, openDeposit, breakDeposit, matchBonusCost } from './economy';
import { campOptions, campBlock, doCamp, signYouth, releaseYouth, maxIndiv, retrainWeeks, canMentor, FOCUS_NAMES } from './training';
import { acceptJob, humanOf } from './season';
import { squad } from './lineup';
import { nextFixture } from './schedule';
import { MAX_RESERVE } from './reserve';
import { answerPress } from './press';
import { tradeStock, buyProperty, sellProperty, placeToto } from './invest';
import { clamp, fmtMoney, playerName, roundMoney, POS_NAMES, MATCH_BONUS } from './model';

export type Command =
  | { t: 'lineup'; lineup: Lineup; formation?: string }
  | { t: 'autoLineup'; chooseFormation?: boolean }
  | { t: 'tactic'; tactic: Partial<Tactic> }
  | { t: 'plan'; plan: Partial<MatchPlan> }
  | { t: 'training'; training: Partial<Training> }
  | { t: 'bid'; player: string; fee: number; sal: number; yrs: number; loan?: boolean }
  | { t: 'respond'; offer: string; accept: boolean }
  | { t: 'list'; player: string; price: number | null }
  | { t: 'loanList'; player: string; on: boolean }
  | { t: 'renew'; player: string; sal: number; yrs: number }
  | { t: 'release'; player: string }
  | { t: 'youth'; player: string; accept: boolean }
  | { t: 'scout'; player: string }
  | { t: 'prices'; standing: number; seated: number; vip: number }
  | { t: 'build'; kind: BuildKind; amount?: number }
  | { t: 'tip'; kind: BuildKind }
  | { t: 'slotPos'; slot: number; pos: Pos | null }
  | { t: 'slotMove'; slot: number; x: number; y: number }
  | { t: 'loan'; amount: number }
  | { t: 'savings'; amount: number }
  | { t: 'press'; choice: number }
  | { t: 'reserve'; player: string; on: boolean }
  | { t: 'reserveMany'; players: string[] }
  | { t: 'indivTrain'; player: string; focus: TrainingFocus | null; pos?: Pos | null }
  | { t: 'mentor'; player: string; mentor: string | null }
  | { t: 'stock'; id: string; n: number }
  | { t: 'realtyBuy'; id: string }
  | { t: 'realtySell'; id: string }
  | { t: 'toto'; tips: Record<string, '1' | '0' | '2'>; stake: number }
  | { t: 'watch'; player: string; on: boolean }
  | { t: 'matchBonus'; level: number }
  | { t: 'deposit'; amount: number; years: number }
  | { t: 'depositBreak'; id: number }
  | { t: 'sponsor'; index: number }
  | { t: 'board'; index: number }
  | { t: 'boardAll' }
  | { t: 'renameSponsor'; name: string; board?: number }
  | { t: 'youthBudget'; level: number }
  | { t: 'boardNew' }
  | { t: 'boardSwap'; index: number }
  | { t: 'naming'; index: number }
  | { t: 'namingNew' }
  | { t: 'renameArena'; name: string }
  | { t: 'staffOffers'; role: StaffRole }
  | { t: 'hire'; role: StaffRole; index: number }
  | { t: 'camp'; option: number }
  | { t: 'job'; club: string | null }
  | { t: 'read'; ids: number[] | 'all' }
  | { t: 'cheatMoney'; amount: number };

export interface CmdResult { ok: boolean; msg: string }

const ok = (msg = 'Gespeichert.'): CmdResult => ({ ok: true, msg });
const fail = (msg: string): CmdResult => ({ ok: false, msg });

export function execute(g: Game, clubId: string, cmd: Command): CmdResult {
  const club = g.clubs[clubId];
  const h = humanOf(g, clubId);
  if (cmd.t === 'job') {
    if (!h || !h.sacked) return fail('Kein offenes Jobangebot.');
    if (cmd.club === null) { h.sacked = { offers: [] }; return ok('Karriere beendet.'); }
    const e = acceptJob(g, h, cmd.club);
    return e ? fail(e) : ok(`Willkommen bei ${g.clubs[cmd.club].name}!`);
  }
  if (!club || !club.human) return fail('Sie führen diesen Verein nicht.');
  if (h?.sacked) return fail('Sie wurden entlassen.');
  g.cmdCount++;
  const pl = (id: string) => g.players[id];
  switch (cmd.t) {
    case 'lineup': {
      const f = cmd.formation ? FORMATIONS.find((x) => x.id === cmd.formation) : formation(club.tactic.formation);
      if (!f) return fail('Unbekannte Formation.');
      const l = cmd.lineup;
      if (!Array.isArray(l.xi) || l.xi.length !== 11 || !Array.isArray(l.bench)) return fail('Ungültige Aufstellung.');
      for (const id of [...l.xi, ...l.bench]) if (id && (!pl(id) || pl(id).club !== club.id)) return fail('Die Aufstellung enthält Spieler anderer Vereine.');
      for (const id of [...l.xi, ...l.bench]) if (id && pl(id).reserve) pl(id).reserve = false;
      if (f.id !== club.tactic.formation) { club.tactic.custom = undefined; club.tactic.customXY = undefined; }
      club.tactic.formation = f.id;
      club.lineup = { xi: [...l.xi], roles: (l.roles ?? []).slice(0, 11).concat(new Array(11).fill('normal')).slice(0, 11), bench: l.bench.slice(0, 7), captain: l.captain ?? null, pk: l.pk ?? null, fk: l.fk ?? null };
      fillSpecialRoles(g, club);
      const chk = checkLineup(g, club);
      return { ok: true, msg: chk.errors.length ? `Gespeichert, aber noch ungültig. ${chk.errors[0]}` : 'Aufstellung gespeichert.' };
    }
    case 'autoLineup':
      autoLineup(g, club, !cmd.chooseFormation);
      return ok('Die stärkste verfügbare Elf wurde aufgestellt.');
    case 'tactic': {
      const t = cmd.tactic;
      if (t.formation && !FORMATIONS.some((f) => f.id === t.formation)) return fail('Unbekannte Formation.');
      if (t.mentality !== undefined && (t.mentality < -2 || t.mentality > 2)) return fail('Ungültige Ausrichtung.');
      const before = club.tactic.formation;
      club.tactic = { ...club.tactic, ...t };
      if (t.formation && t.formation !== before) autoLineup(g, club, true);
      return ok('Taktik gespeichert.');
    }
    case 'plan': {
      club.plan = { ...club.plan, ...cmd.plan };
      club.plan.subFrom = clamp(Math.round(club.plan.subFrom), 30, 85);
      return ok('Spielplan für automatische Entscheidungen gespeichert.');
    }
    case 'training':
      club.training = { ...club.training, ...cmd.training };
      return ok('Trainingsplan gespeichert.');
    case 'bid': {
      const p = pl(cmd.player);
      if (!p) return fail('Spieler nicht gefunden.');
      return makeBid(g, club, p, Math.round(cmd.fee), Math.round(cmd.loan ? cmd.sal * 100 : cmd.sal) / (cmd.loan ? 100 : 1), cmd.yrs, !!cmd.loan);
    }
    case 'respond':
      return respondOffer(g, club, cmd.offer, cmd.accept);
    case 'list': {
      const p = pl(cmd.player);
      if (!p || p.club !== club.id) return fail('Nur eigene Spieler.');
      if (p.loan) return fail('Leihspieler können nicht verkauft werden.');
      const putOn = !!(cmd.price && cmd.price > 0);
      if (putOn && !p.listed && !windowOpen(g)) return fail('Spieler können nur im Transferfenster auf die Transferliste gesetzt werden.');
      if (putOn && !p.listed) p.listedAt = g.serial;
      p.listed = putOn ? roundMoney(cmd.price!) : null;
      return ok(p.listed ? `${p.last} steht für ${fmtMoney(p.listed)} auf der Transferliste.` : `${p.last} ist nicht mehr auf der Transferliste.`);
    }
    case 'loanList': {
      const p = pl(cmd.player);
      if (!p || p.club !== club.id || p.loan) return fail('Nur eigene Spieler.');
      if (cmd.on && !p.loanList && !windowOpen(g)) return fail('Spieler können nur im Transferfenster zur Leihe angeboten werden.');
      if (cmd.on && !p.loanList) p.loanAt = g.serial;
      p.loanList = cmd.on;
      return ok(cmd.on ? `${p.last} wird zur Leihe angeboten.` : `${p.last} wird nicht mehr zur Leihe angeboten.`);
    }
    case 'renew': {
      const p = pl(cmd.player);
      if (!p) return fail('Spieler nicht gefunden.');
      return renewContract(g, club, p, Math.round(cmd.sal), cmd.yrs);
    }
    case 'release': {
      const p = pl(cmd.player);
      if (!p) return fail('Spieler nicht gefunden.');
      return releasePlayer(g, club, p);
    }
    case 'youth': {
      const p = pl(cmd.player);
      if (!p || !club.youthIntake.includes(p.id)) return fail('Jugendspieler nicht gefunden.');
      if (cmd.accept) {
        if (squad(g, club.id).length >= MAX_SQUAD) return fail(`Der Kader ist voll (höchstens ${MAX_SQUAD} Spieler).`);
        signYouth(g, club, p);
        return ok(`${playerName(p)} erhält einen Profivertrag.`);
      }
      releaseYouth(g, club, p);
      return ok('Der Jugendspieler wurde nicht übernommen.');
    }
    case 'stock': {
      const e = tradeStock(g, club, cmd.id, cmd.n);
      return e ? fail(e) : ok(cmd.n > 0 ? `${Math.trunc(cmd.n).toLocaleString('de-DE')} Aktien gekauft.` : `${Math.trunc(-cmd.n).toLocaleString('de-DE')} Aktien verkauft.`);
    }
    case 'realtyBuy': {
      const e = buyProperty(g, club, cmd.id);
      return e ? fail(e) : ok('Immobilie gekauft. Die Mieten fließen ab sofort jede Woche.');
    }
    case 'realtySell': {
      const e = sellProperty(g, club, cmd.id);
      return e ? fail(e) : ok('Immobilie verkauft.');
    }
    case 'toto': {
      const e = placeToto(g, club, cmd.tips, cmd.stake);
      return e ? fail(e) : ok('Ihr Toto-Schein ist abgegeben. Viel Glück!');
    }
    case 'indivTrain': {
      const p = pl(cmd.player);
      if (!p || p.club !== club.id) return fail('Nur eigene Spieler.');
      if (!cmd.focus) { p.train = null; return ok(`${p.last} trainiert wieder mit der Mannschaft.`); }
      if (!FOCUS_NAMES[cmd.focus]) return fail('Unbekannter Schwerpunkt.');
      const used = squad(g, club.id).filter((x) => x.train && x.id !== p.id).length;
      if (!p.train && used >= maxIndiv(club)) return fail(`Ihr Trainerteam schafft höchstens ${maxIndiv(club)} Einzelpläne. Ein besserer Co-Trainer schafft mehr.`);
      if (cmd.pos && (cmd.pos === 'TW' || p.pos === 'TW')) return fail('Torhüter und Feldspieler lassen sich nicht umschulen.');
      const keepWeeks = p.train?.pos && p.train.pos === cmd.pos ? p.train.weeks ?? 0 : 0;
      p.train = { focus: cmd.focus, ...(cmd.pos && cmd.pos !== p.pos ? { pos: cmd.pos, weeks: keepWeeks } : {}) };
      return ok(`Einzeltraining für ${p.last}: ${FOCUS_NAMES[cmd.focus]}${p.train.pos ? `, Umschulung auf ${p.train.pos} in etwa ${retrainWeeks(club)} Wochen` : ''}.`);
    }
    case 'mentor': {
      const p = pl(cmd.player);
      if (!p || p.club !== club.id) return fail('Nur eigene Spieler.');
      if (!cmd.mentor) { p.mentor = null; return ok(`${p.last} hat keinen Mentor mehr.`); }
      const m = pl(cmd.mentor);
      if (!m) return fail('Mentor nicht gefunden.');
      const e = canMentor(g, m, p);
      if (e) return fail(e);
      for (const x of squad(g, club.id)) if (x.mentor === m.id && x.id !== p.id) return fail(`${m.last} betreut bereits ${x.last}.`);
      p.mentor = m.id;
      return ok(`${m.last} kümmert sich ab sofort um ${p.last}.`);
    }
    case 'reserve': {
      const p = pl(cmd.player);
      if (!p || p.club !== club.id) return fail('Nur eigene Spieler.');
      if (cmd.on) {
        if (squad(g, club.id).filter((x) => x.reserve).length >= MAX_RESERVE) return fail(`In der zweiten Mannschaft ist Platz für ${MAX_RESERVE} Spieler.`);
        p.reserve = true;
        const wasStarter = club.lineup.xi.includes(p.id);
        removeFromLineup(club, p.id);
        if (wasStarter) repairLineup(g, club);
        return ok(`${p.last} spielt jetzt in der zweiten Mannschaft.`);
      }
      p.reserve = false;
      return ok(`${p.last} gehört wieder zum Profikader.`);
    }
    case 'reserveMany': {
      // Mehrere Spieler auf einmal in die zweite Mannschaft, Startelf und Bank bleiben unberührt
      const inUse = new Set([...club.lineup.xi, ...club.lineup.bench].filter(Boolean) as string[]);
      let free = MAX_RESERVE - squad(g, club.id).filter((x) => x.reserve).length;
      const moved: string[] = [];
      for (const id of cmd.players ?? []) {
        const p = pl(id);
        if (!p || p.club !== club.id || p.reserve || inUse.has(p.id)) continue;
        if (free <= 0) break;
        p.reserve = true; free--; moved.push(p.last);
      }
      if (!moved.length) return fail(free <= 0 ? `In der zweiten Mannschaft ist Platz für ${MAX_RESERVE} Spieler.` : 'Keine passenden Spieler ausgewählt.');
      const left = (cmd.players ?? []).filter((id) => { const p = pl(id); return p && p.club === club.id && !p.reserve && !inUse.has(p.id); }).length;
      return ok(`${moved.length} ${moved.length === 1 ? 'Spieler spielt' : 'Spieler spielen'} jetzt in der zweiten Mannschaft.${left ? ` ${left} passten nicht mehr hinein, dort ist Platz für ${MAX_RESERVE}.` : ''}`);
    }
    case 'press': {
      const e = answerPress(g, club, Math.round(cmd.choice));
      return e ? fail(e) : ok('Ihre Antwort steht morgen in der Zeitung.');
    }
    case 'watch': {
      const p = pl(cmd.player);
      if (!p) return fail('Spieler nicht gefunden.');
      const w = { ...(club.watch ?? {}) };
      if (cmd.on) { if (Object.keys(w).length >= 60) return fail('Auf der Merkliste ist Platz für 60 Spieler.'); w[p.id] = 1; }
      else delete w[p.id];
      club.watch = w;
      return ok(cmd.on ? `${p.last} steht auf Ihrer Merkliste.` : `${p.last} ist nicht mehr auf der Merkliste.`);
    }
    case 'scout': {
      const p = pl(cmd.player);
      if (!p) return fail('Spieler nicht gefunden.');
      return scoutPlayer(g, club, p);
    }
    case 'prices': {
      const v = [cmd.standing, cmd.seated, cmd.vip];
      if (v.some((x) => !Number.isFinite(x) || x < 1 || x > 2000)) return fail('Preise müssen zwischen 1 und 2.000 Euro liegen.');
      club.prices = { standing: Math.round(cmd.standing), seated: Math.round(cmd.seated), vip: Math.round(cmd.vip) };
      return ok('Eintrittspreise gespeichert.');
    }
    case 'build': {
      const e = startBuild(g, club, cmd.kind, cmd.amount);
      return e ? fail(e) : ok('Bauauftrag erteilt.');
    }
    case 'slotPos': {
      const base = formation(club.tactic.formation);
      const i = Math.round(cmd.slot);
      if (i < 1 || i > 10) return fail('Die Position des Torwarts lässt sich nicht ändern.');
      if (cmd.pos === null) {
        club.tactic.custom = undefined;
        club.tactic.customXY = undefined;
        return ok('Grundformation wiederhergestellt.');
      }
      if (!['IV', 'LV', 'RV', 'DM', 'ZM', 'LM', 'RM', 'OM', 'ST'].includes(cmd.pos)) return fail('Unbekannte Position.');
      const cur = club.tactic.custom && club.tactic.custom.length === 11 ? [...club.tactic.custom] : [...base.slots];
      cur[i] = cmd.pos;
      if (club.tactic.customXY) { club.tactic.customXY[i] = null; if (club.tactic.customXY.every((v) => !v)) club.tactic.customXY = undefined; }
      club.tactic.custom = cur.every((p, k) => p === base.slots[k]) && !club.tactic.customXY ? undefined : cur;
      return ok(`Platz ${i + 1} spielt jetzt als ${POS_NAMES[cmd.pos]}.`);
    }
    case 'slotMove': {
      const base = formation(club.tactic.formation);
      const i = Math.round(cmd.slot);
      if (i < 1 || i > 10) return fail('Der Torwart bleibt im Tor.');
      if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.y)) return fail('Ungültige Stelle.');
      const [x, y] = clampSpot(cmd.x, cmd.y);
      const pos = posFromXY(x, y);
      const cur = club.tactic.custom && club.tactic.custom.length === 11 ? [...club.tactic.custom] : [...base.slots];
      const before = cur[i];
      cur[i] = pos;
      const xy = club.tactic.customXY && club.tactic.customXY.length === 11 ? [...club.tactic.customXY] : new Array(11).fill(null);
      xy[i] = [x, y];
      club.tactic.custom = cur;
      club.tactic.customXY = xy;
      return ok(before === pos ? `Platz ${i + 1} bleibt ${POS_NAMES[pos]}, neue Stelle gespeichert.` : `Aus ${POS_NAMES[before]} wird ${POS_NAMES[pos]}.`);
    }
    case 'tip': {
      const e = tipBuild(g, club, cmd.kind);
      return e ? fail(e) : ok('Trinkgeld gezahlt, die Bauarbeiter legen einen Zahn zu.');
    }
    case 'loan': {
      const amt = Math.round(cmd.amount);
      if (amt > 0) {
        if (club.fin.loan + amt > loanLimit(club)) return fail(`Ihr Kreditrahmen beträgt ${fmtMoney(loanLimit(club))}.`);
        club.fin.loan += amt;
        club.fin.bal += amt;
        news(g, club.id, 'finanzen', 'Kredit aufgenommen', `Sie haben ${fmtMoney(amt)} zu ${(club.fin.loanRate * 100).toFixed(0)} % Zinsen pro Jahr aufgenommen.`);
        return ok(`Kredit über ${fmtMoney(amt)} aufgenommen.`);
      }
      const r = Math.min(-amt, club.fin.loan);
      if (r <= 0) return fail('Kein Kredit offen.');
      if (club.fin.bal < r) return fail('Nicht genug Guthaben für die Tilgung.');
      club.fin.loan -= r;
      club.fin.bal -= r;
      return ok(`${fmtMoney(r)} getilgt.`);
    }
    case 'matchBonus': {
      const lvl = Math.round(cmd.level);
      if (!(lvl >= 0 && lvl < MATCH_BONUS.length)) return fail('Unbekannte Prämie.');
      if (lvl === 0) { club.matchBonus = null; return ok('Keine Siegprämie für das nächste Spiel.'); }
      if (g.phase !== 'season') return fail('Eine Siegprämie gibt es erst, wenn die Saison läuft.');
      const nf = nextFixture(g, club.id);
      if (!nf) return fail('In dieser Saison steht kein Spiel mehr an.');
      club.matchBonus = { level: lvl as 1 | 2 | 3, fid: nf.f.id };
      return ok(`${MATCH_BONUS[lvl].name} über ${fmtMoney(matchBonusCost(g, club, lvl))} für das nächste Spiel ausgelobt. Gezahlt wird nur bei einem Sieg.`);
    }
    case 'savings': {
      const e = moveSavings(club, cmd.amount);
      if (e) return fail(e);
      return ok(cmd.amount > 0 ? `${fmtMoney(Math.round(cmd.amount))} auf das Tagesgeldkonto eingezahlt.` : `Vom Tagesgeldkonto auf das Girokonto umgebucht.`);
    }
    case 'deposit': {
      const e = openDeposit(g, club, cmd.amount, cmd.years);
      if (e) return fail(e);
      const d = club.fin.deposits![club.fin.deposits!.length - 1];
      news(g, club.id, 'finanzen', 'Festgeld angelegt', `${fmtMoney(d.amt)} sind zu ${(d.rate * 100).toLocaleString('de-DE')} % pro Jahr bis zum Ende der Saison ${d.until}/${String(d.until + 1).slice(2)} angelegt.`);
      return ok(`${fmtMoney(d.amt)} als Festgeld angelegt.`);
    }
    case 'depositBreak': {
      const e = breakDeposit(g, club, cmd.id);
      return e ? fail(e) : ok('Festgeld aufgelöst, das Geld liegt wieder auf dem Girokonto.');
    }
    case 'sponsor': {
      if (club.sponsor) return fail('Es besteht bereits ein Sponsorvertrag.');
      const s = club.sponsorOffers[cmd.index];
      if (!s) return fail('Angebot nicht gefunden.');
      club.sponsor = { ...s, until: g.season + s.years - 1 };
      club.sponsorOffers = [];
      return ok(`Vertrag mit ${s.name} unterschrieben.`);
    }
    case 'board': {
      club.boards = club.boards ?? [];
      if (club.boards.length >= boardSlots(club)) return fail('Alle Werbeflächen sind bereits vergeben.');
      const o = (club.boardOffers ?? [])[cmd.index];
      if (!o) return fail('Angebot nicht gefunden.');
      club.boards.push({ ...o, until: g.season + o.years - 1 });
      club.boardOffers = (club.boardOffers ?? []).filter((_, i) => i !== cmd.index);
      return ok(`Bandenwerbung mit ${o.name} vereinbart.`);
    }
    case 'youthBudget': {
      const lv = Math.max(0, Math.min(2, Math.round(cmd.level)));
      club.youthBudget = lv;
      return ok(`Jugendförderung auf „${YOUTH_BUDGET_NAMES[lv]}“ gesetzt. Kosten ${fmtMoney(youthFunding(g, club))} pro Saison.`);
    }
    case 'renameSponsor': {
      const name = String(cmd.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (name.length < 2) return fail('Bitte einen Namen mit mindestens zwei Zeichen eingeben.');
      if (cmd.board === undefined) {
        if (!club.sponsor) return fail('Es gibt keinen Hauptsponsor.');
        club.sponsor.name = name;
      } else {
        const b = (club.boards ?? [])[cmd.board];
        if (!b) return fail('Werbefläche nicht gefunden.');
        b.name = name;
      }
      return ok(`Name geändert in „${name}“.`);
    }
    case 'boardAll': {
      const n = fillBoards(g, club);
      return n ? ok(`${n} ${n === 1 ? 'Werbefläche' : 'Werbeflächen'} vergeben.`) : fail('Keine freie Werbefläche oder kein Angebot.');
    }
    case 'boardNew': {
      if (club.boardAsk === g.serial) return fail('Ihr Vermarkter hat diese Woche schon nachgefragt. Nächste Woche gibt es neue Angebote.');
      club.boardAsk = g.serial;
      const fresh = makeBoardOffers(g, club).filter((o) => !(club.boardOffers ?? []).some((x) => x.name === o.name)).map((o) => ({ ...o, at: g.serial }));
      club.boardOffers = [...(club.boardOffers ?? []), ...fresh].sort((x, y) => y.perSeason - x.perSeason).slice(0, 10);
      return ok(`${fresh.length} neue Angebote für Bandenwerbung eingeholt.`);
    }
    case 'boardSwap': {
      const o = (club.boardOffers ?? [])[cmd.index];
      if (!o) return fail('Angebot nicht gefunden.');
      const boards = club.boards ?? [];
      if (boards.length < boardSlots(club)) { club.boards = [...boards, { ...o, until: g.season + o.years - 1 }]; club.boardOffers = (club.boardOffers ?? []).filter((_, i) => i !== cmd.index); return ok(`Bandenwerbung mit ${o.name} vereinbart.`); }
      let wi = 0;
      boards.forEach((b, i) => { if (b.perSeason < boards[wi].perSeason) wi = i; });
      const weak = boards[wi];
      if (o.perSeason <= weak.perSeason) return fail(`Das Angebot zahlt nicht mehr als Ihr schwächster Vertrag mit ${weak.name}.`);
      club.boards = boards.map((b, i) => (i === wi ? { ...o, until: g.season + o.years - 1 } : b));
      club.boardOffers = (club.boardOffers ?? []).filter((_, i) => i !== cmd.index);
      return ok(`${o.name} ersetzt ${weak.name} auf der Bande, ${fmtMoney(o.perSeason - weak.perSeason)} mehr pro Saison.`);
    }
    case 'naming': {
      if (club.naming) return fail(`Die Namensrechte sind bis ${club.naming.until}/${String(club.naming.until + 1).slice(2)} an ${club.naming.sponsor} vergeben.`);
      const o = (club.namingOffers ?? [])[cmd.index];
      if (!o) return fail('Angebot nicht gefunden.');
      signNaming(g, club, o);
      news(g, club.id, 'finanzen', 'Neuer Stadionname', `Ihr Stadion heißt ab sofort „${o.arena}“. ${o.sponsor} zahlt ${fmtMoney(o.perSeason)} pro Saison für ${o.years} Jahre.`);
      return ok(`Vertrag mit ${o.sponsor} unterschrieben. Das Stadion heißt jetzt „${o.arena}“.`);
    }
    case 'namingNew': {
      if (club.naming) return fail('Die Namensrechte sind bereits vergeben.');
      if ((club.namingOffers ?? []).length) return fail('Es liegen noch Angebote vor.');
      club.namingOffers = makeNamingOffers(g, club, 3, g.serial);
      return ok('Neue Angebote für den Stadionnamen eingeholt.');
    }
    case 'renameArena': {
      const name = String(cmd.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 48);
      if (name.length < 3) return fail('Bitte einen Namen mit mindestens drei Zeichen eingeben.');
      club.stadium.name = name;
      if (club.naming) club.naming.arena = name; else delete club.stadium.baseName;
      return ok(`Das Stadion heißt jetzt „${name}“.`);
    }
    case 'staffOffers': {
      if (!STAFF_ROLES.includes(cmd.role)) return fail('Unbekannte Funktion.');
      club.staffOffers = { ...(club.staffOffers ?? {}), [cmd.role]: makeStaffOffers(g, club, cmd.role) };
      return ok('Bewerbungen liegen vor.');
    }
    case 'hire': {
      const offers = club.staffOffers?.[cmd.role];
      const s = offers?.[cmd.index];
      if (!s) return fail('Bewerbung nicht gefunden.');
      const old = club.staff[cmd.role];
      if (old) book(g, club, 'abfindung', -Math.round(old.sal * 0.5), `Abfindung ${STAFF_NAMES[cmd.role]}`);
      club.staff[cmd.role] = s;
      club.staffOffers = { ...club.staffOffers, [cmd.role]: [] };
      void tierOf;
      return ok(`${s.name} ist neuer ${STAFF_NAMES[cmd.role]}${old ? `, Abfindung für ${old.name} ${fmtMoney(Math.round(old.sal * 0.5))}` : ''}.`);
    }
    case 'camp': {
      const opt = campOptions(g, club)[cmd.option];
      if (!opt) return fail('Unbekanntes Trainingslager.');
      const block = campBlock(g, club, g.phase === 'pre' || windowOpen(g));
      if (block) return fail(block);
      doCamp(g, club, squad(g, club.id), opt);
      return ok(`Die Mannschaft war im ${opt.name}.`);
    }
    case 'cheatMoney': {
      if (g.mode !== 'single') return fail('Der Schummelmodus ist in Online-Ligen gesperrt, damit es fair bleibt.');
      const amt = Math.round(cmd.amount);
      if (!Number.isFinite(amt) || amt <= 0 || amt > 1_000_000_000) return fail('Bitte einen Betrag zwischen 1 € und 1 Milliarde € wählen.');
      book(g, club, 'schummel', amt, 'Schummelmodus');
      g.cheats = { total: (g.cheats?.total ?? 0) + amt, count: (g.cheats?.count ?? 0) + 1 };
      return ok(`${fmtMoney(amt)} gutgeschrieben. Diese Karriere ist jetzt als „mit Schummelmodus“ markiert.`);
    }
    case 'read': {
      for (const n of g.news) if ((n.club === clubId || n.club === null) && (cmd.ids === 'all' || cmd.ids.includes(n.id))) n.read = true;
      return ok('');
    }
  }
  void removeFromLineup;
  return fail('Unbekannter Befehl.');
}
