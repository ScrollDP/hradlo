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

Das Signal am Anfang einer Fahrstraße zeigt von selbst den richtigen Begriff des tschechischen
Signalsystems:

| Nächstes Signal | Gerade | Über eine abzweigende Weiche |
|---|---|---|
| erlaubt die Fahrt | Fahrt | Geschwindigkeit 40 und Fahrt |
| erlaubt 40 km/h | 40 erwarten | Geschwindigkeit 40 und 40 erwarten |
| zeigt Halt oder das Gleis endet | Halt erwarten | Geschwindigkeit 40 und Halt erwarten |

Beim Bearbeiten des Gleisplans hat eine Weiche die Einstellung „Geschwindigkeit 60 über den
abzweigenden Strang“. Haben alle abzweigenden Weichen einer Fahrstraße diese Einstellung, zeigt das
Signal Geschwindigkeit 60 statt Geschwindigkeit 40. Das Signal davor zeigt dann 60 erwarten. Diese
Einstellung ändert nur die Signalbegriffe. Sie ändert nicht die Geschwindigkeit der Züge.

Der Signalbegriff hängt vom nächsten Signal ab. Er ändert sich, wenn Sie dahinter eine Fahrstraße
einstellen oder wenn ein Zug am nächsten Signal vorbeifährt. Fahrstraßen von Rangiersignalen und
Fahrstraßen auf Nebengleise (gestrichelt) zeigen „Rangieren erlaubt“. Fährt der Zug in die
Fahrstraße ein, geht das Signal auf Halt.

Klicken Sie auf ein Signal, um seinen Begriff und seine Lampen zu sehen. Ohne Fahrstraße können Sie
einen Begriff auch von Hand einstellen, zum Beispiel um das echte Signal zu prüfen. Die Liste zeigt
alle Begriffe. Einen Begriff ohne Befehl können Sie nicht wählen. Das Ersatzsignal können Sie nur
von Hand einstellen. Keine Fahrstraße verwendet es.

Beim Bearbeiten des Gleisplans hat jedes Signal eine Tabelle mit einem Befehl für jeden Begriff. Ein
Befehl ist eine Adresse und eine Stellung. Tragen Sie nur die Begriffe ein, die das Signal zeigen
kann. Hat ein Begriff keinen Befehl, zeigt das Signal den nächsten strengeren Begriff. Ein einfaches
Signal mit Rot und Grün zeigt Grün. Ein Signal ohne Adressen ändert sich nur im Gleisplan und kann
alle Begriffe zeigen.

Verwenden Sie „Hat ein Vorsignal“ für ein Einfahrsignal nach einer langen Strecke. Das Ausfahrsignal
des vorigen Bahnhofs warnt dann nicht vor diesem Einfahrsignal.

Hat ein Signal einen Befehl für Geschwindigkeit 60, 60 erwarten oder das Ersatzsignal, können
Version 0.2.11 und ältere den Gleisplan nicht öffnen.
