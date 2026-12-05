# Adaptives Lernen und Hydraulik

## Ziel

Haushalte unterscheiden sich stark.

High Flow beginnt immer an der eingestellten statischen Schwelle (Standard 600 l/h). Dauer und Volumen bestätigen den Alarm.

Für Burst kombiniert der Wasserwächter feste Basisgrenzen, kontinuierliches Lernen, ein optional von Hand bekanntes Maximum und hydraulische Plausibilitätsgrenzen. Das Lernmodell beeinflusst Burst Leak, nicht die Startschwelle von High Flow. Slow Leak und Low Flow bleiben statisch.

---

# 1. Was wird gelernt?

Das System speichert keine einzelnen Sekundenwerte als „normal“. Es lernt abgeschlossene normale Verbrauchsepisoden.

Eine Episode beginnt ab etwa 1 l/h und verfolgt ihren höchsten Durchfluss. Abgeschlossen ist sie erst nach 120 Sekunden mit sehr niedrigem Durchfluss. Erst dann kann ihre Spitze als Lernwert aufgenommen werden.

---

# 2. Was wird nicht gelernt?

Eine Episode fällt heraus, sobald sie als verdächtig gilt. Das betrifft vor allem:

- einen aktiven Leckalarm,
- Monitoring von High Flow im allgemeinen Lernpfad,
- Monitoring von Burst Leak,
- Zeit mit aktivem High-Flow-Bypass.

## Warum auch Monitoring von High und Burst?

Das Lernmodell darf nicht warten, bis ein außergewöhnlicher Wert schon ein bestätigter Alarm ist. Sonst könnte ein gefährliches Ereignis, das knapp vor der Bestätigung endet, als „normal“ gespeichert werden. Nur der getrennte Pfad mit Mehrfachbestätigung darf saubere High-Episoden nachträglich zulassen.

## Wiederholt bestätigte normale High-Episoden

F04 V3 führt einen getrennten Langzeitkanal ein. High bleibt dabei statisch: Standard sind 600 l/h, 45 Minuten oder 500 Liter und fünf Minuten strikt unter 100 l/h.

Kandidieren dürfen nur vollständig beobachtete und sauber beendete High-Episoden im Monitoring, deren Spitze unter der konfigurierten Burst-Basis liegt. Drei unabhängige Episoden mit `max_peak <= min_peak × 1,15` bestätigen das erste Maximum. Jede spätere Erhöhung braucht drei neue Episoden über dem bisherigen Maximum. Alte Bestätigungen zählen dafür nicht. High-Spitzen gelangen nie in den Pool der Rolling Samples und wirken nicht zusätzlich über dessen Faktor 1,8.

Die Historien für Pending und Audit verfallen nicht mit der Zeit. Nach Validierung, Identitätsprüfung, Deduplizierung und fester Sortierung bleiben insgesamt höchstens die neuesten 4096 Datensätze. Das getrennt gespeicherte bestätigte Maximum bleibt monoton erhalten, ebenso die Originalzeitstempel und die exakt gebundenen F15-Berechtigungen. Bypass, Alarme, Burst oder Rapid Rise und Messlücken schließen eine Episode aus. Laufende Episoden bleiben flüchtig. Nach jedem Neustart muss zuerst die vollständige eingestellte High-Ruhe neu bestätigt werden.

Das Rolling-Modell mit 30-Tage-Fenster, P95 und Confidence bleibt für gewöhnliche Samples erhalten. Einzelheiten stehen unter [F04 V3](F04-V3).

## Warum werden Zeiten mit Bypass nicht gelernt?

Das Befüllen eines Pools ist ein gutes Beispiel. Mit dem Bypass sagt der Benutzer: Dieser hohe Verbrauch ist gerade bewusst erlaubt. Er sagt nicht, dass dieser Verbrauch künftig die normale Grenze des Haushalts bestimmen soll. Verbrauch während des Bypass ist deshalb kein Lernmaterial.

---

# 3. Rolling Window

Standard sind 30 Tage. In den Experteneinstellungen sind typischerweise 7 bis 90 Tage möglich.

Lernwerte außerhalb des Fensters werden entfernt. So passt sich das Modell laufend an saisonale oder dauerhafte Änderungen im Verhalten an.

---

# 4. Kurz- und Langzeitreferenz

Aus den zugelassenen Episoden berechnet das Modell robuste Referenzen über das 95. Perzentil:

- Langzeit: 95. Perzentil des gesamten aktuellen Lernfensters.
- Kurzzeit: 95. Perzentil der letzten bis zu 7 Tage.

