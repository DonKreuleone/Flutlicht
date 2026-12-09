// Import berechtigt bereitgestellter Daten (JSON oder CSV) in das Datensatzformat.
import type { DatasetFile, DsClub, DsCountry, DsPlayer } from './dataset';
import { mapPos } from './world';
import { ATTR_KEYS } from './types';

export interface ImportReport { ok: boolean; errors: string[]; warnings: string[]; dataset?: DatasetFile }

export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

function num(s: string | undefined): number | undefined {
  if (s === undefined) return undefined;
  let t = s.trim().replace(/[€\s]/g, '');
  if (!t) return undefined;
  let mult = 1;
  if (/mio\.?$/i.test(t)) { mult = 1_000_000; t = t.replace(/mio\.?$/i, ''); }
  else if (/(tsd\.?|k)$/i.test(t)) { mult = 1_000; t = t.replace(/(tsd\.?|k)$/i, ''); }
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(',', '.');
  const v = parseFloat(t);
  return Number.isFinite(v) ? v * mult : undefined;
}

function slug(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
}

/**
 * CSV-Format (eine Zeile pro Spieler, Trennzeichen Semikolon oder Komma):
 * land;liga;liga_stufe;verein;vorname;nachname;position;geburtsjahr;nationalitaet;marktwert;vertrag_bis;gehalt
 * Optional: alter statt geburtsjahr, sowie Attributspalten gk,def,pas,tec,pac,sho,hea,sta und potenzial.
 */
export function csvToDataset(text: string, info: { name: string; source: string; asOf: string; license: string; season: number }): ImportReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rows = parseCsv(text);
  if (rows.length < 2) return { ok: false, errors: ['Die CSV-Datei enthält keine Datenzeilen.'], warnings };
  const head = rows[0].map((h) => h.trim().toLowerCase().replace(/^﻿/, ''));
  const col = (...names: string[]) => names.map((n) => head.indexOf(n)).find((i) => i >= 0) ?? -1;
  const ix = {
    land: col('land', 'country'), liga: col('liga', 'league'), stufe: col('liga_stufe', 'stufe', 'tier'), verein: col('verein', 'club'),
    vorname: col('vorname', 'first'), nachname: col('nachname', 'last', 'name'), pos: col('position', 'pos'), born: col('geburtsjahr', 'born'),
    alter: col('alter', 'age'), nat: col('nationalitaet', 'nationalität', 'nat'), wert: col('marktwert', 'value'), vertrag: col('vertrag_bis', 'contract'),
    gehalt: col('gehalt', 'salary'), pot: col('potenzial', 'pot'),
  };
  for (const k of ['land', 'liga', 'verein', 'nachname', 'pos'] as const) if (ix[k] < 0) errors.push(`Pflichtspalte „${k === 'pos' ? 'position' : k}“ fehlt.`);
  if (errors.length) return { ok: false, errors, warnings };
  const countries = new Map<string, DsCountry>();
  const clubs = new Map<string, DsClub>();
  const players: DsPlayer[] = [];
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const get = (k: number) => (k >= 0 ? (r[k] ?? '').trim() : '');
    const land = get(ix.land);
    const liga = get(ix.liga);
    const verein = get(ix.verein);
    const last = get(ix.nachname);
    const posRaw = get(ix.pos);
    if (!land || !liga || !verein || !last) { warnings.push(`Zeile ${line} übersprungen, Pflichtangaben fehlen.`); return; }
    const pos = mapPos(posRaw);
    if (!pos) { warnings.push(`Zeile ${line} übersprungen, unbekannte Position „${posRaw}“.`); return; }
    const cid = slug(land).slice(0, 3).toUpperCase() || 'XXX';
    let country = countries.get(cid);
    if (!country) { country = { id: cid, name: land, leagues: [], cup: { name: `Landespokal ${land}`, short: 'Pokal' } }; countries.set(cid, country); }
    const lid = `${cid}-${slug(liga)}`;
    if (!country.leagues.some((l) => l.id === lid)) {
      const tier = num(get(ix.stufe)) ?? country.leagues.length + 1;
      country.leagues.push({ id: lid, name: liga, tier: Math.round(tier) });
    }
    const clubId = `${lid}-${slug(verein)}`;
    if (!clubs.has(clubId)) clubs.set(clubId, { id: clubId, name: verein, short: verein.length > 12 ? verein.slice(0, 11) + '.' : verein, country: cid, league: lid });
    const attr: Record<string, number> = {};
    for (const k of ATTR_KEYS) { const c = head.indexOf(k); const v = c >= 0 ? num(r[c]) : undefined; if (v !== undefined) attr[k] = v; }
    const born = num(get(ix.born));
    const alter = num(get(ix.alter));
    players.push({
      first: get(ix.vorname), last, pos, club: clubId, nat: get(ix.nat) || undefined,
      born: born ? Math.round(born) : undefined, age: alter ? Math.round(alter) : undefined,
      value: num(get(ix.wert)), contractUntil: (() => { const v = get(ix.vertrag); const m = v.match(/(\d{4})/); return m ? parseInt(m[1], 10) - 1 : undefined; })(),
      salary: num(get(ix.gehalt)), pot: num(get(ix.pot)), attr: Object.keys(attr).length ? attr : undefined,
    });
  });
  // Ligastufen und Auf- und Abstieg ableiten
  for (const c of countries.values()) {
    c.leagues.sort((a, b) => a.tier - b.tier);
    c.leagues.forEach((l, i) => {
      l.tier = i + 1;
      const hasLower = i < c.leagues.length - 1;
      l.relegate = hasLower ? 2 : 0;
      l.promote = i > 0 ? 2 : 0;
      l.euro = i === 0 ? 2 : 0;
    });
  }
  const ds: DatasetFile = {
    format: 'flutlicht-dataset', version: 1,
    info: { name: info.name, source: info.source, asOf: info.asOf, fictional: false, license: info.license, season: info.season },
    countries: [...countries.values()], clubs: [...clubs.values()], players,
  };
  const rep = validateDataset(ds);
  rep.warnings.unshift(...warnings);
  return rep;
}

