# Leckageklassen und Erkennungslogik

Diese Seite beschreibt zwei Dinge zusammen:

1. die Definition: Was bedeuten Slow Leak, Low Flow, High Flow und Burst Leak?
2. die technische Entscheidung: Wie und warum wird genau diese Klasse erkannt?

Die vier Klassen sind keine vier Stufen eines einzigen Schwellwertalarms. Jede Klasse hat einen eigenen Zustandsautomaten.

---

# 1. Slow Leak

## Definition

Ein Slow Leak ist ein sehr kleiner, aber dauerhafter Wasserverlust. Typische Beispiele sind ein ständig laufender WC-Spülkasten, ein kleines dauerhaftes Rohrleck, eine tropfende Armatur oder eine kleine Undichtigkeit an einem Anschluss.

Entscheidend ist nicht die Menge pro Minute. Entscheidend ist, dass der Verlust ununterbrochen anhält.

> Ein Spülkasten, der nur immer wieder kurz nachfüllt, wird nicht erkannt. Der Durchfluss hört dazwischen auf, und die Messung beginnt von vorn. Du merkst es am Tagesverbrauch im Energie-Dashboard von Home Assistant: Er steigt ohne erkennbaren Grund. Gib zur Probe etwas Lebensmittelfarbe in den Spülkasten. Färbt sich das Wasser im Becken ohne Spülen, ist er undicht.

## Standardwerte

| Parameter | Standard |
|---|---:|
| Startgrenze | 3 l/h |
| oberes Slow-Band | unter 150 l/h |
| Erkennungszeit | 60 Minuten |
| Resetgrenze | unter 3 l/h |
| Resetzeit | 10 Minuten |

## Erkennungsentscheidung

Ein Kandidat für Slow Leak startet nur bei `3 l/h <= Durchfluss < 150 l/h`. Aktiv wird er erst nach 60 Minuten ohne Unterbrechung in diesem Band.

### Warum ein eigenes Band?

Ein großer normaler Verbrauch wie Dusche, Waschmaschine oder Badewanne soll nicht als Beweis für einen kleinen Dauerverlust zählen. Eine noch unbestätigte Messphase für Slow Leak wird deshalb verworfen, wenn der Durchfluss unter 3 l/h sinkt oder auf 150 l/h oder mehr steigt.

## Warum bleibt ein bestätigter Slow Leak bei höherem Verbrauch stehen?

Ein zusätzlicher großer Verbrauch beweist nicht, dass der kleine Verlust aufgehört hat. Ein Beispiel:

- Der WC-Spülkasten verliert dauerhaft 7 l/h.
- Slow Leak wird bestätigt.
- Danach duscht jemand mit 500 l/h.

Durch das Duschen wird der Spülkasten nicht dicht. Ein aktiver Slow Leak endet deshalb erst nach mindestens 10 Minuten unter 3 l/h, oder wenn du den Bypass startest oder die Erkennung ausschaltest. Höherer Verbrauch löscht ihn nicht.

## Ein- und Ausschalten

Slow Leak hat einen eigenen Schalter in Home Assistant. Wird die Erkennung ausgeschaltet, setzt das nur diesen Detektor zurück. Burst und die übrigen Detektoren bleiben unabhängig.

---

# 2. Low Flow

## Definition

Low Flow steht für einen mäßigen, an sich plausiblen Wasserverbrauch, der ungewöhnlich lange anhält. Das Leitbeispiel ist ein vergessener Wasserhahn.

Low Flow ist ausdrücklich etwas anderes als Slow Leak.

## Standardwerte

| Parameter | Standard |
|---|---:|
| Startgrenze | 150 l/h |
| oberes Low-Band | unter der statischen High-Basis von 600 l/h |
| Erkennungszeit | 60 Minuten |
| Ruhegrenze | unter 20 l/h |
| Resetzeit | 3 Minuten |

## Erkennungsentscheidung

Ein Kandidat für Low Flow beginnt im Bereich `150 l/h <= Durchfluss < 600 l/h`. Aktiv wird er, wenn dieser Nutzungskontext 60 Minuten besteht.

Kurze Schwankungen unter die Startgrenze löschen die Beobachtung nicht sofort. Dafür braucht es eine Ruhephase: `Durchfluss < 20 l/h für 3 Minuten`.

## Warum nicht bei jedem kurzen Abfall zurücksetzen?