Gibt es beide, ergibt sich die kombinierte Lernreferenz als `0,65 × Kurzzeit + 0,35 × Langzeit`. Sie darf außerdem nicht unter `0,85 × Langzeit` fallen.

## Begründung

Die Kurzzeitreferenz macht das Modell anpassungsfähig. Die Langzeitreferenz verhindert, dass ein paar ruhige Tage die Erwartung zu schnell absenken.

---

# 5. Confidence

Das Lernmodell zeigt offen, wie verlässlich seine Datenbasis ist.

## Insufficient

Bei weniger als 5 Lernwerten oder weniger als 3 abgedeckten Tagen darf das gelernte Maximum die Schutzgrenzen nicht nach oben anheben.

## Learning

Die Mindestdatenbasis ist erreicht, die Voraussetzungen für Reliable aber noch nicht. In dieser Phase fließen nur 85 % des gelernten Maximums in die Normalreferenz ein.

## Reliable

Ab mindestens 20 Lernwerten und genug abgedeckten Tagen darf die volle gelernte Referenz verwendet werden. Die nötige Zahl an Tagen ist `min(14; max(7; Lernfenster / 2))`.

---

# 6. Manuell bekanntes Maximum

Optional lässt sich ein von Hand bekanntes normales Maximum angeben. Ist es größer als 0, zählt es unabhängig vom Lernstatus als Referenz. Die Normalreferenz ist dann das Maximum aus dem manuellen Wert und der nach Confidence gewichteten Lernreferenz.

---

# 7. Statische High-Grenze

Standard sind 600 l/h, einstellbar in den Experteneinstellungen. High beginnt genau hier mit Monitoring, Low endet strikt darunter.

Lernen, manuelles Maximum und Hydraulik erhöhen High nicht. Dauer, Volumen, Ruhe und Reset und der Bypass bleiben unverändert. Monitoring von High bleibt im allgemeinen Lernpfad ausgeschlossen. Der getrennte Bestätigungspfad für normale High-Episoden ändert an F02 nichts. Bypass- und Alarmepisoden bleiben immer vom Lernen ausgeschlossen.

---

# 8. Adaptive Burst-Grenze

Die Basis beträgt 3.500 l/h. Der Kandidat für die Grenze ist `max(Basis; Normalreferenz × 1,80)`.

Zusätzlich gilt die hydraulische Obergrenze. Außerdem soll Burst nach Möglichkeit mindestens 10 % über der wirksamen High-Grenze liegen.

---

# 9. Hydraulisches Plausibilitätsmodell

Eingaben sind die Nennweite (Rohrdurchmesser) und der statische Druck. Referenz sind DN25 und 3,5 bar.

Das Modell berechnet aus dem Querschnitt und einer praxisnahen, mit dem Druck skalierten Fließgeschwindigkeit einen Referenzdurchfluss. Die Geschwindigkeit ist bewusst begrenzt.

## Wichtig

Diese Rechnung ergibt kein exaktes physikalisches Maximum. Der tatsächliche Durchfluss hängt zusätzlich ab von Wasserzähler, Druckminderer, dynamischem Druck, Rohrlänge, Bögen und Armaturen, dem Leitungsnetz im Haus und dem Versorgungsnetz davor. Deshalb heißt die Funktion bewusst Plausibilitätsmodell.

---

# 10. Warum eine hydraulische Obergrenze?

Ein rein selbstlernendes System könnte sich durch wiederholt hohe Verbräuche immer unempfindlicher machen, nach dem Muster: „Sehr hoch wurde oft gesehen, also wird es erst noch viel höher gefährlich.“ Die hydraulische Hülle verhindert das.

Die statische High-Grenze dient als High-Referenz für den Dynamic Burst Floor.

---

# 11. Sensoren für Transparenz

Home Assistant zeigt unter anderem den gelernten Maximaldurchfluss, die Lernzuverlässigkeit, die Lernabdeckung, den hydraulischen Referenzdurchfluss, die High-Flow-Schwelle und die wirksame Burst-Leak-Grenze. So bleibt das adaptive Verhalten nachvollziehbar und wird keine Blackbox.

---

# 12. Lernmodell zurücksetzen

Die Aktion `water_leak_detection.reset_learning` löscht die zugelassenen Lernwerte. Aktive Leckereignisse, die Einstellungen der Detektoren und aktuelle physische Alarmbedingungen bleiben davon unberührt.

Ein Reset des Lernmodells ist keine Quittierung eines Alarms.
