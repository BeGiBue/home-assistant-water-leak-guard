# Prüfungen und unabhängige Reviews

Ergänzt die [Projektregeln](../../AGENTS.md).

Prüfe die Akzeptanzkriterien und die betroffenen bisherigen Funktionen. Bei Änderungen an Engine, Manager oder Benachrichtigungen gehören die [Sicherheitsregeln](safety.md) immer dazu. Tests sind deterministisch, hängen also nicht von Uhrzeit oder Zufall ab.

| Ebene | Prüfumfang |
|---|---|
| Automatische Tests | `pytest -q`, `ruff check .`, `node tests/card/card_logic.test.mjs`, `node tests/card/registry.test.mjs` |
| Simuliertes Home Assistant | älteste unterstützte und neuere Version, siehe `validate.yml` |
| Karte | Handy, Tablet und Wanddisplay (800 × 480), hell und dunkel, Deutsch und Englisch |
| Echte Anlage des Inhabers | nur durch den Inhaber oder mit seiner Zustimmung |

Simulation und echte Anlage getrennt ausweisen. Fehlende Prüfungen mit Grund und verbleibendem Risiko nennen.

Diese Bereiche bleiben durch automatische Tests abgedeckt:

- Zustandsautomaten der Detektoren und ihr Resetverhalten
- High-Flow-Bypass, Rapid-Rise-Burst und die Unabhängigkeit von Burst vom Bypass
- Lernmodell mit Confidence, saisonaler Anpassung und hydraulischen Grenzen
- Config Flow, Benachrichtigungen, Quittierung zuhause und unterwegs, Rückkehr nach Hause
- Übersetzungen, Metadaten und Einstufung als `service`
- Logik der Karte und ihre Anmeldung im Browser

## Prüfläufe auf GitHub

| Ablauf | Start | Zweck |
|---|---|---|
| Validate | Pull Request, manuell, vor jedem Release | JSON, Kompilierung, Ruff, Pytest und Tests der Karte |
| Beta | montags, manuell | Tests gegen die Vorabversion von Home Assistant |
| Hassfest | manuell | Vorgaben von Home Assistant |
| HACS | manuell | Vorgaben von HACS |

Weitere automatische Auslöser nur nach Entscheidung des Inhabers. Früher erzeugten sie zu viele Benachrichtigungen.

## Zwei getrennte Beurteilungen

Zwei verschiedene, an der Umsetzung unbeteiligte Prüfer beurteilen denselben Stand unabhängig voneinander. Jeder erstellt einen eigenen verständlichen Bericht.

1. Technisch: Code-Qualität, Zuverlässigkeit, Sicherheit, Datenerhalt, Ressourcenverbrauch und unnötiger Aufwand.
2. Funktional: vereinbarte Anforderungen, Alltagstauglichkeit und bisherige Bedienung anhand konkreter Abläufe.

Je Bericht geprüften Stand, Umfang, Befunde, praktische Folgen, offene Punkte und eine begründete Empfehlung nennen.

- 🟢 Freigabe empfohlen
- 🟡 Freigabe mit bekannten Einschränkungen möglich
- 🔴 Nacharbeit erforderlich

Prüfer bewerten jeden Befund nach der [Regel für relevante Fehler](../../AGENTS.md#nur-relevante-fehler-beheben). Fehlende Reviews als offen kennzeichnen. Die endgültige Freigabe liegt ausschließlich beim Projektinhaber.
