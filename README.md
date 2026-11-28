# Weitblick

Persönliches Life-Dashboard: tägliche Aufgaben, Ziele als Aufstieg zum Gipfel, ein stilles Erkenntnis-Logbuch, XP, Stufen und Streaks.
Reines HTML, CSS und JavaScript, ohne Backend. Alle Daten bleiben lokal im Browser (localStorage).

## Lokal starten

```powershell
powershell -ExecutionPolicy Bypass -File tools\serve.ps1
```

Danach <http://localhost:8080> öffnen.

## Aufs Handy bringen (PWA)

1. Den Ordner bei einem statischen Hoster veröffentlichen (z. B. GitHub Pages oder Netlify Drop).
2. Die Adresse auf dem Handy öffnen und „Zum Startbildschirm hinzufügen" wählen.
3. Die App funktioniert danach auch offline.

Daten liegen pro Gerät und Browser. Zum Übertragen: unter **Weg → Backup** exportieren und auf dem anderen Gerät importieren.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `js/core` | Storage, Datum, Router, Stimmung/Landschaft, UI-Bausteine |
| `js/todo` | Aufgaben, Wiederholungen, Wochenansicht |
| `js/goals` | Ziele (Zahl oder Etappen) und Gipfel-Visualisierung |
| `js/bucket` | Bucket List |
| `js/journal` | Logbuch, Zeitleiste, Archiv, Kompass, Wochenrückblick |
| `js/xp` | Erfahrung, Stufen, Streaks |
| `js/backup` | Export und Import |
| `css` | Gestaltung pro Bereich |

Schriften: Cormorant Garamond und Inter (SIL Open Font License, siehe `assets/fonts`).
