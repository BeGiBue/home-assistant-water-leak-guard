# Dashboard card / Dashboard-Karte (Lovelace)

**English** | [Deutsch](#deutsch)

## English

The dashboard card ships with Water Leak Guard and has the same version number as the integration (currently 3.2.0-beta.2). It is a view of the existing entities, services and card commands, not a trust boundary. The card holds no recipient token or reset nonce. Only the backend checks permissions, presence and allowed alarm actions. The integration works fully without the card.

The card has been tested with a simulated Home Assistant in the browser and in CI, but not yet in a real installation.

![Card in normal state and during a Burst Leak alarm with device actions](https://raw.githubusercontent.com/BeGiBue/home-assistant-water-leak-guard/main/docs/assets/card-preview.png)

### Installation

The card comes with the integration. There is nothing to copy and no resource to add.

1. Install or update the integration through the Marketplace (HACS before Home Assistant 2026.11) and restart Home Assistant.
2. Reload the browser or Companion app.
3. In the dashboard, choose *Add card → Water Leak Guard*.

The integration serves the card as an extra frontend module and keeps one resource entry, "water-leak-guard-card loader". This entry makes the card load on pages that were opened while Home Assistant was starting. Do not delete it. It is removed together with the integration's last entry.

### Options

```yaml
type: custom:water-leak-guard-card
entity: sensor.water_leak_guard_status  # optional; without it the first instance is used
title: Water Leak Guard                 # optional; without it the device name
show_flow: true
show_detectors: true
show_bypass: true
show_external: true
show_learning: true
show_background: true                   # shield with water in the card header
bypass_presets: [60, 120, 240]          # minutes, 1–1440
collapsed: false                        # true: bypass and learning start collapsed
```

Use `collapsed: true` on low screens such as the 7″ Raspberry Pi display in landscape. The card has one column up to about 600 px width and two columns above that, for example in a panel view.

### What the card shows

- Header with the alarm state, leak alarm and shutoff request. An active alarm always stays visible.
- Hydraulic monitoring: active, waiting for measurement or blocked, with reason. Green and "All quiet" appear only when monitoring is confirmed active, measurements are current and no detector is switched off. While the bypass runs, it says "Bypass active". With Slow Leak or Low Flow switched off, the card is yellow and says "Detection partly off".
- During an alarm, the alarm box directly below the header.
- Flow with High and Burst markers, and a status grid of the four detectors (display only).
- High Flow bypass and learning model as collapsible sections. The learning section also shows the learned Burst Leak limit and its trial.
- External leak sensors, if configured.

The card has no on/off switches. Switch detectors on or off on the integration's device page.

### Alarm actions per device

Rights belong to a notification recipient. Pair a device under *Configure → Notification recipients → Edit recipient → Pairing for the dashboard card*:

- "👤 name" (user, default): every app and browser login of that user. "Home" still comes from the recipient's device tracker.
- "🔑 user – app/browser": exactly one login. It takes precedence over the user pairing, for example for an iPad that needs different rights than the phone.

| Device | Actions offered |
|---|---|
| not paired | none, "display only" |
| paired, away | mute for this recipient. Global acknowledgement and alarm-ending actions show "Only possible at home" |
| paired, at home, with permission | mute, acknowledge globally, reset an external leak, "Switch off detection" for Slow/Low, "Start bypass" for High (via the bypass section also for Slow/Low) |
| wall display (always home) | as permitted by its flags, no mute |

Actions that end an alarm ("Switch off detection", "Start bypass", "Reset external leak") ask for confirmation inside the card. The confirmation expires after 30 seconds. Burst Leak can neither be switched off nor bypassed. Muting and acknowledging only affect notifications. They end neither detection, alarm nor shutoff request.

The backend checks every action again when it runs. If it rejects an action, the card shows a message such as "Only possible at home".

### Wall display

A fixed display without the Companion app (for example TouchKio) is set up under *Configure → Notification recipients → Add wall display*. It gets no notifications, cannot mute and always counts as home. It needs a pairing: either a dedicated kiosk user without admin rights or the single login of the kiosk device.

Every session recognised as the display has its rights. With a user pairing that includes a remote login with the kiosk user's password, so give that user a strong password of its own. A step-by-step guide is in the Wiki (German): [Wanddisplay mit TouchKio](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Wanddisplay-TouchKio).

### Card commands

The card uses these WebSocket commands. All accept an optional `config_entry_id` (needed with several instances). Identity comes only from the connection's login and user. Long-lived tokens never count.

| Command | Fields | Effect |
|---|---|---|
| `water_leak_detection/session` | – | returns pairing, home state and permissions |
| `water_leak_detection/mute` | `event_id` | mute for this device |
| `water_leak_detection/acknowledge` | `event_id` | global acknowledgement (permission and `home` required) |
| `water_leak_detection/external_reset` | `event_id`, `source_id`, `source_generation` | reset an external leak (permission and `home` required) |

Error codes: `not_paired`, `not_home`, `not_allowed`, `event_not_active`, `not_committed`, `rejected`, `instance_not_found`, `mute_not_applicable`.

There is no command for hydraulic alarms. They end when the flow meets their quiet condition.

### Known limitations

- Muting exactly during a reload of the integration can get lost and still report success.
- If a recipient's pairing changes while a message is being handed to it, that one message can be lost.
- If the device tracker is not visible to a user, the card locks home-only buttons only after the next permission query. The backend rejects them until then.
- If saving fails during an external reset, the card reports "rejected" instead of "not saved". Alarm and shutoff request stay active.

More details are in the Wiki (German): [Dashboard-Karte](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Dashboard-Karte).

## Deutsch

[English](#english) | **Deutsch**

Die Dashboard-Karte wird mit Water Leak Guard ausgeliefert und trägt dieselbe Versionsnummer wie die Integration (derzeit 3.2.0-beta.2). Sie ist eine Ansicht auf die vorhandenen Entitäten, Dienste und Kartenbefehle und keine Vertrauensgrenze. Die Karte enthält weder Empfänger-Token noch Reset-Nonce. Berechtigungen, Anwesenheit und erlaubte Alarmaktionen prüft nur das Backend. Die Integration funktioniert auch ohne Karte vollständig.

Getestet ist die Karte mit simuliertem Home Assistant im Browser und in der CI, aber noch nicht in einer echten Installation.

Das Vorschaubild steht im englischen Teil oben.

### Installation

Die Karte kommt mit der Integration. Du musst nichts kopieren und keine Ressource eintragen.

1. Die Integration über den Marketplace (vor Home Assistant 2026.11 über HACS) installieren oder aktualisieren und Home Assistant neu starten.
2. Browser oder Companion App neu laden.
3. Im Dashboard *Karte hinzufügen → Water Leak Guard* wählen.

Die Integration stellt die Karte als zusätzliches Frontend-Modul bereit und hält einen Ressourceneintrag „water-leak-guard-card loader“. Dieser Eintrag sorgt dafür, dass die Karte auch auf Seiten lädt, die während des Starts von Home Assistant geöffnet wurden. Lösche ihn nicht. Er verschwindet mit dem letzten Eintrag der Integration.

### Optionen

```yaml
type: custom:water-leak-guard-card
entity: sensor.wasserwachter_status   # optional; ohne Angabe wird die erste Instanz genommen
title: Wasserwächter                  # optional; ohne Angabe der Gerätename
show_flow: true
show_detectors: true
show_bypass: true
show_external: true
show_learning: true
show_background: true                 # Schutzschild mit Wasser im Kopf der Karte
bypass_presets: [60, 120, 240]        # Minuten, 1–1440
collapsed: false                      # true: Bypass und Lernmodell starten eingeklappt
```

`collapsed: true` passt für niedrige Bildschirme wie das 7″-Display des Raspberry Pi im Querformat. Bis etwa 600 px Breite ist die Karte einspaltig, darüber zweispaltig, zum Beispiel in einer Panel-Ansicht.

### Was die Karte zeigt

- Kopf mit Alarmstatus, Leckalarm und Absperranforderung. Ein aktiver Alarm bleibt immer sichtbar.
- Hydraulische Überwachung: aktiv, warte auf Messung oder gesperrt, mit Grund. Grün und „Alles ruhig“ erscheinen nur bei bestätigt aktiver Überwachung, aktueller Messung und ohne ausgeschalteten Detektor. Während eines Bypass steht oben „Bypass aktiv“. Sind Slow Leak oder Low Flow ausgeschaltet, ist die Karte gelb und meldet „Erkennung teilweise aus“.
- Bei einem Alarm der Alarmkasten direkt unter dem Kopf.
- Durchfluss mit Marken für High und Burst und ein Statusraster der vier Detektoren (nur Anzeige).
- High-Flow-Bypass und Lernmodell als einklappbare Abschnitte. Beim Lernmodell steht auch die gelernte Rohrbruch-Grenze mit ihrem Probebetrieb.
- Externe Lecksensoren, wenn eingerichtet.

Ein- und Ausschalter hat die Karte nicht. Detektoren schaltest du auf der Geräteseite der Integration ein oder aus.

### Alarmaktionen pro Gerät

Die Rechte gehören zu einem Benachrichtigungsempfänger. Gekoppelt wird unter *Konfigurieren → Benachrichtigungsempfänger → Empfänger bearbeiten → Kopplung für die Dashboard-Karte*:

- „👤 Name“ (Benutzer, Standard): jede App- und Browser-Anmeldung dieses Benutzers. „Zuhause“ kommt weiter vom Device Tracker des Empfängers.
- „🔑 Benutzer – App/Browser“: genau eine Anmeldung. Sie hat Vorrang vor der Kopplung an den Benutzer, etwa für ein iPad mit anderen Rechten als das Telefon.

| Gerät | Angebotene Aktionen |
|---|---|
| nicht gekoppelt | keine, „nur Anzeige“ |
| gekoppelt, unterwegs | Stummschalten für diesen Empfänger. Globale Quittierung und Aktionen, die einen Alarm beenden, zeigen „Nur zuhause möglich“ |
| gekoppelt, zuhause, mit Berechtigung | Stummschalten, global quittieren, externes Leck zurücksetzen, „Erkennung abschalten“ bei Slow/Low, „Bypass starten“ bei High (über den Abschnitt Bypass auch bei Slow/Low) |
| Wanddisplay (immer zuhause) | je nach Häkchen, kein Stummschalten |

Aktionen, die einen Alarm beenden („Erkennung abschalten“, „Bypass starten“, „Externes Leck zurücksetzen“), fragen in der Karte nach. Die Rückfrage verfällt nach 30 Sekunden. Burst Leak lässt sich weder abschalten noch per Bypass unterdrücken. Stummschalten und Quittieren betreffen nur die Benachrichtigungen. Sie beenden weder Erkennung noch Alarm noch Absperranforderung.

Das Backend prüft jede Aktion beim Ausführen erneut. Lehnt es eine Aktion ab, zeigt die Karte eine Meldung wie „Nur zuhause möglich“.

### Wanddisplay

Ein fest montiertes Display ohne Companion App (zum Beispiel TouchKio) legst du unter *Konfigurieren → Benachrichtigungsempfänger → Wanddisplay hinzufügen* an. Es bekommt keine Benachrichtigungen, kann nicht stummschalten und gilt immer als zuhause. Es braucht eine Kopplung: entweder einen eigenen Kiosk-Benutzer ohne Adminrechte oder die einzelne Anmeldung des Kiosk-Geräts.

Jede Sitzung, die als das Display erkannt wird, hat seine Rechte. Bei einer Kopplung an den Benutzer gilt das auch für eine Anmeldung aus der Ferne mit dem Passwort des Kiosk-Benutzers. Gib diesem Benutzer deshalb ein eigenes, starkes Passwort. Eine Anleitung Schritt für Schritt steht im Wiki: [Wanddisplay mit TouchKio](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Wanddisplay-TouchKio).

### Kartenbefehle

Die Karte nutzt diese WebSocket-Befehle. Alle nehmen optional `config_entry_id` an (nötig bei mehreren Instanzen). Die Identität ergibt sich nur aus Anmeldung und Benutzer der Verbindung. Long-Lived-Tokens zählen nie.

| Befehl | Felder | Wirkung |
|---|---|---|
| `water_leak_detection/session` | – | liefert Kopplung, Anwesenheit und Berechtigungen |
| `water_leak_detection/mute` | `event_id` | Stummschalten für dieses Gerät |
| `water_leak_detection/acknowledge` | `event_id` | globale Quittierung (Berechtigung und `home` nötig) |
| `water_leak_detection/external_reset` | `event_id`, `source_id`, `source_generation` | externes Leck zurücksetzen (Berechtigung und `home` nötig) |

Fehlercodes: `not_paired`, `not_home`, `not_allowed`, `event_not_active`, `not_committed`, `rejected`, `instance_not_found`, `mute_not_applicable`.

Für hydraulische Alarme gibt es keinen Befehl. Sie enden, wenn der Durchfluss ihre Ruhebedingung erfüllt.

### Bekannte Grenzen

- Stummschalten genau während eines Neuladens der Integration kann verloren gehen und trotzdem Erfolg melden.
- Ändert sich die Kopplung eines Empfängers, während gerade eine Meldung an ihn übergeben wird, kann diese eine Meldung entfallen.
- Ist der Device Tracker für einen Benutzer nicht sichtbar, sperrt die Karte die Buttons für „zuhause“ erst nach der nächsten Abfrage der Berechtigung. Bis dahin lehnt das Backend ab.
- Schlägt beim externen Zurücksetzen das Speichern fehl, meldet die Karte „abgelehnt“ statt „nicht gespeichert“. Alarm und Absperranforderung bleiben aktiv.

Mehr Einzelheiten stehen im Wiki: [Dashboard-Karte](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Dashboard-Karte).
