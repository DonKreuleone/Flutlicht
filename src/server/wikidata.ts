// Stadionkapazitäten aus Wikidata. Die Daten stehen unter CC0 und dürfen frei weiterverwendet werden.
// Abfrage über den öffentlichen SPARQL-Dienst query.wikidata.org.

export interface VenueQuery { key: string; team: string; venue?: string; country: string }
export interface VenueResult { capacity: number; label: string; via: 'verein' | 'stadion' }

const COUNTRY_QIDS: Record<string, string[]> = {
  GER: ['Q183'], ENG: ['Q145', 'Q21'], ESP: ['Q29'], ITA: ['Q38'], FRA: ['Q142'], NED: ['Q55'], POR: ['Q45'],
};
const STOP = new Set(['fc', 'sv', 'bv', 'tsg', 'vfl', 'vfb', 'sc', 'cf', 'ac', 'as', 'ss', 'afc', 'club', 'de', 'del', 'la', 'the', 'football', 'futbol', 'calcio', 'rc', 'ud', 'cd', 'sd', 'rcd', 'ca', 'us', 'ogc', 'stade', 'olympique', 'fk', 'sk', 'if', 'tsv', 'e', 'v', 'ev', 'und', 'and', 'sport', 'sportverein', 'clube', 'futebol', 'sporting']);

export function norm(s: string): string[] {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w));
}
/** Ähnlichkeit zweier Namen über gemeinsame Wörter (0 bis 1). */
export function similarity(a: string, b: string): number {
  const A = new Set(norm(a)), B = new Set(norm(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.min(A.size, B.size);
}

async function sparql(query: string): Promise<any[]> {
  const url = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query);
  const r = await fetch(url, { headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'Flutlicht/0.1 (privates Fussballmanager-Spiel; Kapazitaetsabgleich)' } });
  if (!r.ok) throw new Error(`Wikidata antwortet mit ${r.status}`);
  const j = await r.json();
  return j?.results?.bindings ?? [];
}

/** Ermittelt Kapazitäten zu Vereinen. Zuerst über die Heimspielstätte des Vereins, sonst über den Stadionnamen. */
export async function fetchCapacities(items: VenueQuery[], log: (s: string) => void, run: (q: string) => Promise<any[]> = sparql): Promise<Map<string, VenueResult>> {
  const out = new Map<string, VenueResult>();
  const byCountry = new Map<string, VenueQuery[]>();
  for (const it of items) { const a = byCountry.get(it.country) ?? []; a.push(it); byCountry.set(it.country, a); }
  for (const [country, list] of byCountry) {
    const qids = COUNTRY_QIDS[country];
    if (!qids) continue;
    log(`Stadionkapazitäten ${country} aus Wikidata …`);
    let rows: any[] = [];
    try {
      rows = await run(`SELECT ?club ?clubLabel ?venueLabel ?cap WHERE {
  VALUES ?country { ${qids.map((q) => `wd:${q}`).join(' ')} }
  ?club wdt:P31 wd:Q476028; wdt:P17 ?country; wdt:P115 ?venue.
  ?venue wdt:P1083 ?cap.
  FILTER(?cap >= 3000)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de,en". }
}`);
    } catch (e) { log(`Wikidata nicht erreichbar (${(e as Error).message}).`); return out; }
    // je Verein die höchste gültige Kapazität der aktuellen Spielstätte
    const clubs = new Map<string, { label: string; venue: string; cap: number }>();
    for (const r of rows) {
      const cap = Math.round(Number(r.cap?.value));
      if (!Number.isFinite(cap) || cap < 1000 || cap > 150_000) continue;
      const id = r.club?.value;
      const prev = clubs.get(id);
      if (!prev || cap > prev.cap) clubs.set(id, { label: r.clubLabel?.value ?? '', venue: r.venueLabel?.value ?? '', cap });
    }
    const missing: VenueQuery[] = [];
    for (const it of list) {
      let best: { cap: number; label: string; s: number } | null = null;
      for (const c of clubs.values()) {
        const s = Math.max(similarity(it.team, c.label), it.venue ? similarity(it.venue, c.venue) * 0.98 : 0);
        if (s >= 0.75 && (!best || s > best.s || (s === best.s && c.cap > best.cap))) best = { cap: c.cap, label: c.venue, s };
      }
      if (best) out.set(it.key, { capacity: best.cap, label: best.label, via: 'verein' });
      else if (it.venue) missing.push(it);
    }
    // Rest über den genauen Stadionnamen suchen
    if (missing.length) {
      const names = [...new Set(missing.map((m) => m.venue!.trim()))].slice(0, 80);
      const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      try {
        const rows2 = await run(`SELECT ?name ?cap WHERE {
  VALUES ?name { ${names.flatMap((n) => [`"${esc(n)}"@de`, `"${esc(n)}"@en`]).join(' ')} }
  ?v rdfs:label ?name; wdt:P1083 ?cap.
}`);
        const caps = new Map<string, number>();
        for (const r of rows2) {
          const n = String(r.name?.value ?? '').toLowerCase();
          const cap = Math.round(Number(r.cap?.value));
          if (!Number.isFinite(cap) || cap < 1000 || cap > 150_000) continue;
          caps.set(n, Math.max(caps.get(n) ?? 0, cap));
        }
        for (const m of missing) {
          const cap = caps.get(m.venue!.trim().toLowerCase());
          if (cap) out.set(m.key, { capacity: cap, label: m.venue!, via: 'stadion' });
        }
      } catch (e) { log(`Stadionsuche in Wikidata fehlgeschlagen (${(e as Error).message}).`); }
    }
    log(`  ${list.filter((x) => out.has(x.key)).length} von ${list.length} Stadien gefunden.`);
  }
  return out;
}
