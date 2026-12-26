# Dashboard-Karte

Die Dashboard-Karte „Water Leak Guard“ gehört seit 2.0.0-beta.1 zur Integration. Seit 3.0.0 trägt sie dieselbe Versionsnummer wie die Integration, aktuell 3.1.4.

Die Karte ist eine Ansicht und Bedienoberfläche, aber keine Vertrauensgrenze. Ob eine Aktion erlaubt ist, entscheidet ausschließlich das Backend. Die Integration funktioniert auch ohne die Karte unverändert.

![Karte im Normalzustand und bei Burst-Leak-Alarm mit Geräteaktionen](https://raw.githubusercontent.com/BeGiBue/home-assistant-water-leak-guard/main/docs/assets/card-preview.png)

## Installation

Du musst nichts kopieren und keine Ressource eintragen.

1. Die Integration über den Marketplace (vor Home Assistant 2026.11 über HACS) installieren oder aktualisieren und Home Assistant neu starten.
2. Browser oder Companion App neu laden.
3. Im Dashboard *Karte hinzufügen → Water Leak Guard* wählen.

Die Integration stellt die Datei beim Start unter `/water_leak_detection/water-leak-guard-card.js` bereit und lädt sie in jedes Dashboard, im UI- und im YAML-Modus. Die Adresse enthält einen Prüfwert aus dem Dateiinhalt. So bleibt nach Updates keine alte Version im Browser-Cache. `frontend` und `http` bestimmen nur die Reihenfolge beim Laden. Scheitert die Registrierung, startet die Leckerkennung trotzdem. Dann fehlt nur die Karte, und im Log steht eine Warnung.

Im UI-Modus für Ressourcen legt die Integration zusätzlich genau einen Eintrag unter *Ressourcen* an: „water-leak-guard-card loader“ (`data:text/javascript…`). Er lädt die Karte auch auf einer Seite, die während des Starts von Home Assistant geöffnet wurde, und verhindert so den „Konfigurationsfehler“ bis zum Neuladen. Lösche ihn nicht. Er verschwindet mit dem letzten Eintrag der Integration. Beim Deinstallieren entfernst du deshalb zuerst die Einträge der Integration und dann die Integration im Marketplace.

Seit 3.0.3 bleibt die Karte auffindbar, wenn eine andere Karte oder ein Add-on den Polyfill `@webcomponents/scoped-custom-element-registry` lädt. Dieser ersetzt `window.customElements` durch eine neue, leere Registry, und Home Assistant meldet dann „Custom element doesn't exist“. Die Karte meldet sich und ihren Editor jetzt in der jeweils aktuellen Registry an.

```yaml
type: custom:water-leak-guard-card
entity: sensor.wasserwachter_status   # optional; der Editor bietet nur Status-Sensoren an
title: Wasserwächter                  # optional; sonst Gerätename aus Home Assistant
show_flow: true
show_detectors: true
show_bypass: true
show_external: true
show_learning: true
show_background: true                 # Schutzschild mit Wasser im Kopf
bypass_presets: [60, 120, 240]        # Minuten, 1–1440
```

## Was die Karte zeigt

- Kopf: nur der Alarmstatus, dazu „Leckalarm“ und „Absperrung angefordert“. Ein aktiver Alarm bleibt immer sichtbar, auch wenn die Messquelle ausfällt.
- Hydraulische Überwachung: eine eigene Zeile mit Aktiv, Warte auf Messung oder Gesperrt, bei Gesperrt mit Grund und Messherkunft. Grün und „Alles ruhig“ erscheinen nur bei bestätigt aktiver Überwachung, aktueller Messung und ohne ausgefallenen externen Sensor. Während eines Bypass steht oben „Bypass aktiv“. Sind Slow Leak oder Low Flow ausgeschaltet, ist die Karte gelb, und oben steht „Erkennung teilweise aus“.
- Bei einem Alarm steht der Alarmkasten direkt unter dem Kopf.
- Der Durchfluss mit High- und Burst-Grenze und ein kompaktes 2×2-Raster der Detektoren Slow, Low, High und Burst. Das Raster ist reine Anzeige ohne Schalter.
- High-Flow-Bypass und Lernmodell sind einklappbar. Die Zusammenfassung zeigt zum Beispiel „Aus – nichts wird unterdrückt“ oder „Aktiv – noch 1 h 30 min (bis 21:00)“ mit „Beenden“ und „Zuverlässig · 30/30 Tage“. Grün ist nur ein zuverlässiges Lernmodell. Darunter steht die gelernte Rohrbruch-Grenze: ab wann sie verfügbar ist, wie oft sie im Probebetrieb ausgelöst hätte oder dass sie aktiv ist. Einschalten kannst du sie auf der Geräteseite.
- Externe Lecksensoren, wenn eingerichtet.

Seit 3.1.2 ändert die Karte bei einem neuen Messwert nur, was sich wirklich geändert hat, also die Zahl und den Balken. Ihren Inhalt baut sie dafür nicht neu auf. Das Dashboard springt deshalb nicht mehr nach oben, wenn ein neuer Wert kommt oder ein Abschnitt auf- oder zugeklappt wird, auch nicht in Safari und der App für iOS und macOS. Ein aufgeklappter Abschnitt „Grund und Messherkunft“ bleibt bei Aktualisierungen offen, und der Durchflussbalken gleitet zum neuen Wert. Der Tastaturfokus bleibt nach dem Neuzeichnen auf dem Bedienelement.

## Layout

Seit Karte 0.5.0 ist die ruhige Karte einspaltig nur etwa 335 px hoch (gemessen, je nach Schrift etwa ±15 px). Spalten im Masonry-Layout und Abschnitte sind in Home Assistant höchstens etwa 500 px breit. Dort ist die Karte einspaltig, auch auf dem iPad und dem alten 7″-Display des Raspberry Pi.

Zwei Spalten zeigt sie nur, wenn sie selbst mindestens etwa 600 px breit ist. Links stehen dann Kopf, Alarm, Überwachung und Durchfluss, rechts Erkennung, Bypass, externe Sensoren und Lernmodell. Das gilt in der Panel-Ansicht oder in einem Abschnitt über mehrere Spalten (`column_span` ≥ 2) mit `grid_options: columns: full`. Ein Beispiel für ein Wanddisplay:

```yaml
views:
  - title: Wasser
    type: panel
    cards:
      - type: custom:water-leak-guard-card
```

Ist die hydraulische Überwachung bestätigt aktiv und nichts gestört, auch kein externer Sensor unerreichbar, zeigt ein grüner Hinweis „Hydraulische Überwachung aktiv“ in der Durchflusszeile das an. In jedem anderen Zustand erscheint die volle Zeile mit Grund. Sind Speicher oder Messquelle gestört, steht dort gelb „Überwachung eingeschränkt“ statt „Alles ruhig“. Die Schaltfläche zum Stummschalten nennt den gekoppelten Empfänger („Für Bea stummschalten“). Hell und dunkel und die Einstellung „Bewegung reduzieren“ werden beachtet.

## Abschnitte auf- oder zugeklappt

Seit Karte 0.6.0 starten „High-Flow-Bypass“ und „Lernmodell“ aufgeklappt. Die ruhige Karte ist dann einspaltig etwa 550 px hoch, bei 320 px Breite etwa 615 px. Mit `collapsed: true` (im Editor „Abschnitte eingeklappt starten“) starten sie zugeklappt. Dann ist die ruhige Karte einspaltig etwa 335 px hoch. Alle Werte sind gemessen, ±15 px.

Altes 7″-Display des Raspberry Pi:

- Hochkant (480×800): Der Standard mit offenen Abschnitten passt. Die ruhige Karte ist bei 448 bis 464 px Breite etwa 550 px hoch. Ihre Unterkante liegt bei etwa 613 px unter einer 56 px hohen Leiste (Platz etwa 744 px). `collapsed` ist nicht nötig. Ein Alarm braucht mehr Platz (etwa 850 bis 900 px). Der Alarmkasten steht oben.
- Quer (800×480): Nur eingeklappt passt die ruhige Karte unter die Leiste (etwa 420 px Platz).

```yaml
type: custom:water-leak-guard-card
collapsed: true   # nur für 800×480 quer oder andere niedrige Bildschirme
```

Auf- und Zuklappen in der Karte bleibt bis zum Neuladen der Seite erhalten. Eine Änderung der Option im Editor setzt auf den neuen Standard zurück.

## Wanddisplay / TouchKio

> Die vollständige Anleitung (Kiosk-Benutzer, Formular, Karte, Automation, Fehlerbehebung) steht unter [Wanddisplay mit TouchKio](Wanddisplay-TouchKio).

![Karte auf dem Raspberry Pi 7″: hochkant ruhig und bei Burst-Alarm, quer eingeklappt](https://raw.githubusercontent.com/BeGiBue/home-assistant-water-leak-guard/main/docs/assets/card-wall-display.png)

Ein fest montiertes Display hat weder Benachrichtigungen der Companion App noch einen Device Tracker. Beispiele sind [TouchKio](https://github.com/leukipp/touchkio) auf einem Raspberry Pi oder ein anderer Kiosk-Browser für Home Assistant. Dafür gibt es den Empfängertyp Wanddisplay (*Konfigurieren → Benachrichtigungsempfänger → Wanddisplay hinzufügen*). Er bekommt keine Benachrichtigungen, kann nicht stummschalten und gilt immer als zuhause. Er braucht eine Kopplung: einen eigenen Kiosk-Benutzer ohne Adminrechte oder die einzelne Anmeldung des Kiosks.

Jede Sitzung, die als das Display erkannt wird, hat seine Rechte. Bei einer Kopplung an den Benutzer gilt das auch für eine Anmeldung aus der Ferne. Gib dem Kiosk-Benutzer deshalb ein eigenes, starkes Passwort. Alles Weitere steht auf der [Anleitungsseite](Wanddisplay-TouchKio).

Auf dem 7″-Display reicht hochkant (480×800) der Standard. Quer (800×480) setzt du `collapsed: true` (siehe oben).

Empfohlene Automation: Das Dashboard mit der Karte ist die Startseite des Kiosks (TouchKio `web_url`). Bei einem Leck reicht es, das Display einzuschalten. Die Entitäts-IDs sind Platzhalter. Die echten stehen unter *Einstellungen → Geräte & Dienste → Geräte → TouchKio*.

```yaml
alias: Wasserwächter – Display bei Leck einschalten
triggers:
  - trigger: event
    event_type: water_leak_detection_event_started
  - trigger: state
    entity_id: binary_sensor.wasserwachter_leckalarm   # Platzhalter: Leckalarm der Integration
    to: "on"
actions:
  - action: light.turn_on
    target:
      entity_id: light.touchkio_flur_display          # Platzhalter: Display-Licht von TouchKio
    data:
      brightness_pct: 100
mode: single
```

Zeigt der Kiosk sonst eine andere Seite, lässt sich zusätzlich die Adresse der Seite setzen. Sie braucht genau dieselbe Basis-URL (Schema, Host, Port) wie `web_url` von TouchKio, sonst fehlt die gespeicherte Anmeldung. Beispiel und Warnung stehen in [Schritt 4 der Anleitung](Wanddisplay-TouchKio#schritt-4-automation-die-das-display-aufweckt).

## Bedienung mit Rückfrage

Die Karte hat keine Ein- und Ausschalter mehr. Slow Leak und Low Flow lassen sich in der Karte nur im Alarmkasten abschalten, solange ihr Alarm läuft („Erkennung abschalten“). Bei High Flow bietet der Alarmkasten „Bypass starten“. Über den Abschnitt „High-Flow-Bypass“ geht das auch bei Slow Leak und Low Flow. Beides beendet den laufenden Alarm sofort, einschließlich seines Beitrags zur Absperranforderung, ohne die Ursache zu beheben.

Die Karte fragt deshalb mit einer Warnung nach. Die Rückfrage erscheint in der Karte selbst und nicht als Browser-Dialog und verfällt nach 30 Sekunden. Beide Aktionen bietet die Karte, wie das Zurücksetzen eines externen Lecks, nur einem gekoppelten Gerät zuhause an. Kurz gesagt: Quittieren geht von überall, einen Alarm beenden nur von zuhause.

Burst lässt sich weder abschalten noch per Bypass unterdrücken. Ein- und Ausschalten außerhalb eines Alarms geht über die Geräteseite der Integration. Die Entitäten und Dienste selbst bleiben in Home Assistant uneingeschränkt nutzbar.

## Alarmaktionen pro Gerät

Die Rechte hängen am Empfänger. Gekoppelt wird beim passenden Benachrichtigungsempfänger: *Konfigurieren → Benachrichtigungsempfänger → Empfänger bearbeiten → Kopplung für die Dashboard-Karte*.

- „👤 Name“ (Benutzer, Standard): jede App- und Browser-Anmeldung dieses Benutzers. Die Kopplung übersteht Ab- und Anmelden und eine Neuinstallation. Auch ein Laptop-Browser dieses Benutzers bekommt dann die Rechte des Empfängers. „Zuhause“ kommt aber immer vom Device Tracker des Empfängers.
- „🔑 Name – App/Browser“: genau eine Anmeldung, etwa wenn ein Benutzer auf iPad und Telefon verschiedene Rechte haben soll. Eine gekoppelte Anmeldung hat Vorrang vor der Kopplung an den Benutzer.

Ein Benutzer und eine Anmeldung gehören jeweils zu höchstens einem Empfänger. Die übrigen Einstellungen des Empfängers ändern sich dadurch nicht. Bestehende Kopplungen an eine Anmeldung gelten weiter.

| Gerät | Angebotene Aktionen |
|---|---|
| nicht gekoppelt (zum Beispiel Desktop-Browser) | keine, Hinweis „nur Anzeige“ |
| gekoppelt, unterwegs | Für *Empfänger* stummschalten (zum Beispiel „Für Bea stummschalten“). „Global quittieren“ gesperrt („Nur zuhause möglich“) |
| gekoppelt, unterwegs, Alarm Slow, Low oder High | zusätzlich „Erkennung abschalten“ oder „Bypass starten“ gesperrt („Nur zuhause möglich“) |
| Wanddisplay (gekoppelt, gilt immer als zuhause) | kein Stummschalten. Global quittieren und externes „Zurücksetzen“ je nach Berechtigung, im Alarm „Erkennung abschalten“ oder „Bypass starten“. Nie „Nur zuhause möglich“ |
| gekoppelt, zuhause, mit Berechtigung | Stummschalten, global quittieren, bei externem Leck „Zurücksetzen“, bei Slow oder Low „Erkennung abschalten“, bei High „Bypass starten“. Wo ein Alarm endet, jeweils mit Rückfrage |

- Stummschalten wirkt nur auf das eigene Gerät. Quittieren stoppt die Benachrichtigungen für alle. Beides beendet weder Erkennung noch Alarm noch Absperranforderung.
- Für hydraulische Alarme gibt es keinen Knopf zum Löschen oder Zurücksetzen.
- „Zuhause“ bestimmt der Device Tracker des gekoppelten Empfängers. Das Backend prüft ihn beim Ausführen. Auch ein stationäres iPad braucht einen Tracker auf `home`.
- Bei einer Kopplung an eine einzelne Anmeldung endet die Kopplung, wenn sich das Gerät neu anmeldet oder die Anmeldung gelöscht wird. Dann wählst du die neue Anmeldung oder stellst auf „Benutzer“ um.

Abgelehnte Aktionen erscheinen als verständliche Meldung, zum Beispiel „Dieses Gerät ist laut Device Tracker nicht zuhause“. Technische Einzelheiten zu Befehlen und Fehlercodes stehen unter [Entitäten, Aktionen und Events](Home-Assistant-Schnittstellen#dashboard-karte-und-kartenbefehle).

## Stand und Grenzen

Die Karte ist mit der vollständigen Testsuite in der CI und mit einem simulierten Home Assistant im Browser getestet. Jede Etappe wurde unabhängig anhand des Codes geprüft. Ein Test in einer echten Installation steht aus. Bewusst offene Punkte mit geringer Auswirkung und alle Einzelheiten stehen in der [Kartendokumentation](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/docs/CARD.md).

Nach einem Update ist ein Neustart von Home Assistant nötig. Browser oder App laden die Karte danach neu.
