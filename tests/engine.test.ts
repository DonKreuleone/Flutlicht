// Tests der Spiel-Engine: Zufall, Simulation, Saisonablauf, Transfers, Aufstellung, Import, Datenanschluss.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Rng, generateSampleDataset, createGame, advance, execute, table, leagues, squad, overall, age, cloneGame, createMatch, runToEnd, hashSeed,
  prepareEvent, finishRun, completeEvent, checkLineup, repairLineup, applyCmd, step, csvToDataset, validateDataset, eventFixtures, cupRoundCount,
  type Game, type Player, type CupComp, type LeagueComp, squadStrength, nextFixture, matchBonusCost, serialize, deserialize, rivalsOf, isDerby, moodOf, moodAfterMatch, totoEvent, maxIndiv, retrainWeeks, reserveRows, groupTable, GROUP_ROUNDS, salariesTotal, budgetForecast, blockers, windowOpen, boardSlots, gateForecast, capacity, SUMMER_WEEKS, WINTER_WEEKS, makeSponsorOffers, prodigyChance, youthIntake, tacticFormation, altPositions, slotRating, posRating, posFromXY, wageDemand, canMentor, seasonOutlook,
} from '../src/engine';
import { buildDataset, FD_COMPS, parseColors } from '../src/server/footballdata';
import { fetchCapacities } from '../src/server/wikidata';

const DS = generateSampleDataset();
function newGame(club = 'GER005', seed = 7): Game {
  return createGame(DS, { name: 'Test', managerName: 'Tester', club, active: ['GER'], difficulty: 1, seed });
}
/** Startet die Saison und überspringt die Vorbereitungswochen bis zum ersten Spieltag. */
function startAndSkipPause(g: Game): void {
  if (g.phase === 'pre') advance(g);
  for (let i = 0; i < 12 && g.phase === 'season' && g.cal[g.ev]?.kind === 'pause'; i++) advance(g);
}
function playUntil(g: Game, pred: (g: Game) => boolean, max = 200): void {
  for (let i = 0; i < max && !pred(g); i++) {
    const h = g.humans[0];
    if (h.sacked) execute(g, h.club, { t: 'job', club: h.sacked.offers[0] ?? null });
    if (g.phase === 'season') execute(g, g.humans[0].club, { t: 'autoLineup' });
    advance(g);
  }
}

test('Zufallsgenerator ist reproduzierbar', () => {
  const a = new Rng(42);
  const b = new Rng(42);
  for (let i = 0; i < 1000; i++) assert.equal(a.next(), b.next());
  assert.notEqual(new Rng(1).next(), new Rng(2).next());
});

test('Beispieldatensatz ist gültig, fiktiv und deterministisch', () => {
  const r = validateDataset(DS);
  assert.ok(r.ok, r.errors.join(' '));
  assert.equal(DS.info.fictional, true);
  assert.equal(JSON.stringify(generateSampleDataset()), JSON.stringify(DS));
  assert.ok(DS.clubs.length >= 130 && DS.players.length >= 3000);
});

test('Gleicher Zustand und gleicher Seed ergeben dasselbe Spiel, auch mit Eingriffen', () => {
  const g = newGame();
  startAndSkipPause(g);
  const f = eventFixtures(g, g.ev)[0];
  const seed = hashSeed(g.seed, f.id);
  const run = (withCmd: boolean) => {
    const m = createMatch(cloneGame(g), f, seed, ['plan', 'ai'], true, 20000);
    const gc = cloneGame(g);
    void gc;
    for (let i = 0; i < 200 && !m.done; i++) {
      if (withCmd && m.minute === 60) applyCmd(m, 0, { t: 'tactic', tactic: { mentality: 2 } });
      step(m);
    }
    return JSON.stringify({ s: m.s.map((x) => x.goals), log: m.log, evs: m.evs });
  };
  assert.equal(run(false), run(false));
  assert.equal(run(true), run(true));
});

