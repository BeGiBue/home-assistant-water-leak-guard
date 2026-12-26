# Alarmstufen und Quittierung

## Grundsatz

Der Wasserwächter trennt die physische Erkennung von der menschlichen Reaktion.

Eine Quittierung bedeutet nur: Jemand hat den Alarm gesehen und die weiteren Benachrichtigungen für dieses Ereignis beeinflusst. Sie bedeutet nicht, dass die Leckage vorbei ist. Deshalb kann eine Leckage nach einer Quittierung weiter als aktiv angezeigt werden.

---

# 1. Alarmstufen

Die Leckageklassen haben diese Dringlichkeit:

| Detektor | Stufe | Charakter |
|---|---|---|
| Slow Leak | Hinweis (Notice) | klein, aber dauerhaft |
| Low Flow | Hinweis (Notice) | mäßig, ungewöhnlich lange |
| High Flow | Warnung (Warning) | hoher, möglicherweise berechtigter Verbrauch |
| Burst Leak | Kritisch (Critical) | akute schwere Leckage |

## Priorität beim Versand an die Companion App

Eine kritische Meldung soll auch bei „Nicht stören“ einen Ton abspielen. Pro Handy stellst du getrennt ein, ob sie bei Rohrbruch (Burst Leak) und bei externen Lecks kommt. Beides ist bei neuen Empfängern eingeschaltet. Auf dem iPhone musst du kritische Hinweise für die Home-Assistant-App erlauben.

So wird sie verschickt:

- iOS: Critical Interruption
- Android: hohe Priorität und Alarm-Stream
- TTL 0
- Priority high

Die Stufen sind wichtiger als ein einzelnes plattformspezifisches Feld der Benachrichtigung.

## Erinnerungen

Rohrbruch und externe Lecks werden alle 15 Minuten erneut gemeldet, bis der Alarm endet, quittiert oder auf dem Handy stummgeschaltet wird. Slow Leak, Low Flow und High Flow melden sich einmal, und noch einmal bei deiner Heimkehr.

---

# 2. Quittierung pro Ereignis

Jedes bestätigte Leck bekommt eine eigene Event-ID. Quittierungen gehören immer genau zu dieser Event-ID. Die Folge:

- Ereignis A wird quittiert.
- Die physische Situation endet.
- Später beginnt ein neues Ereignis B.
- B ist nicht automatisch quittiert.

Eine frühere Quittierung kann künftige Leckagen also nie dauerhaft stummschalten.

---

# 3. Persönliche Stummschaltung

Jeder Benachrichtigungsempfänger kann den aktuellen Alarm für sein eigenes Gerät stummschalten. Dieses Gerät bekommt dann für die aktuelle Event-ID keine Erinnerungen mehr, bis du nach Hause kommst. Andere Geräte sind davon nicht betroffen.

Unverändert bleiben auch der Zustand des Detektors, die Entität des Leckalarms, die Anforderung zum Absperren, andere Empfänger und künftige Event-IDs.

## Warum pro Gerät?

Eine Person kann mehrere Geräte haben, und ein gemeinsames Tablet nutzen oft mehrere Personen. Die Reaktion hängt deshalb am konfigurierten Companion-Empfänger und nicht pauschal an einer `person.*`-Entität.

---

# 4. Globale Quittierung

Eine globale Quittierung unterdrückt weitere normale Alarmbenachrichtigungen für die aktuelle Event-ID bei allen Empfängern. Den Detektor, das Leckereignis und die Anforderung zum Absperren beendet sie nicht.

## Autorisierung

Global quittieren darf ein Empfänger nur, wenn zwei Bedingungen erfüllt sind:

