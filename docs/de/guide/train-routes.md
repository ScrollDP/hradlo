# Fahrstraßen

So stellen Sie eine Fahrstraße ein:

1. Klicken Sie auf das Gleis, auf dem der Zug steht, oder auf das Signal vor dem Zug.
2. Klicken Sie auf eines der hervorgehobenen Gleise.
3. Fragt Hradlo nach der Richtung, wählen Sie sie aus.

Hradlo stellt die Weichen, verschließt die Fahrstraße und stellt das Signal auf Fahrt. Hinter dem
Zug löst es die Fahrstraße Abschnitt für Abschnitt auf. Ein Abschnitt ist erst nach 4 s ohne Zug
frei, weil Züge für kurze Momente den Kontakt verlieren.

![Das gewählte Gleis eines Zuges und die hervorgehobenen Gleise, zu denen eine Fahrstraße gestellt werden kann](../../images/de/route.webp)

## Rangieren

Beim Rangieren kommt ein Zug auf ein anderes Gleis desselben Bahnhofs. Er fährt dabei nicht um die
Anlage.

1. Klicken Sie auf das Gleis, auf dem der Zug steht, oder auf das Signal vor dem Zug.
2. Klicken Sie auf „Rangieren“.
3. Klicken Sie auf den hervorgehobenen Abschnitt hinter den Weichen.
4. Fahren Sie den Zug in diesen Abschnitt, bis er ganz hinter den Weichen steht.
5. Wechseln Sie die Richtung des Zuges.
6. Stellen Sie eine Fahrstraße auf das neue Gleis ein.

Das Signal zeigt „Rangieren erlaubt“. Auch der Abschnitt nach dem hervorgehobenen muss frei sein,
weil der Zug zu spät halten kann. Die Schaltfläche „Rangieren“ erscheint nur dort, wo Rangieren
möglich ist.

