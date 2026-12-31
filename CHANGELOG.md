# Changelog

## 3.2.0 — 2026-12-31

Lege vor dem Update ein Backup an und starte Home Assistant danach neu. Die Entitäts-IDs bleiben gleich, bestehende Einrichtungen laufen weiter. Zusammengefasst sind hier alle Änderungen seit 3.1.4.

**Das verhält sich nach dem Update anders**

- **Der High-Flow-Bypass unterdrückt jetzt auch Slow Leak und Low Flow** und beendet deren laufende Alarme. So lösen Gartenschlauch und Tropfbewässerung keine Fehlalarme aus. Burst Leak und externe Lecksensoren melden weiter.
- **Gelernte Rohrbruch-Grenze:** Die Integration leitet aus eurem normalen Verbrauch eine engere Grenze ab, damit auch Rohrbrüche unter 3.500 l/h schnell erkannt werden. Sie erscheint frühestens nach 14 Tagen und läuft dann mindestens 14 Tage im Probebetrieb. Gab es dabei keinen Probealarm, schaltet sie sich selbst ein, meldet das auf alle eingerichteten Handys und gilt dann auch für die Absperranforderung. Schaltest du sie aus, bleibt sie aus. Füllst du einen Pool oder bewässerst du über den Zähler, trage den Durchfluss vorher in den Experteneinstellungen unter „Manuell bekannter maximaler Normaldurchfluss“ ein. Der Bypass verhindert keinen Rohrbruch-Alarm.
- **Rohrbruch und externe Lecks werden alle 15 Minuten erneut gemeldet**, bis der Alarm endet, quittiert oder auf dem Handy stummgeschaltet wird.
- Das Lernmodell berücksichtigt auch normale Spitzen ab 600 l/h. Der Sensor „Gelernter Maximaldurchfluss“ kann dadurch steigen.
- Entfernt: der Menüpunkt „Aktive Meldungen quittieren“, das wirkungslose Häkchen „Stationäres vertrauenswürdiges Home-Gerät“ samt dem Feld `trusted_stationary` und der Knopf „Zur Integration“ in der Karte. Quittieren geht weiter über die Benachrichtigung, die Karte und die Aktion `acknowledge_event`.

**Neu**

- **Fünf weitere Sprachen:** Französisch, Spanisch, Portugiesisch, Italienisch und Ukrainisch. Bestehende Einrichtungen in diesen Sprachen zeigen neue Entitätsnamen. Die Namen der Detektoren bleiben Englisch.
- Meldung in Home Assistant und auf den Handys, wenn länger keine gültige Messung kommt oder ein externer Lecksensor 1 Stunde nicht erreichbar ist. Beim Zähler sind das 1 Stunde bei nicht verfügbarem Sensor oder MQTT mit `force_update`, sonst 24 Stunden. Die Karte ist dann nicht mehr grün.
- Kritische Meldung auch bei externen Lecks, pro Handy einstellbar. Vorhandene Empfänger übernehmen ihre Einstellung für Rohrbruch.
- Hinweise, wenn Daten nicht gespeichert werden können, der Benachrichtigungsdienst eines Handys fehlt oder einem MQTT-Sensor die Messzeit fehlt.
- Experteneinstellungen in Abschnitten, jede mit Erklärung und Standardwert. Elf seltene Feineinstellungen sind ausgeblendet und wirken unverändert weiter. Geänderte bleiben sichtbar.
- Karte: Sind Slow Leak oder Low Flow ausgeschaltet, zeigt sie gelb „Erkennung teilweise aus“ statt „Alles ruhig“.

**Behoben**

- MQTT: Eine korrigierte Systemuhr, doppelt gelieferte Telegramme und ein volles oder defektes Laufwerk schalten die Erkennung nicht mehr ab.
- Eine kurz ausgefallene Ortung oder ein Neustart gilt nicht mehr als Heimkehr und hebt die Stummschaltung nicht mehr auf.
- Kleine Minuswerte des Wasserzählers bis -20 l/h gelten als Stillstand. Vorher fehlten dadurch viele Entnahmen im Lernmodell.
- Die Status-Entität nennt den laufenden Alarm auch dann, wenn der Sensor ausfällt.
- Karte: Restzeit des Bypass und Volumen im Alarm stimmen auch, wenn du die Einheit des Sensors geändert hast.
- Deutlich weniger Schreibzugriffe und eine kleinere Datenbank.
- Beim Löschen der Integration werden gespeicherte Daten und Hinweise mit entfernt.

## 3.2.0-beta.2 — 2026-12-26

Testversion. Lege vor dem Update ein Backup an. Die letzte stabile Version ist 3.1.4. Das veröffentlichte Wiki beschreibt noch 3.1.4, die neuen Funktionen stehen in `docs/CONFIGURATION.md`.