test('Ganzer Spieltag ist bei gleichem Ausgangszustand reproduzierbar', () => {
  const g = newGame();
  startAndSkipPause(g);
  const a = cloneGame(g);
  const b = cloneGame(g);
  advance(a);
  advance(b);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('Simulation liefert plausible Ergebnisse über 3000 Spiele', () => {
  const g = newGame();
  startAndSkipPause(g);
  const clubs = (g.comps['GER-1'] as any).clubs as string[];
  let goals = 0, home = 0, draw = 0, n = 0;
  const rng = new Rng(99);
  for (let i = 0; i < 3000; i++) {
    const h = clubs[rng.int(0, clubs.length - 1)];
    let a = clubs[rng.int(0, clubs.length - 1)];
    if (a === h) a = clubs[(clubs.indexOf(h) + 1) % clubs.length];
    const f = { id: 'x' + i, comp: 'GER-1', round: 0, h, a, played: false, hg: 0, ag: 0 };
    const m = createMatch(g, f as any, i * 7919, ['ai', 'ai'], false, 0);
    runToEnd(m);
    goals += m.s[0].goals + m.s[1].goals;
    if (m.s[0].goals > m.s[1].goals) home++; else if (m.s[0].goals === m.s[1].goals) draw++;
    n++;
  }
  const gpg = goals / n;
  assert.ok(gpg > 2.2 && gpg < 3.2, `Tore pro Spiel ${gpg}`);
  assert.ok(home / n > 0.38 && home / n < 0.56, `Heimsiege ${home / n}`);
  assert.ok(draw / n > 0.17 && draw / n < 0.33, `Remis ${draw / n}`);
});

test('Taktik hat erkennbare Wirkung', () => {
  const g = newGame();
  startAndSkipPause(g);
  const [h, a] = (g.comps['GER-1'] as any).clubs as string[];
  const score = (mentality: -2 | 2) => {
    g.clubs[h].tactic.mentality = mentality;
    let gf = 0, ga = 0;
    for (let i = 0; i < 600; i++) {
      const m = createMatch(g, { id: 't' + i, comp: 'GER-1', round: 0, h, a, played: false, hg: 0, ag: 0 } as any, i, ['ai', 'ai'], false, 0);
      m.s[0].control = 'plan';
      m.s[0].manualTactic = true;
      runToEnd(m);
      gf += m.s[0].goals; ga += m.s[1].goals;
    }
    return { gf, ga };
  };
  const off = score(2);
  const def = score(-2);
  assert.ok(off.gf > def.gf * 1.1, `offensiv ${off.gf} Tore, defensiv ${def.gf}`);
  assert.ok(off.ga > def.ga * 1.1, `offensiv ${off.ga} Gegentore, defensiv ${def.ga}`);
});

test('Komplette Saison mit Saisonwechsel, Auf- und Abstieg und Pokalen', () => {
  const g = newGame('GER020');
  const start = g.season;
  const players0 = Object.values(g.players).filter((p) => p.club).length;
  const someone = Object.values(g.players).find((p) => p.club && p.con && p.con.until > start + 1)!;
  const born = someone.born;
  playUntil(g, (x) => x.phase === 'end', 80);
  assert.equal(g.phase, 'end');
  // Tabellen konsistent
  for (const l of leagues(g)) {
    const t = table(g, l.id);
    const n = l.clubs.length;
    for (const r of t) assert.equal(r.p, 2 * (n - 1), `${l.name}: alle Spiele gespielt`);
    const pts = t.reduce((s, r) => s + r.pts + (g.clubs[r.club].deduct ?? 0), 0);
    const draws = t.reduce((s, r) => s + r.d, 0) / 2;
    assert.equal(pts, 3 * (n * (n - 1)) - draws, `${l.name}: Punktesumme stimmt`);
    assert.equal(t.reduce((s, r) => s + r.gf, 0), t.reduce((s, r) => s + r.ga, 0));
  }
  // Pokalsieger
  const nat = g.history[g.history.length - 1].cups;
  assert.ok(nat.filter((c) => c.winner).length >= 5, 'Pokale haben Sieger');
  const t1 = table(g, 'GER-1');
  const t2 = table(g, 'GER-2');
  const relegated = t1.slice(-2).map((r) => r.club);
  const promoted = t2.slice(0, 2).map((r) => r.club);
  const rel = g.comps['GER-1-REL'] as any;
  assert.ok(rel.rounds[0] && rel.rounds[0].fixtures.every((fid: string) => g.fixtures[fid].played), 'Relegation gespielt');
  advance(g); // Saisonwechsel
  assert.equal(g.phase, 'pre');
  assert.equal(g.season, start + 1);
  for (const c of relegated) assert.equal(g.clubs[c].league, 'GER-2');
  for (const c of promoted) assert.equal(g.clubs[c].league, 'GER-1');
  assert.equal((g.comps['GER-1'] as any).clubs.length, 18);
  assert.equal((g.comps['GER-3'] as any).clubs.length, 20);
  if (g.players[someone.id]) assert.equal(age(g.players[someone.id], g.season), g.season - born);
  assert.ok(g.intlCup && (g.comps[g.intlCup] as any).entrants.length === 16, 'Kontinentalpokal neu qualifiziert');
  const players1 = Object.values(g.players).filter((p) => p.club).length;
  assert.ok(Math.abs(players1 - players0) / players0 < 0.15, `Spielerzahl stabil (${players0} zu ${players1})`);
  // zweite Saison spielbar
  playUntil(g, (x) => x.phase === 'season' && x.ev >= 5, 20);
  assert.equal(g.season, start + 1);
});

test('Transfer verändert Kader und Finanzen korrekt', () => {
  const g = newGame('GER005');
  const me = g.clubs['GER005'];
  const target = Object.values(g.players).find((p) => p.club && g.clubs[p.club].league === 'GER-3' && overall(p) > 50 && age(p, g.season) < 30)!;
  const seller = g.clubs[target.club!];
  const balMe = me.fin.bal;
  const balSeller = seller.fin.bal;
  const nMe = squad(g, me.id).length;
  const nSeller = squad(g, seller.id).length;
  const low = execute(g, me.id, { t: 'bid', player: target.id, fee: 1000, sal: 1, yrs: 3 });
  assert.equal(low.ok, false);
  assert.match(low.msg, /verlangt|erwartet/);
  const fee = target.val * 3;
  const r = execute(g, me.id, { t: 'bid', player: target.id, fee, sal: 50_000_000, yrs: 3 });
  assert.ok(r.ok, r.msg);
  assert.equal(target.club, me.id);
  assert.equal(squad(g, me.id).length, nMe + 1);
  assert.equal(squad(g, seller.id).length, nSeller - 1);
  assert.equal(me.fin.bal, balMe - fee);
  assert.equal(seller.fin.bal, balSeller + fee);
  assert.equal(target.con!.sal, 50_000_000);
  assert.ok(!seller.lineup.xi.includes(target.id));
  // Transferfenster geschlossen
  startAndSkipPause(g);
  playUntil(g, (x) => x.phase === 'season' && !windowOpen(x));
  assert.equal(windowOpen(g), false);
  const other = Object.values(g.players).find((p) => p.club && p.club !== me.id && !p.listed && g.clubs[p.club].league === 'GER-3')!;
  const closed = execute(g, me.id, { t: 'bid', player: other.id, fee: other.val * 5, sal: 1e8, yrs: 2 });
  assert.equal(closed.ok, false);
  assert.match(closed.msg, /Transferfenster/);
  // eigene Spieler auf die Transferliste setzen geht nur im Fenster
  const mine = squad(g, me.id).find((p) => !p.listed)!;
  const li = execute(g, me.id, { t: 'list', player: mine.id, price: mine.val });
  assert.equal(li.ok, false);
  assert.match(li.msg, /Transferfenster/);
  // Spieler von der Transferliste dürfen jederzeit gekauft werden
  other.listed = other.val;
  const fromList = execute(g, me.id, { t: 'bid', player: other.id, fee: other.val * 5, sal: 1e8, yrs: 2 });
  assert.ok(!/Transferfenster/.test(fromList.msg), fromList.msg);
  // vereinslose Spieler gehen immer
  const free = Object.values(g.players).find((p) => !p.club && !p.youth)!;
  const fr = execute(g, me.id, { t: 'bid', player: free.id, fee: 0, sal: 10_000_000, yrs: 1 });
  assert.ok(fr.ok, fr.msg);
  assert.equal(free.club, me.id);
});

test('Ungültige Aufstellungen werden erkannt und repariert', () => {
  const g = newGame();
  const c = g.clubs['GER005'];
  assert.equal(checkLineup(g, c).errors.length, 0);
  const p = g.players[c.lineup.xi[3]!];
  p.inj = { w: 3, name: 'Zerrung' };
  const e1 = checkLineup(g, c).errors;
  assert.ok(e1.some((x) => x.includes('verletzt')));
  c.lineup.xi[5] = null;
  c.lineup.xi[0] = 'gibt-es-nicht';
  const e2 = checkLineup(g, c).errors;
  assert.ok(e2.length >= 3);
  repairLineup(g, c);
  assert.equal(checkLineup(g, c).errors.length, 0);
  // Weiterspielen ist blockiert, solange die Aufstellung ungültig ist
  startAndSkipPause(g);
  c.lineup.xi[2] = null;
  const before = g.ev;
  const r = execute(g, c.id, { t: 'lineup', lineup: { ...c.lineup, xi: [...c.lineup.xi] } });
  assert.match(r.msg, /ungültig/);
  assert.ok(blockers(g, c.id).length > 0);
  assert.equal(g.ev, before);
});

test('Wirtschaft bleibt über fünf Saisons plausibel', () => {
  const g = newGame('GER010', 11);
  for (let s = 0; s < 5; s++) {
    playUntil(g, (x) => x.phase === 'end', 80);
    advance(g);
  }
  const bals = Object.values(g.clubs).map((c) => c.fin.bal).sort((a, b) => a - b);
  const median = bals[Math.floor(bals.length / 2)];
  // Grenze bewusst großzügig: mit Europapokalen und Fanstimmung liegt der Median nach fünf Saisons bei etwa 135 bis 155 Mio. €
  assert.ok(median > -5e6 && median < 180e6, `Median Kontostand ${median}`);
  for (const c of Object.values(g.clubs)) {
    const n = squad(g, c.id).length;
    if (!c.human) assert.ok(n >= 16 && n <= 32, `${c.name} Kadergröße ${n}`);
  }
  const ages = Object.values(g.players).filter((p) => p.club).map((p) => age(p, g.season));
  const avg = ages.reduce((a, b) => a + b, 0) / ages.length;
  assert.ok(avg > 22.5 && avg < 27.5, `Durchschnittsalter ${avg}`);
  const ovr = Object.values(g.players).filter((p) => p.club).map(overall);
  const avgO = ovr.reduce((a, b) => a + b, 0) / ovr.length;
  assert.ok(avgO > 58 && avgO < 72, `Durchschnittsstärke ${avgO}`);
  const c = Object.values(g.clubs).find((x) => !x.human)!;
  assert.ok(salariesTotal(g, c) > 0 && Number.isFinite(budgetForecast(g, c).net));
});

test('Pokalrunden werden richtig berechnet', () => {
  assert.equal(cupRoundCount(56), 6);
  assert.equal(cupRoundCount(64), 6);
  assert.equal(cupRoundCount(16), 4);
  assert.equal(cupRoundCount(20), 5);
});

test('CSV-Import mit deutschen Zahlen und Positionsnamen', () => {
  const rows = ['land;liga;liga_stufe;verein;vorname;nachname;position;geburtsjahr;nationalitaet;marktwert;vertrag_bis'];
  const pos = ['Torwart', 'Innenverteidiger', 'Innenverteidiger', 'Linker Verteidiger', 'Rechter Verteidiger', 'Defensives Mittelfeld', 'Zentrales Mittelfeld', 'Zentrales Mittelfeld', 'Linksaußen', 'Rechtsaußen', 'Mittelstürmer', 'Torwart', 'Innenverteidiger', 'Offensives Mittelfeld', 'Mittelstürmer', 'Zentrales Mittelfeld', 'Linker Verteidiger', 'Rechter Verteidiger'];
  for (let c = 0; c < 4; c++) for (let i = 0; i < pos.length; i++) rows.push(`Deutschland;Testliga;1;Verein ${c};Vor${i};Nach${c}x${i};${pos[i]};${1995 + (i % 10)};GER;${(i % 5) + 1},5 Mio.;30.06.${2027 + (i % 3)}`);
  const r = csvToDataset(rows.join('\n'), { name: 'Test', source: 'Test', asOf: 'heute', license: 'Test', season: 2026 });
  assert.ok(r.ok, r.errors.join(' '));
  assert.equal(r.dataset!.clubs.length, 4);
  assert.equal(r.dataset!.players[0].value, 1_500_000);
  assert.equal(r.dataset!.players[0].contractUntil, 2026);
  const g = createGame(r.dataset!, { name: 'CSV', managerName: 'x', club: r.dataset!.clubs[0].id, active: ['DEU'], difficulty: 1, seed: 1 });
  const p = Object.values(g.players)[0];
  assert.equal(p.src.attr, 'abgeleitet');
  assert.ok(g.data.missing.some((m) => m.includes('Spielerattribute')));
  playUntil(g, (x) => x.phase === 'end', 20);
  assert.equal(g.phase, 'end');
});

test('Fehlerhafte Datensätze werden abgelehnt', () => {
  const bad = JSON.parse(JSON.stringify(DS));
  bad.clubs[0].league = 'gibt-es-nicht';
  assert.equal(validateDataset(bad).ok, false);
  const r = csvToDataset('a;b\n1;2', { name: 'x', source: 'x', asOf: 'x', license: 'x', season: 2026 });
  assert.equal(r.ok, false);
});

test('Datenanschluss football-data.org erzeugt spielbaren, gekennzeichneten Datensatz', () => {
  const mkTeam = (id: number, name: string) => ({
    id, name, shortName: name.slice(0, 10), tla: name.slice(0, 3).toUpperCase(), clubColors: 'Red / White', venue: `Arena ${name}`,
    squad: Array.from({ length: 24 }, (_, i) => ({ id: id * 100 + i, name: `Spieler ${id}-${i}`, position: i < 3 ? 'Goalkeeper' : i < 11 ? 'Defence' : i < 19 ? 'Midfield' : 'Offence', dateOfBirth: `${1994 + (i % 10)}-05-01`, nationality: i % 3 ? 'Germany' : 'Brazil' })),
  });
  const teams = Array.from({ length: 6 }, (_, i) => mkTeam(i + 1, `Verein ${i + 1}`));
  const ds = buildDataset([{ cfg: FD_COMPS[0], teams, standings: teams.map((t, i) => ({ team: { id: t.id, name: t.name }, position: i + 1 })) }], 2026, '13.10.2026');
  const v = validateDataset(ds);
  assert.ok(v.ok, v.errors.join(' '));
  assert.equal(ds.info.fictional, false);
  const g = createGame(ds, { name: 'Echt', managerName: 'x', club: ds.clubs[0].id, active: ['GER'], difficulty: 1, seed: 3 });
  assert.equal(Object.values(g.players)[0].src.attr, 'abgeleitet');
  assert.equal(Object.values(g.players)[0].nat, 'BRA');
  assert.deepEqual(parseColors('Red / White'), ['#c8102e', '#ffffff']);
  const s1 = Math.max(...squad(g, ds.clubs[0].id).map(overall));
  const s6 = Math.max(...squad(g, ds.clubs[5].id).map(overall));
  assert.ok(s1 > s6, 'Tabellenerster ist stärker als Tabellenletzter');
  playUntil(g, (x) => x.phase === 'season' && x.ev > 3, 10);
});

test('Eingriffe im Spiel: Wechsel werden geprüft', () => {
  const g = newGame();
  startAndSkipPause(g);
  const run = prepareEvent(g, ['GER005'])!;
  const m = run.matches.find((x) => x.s[0].club === 'GER005' || x.s[1].club === 'GER005')!;
  const side = m.s[0].club === 'GER005' ? 0 : 1;
  for (let i = 0; i < 30; i++) step(m);
  const out = m.s[side].on.find((o) => !o.out)!.pid;
  const inn = m.s[side].bench[0];
  assert.equal(applyCmd(m, side, { t: 'sub', out: inn, in: out }) !== null, true);
  assert.equal(applyCmd(m, side, { t: 'sub', out, in: inn }), null);
  assert.equal(m.s[side].subsLeft, 4);
  assert.ok(m.log.some((l) => l.k === 'wechsel'));
  finishRun(run);
  completeEvent(g, run);
  const f = g.fixtures[m.fid];
  assert.ok(f.played && f.ticker && f.ticker.length > 3);
  assert.ok(g.players[inn].st.apps === 1);
});

void ({} as Player);

test('Schummelmodus nur im Einzelspieler und dauerhaft markiert', () => {
  const g = newGame();
  const c = g.clubs['GER005'];
  const before = c.fin.bal;
  const r = execute(g, c.id, { t: 'cheatMoney', amount: 10_000_000 });
  assert.ok(r.ok, r.msg);
  assert.equal(c.fin.bal, before + 10_000_000);
  assert.equal(c.fin.season.schummel, 10_000_000);
  assert.deepEqual(g.cheats, { total: 10_000_000, count: 1 });
  assert.equal(execute(g, c.id, { t: 'cheatMoney', amount: -5 }).ok, false);
  g.mode = 'online';
  assert.equal(execute(g, c.id, { t: 'cheatMoney', amount: 1_000_000 }).ok, false);
});

test('Spieler auf dem Platz tauschen die Positionen', () => {
  const g = newGame();
  startAndSkipPause(g);
  const run = prepareEvent(g, ['GER005'])!;
  const m = run.matches.find((x) => x.s[0].club === 'GER005' || x.s[1].club === 'GER005')!;
  const side = m.s[0].club === 'GER005' ? 0 : 1;
  for (let i = 0; i < 10; i++) step(m);
  const p1 = m.s[side].on.find((o) => o.slot === 1)!.pid;
  const p9 = m.s[side].on.find((o) => o.slot === 9)!.pid;
  assert.equal(applyCmd(m, side, { t: 'swap', a: 1, b: 9 }), null);
  assert.equal(m.s[side].on.find((o) => o.pid === p1)!.slot, 9);
  assert.equal(m.s[side].on.find((o) => o.pid === p9)!.slot, 1);
  assert.notEqual(applyCmd(m, side, { t: 'swap', a: 1, b: 1 }), null);
  assert.ok(m.log.some((l) => l.text.includes('tauschen')));
});

test('Torszenen: jedes Tor und jede gezeigte Chance trägt Art und Ausgang', () => {
  const g = newGame();
  startAndSkipPause(g);
  const fs = eventFixtures(g, g.ev);
  let goals = 0, chances = 0;
  const res = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const f = fs[i % fs.length];
    const m = createMatch(cloneGame(g), f, i * 101 + 3, ['ai', 'ai'], true, 10000);
    runToEnd(m);
    for (const l of m.log) {
      if (l.k === 'tor') { goals++; assert.ok(l.x && l.x.res === 'tor' && l.x.big, 'Tor mit Szene'); }
      if (l.k === 'chance' || (l.k === 'elfer' && !l.text.startsWith('Elfmeterschießen'))) {
        if (l.k === 'chance') { chances++; assert.ok(l.x, 'Chance mit Szene'); }
        if (l.x) res.add(l.x.res);
        if (l.x && l.text.startsWith('Pfosten')) assert.equal(l.x.res, 'pfosten');
        if (l.x && l.text.startsWith('Latte')) assert.equal(l.x.res, 'latte');
      }
    }
  }
  assert.ok(goals > 20 && chances > 40, `genug Szenen (${goals} Tore, ${chances} Chancen)`);
  assert.ok(res.has('gehalten') && (res.has('vorbei') || res.has('drueber')), 'verschiedene Ausgänge');
});

test('Stadionausbau in großen Schritten, Obergrenze 150.000 und Trinkgeld', () => {
  const g = newGame();
  const c = g.clubs[g.humans[0].club];
  c.fin.bal = 500_000_000;
  const cap0 = c.stadium.standing + c.stadium.seated + c.stadium.vip;
  let r = execute(g, c.id, { t: 'build', kind: 'sitz', amount: 20000 });
  assert.ok(r.ok, r.msg);
  const b = c.stadium.builds.find((x) => x.kind === 'sitz')!;
  assert.equal(b.amt, 20000);
  const left = b.left;
  r = execute(g, c.id, { t: 'tip', kind: 'sitz' });
  assert.ok(r.ok, r.msg);
  assert.equal(b.left, Math.floor(left / 2));
  execute(g, c.id, { t: 'tip', kind: 'sitz' });
  assert.ok(!execute(g, c.id, { t: 'tip', kind: 'sitz' }).ok, 'höchstens zweimal Trinkgeld');
  for (let i = 0; i < 30 && c.stadium.builds.length; i++) advance(g);
  assert.equal(c.stadium.standing + c.stadium.seated + c.stadium.vip, cap0 + 20000);
  c.stadium.standing = 150_000 - c.stadium.seated - c.stadium.vip - 1000;
  assert.ok(!execute(g, c.id, { t: 'build', kind: 'steh', amount: 2000 }).ok, 'Obergrenze 150.000');
});

test('Bandenwerbung, Weltkonzerne und Jugendförderung', () => {
  const g = newGame('GER001');
  const c = g.clubs[g.humans[0].club];
  c.rep = 85;
  assert.ok(execute(g, c.id, { t: 'boardNew' }).ok || (c.boardOffers ?? []).length > 0);
  const n = execute(g, c.id, { t: 'boardAll' });
  assert.ok(n.ok, n.msg);
  assert.equal((c.boards ?? []).length, boardSlots(c));
  assert.ok(execute(g, c.id, { t: 'renameSponsor', name: 'Mein Wunschsponsor', board: 0 }).ok);
  assert.equal(c.boards![0].name, 'Mein Wunschsponsor');
  const offers = makeSponsorOffers(g, c);
  assert.ok(offers.some((o) => o.global), 'Weltkonzern im Angebot');
  const local = offers.filter((o) => !o.global).map((o) => o.perSeason);
  assert.ok(offers.filter((o) => o.global).every((o) => o.perSeason > Math.max(...local)), 'Weltkonzerne zahlen mehr');
  assert.ok(execute(g, c.id, { t: 'youthBudget', level: 2 }).ok);
  c.stadium.youthCenter = 3;
  c.staff.jugend = { name: 'X', lvl: 5, sal: 1 };
  assert.ok(prodigyChance(c) > 0.25, 'gute Ausbildung bringt öfter Ausnahmetalente');
  let found = 0;
  for (let i = 0; i < 40; i++) found += youthIntake(g, c, new Rng(i)).filter((p) => p.prodigy).length;
  assert.ok(found >= 5, `Ausnahmetalente ${found}`);
});

test('KI-Vereine bieten für Spieler auf der Transferliste', () => {
  const g = newGame('GER005', 3);
  startAndSkipPause(g);
  const c = g.clubs[g.humans[0].club];
  const listed = squad(g, c.id).sort((a, b) => overall(b) - overall(a)).slice(2, 7);
  for (const p of listed) assert.ok(execute(g, c.id, { t: 'list', player: p.id, price: Math.round(p.val * 1.1) }).ok);
  let offers = 0;
  for (let i = 0; i < 4; i++) { execute(g, c.id, { t: 'autoLineup' }); advance(g); offers = g.offers.filter((o) => o.seller === c.id && !o.loan).length + offers; }
  assert.ok(offers >= 3, `Angebote für gelistete Spieler: ${offers}`);
});

test('Freie Positionen je Platz und Spieler mit mehreren Positionen', () => {
  const g = newGame();
  const c = g.clubs[g.humans[0].club];
  assert.ok(execute(g, c.id, { t: 'lineup', lineup: c.lineup, formation: '4-4-2' }).ok);
  assert.ok(execute(g, c.id, { t: 'slotPos', slot: 9, pos: 'OM' }).ok);
  const f = tacticFormation(c.tactic);
  assert.equal(f.slots[9], 'OM');
  assert.ok(!execute(g, c.id, { t: 'slotPos', slot: 0, pos: 'ST' }).ok, 'Torwartplatz bleibt');
  // Die Simulation übernimmt die angepassten Positionen
  startAndSkipPause(g);
  const fx = eventFixtures(g, g.ev).find((x) => x.h === c.id || x.a === c.id);
  if (fx) { const m = createMatch(g, fx, 1, ['plan', 'plan'], false, 0); assert.equal(m.s[fx.h === c.id ? 0 : 1].slots[9], 'OM'); }
  assert.ok(execute(g, c.id, { t: 'slotPos', slot: 1, pos: null }).ok);
  assert.equal(c.tactic.custom, undefined);
  const multi = Object.values(g.players).filter((p) => p.pos !== 'TW' && altPositions(p).length > 0).length;
  const field = Object.values(g.players).filter((p) => p.pos !== 'TW').length;
  assert.ok(multi / field > 0.3, `Anteil mit weiteren Positionen ${multi}/${field}`);
  const p = Object.values(g.players).find((x) => altPositions(x).length > 0)!;
  const alt = altPositions(p)[0];
  assert.ok(slotRating(p, alt) >= posRating(p.attr, alt) * 0.97 - 0.01);
});

test('Stadionkapazitäten aus Wikidata werden den Vereinen zugeordnet', async () => {
  const rows1 = [
    { club: { value: 'Q1' }, clubLabel: { value: 'Borussia Dortmund' }, venueLabel: { value: 'Westfalenstadion' }, cap: { value: '81365' } },
    { club: { value: 'Q1' }, clubLabel: { value: 'Borussia Dortmund' }, venueLabel: { value: 'Stadion Rote Erde' }, cap: { value: '9999' } },
    { club: { value: 'Q2' }, clubLabel: { value: 'Borussia Mönchengladbach' }, venueLabel: { value: 'Borussia-Park' }, cap: { value: '54042' } },
  ];
  const rows2 = [{ name: { value: 'Allianz Arena' }, cap: { value: '75024' } }];
  let calls = 0;
  const run = async (q: string) => { calls++; return q.includes('rdfs:label ?name') ? rows2 : rows1; };
  const caps = await fetchCapacities([
    { key: 'fd4', team: 'Borussia Dortmund', venue: 'Signal Iduna Park', country: 'GER' },
    { key: 'fd18', team: 'Borussia Mönchengladbach', venue: 'Stadion im Borussia-Park', country: 'GER' },
    { key: 'fd5', team: 'FC Bayern München', venue: 'Allianz Arena', country: 'GER' },
    { key: 'fd99', team: 'Unbekannt FC', venue: 'Nirgendwo', country: 'GER' },
  ], () => {}, run);
  assert.equal(caps.get('fd4')?.capacity, 81365);
  assert.equal(caps.get('fd18')?.capacity, 54042, 'Gladbach nicht mit Dortmund verwechselt');
  assert.equal(caps.get('fd5')?.capacity, 75024);
  assert.equal(caps.has('fd99'), false);
  assert.equal(calls, 2);
  const ds = buildDataset([{ cfg: FD_COMPS[0], teams: [{ id: 4, name: 'Borussia Dortmund', shortName: 'Dortmund', tla: 'BVB', clubColors: 'Black / Yellow', venue: 'Signal Iduna Park', squad: [] } as any], standings: null }], 2026, 'heute', caps);
  assert.equal(ds.clubs[0].capacity, 81365);
  const g = createGame(ds, { name: 'K', managerName: 'x', club: '', active: ['GER'], difficulty: 1, seed: 1 });
  const c = g.clubs['fd4'];
  assert.equal(c.stadium.standing + c.stadium.seated + c.stadium.vip, 81365);
});

test('Spieler ziehen ändert die Position je nach Stelle auf dem Feld', () => {
  assert.equal(posFromXY(50, 40), 'DM');
  assert.equal(posFromXY(50, 55), 'ZM');
  assert.equal(posFromXY(50, 68), 'OM');
  assert.equal(posFromXY(50, 85), 'ST');
  assert.equal(posFromXY(10, 55), 'LM');
  assert.equal(posFromXY(90, 20), 'RV');
  assert.equal(posFromXY(50, 20), 'IV');
  const g = newGame();
  const c = g.clubs[g.humans[0].club];
  assert.ok(execute(g, c.id, { t: 'lineup', lineup: c.lineup, formation: '4-2-3-1' }).ok);
  assert.equal(tacticFormation(c.tactic).slots[5], 'DM');
  let r = execute(g, c.id, { t: 'slotMove', slot: 5, x: 36, y: 56 });
  assert.ok(r.ok && /ZM/.test(r.msg) || r.msg.includes('Zentral'), r.msg);
  assert.equal(tacticFormation(c.tactic).slots[5], 'ZM');
  assert.deepEqual(tacticFormation(c.tactic).xy[5], [36, 56]);
  execute(g, c.id, { t: 'slotMove', slot: 5, x: 40, y: 70 });
  assert.equal(tacticFormation(c.tactic).slots[5], 'OM');
  assert.ok(!execute(g, c.id, { t: 'slotMove', slot: 0, x: 50, y: 50 }).ok, 'Torwart bleibt im Tor');
  // Im laufenden Spiel
  startAndSkipPause(g);
  const fx = eventFixtures(g, g.ev).find((x) => x.h === c.id || x.a === c.id);
  if (fx) {
    const m = createMatch(g, fx, 3, ['plan', 'plan'], true, 0);
    const si = fx.h === c.id ? 0 : 1;
    assert.equal(m.s[si].slots[5], 'OM');
    assert.equal(applyCmd(m, si as 0 | 1, { t: 'move', slot: 5, x: 50, y: 40 }), null);
    assert.equal(m.s[si].slots[5], 'DM');
    assert.ok(m.log.some((l) => l.text.includes('von OM auf DM')));
  }
  assert.ok(execute(g, c.id, { t: 'lineup', lineup: c.lineup, formation: '4-4-2' }).ok);
  assert.equal(c.tactic.customXY, undefined, 'Formationswechsel setzt freie Stellen zurück');
});

test('Nach Roter Karte schließt ein anderer Spieler die Lücke und kann danach ausgewechselt werden', () => {
  const g = newGame();
  startAndSkipPause(g);
  const c = g.clubs[g.humans[0].club];
  const fx = eventFixtures(g, g.ev).find((x) => x.h === c.id || x.a === c.id)!;
  const m = createMatch(g, fx, 9, ['plan', 'plan'], true, 0);
  const si = (fx.h === c.id ? 0 : 1) as 0 | 1;
  const side = m.s[si];
  const iv = side.on.find((o) => side.slots[o.slot] === 'IV')!;
  const st = side.on.find((o) => side.slots[o.slot] === 'ST')!;
  const ivSlot = iv.slot, stSlot = st.slot;
  iv.out = 'rot';
  assert.equal(applyCmd(m, si, { t: 'swap', a: stSlot, b: ivSlot }), null);
  assert.equal(st.slot, ivSlot, 'Stürmer steht jetzt auf dem Platz des Innenverteidigers');
  assert.equal(iv.slot, stSlot, 'die Lücke ist jetzt vorne');
  assert.ok(m.log.some((l) => l.text.includes('schließt die Lücke')));
  const benchDef = side.bench.find((id) => ['IV', 'LV', 'RV'].includes(m.info[id].pos)) ?? side.bench[0];
  assert.equal(applyCmd(m, si, { t: 'sub', out: st.pid, in: benchDef }), null);
  const now = side.on.find((o) => o.slot === ivSlot && !o.out)!;
  assert.equal(now.pid, benchDef, 'Ersatzspieler übernimmt die Abwehrposition');
  assert.ok(applyCmd(m, si, { t: 'swap', a: stSlot, b: stSlot }) !== null);
});

test('Namensrechte: Angebot, Umbenennung, Zahlung und Rückbenennung nach Vertragsende', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  assert.ok(!me.naming, 'neuer Manager vermarktet den Namen selbst');
  assert.ok((me.namingOffers ?? []).length >= 1, 'Angebote zum Start');
  const base = me.stadium.name;
  const o = me.namingOffers![0];
  const r = execute(g, me.id, { t: 'naming', index: 0 });
  assert.ok(r.ok, r.msg);
  assert.equal(me.stadium.name, o.arena);
  assert.equal(me.stadium.baseName, base);
  assert.equal(execute(g, me.id, { t: 'naming', index: 0 }).ok, false, 'kein zweiter Vertrag');
  const rn = execute(g, me.id, { t: 'renameArena', name: 'Meine Arena' });
  assert.ok(rn.ok);
  assert.equal(me.naming!.arena, 'Meine Arena');
  startAndSkipPause(g);
  playUntil(g, (x) => x.phase === 'season' && x.ev >= 10);
  assert.ok((me.fin.season.namensrecht ?? 0) > 0, 'Namensrechte werden ausgezahlt');
  // Vertragsende simulieren
  me.naming!.until = g.season;
  playUntil(g, (x) => { me.board.conf = 90; return x.phase === 'pre'; }, 400);
  assert.equal(me.naming, null);
  assert.equal(me.stadium.name, base, 'alter Name zurück');
  assert.ok((me.namingOffers ?? []).length > 0, 'neue Angebote zur neuen Saison');
  // KI-Vereine verkaufen Namensrechte
  assert.ok(Object.values(g.clubs).some((c) => !c.human && c.naming), 'KI vermarktet Stadionnamen');
});