Verbrauch im Haushalt ist nicht gleichmäßig. Mehrere Duschen nacheinander oder kurze Unterbrechungen an einem Wasserhahn sollen den Zeitkontext nicht ständig auf null setzen. Die Ruhephase von 3 Minuten bedeutet: Der Verbrauch ist tatsächlich vorbei.

## Stabilitätserkennung (F08)

Low Flow hat zwei Wege zur Aktivierung, beide im Band 150 l/h ≤ Durchfluss < statische High-Schwelle (Standard 600 l/h):

- Lang anhaltender Low Flow: Der normale Weg über 60 Minuten bleibt das Sicherheitsnetz, auch bei wechselndem Verbrauch.
- Besonders gleichmäßiger Low Flow: Standardmäßig eingeschaltet. Früherkennung nach 30 Minuten zusammenhängender bestätigter Low-Evidenz, wenn das letzte 15-Minuten-Fenster stabil ist.

Gleichmäßigkeit ist ein zusätzlicher Hinweis auf einen offenen Wasserhahn. Für die Erkennung von Low Flow ist sie keine Voraussetzung.

Referenz ist der zeitgewichtete Median M. Die Toleranz beträgt `max(20 l/h, 0,10 × M)`. Mindestens 90 % der bestätigten Fensterzeit müssen innerhalb von `M ± Toleranz` liegen. Median und Anteil werden nach bestätigter Intervalldauer gewichtet und nicht nach Anzahl der Meldungen. Das älteste Intervall wird an der Fenstergrenze anteilig gekürzt. Wie in F05 gehört die bestätigte Intervallzeit zur aktuellen gültigen Meldung. Die erste Meldung einer neuen Kette liefert null Sekunden. Häufigere Meldungen bekommen kein zusätzliches Gewicht. Die Abtastrate begrenzt aber weiterhin, welche Schwankungen sichtbar werden.

Jede echte Messung unter der Low-Schwelle löscht die Stabilitätsserie sofort, auch im Bereich 20 bis 149 l/h und bei kurzen Pausen. 15 Minuten stabil, 30 Sekunden Pause und weitere 15 Minuten stabil ergeben also keinen Frühalarm. Der normale Low-Fortschritt folgt weiter seinen eigenen Regeln. Vollständig zurückgesetzt wird Low erst nach 3 Minuten bestätigter Ruhe unter 20 l/h: bei 179 Sekunden noch nicht, bei 180 Sekunden schon. Ausdrücklich gespeicherte Resetzeiten wie 7 Minuten bleiben erhalten.

High verwirft die Low-Stabilität. Die bestehende Übernahme von Low zu High bleibt erhalten. Unknown, unavailable und ungültige Werte unterbrechen die Stabilität. Die erste Meldung nach der Rückkehr liefert null Sekunden Evidenz. Seit Round7 bleibt der normale bestätigte Low-Fortschritt beim Ausfall derselben Quelle erhalten. Interne Ticks liefern keine Evidenz. Ungleichmäßigkeit beendet kein bereits aktives Low. Dafür gilt weiter die physische Ruhe- und Resetbedingung. Die Stabilitätshistorie ist flüchtig und wird nach einem Neustart neu aufgebaut. Aktive Ereignisse werden unverändert wiederhergestellt.

## Warum nutzt Low Flow die statische High-Basis?

Low Flow endet dort, wo High Flow beginnt. Die High-Grenze ist fest eingestellt, das Lernmodell ändert sie nicht. So reicht Low Flow nie plötzlich bis zu sehr hohen Durchflüssen.

## Warum bleibt ein aktiver Low Flow bei höherem Verbrauch stehen?

Auch hier beweist ein zusätzlicher höherer Verbrauch nicht, dass der lang anhaltende Verbrauch davor beendet ist. Ein aktiver Low Flow endet deshalb erst nach der eingestellten Ruhebedingung (3 Minuten unter 20 l/h), oder wenn du den Bypass startest oder die Erkennung ausschaltest.

## Ein- und Ausschalten

Low Flow hat ebenfalls einen eigenen Schalter in Home Assistant.

---

# 3. High Flow

## Definition

High Flow ist ein ungewöhnlich hoher oder mengenmäßig auffälliger Wasserverbrauch, der noch berechtigt sein kann. Typische berechtigte Ursachen sind eine Badewanne füllen, den Garten bewässern, einen Pool befüllen oder mehrere Verbraucher gleichzeitig.