- **Geändert: Die gelernte Rohrbruch-Grenze schaltet sich nach 14 Tagen Probebetrieb ohne Probealarm selbst ein** und meldet das auf alle eingerichteten Handys. Sie gilt dann auch für die Absperranforderung. Schaltest du sie aus, bleibt sie aus.
- **Experteneinstellungen übersichtlicher:** Sie stehen in Abschnitten zum Aufklappen, jede mit einer Erklärung und ihrem Standardwert. Elf seltene Feineinstellungen sind ausgeblendet und wirken unverändert weiter. Hast du eine davon geändert, bleibt sie sichtbar.
- Entfernt: Das Häkchen „Stationäres vertrauenswürdiges Home-Gerät“ hatte keine Wirkung. Vorhandene Empfänger funktionieren unverändert weiter, du musst nichts ändern. Das Feld `trusted_stationary` in den Events zur Quittierung und in der Sitzungsauskunft der Karte entfällt.
- Kleinere Datenbank: Der Sensor „Hydraulische Überwachung“ zeigt den Zeitpunkt der letzten Messung weiter live an, speichert ihn aber nicht mehr im Verlauf. Vorher legte jede Meldung des Zählers alle Angaben des Sensors neu ab. Ausfallerkennung und Karte bleiben unverändert.
- Entfernt: Der Menüpunkt „Aktive Meldungen quittieren“ unter Konfigurieren. Quittieren geht weiter über die Benachrichtigung und die Karte. Die Aktion `acknowledge_event` bleibt unverändert.
- Karte: Der Knopf „Zur Integration“ im Alarmbereich entfällt. Der Hinweis zum Koppeln nennt dafür den ganzen Weg durch die Einstellungen.
- Dokumentation: Externe Lecksensoren haben eine eigene Seite. Mehrere Seiten sind kürzer und verständlicher.

## 3.2.0-beta.1 — 2026-12-26

Testversion. Lege vor dem Update ein Backup an. Die letzte stabile Version ist 3.1.4. Das Wiki beschreibt noch 3.1.4, die neuen Funktionen stehen in `docs/CONFIGURATION.md`.

- Fix MQTT: Nach einer Korrektur der Systemuhr erkennt die Integration weiter Lecks. Vorher blieb die Überwachung bis zum Neuladen gesperrt. Geht die Uhr des Senders bis zu 5 Minuten nach, startet die Überwachung trotzdem, um diesen Rückstand verzögert.
- Fix MQTT: Doppelt gelieferte Telegramme unterbrechen die Erkennung nicht mehr.
- Fix MQTT: Ein volles oder defektes Laufwerk schaltet die Erkennung nicht mehr ab, auch nicht beim Neuladen der Integration. Ein laufender Alarm endet erst, wenn das Speichern wieder gelingt.
- Neuer Reparaturhinweis, wenn Daten nicht gespeichert werden können.
- Deutlich weniger Schreibzugriffe: Ohne laufende Erkennung wird höchstens alle 15 Minuten gespeichert.
- Neuer Hinweis, wenn länger keine gültige Messung kommt: nach 1 Stunde bei nicht verfügbaren Sensoren und MQTT-Zählern mit `force_update`, sonst nach 24 Stunden. Die Karte ist dann nicht mehr grün.
- Neuer Hinweis, wenn ein externer Lecksensor 1 Stunde nicht erreichbar ist.
- Bei beiden Ausfällen bekommen die eingerichteten Handys einmal eine Nachricht.
- Karte: Ist Slow Leak oder Low Flow ausgeschaltet, zeigt sie gelb „Erkennung teilweise aus“ statt „Alles ruhig“.
- Neuer Hinweis, wenn der Benachrichtigungsdienst eines Empfängers fehlt, zum Beispiel nach einem Handywechsel.
- Die Einrichtung warnt, wenn einem MQTT-Sensor die Messzeit im Feld `timestamp` fehlt.
- Fix: Eine kurz ausgefallene Ortung oder ein Neustart gilt nicht mehr als Heimkehr und hebt die Stummschaltung nicht mehr auf.
- Fix: Die Status-Entität nennt den laufenden Alarm auch dann, wenn der Sensor ausfällt.
- Fix: Beim Löschen der Integration werden gespeicherte Daten und Hinweise mit entfernt.
- **Geändert: Der High-Flow-Bypass unterdrückt jetzt auch Slow Leak und Low Flow**, damit Gartenschlauch und Tropfbewässerung keine Fehlalarme auslösen. Er beendet auch deren laufende Alarme. Burst Leak und externe Lecksensoren melden weiter. Die Karte zeigt während des Bypass „Bypass aktiv“.
- Neu: Rohrbruch und externe Lecks werden alle 15 Minuten erneut gemeldet, bis der Alarm endet, quittiert oder auf dem Handy stummgeschaltet wird.
- Neu: Kritische Meldung auch bei externen Lecks, pro Handy einstellbar. Vorhandene Empfänger übernehmen ihre Einstellung für Rohrbruch.
- **Neu: Gelernte Rohrbruch-Grenze.** Die Integration leitet aus eurem normalen Verbrauch eine engere Grenze ab, damit auch Rohrbrüche unter 3.500 l/h schnell erkannt werden. Sie erscheint frühestens nach 14 Tagen und läuft dann im Probebetrieb: Karte und Sensor zeigen, wie oft sie ausgelöst hätte. Wirksam wird sie erst mit dem Schalter „Gelernte Rohrbruch-Grenze verwenden“. Nach dem Zurücksetzen des Lernmodells oder einem Zählerwechsel beginnt der Probebetrieb neu.
- Das Lernmodell berücksichtigt jetzt auch normale Spitzen ab 600 l/h. Der Sensor „Gelernter Maximaldurchfluss“ kann dadurch steigen.
- Fix: Kleine Minuswerte des Wasserzählers bis -20 l/h gelten als Stillstand. Vorher unterbrachen sie die Messung, und viele Entnahmen fehlten im Lernmodell.
- Anleitung: Ein Spülkasten, der nur immer wieder kurz nachfüllt, wird nicht erkannt.
- Verständlichere Texte in Benachrichtigungen und Hinweisen. Die Karte erklärt das Ende eines externen Lecks jetzt richtig.

## 3.1.4 — 2026-11-28

