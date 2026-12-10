# Entwicklung, Tests und Release

## Repository

Repository: `BeGiBue/home-assistant-water-leak-guard`. Technische Domain: `water_leak_detection`.

Der sichtbare Name darf sich ändern und übersetzt werden. Die Domain soll nach der Veröffentlichung stabil bleiben.

---

# 1. Entwicklungsmodell

Änderungen entstehen auf Branches für Features oder Fixes und kommen per Pull Request nach `main`. Je nach Änderung werden geprüft: JSON, Python-Kompilierung, Ruff, Pytest, die Node-Tests der Karte, Hassfest und der HACS-Validator.

---

# 2. Tests

Die Tests sind bewusst deterministisch. Sie decken unter anderem ab:

- die Zustandsautomaten der Detektoren und ihr Resetverhalten,
- den High-Flow-Bypass und die Unabhängigkeit von Burst vom Bypass,
- Rapid-Rise-Burst,
- das Lernmodell mit Confidence und saisonaler Anpassung,
- die hydraulischen Grenzen,
- Config Flow, Benachrichtigungen und Quittierung zuhause und unterwegs,
- die Rückkehr nach Hause,
- die Metadaten für Übersetzungen und Oberfläche,
- die Logik der Karte und ihre Anmeldung in der Registry für Custom Elements (`tests/card/*.test.mjs`, reines Node ohne Pakete).

Der Stand vor dem ersten Release 0.3.0 bestand 94 Tests. Zusätzlich prüfen die Tests die Release-Metadaten darauf, dass die Integration nicht als Helfer von Home Assistant eingestuft ist.

---

# 3. Hassfest

Hassfest prüft Metadaten und Strukturen, die Home Assistant verlangt. Der dokumentierte Stand ergab `Invalid integrations: 0`.

---

# 4. GitHub Actions

| Workflow | Auslöser | Zweck |
|---|---|---|
| Validate | Pull Requests, manuell, Aufruf durch Release | JSON, Kompilierung, Ruff, Pytest und Node-Tests der Karte gegen Home Assistant 2026.9.4 und 2026.11.0 |
| Hassfest | manuell | Vorgaben von Home Assistant |
| HACS | manuell | Vorgaben von HACS |
| Beta | wöchentlich montags und manuell | Tests gegen die aktuelle Beta von Home Assistant (seit 3.1.0) |
| Publish release | Push auf `main` mit Änderung an Manifest, CHANGELOG oder Workflow, oder manuell | prüft mit Validate denselben Commit und legt Tag und Release an |
| Publish Wiki | manuell | spiegelt `docs/wiki/` ins GitHub-Wiki |

Validate läuft bei Pull Requests automatisch. Hassfest, HACS und Publish Wiki laufen bewusst nur von Hand. Früher erzeugten automatische Prüfungen bei jedem Push zu viele Benachrichtigungen. Weitere automatische Auslöser sollen nicht ohne bewusste Entscheidung dazukommen.

---

# 5. HACS

Die Integration steht seit 3.0.0 im offiziellen HACS-Katalog. Dafür wichtig sind ein öffentliches Repository, `hacs.json`, ein gültiges `manifest.json`, die README, Topics, die Brand-Bilder im Ordner `brand` (seit 3.0.4) und ein veröffentlichtes GitHub-Release je Version.

Seit Home Assistant 2026.11 zeigt der eingebaute Marketplace diesen Katalog, ein eigenes HACS gibt es dort nicht mehr. Der Name im Katalog ist „Water Leak Guard“. Auf Deutsch heißt die Integration erst innerhalb von Home Assistant „Wasserwächter“.

---

# 6. Release

Ein Release läuft so:

1. Version in `manifest.json`, `pyproject.toml` und in der Karte (`CARD_VERSION`) gleich setzen. Seit 3.0.0 tragen Integration, Paket und Karte dieselbe Nummer.
2. In `CHANGELOG.md` einen Abschnitt `## X.Y.Z` ergänzen. Daraus entsteht der Text des Releases. Fehlt der Abschnitt oder ist er leer, bricht der Workflow ab.
3. Per Pull Request nach `main` bringen.

Der Workflow „Publish release“ prüft den Commit mit Validate und legt danach Tag und Release für genau diesen Commit an. Ein vorhandener Tag muss auf denselben Commit zeigen. Das Wiki veröffentlicht er nicht. Dafür startest du „Publish Wiki“ von Hand.