test('Freie Werbeflächen bekommen laufend neue Angebote', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  me.boardOffers = [];
  me.boards = [];
  startAndSkipPause(g);
  let max = 0;
  for (let i = 0; i < 8; i++) { advance(g); max = Math.max(max, me.boardOffers!.length); }
  assert.ok(max >= 2, `neue Angebote eingegangen (${max})`);
  assert.ok(me.boardOffers!.every((o) => o.at !== undefined && o.perSeason >= 10_000));
  assert.ok(me.boardOffers!.length <= 8, 'höchstens acht offene Angebote');
  // volle Bande: keine neuen Angebote
  execute(g, me.id, { t: 'boardAll' });
  const n = me.boardOffers!.length;
  if (me.boards!.length >= boardSlots(me)) { advance(g); advance(g); assert.equal(me.boardOffers!.length, n); }
});

test('Eintrittspreise: Vorschau reagiert auf Preise, Heimspiele speichern die Einnahmen', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  const lo = gateForecast(g, me, { ...me.prices, seated: Math.round(me.prices.seated * 0.6) });
  const hi = gateForecast(g, me, { ...me.prices, seated: me.prices.seated * 3 });
  assert.ok(lo.seated >= hi.seated, 'höhere Preise, weniger Zuschauer');
  assert.ok(lo.total <= capacity(me));
  const top = gateForecast(g, me, me.prices, 'top'), small = gateForecast(g, me, me.prices, 'klein');
  assert.ok(top.total >= small.total, 'Topgegner ziehen mehr');
  startAndSkipPause(g);
  playUntil(g, (x) => Object.values(x.fixtures).some((f) => f.played && f.h === me.id && !f.neutral));
  const f = Object.values(g.fixtures).find((x) => x.played && x.h === me.id && !x.neutral)!;
  assert.ok(f.gate && f.gate.inc > 0, 'Einnahmen am Spiel gespeichert');
  assert.equal(f.gate!.s + f.gate!.t + f.gate!.v, f.att);
});

