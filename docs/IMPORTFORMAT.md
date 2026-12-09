# Datenquellen und Importformate

Flutlicht liest keine Webseiten automatisch aus. Verwenden Sie nur Daten, die Sie nutzen dürfen.

## Prüfung von Transfermarkt.de

Eine offizielle, öffentlich dokumentierte Schnittstelle von Transfermarkt.de konnte nicht nachgewiesen werden. Die Seite war aus der Entwicklungsumgebung nicht abrufbar, die Nutzungsbedingungen konnten daher nicht geprüft werden. Angebote im Netz, die Transfermarkt-Daten liefern, beruhen auf automatischem Auslesen ohne erkennbare Erlaubnis des Betreibers und werden nicht verwendet. Für eine Nutzung wäre eine Lizenz bei Transfermarkt anzufragen. Die Schnittstelle in Flutlicht ist austauschbar, ein lizenzierter Anbieter lässt sich wie football-data.org anschließen.

## 1. Fiktiver Beispieldatensatz

Fünf Länder (Deutschland mit drei Ligen, England, Spanien, Italien, Frankreich), 134 Vereine, rund 3.400 Spieler, alles erfunden und so gekennzeichnet. Er wird beim Start erzeugt und lässt sich unter Datenquellen als JSON herunterladen, als Vorlage für eigene Datensätze.

## 2. JSON-Datensatz

```json
{
  "format": "flutlicht-dataset",
  "version": 1,
  "info": { "name": "Mein Datensatz", "source": "Woher die Daten stammen", "asOf": "13.10.2026", "fictional": false, "license": "Nutzungsrecht", "season": 2026 },
  "countries": [
    { "id": "GER", "name": "Deutschland", "coef": 1.0,
      "leagues": [ { "id": "GER-1", "name": "Bundesliga", "tier": 1, "promote": 0, "relegate": 2, "playoff": true, "euro": 4, "tv": 8000000 } ],
      "cup": { "name": "DFB-Pokal", "short": "Pokal" } }
  ],
  "clubs": [
    { "id": "c1", "name": "FC Beispiel", "short": "Beispiel", "country": "GER", "league": "GER-1", "rep": 70, "colors": ["#c8102e", "#ffffff"], "fans": 40000, "capacity": 45000, "stadium": "Arena", "balance": 12000000, "crest": "wappen/c1.png" }
  ],
  "players": [
    { "id": "p1", "first": "Max", "last": "Mustermann", "nat": "GER", "born": 1998, "pos": "Innenverteidiger", "club": "c1", "value": 2500000, "contractUntil": 2027, "salary": 600000,
      "attr": { "gk": 10, "def": 72, "pas": 60, "tec": 55, "pac": 64, "sho": 40, "hea": 70, "sta": 68 }, "pot": 74 }
  ]
}
```

Pflichtfelder sind format, version, info.name, info.source, info.asOf, info.season, die Länder mit Ligen, je Verein id, name, country, league und je Spieler last, pos und club (null für vereinslos). Alle anderen Felder sind optional und werden bei Fehlen abgeleitet.

Hinweise zu den Feldern

- `contractUntil` ist das Startjahr der letzten Vertragssaison. Ein Vertrag bis 30.06.2028 hat den Wert 2027.
- `pos` akzeptiert TW, IV, LV, RV, DM, ZM, LM, RM, OM, ST sowie ausgeschriebene deutsche und englische Bezeichnungen (Torwart, Innenverteidiger, Linksaußen, Mittelstürmer, Goalkeeper, Centre-Back, Defence, Midfield, Offence und weitere).
- `rep` (Ansehen 1 bis 99) steuert Zuschauerpotenzial, Sponsoren, Vorstandsziele und die Wechselbereitschaft von Spielern.
- `derived: true` an einem Spieler kennzeichnet Attribute als abgeleitet, obwohl sie mitgeliefert werden.
- `crest` darf nur auf Grafiken zeigen, für die Sie die Rechte haben.

Prüfregeln beim Import: mindestens 4 Vereine pro Liga, mindestens 14 Spieler pro Verein, alle Verweise müssen stimmen, Vereins-IDs dürfen nicht doppelt sein. Fehler und Warnungen erscheinen im Prüfbericht.

## 3. CSV-Datei

Eine Zeile pro Spieler, getrennt durch Semikolon oder Komma, erste Zeile mit Spaltennamen. Eine Vorlage gibt es unter Datenquellen und als `docs/vorlage.csv`.

