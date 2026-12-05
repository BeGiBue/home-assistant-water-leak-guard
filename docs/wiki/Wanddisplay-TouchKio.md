# Wanddisplay mit TouchKio

Diese Anleitung führt Schritt für Schritt zu einem fest montierten Display, etwa einem Raspberry Pi mit [TouchKio](https://github.com/leukipp/touchkio). Es zeigt die Karte „Water Leak Guard“, wacht bei einem Alarm auf und darf dort quittieren. Voraussetzung ist der Wasserwächter ab 2.0.0. Die Karte wird mit der Integration ausgeliefert und hat seit 3.0.0 dieselbe Versionsnummer.

![Karte auf dem Raspberry Pi 7″: hochkant ruhig und bei Burst-Alarm, quer mit eingeklappten Abschnitten](https://raw.githubusercontent.com/BeGiBue/home-assistant-water-leak-guard/main/docs/assets/card-wall-display.png)

*Die Bilder zeigen die Karte 0.6.2 aus Version 2.0.0 in Chromium mit simuliertem Home Assistant (Pi 7″ hochkant 480×800 und quer 800×480, 56 px hohe Leiste, Sitzung als Wanddisplay). Auf echter Hardware wurde nicht getestet.*

## Was ist ein Wanddisplay, und warum ein eigener Empfängertyp?

Ein Wanddisplay ist ein Empfänger der Art „Wanddisplay“. Im Unterschied zu einem Handy:

- Es hat keinen Benachrichtigungsdienst und bekommt nie Benachrichtigungen.
- Es hat keinen Device Tracker und gilt bei jeder Prüfung auf „zuhause“ immer als zuhause.
- Es kann nicht stummschalten, und die Karte zeigt den Knopf dort nicht. Es gibt ja nichts stummzuschalten.

Das Rechtemodell einfach gesagt: Wer vor dem Display steht, hat die Rechte des Displays. Das Display wird nicht daran erkannt, wer davor steht, sondern daran, mit welcher Anmeldung die Karte geladen wurde (siehe Schritt 1 und 2). Gib dem Display deshalb nur Rechte, die für alle im Haushalt und für Besuch in Ordnung sind. Die Karte selbst ist keine Vertrauensgrenze. Das Backend prüft jede Aktion erneut.

## Voraussetzungen und Hardware

- Ein Raspberry Pi mit Display und TouchKio. Laut README von TouchKio liefert TouchKio Display an/aus und die Helligkeit als `light`-Entität und kann die Adresse der Seite setzen (Navigation). Eine Entität für Benachrichtigungen und Töne hat es nicht. Genaueres und die Einrichtung über MQTT stehen im [README von TouchKio](https://github.com/leukipp/touchkio).
- TouchKio öffnet als Startseite (`web_url`) das Dashboard mit der Karte.
- Die Entitäts-IDs von TouchKio gibt diese Anleitung nicht vor. Du findest sie unter *Einstellungen → Geräte & Dienste → Geräte → TouchKio* (Gerät des Displays). Alle Namen in den Beispielen sind Platzhalter.

## Schritt 1: Kiosk-Benutzer anlegen

1. Unter *Einstellungen → Personen → Benutzer* (erweiterter Modus nötig) einen eigenen Benutzer anlegen, zum Beispiel „Wanddisplay“.
2. Der Benutzer ist kein Administrator und nicht der Besitzer. Er ist ein lokales Konto mit Benutzername und einem eigenen, starken Passwort, das du sonst nirgends verwendest. Bietet deine Version von Home Assistant die Option „Nur im lokalen Netzwerk anmelden“, schalte sie ein. Das begrenzt den Zugriff aus der Ferne, ersetzt aber kein starkes Passwort.
3. Das Kiosk-Gerät (TouchKio) mit diesem Benutzer anmelden und das Dashboard mit der Karte als Startseite einstellen.

> Wichtig: Koppelst du das Display mit dem Benutzer („👤“), zählt jede Anmeldung dieses Benutzers als das Display und damit als zuhause. Das gilt auch für eine Anmeldung aus der Ferne mit seinem Passwort. Deshalb ein starkes, einmaliges Passwort und keine Adminrechte.

## Schritt 2: Wanddisplay hinzufügen

*Einstellungen → Geräte & Dienste → Wasserwächter → Konfigurieren → Benachrichtigungsempfänger → „Wanddisplay hinzufügen (ohne Push, immer zuhause)“*

| Feld | Bedeutung |
|---|---|
| Anzeigename | Name des Displays, zum Beispiel „Wanddisplay Flur“. |
| Kopplung des Displays (erforderlich) | Pflicht, sonst erkennt die Karte das Display nicht. Auswahl siehe unten. |
| Globales Quittieren erlauben | Darf die Karte auf diesem Display Alarme für alle quittieren? Standardmäßig aus. |
| Externen Reset erlauben | Darf die Karte auf diesem Display externe Lecks zurücksetzen? Das beendet den Alarm des Sensors. Standardmäßig aus. |
| Zurück ohne Speichern | Verlässt das Formular ohne Änderung. |

Für die Kopplung gibt es zwei Möglichkeiten:

- „👤 Kiosk-Benutzer“ (einfacher): der Benutzer aus Schritt 1. Die Rechte gelten für jede Anmeldung dieses Benutzers und bleiben bei einer Neuanmeldung des Kiosk-Geräts erhalten.
- „🔑 Anmeldung“ (strenger): genau die eine Anmeldung des Kiosk-Geräts. Die Rechte hängen nur an dieser Sitzung. Meldet sich das Kiosk-Gerät neu an, musst du die Kopplung erneuern. Long-Lived-Tokens zählen nie.

Eine gekoppelte Anmeldung hat Vorrang vor einer Kopplung an den Benutzer. Gezählt werden die Kopplungen aller Instanzen der Integration.

Was das Formular ablehnt, und warum:

| Meldung (sinngemäß) | Grund |
|---|---|
| Wanddisplay braucht eine Kopplung | Ohne Kopplung kann die Karte das Display nicht erkennen. |
| Besitzer oder Administrator nicht erlaubt | Ein Display gilt immer als zuhause. Ein Administratorkonto an der Wand hätte zu viel Macht. Lege einen eigenen Kiosk-Benutzer an oder wähle die einzelne Anmeldung („🔑“). |
| Benutzer oder eine seiner Anmeldungen ist schon mit einem anderen Empfänger gekoppelt | Ein Display braucht einen Benutzer, den sonst niemand nutzt. |
| Anmeldung kann kein Wanddisplay sein | Anmeldungen der Companion App (Handy, Tablet) und Anmeldungen eines Benutzers, den ein Handy-Empfänger nutzt, werden nicht angeboten. Sonst wäre dieses Handy überall „zuhause“. Wähle die Anmeldung des Kiosk-Browsers. |

Umgekehrt kann kein anderer Empfänger den Kiosk-Benutzer oder eine seiner Anmeldungen wählen („einem Wanddisplay zugeordnet“).

Die Art des Empfängers lässt sich nach dem Anlegen nicht ändern. Zum Umstellen entfernst du den Eintrag und legst ihn neu an. Name, Kopplung und Häkchen lassen sich jederzeit bearbeiten. Kennung und Token bleiben dabei erhalten.

## Schritt 3: Karte auf dem Kiosk-Dashboard

Hochkant (480×800, Standard, Abschnitte offen):

```yaml
type: custom:water-leak-guard-card
```

Quer (800×480) passt die ruhige Karte nur eingeklappt unter die Leiste:

```yaml
type: custom:water-leak-guard-card
collapsed: true
```

Ansicht im Panel-Modus, mit zwei Spalten, wenn die Karte mindestens etwa 600 px breit ist:

```yaml
views:
  - title: Wasser
    path: wasser
    type: panel
    cards:
      - type: custom:water-leak-guard-card
```

Höhen der ruhigen Karte (je nach Schrift ±15 px, gemessen mit simuliertem Home Assistant): eingeklappt (`collapsed: true`) etwa 335 px, offen etwa 500 bis 550 px. Hochkant (etwa 744 px unter der 56 px hohen Leiste) passt die offene Karte, quer (etwa 420 px) nur die eingeklappte. Ein Alarm braucht mehr Platz (etwa 750 bis 900 px). Der Alarmkasten steht oben, der Rest wird gescrollt.

Zum Layout: Spalten im Masonry-Layout und Abschnitte sind in Home Assistant höchstens etwa 500 px breit. Die Karte ist dort einspaltig. Mehr dazu unter [Dashboard-Karte](Dashboard-Karte#layout).

## Schritt 4: Automation, die das Display aufweckt

Das Dashboard mit der Karte ist schon die Startseite des Kiosks. Dann reicht es, das Display bei einem Alarm einzuschalten. Empfohlen:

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

Optional, nur wenn der Kiosk sonst eine andere Seite zeigt, setzt du zusätzlich die Adresse der Seite:

```yaml
  - action: text.set_value
    target:
      entity_id: text.touchkio_flur_page_url          # Platzhalter: Seiten-URL von TouchKio
    data:
      # Platzhalter: gleiche Basis-URL wie web_url von TouchKio, nur der Pfad deines Dashboards
      value: "http://192.168.1.20:8123/wasser"
```

> Gleicher Ursprung: Verwende dasselbe Schema, denselben Host und denselben Port wie die Start-URL von TouchKio (`web_url`). Nur der Pfad darf abweichen. Ein anderer Host (IP statt Hostname oder umgekehrt) ist für den Browser ein anderer Ursprung ohne gespeicherte Anmeldung. Dann lädt das Dashboard oder die Karte nicht.

## Was das Display im Alarm kann

| Aktion | Wanddisplay |
|---|---|
| Stummschalten | nie (der Knopf fehlt, es gibt keine Benachrichtigung) |
| Global quittieren | wenn „Globales Quittieren erlauben“ gesetzt ist. Nie „Nur zuhause möglich“ |
| Externes Leck zurücksetzen | wenn „Externen Reset erlauben“ gesetzt ist. Nur über die Karte, nicht über eine Aktion in einer Benachrichtigung oder einen Dienst |
| Erkennung abschalten (Slow Leak, Low Flow) und Bypass starten (High Flow) im Alarm | immer angeboten, weil das Display als gekoppelt und zuhause gilt. Mit Rückfrage in der Karte. Beendet den laufenden Alarm samt Absperranforderung |
| Burst Leak | weder abschaltbar noch per Bypass zu unterdrücken |

Quittieren stoppt nur Benachrichtigungen. Es beendet weder Erkennung noch Alarm noch Absperranforderung (siehe [Alarmstufen und Quittierung](Alarmstufen-und-Quittierung)).

## Fehlerbehebung

- Karte zeigt „Konfigurationsfehler“: Meist hat die Seite das Kartenmodul beim Start von Home Assistant nicht rechtzeitig bekommen. Seite neu laden. Die Integration legt dafür unter *Einstellungen → Dashboards → ⋮ → Ressourcen* den Eintrag „water-leak-guard-card loader“ an. Nicht löschen. Seit 3.0.3 bleibt die Karte auch dann auffindbar, wenn eine andere Karte die Registry für Custom Elements austauscht. Einzelheiten unter [Troubleshooting](Troubleshooting) und [Dashboard-Karte](Dashboard-Karte#installation).
- Karte fehlt nach dem Update: Home Assistant neu starten und auf dem Kiosk hart neu laden oder den Browser-Cache leeren. In der Companion App den Frontend-Cache zurücksetzen. Prüfen, ob der Eintrag „water-leak-guard-card loader“ vorhanden ist (nicht im YAML-Modus für Ressourcen).
- Display reagiert nicht auf die Automation: Die Entitäts-ID des Display-Lichts unter *Geräte → TouchKio* prüfen (die Beispiele sind Platzhalter), die MQTT-Verbindung von TouchKio prüfen und die Automation im Verlauf ansehen. Bei der Adresse der Seite: gleiche Basis-URL wie `web_url` (siehe oben).
- Karte zeigt „nur Anzeige“ oder keine Aktionen (Kopplung „🔑 Anmeldung“): Das Kiosk-Gerät hat sich neu angemeldet. Erneuere die Kopplung unter *Wanddisplay bearbeiten → Kopplung des Displays*.
- Reparaturhinweis „Sicherheitszustand muss wiederhergestellt werden“ (`.corrupt`): Der Laufzeitspeicher war beschädigt. Alarme bleiben vorsichtshalber erhalten, Quittieren und Reset sind gesperrt. Das Vorgehen beschreiben [Persistenz und Betrieb](Persistenz-und-Betrieb) und der Reparaturhinweis in Home Assistant.

## Sicherheit und Grenzen

- Bei einer Kopplung an den Benutzer zählt jede Anmeldung dieses Benutzers als das Display, auch aus der Ferne mit dem Passwort. Deshalb ein starkes, einmaliges Passwort, kein Admin und nicht der Besitzer.
- Physischer Zugriff: Wer am Display steht, hat dessen Rechte. Das sind Quittieren, je nach Häkchen der Reset und im Alarm Erkennung abschalten oder Bypass starten. Gib nur frei, was für alle im Haus in Ordnung ist.
- Das Backend begrenzt die Karte, nicht Home Assistant. Entitäten und Dienste bleiben dort uneingeschränkt nutzbar. Der Kiosk-Benutzer kann in Home Assistant tun, was seine Benutzerrechte erlauben. Ohne Adminrechte ist das eingeschränkt, ersetzt aber keine Absicherung des Dashboards.
- Nicht getestet: echte Hardware mit Raspberry Pi und TouchKio, Browser Mod, Töne auf dem Display.

Weiter: [Dashboard-Karte](Dashboard-Karte) · [Installation und Konfiguration](Installation-und-Konfiguration) · [Alarmstufen und Quittierung](Alarmstufen-und-Quittierung)