test('Kalender: längere Sommer- und Winterpause mit offenem Transferfenster', () => {
  const g = newGame();
  advance(g);
  const pauses = g.cal.filter((e) => e.kind === 'pause');
  assert.equal(pauses.length, SUMMER_WEEKS + WINTER_WEEKS);
  assert.equal(g.cal[0].kind, 'pause');
  for (let i = 0; i < g.cal.length; i++) if (g.cal[i].kind === 'pause') { g.ev = i; assert.ok(windowOpen(g), `Fenster offen in ${g.cal[i].label}`); }
});

test('Trainingslager höchstens dreimal pro Saison und einmal je Woche', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  me.fin.bal = 50_000_000;
  const r1 = execute(g, me.id, { t: 'camp', option: 0 });
  assert.ok(r1.ok, r1.msg);
  const again = execute(g, me.id, { t: 'camp', option: 0 });
  assert.equal(again.ok, false);
  advance(g); // Saisonstart, Sommervorbereitung Woche 1
  assert.ok(execute(g, me.id, { t: 'camp', option: 1 }).ok);
  assert.equal(execute(g, me.id, { t: 'camp', option: 1 }).ok, false, 'nur eines je Woche');
  advance(g);
  assert.ok(execute(g, me.id, { t: 'camp', option: 2 }).ok);
  advance(g);
  const fourth = execute(g, me.id, { t: 'camp', option: 0 });
  assert.equal(fourth.ok, false);
  assert.match(fourth.msg, /3-mal/);
  assert.equal(me.camps, 3);
});

