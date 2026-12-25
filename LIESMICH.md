# Laufplan 2027

Web-App fürs Handy zum Plan „10 km unter 45 min“. Reine Dateien, kein Build, keine Bibliotheken.

- `js/plan.js`: Plan, Einheiten und Anleitung aus der Excel-Datei
- `js/regeln.js`: Anpassungsregeln (10 %, Schmerz, verpasste Wochen)
- `js/speicher.js`: Speichern, Prüfen und Zusammenführen der Daten
- `js/diagramme.js`, `js/app.js`: Diagramme und Oberfläche
- `sw.js`: Offline-Betrieb. **Nach jeder Änderung `VERSION` erhöhen**, sonst zeigt das Handy die alte Fassung.
- `tests.html`: Tests der Regeln, im Browser über einen lokalen Webserver öffnen

Lokal lässt sich ein Tag simulieren: `http://localhost:PORT/?heute=2027-03-01`.

Zum Installieren und für den Offline-Betrieb muss der Ordner unter einer https-Adresse liegen.
