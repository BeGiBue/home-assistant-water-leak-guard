# Architektur und Ressourcen

Ergänzt die [Projektregeln](../../AGENTS.md). Den Aufbau und den Datenfluss beschreibt die Wiki-Seite [Architektur](../wiki/Architektur.md).

- Nutze bevorzugt vorhandene Funktionen von Home Assistant und dessen Entwicklungsrichtlinien. Halte eigenen Code und Abhängigkeiten gering. Neue Abhängigkeiten vorab abstimmen.
- Prüfe vor jeder Ergänzung, ob vorhandener Code reicht. Erhalte Schnittstellen, Einstellungen und Funktionen. Vermeide Umbauten außerhalb des Issues.
- Die Sicherheitslogik liegt vollständig im Backend. Die Karte zeigt an und löst Aktionen aus, das Backend prüft jede Berechtigung.
- Blockiere die zentrale Ereignisverarbeitung von Home Assistant nicht. Dateizugriffe laufen außerhalb davon. Begründe neue Hintergrundprozesse.
- Interne Schnittstellen von Home Assistant (`Store`, Registries, MQTT-Diagnosedaten) defensiv lesen und bei jeder neuen Version prüfen. Der wöchentliche Beta-Test hilft dabei.
- Erkläre Fehler mit Ursache, soweit bekannt, und Handlungsmöglichkeit.
- Erhalte Alarme, Quittierungen, Lerndaten und Einstellungen bei Formatänderungen vollständig. Lege dem Inhaber Umstellung, Risiken und Rückweg vorab vor.