- Reparatur „Lerndaten sicher neu gestartet“ lässt sich jetzt beheben: Über „Beheben“ → „Absenden“ werden die gespeicherten Quarantäne-Reste (Migrationsmarker der alten Lerndaten) gelöscht und der Hinweis dauerhaft entfernt. Vorher wurde er nach jedem Speichern neu angelegt und ließ sich nur ignorieren. Aktuelle Lerndaten, Schwellen, Quittierungen und aktive Alarme bleiben unverändert.

## 3.1.3 — 2026-11-20

- Wartung: Test- und Build-Werkzeuge aktualisiert, keine Änderungen an der Funktion.

## 3.1.2 — 2026-11-18

- Fix Karte: Das Dashboard springt in Safari und in der Home-Assistant-App für iOS und macOS nicht mehr nach oben, wenn ein neuer Durchflusswert kommt oder „High-Flow-Bypass“ bzw. „Lernmodell“ auf- oder zugeklappt wird. 3.1.1 hatte das nur für Chrome behoben. Die Karte ändert jetzt nur noch, was sich wirklich geändert hat (bei einem neuen Messwert nur die Zahl und den Balken), statt ihren Inhalt neu aufzubauen. WebKit hatte die Seite in dem Moment, in dem der Inhalt fehlte, gekürzt.
- Karte: Ein aufgeklappter Abschnitt „Grund und Messherkunft“ bleibt bei Aktualisierungen offen, und der Durchflussbalken gleitet wieder zum neuen Wert.

Keine Änderungen an Konfiguration oder Entitäten. Nach dem Update ist ein Neustart von Home Assistant nötig; die App bzw. der Browser lädt die Karte danach neu.

## 3.1.1 — 2026-11-16

- Fix Karte: Das Dashboard springt nicht mehr nach oben, wenn „High-Flow-Bypass“ oder „Lernmodell“ auf- oder zugeklappt wird oder ein neuer Messwert erscheint. Die Karte behält jetzt ihr `ha-card`-Element und tauscht nur dessen Inhalt; vorher war die Karte bei jedem Neuzeichnen kurz leer, die Seite wurde kürzer und rutschte nach oben.
- Karte: Der Tastaturfokus bleibt nach dem Neuzeichnen wieder auf dem Bedienelement, ohne die Seite zu verschieben.

Keine Änderungen an Konfiguration oder Entitäten. Nach dem Update ist ein Neustart von Home Assistant nötig; der Browser bzw. die App lädt die Karte danach neu.

## 3.1.0 — 2026-11-14

- Fix: Eine MQTT-Messung zählt nicht mehr als Beobachtungslücke, wenn der 10-Sekunden-Takt in ihr Speichern fällt.
- Log: Die Warnung zu ungültigen Durchflusswerten nennt Rohwert und Einheit und erscheint höchstens einmal pro Stunde.
- Recorder: Große Diagnose-Attribute werden nicht mehr aufgezeichnet.
- Optionen: Eigene Änderungen werden nur noch einmal angewendet und gespeichert.
- Sicherheit: Mobil-Aktionen vergleichen das Empfänger-Token zeitkonstant.
- Neu: Diagnosedaten zum Herunterladen, Tokens und Namen geschwärzt.
- Neu: Übersetzte Fehlermeldungen der Dienste.
- Karte: Rückfragen erscheinen in der Karte statt als Browser-Dialog.
- Karte: Der Inhalt wird nur bei sichtbaren Änderungen ersetzt, nicht während eines Tastendrucks.
- Tests: Wöchentlicher Lauf gegen die Home-Assistant-Beta.

Keine Änderungen an Konfiguration oder Entitäten. Nach dem Update ist ein Neustart von Home Assistant nötig.

## 3.0.5 — 2026-11-05

- Fix: Unter Home Assistant 2026.11 blieb die hydraulische Überwachung mit „Messherkunft konnte nicht gespeichert werden“ (`provenance_persistence_failed`) gesperrt. Ursache war ein internes Feld von `Store`, das HA entfernt hat. Dadurch schlug jedes Speichern des Laufzeitzustands fehl, auch für Quittierungen. Die Integration läuft jetzt auf 2026.9 bis 2026.11.
- Sicherheit: Ein MQTT-Telegramm ohne das Feld, das das `value_template` des Durchflusssensors liest, gilt nicht mehr als Messung (`measurement_field_missing`). So kann ein Template, das den vorigen Wert weitergibt, keinen alten Durchfluss als frische Messung ausgeben. Die aktuelle Discovery von wmbusmeters ist davon nicht betroffen.
- Tests: Die Prüfung läuft jetzt gegen Home Assistant 2026.9.4 und 2026.11.0.

Keine Änderungen an Konfiguration oder Entitäten. Nach dem Update ist ein Neustart von Home Assistant nötig.

## 3.0.4 — 2026-10-31

- Brand-Bilder für Home Assistant und HACS: `logo.png` und `logo@2x.png` im `brand`-Ordner ergänzt, damit Icon und Logo in der HACS-Liste und in Home Assistant erscheinen.

Keine Änderungen an Erkennung, Konfiguration oder Entitäten.

## 3.0.3 — 2026-10-30