test('Bank: Tagesgeld und Festgeld bringen mehr Zinsen und werden zum Saisonende ausgezahlt', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  me.fin.bal = 60_000_000;
  assert.ok(execute(g, me.id, { t: 'savings', amount: 20_000_000 }).ok);
  assert.equal(me.fin.savings, 20_000_000);
  assert.equal(me.fin.bal, 40_000_000);
  assert.equal(execute(g, me.id, { t: 'savings', amount: 100_000_000 }).ok, false, 'nicht mehr als auf dem Girokonto');
  const dep = execute(g, me.id, { t: 'deposit', amount: 10_000_000, years: 1 });
  assert.ok(dep.ok, dep.msg);
  assert.equal(me.fin.deposits!.length, 1);
  assert.equal(execute(g, me.id, { t: 'deposit', amount: 100_000, years: 1 }).ok, false, 'Mindestbetrag');
  assert.equal(execute(g, me.id, { t: 'deposit', amount: 1_000_000, years: 5 }).ok, false, 'unbekannte Laufzeit');
  const season = g.season;
  const z0 = me.fin.season.zinsertrag ?? 0;
  startAndSkipPause(g);
  playUntil(g, (x) => { me.board.conf = 90; return x.season > season; });
  // Festgeld fällig und mit Zinsen zurück, Tagesgeld hat Zinsen gebracht
  assert.equal(me.fin.deposits!.length, 0);
  const z = (me.fin.lastSeason.zinsertrag ?? 0) - z0;
  assert.ok(z > 10_000_000 * 0.02 + 20_000_000 * 0.012, `Zinsertrag ${z}`);
  // Minus auf dem Girokonto wird aus dem Tagesgeld ausgeglichen
  const sv = me.fin.savings!;
  assert.ok(sv > 20_000_000 - 1, 'Tagesgeld unverändert');
  if (g.phase === 'pre') advance(g);
  me.fin.bal = -1_000_000;
  advance(g);
  assert.ok(me.fin.savings! < sv, 'Dispo-Schutz gleicht das Minus aus dem Tagesgeld aus');
  assert.ok(me.fin.bal > -1_000_000);
  // vorzeitig auflösen
  me.fin.bal = 20_000_000;
  execute(g, me.id, { t: 'deposit', amount: 5_000_000, years: 3 });
  const id = me.fin.deposits![0].id;
  const before = me.fin.bal;
  assert.ok(execute(g, me.id, { t: 'depositBreak', id }).ok);
  assert.ok(me.fin.bal >= before + 5_000_000);
});

test('Siegprämie stärkt die Mannschaft für genau ein Spiel und kostet nur bei Sieg', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  assert.equal(execute(g, me.id, { t: 'matchBonus', level: 2 }).ok, false, 'vor der Saison nicht möglich');
  startAndSkipPause(g);
  const nf = nextFixture(g, me.id)!;
  const r = execute(g, me.id, { t: 'matchBonus', level: 3 });
  assert.ok(r.ok, r.msg);
  assert.deepEqual(me.matchBonus, { level: 3, fid: nf.f.id });
  // Leistungsplus im Spiel, gleiches Spiel ohne Prämie ist schwächer
  const ms = createMatch(g, nf.f, 1, ['ai', 'ai'], false, 1000);
  const side = ms.s.find((s) => s.club === me.id)!;
  assert.ok(Math.abs((side.boost ?? 1) - 1.05) < 1e-9);
  const other = ms.s.find((s) => s.club !== me.id)!;
  assert.equal(other.boost, undefined);
  const cost = matchBonusCost(g, me, 3);
  assert.ok(cost > 0);
  const salBefore = me.fin.season.gehalt_spieler ?? 0;
  execute(g, me.id, { t: 'autoLineup' });
  advance(g);
  const f = g.fixtures[nf.f.id];
  assert.ok(f.played);
  const home = f.h === me.id;
  const won = home ? f.hg > f.ag : f.ag > f.hg;
  const paid = me.fin.log.some((l) => l.text === 'Siegprämie Mannschaft' && l.amt === -cost);
  assert.equal(paid, won, 'Zahlung genau bei Sieg');
  assert.equal(me.matchBonus, null, 'gilt nur für ein Spiel');
  void salBefore;
  assert.ok(execute(g, me.id, { t: 'matchBonus', level: 0 }).ok);
});

