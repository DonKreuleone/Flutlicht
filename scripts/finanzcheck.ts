// Finanzprüfung über mehrere Saisons: Insolvenzen, Auflagen und Einnahmen je Spielklasse.
// Aufruf: node --import tsx scripts/finanzcheck.ts [Saisons] [Länder z. B. GER,ENG]
import { budgetForecast, salariesTotal, age, generateSampleDataset, createGame, advance, execute, squad, overall, tierOf, leagues, loanLimit, fmtMoney, INCOME_CATS, EXPENSE_CATS, type Game, type FinCat } from '../src/engine';

const seasons = Number(process.argv[2] ?? 5);
const active = (process.argv[3] ?? 'GER').split(',');
const g: Game = createGame(generateSampleDataset(), { name: 'Finanz', managerName: 'Test', club: 'GER010', active, difficulty: 1, seed: 99 });
const human = g.humans[0];
let insTotal = 0, aufTotal = 0;
for (let s = 0; s < seasons; s++) {
  const newsStart = g.newsId;
  while (true) {
    g.clubs[human.club].board.conf = 100;
    if (g.phase === 'pre') { const c = g.clubs[human.club]; if (!c.sponsor) execute(g, c.id, { t: 'sponsor', index: 0 }); }
    if (g.phase === 'season') {
      const c = g.clubs[human.club];
      for (let i = 0; i < 4 && squad(g, c.id).length < 20; i++) {
        const fa = Object.values(g.players).filter((p) => !p.club && !p.youth).sort((a, b) => overall(b) - overall(a))[0];
        if (!fa) break;
        execute(g, c.id, { t: 'bid', player: fa.id, fee: 0, sal: Math.round(fa.val * 0.25 + 100_000), yrs: 2 });
      }
      execute(g, human.club, { t: 'autoLineup' });
    }
    const ph = g.phase;
    advance(g);
    if (ph === 'end' && g.phase === 'pre') break;
  }
  // Nach dem Saisonwechsel: lastSeason enthält die abgelaufene Saison, Insolvenzen stehen in den Nachrichten
  const ins = g.news.filter((n) => n.id > newsStart && n.title.startsWith('Insolvenz bei')).length;
  const auf = Object.values(g.clubs).filter((c) => c.deduct === 6).length;
  const insAll = Object.values(g.clubs).filter((c) => c.deduct === 9).length;
  insTotal += insAll; aufTotal += auf;
  console.log(`\n=== nach Saison ${g.season - 1}: Insolvenzen ${insAll} (Meldungen ${ins}), Auflagen ${auf} ===`);
  if (process.env.DETAIL) for (const c of Object.values(g.clubs)) {
    const fc = budgetForecast(g, c);
    if (c.human || fc.wages < fc.income * 0.85) continue;
    const sq = squad(g, c.id);
    const top = [...sq].sort((a, b) => (b.con?.sal ?? 0) - (a.con?.sal ?? 0)).slice(0, 4).map((p) => `${overall(p)}/${age(p, g.season)}J ${fmtMoney(p.con?.sal ?? 0)} bis ${p.con?.until}${p.loan ? ' Leihe' : ''}`).join(', ');
    console.log(`  TEUER ${c.name} (${c.league}) Prognose Einn ${fmtMoney(fc.income)} Gehälter ${fmtMoney(fc.wages)} Kader ${sq.length} Konto ${fmtMoney(c.fin.bal)} | ${top}`);
  }
  for (const c of Object.values(g.clubs).filter((c) => c.deduct)) {
    const ls = c.fin.lastSeason;
    const inc = INCOME_CATS.reduce((s, x) => s + (ls[x] ?? 0), 0);
    console.log(`  PLEITE ${c.name} (${c.league}${c.human ? ', Mensch' : ''}) Einn ${fmtMoney(inc)} Gehalt ${fmtMoney(ls.gehalt_spieler ?? 0)} Bau ${fmtMoney(ls.bau ?? 0)} Transfer aus ${fmtMoney(ls.transfer_aus ?? 0)} ein ${fmtMoney(ls.transfer_ein ?? 0)} Zinsen ${fmtMoney(ls.zinsen ?? 0)}`);
  }
  const byTier: Record<string, { n: number; inc: Partial<Record<FinCat, number>>; exp: Partial<Record<FinCat, number>>; neg: number; bal: number[] }> = {};
  for (const c of Object.values(g.clubs)) {
    const l = g.comps[c.league] as any;
    const key = `${l.country}-${l.tier}`;
    const b = (byTier[key] ??= { n: 0, inc: {}, exp: {}, neg: 0, bal: [] });
    b.n++;
    for (const k of INCOME_CATS) b.inc[k] = (b.inc[k] ?? 0) + (c.fin.lastSeason[k] ?? 0);
    for (const k of EXPENSE_CATS) b.exp[k] = (b.exp[k] ?? 0) + (c.fin.lastSeason[k] ?? 0);
    if (c.fin.bal < -loanLimit(c)) b.neg++;
    b.bal.push(c.fin.bal);
  }
  for (const [k, b] of Object.entries(byTier).sort()) {
    const avg = (v?: number) => fmtMoney((v ?? 0) / b.n);
    const ti = INCOME_CATS.reduce((s, x) => s + (b.inc[x] ?? 0), 0) / b.n;
    const te = EXPENSE_CATS.reduce((s, x) => s + (b.exp[x] ?? 0), 0) / b.n;
    b.bal.sort((x, y) => x - y);
    console.log(`${k.padEnd(6)} n=${String(b.n).padStart(2)} Einn ${fmtMoney(ti).padStart(12)} Ausg ${fmtMoney(te).padStart(12)} | Zusch ${avg(b.inc.zuschauer)} TV ${avg(b.inc.tv)} Spons ${avg(b.inc.sponsor)} Fan ${avg(b.inc.fanartikel)} Gastro ${avg(b.inc.gastro)} Präm ${avg(b.inc.praemien)} | Gehalt ${avg(b.exp.gehalt_spieler)} Stab ${avg(b.exp.gehalt_stab)} Unterh ${avg(b.exp.unterhalt)} Zins ${avg(b.exp.zinsen)} | min ${fmtMoney(b.bal[0])} Median ${fmtMoney(b.bal[Math.floor(b.n / 2)])} überschuldet ${b.neg}`);
  }
}
console.log(`\nSumme über ${seasons} Saisons: Insolvenzen ${insTotal}, Auflagen ${aufTotal}`);