- Fix: Die Dashboard-Karte bleibt auffindbar, wenn eine andere Karte oder ein Add-on den Polyfill für Custom-Element-Registries lädt. Der Polyfill `@webcomponents/scoped-custom-element-registry` ersetzt `window.customElements` durch eine neue, leere Registry, und Home Assistant meldet „Custom element doesn't exist“. Das kann auch lange nach dem Laden der Karte passieren; der Lovelace-Loader hilft dann nicht, weil ein bereits geladenes Modul beim erneuten Import nicht noch einmal läuft. Die Karte meldet sich und ihren Editor jetzt in der jeweils aktuellen Registry an: sofort, im Start alle 500 ms, danach alle 10 s sowie bei `load`, `location-changed` und Sichtbarkeitswechsel. Ein Durchlauf prüft nur zwei Einträge. Bei einer bereits geladenen älteren Kartenversion bleibt es bei „die zuerst geladene Kopie gewinnt“, die Warnung erscheint weiterhin; nach einem Austausch wird genau diese Klasse nachgemeldet.
- Tests: `tests/card/registry.test.mjs` (reines Node, ohne Pakete) mit simulierter Registry, Ereignissen und Zeit; läuft in der Validierung.

Keine Änderungen an Erkennung, Konfiguration oder Entitäten.

## 3.0.2 — 2026-10-28

- Dokumentation und Release-Ablauf aufgeräumt: Prüf- und Release-Notes-Dateien entfernt, doppelte Anleitungen auf die Wiki-Seiten verwiesen. Der Release-Text kommt jetzt aus dem CHANGELOG. Keine Funktionsänderung.

## 3.0.1 — 2026-10-26

- Karte: Der grüne Hinweis heißt jetzt „Hydraulische Überwachung aktiv“ (englisch „Hydraulic monitoring active“) statt „Hydraulik aktiv“.
- Einheiten: Liter wird in deutschen Texten als `l` geschrieben (`l/h`), in englischen Texten als `L` (`L/h`). Das betrifft die Karte, den deutschen Benachrichtigungstext, die Zahlenfelder im Konfigurationsdialog und die deutschen Wiki-Seiten. Die Einheit der Home-Assistant-Entitäten bleibt `L/h`; die Integration akzeptiert beide Schreibweisen.
- Versionsangaben von Integration, Paket und mitgelieferter Karte auf 3.0.1 abgestimmt.

## 3.0.0 — 2026-10-24

- Aufnahme in den offiziellen HACS-Katalog; die reguläre Installation erfolgt über die HACS-Suche.
- Migration bestehender Custom Repositories dokumentiert: nur den Eintrag unter „Benutzerdefinierte Repositories“ entfernen, Installation und Konfiguration beibehalten, HACS aktualisieren und prüfen.
- Dateisystemprüfung beim Start in den Executor verlagert, damit langsame Datenträger den Home-Assistant-Event-Loop nicht blockieren; Regressionstest ergänzt.
- Versionsangaben von Integration, Paket und mitgelieferter Karte auf 3.0.0 abgestimmt; Validierung bei Pull Requests aktiviert.
- Die Major-Version dokumentiert die HACS-Aufnahme und bedeutet nicht automatisch Breaking Changes. Bestehende Konfigurationen, Entitäten und Dashboard-Karten bleiben kompatibel.

## 2.0.1 — 2026-10-16

- Neue, im Browser erstellte Vorschauen aus dem unveränderten Original-Code in der README.
- README-Darstellung in HACS aktiviert; bestehende absolute Vorschau-URLs beibehalten.
- Versionsangaben für das Patch-Release aktualisiert.

Keine Änderungen an der Funktionsweise der Karte oder Integration.

## 2.0.0 — 2026-10-15

Stable major release. Summary of the changes since the last stable release 1.1.0 (details in the
entries below and in the beta sections):

- **F04 V3** (from 1.2.0-beta.1): Burst Leak with a base of 3,500 L/h if the expert options were never
  saved (a saved value, including 2,000 L/h stored by 1.1.0, is kept), evidence-based Rapid Rise, separate Rolling and confirmed Long-Term
  learning with legacy-learning quarantine, MQTT measurement provenance and replay protection.
- **External leak sensors** with persistent per-source lifecycle, generation-bound alarm ledger,
  Home-authorized external reset and identity-conflict quarantine. With the **F04-FSR-H01** fix they
  are no longer excluded from use.
- **Hydraulic monitoring status** sensor (active / waiting / blocked) with source diagnostics
  (1.2.0-beta.3).
- **Dashboard card bundled with the integration** (card 0.6.2): loads without a manual resource,
  shows alarm and monitoring separately, per-device alarm actions authorized by the backend
  (pairing with a user or a single login), no detector switches in the card, sections open by default
  (2.0.0-beta.1 to beta.3).
- **Wall display** recipient kind for kiosk displays such as TouchKio (2.0.0-beta.3).
- Shutoff-request icon follows its state; the integration still never operates a valve.

Changes since 2.0.0-beta.3:

- Dashboard card 0.6.2 (hardening, a precaution): the `hass` setter, `getCardSize` and the render
  path never throw any more. HA replaces a card whose `hass` setter throws by an empty
  "Configuration error" card until the page is reloaded (`hui-card.ts`, `update()`). The card now
  tolerates missing/null states, registry entries and attribute shapes, and on any render error it
  logs `water-leak-guard-card: render failed, retrying on the next update` once to the browser
  console, shows a small "Loading …" state (with an alarm line if an alarm is readable) and retries
  on the next update. The likely cause of the iPad "Configuration error" is the module load timing
  addressed by the loader resource below, not a throwing setter: HA renders panels only once
  states, config and services exist (`home-assistant.ts`).
- Dashboard card: fixed "Configuration error" instead of the card until a reload (e.g. iPad Companion
  app after an HA restart). HA writes extra modules into the page only when serving it, serves the
  frontend before custom integrations are set up, and never re-requests them; HA's
  `_customCreate` then shows its error card and waits for the element forever. In storage resource
  mode the integration now also keeps one Lovelace resource, a `data:` loader module that needs no
  server route, imports the card (with retries) once the integration serves it, and lets HA's
  `ll-rebuild` replace the error card. Created/updated at startup, removed with the last entry,
  never blocks setup; YAML resource mode keeps the extra module only. `lovelace` added to
  `after_dependencies`.
