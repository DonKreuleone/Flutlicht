// Finanzen (Abrechnung, Bank, Ticketpreise, Sponsor) und Stadionausbau.
import React, { useState } from 'react';
import { useApp, act, myClub, askText } from '../store';
import { Card, Btn, Notice, Money, Tabs, KPI, MoneyInput, Bar } from '../ui';
import { Icon } from '../icons';
import { StadiumView } from './stadiumview';
import { StockPanel, RealtyPanel, TotoPanel } from './invest';
import { INCOME_CATS, EXPENSE_CATS, CAT_NAMES, loanLimit, fmtMoney, refPrices, capacity, BUILDS, ROAD_NAMES, budgetForecast, seasonOutlook, salariesTotal, staffTotal, upkeep, boardSlots, buildLabel, tipCost, MAX_TIPS, gateForecast, bankAssets, depositInterest, GIRO_RATE, SAVINGS_RATE, DEPOSIT_TERMS, DEPOSIT_MIN, MAX_DEPOSITS, type BuildKind, type FinCat, type Club, type Fixture, type LeagueComp } from '../../engine';

function Ledger({ data, title }: { data: Partial<Record<FinCat, number>>; title: string }) {
  const inc = INCOME_CATS.map((c) => [c, data[c] ?? 0] as const);
  const exp = EXPENSE_CATS.map((c) => [c, data[c] ?? 0] as const);
  const ti = inc.reduce((s, [, v]) => s + v, 0);
  const te = exp.reduce((s, [, v]) => s + v, 0);
  return (
    <Card title={title} icon="finance" flush>
      <table className="tbl">
        <tbody>
          <tr><td colSpan={2}><b>Einnahmen</b></td></tr>
          {inc.filter(([, v]) => v).map(([c, v]) => <tr key={c}><td>{CAT_NAMES[c]}</td><td className="r"><Money v={v} /></td></tr>)}
          <tr><td><b>Summe Einnahmen</b></td><td className="r"><b><Money v={ti} /></b></td></tr>
          <tr><td colSpan={2}><b>Ausgaben</b></td></tr>
          {exp.filter(([, v]) => v).map(([c, v]) => <tr key={c}><td>{CAT_NAMES[c]}</td><td className="r"><Money v={v} /></td></tr>)}
          <tr><td><b>Summe Ausgaben</b></td><td className="r"><b><Money v={te} /></b></td></tr>
          <tr className="me"><td>Ergebnis</td><td className="r"><Money v={ti + te} signed /></td></tr>
        </tbody>
      </table>
    </Card>
  );
}

