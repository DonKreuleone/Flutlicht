# Grafiken

Alle Icons, das App-Symbol und die Vereinswappen sind eigene Vektorgrafiken. Wappen werden aus Vereinsfarben und Kürzel erzeugt. Es werden keine Originalgrafiken, Vereinswappen oder Spielerfotos mitgeliefert.

## Eigene oder lizenzierte Grafiken einbinden

Wenn Sie Grafiken besitzen, für die die Nutzungsrechte geklärt sind (zum Beispiel vom Rechteinhaber freigegebene Originalgrafiken), können Sie sie ohne Programmänderung einbinden.

**Icons.** Legen Sie im Ordner `dist/web/custom/` eine Datei `icons.json` an, die Icon-Namen auf Bilddateien abbildet, und legen Sie die Bilder daneben.

```json
{ "office": "custom/buero.png", "squad": "custom/kader.png", "stadium": "custom/stadion.png" }
```

Verfügbare Namen stehen in `src/web/icons.tsx` (zum Beispiel office, squad, lineup, training, transfer, finance, stadium, club, table, news, cup, ball). Fehlt ein Eintrag, wird das eigene Icon verwendet. Für dauerhafte Einbindung legen Sie den Ordner unter `public/custom/` ab, dann wird er beim Bauen mitkopiert.

**Wappen.** Im Datensatz kann jeder Verein ein Feld `crest` mit einem Bildpfad oder einer Bildadresse haben. Dann ersetzt dieses Bild das erzeugte Wappen.

## Stadionansicht und Torszenen

Die isometrische Ansicht von Stadion und Gelände, der Blick aus dem Bürofenster und die großen Torszenen sind eigene Vektorgrafiken, die zur Laufzeit aus den Spieldaten gezeichnet werden (Ausbaustufen, Vereinsfarben, Art und Ausgang der Chance). Es werden keine Bilder aus dem Originalspiel verwendet. Die Szenen sind frei gestaltet und orientieren sich nur an der Idee des Originals, das Stadion und Torszenen ebenfalls bildlich zeigte.