1. Der Empfänger ist dafür eingerichtet.
2. Sein zugeordneter `device_tracker.*` meldet gerade genau `home`. Ein Wanddisplay hat keinen Tracker und gilt immer als zuhause (siehe [Dashboard-Karte](Dashboard-Karte#wanddisplay--touchkio) und die Anleitung [Wanddisplay mit TouchKio](Wanddisplay-TouchKio)). Ein Wanddisplay bekommt keine Benachrichtigungen und kann deshalb auch nicht über eine Benachrichtigung quittieren.

## Zwei Sicherheitsstufen

Die Bedingung „zuhause“ wird zweimal geprüft:

- Anzeige: Die Schaltfläche „Für alle quittieren“ erscheint nur, wenn das Gerät gerade zuhause ist.
- Backend: Beim Eingang der Aktion prüft das Backend den Tracker erneut.

Dass die Schaltfläche sichtbar ist, gilt nicht als Autorisierung.

---

# 5. Gerät ist nicht zuhause

Ein Gerät außerhalb der Home-Zone darf sich selbst stummschalten, aber nicht global quittieren. Kommt trotzdem ein Versuch zur globalen Quittierung an, lehnt das Backend ihn ab und protokolliert ein eigenes Rejected-Event.

## Begründung

Eine globale Quittierung soll ausdrücken: Vor Ort ist jemand, der die Lage prüfen kann und Verantwortung für den aktiven Alarm übernimmt. Ein entferntes Mobilgerät darf diesen Sicherheitsstatus nicht allein setzen.

---

# 6. Stationäres vertrauenswürdiges Gerät zuhause

Ein Beispiel ist ein iPad, das dauerhaft im Haus bleibt und von mehreren Haushaltsmitgliedern genutzt wird. Es lässt sich als vertrauenswürdiges stationäres Gerät (trusted stationary home device) einrichten.

Für die globale Quittierung gelten weiter dieselben Voraussetzungen: Der Empfänger darf global quittieren, und sein Tracker meldet `home`.

Die Einstellung dokumentiert, dass dieses Gerät bewusst als gemeinsames Terminal zuhause gilt. Wer das Tablet gerade in der Hand hält, versucht die Integration nicht zu erraten.

---

# 7. Rückkehr nach Hause

Ein wichtiges Sonderverhalten betrifft den Wechsel `not_home -> home`. Kommt ein eingerichtetes Gerät nach Hause zurück, während das Leckereignis noch aktiv und nicht global quittiert ist, wird es erneut benachrichtigt. Dabei entfällt die persönliche Stummschaltung dieses Geräts für die aktuelle Event-ID.

## Warum?

Die Heimkehr verändert die Lage. Unterwegs kann jemand bewusst stummgeschaltet haben. Zuhause ist die aktive Leckage wieder unmittelbar relevant. Die Heimkehr ist deshalb ein neuer Moment für Aufmerksamkeit.

---

# 8. Warum bleibt der Alarm trotz Quittierung sichtbar?

Ob ein Alarm sichtbar ist, ergibt sich aus dem Zustand des Detektors. Die Quittierung verändert nur den Zustand der Benachrichtigungen.

Beispiel Slow Leak:

1. 60 Minuten lang fließen 7 l/h.
2. Slow Leak wird aktiv.
3. Jemand quittiert global.
4. Die Pushmeldungen verstummen.
5. Es fließen weiter 7 l/h.
6. Slow Leak bleibt aktiv.
7. Erst 10 Minuten unter 3 l/h beenden ihn.

Dasselbe Prinzip gilt für alle vier Klassen, jeweils mit eigener Resetbedingung.

---

# 9. Ende eines Ereignisses

Erfüllt der Detektor seine physische Resetbedingung, wechselt er auf `idle`. Das Ende des Ereignisses wird ausgelöst, und der gespeicherte Quittierungszustand für diese Event-ID wird entfernt. Beim nächsten Ereignis beginnt die Quittierung von vorn.

---

# 10. Zusammenfassung

| Aktion | Detektor | Push dieses Geräts | Push anderer Geräte | Globaler Push | Shut Off |
|---|---|---|---|---|---|
| Persönlich stummschalten | bleibt aktiv | aus | bleibt | bleibt | unverändert |
| Global quittieren | bleibt aktiv | aus | aus | aus | unverändert |
| Physische Resetbedingung erfüllt | endet | Ereignis endet | Ereignis endet | Ereignis endet | wird neu berechnet |

## F04 V3: externe Alarme und eigener Reset

Mehrere externe `binary_sensor`-Quellen bekommen jeweils eine eigene Event-ID und eigene Quittierungen. Normale Quittierung und persönliche Stummschaltung beenden weder hydraulische noch externe aktive Alarme. Einen Beitrag zur Absperranforderung geben sie auch nicht frei.

Der gesonderte Reset externer Melder (External Reset) verlangt die eigene Berechtigung `allow_external_reset` (standardmäßig aus), einen aktuellen Tracker auf `home` und alle aktuellen Bindungen an Event, Quelle, Empfänger und Nonce. `trusted_stationary` allein reicht nicht. Erst wenn das Schreiben in den Store von Home Assistant gelungen ist, setzt die Integration genau diese Quelle auf WAITING. Dort bleibt sie bis zu einem echten OFF, auch über einen Neustart hinweg. Andere Alarme bleiben erhalten. Einzelheiten und frische Aktionen nach einem Neustart stehen unter [F04 V3](F04-V3).

## Quittierung und hydraulische Überwachung

Persönliche Stummschaltung und globale Quittierung ändern weder die Freigabe der Quelle noch `hydraulic_monitoring_status`. Aktiv, Warten und Gesperrt hängen nicht davon ab, ob Benachrichtigungen quittiert sind. Eine persönliche Stummschaltung unterwegs ist keine globale Quittierung. Diese verlangt weiterhin die aktuelle Berechtigung des Empfängers und die Home-Zone, geprüft auf dem Server. Eine Schaltfläche in der Oberfläche ist keine Autorisierung.

Hydraulische Alarme haben keinen Befehl zum Löschen oder Zurücksetzen. Sie enden nach ihren physischen Resetregeln. Slow und Low enden außerdem, wenn der Detektor ausgeschaltet wird. Slow, Low und High enden, wenn der Bypass startet. Burst endet nur physisch. Der gesonderte, berechtigte External Reset betrifft ausschließlich seine externe Quelle. Siehe [Sensor und Kartenbefehle](Home-Assistant-Schnittstellen).

## Quittierung in der Dashboard-Karte

Die [Dashboard-Karte](Dashboard-Karte) bietet einem gekoppelten Gerät genau die Aktionen an, die das Backend gerade erlaubt:

- persönliches Stummschalten für dieses Gerät, auch unterwegs,
- globale Quittierung (Berechtigung und Device Tracker auf `home`),
- Reset externer Melder (Berechtigung und `home`, mit Rückfrage in der Karte).

Die Rechte hängen am Gerät. Ein iPad zuhause kann global quittieren, das Telefon desselben Benutzers unterwegs nur sich selbst stummschalten. Nicht gekoppelte Geräte sehen nur die Anzeige.

Ein gekoppeltes Wanddisplay gilt immer als zuhause. Es darf, was seine Häkchen erlauben, kann sich aber nicht stummschalten. Diese Rechte hat jede Sitzung, die als das Display erkannt wird. Bei einer Kopplung über einen Kiosk-Benutzer ist das jede Anmeldung dieses Benutzers (siehe [Wanddisplay mit TouchKio](Wanddisplay-TouchKio)).

Auch in der Karte gilt: Eine Quittierung beendet weder die Erkennung noch den Alarm noch die Anforderung zum Absperren.
