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
- Durchfluss ab der eingestellten Burst-Grenze,
- Zeit mit aktivem High-Flow-Bypass.

## Was gilt für Spitzen ab der High-Grenze?

Mehrere Verbraucher zugleich erreichen leicht 600 l/h und mehr. Solche Spitzen gehören zum normalen Verbrauch und zählen für die gelernte Rohrbruch-Grenze. Anheben können sie die Burst-Grenze auf diesem Weg nie. Das darf nur der getrennte Pfad mit Mehrfachbestätigung.

## Wiederholt bestätigte normale High-Episoden

Zusätzlich gibt es ein getrenntes Langzeitlernen. High bleibt dabei statisch: Standard sind 600 l/h, 45 Minuten oder 500 Liter und fünf Minuten strikt unter 100 l/h.

Kandidieren dürfen nur vollständig beobachtete und sauber beendete High-Episoden im Monitoring, deren Spitze unter der konfigurierten Burst-Basis liegt. Drei unabhängige Episoden mit `max_peak <= min_peak × 1,15` bestätigen das erste Maximum. Jede spätere Erhöhung braucht drei neue Episoden über dem bisherigen Maximum. Alte Bestätigungen zählen dafür nicht. High-Spitzen heben die Burst-Grenze nicht zusätzlich über den Faktor 1,8 des Rolling-Modells an.

Das bestätigte Maximum verfällt nicht mit der Zeit und sinkt nicht von selbst. Die Burst-Grenze liegt dann mindestens 20 % darüber. Bypass, Alarme, Burst oder Rapid Rise und Messlücken schließen eine Episode aus. Laufende Episoden bleiben flüchtig. Nach jedem Neustart muss zuerst die vollständige eingestellte High-Ruhe neu bestätigt werden.

Das Rolling-Modell mit 30-Tage-Fenster, P95 und Confidence bleibt für gewöhnliche Samples erhalten.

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

Lernen, manuelles Maximum und Hydraulik erhöhen High nicht. Dauer, Volumen, Ruhe und Reset und der Bypass bleiben unverändert. Der getrennte Bestätigungspfad für normale High-Episoden ändert daran nichts. Bypass- und Alarmepisoden bleiben immer vom Lernen ausgeschlossen.

---

# 8. Adaptive Burst-Grenze

Die Basis beträgt 3.500 l/h. Der Kandidat für die Grenze ist `max(Basis; Normalreferenz × 1,80)`.

Für diesen Kandidaten gilt zusätzlich die hydraulische Obergrenze. Das bestätigte Langzeitmaximum mal 1,20 kann die Grenze darüber hinaus anheben. Es gilt der höchste der Werte. Außerdem soll Burst nach Möglichkeit mindestens 10 % über der wirksamen High-Grenze liegen.

## Die Basis richtig einstellen

Stelle die Burst-Basis mindestens 20 % über den höchsten normalen Durchfluss ein, den du beobachtet hast. Zwei starke Verbraucher zugleich oder ein 3/4"-Schlauch können schon hohe Werte erreichen. Auch 3.500 l/h schließen Fehlalarme nicht aus. Ein Leck und eine normale Nutzung mit demselben Durchfluss kann die Integration nicht unterscheiden.

## Gelernte Rohrbruch-Grenze

Diese Rechnung kann die Grenze nur anheben. Kleinere Rohrbrüche unter 3.500 l/h erkennt sie nicht. Dafür gibt es die gelernte Rohrbruch-Grenze. Sie kann nur enger sein als die eingestellte Grenze:

- übliche Spitze mal 1,8,
- mindestens 30 % über der höchsten normalen Spitze im Lernfenster,
- mindestens 1.500 l/h und mindestens 10 % über der High-Flow-Schwelle,
- höchstens die eingestellte Grenze.

Ein Beispiel: Die übliche Spitze liegt bei 600 l/h, die höchste bei 1.100 l/h. Dann gilt 1.500 l/h. Ein Rohrbruch mit 2.000 l/h wird nach etwa 30 Sekunden gemeldet. Ohne die gelernte Grenze meldet ihn erst High Flow, nach 500 Litern oder etwa 15 Minuten.

### Vom Probebetrieb zum Einschalten

1. Die Integration lernt mindestens 14 Tage. Nach dem Update von einer älteren Version beginnen sie neu, weil hohe Spitzen vorher fehlten.
2. Danach läuft die Grenze im Probebetrieb. Karte und Sensor zeigen, wie oft sie ausgelöst hätte. Es gibt dadurch keinen Alarm und keine Absperranforderung.
3. Nach 14 Tagen ohne Probealarm schaltet sie sich selbst ein. Alle eingerichteten Handys bekommen eine Nachricht, ohne Handy siehst du es nur auf der Karte. Nach einem Probealarm beginnen die 14 Tage neu. Tage ohne Verbrauch zählen nicht, etwa im Urlaub.

Ab dann gilt die engere Grenze auch für die Absperranforderung, außer du hast sie für Rohrbruch ausgeschaltet. Früher einschalten kannst du sie auf der Geräteseite mit „Gelernte Rohrbruch-Grenze verwenden“. Soll sie sich nicht selbst einschalten, schalte sie im Probebetrieb einmal ein und wieder aus.

Füllst du einen Pool oder bewässerst du den Garten über den Wasserzähler, trage diesen Durchfluss in den Experteneinstellungen unter „Manuell bekannter maximaler Normaldurchfluss“ ein. Die gelernte Grenze bleibt dann mindestens 30 % darüber. Von selbst lernt sie das nicht, weil Verbrauch mit Bypass oder Alarm nicht als normal zählt. Der High-Flow-Bypass verhindert keinen Rohrbruch-Alarm. Trage nur ein, was wirklich vorkommt: Mehr als gut die Hälfte der eingestellten Rohrbruch-Grenze (bei 3.500 l/h ab etwa 1.950 l/h) hebt auch diese an.

Löst normaler Verbrauch die eingeschaltete Grenze aus, schalte sie auf der Geräteseite aus. Sie bleibt dann aus, bis du sie einschaltest oder das Lernmodell zurücksetzt. Alarme lernt das Modell nicht als normal. Zurück im Probebetrieb passt sich die Grenze an normale Spitzen an, und der Zähler beginnt neu.

Eingeschaltet kann die Grenze steigen, aber nicht von selbst sinken. Sinkt sie während des Probebetriebs, schaltet sich die höchste geprobte Grenze ein. Willst du die engere, schalte sie aus, warte die nächsten Entnahmen ab und schalte sie wieder ein. Im Urlaub bleibt sie erhalten.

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

Home Assistant zeigt unter anderem den gelernten Maximaldurchfluss, die Lernzuverlässigkeit, die Lernabdeckung, den hydraulischen Referenzdurchfluss, die High-Flow-Schwelle, die effektive Burst-Leak-Grenze und die gelernte Rohrbruch-Grenze. So bleibt das adaptive Verhalten nachvollziehbar und wird keine Blackbox.

---

# 12. Lernmodell zurücksetzen

Die Aktion `water_leak_detection.reset_learning` löscht die zugelassenen Lernwerte und die gelernte Rohrbruch-Grenze und schaltet sie aus. Dann gilt die eingestellte Grenze. Dasselbe passiert beim Wechsel des Zählers. Benennst du den Sensor nur um, bleiben die Lernwerte erhalten. Aktive Leckereignisse, die Einstellungen der Detektoren und aktuelle physische Alarmbedingungen bleiben davon unberührt.

Ein Reset des Lernmodells ist keine Quittierung eines Alarms.