export function FinanceScreen() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const [tab, setTab] = useState<string>(a.params.tab ?? 'uebersicht');
  const [loanAmt, setLoanAmt] = useState(1_000_000);
  const fc = budgetForecast(g, club);
  void fc;
  const o = seasonOutlook(g, club);
  return (
    <div className="stack">
      <h1 style={{ margin: 0 }}>Finanzen</h1>
      <Tabs tabs={[['uebersicht', 'Übersicht'], ['saison', 'Abrechnung'], ['buchungen', 'Buchungen'], ['bank', 'Bank'], ['boerse', 'Börse'], ['immobilien', 'Immobilien'], ['toto', 'Toto'], ['tickets', 'Eintrittspreise'], ['sponsor', 'Sponsoren', (club.sponsor ? 0 : 1) + ((club.boardOffers ?? []).length && (club.boards ?? []).length < boardSlots(club) ? 1 : 0) + (!club.naming && (club.namingOffers ?? []).length ? 1 : 0)]]} value={tab} onChange={setTab} />
      {tab === 'uebersicht' && (
        <div className="stack">
          <Card className="hero">
            <div className="grid3 kpi4">
              <KPI v={<Money v={club.fin.bal} />} l="Kontostand" />
              <KPI v={`${o.result >= 0 ? '+' : ''}${fmtMoney(o.result)}`} l="Erwartetes Saisonergebnis" />
              <KPI v={<Money v={o.balanceEnd} />} l="Kontostand zum Saisonende (Prognose)" />
              <KPI v={<Money v={o.tied} />} l="Gebunden in Geldanlagen" />
            </div>
          </Card>
          <Card title="Saisonprognose" icon="stats" flush testid="season-outlook">
            <table className="tbl outlook"><thead><tr><th>Posten</th><th className="r">Gebucht</th><th className="r">Prognose Rest</th><th className="r">Saison gesamt</th></tr></thead>
              <tbody>
                <tr className="ol-head"><td colSpan={4}>Einnahmen</td></tr>
                {o.income.map((x) => (
                  <tr key={'i' + x.cat}><td>{x.label}{x.note && <div className="muted small">{x.note}</div>}</td><td className="r"><Money v={x.booked} /></td><td className="r"><Money v={x.rest} /></td><td className="r"><Money v={x.booked + x.rest} /></td></tr>
                ))}
                <tr className="ol-sum"><td>Summe Einnahmen</td><td className="r"><Money v={o.incomeBooked} /></td><td className="r"><Money v={o.incomeRest} /></td><td className="r"><Money v={o.incomeBooked + o.incomeRest} /></td></tr>
                <tr className="ol-head"><td colSpan={4}>Ausgaben</td></tr>
                {o.expense.map((x) => (
                  <tr key={'e' + x.cat}><td>{x.label}</td><td className="r"><Money v={-x.booked} /></td><td className="r"><Money v={-x.rest} /></td><td className="r"><Money v={-(x.booked + x.rest)} /></td></tr>
                ))}
                <tr className="ol-sum"><td>Summe Ausgaben</td><td className="r"><Money v={-o.expenseBooked} /></td><td className="r"><Money v={-o.expenseRest} /></td><td className="r"><Money v={-(o.expenseBooked + o.expenseRest)} /></td></tr>
                <tr className="me"><td><b>Ergebnis</b></td><td className="r"><Money v={o.incomeBooked - o.expenseBooked} signed /></td><td className="r"><Money v={o.restNet} signed /></td><td className="r" data-testid="outlook-result"><b><Money v={o.result} signed /></b></td></tr>
              </tbody>
            </table>
            <p className="muted small" style={{ padding: '0 14px 12px' }}>
              {o.remaining > 0
                ? `Gebucht ist alles, was in dieser Saison schon geflossen ist, Transfers eingeschlossen. Die Prognose rechnet die restlichen ${o.remaining} Termine hoch, darunter ${o.homeGamesLeft} Heimspiele mit je etwa ${Math.round(o.spectatorsPerGame).toLocaleString('de-DE')} Zuschauern und ${fmtMoney(o.ticketPerGame)} Eintritt zu Ihren aktuellen Preisen. Tabellenplatz und Fanstimmung fließen ein. Künftige Transfers, Bauarbeiten und Pokalprämien sind nicht enthalten.`
                : 'Die Saison ist abgerechnet. Alle Beträge sind gebucht.'}
            </p>
          </Card>
          <div className="grid2">
            <Card title="Vermögen und gebundenes Kapital" icon="bank" flush testid="assets">
              <table className="tbl assets"><tbody>
                <tr><td>Girokonto</td><td className="r"><Money v={o.balance} /></td></tr>
                <tr><td>Tagesgeld</td><td className="r"><Money v={o.savings} /></td></tr>
                <tr><td>Festgeld mit bisherigen Zinsen</td><td className="r"><Money v={o.deposits + o.depositInterest} /></td></tr>
                <tr><td>Aktiendepot zum aktuellen Kurs</td><td className="r"><Money v={o.stocks} /></td></tr>
                <tr><td>Immobilien zum aktuellen Wert</td><td className="r"><Money v={o.realty} /></td></tr>
                <tr className="ol-sum"><td>Davon gebunden</td><td className="r"><Money v={o.tied} /></td></tr>
                <tr><td>Offener Kredit</td><td className="r"><Money v={-o.loan} /></td></tr>
                <tr className="me"><td><b>Vermögen jetzt</b></td><td className="r"><b><Money v={o.netWorth} signed /></b></td></tr>
                <tr><td>Vermögen zum Saisonende (Prognose)</td><td className="r" data-testid="networth-end"><Money v={o.netWorthEnd} signed /></td></tr>
              </tbody></table>
              <p className="muted small" style={{ padding: '0 14px 12px' }}>Gebundenes Geld steht für Transfers erst zur Verfügung, wenn Sie es auflösen oder verkaufen. Spielergehälter pro Jahr {fmtMoney(salariesTotal(g, club))}.</p>
            </Card>
            <Card title="Letzte Wochen" icon="calendar" flush>
              <table className="tbl"><thead><tr><th>Termin</th><th className="r">Einnahmen</th><th className="r">Ausgaben</th><th className="r">Kontostand</th></tr></thead>
                <tbody>{club.fin.weeks.slice(-8).reverse().map((w, i) => <tr key={i}><td>{w.label}</td><td className="r"><Money v={w.inc} /></td><td className="r"><Money v={-w.exp} /></td><td className="r"><Money v={w.bal} /></td></tr>)}</tbody>
              </table>
              {!club.fin.weeks.length && <div className="empty">Noch keine Spieltage abgerechnet.</div>}
            </Card>
          </div>
        </div>
      )}
      {tab === 'saison' && <div className="grid2"><Ledger data={club.fin.season} title={`Saison ${g.season}/${String(g.season + 1).slice(2)}`} />{Object.keys(club.fin.lastSeason).length > 0 && <Ledger data={club.fin.lastSeason} title="Vorsaison" />}</div>}
      {tab === 'buchungen' && (
        <Card flush title="Einzelbuchungen" icon="finance">
          <table className="tbl"><thead><tr><th>Termin</th><th>Art</th><th className="hide-sm">Text</th><th className="r">Betrag</th></tr></thead>
            <tbody>{club.fin.log.slice(-80).reverse().map((e, i) => <tr key={i}><td>{e.label}</td><td>{CAT_NAMES[e.cat]}</td><td className="hide-sm muted">{e.text ?? ''}</td><td className="r"><Money v={e.amt} /></td></tr>)}</tbody>
          </table>
        </Card>
      )}
      {tab === 'bank' && <SavingsPanel />}
      {tab === 'bank' && (
        <div className="grid2">
          <Card title="Kredit" icon="bank">
            <div className="stack">
              <div>Offener Kredit <b><Money v={club.fin.loan} /></b> zu {(club.fin.loanRate * 100).toFixed(0)} % Zinsen pro Jahr. Kreditrahmen <b>{fmtMoney(loanLimit(club))}</b>.</div>
              <MoneyInput label="Betrag" value={loanAmt} onChange={setLoanAmt} step={250_000} />
              <div className="row">
                <Btn kind="primary" onClick={() => void act({ t: 'loan', amount: loanAmt })} testid="take-loan">Kredit aufnehmen</Btn>
                <Btn onClick={() => void act({ t: 'loan', amount: -loanAmt })}>Tilgen</Btn>
              </div>
              <Notice>Ein negativer Kontostand kostet 10 % Überziehungszinsen. Bei Schulden über dem Kreditrahmen droht im Lizenzverfahren ein Punktabzug, bei mehr als dem doppelten Rahmen ein Insolvenzverfahren.</Notice>
            </div>
          </Card>
        </div>
      )}
      {tab === 'boerse' && <StockPanel />}
      {tab === 'immobilien' && <RealtyPanel />}
      {tab === 'toto' && <TotoPanel />}
      {tab === 'tickets' && <TicketPanel />}
      {tab === 'sponsor' && <SponsorPanel />}
    </div>
  );
}

