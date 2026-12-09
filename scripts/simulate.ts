// Langzeitsimulation zur Plausibilitätsprüfung: node --import tsx scripts/simulate.ts [Saisons]
import { generateSampleDataset, createGame, advance, execute, table, leagues, overall, age, squad, fmtMoney, blockers, type Game } from '../src/engine';

const seasons = Number(process.argv[2] ?? 3);
const ds = generateSampleDataset();
const t0 = Date.now();
const g: Game = createGame(ds, { name: 'Test', managerName: 'Tester', club: 'GER001', active: ['GER'], difficulty: 1, seed: 42 });
console.log(`Welt erstellt in ${Date.now() - t0} ms: ${Object.keys(g.clubs).length} Vereine, ${Object.keys(g.players).length} Spieler, ${g.cal.length} Termine`);
const human = g.humans[0];

function stats(g: Game) {
  let n = 0, goals = 0, hw = 0, d = 0, aw = 0;
  for (const f of Object.values(g.fixtures)) {
    if (!f.played || g.comps[f.comp].type !== 'league') continue;
    n++; goals += f.hg + f.ag;
    if (f.hg > f.ag) hw++; else if (f.hg === f.ag) d++; else aw++;
  }
  return { n, gpg: (goals / n).toFixed(2), home: ((hw / n) * 100).toFixed(1), draw: ((d / n) * 100).toFixed(1), away: ((aw / n) * 100).toFixed(1) };
}

for (let s = 0; s < seasons; s++) {
  const ts = Date.now();
  let steps = 0;
  while (true) {
    if (human.sacked) { execute(g, human.club, { t: 'job', club: human.sacked.offers[0] ?? null }); if (human.sacked) break; }
    if (g.phase === 'pre') { const c = g.clubs[human.club]; if (!c.sponsor) execute(g, c.id, { t: 'sponsor', index: 0 }); for (const y of [...c.youthIntake]) execute(g, c.id, { t: 'youth', player: y, accept: true }); }
    if (g.phase === 'season' || g.phase === 'pre') {
      // einfache Ersatz-KI für den menschlichen Verein im Test: Lücken mit vereinslosen Spielern füllen
      const c = g.clubs[human.club];
      for (let i = 0; i < 6 && squad(g, c.id).length < 20; i++) {
        const fa = Object.values(g.players).filter((p) => !p.club && !p.youth).sort((a, b) => overall(b) - overall(a))[0];
        if (!fa) break;
        execute(g, c.id, { t: 'bid', player: fa.id, fee: 0, sal: 5_000_000, yrs: 2 });
      }
    }
    if (g.phase === 'season' && g.ev === g.cal.length - 4) {
      for (const p of squad(g, human.club)) if (p.con && p.con.until <= g.season && !p.loan) execute(g, human.club, { t: 'renew', player: p.id, sal: p.con.sal * 3, yrs: 2 });
    }
    if (g.phase === 'season') {
      execute(g, human.club, { t: 'autoLineup' });
      const b = blockers(g, human.club);
      if (b.length) { console.log('Blocker', b); break; }
    }
    const phase = g.phase;
    advance(g);
    steps++;
    if (phase === 'season' && g.phase === 'end') break;
  }
  const st = stats(g);
  console.log(`\n=== Saison ${g.season} (${steps} Schritte, ${Date.now() - ts} ms) ===`);
  console.log(`Ligaspiele ${st.n}, Tore/Spiel ${st.gpg}, Heimsiege ${st.home} %, Remis ${st.draw} %, Auswärtssiege ${st.away} %`);
  for (const l of leagues(g)) {
    const t = table(g, l.id);
    console.log(`${l.name.padEnd(18)} Meister ${g.clubs[t[0].club].name.padEnd(24)} ${t[0].pts} P | Letzter ${t[t.length - 1].pts} P`);
  }
  const ger1 = leagues(g).find((l) => l.id === 'GER-1')!;
  const t = table(g, 'GER-1');
  console.log('Tabelle 1. Liga GER (Top 5 und Ende):');
  for (const r of [...t.slice(0, 5), ...t.slice(-3)]) {
    const c = g.clubs[r.club];
    console.log(`  ${String(t.indexOf(r) + 1).padStart(2)}. ${c.name.padEnd(26)} ${String(r.pts).padStart(3)} P ${r.gf}:${r.ga}  Rep ${c.rep}  Konto ${fmtMoney(c.fin.bal)}  Kader ${squad(g, c.id).length}`);
  }
  void ger1;
  const all = Object.values(g.players).filter((p) => p.club);
  const avgAge = all.reduce((s, p) => s + age(p, g.season), 0) / all.length;
  const avgOvr = all.reduce((s, p) => s + overall(p), 0) / all.length;
  const bals = Object.values(g.clubs).map((c) => c.fin.bal).sort((a, b) => a - b);
  const sq = Object.values(g.clubs).map((c) => squad(g, c.id).length);
  console.log(`Spieler im Verein ${all.length}, Durchschnittsalter ${avgAge.toFixed(1)}, Durchschnittsstärke ${avgOvr.toFixed(1)}, vereinslos ${Object.values(g.players).filter((p) => !p.club).length}`);
  console.log(`Kontostände min ${fmtMoney(bals[0])}, Median ${fmtMoney(bals[Math.floor(bals.length / 2)])}, max ${fmtMoney(bals[bals.length - 1])}`);
  console.log(`Kadergrößen min ${Math.min(...sq)}, max ${Math.max(...sq)}`);
  const hc = g.clubs[human.club];
  console.log(`Mensch: ${hc.name}, Konto ${fmtMoney(hc.fin.bal)}, Vertrauen ${Math.round(hc.board.conf)}`);
  for (const l of g.review?.lines ?? []) console.log('  > ' + l);
  // nächste Saison
  advance(g);
}
console.log(`\nGesamtzeit ${Date.now() - t0} ms, Spielstandgröße ${(JSON.stringify(g).length / 1024 / 1024).toFixed(2)} MB`);
