// Datenquellen: Datenstand der Karriere, Import von JSON, CSV und eingefügten Tabellen, Serverdaten.
import React, { useEffect, useState } from 'react';
import { useApp, go, toast, downloadText } from '../store';
import { Card, Btn, Notice } from '../ui';
import { listDatasets, storeDataset, type StoredDataset } from './start';
import * as storage from '../storage';
import { validateDataset, csvToDataset, generateSampleDataset, mapPos, parseCsv, type DatasetFile, type DsPlayer } from '../../engine';
import { api, getSession, serverUrl } from '../api';

const CSV_TEMPLATE = `land;liga;liga_stufe;verein;vorname;nachname;position;geburtsjahr;nationalitaet;marktwert;vertrag_bis;gehalt
Deutschland;Erste Liga;1;FC Beispielstadt;Max;Mustermann;Torwart;1998;GER;2,5 Mio.;30.06.2028;
Deutschland;Erste Liga;1;FC Beispielstadt;Erik;Beispiel;Innenverteidiger;2001;GER;800 Tsd.;30.06.2027;
`;

interface PasteRow { first: string; last: string; pos: string; age?: number; born?: number; value?: number; until?: number; nat?: string }

function parseMoney(s: string): number | undefined {
  const t = s.replace(/\s/g, '').replace('€', '');
  const m = t.match(/^([\d.,]+)(Mio\.?|Mrd\.?|Tsd\.?|k|m)?$/i);
  if (!m) return undefined;
  let n = m[1];
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(n)) n = n.replace(/\./g, '').replace(',', '.'); else n = n.replace(',', '.');
  const v = parseFloat(n);
  if (!Number.isFinite(v)) return undefined;
  const u = (m[2] ?? '').toLowerCase();
  return v * (u.startsWith('mrd') ? 1e9 : u.startsWith('mio') || u === 'm' ? 1e6 : u.startsWith('tsd') || u === 'k' ? 1e3 : 1);
}

/** Erkennt eine eingefügte Kadertabelle (aus Webseiten kopiert sind Spalten meist durch Tabulatoren getrennt). */
export function parsePasted(text: string, season: number): { rows: PasteRow[]; skipped: number } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const split = (l: string) => (l.includes('\t') ? l.split('\t') : l.includes(';') ? l.split(';') : l.split(/\s{2,}|,(?=\s*\S)/)).map((c) => c.trim()).filter((c) => c !== '');
  const rows: PasteRow[] = [];
  let skipped = 0;
  let lastPos = '';
  for (const l of lines) {
    const cells = split(l);
    // Zeilen, die nur eine Position enthalten (Überschrift einer Gruppe), merken
    if (cells.length === 1 && mapPos(cells[0])) { lastPos = cells[0]; continue; }
    let pos = '';
    let name = '';
    let age: number | undefined;
    let born: number | undefined;
    let value: number | undefined;
    let until: number | undefined;
    let nat: string | undefined;
    for (const c of cells) {
      if (!pos && mapPos(c)) { pos = c; continue; }
      const dm = c.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
      if (dm) {
        const y = parseInt(dm[3], 10);
        if (y > season - 50 && y < season - 14) { born = y; const am = c.match(/\((\d{2})\)/); if (am) age = parseInt(am[1], 10); continue; }
        if (y >= season && y < season + 10) { until = y - 1; continue; }
      }
      if (/^\d{4}$/.test(c)) { const y = parseInt(c, 10); if (y > season - 50 && y < season - 14) { born = y; continue; } if (y >= season && y < season + 10) { until = y - 1; continue; } }
      if (/^\(?\d{2}\)?$/.test(c)) { const n = parseInt(c.replace(/\D/g, ''), 10); if (n >= 15 && n <= 45 && age === undefined) { age = n; continue; } }
      if (/(mio|tsd|€|\bk\b)/i.test(c)) { const v = parseMoney(c); if (v) { value = v; continue; } }
      if (/^[A-ZÄÖÜ]{3}$/.test(c)) { nat = c; continue; }
      if (!name && /[A-Za-zÀ-žß]/.test(c) && c.length > 2 && !/^\d/.test(c)) name = c;
      else if (!nat && /^[A-ZÄÖÜ][a-zäöüé]+$/.test(c) && name) nat = c;
    }
    if (!pos && lastPos) pos = lastPos;
    if (!name || !pos) { skipped++; continue; }
    const parts = name.split(/\s+/);
    const last = parts.length > 1 ? parts.slice(1).join(' ') : parts[0];
    const first = parts.length > 1 ? parts[0] : '';
    rows.push({ first, last, pos, age, born, value, until, nat });
  }
  return { rows, skipped };
}