Historisch: Der Tag 0.3.0 enthielt noch `integration_type: "helper"`. Das wurde erst nach dem Tag auf `main` korrigiert. 1.0.0 war deshalb der erste stabile Release, den Home Assistant als normale Integration und nicht als Helfer einsortiert. Release 1.0.2 entstand noch über einen eigenen manuellen Workflow, der die Version im Manifest und `integration_type: "service"` prüfte.

---

# 7. Versionsgeschichte im Überblick

- 0.1: Erkennung im Kern und Backend für Home Assistant.
- 0.2: Benachrichtigungen über die Companion App und Quittierung pro Gerät.
- 0.3: Adaptives Lernen, Confidence, Hydraulik und Rapid-Rise-Burst.
- 1.0.1: Bessere Verwaltung mehrerer Empfänger. Bereits eingerichtete Geräte werden beim Einrichten, Hinzufügen, Bearbeiten und Entfernen gemeinsam angezeigt. Sichtbar sind Anzeigename, Benachrichtigungsdienst und Device Tracker. Interne IDs und Tokens der Aktionen bleiben verborgen.
- 1.0.2: Navigation im Konfigurationsdialog behoben. Speichern beendet den Options-Dialog nicht mehr, sondern führt zurück zum passenden Menü. Das Untermenü der Empfänger hat „Zurück zur Konfiguration“. Sichtbare Escape-Sequenzen `\n\n` in der Empfängerübersicht sind korrigiert, und die Übersicht zeigt nur noch kompakte Anzeigenamen.
- 1.1.0: Statische High-Schwelle (F02) und Low-Stabilität (F08).
- 2.0.0: Erster stabiler Stand mit Dashboard-Karte, Wanddisplay und externen Lecksensoren (Einzelheiten unten).
- 3.0.0 bis 3.1.4: HACS-Katalog und Pflege (siehe [Projektüberblick](Projektueberblick#3x-hacs-katalog-und-pflege) und [CHANGELOG](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/CHANGELOG.md)).

---

# 8. Regressionen, die nicht passieren dürfen

Änderungen dürfen vor allem nicht dazu führen, dass:

- der High-Flow-Bypass Burst ausschaltet,
- eine Quittierung einen Detektor beendet,
- eine Quittierung Shut Off löscht,
- `unknown` als 0 gilt,
- verdächtige Episoden das Lernmodell anheben,
- ein Gerät unterwegs global quittieren kann,
- sich Slow und Low nur noch gemeinsam abschalten lassen,
- die Integration im Manifest wieder als `helper` statt als normale `service`-Integration eingestuft wird.

Bei Änderungen an Engine, Manager oder Benachrichtigungen bleiben diese Punkte als Regressionstests erhalten.

---

# 9. Lizenz

Das Projekt steht unter der GNU Affero General Public License v3.0 only (AGPL-3.0-only). Die vollständigen Bedingungen stehen in der Datei `LICENSE` im Repository. Änderungen und Weitergabe bleiben an die AGPLv3 gebunden. Wer eine geänderte Fassung über ein Netzwerk bereitstellt, muss den passenden Quellcode den Nutzern zugänglich machen.

---

# Historische Abschnitte

## Unveröffentlichte Korrekturrunde 1

Die Paketversion blieb 1.0.2. Die Korrekturen standen unter `Unreleased` im Changelog. Release-Workflows prüfen denselben unveränderlichen Commit, den sie als Ziel des Releases verwenden. Vorhandene Tags müssen ebenfalls auf diesen Commit zeigen. Eine Freigabe oder Veröffentlichung gehörte nicht zu dieser Runde. Das öffentliche Wiki blieb bis zu einer eigens freigegebenen Synchronisation auf seinem damaligen Stand. Testanzahl und lokale Ergebnisse standen im Abschlussbericht.

## Veröffentlichte Beta.2 und Beta.3 (14. Oktober 2026)

Beta.2 wurde als `v1.2.0-beta.2` veröffentlicht, mit PR #15 (Bildmaterial und Karte 0.1.0) und PR #16 (Grenze für MQTT beim Setup). Beta.3 wurde als `1.2.0-beta.3` veröffentlicht, mit PR #17 (eigene Entität für die hydraulische Überwachung und einheitliche Paketversion). Die Paketfelder von Beta.2 standen damals noch auf Beta.1. Tags und Namen der Releases sind deshalb vom tatsächlich installierten Code zu unterscheiden.

SHA des Features von Beta.3: `2564843c2724970b3692714ed18dca5e92ce1f16`. SHA von Merge und Release: `7e1e4e786710f060bc982ba461940da2dbc42697`, mit identischem Dateibaum. Je 1476 Softwaretests unter Home Assistant 2026.9.0 und 2026.9.4, 16 Statusfälle getrennt sowie Validate, Hassfest und HACS liefen erfolgreich. Diese Ergebnisse sind keine physischen Tests.

Am 14. Oktober 2026 bestätigte der Benutzer den erfolgreichen Neustart mit installierter Beta.3 und echtem Hydrus: kein Fehlalarm und keine Reparaturmeldung, 11 Sekunden Gesperrt, danach automatisch Aktiv mit `verified_original_measurement`. Das war kein Hardwaretest, den Codex selbst ausgeführt hat, und kein Nachweis aller Fälle von Neustart oder MQTT-Ausfall. Die Dauer ist kein garantierter Startwert.

Diese Runde aktualisierte nur Dokumentation und Wiki-Quellen im Repository. Ein neuer Release war nicht nötig.

## 2.0.0 (15. Oktober 2026)

Erster stabiler Stand seit 1.1.0. Er enthält alle Betas von 1.2.0 und 2.0.0 und den Fix für F04-FSR-H01: Beschädigte gespeicherte Daten konfigurierter externer Melder halten Alarm und Absperranforderung in der Wiederherstellungssperre. Eine Datei, die Home Assistant als `.corrupt.*` beiseitegelegt hat, sperrt jetzt bei jeder Installation, auch rein hydraulisch. Damit sind externe Lecksensoren nicht mehr ausgeschlossen.

Karte 0.6.2 startete robuster: mit einer Loader-Ressource gegen den „Konfigurationsfehler“ nach einem Neustart von Home Assistant und einem gehärteten `hass`-Setter. Die Formulare für das Wanddisplay verlinken das Beispiel für TouchKio. Validate, Hassfest und HACS bestanden. Nicht auf jeder echten Hardware geprüft.

## 2.0.0-beta.3 (15. Oktober 2026)

Karte 0.6.1 mit standardmäßig offenen Abschnitten (Option `collapsed`), dem neuen Empfängertyp Wanddisplay (zum Beispiel TouchKio) mit Kopplung über einen Kiosk-Benutzer oder eine Anmeldung und Ventil-Symbolen für die Absperranforderung, die sich nach dem Zustand richten. Validate, Hassfest und HACS bestanden. Kein Test in einer echten Installation.

## 2.0.0-beta.2 (14. Oktober 2026)

Karte 0.5.0 mit kompaktem, einklappbarem Layout. Ruhig und einspaltig war sie etwa 335 px hoch und passte auf iPhone, eine Spalte auf dem iPad und das 7″-Display des Raspberry Pi mit 800×480. Zweispaltig wurde sie ab etwa 600 px Breite. Es gab keine Ein- und Ausschalter mehr. Aktionen, die einen Alarm beenden, gab es nur für ein gekoppeltes Gerät zuhause, und bei eingeschränkter Überwachung erschien nichts Grünes. Empfänger ließen sich mit einem Benutzer oder einer einzelnen Anmeldung koppeln. Die README bekam ein Logo, das HACS anzeigen kann, und eine Vorschau der Karte. Validate, Hassfest und HACS bestanden. Kein Test in einer echten Installation.

## 2.0.0-beta.1 (14. Oktober 2026)

Erste Version mit der Dashboard-Karte als Teil der Integration (Karte 0.4.1). Sie zeigte Alarm und hydraulische Überwachung getrennt, fragte vor dem Beenden von Alarmen nach, bot die Gerätekopplung im Empfängereintrag und Kartenaktionen über WebSocket-Befehle mit Prüfung im Backend. Validate, Hassfest und HACS bestanden. Kein Test in einer echten Installation. Externe Lecksensoren gehörten damals noch nicht zum Umfang (H01 war offen und wurde in 2.0.0 behoben).