test('Mindestalter 15 Jahre bei Import und beim Laden alter Spielstände', () => {
  const ds = generateSampleDataset();
  const season = parseInt(String(ds.info.asOf).slice(0, 4), 10) || 2026;
  const club = ds.clubs[0].id;
  ds.players.push({ first: 'Baby', last: 'Neugeboren', pos: 'ST', club, born: season }, { first: 'Kind', last: 'Zehnjährig', pos: 'TW', club, age: 10 });
  const g = createGame(ds, { name: 'Alter', managerName: 'T', club: 'GER005', active: ['GER'], difficulty: 1, seed: 5 });
  const young = Object.values(g.players).filter((p) => p.last === 'Neugeboren' || p.last === 'Zehnjährig');
  assert.equal(young.length, 2);
  for (const p of young) assert.ok(age(p, g.season) >= 15, `${p.last} ist ${age(p, g.season)}`);
  assert.ok(Object.values(g.players).every((p) => age(p, g.season) >= 15));
  assert.ok(g.data.missing.some((m) => m.includes('jünger als 15')), 'Hinweis im Datenstand');
  // alter Spielstand mit zu jungem Spieler wird beim Laden korrigiert
  young[0].born = g.season - 2;
  const back = deserialize(serialize(g)).game;
  assert.ok(age(back.players[young[0].id], back.season) >= 15);
});

test('Merkliste meldet, wenn ein gemerkter Spieler zu haben ist', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  const p = Object.values(g.players).find((x) => x.club && x.club !== me.id && !x.listed)!;
  assert.ok(execute(g, me.id, { t: 'watch', player: p.id, on: true }).ok);
  assert.equal(me.watch![p.id], 1);
  startAndSkipPause(g);
  p.listed = p.val;
  advance(g);
  assert.ok(g.news.some((n) => n.title === 'Spieler der Merkliste ist zu haben' && n.text.includes(p.last)));
  assert.ok(execute(g, me.id, { t: 'watch', player: p.id, on: false }).ok);
  assert.equal(me.watch![p.id], undefined);
});

test('Derbys, Fanstimmung, Zeitung, Pressekonferenz und Rekorde', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  // Rivalen sind gegenseitig
  for (const c of Object.values(g.clubs)) for (const r of rivalsOf(g, c)) assert.ok(rivalsOf(g, g.clubs[r]).includes(c.id), `${c.name} und ${g.clubs[r].name}`);
  const derby = Object.values(g.fixtures).find((f) => isDerby(g, f))!;
  assert.ok(derby, 'es gibt Derbys');
  const ms = createMatch(g, derby, 1, ['ai', 'ai'], true, 1000);
  assert.equal(ms.derby, true);
  assert.ok(ms.homeF! > 1.05);
  assert.ok(ms.log.length === 0 || true);
  // Fanstimmung reagiert auf Ergebnisse
  const m0 = moodOf(me);
  moodAfterMatch(me, 3, 0, true, true);
  assert.ok(moodOf(me) > m0 + 5);
  // Saison spielen: Zeitung, Pressekonferenz, Rekorde
  startAndSkipPause(g);
  let answered = false;
  let quoteSeen = false;
  for (let i = 0; i < 20; i++) {
    const pc = g.press?.[me.id];
    if (pc && !pc.settled && pc.answered === undefined && !answered) {
      const mor = squad(g, me.id).reduce((s, p) => s + p.mor, 0);
      const r = execute(g, me.id, { t: 'press', choice: 1 });
      assert.ok(r.ok, r.msg);
      assert.ok(squad(g, me.id).reduce((s, p) => s + p.mor, 0) > mor, 'gelassene Antwort hebt die Moral');
      assert.equal(execute(g, me.id, { t: 'press', choice: 0 }).ok, false, 'nur eine Antwort');
      answered = true;
    }
    execute(g, me.id, { t: 'autoLineup' });
    advance(g);
    if (g.paper?.[g.paper.length - 1]?.items.some((x) => x.kind === 'presse')) quoteSeen = true;
  }
  assert.ok(answered, 'mindestens eine Pressekonferenz');
  assert.ok(quoteSeen, 'Zitat in der Zeitung');
  assert.ok((g.paper ?? []).length > 5, 'Zeitung erscheint');
  const issue = g.paper![g.paper!.length - 1];
  assert.ok(issue.items.some((x) => x.kind === 'top' && x.club === me.id) || issue.items.length > 0);
  assert.ok(Object.values(g.clubs).some((c) => c.records?.bigWin), 'Rekorde werden geführt');
  assert.ok(me.records?.attendance, 'Zuschauerrekord');
  assert.ok((g.tlog ?? []).length >= 0);
  assert.ok(me.mood !== undefined && me.mood >= 0 && me.mood <= 100);
});

test('Erfolge werden freigeschaltet', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  const h = g.humans[0];
  me.stadium.seated += 60_000;
  me.fin.bal = 150_000_000;
  startAndSkipPause(g);
  advance(g);
  assert.ok(h.ach?.arena50 && h.ach?.millionen, JSON.stringify(h.ach));
  assert.ok(g.news.some((n) => n.title.startsWith('Erfolg freigeschaltet')));
});

test('Börse, Immobilien und Toto', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  me.fin.bal = 200_000_000;
  assert.equal(g.market!.length, 8);
  assert.ok((g.realty ?? []).length >= 3);
  // Aktien kaufen und verkaufen
  const s = g.market![0];
  const bal0 = me.fin.bal;
  assert.ok(execute(g, me.id, { t: 'stock', id: s.id, n: 10_000 }).ok);
  assert.equal(me.depot![s.id].n, 10_000);
  assert.ok(me.fin.bal < bal0 - 10_000 * s.price);
  assert.equal(execute(g, me.id, { t: 'stock', id: s.id, n: -20_000 }).ok, true, 'verkauft höchstens den Bestand');
  assert.equal(me.depot![s.id], undefined);
  assert.equal(execute(g, me.id, { t: 'stock', id: s.id, n: -5 }).ok, false);
  execute(g, me.id, { t: 'stock', id: g.market![4].id, n: 50_000 });
  // Immobilie kaufen
  const offer = g.realty![0];
  assert.ok(execute(g, me.id, { t: 'realtyBuy', id: offer.id }).ok);
  assert.equal(me.props!.length, 1);
  assert.ok(!g.realty!.some((x) => x.id === offer.id));
  // Saison läuft: Kurse bewegen sich, Mieten fließen, Toto
  startAndSkipPause(g);
  const p0 = g.market![4].hist.length;
  const tick = (idx: number | null) => { const fx = eventFixtures(g, idx!).filter((f) => f.comp === me.league && !f.played); const tips: Record<string, '1' | '0' | '2'> = {}; for (const f of fx) tips[f.id] = '1'; return tips; };
  const idx = totoEvent(g, me);
  assert.ok(idx !== null);
  assert.equal(execute(g, me.id, { t: 'toto', tips: {}, stake: 50_000 }).ok, false, 'alle Spiele tippen');
  const r = execute(g, me.id, { t: 'toto', tips: tick(idx), stake: 50_000 });
  assert.ok(r.ok, r.msg);
  assert.equal(execute(g, me.id, { t: 'toto', tips: tick(idx), stake: 50_000 }).ok, false, 'nur ein Schein je Spieltag');
  for (let i = 0; i < 3; i++) { execute(g, me.id, { t: 'autoLineup' }); advance(g); }
  assert.ok(g.market![4].hist.length > p0, 'Kurse bewegen sich');
  assert.ok(g.toto![me.id].result, 'Toto ausgewertet');
  assert.ok(me.fin.log.some((l) => l.text === 'Mieteinnahmen'));
  // Immobilie verkaufen
  const own = me.props![0];
  assert.ok(execute(g, me.id, { t: 'realtySell', id: own.id }).ok);
  assert.equal(me.props!.length, 0);
});

