<p align="center">
  <img src="https://raw.githubusercontent.com/BeGiBue/home-assistant-water-leak-guard/main/docs/assets/logo-160.png?v=2" alt="Water Leak Guard" width="160">
</p>

# Water Leak Guard

[![Open in the Marketplace](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=BeGiBue&repository=home-assistant-water-leak-guard&category=integration)

**English** | [Deutsch](https://github.com/BeGiBue/home-assistant-water-leak-guard#deutsch)

## English

Home Assistant integration that detects abnormal water consumption and possible leaks from the flow sensor of an existing water meter. It ships with a matching dashboard card.

- **Current release:** 3.2.0 ([changelog](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/CHANGELOG.md))
- Minimum Home Assistant version: 2026.9.0
- Domain: `water_leak_detection`
- Languages: English, French, German, Italian, Portuguese, Spanish and Ukrainian, following Home Assistant. Regional variants of Portuguese and Spanish use the European texts. Any other language shows English.

> MQTT flow sensors need the time of measurement in the JSON field `timestamp`, including the time zone. wmbusmeters provides it. Without it, leak detection stays blocked.

> Important: The integration detects suspicious water usage and provides a shutoff request. It cannot guarantee that water damage is prevented. It never operates a valve itself. Closing a valve automatically is an automation you set up yourself, and you should test it carefully.

### Features

- Four separate detectors: Slow Leak, Low Flow, High Flow and Burst Leak.
- Temporary High Flow bypass, for example for the garden or pool. It suppresses Slow Leak, Low Flow and High Flow. Burst Leak and external sensors stay active.
- Notifications to several Companion App devices, with per-device mute and global acknowledgement only at home.
- A separate shutoff request entity for your own valve automation. Acknowledging an alarm never clears it.
- Learns your normal peak consumption and derives a tighter Burst Leak limit. After a trial it switches itself on and tells you on your phone.
- Optional external leak sensors (`binary_sensor`).
- Dashboard card with per-device alarm actions and support for wall displays.
- Alarms, acknowledgements and learned data survive restarts. An unavailable sensor never counts as zero flow, and only real flow reports count as evidence (`last_reported` tells new reports from cached states).

### Installation

Water Leak Guard is in the official Marketplace catalog.

1. Open it with the button at the top, or go to Settings → Marketplace and search for "Water Leak Guard". Install it. Before Home Assistant 2026.11 the button opens HACS.
2. Restart Home Assistant if the Marketplace asks for it under Repairs.
3. Add the integration under **Settings → Devices & services → Add integration**.

Manual installation: copy `custom_components/water_leak_detection` to `<config>/custom_components/` and restart.

### Detector defaults

| Detector | Purpose | Default |
|---|---|---|
| Slow Leak | Very small continuous loss | ≥ 3 L/h for 60 min |
| Low Flow | Moderate flow lasting too long | 150 to < 600 L/h for 60 min, or steady for 30 min |
| High Flow | Sustained unusually high use | from 600 L/h, for 45 min or 500 L |
| Burst Leak | Major leak or pipe failure | from 3,500 L/h for 30 s, or 10 s on a rapid rise |

A water flow alarm ends once the flow has stayed low for long enough. Slow Leak, Low Flow and High Flow also end when you start the bypass, Slow Leak and Low Flow also when you switch their detection off. An acknowledgement stops notifications but does not end the alarm. The main thresholds can be changed in the expert settings.

### Dashboard card

![Water Leak Guard card: idle, sections open, 350 px wide, light theme](https://raw.githubusercontent.com/BeGiBue/home-assistant-water-leak-guard/main/docs/assets/water-leak-quiet-350-light.png) ![Water Leak Guard card: Burst Leak alarm, sections open, 350 px wide, light theme](https://raw.githubusercontent.com/BeGiBue/home-assistant-water-leak-guard/main/docs/assets/water-leak-burst-350-light.png)

The card loads automatically with the integration. Choose **Add card → Water Leak Guard**. It shows the alarm state and the monitoring state separately. On a paired device it offers exactly the alarm actions the backend allows.

### Documentation

Most of the documentation is in the Wiki (German):

- [Wiki home](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki)
- [Installation and configuration](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Installation-und-Konfiguration)
- [Leak classes and detection logic](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Leckageklassen-und-Erkennungslogik)
- [Alarm levels and acknowledgement](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Alarmstufen-und-Quittierung)
- [Water shutoff](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Water-Shut-Off)
- [External leak sensors](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Externe-Lecksensoren)
- [Adaptive learning](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Adaptives-Lernen-und-Hydraulik)
- [Dashboard card](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Dashboard-Karte) and [wall display with TouchKio](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Wanddisplay-TouchKio)
- [Persistence and restart behaviour](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Persistenz-und-Betrieb)
- [Troubleshooting](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Troubleshooting)

In English and German in the repository:

- [Configuration reference](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/docs/CONFIGURATION.md)
- [Dashboard card reference](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/docs/CARD.md)

Independent community project with no affiliation to Home Assistant. Tested with automated tests against Home Assistant 2026.9.4, 2026.11.0 and 2026.12.3, and with a simulated Home Assistant for the card. Not tested on every real device or meter. License: [AGPL-3.0-only](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/LICENSE).

## Deutsch

[English](https://github.com/BeGiBue/home-assistant-water-leak-guard#english) | **Deutsch**

Home-Assistant-Integration, die auffälligen Wasserverbrauch und mögliche Lecks anhand des Durchflusssensors eines vorhandenen Wasserzählers erkennt. Eine passende Dashboard-Karte ist dabei.

- **Aktueller Release:** 3.2.0 ([Changelog](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/CHANGELOG.md))
- Mindestversion von Home Assistant: 2026.9.0
- Domain: `water_leak_detection`
- Sprachen: Deutsch, Englisch, Französisch, Italienisch, Portugiesisch, Spanisch und Ukrainisch, je nach Einstellung von Home Assistant. Regionale Varianten von Portugiesisch und Spanisch zeigen die europäischen Texte. Bei jeder anderen Sprache erscheint Englisch.

> MQTT-Durchflusssensoren brauchen die Messzeit mit Zeitzone im JSON-Feld `timestamp`. Bei wmbusmeters ist es vorhanden. Ohne dieses Feld bleibt die Leckerkennung gesperrt.

> Wichtig: Die Integration erkennt auffälligen Wasserverbrauch und stellt eine Absperranforderung bereit. Dass kein Wasserschaden entsteht, kann sie nicht garantieren. Ein Ventil betätigt sie nie selbst. Das automatische Schließen eines Ventils ist eine Automation, die du selbst einrichtest, und du solltest sie sorgfältig testen.

### Funktionen

- Vier getrennte Detektoren: Slow Leak, Low Flow, High Flow und Burst Leak.
- Zeitlich begrenzter High-Flow-Bypass, etwa für Garten oder Pool. Er unterdrückt Slow Leak, Low Flow und High Flow. Burst Leak und externe Sensoren bleiben aktiv.
- Benachrichtigungen an mehrere Geräte mit Companion App, mit Stummschalten pro Gerät und globaler Quittierung nur zuhause.
- Eine eigene Entität für die Absperranforderung, für deine Ventil-Automation. Eine Quittierung löscht sie nie.
- Lernt eure normalen Verbrauchsspitzen und leitet daraus eine engere Rohrbruch-Grenze ab. Nach einem Probebetrieb schaltet sie sich selbst ein und meldet das aufs Handy.
- Optionale externe Lecksensoren (`binary_sensor`).
- Dashboard-Karte mit Alarmaktionen pro Gerät und Unterstützung für Wanddisplays.
- Alarme, Quittierungen und Lerndaten überstehen Neustarts. Ein nicht verfügbarer Sensor gilt nie als null Durchfluss, und nur echte Durchflussmeldungen zählen als Evidenz (`last_reported` unterscheidet neue Meldungen von zwischengespeicherten Zuständen).

### Installation

Der Wasserwächter steht im offiziellen Katalog des Marketplace.

1. Mit dem Button oben öffnen oder unter Einstellungen → Marketplace nach „Water Leak Guard“ suchen, dann installieren. Vor Home Assistant 2026.11 führt der Button zu HACS.
2. Home Assistant neu starten, wenn der Marketplace unter Reparaturen dazu auffordert.
3. Die Integration unter **Einstellungen → Geräte & Dienste → Integration hinzufügen** einrichten.

Manuelle Installation: `custom_components/water_leak_detection` nach `<config>/custom_components/` kopieren und neu starten.

### Standardwerte der Detektoren

| Detektor | Zweck | Standard |
|---|---|---|
| Slow Leak | Sehr kleiner, dauerhafter Verlust | ≥ 3 l/h für 60 min |
| Low Flow | Mäßiger Durchfluss, der zu lange anhält | 150 bis < 600 l/h für 60 min, oder gleichmäßig für 30 min |
| High Flow | Anhaltend ungewöhnlich hoher Verbrauch | ab 600 l/h, für 45 min oder 500 l |
| Burst Leak | Großes Leck oder Rohrbruch | ab 3.500 l/h für 30 s, bei schnellem Anstieg 10 s |

Ein Alarm zum Durchfluss endet, wenn der Durchfluss lange genug niedrig ist. Slow Leak, Low Flow und High Flow enden auch beim Start des Bypass, Slow Leak und Low Flow auch beim Ausschalten ihrer Erkennung. Eine Quittierung stoppt die Benachrichtigungen, beendet den Alarm aber nicht. Die wichtigsten Schwellen lassen sich in den Experteneinstellungen ändern.

### Dashboard-Karte

Die Vorschaubilder stehen im englischen Teil oben.

Die Karte wird mit der Integration automatisch geladen. Wähle **Karte hinzufügen → Water Leak Guard**. Sie zeigt Alarmstatus und Zustand der Überwachung getrennt. Auf einem gekoppelten Gerät bietet sie genau die Alarmaktionen an, die das Backend erlaubt.

### Dokumentation

Die ausführliche Dokumentation steht im Wiki:

- [Startseite des Wikis](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki)
- [Installation und Konfiguration](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Installation-und-Konfiguration)
- [Leckageklassen und Erkennungslogik](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Leckageklassen-und-Erkennungslogik)
- [Alarmstufen und Quittierung](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Alarmstufen-und-Quittierung)
- [Water Shut Off](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Water-Shut-Off)
- [Externe Lecksensoren](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Externe-Lecksensoren)
- [Adaptives Lernen](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Adaptives-Lernen-und-Hydraulik)
- [Dashboard-Karte](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Dashboard-Karte) und [Wanddisplay mit TouchKio](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Wanddisplay-TouchKio)
- [Persistenz und Neustartverhalten](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Persistenz-und-Betrieb)
- [Troubleshooting](https://github.com/BeGiBue/home-assistant-water-leak-guard/wiki/Troubleshooting)

Auf Englisch und Deutsch im Repository:

- [Konfigurationsreferenz](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/docs/CONFIGURATION.md#deutsch)
- [Referenz der Dashboard-Karte](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/docs/CARD.md#deutsch)

Unabhängiges Community-Projekt ohne Verbindung zu Home Assistant. Getestet mit automatischen Tests gegen Home Assistant 2026.9.4, 2026.11.0 und 2026.12.3 und für die Karte mit simuliertem Home Assistant. Nicht auf jedem echten Gerät und Zähler getestet. Lizenz: [AGPL-3.0-only](https://github.com/BeGiBue/home-assistant-water-leak-guard/blob/main/LICENSE).