Eine hohe Zahl allein löst deshalb bewusst keinen sofortigen Leckalarm aus.

## Standardwerte

| Parameter | Standard |
|---|---:|
| statische Startschwelle | 600 l/h |
| Erkennungszeit | 45 Minuten |
| Mengengrenze | 500 l |
| Ruhegrenze | unter 100 l/h |
| Resetzeit | 5 Minuten |

## Statische High-Flow-Schwelle

Die Schwelle in den Experteneinstellungen beträgt standardmäßig 600 l/h. Lernen, manuelles Maximum und Hydraulik erhöhen sie nicht. Low endet genau darunter, High beginnt genau an der Schwelle.

## Wiederholt bestätigte normale High-Episoden

F04 V3 führt einen getrennten Langzeitkanal ein. High bleibt dabei statisch: Standard sind 600 l/h, 45 Minuten oder 500 Liter und fünf Minuten strikt unter 100 l/h.

Kandidieren dürfen nur vollständig beobachtete und sauber beendete High-Episoden im Monitoring, deren Spitze unter der konfigurierten Burst-Basis liegt. Drei unabhängige Episoden mit `max_peak <= min_peak × 1,15` bestätigen das erste Maximum. Jede spätere Erhöhung braucht drei neue Episoden über dem bisherigen Maximum. Alte Bestätigungen zählen dafür nicht. High-Spitzen gelangen nie in den Pool der Rolling Samples und wirken nicht zusätzlich über dessen Faktor 1,8.

Die Historien für Pending und Audit verfallen nicht mit der Zeit. Nach Validierung, Identitätsprüfung, Deduplizierung und fester Sortierung bleiben insgesamt höchstens die neuesten 4096 Datensätze. Das getrennt gespeicherte bestätigte Maximum bleibt monoton erhalten, ebenso die Originalzeitstempel und die exakt gebundenen F15-Berechtigungen. Bypass, Alarme, Burst oder Rapid Rise und Messlücken schließen eine Episode aus. Laufende Episoden bleiben flüchtig. Nach jedem Neustart muss zuerst die vollständige eingestellte High-Ruhe neu bestätigt werden.

Das Rolling-Modell mit 30-Tage-Fenster, P95 und Confidence bleibt für gewöhnliche Samples erhalten. Einzelheiten stehen unter [F04 V3](F04-V3) und [Adaptives Lernen und Hydraulik](Adaptives-Lernen-und-Hydraulik).

## Erkennungsentscheidung

Erreicht der Durchfluss die wirksame High-Grenze, startet `monitoring`. High Flow wird aktiv, sobald eine der beiden Bedingungen erfüllt ist:

- Dauer ≥ 45 Minuten
- Ereignisvolumen ≥ 500 l

## Warum Dauer oder Volumen?

Ein sehr hoher Verbrauch erreicht schon in kurzer Zeit eine auffällige Menge. Ein etwas niedrigerer Verbrauch wird dagegen vor allem durch seine lange Dauer verdächtig. Die Kombination verhindert, dass nur einer der beiden Aspekte zählt.

## High-Flow-Bypass

Ein aktiver Bypass setzt Slow Leak, Low Flow und High Flow auf `idle` und unterdrückt ihre Erkennung für seine Dauer. Er ist für geplanten Verbrauch gedacht, den der Benutzer kennt. Slow Leak und Low Flow gehören dazu, weil ein Gartenschlauch oft unter der High-Grenze bleibt. Der Bypass läuft automatisch ab.

Burst Leak unterdrückt der Bypass nie.

## Warum bleibt High Flow sonst stehen?

Ein aktiver High Flow endet regulär erst nach 5 Minuten unter 100 l/h. Die statische High-Grenze nur zu unterschreiten reicht nicht. Der Verbrauch soll eindeutig in einen ruhigen Bereich zurückgekehrt sein.

---

# 4. Burst Leak

## Definition

Burst Leak steht für einen massiven oder sehr schnell einsetzenden Wasserverlust, etwa einen Rohrbruch, einen geplatzten Flexschlauch, eine abgerissene Leitung oder eine große offene Leckstelle. Burst Leak ist die höchste Gefahrenklasse.

## Standardwerte