- **Security F04-FSR-H01:** damaged persisted records of configured external leak sensors can no
  longer silently end an ACTIVE alarm or its shutoff contribution, nor turn into an invented but
  trusted identity. Every `external_sources` record must be interpretable (known phase; valid IDs,
  entity and shutoff flag; for ACTIVE a valid Event-ID and aware start time; correctly typed
  optional fields), otherwise the existing Store recovery barrier applies: alarm and shutoff held,
  original bytes kept, external reset and ACK refused, ERROR repair, `storage_recovery_required`.
  The same applies to a missing list in a current-schema body and to a Store file that HA renamed
  to `water_leak_detection.runtime.<entry_id>.corrupt.<time>` because it was not valid JSON.
  **Behavior change for every installation, hydraulic-only included:** previously the second start
  after such a rename began as a new installation and silently dropped all stored alarms; now the
  barrier stays until a backup is restored or the copy is deliberately moved aside with HA stopped
  (accepting the loss of the stored state). The repair text explains both. Undamaged installations
  are unchanged.
- The wall display forms ("Add wall display", editing a display) link to the TouchKio automation
  example in the wiki (`Dashboard-Karte#wanddisplay--touchkio`): the display needs an automation to
  wake up and show the card on an alarm.

## 2.0.0-beta.3 — 2026-10-15

- Dashboard card 0.6.0: "High Flow bypass" and "Learning" start **expanded**. New option
  `collapsed: true` (editor: "Start with sections collapsed") starts them collapsed, needed only on short screens such
  as a Raspberry Pi 7″ display in landscape (800×480); in portrait (480×800) the default open card fits
  under the toolbar (idle about 550 px, card 448–464 px wide, measured ±15 px). In-card toggles stay in memory; changing the option resets to its default. Idle height
  (Chromium, ±15 px): expanded about 615/550/550 px at 320/386/500 px and about 465 px in two columns
  (744 px); collapsed unchanged at about 335 px (188 px in two columns).
- New recipient kind **wall display** (`kind: display`, options: "Add wall display") for a fixed display
  such as TouchKio: no notify service, no device tracker, never notified or part of dispatch, always
  counts as home, requires a pairing, permissions are the usual flags (global acknowledgement off by
  default, also for a hand-edited entry without the key). The session reports `kind` and `can_mute`; mute answers `mute_not_applicable` and the card
  hides it. The kind cannot be changed after creation. Entries without `kind` stay mobile; no migration.
  The admin acknowledgement form offers only mobile recipients. Wiki: TouchKio example automation.
- Wall display pairing: either a single login (🔑, binds the rights to the one kiosk session; renew it
  after the kiosk logs in again) or a **dedicated kiosk user** (👤). A kiosk user must be active, neither
  owner nor administrator, and used by no other recipient's pairing, neither as user nor through one of
  its logins (form errors `display_user_not_allowed`, `display_user_in_use`); in return no other
  recipient can select that user or its logins (`session_user_reserved_for_display`). The same rule is
  enforced when resolving sessions: such a hand-edited display never resolves and is logged by name.
  With a user pairing every login of the kiosk user counts as home, also a remote one with its
  password; docs and form texts recommend a non-admin kiosk user with its own strong password.
- Wall display login pairing: Companion app logins (`https://home-assistant.io/iOS…`, `…/android…`) and
  logins of a user that a mobile recipient's pairing uses are not offered, rejected
  (`display_login_not_allowed`) and refused at runtime with a warning; a mobile recipient cannot select
  the user of a display's login. Kiosk-user and display-login rules count the pairings of all instances
  of the integration.
- A display can no longer reset an external leak through the notification action or the
  `external_reset` service (rejected with `display_recipient` resp. not authorized); only the card's
  websocket command may act as a display. The recipient kind is read from the stored options.
- Dashboard card 0.6.1: `getCardSize()` returns 11 with a section expanded, 7 with both collapsed, 14
  during an alarm. New card tests for `canClear` and DE/EN I18N key parity.
- Recipients with an unknown or empty `kind` are logged by id and name (they receive no notifications);
  the external-reset validator rejects them as well.
- The shutoff-request binary sensor's icon follows its state via a new `icons.json`: `mdi:valve-open`
  while no shutoff is requested, `mdi:valve-closed` while one is requested, `mdi:valve` otherwise (the
  fixed `mdi:valve-closed` entity icon is gone). The card already shows `mdi:valve-closed` only for a
  requested shutoff and is unchanged.
- Wiki (TouchKio): recommend only turning the display on when the card's dashboard is the kiosk start
  page; a `text.set_value` page URL must use exactly TouchKio's `web_url` base (scheme, host, port),
  otherwise the browser has no stored login and the dashboard does not load.

## 2.0.0-beta.2 — 2026-10-14

