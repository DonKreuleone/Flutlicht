// Kennzahlen und Beschreibung zu jedem Objekt auf dem Vereinsgelände für die Detailansicht.
import { BUILDS, ROAD_NAMES, capacity, coefOf, fmtMoney, youthQuality, type BuildKind, type Club, type Game } from '../../engine';

export interface FacilityInfo {
  title: string;
  kicker: string;
  level?: [number, number];
  lines: [string, string][];
  effect: string;
}

const n = (v: number) => Math.round(v).toLocaleString('de-DE');
const pct = (v: number) => `${Math.round(v * 100)} %`;

export function facilityInfo(g: Game | null, club: Club, k: BuildKind): FacilityInfo {
  const s = club.stadium;
  const cap = capacity(club);
  const coef = g ? coefOf(g, club) : 1;
  const sold = (seats: number, price: number) => fmtMoney(seats * price);
  switch (k) {
    case 'steh': return {
      title: 'Stehplatztribünen', kicker: 'Kurven und Hintertortribünen',
      lines: [['Stehplätze', n(s.standing)], ['Anteil am Stadion', pct(cap ? s.standing / cap : 0)], ['Ticketpreis', `${club.prices.standing} €`], ['Ausverkauft pro Spiel', sold(s.standing, club.prices.standing)], ['Unterhalt pro Saison', fmtMoney(s.standing * 5)]],
      effect: 'Die Heimat der treuen Fans. Volle Kurven sorgen für Stimmung und günstige Plätze halten die Nachfrage hoch.',
    };
    case 'sitz': return {
      title: s.name, kicker: 'Haupttribüne und Gegengerade',
      lines: [['Gesamtkapazität', n(cap)], ['Sitzplätze', n(s.seated)], ['davon überdacht', n(s.covered)], ['Ticketpreis', `${club.prices.seated} €`], ['Ausverkauft pro Spiel', sold(s.seated, club.prices.seated)], ['Unterhalt pro Saison', fmtMoney(s.seated * 5)]],
      effect: cap >= 100_000 ? 'Ein Fußballtempel von Weltrang. Mehr Plätze gibt es nirgends.' : cap >= 60_000 ? 'Eine echte Arena mit internationalem Flair.' : 'Mehr Sitzplätze bedeuten höhere Ticketeinnahmen pro Spiel.',
    };
    case 'dach': return {
      title: 'Überdachung', kicker: 'Komfort bei jedem Wetter', level: [Math.round((s.seated ? s.covered / s.seated : 0) * 10), 10],
      lines: [['Überdachte Sitzplätze', n(s.covered)], ['Anteil', pct(s.seated ? s.covered / s.seated : 0)], ['Bauweise', cap >= 42_000 ? 'umlaufendes Ringdach' : 'Tribünendächer']],
      effect: 'Überdachte Plätze steigern die Nachfrage nach Sitzplätzen spürbar.',
    };
    case 'vip': return {
      title: 'VIP-Logen und Business-Seats', kicker: 'Premiumbereich',
      lines: [['VIP-Plätze', n(s.vip)], ['Ticketpreis', `${club.prices.vip} €`], ['Ausverkauft pro Spiel', sold(s.vip, club.prices.vip)], ['Unterhalt pro Saison', fmtMoney(s.vip * 35)]],
      effect: 'Logen bringen pro Platz am meisten Geld. Die Nachfrage wächst mit dem Ansehen des Vereins.',
    };
    case 'rasen': return {
      title: 'Spielfeld', kicker: 'Rasen und Untergrund', level: [s.pitch, 5],
      lines: [['Rasenqualität', `Stufe ${s.pitch} von 5`], ['Komfortbonus', `+${(s.pitch - 1) * 2} %`]],
      effect: 'Ein perfekter Rasen macht Zuschauer zufriedener und sieht bei jedem Heimspiel gut aus.',
    };
    case 'flutlicht': return {
      title: 'Flutlicht', kicker: 'Abendspiele', level: [s.lights ? 1 : 0, 1],
      lines: [['Anlage', s.lights ? (cap >= 42_000 ? 'im Dachring integriert' : 'vier Masten') : 'fehlt'], ['Unterhalt pro Saison', s.lights ? fmtMoney(60_000) : '-'], ['Komfortbonus', s.lights ? '+3 %' : '-']],
      effect: 'Flutlichtspiele sorgen für besondere Atmosphäre und mehr Zuschauer.',
    };
    case 'anzeige': return {
      title: 'Anzeigetafel', kicker: 'Videowand', level: [s.board ? 1 : 0, 1],
      lines: [['Anlage', s.board ? (cap >= 50_000 && cap >= 42_000 ? 'Videowürfel unter dem Dach' : 'Videowand') : 'fehlt'], ['Komfortbonus', s.board ? '+2 %' : '-']],
      effect: 'Wiederholungen und Spielstände für alle Ränge.',
    };
    case 'fanshop': return {
      title: s.shop >= 3 ? 'Fanwelt' : 'Fanshop', kicker: 'Merchandising', level: [s.shop, 3],
      lines: [['Ausbaustufe', `${s.shop} von 3`], ['Fanartikel etwa', `${fmtMoney(club.fans * 1.5 * (1 + 0.35 * s.shop) * coef)} pro Woche`], ['Unterhalt pro Saison', fmtMoney(s.shop * 40_000)]],
      effect: 'Trikots, Schals und Souvenirs. Je größer der Shop, desto mehr Umsatz mit jedem Fan.',
    };
    case 'gastro': return {
      title: ['Gastronomie', 'Imbiss', 'Restaurant', 'Vereinsheim mit Biergarten'][s.food], kicker: 'Essen und Trinken', level: [s.food, 3],
      lines: [['Ausbaustufe', `${s.food} von 3`], ['Umsatz pro Zuschauer', `${(1.2 + 1.3 * s.food).toFixed(2).replace('.', ',')} €`], ['Unterhalt pro Saison', fmtMoney(s.food * 40_000)]],
      effect: 'Jeder Stadionbesucher gibt an Spieltagen Geld für Essen und Getränke aus.',
    };
    case 'parken': return {
      title: s.parking >= 3 ? 'Parkhäuser' : 'Parkplätze', kicker: 'Anreise', level: [s.parking, 3],
      lines: [['Ausbaustufe', `${s.parking} von 3`], ['Parkgebühr pro Zuschauer', `${(0.25 * s.parking).toFixed(2).replace('.', ',')} €`], ['Komfortbonus', `+${s.parking * 2} %`], ['Unterhalt pro Saison', fmtMoney(s.parking * 40_000)]],
      effect: 'Gute Parkmöglichkeiten bringen Einnahmen und machen den Stadionbesuch bequemer.',
    };
    case 'strasse': return {
      title: ROAD_NAMES[s.road], kicker: 'Verkehrsanbindung', level: [s.road, 2],
      lines: [['Anbindung', ROAD_NAMES[s.road]], ['Komfortbonus', `+${s.road * 5} %`]],
      effect: s.road >= 2 ? 'Eigene Autobahnausfahrt direkt zum Stadion.' : 'Bessere Straßen bringen mehr Zuschauer aus dem Umland.',
    };
    case 'jugendzentrum': return {
      title: s.youthCenter >= 3 ? 'Nachwuchsleistungszentrum' : 'Jugendzentrum', kicker: 'Nachwuchs', level: [s.youthCenter, 3],
      lines: [['Ausbaustufe', `${s.youthCenter} von 3`], ['Qualität der Ausbildung', pct(youthQuality(club))], ['Unterhalt pro Saison', fmtMoney(s.youthCenter * 120_000)]],
      effect: 'Bessere Anlagen bringen bessere Talente. Mit Jugendtrainer und maximaler Förderung kommen Ausnahmetalente.',
    };
    case 'trainingszentrum': return {
      title: s.trainingCenter >= 3 ? 'Leistungszentrum' : 'Trainingsgelände', kicker: 'Training', level: [s.trainingCenter, 3],
      lines: [['Ausbaustufe', `${s.trainingCenter} von 3`], ['Trainingsplätze', `${s.trainingCenter + 1}`], ['Unterhalt pro Saison', fmtMoney(s.trainingCenter * 120_000)]],
      effect: 'Moderne Anlagen beschleunigen die Entwicklung der Spieler.',
    };
    case 'hotel': return {
      title: `${club.short} Hotel`, kicker: 'Vereinshotel', level: [s.hotel ?? 0, 2],
      lines: [['Ausbaustufe', `${s.hotel ?? 0} von 2`], ['Stockwerke', `${[0, 10, 17][s.hotel ?? 0]}`], ['Einnahmen pro Saison', fmtMoney((s.hotel ?? 0) * (900_000 + club.rep * 18_000) * coef)], ['Unterhalt pro Saison', fmtMoney((s.hotel ?? 0) * 250_000)]],
      effect: 'Übernachtungen für Fans, Gäste und Geschäftsreisende bringen jede Woche Geld.',
    };
    case 'museum': return {
      title: 'Vereinsmuseum', kicker: 'Hall of Fame und Stadionführungen', level: [s.museum ?? 0, 2],
      lines: [['Ausbaustufe', `${s.museum ?? 0} von 2`], ['Einnahmen pro Saison', fmtMoney((s.museum ?? 0) * (250_000 + club.fans * 6) * coef)], ['Neue Fans pro Woche', `${(s.museum ?? 0) * 3}`], ['Unterhalt pro Saison', fmtMoney((s.museum ?? 0) * 80_000)]],
      effect: 'Die Geschichte des Vereins zieht Besucher an und gewinnt neue Anhänger.',
    };
    case 'reha': return {
      title: 'Reha- und Fitnesszentrum', kicker: 'Medizin', level: [s.reha ?? 0, 2],
      lines: [['Ausbaustufe', `${s.reha ?? 0} von 2`], ['Heilung', (s.reha ?? 0) >= 2 ? 'bis doppelt so schnell' : (s.reha ?? 0) === 1 ? 'deutlich schneller' : 'normal'], ['Unterhalt pro Saison', fmtMoney((s.reha ?? 0) * 150_000)]],
      effect: 'Verletzte Spieler kehren schneller auf den Platz zurück.',
    };
  }
  const b = BUILDS[k as BuildKind] as { name: string; desc: string };
  return { title: b.name, kicker: '', lines: [], effect: b.desc };
}