export function validateDataset(ds: DatasetFile): ImportReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!ds || ds.format !== 'flutlicht-dataset') return { ok: false, errors: ['Kein Flutlicht-Datensatz (Feld format fehlt).'], warnings };
  if (ds.version !== 1) errors.push(`Datensatzversion ${ds.version} wird nicht unterstützt.`);
  if (!ds.info?.name || !ds.info?.source || !ds.info?.asOf) errors.push('Angaben zu Name, Quelle und Datenstand sind Pflicht.');
  if (!ds.info?.license) warnings.push('Keine Lizenzangabe. Bitte nur Daten verwenden, für die Sie eine Nutzungserlaubnis haben.');
  if (typeof ds.info?.season !== 'number') errors.push('Die Startsaison (info.season) fehlt.');
  if (!Array.isArray(ds.countries) || !ds.countries.length) errors.push('Keine Länder enthalten.');
  if (!Array.isArray(ds.clubs) || !Array.isArray(ds.players)) errors.push('Vereine oder Spieler fehlen.');
  if (errors.length) return { ok: false, errors, warnings };
  const leagueIds = new Set<string>();
  for (const c of ds.countries) for (const l of c.leagues) leagueIds.add(l.id);
  const perLeague = new Map<string, number>();
  const clubIds = new Set<string>();
  for (const c of ds.clubs) {
    if (!leagueIds.has(c.league)) errors.push(`Verein ${c.name} gehört zu unbekannter Liga ${c.league}.`);
    if (clubIds.has(c.id)) errors.push(`Vereins-ID ${c.id} ist doppelt.`);
    clubIds.add(c.id);
    perLeague.set(c.league, (perLeague.get(c.league) ?? 0) + 1);
  }
  for (const [l, n] of perLeague) if (n < 4) errors.push(`Liga ${l} hat nur ${n} Vereine (mindestens 4).`);
  const perClub = new Map<string, number>();
  for (const p of ds.players) {
    if (p.club && !clubIds.has(p.club)) { errors.push(`Spieler ${p.last} gehört zu unbekanntem Verein.`); if (errors.length > 20) break; }
    if (!mapPos(String(p.pos))) warnings.push(`Unbekannte Position bei ${p.last}.`);
    if (p.club) perClub.set(p.club, (perClub.get(p.club) ?? 0) + 1);
  }
  for (const c of ds.clubs) {
    const n = perClub.get(c.id) ?? 0;
    if (n < 14) errors.push(`${c.name} hat nur ${n} Spieler (mindestens 14 für einen spielbaren Kader).`);
    else if (n < 18) warnings.push(`${c.name} hat nur ${n} Spieler.`);
  }
  return { ok: errors.length === 0, errors: errors.slice(0, 30), warnings: warnings.slice(0, 50), dataset: ds };
}