- Dashboard card 0.5.0 – compact, collapsible, responsive layout. The idle single-column card
  (320–500 px wide, i.e. every masonry or sections column, which Home Assistant caps at about 500 px,
  including an iPad or a Raspberry Pi 7″ 800×480 display) shrinks from about 830–930 px to about 335 px
  (measured in Chromium, ±15 px depending on fonts); it fits under the HA toolbar on the 800×480 display.
  Two columns (about 190 px high) only when the card itself is at least about 600 px wide: panel view, or
  a sections view with `column_span` ≥ 2 and `grid_options: columns: full`. While monitoring is
  confirmed active and nothing is impaired (status and monitoring entities available, no source or
  store problem, no unreachable external sensor), a compact "Hydraulics active" pill replaces the
  monitoring row; every other state keeps the full row. All controls have a hit area of at least 44 px. Flatter header (about 76 px) with a smaller shield that text never overlaps;
  detectors as a 2×2 status grid; "High Flow bypass" and "Learning" are collapsible
  (summary row is a button with `aria-expanded`, collapsed by default, state kept per card across
  updates); the four learning values sit in one row. Two columns once the card itself is about 600 px
  wide (CSS container query). The alarm box comes right after the header. An insufficient learning
  state is no longer green; only "reliable" is.
- Card: no on/off switches anymore (maintainer decision). Slow Leak/Low Flow can be disabled from the
  card only inside the alarm box while that detector's alarm is ACTIVE ("Disable detection", same
  confirmation and `switch.turn_off` call). This and "Start bypass" during a High Flow alarm end the
  alarm and are therefore offered only to a paired device at home, like the external reset;
  away they are shown disabled ("Only possible at home"). HA entities and services stay unrestricted.
  The detector switches are never linked or opened from the card. `getCardSize()` 9 → 7 (14 during an
  alarm); `getGridOptions()` unchanged. Minimum card width 280 px (the container query would otherwise
  let the card collapse in a content-sized container).
- Card (also on main before): with monitoring reported active but the runtime store damaged or the source
  impaired (`source_unavailable`, `source_available: false`) the card was green "All quiet"; it is now
  yellow "Monitoring impaired", the monitoring row shows a yellow "Impaired" instead of a green "Active"
  and the detector tiles show "Paused" instead of "Ready". An alarm (headline and tile) keeps priority.