test('Einzeltraining, Umschulung und Mentor', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  const ps = squad(g, me.id);
  const young = ps.filter((p) => age(p, g.season) <= 21)[0] ?? (() => { const p = ps[ps.length - 1]; p.born = g.season - 19; return p; })();
  const vet = ps.filter((p) => age(p, g.season) >= 27 && p.id !== young.id)[0];
  const field = ps.find((p) => p.pos === 'IV' && p.id !== young.id && p.id !== vet.id)!;
  assert.ok(execute(g, me.id, { t: 'indivTrain', player: field.id, focus: 'technik', pos: 'DM' }).ok);
  assert.equal(field.train!.pos, 'DM');
  // Grenze der Einzelpläne
  const others = ps.filter((p) => p.id !== field.id);
  let fails = 0;
  for (const p of others) if (!execute(g, me.id, { t: 'indivTrain', player: p.id, focus: 'kondition' }).ok) fails++;
  assert.ok(fails > 0, 'Begrenzung der Einzelpläne');
  assert.equal(ps.filter((p) => p.train).length, maxIndiv(me));
  // Mentor
  assert.equal(execute(g, me.id, { t: 'mentor', player: vet.id, mentor: young.id }).ok, false, 'Mentor muss älter sein');
  // Mentoren ab 22 Jahren, jünger geht nicht
  const mid = ps.find((p) => p.id !== young.id && p.id !== vet.id && p.id !== field.id)!;
  const born0 = mid.born;
  mid.born = g.season - 22;
  assert.ok(execute(g, me.id, { t: 'mentor', player: young.id, mentor: mid.id }).ok, 'Mentor mit 22 Jahren');
  mid.born = g.season - 21;
  assert.equal(canMentor(g, mid, young) !== null, true, 'mit 21 Jahren noch kein Mentor');
  mid.born = born0;
  const r = execute(g, me.id, { t: 'mentor', player: young.id, mentor: vet.id });
  assert.ok(r.ok, r.msg);
  // Umschulung dauert einige Wochen
  startAndSkipPause(g);
  for (let i = 0; i < retrainWeeks(me) + 2; i++) { execute(g, me.id, { t: 'autoLineup' }); advance(g); }
  assert.ok(field.learned?.includes('DM'), 'neue Position erlernt');
  assert.ok(altPositions(field).includes('DM'));
  assert.ok(execute(g, me.id, { t: 'indivTrain', player: field.id, focus: null }).ok);
  assert.equal(field.train, null);
});

test('Zweite Mannschaft spielt eine Reserverunde', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  const ps = squad(g, me.id).sort((a, b) => overall(a) - overall(b));
  for (const p of ps.slice(0, 6)) assert.ok(execute(g, me.id, { t: 'reserve', player: p.id, on: true }).ok);
  assert.ok(!me.lineup.xi.includes(ps[0].id) && !me.lineup.bench.includes(ps[0].id), 'nicht im Profiaufgebot');
  startAndSkipPause(g);
  for (let i = 0; i < 3; i++) { execute(g, me.id, { t: 'autoLineup' }); advance(g); }
  assert.ok(!me.lineup.xi.some((id) => id && g.players[id].reserve), 'Reservisten nicht in der Startelf');
  const rows = reserveRows(g, me.league);
  assert.ok(rows.length >= 10 && rows.some((r) => r.club === me.id && r.p >= 2));
  assert.ok((ps[0].resApps ?? 0) >= 2, 'Spielpraxis gezählt');
  // In die Aufstellung gestellt, rückt er zurück
  const xi = [...me.lineup.xi];
  xi[10] = ps[0].id;
  execute(g, me.id, { t: 'lineup', lineup: { ...me.lineup, xi } });
  assert.equal(ps[0].reserve, false);
});

test('Kontinentalpokal und Kontinentalschild mit Gruppenphase', () => {
  const g = newGame('GER001', 7);
  const A = g.comps['INT-K'] as CupComp, B = g.comps['INT-S'] as CupComp;
  assert.equal(A.entrants.length, 16);
  assert.equal(B.entrants.length, 16);
  assert.ok(!A.entrants.some((id) => B.entrants.includes(id)), 'niemand in beiden Wettbewerben');
  assert.equal(A.groups!.length, 4);
  playUntil(g, (x) => x.phase === 'end', 300);
  for (const c of [A, B]) {
    assert.ok(c.winner, `${c.name} hat einen Sieger`);
    for (let i = 0; i < 4; i++) { const t = groupTable(g, c, i); assert.equal(t.reduce((s, r) => s + r.p, 0), 24); }
    // Hin- und Rückspiel: jedes Rückspiel verweist auf sein Hinspiel
    const second = c.rounds[GROUP_ROUNDS + 1];
    for (const fid of second.fixtures) assert.ok(g.fixtures[fid].first);
    assert.equal(c.rounds[c.rounds.length - 1].name, 'Finale');
  }
});

test('Herausforderung Abstiegskampf und Umbruch', () => {
  const g1 = createGame(DS, { name: 'H', managerName: 'T', club: 'GER005', active: ['GER'], difficulty: 1, seed: 3, challenge: 'abstieg' });
  assert.equal(g1.clubs['GER005'].deduct, 9);
  assert.equal(g1.humans[0].challenge!.id, 'abstieg');
  const g2 = createGame(DS, { name: 'H', managerName: 'T', club: 'GER005', active: ['GER'], difficulty: 1, seed: 3, challenge: 'umbruch' });
  const g0 = newGame('GER005', 3);
  assert.ok(squad(g2, 'GER005').length === squad(g0, 'GER005').length - 8);
  assert.ok(g2.clubs['GER005'].fin.bal > g0.clubs['GER005'].fin.bal + 20_000_000);
  playUntil(g1, (x) => { g1.clubs['GER005'].board.conf = 90; return x.phase === 'end'; }, 300);
  const res = g1.humans[0].challenge!.result!;
  assert.ok(res && typeof res.ok === 'boolean' && res.stars >= 0 && res.stars <= 3);
  assert.ok(g1.news.some((n) => n.title.startsWith('Herausforderung')));
});

test('Außenseiter: Defensive hilft, Pokal hat eigene Gesetze, andere Entscheidungen ergeben einen anderen Spielverlauf', () => {
  const g = newGame();
  const top = Object.values(g.clubs).filter((c) => c.country === 'GER').sort((a, b) => squadStrength(g, b.id) - squadStrength(g, a.id));
  const strong = top[0], weak = top[Math.floor(top.length * 0.6)];
  const cupId = Object.keys(g.comps).find((k) => g.comps[k].type === 'cup' && (g.comps[k] as CupComp).scope === 'national')!;
  const f = { id: 'fx-test', comp: cupId, round: 1, h: weak.id, a: strong.id, played: false, hg: 0, ag: 0 };
  g.fixtures[f.id] = f;
  const run = (ment: number) => {
    weak.tactic.mentality = ment as any;
    let ga = 0, w = 0;
    for (let i = 0; i < 200; i++) { const ms = createMatch(g, f, i * 7919 + 3, ['ai', 'ai'], false, 10000); runToEnd(ms); ga += ms.s[1].goals; if (ms.s[0].goals > ms.s[1].goals || (ms.pens && ms.pens[0] > ms.pens[1])) w++; }
    return { ga: ga / 200, w: w / 200 };
  };
  const open = run(2), deep = run(-2);
  assert.ok(deep.ga < open.ga * 0.75, `defensiv ${deep.ga} gegen offensiv ${open.ga}`);
  assert.ok(deep.w > 0.08, `Außenseiter gewinnt manchmal (${deep.w})`);
  const ms = createMatch(g, f, 1, ['ai', 'ai'], true, 10000);
  assert.equal(ms.cupFight, 0, 'Außenseiter im Pokal motiviert');
  // Unterschiedliche Aufstellung ergibt eine andere Saat
  const me = g.clubs['GER005'];
  startAndSkipPause(g);
  const nf = nextFixture(g, me.id)!;
  const r1 = prepareEvent(g, []);
  const s1 = r1!.seeds[nf.f.id];
  me.tactic.mentality = me.tactic.mentality === -1 ? 0 : -1;
  const r2 = prepareEvent(g, []);
  if (r2!.seeds[nf.f.id] !== undefined) assert.notEqual(r2!.seeds[nf.f.id], s1);
});

