// Hauptmenü, neue Karriere und Spielstandverwaltung.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { S, go, newCareer, loadSlot, importText, toast, bump, cloudUpload, cloudDownload, cloudList, useApp, downloadText, askConfirm, askText } from '../store';
import { ccDelete, inClaude } from '../claudecloud';
import * as storage from '../storage';
import { Btn, Card, Notice, Seg, Strength, Money } from '../ui';
import { Icon, Crest } from '../icons';
import { generateSampleDataset, createGame, validateDataset, type DatasetFile, squadStrength, OBJ_NAMES, setObjective, CHALLENGES, type Game, SaveError, deserialize } from '../../engine';
import { getSession, api, ApiError } from '../api';

export interface StoredDataset { id: string; name: string; source: string; asOf: string; fictional: boolean; clubs: number; players: number }
export async function listDatasets(): Promise<StoredDataset[]> {
  return (await storage.kvGet<StoredDataset[]>('datasets')) ?? [];
}
export async function loadDataset(id: string): Promise<DatasetFile> {
  if (id === 'sample') return generateSampleDataset();
  const d = await storage.kvGet<DatasetFile>('ds:' + id);
  if (!d) throw new Error('Datensatz nicht gefunden.');
  return d;
}
export async function storeDataset(ds: DatasetFile): Promise<string> {
  const id = 'd' + Date.now().toString(36);
  await storage.kvSet('ds:' + id, ds);
  const list = await listDatasets();
  list.push({ id, name: ds.info.name, source: ds.info.source, asOf: ds.info.asOf, fictional: ds.info.fictional, clubs: ds.clubs.length, players: ds.players.length });
  await storage.kvSet('datasets', list);
  return id;
}

export function StartScreen() {
  const [slots, setSlots] = useState<storage.SlotMeta[] | null>(null);
  const [avail, setAvail] = useState(true);
  useEffect(() => { void storage.listSlots().then(setSlots); void storage.storageAvailable().then(setAvail); }, []);
  const last = storage.lsGet<string | null>('lastSlot', null);
  const lastMeta = slots?.find((s) => s.id === last) ?? slots?.[0];
  const fileRef = useRef<HTMLInputElement>(null);
  // Neuerer Stand in der Cloud im Claude-Konto, etwa vom Rechner, wenn hier das Handy ist
  const a = useApp();
  const [fresh, setFresh] = useState<any | null>(null);
  useEffect(() => {
    if (a.claudeCloud !== true || !slots) return;
    let gone = false;
    void cloudList().then((list) => {
      if (gone) return;
      const f = list.find((c) => { const l = slots.find((x) => x.id === c.slot); return !l || (l.cloud?.rev ?? 0) < c.rev; });
      setFresh(f ?? null);
    }).catch(() => {});
    return () => { gone = true; };
  }, [a.claudeCloud, slots]);
  return (
    <div className="start">
      <div className="panel">
        <div className="logo">Flutlicht</div>
        <div className="sub">Der Fußballmanager für Handy und Rechner</div>
        {!avail && <Notice kind="warn">Dieser Browser erlaubt keine dauerhafte Speicherung (zum Beispiel im privaten Modus). Spielstände gehen beim Schließen verloren. Nutzen Sie Export oder ein normales Browserfenster.</Notice>}
        {lastMeta && (
          <button className="btn flood big" onClick={() => void loadSlot(lastMeta.id)} data-testid="continue">
            <Icon name="play" /> Fortsetzen
            <span className="small" style={{ fontWeight: 400 }}>{lastMeta.career}, {lastMeta.clubName}, {lastMeta.label}</span>
          </button>
        )}
        {fresh && (
          <button className="btn flood big" data-testid="continue-cloud" onClick={async () => {
            try {
              const l = slots?.find((x) => x.id === fresh.slot);
              const id = await cloudDownload(fresh.slot, !!(l && l.dirty));
              toast('Cloud-Spielstand übernommen.', 'ok');
              await loadSlot(id);
            } catch (e) { toast((e as Error).message, 'bad'); }
          }}>
            <Icon name="cloud" /> Aus der Cloud fortsetzen
            <span className="small" style={{ fontWeight: 400 }}>{fresh.meta?.career}, {fresh.meta?.clubName}, {fresh.meta?.label}{fresh.device ? `, zuletzt auf ${fresh.device}` : ''}</span>
          </button>
        )}
        <button className="btn primary big" onClick={() => go('new')} data-testid="new-career"><Icon name="plus" /> Neue Karriere</button>
        <div className="grid2" style={{ gap: 10 }}>
          <button className="btn" onClick={() => go('slots')} data-testid="open-slots"><Icon name="save" /> Spielstände ({slots?.length ?? 0})</button>
          <button className="btn" onClick={() => go('online')}><Icon name="online" /> Online mit Freunden</button>
          <button className="btn" onClick={() => fileRef.current?.click()}><Icon name="import" /> Spielstand importieren</button>
          <button className="btn" onClick={() => go('help')}><Icon name="help" /> Anleitung</button>
        </div>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try { const id = await importText(await f.text(), f.name.replace(/\.flutlicht\.json$|\.json$/, '')); toast('Spielstand importiert.', 'ok'); if (id) await loadSlot(id); }
          catch (err) { toast(err instanceof SaveError ? err.message : `Import fehlgeschlagen. ${(err as Error).message}`, 'bad'); }
        }} />
        <div className="row" style={{ justifyContent: 'center', gap: 16 }}>
          <button className="btn ghost small" style={{ color: 'inherit' }} onClick={() => go('data')}><Icon name="data" size={16} /> Datenquellen</button>
          <button className="btn ghost small" style={{ color: 'inherit' }} onClick={() => go('settings')}><Icon name="settings" size={16} /> Einstellungen</button>
        </div>
        <p className="sub small">Eigenständiges Spiel, inspiriert von klassischen Fußballmanagern. Der mitgelieferte Datensatz ist vollständig fiktiv.</p>
      </div>
    </div>
  );
}