- Card: the mute button names the paired recipient ("Mute for Bea" / "Für Bea stummschalten", from the
  session's `recipient_name`, escaped; old text without a name), because with a user pairing a laptop
  mutes the paired phone's recipient.
- Card logic tests in plain Node without npm packages (`tests/card/card_logic.test.mjs`), run by the
  Validate workflow.
- Recipients can be paired with a Home Assistant **user** (new default, `session_user_id`, every normal
  login of that user, survives a new login) or, as before, with a single **login**
  (`session_token_id`). A login pairing wins over a user pairing. Existing login pairings keep working
  without migration; editing a recipient keeps its pairing unless changed. A user and a login can each
  be paired with one recipient only (new errors `session_user_already_paired`,
  `session_user_not_found`). Mute, acknowledgement, the Home check (paired recipient's tracker) and the
  external reset are unchanged. The options form field is now `session_pairing` with values
  `user:<id>` / `token:<id>`; the choices are labelled language-neutrally "👤 name" (user) and
  "🔑 name – client · last used" (login).
- New preview image `docs/assets/card-preview.png` (iPhone idle and Burst Leak alarm).

## 2.0.0-beta.1 — 2026-10-14

Major release for the dashboard: the card ships with the integration, shows alarm and hydraulic
monitoring state separately, and offers alarm actions per paired device, authorized only by the
backend. Detection, alarm, shutoff, acknowledgement semantics, persistence and MQTT provenance are
unchanged. Beta scope as before: without configured external leak sensors (H01 remains open).

- Dashboard card 0.4.1: `session` is requested only on connect/instance change, page visible again,
  alarm start, after a card command, on a change of the paired recipient's tracker and every 60 s
  during an alarm (no polling without an alarm; never per render); a detached card makes no requests.
  Home-only buttons are disabled at once when the visible tracker state is not `home`. The session
  answer now includes the recipient's `tracker_entity` (additive, not a secret).
- Dashboard card 0.4.0 (stage C): the card asks the backend (`session`) what this device may do and
  offers only those alarm actions – device mute, global acknowledgement (Home only) and external reset
  (Home, permission, with confirmation) – with the exact event/source binding and `config_entry_id`.
  Rejections are explained per error code (DE/EN). Unpaired devices and older backends stay view only.
  "Home" comes only from the backend; the browser person-entity hint is removed. No backend change.
- Dashboard card 0.3.2: the confirmation before ending a hydraulic alarm reads the detector phase from
  the resolved status sensor, also when the editor points at another sensor of the integration; the
  editor offers only status sensors (`include_entities`). During an ACTIVE High Flow alarm the bypass
  header no longer opens the bypass switch's more-info dialog.
- Dashboard card 0.3.1: alarm hints are now correct per kind (Slow/Low also end when the detector is
  switched off, High when the bypass starts, Burst only physically); switching off an alarming
  Slow/Low detector or starting the bypass during a High Flow alarm asks for confirmation. Generic
  "Leak alarm" headline when the alarm kind is unknown; no "Ready" pills while the runtime store needs
  recovery; no green "All quiet" while an external leak sensor is unreachable. Command placeholders
  match the backend (`external_reset`), still unused. Pairing help text no longer claims card support.
- Dashboard card 0.3.0 ships with the integration and loads automatically: the integration
  serves the bundled file and registers it as an extra frontend module with a content-digest
  cache buster. No file copy or dashboard resource needed. `frontend`/`http` are ordering-only
  `after_dependencies`; leak detection still starts without the frontend. Remove an older manual
  `/local/water-leak-guard-card.js` resource; a duplicate copy only logs a console warning.
- Dashboard card 0.2.0: shows the new hydraulic monitoring state (active, waiting for
  measurement, blocked) separately from the alarm state, with reason and MQTT provenance.
  Green only for confirmed active monitoring; detectors show "paused" otherwise. An ACTIVE
  alarm stays in the headline even while the status reports `source_unavailable`.
- Card no longer offers acknowledge/clear buttons that the backend cannot serve; it explains
  personal mute, Home-only global acknowledgement, external reset and how hydraulic alarms end.
- Backend contract for dashboard card actions (used by the card from 0.4.0): pair a recipient with one
  HA login as an optional field of the recipient entry (add/edit; alarm settings unchanged);
  WebSocket commands `session`, `mute` (device-scoped, anywhere), `acknowledge` (global, Home checked at commit) and
  `external_reset` (Home, permission). Identity is the paired login, never a client token; there is
  no command for hydraulic alarms. Stable error codes for the card.
- Card uses the Home Assistant device name as title; unavailable external sensors are no
  longer shown as dry.

## 1.2.0-beta.3

- Add a regular, always-available hydraulic monitoring status sensor with active,
  waiting-for-measurement and blocked states, plus source diagnostics.
- Translate entity and states in German and English; retain existing alarms,
  evidence, MQTT protection, notification and shutoff behavior.


All notable changes to Water Leak Guard are documented here.

## Dashboard card 0.1.0 (merged before 1.2.0-beta.3)

- Prepared the `water-leak-guard-card` Lovelace card (frontend only, no backend change):
  status, flow, detectors, bypass, external sensors and learning, DE/EN, light/dark.
  Acknowledge (anywhere) and clear alarm (Home only) call proposed WebSocket commands
  and fall back to the Configure dialog. See [docs/CARD.md](docs/CARD.md).

## 1.2.0-beta.1 — 2026-10-14 (release candidate, not published)

- Prepared restricted household beta for hydraulic Slow/Low/High/Burst detection,
  notifications, personal mute, Home-authorized ACK and readable event duration.
- Separated physical MQTT evidence intervals from reception timing so normal
  delivery jitter no longer interrupts Burst confirmation or Low quiet reset.
  Replay, timeout, restart and F15 protections remain unchanged.
- F04 adds separate Rolling/Long-Term learning and legacy-learning quarantine,
  with a new default Burst base of 3,500 L/h; explicit existing values are preserved.
- F04-FSR-H01 remains open for damaged active external-sensor records. This beta
  is restricted to installations without external sources or saved external records.
- Version metadata and a prerelease/not-latest publisher path are prepared.
  No merge, tag or GitHub release has been performed.

## 1.1.0 — 2026-10-10

### High Flow

- High Flow now uses the configured static threshold as its authoritative detector boundary; the default remains 600 L/h.
- Adaptive learning no longer raises or lowers the High threshold. The existing 45-minute / 500-litre activation logic and physical reset behavior remain unchanged.
- Normal high-consumption episodes can now be admitted to adaptive learning only after they end safely and are repeatedly confirmed.

### Low Flow stability

- Added a stability-based early Low Flow path while retaining the existing normal duration path as a safety net.
- With defaults, a continuously stable Low Flow can be confirmed after 30 minutes using a 15-minute time-weighted stability window.
- Stability uses a time-weighted median and requires 90% of confirmed window time inside the larger of ±20 L/h or ±10%.
- The default Low Flow reset is now 3 minutes below the quiet threshold; explicitly stored older values remain preserved.
- Legacy configurations with shorter Low detection times receive compatible derived stability defaults without destructive migration.

### Seasonal learning of normal High Flow

- A clean High MONITORING episode is first stored only as a candidate; one or two episodes cannot affect adaptive references.
- At least three comparable clean episodes within the rolling learning window are required. Peaks are comparable when the cluster satisfies `max_peak <= min_peak * 1.15`.
- The existing learning window, 30 days by default, also ages pending and confirmed High evidence so seasonal behavior naturally falls out of the model.
- Confirmed episodes retain their original completion timestamps and then enter the existing P95, short/long reference and confidence model.
- High Flow bypass, High ACTIVE, Burst/Rapid Rise, other active alarms, source outages, invalid measurements and evidence gaps exclude an episode from High learning.
- After every startup or restore, High learning remains blocked until the complete configured physical High reset has been observed from valid measurement evidence.
- Pending and confirmed High history is restore-safe, F15 clock-rollback-safe, deduplicated and bounded to the newest 4096 valid in-window entries.

### Compatibility and validation

- No new Home Assistant entities or user-facing options are required for the High confirmation gate.
- Existing configuration and stored learning data remain backward compatible.
- High remains static; confirmed normal High episodes can influence only the existing adaptive Burst context through the normal confidence and hydraulic safety limits.
- 995 repository tests passed.

### Still open

- F04 / Rapid Rise remains a separate detector-design topic and is intentionally not changed in this release.

## 1.0.3 — 2026-10-10

### Safety and reliability

- Hardened persistence and restore handling so malformed or stale runtime data cannot silently weaken confirmed safety state.
- Negative, invalid, stale and out-of-order measurements no longer provide reset or quiet evidence.
- Added plausibility handling for the optional cumulative water meter and prevented rejected meter jumps from being accepted without fresh evidence.
- Preserved confirmed leak events and Water Shut Off requests across source outages and restore paths.
- Notification delivery is tracked per recipient and route, with retry-safe acknowledgement handling and cleanup of ended-event workers.
- Configuration/control changes are applied independently from the arrival of a new flow measurement.
- Source changes no longer inherit old meter baselines or unconfirmed monitoring evidence from a different sensor.

### Deterministic measurement evidence

- Replaced automatic sensor-cadence classification with deterministic evidence from consecutive fresh, valid flow reports.
- Internal ticks never create leak or quiet evidence.
- Constant and irregular report intervals are accepted without cadence learning.
- The optional expert maximum report gap is deterministic: intervals above the configured limit contribute zero time without deleting already confirmed monitoring progress.
- Temporary `unknown`, `unavailable` or invalid flow states pause Slow/Low/High monitoring without discarding already confirmed progress.
- Time spent unavailable contributes zero evidence; the first valid returning report also contributes zero time.
- Burst candidates and Rapid-Rise history remain conservative across observation gaps, while already ACTIVE events remain active.
- A real source rebind remains destructive for unconfirmed evidence, preventing progress from one physical meter from being transferred to another.

### Release and validation hardening

- Release publication is bound to the exact validated commit and verifies existing tags before accepting or creating a release.
- Added extensive regression coverage for persistence, evidence timing, outages, notification routing, source changes, restore behavior and release integrity.
- 713 repository tests passed.

### Known documented limits

- A Home Assistant restart still discards unconfirmed monitoring candidates; ACTIVE events are restored and offline time never counts as evidence.
- Without an explicit maximum report gap, a silent communications outage that never produces `unknown`/`unavailable` cannot be distinguished from a legitimate slowly reporting sensor.
- The separate detector-design topics F02, F04, F08 and the fachliche Rapid-Rise definition remain intentionally reserved for a later feature release.

## 1.0.2 — 2026-10-07

### Added

- Added the repository license: **GNU Affero General Public License v3.0 only (AGPL-3.0-only)**.

### Fixed

- Saving a Configure subsection no longer closes the complete Home Assistant options flow.
- Measurement-source and expert-setting changes return to the main Configure menu after saving.
- Adding, editing, or removing a notification recipient returns to the notification-recipient submenu.
- Added an explicit **Back to configuration** entry to the notification-recipient submenu.
- Fixed literal `\\n\\n` escape sequences being rendered in recipient descriptions.
- Simplified the recipient overview to compact Markdown names instead of long notification-service and tracker IDs.
- Added clearer **Save/Add/Remove and go back** action labels.
- Added regression coverage for Configure navigation and description rendering.

## 1.0.1 — 2026-10-06

### Improved

- Notification-recipient setup now shows all already configured alert devices instead of only the device currently being edited.
- The overview stays visible while adding, editing, or removing recipients.
- Each configured recipient is shown with display name, Companion notification service, and matching device tracker.
- The same overview is available both during initial setup and later through **Configure → Notification recipients**.
- Internal recipient IDs and action tokens remain hidden.

## 1.0.0 — 2026-10-06

### Stable release

- First stable release of Water Leak Guard / Wasserwächter.
- The published manifest explicitly uses `integration_type: "service"`; the integration is therefore exposed through **Settings → Devices & services → Integrations**, not through **Helpers**.
- Supersedes the 0.3.0 GitHub release, whose tag was created before the integration-type and visible-name corrections landed on `main`.
- Keeps the existing technical domain `water_leak_detection` and config-entry model, so an update does not create a new helper/domain.
- Includes the completed detection, notification, acknowledgement, Water Shut Off, adaptive-learning, hydraulic-plausibility, localization, and post-install configuration work from the 0.x roadmap.
- Adds release metadata regression coverage that requires the manifest to stay a normal `service` integration.

## 0.3.0 — 2026-10-06

### Fixed before first 0.3.0 release

- Integration is classified as a normal Home Assistant service integration instead of a helper, so it appears under **Settings → Devices & services → Integrations**.
- Complete runtime localization for English and German using Home Assistant's configured language.
- Device names, entity names, translated sensor states, action labels, and Companion notification text now follow the Home Assistant language.
- Notification recipients can be selected during initial setup.
- Measurement sources, notification recipients, and expert settings can all be reopened later through **Configure**.
- Measurement source entities can additionally be changed through Home Assistant's **Reconfigure** action.

### Added

- Continuous rolling adaptive normal-flow learning.
- Learning confidence states: insufficient, learning, reliable.
- Short-term and long-term references for seasonal adaptation.
- Hydraulic plausibility model using nominal pipe diameter and static pressure.
- Adaptive High Flow and Burst Leak thresholds.
- Rapid rate-of-rise Burst Leak detection.
- Learned maximum, confidence, coverage, hydraulic reference, and effective-threshold sensors.
- `water_leak_detection.reset_learning` action.
- Detector reason in leak/shutoff event payloads.
- Deterministic tests for adaptive learning, hydraulic context, and Burst behavior.

### Safety behavior

- Suspicious High/Burst candidates are excluded from learning.
- High Flow bypass periods are excluded from learning.
- Insufficient learning confidence does not raise safety thresholds.
- Burst Leak remains active during High Flow bypass.
- Adaptive thresholds are bounded by the hydraulic plausibility envelope.

## 0.2.0 — 2026-10-06

### Added

- Multiple Companion App notification recipients.
- Per-device mute.
- Backend-authorized global acknowledgement while the responding device is Home.
- Trusted stationary Home-device support.
- Return-home re-notification for active, globally unacknowledged events.
- Persistent acknowledgement state.
- Add/edit/remove recipient options UI.
- Critical Burst notification payloads for iOS and Android.

## 0.1.0 — 2026-10-06

### Added

- Initial Home Assistant custom integration.
- Config Flow and Options Flow.
- Flow/total source selection and unit normalization.
- Slow Leak, Low Flow, High Flow, and Burst Leak detectors.
- Independent Slow Leak and Low Flow enable switches.
- High Flow bypass.
- Persistent detector/event state.
- Independent Water shutoff request.
- Backend entities, actions, events, translations, and automated tests.