function emptyDraft(season: number): DatasetFile {
  return { format: 'flutlicht-dataset', version: 1, info: { name: 'Eigener Datensatz', source: 'Eigene Eingabe', asOf: new Date().toLocaleDateString('de-DE'), fictional: false, license: 'Private Nutzung, Daten selbst zusammengestellt', season }, countries: [], clubs: [], players: [] };
}

export function DataScreen() {
  const a = useApp();
  const g = a.game;
  const [list, setList] = useState<StoredDataset[]>([]);
  const [report, setReport] = useState<{ errors: string[]; warnings: string[] } | null>(null);
  const [paste, setPaste] = useState('');
  const [country, setCountry] = useState('Deutschland');
  const [league, setLeague] = useState('Bundesliga');
  const [tier, setTier] = useState(1);
  const [club, setClub] = useState('');
  const [cap, setCap] = useState('');
  const [season, setSeason] = useState(2026);
  const [draft, setDraft] = useState<DatasetFile | null>(null);
  const [srvList, setSrvList] = useState<any[] | null>(null);
  const preview = paste ? parsePasted(paste, season) : null;
  const refresh = async () => { setList(await listDatasets()); setDraft(await storage.kvGet<DatasetFile>('draft')); };
  useEffect(() => { void refresh(); }, []);
  const importJson = async (text: string) => {
    let ds: DatasetFile;
    try { ds = JSON.parse(text); } catch { toast('Die Datei ist kein gültiges JSON.', 'bad'); return; }
    const r = validateDataset(ds);
    setReport(r);
    if (!r.ok) { toast('Der Datensatz enthält Fehler und wurde nicht übernommen.', 'bad'); return; }
    await storeDataset(ds);
    toast(`Datensatz „${ds.info.name}“ gespeichert.`, 'ok');
    void refresh();
  };
  const importCsv = async (text: string, fname: string) => {
    const r = csvToDataset(text, { name: fname.replace(/\.csv$/i, ''), source: 'CSV-Import', asOf: new Date().toLocaleDateString('de-DE'), license: 'Vom Nutzer bereitgestellt', season });
    setReport(r);
    if (!r.ok || !r.dataset) { toast('Die CSV-Datei enthält Fehler.', 'bad'); return; }
    await storeDataset(r.dataset);
    toast('CSV-Datensatz gespeichert.', 'ok');
    void refresh();
  };
  const addPasted = async () => {
    if (!preview?.rows.length || !club.trim()) { toast('Bitte Verein angeben und eine Kadertabelle einfügen.', 'bad'); return; }
    const d = draft ?? emptyDraft(season);
    const cid = country.slice(0, 3).toUpperCase().normalize('NFD').replace(/[^A-Z]/g, 'X');
    let c = d.countries.find((x) => x.name === country);
    if (!c) { c = { id: cid, name: country, leagues: [], cup: { name: `Landespokal ${country}`, short: 'Pokal' } }; d.countries.push(c); }
    const lid = `${c.id}-${league.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    if (!c.leagues.some((l) => l.id === lid)) c.leagues.push({ id: lid, name: league, tier });
    const clubId = `${lid}-${club.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    d.clubs = d.clubs.filter((x) => x.id !== clubId);
    d.players = d.players.filter((p) => p.club !== clubId);
    d.clubs.push({ id: clubId, name: club.trim(), country: c.id, league: lid, capacity: cap ? parseInt(cap.replace(/\D/g, ''), 10) : undefined });
    for (const r of preview.rows) {
      const p: DsPlayer = { first: r.first, last: r.last, pos: r.pos, club: clubId, born: r.born ?? (r.age ? season - r.age : undefined), value: r.value, contractUntil: r.until, nat: r.nat };
      d.players.push(p);
    }
    // Auf- und Abstiegsregeln aus Ligastufen ableiten
    for (const cc of d.countries) { cc.leagues.sort((x, y) => x.tier - y.tier); cc.leagues.forEach((l, i) => { l.relegate = i < cc.leagues.length - 1 ? 2 : 0; l.promote = i > 0 ? 2 : 0; l.euro = i === 0 ? 2 : 0; }); }
    await storage.kvSet('draft', d);
    setDraft(d);
    setPaste('');
    setClub('');
    setCap('');
    toast(`${preview.rows.length} Spieler für ${club} übernommen.`, 'ok');
  };
  const loadServer = async () => {
    try { setSrvList(await api('/api/datasets')); } catch (e) { toast((e as Error).message, 'bad'); }
  };
  return (
    <div className="stack" style={{ maxWidth: 1000 }}>
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Datenquellen</h1>{!g && <Btn icon="back" onClick={() => go('start')}>Hauptmenü</Btn>}</div>
      {g && (
        <Card title="Datenstand dieser Karriere" icon="data">
          <div className="stack" style={{ gap: 4 }}>
            <div><b>{g.data.name}</b> {g.data.fictional ? <span className="tag">fiktiv</span> : <span className="tag">echte Daten</span>}</div>
            <div className="small">Quelle {g.data.source}. Datenstand {g.data.asOf}. Lizenz {g.data.license}.</div>
            <div className="small">Abdeckung {g.data.coverage}.</div>
            {g.cheats?.count ? <div className="small">Diese Karriere nutzt den Schummelmodus (insgesamt {(g.cheats.total / 1e6).toLocaleString('de-DE')} Mio. € hinzugefügt).</div> : null}
            {g.data.missing.length > 0 && <div className="small">Fehlende Felder: <ul style={{ margin: 0 }}>{g.data.missing.map((m, i) => <li key={i}>{m}</li>)}</ul></div>}
            <div className="muted small">Der Datenstand wurde beim Karrierestart eingefroren. Seitdem entwickelt sich die Welt eigenständig weiter. Neue Datensätze gelten nur für neue Karrieren.</div>
          </div>
        </Card>
      )}
      <Notice>Bitte nur Daten importieren, die Sie verwenden dürfen. Flutlicht liest keine Webseiten automatisch aus. Der mitgelieferte Datensatz ist vollständig fiktiv.</Notice>
      <Card title="Gespeicherte Datensätze" icon="data" flush>
        <div className="list">
          <div className="item"><div className="grow"><b>Fiktiver Beispieldatensatz Europa</b><div className="muted small">Immer verfügbar, 5 Länder, 7 Ligen, 134 Vereine</div></div>
            <Btn small icon="export" onClick={() => downloadText(JSON.stringify(generateSampleDataset(), null, 1), 'flutlicht_beispieldatensatz.json')}>Als JSON</Btn></div>
          {list.map((d) => (
            <div key={d.id} className="item"><div className="grow"><b>{d.name}</b><div className="muted small">Quelle {d.source}, Stand {d.asOf}, {d.clubs} Vereine, {d.players} Spieler</div></div>
              <Btn small icon="trash" kind="danger" title="Löschen" onClick={async () => { await storage.kvSet('datasets', list.filter((x) => x.id !== d.id)); await storage.kvSet('ds:' + d.id, null); void refresh(); }} /></div>
          ))}
        </div>
      </Card>
      <div className="grid2">
        <Card title="Datei importieren" icon="import">
          <div className="stack">
            <p className="muted small" style={{ margin: 0 }}>JSON im Flutlicht-Datensatzformat oder CSV mit einer Zeile pro Spieler. Das Format ist in docs/IMPORTFORMAT.md beschrieben.</p>
            <label className="field"><span>Startsaison</span><input type="number" value={season} onChange={(e) => setSeason(Number(e.target.value))} /></label>
            <input type="file" accept=".json,.csv,text/csv,application/json" data-testid="dataset-file" onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const t = await f.text();
              if (/\.csv$/i.test(f.name)) await importCsv(t, f.name); else await importJson(t);
            }} />
            <Btn small icon="export" onClick={() => downloadText(CSV_TEMPLATE, 'flutlicht_vorlage.csv', 'text/csv')}>CSV-Vorlage herunterladen</Btn>
          </div>
        </Card>
        <Card title="Vom Flutlicht-Server" icon="cloud">
          <div className="stack">
            <p className="muted small" style={{ margin: 0 }}>Der Server kann mit Ihrem persönlichen Schlüssel echte Kader von football-data.org abrufen (offizielle Schnittstelle). Der Schlüssel liegt nur auf dem Server.</p>
            {!serverUrl() ? <Notice kind="warn">Kein Server eingestellt.</Notice> : !getSession() ? <Btn small onClick={() => go('online')}>Erst anmelden</Btn> : <Btn small icon="cloud" onClick={() => void loadServer()}>Verfügbare Datensätze anzeigen</Btn>}
            {srvList && !srvList.length && <div className="muted small">Auf dem Server liegt noch kein Datensatz. Starten Sie den Abruf mit „npm run daten“ auf dem Server.</div>}
            {srvList?.map((d) => (
              <div key={d.id} className="row"><span className="grow small"><b>{d.name}</b><br />{d.asOf}, {d.clubs} Vereine</span>
                <Btn small kind="primary" onClick={async () => { try { const ds = await api<DatasetFile>(`/api/datasets/${d.id}`); const r = validateDataset(ds); setReport(r); if (r.ok) { await storeDataset(ds); toast('Datensatz übernommen.', 'ok'); void refresh(); } } catch (e) { toast((e as Error).message, 'bad'); } }}>Übernehmen</Btn></div>
            ))}
          </div>
        </Card>
      </div>
      <Card title="Kadertabelle einfügen" icon="edit">
        <div className="stack">
          <p className="muted small" style={{ margin: 0 }}>Markieren Sie eine Kadertabelle, kopieren Sie sie und fügen Sie sie hier ein. Erkannt werden Name, Position, Alter oder Geburtsdatum, Nationalität, Marktwert und Vertragsende. Pro Einfügen wird ein Verein übernommen.</p>
          <div className="grid3">
            <label className="field"><span>Land</span><input type="text" value={country} onChange={(e) => setCountry(e.target.value)} /></label>
            <label className="field"><span>Liga</span><input type="text" value={league} onChange={(e) => setLeague(e.target.value)} /></label>
            <label className="field"><span>Ligastufe</span><input type="number" min={1} max={6} value={tier} onChange={(e) => setTier(Number(e.target.value))} /></label>
            <label className="field"><span>Verein</span><input type="text" value={club} onChange={(e) => setClub(e.target.value)} data-testid="paste-club" /></label>
            <label className="field"><span>Stadionkapazität (optional)</span><input type="text" value={cap} onChange={(e) => setCap(e.target.value)} /></label>
          </div>
          <textarea value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Zum Beispiel\nTorwart\nMax Mustermann\t28\tGER\t2,50 Mio. €\t30.06.2028'} data-testid="paste-area" />
          {preview && (
            <div className="small">
              <b>{preview.rows.length} Spieler erkannt</b>{preview.skipped ? `, ${preview.skipped} Zeilen übersprungen` : ''}.
              <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Name</th><th>Pos</th><th>Alter</th><th>Wert</th><th>Vertrag</th></tr></thead><tbody>
                {preview.rows.slice(0, 8).map((r, i) => <tr key={i}><td>{r.first} {r.last}</td><td>{mapPos(r.pos)}</td><td>{r.age ?? (r.born ? season - r.born : '')}</td><td>{r.value ? (r.value / 1e6).toFixed(2) + ' Mio.' : ''}</td><td>{r.until ? r.until + 1 : ''}</td></tr>)}
              </tbody></table></div>
            </div>
          )}
          <Btn kind="primary" onClick={() => void addPasted()} disabled={!preview?.rows.length} testid="paste-add">Verein übernehmen</Btn>
          {draft && (
            <Notice kind="ok">
              Entwurf „{draft.info.name}“ mit {draft.clubs.length} Vereinen und {draft.players.length} Spielern.
              <div className="row" style={{ marginTop: 6 }}>
                <Btn small kind="primary" onClick={async () => { const r = validateDataset(draft); setReport(r); if (r.ok) { await storeDataset(draft); await storage.kvSet('draft', null); toast('Datensatz gespeichert. Er steht jetzt bei Neue Karriere zur Auswahl.', 'ok'); void refresh(); } else toast('Der Entwurf ist noch nicht vollständig.', 'bad'); }}>Als Datensatz speichern</Btn>
                <Btn small onClick={() => downloadText(JSON.stringify(draft, null, 1), 'flutlicht_entwurf.json')}>Entwurf exportieren</Btn>
                <Btn small kind="danger" onClick={async () => { await storage.kvSet('draft', null); setDraft(null); }}>Entwurf verwerfen</Btn>
              </div>
            </Notice>
          )}
        </div>
      </Card>
      {report && (
        <Card title="Prüfbericht" icon="check">
          {report.errors.length ? <ul className="bad small">{report.errors.map((e, i) => <li key={i}>{e}</li>)}</ul> : <p className="ok small">Keine Fehler.</p>}
          {report.warnings.length > 0 && <ul className="warn small">{report.warnings.slice(0, 15).map((e, i) => <li key={i}>{e}</li>)}</ul>}
        </Card>
      )}
      {void parseCsv}
    </div>
  );
}