| Parameter | Standard |
|---|---:|
| absolute Basisgrenze | 3.500 l/h (neue oder nicht gesetzte Konfiguration) |
| absolute Bestätigung | 30 Sekunden |
| schneller Anstieg | +1.000 l/h, bezogen auf 10 s |
| Bestätigung bei Rapid Rise | 10 Sekunden |
| Resetgrenze | unter 500 l/h |
| Resetzeit | 60 Sekunden |
| adaptiver Faktor | 1,80 × Normalreferenz |

Liegt euer normaler Verbrauch deutlich darunter, kann die Integration eine engere Grenze lernen, frühestens nach 14 Tagen und erst wirksam, wenn du sie einschaltest. Mehr unter [Adaptives Lernen und Hydraulik](Adaptives-Lernen-und-Hydraulik).

## Zwei Erkennungswege

### Absolute Burst-Erkennung

Überschreitet der Durchfluss die wirksame Burst-Grenze, startet ein Kandidat. Bleibt der Wert 30 Sekunden hoch genug, wird Burst Leak aktiv.

### Dynamische Burst-Erkennung

Ein Rohrbruch fällt oft dadurch auf, dass der Durchfluss sehr schnell steigt. Die Engine berechnet den positiven Anstieg, bezogen auf 10 Sekunden. Standard ist `Anstieg >= 1000 l/h je 10 s`.

Zusätzlich muss der aktuelle Durchfluss mindestens die wirksame Burst-Grenze erreichen. Rapid Rise beschleunigt nur diesen Burst-Kandidaten. Seine 10 Sekunden bestätigter Evidenz beginnen erst mit der Meldung, die die Bedingung erfüllt. Die frühere gültige Frist gewinnt. Die normale Frist wird weder rückdatiert noch verlängert. Echte Evidenzlücken und relevante Änderungen der Optionen verwerfen ein unbestätigtes Monitoring. Ein bereits aktiver Burst bleibt an den bestehenden physischen Reset gebunden.

## Warum absolute und dynamische Erkennung?

Beide Wege brauchen einen Durchfluss ab der wirksamen Burst-Grenze. Springt er sehr schnell dorthin, genügen 10 statt 30 Sekunden.

Ein Bruch unter dieser Grenze, etwa an einem dünnen Schlauch, gilt nicht als Burst Leak. Ab 600 l/h meldet ihn High Flow, bei 1.200 l/h nach rund 25 Minuten. Darunter meldet ihn Low Flow nach 30 bis 60 Minuten, sofern Low Flow eingeschaltet ist. Beide fordern ab Werk keine Absperrung an. Das lässt sich in den Experteneinstellungen einschalten.

## Warum ignoriert Burst den High-Flow-Bypass?

Der Bypass ist für bekannten, berechtigten hohen Verbrauch gedacht. Ein Rohrbruch muss aber auch beim Befüllen eines Pools oder beim Bewässern erkannt werden. In der Burst-Auswertung gibt es deshalb keinen Bypass.

## Warum bleibt Burst stehen?

Burst endet erst nach 60 Sekunden unter 500 l/h. Ein kurzer Einbruch reicht nicht. Bei dieser Gefahrenklasse gibt das System erst Entwarnung, wenn der Durchfluss eine zusammenhängende Zeit deutlich niedriger ist.

---

# 5. Gemeinsame Zustandslogik

Jeder Detektor hat die Zustände `idle`, `monitoring` und `active`. Erst `active` erzeugt ein Leckereignis mit Event-ID.

## Priorität

Sind mehrere Detektoren aktiv, gilt `Slow Leak < Low Flow < High Flow < Burst Leak`. Die höchste aktive Klasse bestimmt den Gesamtstatus. Niedrigere aktive Klassen können intern weiterlaufen.

---

# 6. Resetbedingungen im Vergleich

| Klasse | Wird aktiv durch | Bleibt aktiv bis |
|---|---|---|
| Slow Leak | 3 bis unter 150 l/h für 60 min | unter 3 l/h für 10 min oder Bypass |
| Low Flow | 150 bis unter 600 l/h, Zeitkontext 60 min | unter 20 l/h für 3 min oder Bypass |
| High Flow | wirksame High-Grenze und 45 min oder 500 l | unter 100 l/h für 5 min oder Bypass |
| Burst Leak | absolute Grenze für 30 s oder Rapid Rise für 10 s | unter 500 l/h für 60 s |

Diese Resetbedingungen sind der Hauptgrund, warum ein quittierter Alarm weiter als aktiv angezeigt werden kann.