export function NewCareerScreen() {
  const [step, setStep] = useState(0);
  const [dsList, setDsList] = useState<StoredDataset[]>([]);
  const [dsId, setDsId] = useState('sample');
  const [ds, setDs] = useState<DatasetFile | null>(null);
  const [manager, setManager] = useState(storage.lsGet('managerName', ''));
  const [career, setCareer] = useState('');
  const [diff, setDiff] = useState<0 | 1 | 2>(1);
  const [active, setActive] = useState<string[]>([]);
  const [league, setLeague] = useState('');
  const [club, setClub] = useState('');
  const [challenge, setChallenge] = useState('');
  const [preview, setPreview] = useState<Game | null>(null);
  useEffect(() => { void listDatasets().then(setDsList); }, []);
  useEffect(() => {
    let alive = true;
    void loadDataset(dsId).then((d) => {
      if (!alive) return;
      setDs(d);
      const first = d.countries[0]?.id;
      setActive(first ? [first] : []);
      setLeague(d.countries[0]?.leagues[0]?.id ?? '');
      setClub('');
    }).catch((e) => toast((e as Error).message, 'bad'));
    return () => { alive = false; };
  }, [dsId]);
  // Vorschau einer Welt zur Vereinswahl (ohne Mensch), damit Stärke und Ziel sichtbar sind
  useEffect(() => {
    if (!ds || step < 2) return;
    try {
      const g = createGame(ds, { name: 'Vorschau', managerName: 'x', club: ds.clubs[0].id, active, difficulty: diff, seed: 1 });
      for (const c of Object.values(g.clubs)) setObjective(g, c);
      setPreview(g);
    } catch (e) { toast((e as Error).message, 'bad'); }
  }, [ds, step >= 2]);
  const clubs = useMemo(() => (preview ? Object.values(preview.clubs).filter((c) => c.league === league).sort((a, b) => b.rep - a.rep) : []), [preview, league]);
  const start = async () => {
    if (!ds || !club) return;
    try {
      S.busy = 'Welt wird erstellt';
      bump();
      await new Promise((r) => setTimeout(r, 30));
      storage.lsSet('managerName', manager);
      const g = createGame(ds, { name: career || `${ds.clubs.find((c) => c.id === club)?.name} ${new Date().getFullYear()}`, managerName: manager || 'Manager', club, active: active.length ? active : [ds.clubs.find((c) => c.id === club)!.country], difficulty: diff, challenge: challenge || undefined });
      await newCareer(g, g.name);
      toast('Viel Erfolg in Ihrer neuen Karriere!', 'ok');
    } catch (e) {
      toast(`Die Karriere konnte nicht erstellt werden. ${(e as Error).message}`, 'bad');
    } finally { S.busy = null; bump(); }
  };
  const countries = ds?.countries ?? [];
  return (
    <div className="main" style={{ maxWidth: 980 }}>
      <div className="row" style={{ marginBottom: 12 }}>
        <Btn icon="back" kind="ghost" onClick={() => (step ? setStep(step - 1) : go('start'))} title="Zurück" />
        <h1 className="grow" style={{ margin: 0 }}>Neue Karriere</h1>
        <span className="muted">Schritt {step + 1} von 3</span>
      </div>
      {step === 0 && (
        <div className="stack">
          <Card title="Datensatz" icon="data">
            <div className="stack">
              {[{ id: 'sample', name: 'Fiktiver Beispieldatensatz Europa', source: 'Flutlicht', asOf: 'fiktiv', fictional: true, clubs: 134, players: 3400 } as StoredDataset, ...dsList].map((d) => (
                <label key={d.id} className="row card" style={{ cursor: 'pointer', borderColor: dsId === d.id ? 'var(--turf3)' : undefined }}>
                  <input type="radio" name="ds" checked={dsId === d.id} onChange={() => setDsId(d.id)} />
                  <div className="grow"><b>{d.name}</b><div className="muted small">Quelle {d.source}, Datenstand {d.asOf}, {d.clubs} Vereine, {d.players} Spieler</div></div>
                  {d.fictional ? <span className="tag">fiktiv</span> : <span className="tag">echte Daten</span>}
                </label>
              ))}
              <Notice>Eigene Daten können unter Datenquellen importiert werden. Eine Karriere friert den Datenstand beim Start ein, spätere Datenupdates verändern sie nicht.</Notice>
            </div>
          </Card>
          <Card title="Manager" icon="staff">
            <div className="grid2">
              <label className="field"><span>Ihr Name</span><input type="text" value={manager} onChange={(e) => setManager(e.target.value)} placeholder="z. B. André" data-testid="manager-name" /></label>
              <label className="field"><span>Name der Karriere</span><input type="text" value={career} onChange={(e) => setCareer(e.target.value)} placeholder="z. B. Meine erste Saison" data-testid="career-name" /></label>
            </div>
            <div style={{ marginTop: 12 }}>
              <div className="small muted" style={{ marginBottom: 4 }}>Schwierigkeit</div>
              <Seg options={[[0, 'Leicht'], [1, 'Normal'], [2, 'Schwer']]} value={diff} onChange={(v) => setDiff(v as 0 | 1 | 2)} />
              <p className="muted small">Beeinflusst Sponsoreneinnahmen, Kreditzinsen, Zuschauerinteresse und die Geduld des Vorstands.</p>
            </div>
          </Card>
          <Btn kind="primary" big icon="next" onClick={() => setStep(1)} disabled={!ds} testid="step-next">Weiter</Btn>
        </div>
      )}
      {step === 1 && ds && (
        <div className="stack">
          <Card title="Aktiv verwaltete Länder" icon="online">
            <p className="muted small">In aktiven Ländern wird jedes Spiel vollständig mit Ticker simuliert. Andere Länder laufen als schnelle Hintergrundligen mit denselben Regeln für Finanzen, Kader und Transfers. Ihr eigenes Land wird immer aktiv simuliert.</p>
            <div className="stack">
              {countries.map((c) => (
                <label key={c.id} className="row" style={{ minHeight: 44 }}>
                  <input type="checkbox" checked={active.includes(c.id)} onChange={(e) => setActive(e.target.checked ? [...active, c.id] : active.filter((x) => x !== c.id))} />
                  <b className="grow">{c.name}</b><span className="muted small">{c.leagues.map((l) => l.short ?? l.name).join(', ')}</span>
                </label>
              ))}
            </div>
          </Card>
          <Btn kind="primary" big icon="next" onClick={() => setStep(2)} testid="step-next">Weiter zur Vereinswahl</Btn>
        </div>
      )}
      {step === 2 && ds && (
        <div className="stack">
          <Card title="Liga wählen" icon="table">
            <select value={league} onChange={(e) => { setLeague(e.target.value); setClub(''); }} data-testid="league-select">
              {countries.map((c) => <optgroup key={c.id} label={c.name}>{c.leagues.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}
            </select>
          </Card>
          <Card title="Verein wählen" icon="club" flush>
            {!preview ? <div className="empty">Welt wird vorbereitet …</div> : (
              <div className="list" data-testid="club-list">
                {clubs.map((c) => {
                  const st = squadStrength(preview, c.id);
                  return (
                    <button key={c.id} className={`item click btn ghost`} style={{ justifyContent: 'flex-start', borderRadius: 0, background: club === c.id ? 'rgba(244,196,48,.2)' : undefined }} onClick={() => setClub(c.id)} data-club={c.id}>
                      <Crest name={c.name} colors={c.col} size={28} src={c.crest} />
                      <div className="grow" style={{ textAlign: 'left' }}><b>{c.name}</b><div className="muted small">Ziel {OBJ_NAMES[c.board.obj]} · {c.stadium.standing + c.stadium.seated + c.stadium.vip} Plätze · Konto <Money v={c.fin.bal} /></div></div>
                      <Strength v={st} />
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
          <Card title="Herausforderung (freiwillig)" icon="cup">
            <div className="challenge-grid" role="radiogroup" aria-label="Herausforderung">
              <button role="radio" aria-checked={!challenge} className={`challenge${!challenge ? ' on' : ''}`} onClick={() => setChallenge('')}><b>Freie Karriere</b><span>Ganz normal mit dem Saisonziel des Vorstands.</span></button>
              {CHALLENGES.map((c) => (
                <button key={c.id} role="radio" aria-checked={challenge === c.id} className={`challenge${challenge === c.id ? ' on' : ''}`} onClick={() => setChallenge(c.id)} data-testid={`challenge-${c.id}`}>
                  <b>{c.name}</b><span>{c.desc}</span><em>Ziel {c.goal}</em>
                </button>
              ))}
            </div>
          </Card>
          <div className="row">
            <Btn kind="flood" big icon="play" onClick={() => void start()} disabled={!club} testid="start-career">Karriere starten</Btn>
            {!club && <span className="muted">Bitte einen Verein auswählen.</span>}
          </div>
        </div>
      )}
    </div>
  );
}

export function SlotsScreen() {
  const a = useApp();
  const [slots, setSlots] = useState<storage.SlotMeta[]>([]);
  const [cloud, setCloud] = useState<any[] | null>(null);
  const [cloudErr, setCloudErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const session = getSession();
  // Cloud im Claude-Konto, wenn kein Flutlicht-Server angemeldet ist und die Seite in Claude läuft
  const cc = !session && a.claudeCloud === true;
  const anyCloud = !!session || cc;
  const refresh = async () => {
    setSlots(await storage.listSlots());
    if (anyCloud) {
      try { setCloud(await cloudList()); setCloudErr(''); } catch (e) { setCloudErr((e as Error).message); setCloud(null); }
    }
  };
  useEffect(() => { void refresh(); }, [a.lastSave?.at, a.cloudTick, cc]);
  const exportSlot = async (s: storage.SlotMeta) => {
    const t = await storage.readText(s.id);
    if (t) downloadText(t, `Flutlicht_${s.career.replace(/[^\wäöüÄÖÜß-]+/g, '_')}_${s.season}.flutlicht.json`);
  };
  return (
    <div className="stack" style={{ maxWidth: 980 }}>
      <div className="row"><h1 className="grow" style={{ margin: 0 }}>Spielstände</h1>
        {!a.game && <Btn icon="back" onClick={() => go('start')}>Hauptmenü</Btn>}
      </div>
      <Notice>Jede Karriere hat ihren eigenen Speicherplatz. Das Spiel speichert automatisch nach jedem Spieltag und nach wichtigen Entscheidungen. Zu jedem Spielstand wird zusätzlich der vorherige gültige Stand als Sicherung aufbewahrt.</Notice>
      <Card title="Auf diesem Gerät" icon="save" flush right={<Btn small icon="import" onClick={() => fileRef.current?.click()} testid="import-file">Datei importieren</Btn>}>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden data-testid="import-input" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try { await importText(await f.text(), f.name.replace(/\.flutlicht\.json$|\.json$/, '')); toast('Spielstand importiert.', 'ok'); void refresh(); }
          catch (err) { toast(err instanceof SaveError ? `Import abgelehnt. ${err.message}` : `Import fehlgeschlagen. ${(err as Error).message}`, 'bad'); }
        }} />
        {!slots.length && <div className="empty">Noch keine Spielstände vorhanden.</div>}
        <div className="list" data-testid="slot-list">
          {slots.map((s) => (
            <div key={s.id} className="item" data-slot={s.id}>
              <Icon name={s.mode === 'online' ? 'online' : 'save'} />
              <div className="grow" style={{ minWidth: 0 }}>
                <b className="slot-name">{s.career}</b> {a.slot === s.id && <span className="tag">aktiv</span>} {s.cheat && <span className="tag">Schummelmodus</span>}
                <div className="muted small">{s.clubName}, Saison {s.season}/{String(s.season + 1).slice(2)}, {s.label}</div>
                <div className="muted small">Gespeichert {new Date(s.savedAt).toLocaleString('de-DE')} · {(s.bytes / 1024 / 1024).toFixed(1)} MB · {s.cloud ? (s.dirty ? 'Cloud nicht aktuell' : `Cloud aktuell (Version ${s.cloud.rev})`) : 'nur lokal'}</div>
              </div>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <Btn small kind="primary" icon="play" onClick={() => void loadSlot(s.id)} testid="load-slot">Laden</Btn>
                <Btn small icon="edit" title="Umbenennen" onClick={async () => { const n = await askText('Neuer Name der Karriere', s.career); if (n) { await storage.setMeta(s.id, { career: n }); if (S.slot === s.id) { S.slotName = n; bump(); } void refresh(); } }} />
                <Btn small icon="export" title="Als Datei exportieren" onClick={() => void exportSlot(s)} testid="export-slot" />
                {anyCloud && <Btn small icon="cloud" title="In die Cloud hochladen" onClick={async () => { try { const r = await cloudUpload(s.id, false); if (r === 'ok') toast('In der Cloud gesichert.', 'ok'); void refresh(); } catch (e) { toast((e as Error).message, 'bad'); } }} />}
                <Btn small icon="trash" kind="danger" title="Löschen" onClick={async () => { if (a.slot === s.id) { toast('Der aktive Spielstand kann nicht gelöscht werden.', 'bad'); return; } if (await askConfirm(`Spielstand „${s.career}“ wirklich löschen? Das kann nicht rückgängig gemacht werden.`, 'Löschen')) { await storage.deleteSlot(s.id); void refresh(); } }} />
              </div>
            </div>
          ))}
        </div>
      </Card>
      {a.game && !a.online && (
        <Card title="Aktuelle Karriere" icon="save">
          <div className="row">
            <Btn kind="primary" icon="save" onClick={async () => { const { saveNow } = await import('../store'); await saveNow(true); void refresh(); }} testid="save-now">Jetzt speichern</Btn>
            <Btn icon="save" onClick={async () => {
              const n = await askText('Name des neuen Speicherplatzes', `${S.slotName} Kopie`);
              if (!n || !S.game) return;
              S.slot = storage.newSlotId(); S.slotName = n;
              const { saveNow } = await import('../store'); await saveNow(true); void refresh();
            }}>Speichern unter …</Btn>
          </div>
        </Card>
      )}
      <Card title={cc ? 'Cloud im Claude-Konto' : 'Cloud'} icon="cloud" flush testid="cloud-card">
        {cc && <div style={{ padding: '12px 14px 0' }} className="muted small">Ihre Spielstände liegen privat in Ihrem Claude-Konto. Öffnen Sie Flutlicht auf einem anderen Gerät in Claude, zum Beispiel in der Claude-App auf dem Handy, und laden Sie die Karriere hier mit „Auf dieses Gerät“. Gesichert wird automatisch nach jedem Speichern, mit dem Wolkenknopf auch sofort.</div>}
        {!anyCloud ? (
          <div style={{ padding: 14 }} className="stack">
            {inClaude() && a.claudeCloud === null ? <p className="muted" style={{ margin: 0 }}>Verbindung zur Cloud im Claude-Konto wird hergestellt …</p> : inClaude() ? (
              <p className="muted" style={{ margin: 0 }}>Die Cloud im Claude-Konto ist in dieser Ansicht nicht verfügbar. Bitte in Claude anmelden und Flutlicht dort öffnen, wo Sie es selbst veröffentlicht oder freigegeben bekommen haben.</p>
            ) : (<>
              <p className="muted" style={{ margin: 0 }}>Mit einem Benutzerkonto auf Ihrem Flutlicht-Server sichern Sie Karrieren und spielen auf Smartphone und Rechner weiter. Der Server läuft auf Ihrem Rechner, das Smartphone muss dafür im selben WLAN sein und Flutlicht über die Adresse Ihres Rechners öffnen. Ohne Konto bleibt alles auf diesem Gerät.</p>
              <div><Btn icon="online" onClick={() => go('online')}>Anmelden oder registrieren</Btn></div>
            </>)}
          </div>
        ) : cloudErr ? <div style={{ padding: 14 }}><Notice kind="warn">{cloudErr}</Notice></div> : !cloud ? <div className="empty">Lädt …</div> : !cloud.length ? <div className="empty">In der Cloud liegen noch keine Spielstände.</div> : (
          <div className="list">
            {cloud.map((c) => {
              const local = slots.find((s) => s.id === c.slot);
              return (
                <div key={c.slot} className="item">
                  <Icon name="cloud" />
                  <div className="grow"><b>{c.meta?.career}</b><div className="muted small">{c.meta?.clubName}, Saison {c.meta?.season}, {c.meta?.label} · Version {c.rev} · von {c.device} am {new Date(c.updatedAt).toLocaleString('de-DE')}</div></div>
                  <Btn small icon="import" onClick={async () => {
                    try {
                      if (local && local.dirty && local.cloud?.rev !== c.rev) {
                        if (!(await askConfirm('Auf diesem Gerät gibt es ungesicherten Fortschritt zu dieser Karriere. Die Cloud-Version wird als Kopie gespeichert, damit nichts verloren geht. Fortfahren?', 'Fortfahren'))) return;
                        await cloudDownload(c.slot, true);
                      } else await cloudDownload(c.slot, false);
                      toast('Cloud-Spielstand übernommen.', 'ok');
                      void refresh();
                    } catch (e) { toast((e as Error).message, 'bad'); }
                  }} testid="cloud-load">Auf dieses Gerät</Btn>
                  {cc && <Btn small icon="trash" kind="danger" title="Aus der Cloud löschen" onClick={async () => { if (!(await askConfirm(`Cloud-Spielstand „${c.meta?.career ?? c.slot}“ löschen? Auf diesem Gerät bleibt er erhalten.`, 'Löschen'))) return; try { await ccDelete(c.slot); const m = await storage.getMeta(c.slot); if (m) await storage.setMeta(c.slot, { cloud: null }); toast('Aus der Cloud gelöscht.', 'ok'); void refresh(); } catch (e) { toast((e as Error).message, 'bad'); } }} />}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

export { ApiError, deserialize };