| Spalte | Pflicht | Beispiel |
|---|---|---|
| land | ja | Deutschland |
| liga | ja | Bundesliga |
| liga_stufe | nein | 1 |
| verein | ja | FC Beispiel |
| vorname | nein | Max |
| nachname | ja | Mustermann |
| position | ja | Innenverteidiger |
| geburtsjahr oder alter | nein | 1998 |
| nationalitaet | nein | GER |
| marktwert | nein | 2,5 Mio. oder 800 Tsd. oder 2500000 |
| vertrag_bis | nein | 30.06.2028 |
| gehalt | nein | 600000 |
| gk, def, pas, tec, pac, sho, hea, sta, potenzial | nein | Fähigkeiten 1 bis 99 |

Aus den Ligastufen werden Auf- und Abstieg (je 2 Plätze) abgeleitet.

## 4. Kadertabelle einfügen

Unter Datenquellen lässt sich eine Kadertabelle aus der Zwischenablage einfügen, zum Beispiel aus einer Tabelle, die Sie selbst gepflegt haben. Erkannt werden Name, Position (auch als Gruppenüberschrift über mehreren Zeilen), Alter oder Geburtsdatum, Nationalität als Dreibuchstabenkürzel, Marktwert mit Mio. oder Tsd. und Vertragsende als Datum. Pro Einfügen wird ein Verein mit Land, Liga und optionaler Stadionkapazität übernommen. Die Vereine sammeln sich in einem Entwurf, der als Datensatz gespeichert wird, sobald die Mindestanforderungen erfüllt sind.

## 5. football-data.org

Offizielle Schnittstelle mit kostenlosem Zugang (Registrierung mit E-Mail-Adresse). Der kostenlose Zugang umfasst laut Anbieter unter anderem Bundesliga, Premier League, Championship, Primera División, Serie A, Ligue 1, Eredivisie und Primeira Liga, nicht aber die 2. Bundesliga.

Was geliefert wird (geprüft mit einem Testabruf der Bundesliga am 13.10.2026): Vereinsname, Kurzname, Kürzel, Vereinsfarben, Stadionname, Kader mit Namen, Geburtsdatum, Nationalität und Positionsgruppe (Torwart, Abwehr, Mittelfeld, Angriff). Marktwerte und Vertragsdaten waren im kostenlosen Zugang leer, die Stadionkapazität fehlt.

Was Flutlicht daraus ableitet und als „abgeleitet“ kennzeichnet

- Genaue Position innerhalb der Gruppe (verteilt nach einem festen Muster, im Spiel änderbar über die Aufstellung).
- Vereinsstärke aus der Abschlusstabelle der Vorsaison, ersatzweise der aktuellen Tabelle, innerhalb einer für jede Liga festgelegten Spanne.
- Spielerstärke aus Vereinsstärke, Alter und einer festen persönlichen Streuung.
- Marktwert, Gehalt, Vertragsende und Finanzen nach dem Spielmodell.
- Fanzahl und Stadionkapazität nach dem Spielmodell, sofern Wikidata keine Kapazität liefert (siehe unten).

Stadionkapazitäten aus Wikidata

Wikidata ist die freie Wissensdatenbank der Wikimedia-Stiftung. Ihre Daten stehen unter der Lizenz CC0 und dürfen ohne Einschränkung verwendet werden. Der öffentliche Abfragedienst query.wikidata.org ist dafür ausdrücklich vorgesehen. Flutlicht fragt beim Datenabruf je Land alle Fußballvereine mit Heimspielstätte (Eigenschaft P115) und deren Höchstkapazität (P1083) ab und ordnet sie über den Vereinsnamen zu. Gelingt das nicht, wird der Stadionname von football-data.org direkt gesucht. Die Fanzahl richtet sich dann nach der echten Kapazität. Stadien, die nicht gefunden werden, behalten einen Schätzwert. Das Protokoll des Abrufs zeigt je Land, wie viele Stadien gefunden wurden. Der Abruf ließ sich in der Entwicklungsumgebung nicht gegen den echten Dienst ausführen, weil dort kein Netzzugang zu Wikidata bestand. Geprüft ist die Zuordnung mit Testdaten.

Abruf auf Ihrem Rechner

1. In der Datei `.env` im Projektordner die Zeile `FOOTBALL_DATA_TOKEN=IhrSchlüssel` eintragen.
2. Optional die Wettbewerbe festlegen, zum Beispiel `FOOTBALL_DATA_COMPETITIONS=BL1,PL,ELC,PD,SA,FL1`.
3. `npm run daten` ausführen. Wegen des Anfragelimits dauert das einige Minuten.
4. In der App unter Datenquellen „Vom Flutlicht-Server“ den Datensatz übernehmen und danach eine neue Karriere damit starten.

## Datenstand und laufende Karrieren

Eine Karriere kopiert beim Start den gesamten Datensatz in den Spielstand. Spätere Datenupdates betreffen nur neue Karrieren. Online-Ligen verwenden den Datensatz, mit dem sie erstellt wurden.
