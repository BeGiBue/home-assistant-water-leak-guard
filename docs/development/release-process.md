# Freigabe und Veröffentlichung

Ergänzt die [Projektregeln](../../AGENTS.md).

1. Aufgabe als Issue erfassen. Umsetzung erst nach ausdrücklicher Freigabe des Inhabers.
2. Eigenen Arbeitszweig von `main` anlegen.
3. Umsetzen, Dokumentation und Übersetzungen angleichen, Beschlüsse in DECISIONS.md festhalten, nach dem [Prüfplan](testing.md) prüfen.
4. Pull Request mit [Abschlussbericht](../../.github/pull_request_template.md) anlegen und zwei unabhängige Reviews zum selben Stand einholen.
5. Zusammenführen nur durch den Inhaber oder mit seiner ausdrücklichen Zustimmung. Version und Veröffentlichung brauchen jeweils eine eigene Zustimmung.

## Ablauf einer Veröffentlichung

1. Dieselbe Version setzen in `manifest.json`, `const.py` (`VERSION`), `pyproject.toml`, der Karte (`CARD_VERSION`) und der README („Current release“ und deutsche Entsprechung).
2. In `CHANGELOG.md` den Abschnitt `## X.Y.Z — JJJJ-MM-TT` ergänzen. Daraus entsteht der Text des Releases. Fehlt er oder ist er leer, bricht der Ablauf ab.
3. Per Pull Request nach `main` bringen. Der Commit auf `main` muss genau `Release X.Y.Z` heißen, ohne angehängte Nummer. **Dieser Commit veröffentlicht die Version**, sobald Validate bestanden ist. Mit anderem Titel passiert nichts, dann lässt sich „Publish release“ von Hand starten.
4. Tag und Release heißen `X.Y.Z` ohne „v“. Ein vorhandener Tag muss auf denselben Commit zeigen. Versionen mit `-beta.N` werden Vorabversionen.
5. Nach einem Release löscht der Ablauf Arbeitszweige, die vollständig in `main` enthalten sind.
6. „Publish Wiki“ von Hand starten, wenn sich `docs/wiki/` geändert hat.
7. Release-Seite prüfen und erledigte Issues schließen.