const pctTxt = (r: number) => `${(r * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} %`;

/** Tagesgeld und Festgeld: Geld parken und mehr Zinsen bekommen. */
function SavingsPanel() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const f = club.fin;
  const sv = f.savings ?? 0;
  const deps = f.deposits ?? [];
  const [svAmt, setSvAmt] = useState(5_000_000);
  const [depAmt, setDepAmt] = useState(10_000_000);
  const [years, setYears] = useState(2);
  const term = DEPOSIT_TERMS.find((t) => t.years === years)!;
  const yearly = (amt: number, r: number) => fmtMoney(Math.round(amt * r));
  const depTotal = deps.reduce((s, d) => s + d.amt, 0);
  return (
    <div className="stack" data-testid="savings-panel">
      <div className="bank-hero">
        <div className="bh-item"><span>Girokonto</span><b className={f.bal < 0 ? 'neg' : ''}>{fmtMoney(f.bal)}</b><em>{pctTxt(GIRO_RATE)} Zinsen</em></div>
        <div className="bh-item"><span>Tagesgeld</span><b data-testid="savings-bal">{fmtMoney(sv)}</b><em>{pctTxt(SAVINGS_RATE)} Zinsen, jederzeit verfügbar</em></div>
        <div className="bh-item"><span>Festgeld</span><b data-testid="deposit-bal">{fmtMoney(depTotal)}</b><em>{deps.length} {deps.length === 1 ? 'Anlage' : 'Anlagen'}, bis {pctTxt(DEPOSIT_TERMS[DEPOSIT_TERMS.length - 1].rate)}</em></div>
        <div className="bh-item total"><span>Vermögen bei der Bank</span><b>{fmtMoney(bankAssets(club))}</b><em>Zinsertrag diese Saison {fmtMoney(f.season.zinsertrag ?? 0)}</em></div>
      </div>
      <div className="grid2">
        <Card title="Tagesgeldkonto" icon="bank">
          <div className="stack">
            <div className="muted small">Bringt {pctTxt(SAVINGS_RATE)} pro Jahr statt {pctTxt(GIRO_RATE)} auf dem Girokonto. Das Geld ist jederzeit verfügbar, gerät das Girokonto ins Minus, gleicht die Bank automatisch aus dem Tagesgeld aus.</div>
            <MoneyInput label="Betrag" value={svAmt} onChange={setSvAmt} step={1_000_000} />
            <div className="muted small">Das bringt etwa {yearly(svAmt, SAVINGS_RATE)} pro Saison.</div>
            <div className="row">
              <Btn kind="primary" testid="savings-in" onClick={() => void act({ t: 'savings', amount: svAmt })}>Einzahlen</Btn>
              <Btn testid="savings-out" onClick={() => void act({ t: 'savings', amount: -svAmt })} disabled={sv <= 0}>Abheben</Btn>
              {sv > 0 && <Btn kind="ghost" onClick={() => void act({ t: 'savings', amount: -sv })}>Alles abheben</Btn>}
            </div>
          </div>
        </Card>
        <Card title="Festgeld anlegen" icon="bank">
          <div className="stack">
            <div className="deposit-terms" role="radiogroup" aria-label="Laufzeit">
              {DEPOSIT_TERMS.map((t) => (
                <button key={t.years} role="radio" aria-checked={years === t.years} className={`dterm${years === t.years ? ' on' : ''}`} onClick={() => setYears(t.years)} data-testid={`term-${t.years}`}>
                  <b>{pctTxt(t.rate)}</b><span>{t.years} {t.years === 1 ? 'Saison' : 'Saisons'}</span>
                </button>
              ))}
            </div>
            <MoneyInput label="Betrag" value={depAmt} onChange={setDepAmt} step={1_000_000} />
            <div className="muted small">Fällig am Ende der Saison {g.season + years - 1}/{String(g.season + years).slice(2)}. Zinsen etwa {yearly(depAmt, term.rate)} pro Saison, zusammen rund {fmtMoney(Math.round(depAmt * term.rate * years))}. Mindestens {fmtMoney(DEPOSIT_MIN)}, höchstens {MAX_DEPOSITS} Anlagen.</div>
            <div className="row"><Btn kind="primary" testid="deposit-open" onClick={() => void act({ t: 'deposit', amount: depAmt, years })} disabled={deps.length >= MAX_DEPOSITS}>Festgeld anlegen</Btn></div>
          </div>
        </Card>
      </div>
      {deps.length > 0 && (
        <Card title="Ihre Festgeldanlagen" icon="bank" flush>
          <div className="list">
            {deps.map((d) => (
              <div key={d.id} className="item" data-testid="deposit-row">
                <div className="grow" style={{ minWidth: 0 }}>
                  <b>{fmtMoney(d.amt)}</b> zu {pctTxt(d.rate)}
                  <div className="muted small">fällig Ende {d.until}/{String(d.until + 1).slice(2)}, bisher aufgelaufen {fmtMoney(depositInterest(g, d))}</div>
                </div>
                <Btn small kind="ghost" title="Vorzeitig auflösen, dann gibt es nur den Tagesgeldzins" onClick={() => void act({ t: 'depositBreak', id: d.id })}>Auflösen</Btn>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

type PriceKey = 'standing' | 'seated' | 'vip';
const CATS: { k: PriceKey; l: string; seats: (c: Club) => number; gate: 's' | 't' | 'v'; part: 'standing' | 'seated' | 'vip' }[] = [
  { k: 'standing', l: 'Stehplatz', seats: (c) => c.stadium.standing, gate: 's', part: 'standing' },
  { k: 'seated', l: 'Sitzplatz', seats: (c) => c.stadium.seated, gate: 't', part: 'seated' },
  { k: 'vip', l: 'VIP-Platz', seats: (c) => c.stadium.vip, gate: 'v', part: 'vip' },
];

/** Einnahmenkurve einer Kategorie über den Preis mit Markierung des aktuellen Preises und des Bestwerts. */
function PriceCurve({ pts, cur, best }: { pts: [number, number][]; cur: [number, number]; best: [number, number] }) {
  const W = 240, H = 64;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(1, ...ys);
  const X = (x: number) => 4 + ((x - x0) / Math.max(1, x1 - x0)) * (W - 8);
  const Y = (y: number) => H - 6 - (y / y1) * (H - 14);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
  const cx = X(Math.min(x1, Math.max(x0, cur[0])));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="price-curve" aria-label="Einnahmen je nach Preis">
      <defs><linearGradient id="pcg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f4c430" stopOpacity=".45" /><stop offset="1" stopColor="#f4c430" stopOpacity="0" /></linearGradient></defs>
      <path d={`${d}L${X(x1)},${H - 6}L${X(x0)},${H - 6}Z`} fill="url(#pcg)" />
      <path d={d} fill="none" stroke="#f4c430" strokeWidth="2" />
      <line x1={X(best[0])} x2={X(best[0])} y1={6} y2={H - 6} stroke="#3ddc84" strokeDasharray="3 3" strokeWidth="1.2" />
      <circle cx={X(best[0])} cy={Y(best[1])} r="3.5" fill="#3ddc84" />
      <line x1={cx} x2={cx} y1={4} y2={H - 6} stroke="#fff" strokeWidth="1.5" />
      <circle cx={cx} cy={Y(cur[1])} r="5" fill="#fff" stroke="#f4c430" strokeWidth="2" />
    </svg>
  );
}

function TicketPanel() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const [prices, setPrices] = useState(club.prices);
  const ref = refPrices(g, club);
  const l = g.comps[club.league] as LeagueComp | undefined;
  const homeGames = Math.max(1, (l?.clubs.length ?? 2) - 1);
  const avg = gateForecast(g, club, prices, 'schnitt');
  const top = gateForecast(g, club, prices, 'top');
  const small = gateForecast(g, club, prices, 'klein');
  const now = gateForecast(g, club, club.prices, 'schnitt');
  const cap = capacity(club);
  const sold = CATS.reduce((s, c) => s + c.seats(club) * prices[c.k], 0);
  const changed = CATS.some((c) => prices[c.k] !== club.prices[c.k]);
  const setP = (k: PriceKey, v: number) => setPrices({ ...prices, [k]: Math.max(1, Math.min(2000, Math.round(v))) });
  const curve = (k: PriceKey) => {
    const r = ref[k];
    const pts: [number, number][] = [];
    for (let i = 0; i <= 36; i++) {
      const p = Math.max(1, Math.round(r * (0.3 + (i / 36) * 2.7)));
      const f = gateForecast(g, club, { ...prices, [k]: p }, 'schnitt');
      const n = k === 'standing' ? f.standing : k === 'seated' ? f.seated : f.vip;
      pts.push([p, n * p]);
    }
    const best = pts.reduce((m, p) => (p[1] > m[1] ? p : m), pts[0]);
    return { pts, best };
  };
  return (
    <div className="stack" data-testid="ticket-panel">
      <div className="ticket-board">
        <div className="tb-item"><span>Pro Heimspiel erwartet</span><b data-testid="gate-expected">{fmtMoney(avg.income)}</b><small>{avg.total.toLocaleString('de-DE')} Zuschauer, {Math.round((avg.total / Math.max(1, cap)) * 100)} % Auslastung</small></div>
        <div className="tb-item"><span>Ausverkauftes Haus</span><b data-testid="gate-sold">{fmtMoney(sold)}</b><small>{cap.toLocaleString('de-DE')} Plätze zu diesen Preisen</small></div>
        <div className="tb-item"><span>Hochrechnung Liga</span><b>{fmtMoney(avg.income * homeGames)}</b><small>{homeGames} Heimspiele mit Durchschnittsgegner</small></div>
        <div className="tb-item range"><span>Spanne je Gegner</span><b>{fmtMoney(small.income)} bis {fmtMoney(top.income)}</b><small>gegen den schwächsten und den namhaftesten Gegner</small></div>
      </div>
      {changed && <Notice>Gegenüber den aktuellen Preisen {avg.income >= now.income ? 'mehr' : 'weniger'} Einnahmen pro Spiel, Unterschied <b>{fmtMoney(Math.abs(avg.income - now.income))}</b>, und {Math.abs(avg.total - now.total).toLocaleString('de-DE')} {avg.total >= now.total ? 'mehr' : 'weniger'} Zuschauer.</Notice>}
      <div className="grid3 ticket-cats">
        {CATS.map((c) => {
          const seats = c.seats(club);
          const n = avg[c.part];
          const { pts, best } = curve(c.k);
          return (
            <section key={c.k} className={`ticket-cat tc-${c.k}`} data-testid={`ticket-${c.k}`}>
              <header><b>{c.l}</b><span>{seats.toLocaleString('de-DE')} Plätze</span></header>
              <div className="tc-price">
                <button onClick={() => setP(c.k, prices[c.k] - Math.max(1, Math.round(ref[c.k] * 0.05)))} aria-label="Preis senken">−</button>
                <label><input type="number" min={1} max={2000} value={prices[c.k]} onChange={(e) => setP(c.k, Number(e.target.value))} aria-label={`${c.l} Preis`} /><span>€</span></label>
                <button onClick={() => setP(c.k, prices[c.k] + Math.max(1, Math.round(ref[c.k] * 0.05)))} aria-label="Preis erhöhen">+</button>
              </div>
              <input type="range" min={Math.max(1, Math.round(ref[c.k] * 0.3))} max={Math.round(ref[c.k] * 3)} value={prices[c.k]} onChange={(e) => setP(c.k, Number(e.target.value))} aria-label={`${c.l} Preisregler`} />
              <div className="muted small">Üblich etwa {ref[c.k]} €</div>
              <div className="tc-fill"><div><i style={{ width: `${Math.min(100, (n / Math.max(1, seats)) * 100)}%` }} /></div><span>{n.toLocaleString('de-DE')} von {seats.toLocaleString('de-DE')}</span></div>
              <div className="tc-rows">
                <div><span>Einnahme pro Spiel</span><b>{fmtMoney(n * prices[c.k])}</b></div>
                <div><span>Ausverkauft</span><b>{fmtMoney(seats * prices[c.k])}</b></div>
              </div>
              <PriceCurve pts={pts} cur={[prices[c.k], n * prices[c.k]]} best={best} />
              <div className="tc-best small">Höchste Einnahme bei etwa <b>{best[0]} €</b> <button className="linkish" onClick={() => setP(c.k, best[0])}>übernehmen</button></div>
            </section>
          );
        })}
      </div>
      <div className="row">
        <Btn kind="primary" disabled={!changed} onClick={() => void act({ t: 'prices', ...prices })} testid="save-prices">Preise speichern</Btn>
        <Btn kind="ghost" onClick={() => setPrices(club.prices)} disabled={!changed}>Verwerfen</Btn>
        <Btn kind="ghost" onClick={() => setPrices(ref)}>Übliche Preise</Btn>
      </div>
      <p className="muted small">Die Vorschau rechnet mit dem aktuellen Tabellenplatz, Ihren Fans, Komfort und Verkehrsanbindung. Höhere Preise bringen mehr pro Zuschauer, schrecken aber Besucher ab. Die grüne Linie zeigt den Preis mit der höchsten Einnahme, volle Ränge bringen zusätzlich mehr Gastronomie und Stimmung.</p>
      <PastGates />
    </div>
  );
}

function PastGates() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const home = Object.values(g.fixtures).filter((f) => f.played && f.h === club.id && f.att && !f.neutral).slice(-12).reverse();
  const cap = capacity(club);
  const incOf = (f: Fixture): number | null => {
    if (f.gate) return f.gate.inc;
    const opp = g.clubs[f.a];
    const e = club.fin.log.find((x) => x.cat === 'zuschauer' && opp && x.text?.startsWith(`${opp.short},`) && x.text.includes(f.att!.toLocaleString('de-DE')));
    return e ? e.amt : null;
  };
  const rows = home.map((f) => ({ f, inc: incOf(f) }));
  const known = rows.filter((r) => r.inc !== null);
  const sumInc = known.reduce((s, r) => s + (r.inc ?? 0), 0);
  const avgAtt = rows.length ? rows.reduce((s, r) => s + r.f.att!, 0) / rows.length : 0;
  return (
    <Card title="Vergangene Heimspiele" icon="stadium" flush testid="past-gates">
      {!rows.length ? <div className="empty">Noch keine Heimspiele in dieser Saison.</div> : (
        <table className="tbl">
          <thead><tr><th>Gegner</th><th className="hide-sm">Wettbewerb</th><th>Zuschauer</th><th className="r">Einnahmen</th></tr></thead>
          <tbody>
            {rows.map(({ f, inc }) => (
              <tr key={f.id}>
                <td>{g.clubs[f.a]?.short ?? f.a} <span className="muted small">{f.hg}:{f.ag}</span></td>
                <td className="hide-sm muted small">{g.comps[f.comp]?.short ?? ''}</td>
                <td><div className="row nowrap" style={{ gap: 6 }}><div style={{ width: 70 }}><Bar v={f.att!} max={cap} /></div><span className="num small">{f.att!.toLocaleString('de-DE')}</span>{f.att! >= cap * 0.995 && <span className="tag sold">ausverkauft</span>}</div></td>
                <td className="r">{inc === null ? <span className="muted small">nicht erfasst</span> : <Money v={inc} />}</td>
              </tr>
            ))}
            <tr className="me"><td>Schnitt</td><td className="hide-sm" /><td className="num">{Math.round(avgAtt).toLocaleString('de-DE')}</td><td className="r">{known.length ? <Money v={sumInc / known.length} /> : '-'}</td></tr>
            <tr><td colSpan={3}><b>Summe der gezeigten Spiele</b></td><td className="r"><b><Money v={sumInc} /></b></td></tr>
          </tbody>
        </table>
      )}
    </Card>
  );
}

function SponsorPanel() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const rename = async (board?: number) => {
    const cur = board === undefined ? club.sponsor?.name : club.boards?.[board]?.name;
    const n = await askText(board === undefined ? 'Neuer Name für den Hauptsponsor' : 'Neuer Name für diese Werbefläche', cur ?? '');
    if (n) void act({ t: 'renameSponsor', name: n, board });
  };
  return (
    <div className="stack">
      {club.sponsor ? (
        <Card title="Hauptsponsor" icon="sponsor" right={<Btn small kind="ghost" icon="edit" onClick={() => void rename()} testid="rename-sponsor">Name ändern</Btn>}>
          <div className="stack">
            <div className="row" style={{ gap: 8 }}><span style={{ fontFamily: 'var(--font-head)', fontSize: '1.4rem' }}>{club.sponsor.name}</span>{club.sponsor.global && <span className="tag global">Weltkonzern</span>}</div>
            <div>{fmtMoney(club.sponsor.perSeason)} pro Saison{club.sponsor.winBonus ? `, ${fmtMoney(club.sponsor.winBonus)} pro Sieg` : ''}{club.sponsor.goalBonus ? `, ${fmtMoney(club.sponsor.goalBonus)} pro Tor` : ''}</div>
            <div className="muted">Vertrag bis Saisonende {club.sponsor.until}/{String(club.sponsor.until + 1).slice(2)}{club.sponsor.global ? '. Bei einem Abstieg endet der Vertrag sofort.' : ''}</div>
          </div>
        </Card>
      ) : (
        <>
          <Notice kind="warn">Sie haben noch keinen Hauptsponsor. Wählen Sie eines der Angebote, sonst entscheidet der Vorstand zum Saisonstart.</Notice>
          <div className="grid3">
            {club.sponsorOffers.map((s, i) => (
              <Card key={i} title={s.name} icon="sponsor" className={s.global ? 'global-offer' : ''}>
                <div className="stack" style={{ gap: 6 }}>
                  {s.global && <span className="tag global" style={{ alignSelf: 'flex-start' }}>Weltkonzern</span>}
                  <div><b>{fmtMoney(s.perSeason)}</b> pro Saison</div>
                  <div className="muted small">{s.winBonus ? `Siegprämie ${fmtMoney(s.winBonus)}` : 'Keine Siegprämie'}{s.goalBonus ? `, Torprämie ${fmtMoney(s.goalBonus)}` : ''}</div>
                  <div className="muted small">Laufzeit {s.years} {s.years === 1 ? 'Saison' : 'Saisons'}{s.global ? ', endet bei Abstieg' : ''}</div>
                  <Btn kind="primary" onClick={() => void act({ t: 'sponsor', index: i })} testid="choose-sponsor">Unterschreiben</Btn>
                </div>
              </Card>
            ))}
          </div>
          {club.rep < 62 && <p className="muted small">Weltkonzerne bieten erst Verträge an, wenn Ihr Verein in der ersten Liga spielt und ein Ansehen von mindestens 62 hat (aktuell {club.rep}).</p>}
        </>
      )}
      <NamingPanel />
      <BoardsPanel rename={rename} />
    </div>
  );
}

/** Namensrechte am Stadion nach amerikanischem Vorbild. */
function NamingPanel() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const d = club.naming;
  const offers = club.namingOffers ?? [];
  const renameArena = async () => {
    const n = await askText(d ? 'Wie soll das Stadion mit Ihrem Namenspartner heißen?' : 'Neuer Name für Ihr Stadion', club.stadium.name);
    if (n) void act({ t: 'renameArena', name: n });
  };
  const fresh = (at?: number) => at !== undefined && at >= g.serial - 2;
  return (
    <section className="naming" data-testid="naming-panel">
      <div className="naming-head">
        <div className="grow">
          <div className="naming-kicker">Namensrechte</div>
          <h3>{d ? 'Ihr Stadion ist vermarktet' : 'Stadionnamen verkaufen'}</h3>
        </div>
        <Btn small kind="ghost" icon="edit" onClick={() => void renameArena()} testid="rename-arena">Umbenennen</Btn>
      </div>
      {d ? (
        <div className="marquee" style={{ ['--c1' as any]: d.col[0], ['--c2' as any]: d.col[1] }}>
          <div className="marquee-name" data-testid="arena-name">{d.arena}</div>
          <div className="marquee-sub">präsentiert von <b>{d.sponsor}</b></div>
          <div className="marquee-facts">
            <div><span>pro Saison</span><b>{fmtMoney(d.perSeason)}</b></div>
            <div><span>Laufzeit bis</span><b>{d.until}/{String(d.until + 1).slice(2)}</b></div>
            <div><span>Restwert</span><b>{fmtMoney(d.perSeason * Math.max(0, d.until - g.season + 1))}</b></div>
          </div>
          {club.stadium.baseName && <div className="marquee-old">Früher {club.stadium.baseName}. Nach Vertragsende erhält das Stadion den alten Namen zurück.</div>}
        </div>
      ) : (
        <>
          <p className="naming-text">Wie in den großen US-Ligen kann ein Partner Ihrem Stadion seinen Namen geben. Größere Stadien und ein höheres Ansehen bringen deutlich mehr Geld. Lange Verträge sichern Einnahmen, zahlen aber etwas weniger pro Jahr.</p>
          {offers.length ? (
            <div className="naming-offers">
              {offers.map((o, i) => (
                <div key={o.sponsor} className="naming-offer" style={{ ['--c1' as any]: o.col[0], ['--c2' as any]: o.col[1] }}>
                  {fresh(o.at) && <span className="new-badge">neu</span>}
                  <div className="no-arena">{o.arena}</div>
                  <div className="no-sponsor">{o.sponsor}</div>
                  <div className="no-money"><b>{fmtMoney(o.perSeason)}</b> pro Saison</div>
                  <div className="no-years">{o.years} Jahre, gesamt {fmtMoney(o.perSeason * o.years)}</div>
                  <Btn kind="flood" onClick={() => void act({ t: 'naming', index: i })} testid="naming-accept">Unterschreiben</Btn>
                </div>
              ))}
            </div>
          ) : (
            <div className="row"><span className="grow muted small">Gerade liegt kein Angebot vor. Im Lauf der Saison melden sich immer wieder Interessenten.</span><Btn small onClick={() => void act({ t: 'namingNew' })} testid="naming-new">Angebote einholen</Btn></div>
          )}
        </>
      )}
    </section>
  );
}

/** Bandenwerbung als LED-Bande mit freien Flächen und laufend neuen Angeboten. */
function BoardsPanel({ rename }: { rename: (i?: number) => void }) {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const boards = club.boards ?? [];
  const offers = club.boardOffers ?? [];
  const slots = boardSlots(club);
  const free = slots - boards.length;
  const sum = boards.reduce((s, b) => s + b.perSeason, 0);
  const fresh = (at?: number) => at !== undefined && at >= g.serial - 2;
  const weakDeal = boards.reduce<typeof boards[0] | null>((m, b) => (!m || b.perSeason < m.perSeason ? b : m), null);
  const weakest = weakDeal?.perSeason ?? 0;
  const weakName = weakDeal?.name ?? '';
  return (
    <section className="boards" data-testid="boards-panel">
      <div className="naming-head">
        <div className="grow">
          <div className="naming-kicker">Bandenwerbung</div>
          <h3>{boards.length} von {slots} Flächen vergeben</h3>
        </div>
        <div className="boards-sum"><span>pro Saison</span><b>{fmtMoney(sum)}</b></div>
      </div>
      <div className="led-band" aria-label="LED-Bande">
        {Array.from({ length: slots }, (_, i) => {
          const b = boards[i];
          return b ? (
            <button key={i} className="led" style={{ ['--c1' as any]: b.col[0], ['--c2' as any]: b.col[1] }} onClick={() => rename(i)} title={`${b.name}, ${fmtMoney(b.perSeason)} pro Saison. Tippen zum Umbenennen.`}>
              <span>{b.name}</span>
            </button>
          ) : <div key={i} className="led free"><span>frei</span></div>;
        })}
      </div>
      <div className="boards-body">
        {boards.length > 0 && (
          <div className="board-contracts">
            {boards.map((b, i) => (
              <div key={i} className="bc">
                <i style={{ background: b.col[0] }} />
                <span className="grow">{b.name}</span>
                <span className="num small">{fmtMoney(b.perSeason)}</span>
                <span className="muted small hide-sm">bis {b.until}/{String(b.until + 1).slice(2)}</span>
                <Btn small kind="ghost" icon="edit" title="Name ändern" onClick={() => rename(i)} />
              </div>
            ))}
          </div>
        )}
        <div className="row" style={{ marginTop: 10 }}>
          <b className="grow">{offers.length ? `${offers.length} ${offers.length === 1 ? 'Angebot' : 'Angebote'}${free > 0 ? ` für ${free} freie ${free === 1 ? 'Fläche' : 'Flächen'}` : ', alle Flächen belegt'}` : free > 0 ? `${free} ${free === 1 ? 'Fläche ist' : 'Flächen sind'} frei` : 'Alle Flächen sind belegt'}</b>
          {offers.length > 0 && free > 0 && <Btn kind="primary" small onClick={() => void act({ t: 'boardAll' })} testid="boards-all">Alle freien Flächen vergeben</Btn>}
          <Btn small onClick={() => void act({ t: 'boardNew' })} testid="boards-new" disabled={club.boardAsk === g.serial}>Neue Angebote einholen</Btn>
        </div>
        {offers.length > 0 && (
          <div className="board-offers">
            {offers.slice(0, 10).map((o, i) => {
              const better = free <= 0 && o.perSeason > weakest;
              return (
                <div key={o.name} className={`board-offer${free <= 0 && !better ? ' dim' : ''}`}>
                  {fresh(o.at) && <span className="new-badge">neu</span>}
                  <div className="led mini" style={{ ['--c1' as any]: o.col[0], ['--c2' as any]: o.col[1] }}><span>{o.name}</span></div>
                  <div className="bo-money"><b>{fmtMoney(o.perSeason)}</b> pro Saison</div>
                  <div className="muted small">{o.years} {o.years === 1 ? 'Saison' : 'Saisons'}</div>
                  {free > 0 ? <Btn small kind="primary" onClick={() => void act({ t: 'board', index: i })} testid="board-accept">Annehmen</Btn>
                    : <Btn small kind={better ? 'primary' : 'ghost'} disabled={!better} onClick={() => void act({ t: 'boardSwap', index: i })} testid="board-swap">{better ? `Ersetzt ${weakName}` : 'zahlt zu wenig'}</Btn>}
                </div>
              );
            })}
          </div>
        )}
        <p className="muted small" style={{ margin: '8px 0 0' }}>Solange Flächen frei sind, kommt jede Woche mindestens ein neues Angebot. Sind alle belegt, melden sich immer wieder Firmen, die mehr zahlen und einen schwächeren Vertrag ablösen. Angebote verfallen nach etwa acht Wochen.</p>
      </div>
    </section>
  );
}

export function buildState(club: Club): Record<BuildKind, string> {
  const s = club.stadium;
  const n = (v: number) => v.toLocaleString('de-DE');
  return {
    steh: `${n(s.standing)} Stehplätze`, sitz: `${n(s.seated)} Sitzplätze`, dach: `${n(s.covered)} überdacht`, vip: `${n(s.vip)} VIP-Plätze`,
    rasen: `Rasenqualität ${s.pitch} von 5`, flutlicht: s.lights ? 'vorhanden' : 'fehlt', anzeige: s.board ? 'vorhanden' : 'fehlt',
    fanshop: `Stufe ${s.shop} von 3`, gastro: `Stufe ${s.food} von 3`, parken: `Stufe ${s.parking} von 3`, strasse: ROAD_NAMES[s.road],
    jugendzentrum: `Stufe ${s.youthCenter} von 3`, trainingszentrum: `Stufe ${s.trainingCenter} von 3`,
    hotel: `Stufe ${s.hotel ?? 0} von 2`, museum: `Stufe ${s.museum ?? 0} von 2`, reha: `Stufe ${s.reha ?? 0} von 2`,
  };
}

function BuildRow({ club, k, state }: { club: Club; k: BuildKind; state: string }) {
  const b = BUILDS[k];
  const [amt, setAmt] = useState<number | undefined>(b.amounts ? b.amounts[0] : undefined);
  const can = b.can(club, amt);
  const run = club.stadium.builds.find((x) => x.kind === k);
  const weeks = amt && b.weeksFor ? b.weeksFor(amt) : b.weeks;
  return (
    <div className="item build-row" data-testid={`build-${k}`}>
      <div className="grow" style={{ minWidth: 0 }}>
        <b>{run ? buildLabel(k, run.amt) : buildLabel(k, amt)}</b>
        <div className="muted small">Aktuell {state}. {b.desc} {run ? `Im Bau, fertig in ${run.left} ${run.left === 1 ? 'Woche' : 'Wochen'}.` : `Bauzeit ${weeks} Wochen.`}</div>
        {b.amounts && !run && (
          <div className="row" style={{ gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
            {b.amounts.map((x) => <button key={x} className={`chip ${x === amt ? 'on' : ''}`} onClick={() => setAmt(x)} data-testid={`amt-${k}-${x}`}>{x.toLocaleString('de-DE')}</button>)}
          </div>
        )}
      </div>
      <div className="r">
        {run ? (
          <>
            <div className="num small muted">Trinkgeld {fmtMoney(tipCost(run))}</div>
            <Btn small kind="flood" disabled={(run.tips ?? 0) >= MAX_TIPS || run.left <= 1} title="Halbiert die Restbauzeit" onClick={() => void act({ t: 'tip', kind: k })} testid={`tip-${k}`}>{(run.tips ?? 0) >= MAX_TIPS ? 'schon im Akkord' : 'Trinkgeld geben'}</Btn>
          </>
        ) : (
          <>
            <div className="num">{fmtMoney(b.cost(club, amt))}</div>
            <Btn small kind="primary" disabled={!!can} title={can ?? 'Bauen'} onClick={() => void act({ t: 'build', kind: k, amount: amt })}>{can ? 'nicht möglich' : 'Bauen'}</Btn>
          </>
        )}
      </div>
    </div>
  );
}

export function StadiumScreen() {
  const a = useApp();
  const g = a.game!;
  const club = g.clubs[myClub()];
  const s = club.stadium;
  const [sel, setSel] = useState<BuildKind | null>((a.params.sel as BuildKind) ?? null);
  const st = buildState(club);
  const items = Object.keys(BUILDS) as BuildKind[];
  return (
    <div className="stack">
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>{s.name}</h1><span className="chip light">{capacity(club).toLocaleString('de-DE')} Plätze</span></div>
      <StadiumView club={club} selected={sel} onSelect={setSel}
        detailExtra={() => <Btn small kind="primary" testid="sv-to-build" onClick={() => document.getElementById('build-sel')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Ausbau planen</Btn>} />
      <div id="build-sel"><Card flush title={sel ? 'Ausgewählt' : 'Gelände'} icon="stadium">
        {sel ? <div className="list"><BuildRow key={sel} club={club} k={sel} state={st[sel]} /></div>
          : <p className="muted small" style={{ margin: 12 }}>Tippen Sie auf eine Tribüne, das Dach, den Rasen, ein Gebäude, die Parkplätze oder die Straße, um den Ausbau zu sehen. Gestrichelte Flächen sind freie Bauplätze. Mit zwei Fingern oder dem Mausrad zoomen, ziehen verschiebt den Ausschnitt.</p>}
      </Card></div>
      {s.builds.length > 0 && (
        <Card title="Laufende Bauarbeiten" icon="stadium">
          <div className="stack" style={{ gap: 8 }}>
            {s.builds.map((b, i) => (
              <div key={i} className="row nowrap">
                <span className="grow" style={{ minWidth: 0 }}>{buildLabel(b.kind, b.amt)}</span>
                <div style={{ width: 100 }}><Bar v={b.total - b.left} max={b.total} /></div>
                <span className="muted small" style={{ width: 70 }}>noch {b.left} W.</span>
                <Btn small kind="ghost" disabled={(b.tips ?? 0) >= MAX_TIPS || b.left <= 1} title={`Trinkgeld ${fmtMoney(tipCost(b))}, halbiert die Restbauzeit`} onClick={() => void act({ t: 'tip', kind: b.kind })}>Trinkgeld</Btn>
              </div>
            ))}
            <div className="muted small">Mit Trinkgeld für die Bauarbeiter halbiert sich die Restbauzeit, höchstens zweimal je Baustelle.</div>
          </div>
        </Card>
      )}
      <Card flush title="Alle Maßnahmen" icon="stadium">
        <div className="list">{items.map((k) => <BuildRow key={k} club={club} k={k} state={st[k]} />)}</div>
      </Card>
      <p className="muted small"><Icon name="info" size={14} /> Mehr Plätze und besserer Komfort steigern Zuschauerzahl und Einnahmen, kosten aber auch Unterhalt. Höchstens 150.000 Plätze und vier Baustellen gleichzeitig.</p>
    </div>
  );
}