„Senden…“ macht alle diese Schritte von selbst. Lesen Sie dazu
[Automatikbetrieb](automatic-operation.md#einen-zug-auf-ein-gleis-senden).

## Züge ohne Signale

Signale sind nur eine Ergänzung. Hat der Gleisplan keine Signale, fahren Züge von Abschnitt zu
Abschnitt. Hradlo verwendet dann nur die Melder. Ein Zug kann auf jedem Gleis halten, das einen Melder
hat. In einem kurzen Abschnitt mit Weichen hält er nicht.

„Senden…“, Fahrpläne und von Hand eingestellte Fahrstraßen funktionieren ohne Signale.

Fügen Sie einem solchen Gleisplan das erste Signal hinzu, fragt Hradlo, wie die Züge fahren sollen.
„Von Signal zu Signal“ bedeutet, dass Fahrstraßen nur an Signalen beginnen und enden. Im Beispiel und
in Gleisplänen mit Signalen aus Version 0.2.24 und älter fahren die Züge von Signal zu Signal. So
ändern Sie das später:

1. Öffnen Sie den Gleisplan zum Bearbeiten.
2. Wählen Sie nichts aus.
3. Haken Sie „Züge fahren von Abschnitt zu Abschnitt, Signale sind nur eine Ergänzung“ an oder entfernen Sie das Häkchen.

## Signalbegriffe

Das Signal am Anfang einer Fahrstraße zeigt von selbst den richtigen Begriff. Im Signalsystem
der ČSD und SŽ ist das:

| Nächstes Signal | Gerade | Über eine abzweigende Weiche |
|---|---|---|
| erlaubt die Fahrt | Fahrt | Geschwindigkeit 40 und Fahrt |
| erlaubt 40 km/h | 40 erwarten | Geschwindigkeit 40 und 40 erwarten |
| zeigt Halt oder das Gleis endet | Halt erwarten | Geschwindigkeit 40 und Halt erwarten |

Beim Bearbeiten des Gleisplans hat jede Weiche die Einstellung „Geschwindigkeit über den abzweigenden
Strang, für die Signale“. Sie können 30 bis 160 km/h einstellen. Das Signal zeigt die niedrigste
Geschwindigkeit der abzweigenden Weichen auf der Fahrstraße. Das Signal davor kündigt diese
Geschwindigkeit an, zum Beispiel 80 erwarten. Diese Einstellung ändert nur die Signalbegriffe. Sie
ändert nicht die Geschwindigkeit der Züge.

Der Signalbegriff hängt vom nächsten Signal ab. Er ändert sich, wenn Sie dahinter eine Fahrstraße
einstellen oder wenn ein Zug am nächsten Signal vorbeifährt. Fahrstraßen von Rangiersignalen und
Fahrstraßen auf Nebengleise (gestrichelt) zeigen „Rangieren erlaubt“. Fährt der Zug in die
Fahrstraße ein, geht das Signal auf Halt.

Klicken Sie auf ein Signal, um seinen Begriff und seine Lampen zu sehen. Ohne Fahrstraße können Sie
einen Begriff auch von Hand einstellen, zum Beispiel um das echte Signal zu prüfen. Die Liste zeigt
alle Begriffe. Einen Begriff ohne Befehl können Sie nicht wählen. Diese Begriffe können Sie
nur von Hand einstellen, keine Fahrstraße verwendet sie:

- Ersatzsignal
- Fahrt auf Sicht
- Zugfahrt erlaubt

Beim Bearbeiten des Gleisplans hat jedes Signal eine Tabelle mit einem Befehl für jeden Begriff. Ein
Befehl ist eine Adresse und eine Stellung. Die Tabelle enthält nur die Geschwindigkeiten der
Weichen im Gleisplan. Tragen Sie nur die Begriffe ein, die das Signal zeigen kann. Hat ein Begriff keinen Befehl, zeigt das Signal den nächsten strengeren Begriff. Ein einfaches
Signal mit Rot und Grün zeigt Grün. Ein Signal ohne Adressen ändert sich nur im Gleisplan und kann
alle Begriffe zeigen.

Ist das nächste Signal näher als der Bremsweg, haken Sie „Das nächste Signal ist näher als der Bremsweg“
an. Das Signal wiederholt dann die Vorankündigung, zum Beispiel Halt erwarten wiederholt. Das Signal
davor zeigt bereits Halt erwarten.

### Decoder mit mehreren Adressen

Manche Decoder setzen einen Begriff aus den Stellungen von 2 bis 5 Adressen zusammen, zum Beispiel
ARD-SCOM-MX. So stellen Sie ein solches Signal ein:

1. Wählen Sie beim Bearbeiten des Gleisplans das Signal aus.
2. Haken Sie „Der Decoder setzt einen Begriff aus mehreren Adressen zusammen“ an.
3. Tragen Sie die Adressen ein, zum Beispiel `200-202` oder `200, 202, 204`. Die erste ist die niedrigste Adresse.
4. Wählen Sie für jeden Begriff die Kombination aus der Tabelle des Decoders.

Jede Kombination hat eine Nummer und die Stellungen ihrer Adressen. Das Zeichen + ist gerade, − ist
abzweigend. In der Nummer zählt die erste Adresse 1, die nächsten 2, 4, 8 und 16.

Zeigt das Signal falsche Begriffe, kann der Decoder die Stellungen umgekehrt haben. Klicken Sie dann auf „+
und − vertauschen“.

Hradlo sendet die Befehle für alle Adressen direkt nacheinander. Stellen Sie den Decoder so ein, dass er auf
alle wartet und erst dann den Begriff ändert. Ein Vorsignal hat dieselben Einstellungen.

## Vorsignale

Ein Vorsignal zeigt im Voraus den Begriff des nächsten Hauptsignals auf dem Gleis. Züge halten dort
nicht. So fügen Sie es hinzu:

1. Klicken Sie beim Bearbeiten des Gleisplans auf „+ Vorsignal“. Klicken Sie dann auf das Gleis vor dem Hauptsignal.
2. Gilt das Vorsignal für Züge nach links, drücken Sie die Taste `R`.
3. Ist es ein zweites Vorsignal nahe am Hauptsignal, haken Sie „Wiederholer“ an.
4. Hat das Vorsignal einen Decoder, tragen Sie die Befehle für seine Begriffe ein.

Lassen Sie die Tabelle leer, ändert sich das Vorsignal nur im Gleisplan. Zwischen einem Vorsignal und
seinem Hauptsignal darf sich das Gleis an keiner Weiche verzweigen. Die Prüfung des Gleisplans zeigt ein
Vorsignal ohne Hauptsignal.

Das Ausfahrsignal des vorigen Bahnhofs warnt nicht vor einem Hauptsignal, das ein Vorsignal hat. Möchten
Sie das Vorsignal nicht zeichnen, haken Sie beim Hauptsignal „Hat ein Vorsignal“ an.

Hat ein Signal einen Befehl für Geschwindigkeit 60, 60 erwarten oder das Ersatzsignal, können
Version 0.2.11 und ältere den Gleisplan nicht öffnen.

Version 0.2.30 und ältere können den Gleisplan nicht öffnen, wenn ein Signal einen Befehl für einen
dieser Begriffe hat:

- eine andere Geschwindigkeit als 40 und 60
- ein wiederholter Begriff
- Fahrt auf Sicht oder Zugfahrt erlaubt

Diese Versionen öffnen auch keinen Gleisplan, in dem ein Begriff mehrere Adressen hat.

## Signalsysteme

Ein neuer Gleisplan hat das Signalsystem „ČSD und SŽ, seit 1962“. So ändern Sie es:

1. Öffnen Sie den Gleisplan zum Bearbeiten.
2. Wählen Sie nichts aus.
3. Wählen Sie das System in der Liste „Signalsystem“.
4. Wählen Sie jedes Signal aus und tragen Sie die Befehle für seine Begriffe ein.

Die Liste enthält diese Systeme:

- „ČSD und SŽ, seit 1962“: die Lichtsignale der Bahnen in der Tschechoslowakei und in Tschechien
- „DR, Hl-Signale“: die Lichtsignale der Deutschen Reichsbahn

Die Änderung verschiebt nichts im Gleisplan. Gleise, Fahrstraßen und Fahrpläne bleiben gleich. Hradlo behält
die Befehle für Begriffe, die beide Systeme haben. Es behält auch die anderen Befehle, verwendet sie aber
nicht. Kehren Sie zum ersten System zurück, sind sie wieder da.

Die Tabelle eines Signals enthält immer die Begriffe des gewählten Systems. Stellen Sie den Decoder auf
dasselbe System ein. Tragen Sie dann die Adresse und die Stellung ein, die der Decoder für jeden Begriff hat.

Das sind die wichtigsten Begriffe des Systems Hl. Die Zeile ist die Geschwindigkeit am Signal, die Spalte die
Geschwindigkeit am nächsten Signal:

| Geschwindigkeit | Höchstgeschwindigkeit | 100 km/h | 40 oder 60 km/h | Halt |
|---|---|---|---|---|
| Höchstgeschwindigkeit | Hl 1 | Hl 4 | Hl 7 | Hl 10 |
| 100 km/h | Hl 2 | Hl 5 | Hl 8 | Hl 11 |
| 60 km/h | Hl 3b | Hl 6b | Hl 9b | Hl 12b |
| 40 km/h | Hl 3a | Hl 6a | Hl 9a | Hl 12a |

Stellen Sie für jede Weiche 40, 60 oder 100 km/h ein. Eine niedrigere Geschwindigkeit als 40 erscheint als 40.
Statt einer anderen Geschwindigkeit verwendet Hradlo die nächste niedrigere des Systems. Diese Begriffe können
Sie nur von Hand einstellen: Zs 1 (Ersatzsignal) und Zs 7 (Fahrt auf Sicht).

Hauptsignale Hl haben keine wiederholten Begriffe. Ist das nächste Signal näher als der Bremsweg, haken Sie es
wie im System der ČSD und SŽ an. Das Signal davor kündigt es dann ebenfalls an.

## Vorschriften

Die Signalbegriffe und ihre Lampen richten sich nach diesen Vorschriften:

- System der ČSD und SŽ: [SŽDC D1](https://profesis.ckait.cz/wp-content/uploads/2020/07/szdc-d1.pdf), die Betriebs- und Signalvorschrift mit den Änderungen 1 bis 4 (2018)
- System Hl: [Richtlinie 301](https://www.dbinfrago.com/resource/blob/13699534/f8aa2f00d7c281a066d7846bbeb1e41a/Ril-301-INB-2027-data.pdf) der DB InfraGO, das Signalbuch, Modul 301.0103 (aus der DV 301 der Deutschen Reichsbahn)

Die Bilder der Signale richten sich nach den Abbildungen in diesen Vorschriften. Sie zeigen die Anordnung der
Lampen, die Schilder am Mast und die Geschwindigkeit des Blinkens.

Hradlo ist für Modellbahnen. Es ersetzt diese Vorschriften nicht.