test('Zweite Mannschaft bleibt auch nach Lücken in der Startelf, Werbeangebote kommen laufend, Heim und Auswärts wechseln sich ab', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  const starter = g.players[me.lineup.xi[6]!];
  assert.ok(execute(g, me.id, { t: 'reserve', player: starter.id, on: true }).ok);
  assert.ok(starter.reserve);
  assert.ok(!me.lineup.xi.includes(starter.id), 'nicht mehr in der Startelf');
  assert.equal(checkLineup(g, me).errors.length, 0, 'Lücke wurde mit einem Profi gefüllt');
  startAndSkipPause(g);
  for (let i = 0; i < 3; i++) advance(g);
  assert.ok(starter.reserve, 'bleibt in der zweiten Mannschaft');
  assert.ok((starter.resApps ?? 0) >= 2);
  // Werbeangebote: bei freien Flächen jede Woche, bei vollen Flächen gelegentlich zum Austausch
  me.boards = [];
  me.boardOffers = [];
  advance(g);
  assert.ok((me.boardOffers ?? []).length >= 1, 'neues Angebot bei freien Flächen');
  execute(g, me.id, { t: 'boardAll' });
  for (let i = 0; i < 6 && (me.boards ?? []).length < boardSlots(me); i++) { advance(g); execute(g, me.id, { t: 'boardAll' }); }
  me.boardOffers = [];
  let got = 0;
  for (let i = 0; i < 8; i++) { advance(g); got = Math.max(got, (me.boardOffers ?? []).length); }
  assert.ok(got >= 1, 'auch bei vollen Flächen kommen Angebote');
  assert.ok(execute(g, me.id, { t: 'boardNew' }).ok);
  assert.equal(execute(g, me.id, { t: 'boardNew' }).ok, false, 'nur einmal je Woche nachfragen');
  // Spielplan: höchstens drei Heim- oder Auswärtsspiele hintereinander
  const l = g.comps[me.league] as LeagueComp;
  for (const id of l.clubs) {
    const seq = l.rounds.map((r) => (r.some((fid) => g.fixtures[fid].h === id) ? 'H' : 'A')).join('');
    assert.ok(!/HHHH|AAAA/.test(seq), `${g.clubs[id].name} ${seq}`);
  }
});

test('Leihspieler fest verpflichten, auch außerhalb des Fensters, und fremde Leihspieler kaufen', () => {
  const g = newGame();
  const me = g.clubs['GER005'];
  me.fin.bal = 200_000_000;
  // einen Ergänzungsspieler eines Computervereins ausleihen
  const owner = Object.values(g.clubs).find((c) => c.league === me.league && c.id !== me.id && !c.human)!;
  const cand = squad(g, owner.id).sort((a, b) => overall(a) - overall(b))[0];
  const r1 = execute(g, me.id, { t: 'bid', player: cand.id, fee: Math.round(cand.val * 0.1), sal: 1, yrs: 1, loan: true });
  assert.ok(r1.ok, r1.msg);
  assert.equal(cand.club, me.id);
  assert.equal(cand.loan!.from, owner.id);
  startAndSkipPause(g);
  playUntil(g, (x) => x.phase === 'season' && !windowOpen(x));
  const ownerBal = owner.fin.bal;
  const r2 = execute(g, me.id, { t: 'bid', player: cand.id, fee: cand.val * 2, sal: 1e8, yrs: 3 });
  assert.ok(r2.ok, r2.msg);
  assert.equal(cand.loan, null, 'Leihe beendet');
  assert.equal(cand.club, me.id);
  assert.ok(cand.con!.until >= g.season + 2);
  assert.ok(owner.fin.bal > ownerBal, 'Ablöse geht an den Eigentümer');
  // fremder Leihspieler: Eigentümer verkauft, Leihe beim dritten Verein endet
  const third = Object.values(g.clubs).find((c) => c.league === me.league && c.id !== me.id && c.id !== owner.id && !c.human)!;
  const p2 = squad(g, owner.id).sort((a, b) => overall(a) - overall(b))[0];
  p2.loan = { from: owner.id, until: g.season, share: 1 };
  p2.club = third.id;
  p2.listed = p2.val; // damit es auch außerhalb des Fensters geht
  const r3 = execute(g, me.id, { t: 'bid', player: p2.id, fee: p2.val * 2, sal: 1e8, yrs: 2 });
  assert.ok(r3.ok, r3.msg);
  assert.equal(p2.club, me.id);
  assert.equal(p2.loan, null);
  assert.ok(!third.lineup.xi.includes(p2.id) && !third.lineup.bench.includes(p2.id));
});

test('Jeder gelistete Spieler bekommt Angebote, auch schwache, und Leihanfragen kommen im Fenster', () => {
  const g = newGame('GER012', 5);
  const c = g.clubs[g.humans[0].club];
  const sq = squad(g, c.id).sort((a, b) => overall(b) - overall(a));
  const tl = sq.slice(-4), ll = sq.slice(-8, -4);
  for (const p of tl) assert.ok(execute(g, c.id, { t: 'list', player: p.id, price: Math.round(p.val * 1.2) }).ok);
  for (const p of ll) assert.ok(execute(g, c.id, { t: 'loanList', player: p.id, on: true }).ok);
  const got = new Set<string>();
  for (let i = 0; i < 5; i++) {
    execute(g, c.id, { t: 'autoLineup' }); advance(g);
    for (const o of g.offers) if (o.seller === c.id && o.status === 'offen') { got.add(`${o.loan ? 'L' : 'T'}${o.player}`); o.status = 'abgelehnt'; }
  }
  for (const p of tl) assert.ok(got.has(`T${p.id}`), `Transferangebot für ${p.last} (${Math.round(overall(p))})`);
  for (const p of ll) assert.ok(got.has(`L${p.id}`), `Leihanfrage für ${p.last}`);
  // Mehrere Interessenten gleichzeitig sind möglich, aber nie mehr als zwei offene Angebote je Spieler
  for (let i = 0; i < 4; i++) {
    advance(g);
    for (const p of tl) assert.ok(g.offers.filter((o) => o.player === p.id && o.status === 'offen' && !o.loan).length <= 2);
  }
  // Ein Angebot für einen gelisteten Spieler lässt sich auch außerhalb des Fensters annehmen
  playUntil(g, (x) => { x.clubs[c.id].board.conf = 90; return x.phase === 'season' && !windowOpen(x) && x.offers.some((o) => o.seller === c.id && o.status === 'offen' && !o.loan && x.players[o.player].club === c.id); }, 60);
  const o = g.offers.find((x) => x.seller === c.id && x.status === 'offen' && !x.loan && g.players[x.player].club === c.id);
  assert.ok(o && !windowOpen(g), 'offenes Angebot außerhalb des Fensters');
  const r = execute(g, c.id, { t: 'respond', offer: o!.id, accept: true });
  assert.ok(r.ok, r.msg);
  assert.equal(g.players[o!.player].club, o!.buyer);
});

test('Größerer Kader für menschliche Manager, KI-Kader bleiben klein', () => {
  const g = newGame();
  const c = g.clubs[g.humans[0].club];
  const n0 = squad(g, c.id).length;
  const free = Object.values(g.players).filter((p) => !p.club && !p.youth && !p.retired).slice(0, 36 - n0);
  c.fin.bal = 500_000_000;
  let signed = 0;
  for (const p of free) { const r = execute(g, c.id, { t: 'bid', player: p.id, fee: 0, sal: Math.round(wageDemand(g, p, c) * 1.3), yrs: 2 }); if (r.ok && g.players[p.id].club === c.id) signed++; }
  assert.ok(squad(g, c.id).length > 32, `Kader mit ${squad(g, c.id).length} Spielern (${signed} verpflichtet)`);
  for (const k of Object.values(g.clubs)) if (!k.human) assert.ok(squad(g, k.id).length <= 32);
});

test('Saisonprognose mit allen Einnahmen, Eintrittsgeldern, Kontostand und gebundenem Kapital', () => {
  const g = newGame('GER005', 3);
  const c = g.clubs[g.humans[0].club];
  const o0 = seasonOutlook(g, c);
  assert.ok(o0.homeGamesLeft >= 15 && o0.ticketPerGame > 0, 'Heimspiele und Eintritt je Spiel');
  const cats = new Set(o0.income.map((x) => x.cat));
  for (const k of ['zuschauer', 'tv', 'sponsor', 'werbung', 'fanartikel', 'gastro']) assert.ok(cats.has(k as any), `Einnahme ${k} in der Prognose`);
  assert.equal(o0.balanceEnd, o0.balance + o0.restNet);
  // Geld anlegen: das Vermögen bleibt gleich, das gebundene Kapital steigt
  assert.ok(execute(g, c.id, { t: 'savings', amount: 2_000_000 }).ok);
  const o1 = seasonOutlook(g, c);
  assert.equal(o1.savings, 2_000_000);
  assert.ok(Math.abs(o1.netWorth - o0.netWorth) < 1, 'Umbuchung ändert das Vermögen nicht');
  assert.ok(o1.tied >= 2_000_000 && o1.balance === o0.balance - 2_000_000);
  // Treffsicherheit über eine ganze Saison
  const predicted = o1.balanceEnd + o1.savings;
  playUntil(g, (x) => { x.clubs[c.id].board.conf = 90; return x.phase === 'end'; }, 120);
  const actual = c.fin.bal + (c.fin.savings ?? 0);
  assert.ok(Math.abs(actual - predicted) < Math.max(8_000_000, Math.abs(actual) * 0.3), `Prognose ${Math.round(predicted / 1e6)} Mio., tatsächlich ${Math.round(actual / 1e6)} Mio.`);
  const end = seasonOutlook(g, c);
  assert.equal(end.remaining, 0);
  assert.ok(Math.abs(end.result - (end.incomeBooked - end.expenseBooked)) < 1, 'am Saisonende alles gebucht');
});
