# Train routes

To set a train route:

1. Click the track where the train stands, or the signal in front of the train.
2. Click one of the highlighted tracks.
3. If Hradlo asks for the direction, select it.

Hradlo moves the switches, locks the route and clears the signal. Behind the train, it releases the
route section by section. A section is free only after 4 s without a train, because trains lose
contact for short moments.

![The selected track of a train and the highlighted tracks to which you can set a route](../images/en/route.webp)

## Shunting

With shunting, a train goes to a different track of the same station. It does not go around the
layout.

1. Click the track where the train stands, or the signal in front of the train.
2. Click "Shunting".
3. Click the highlighted section behind the switches.
4. Drive the train into this section until all of it is behind the switches.
5. Change the direction of the train.
6. Set a train route to the new track.

The signal shows "shunting permitted". The section after the highlighted section must also be free,
because the train can stop too late. The button "Shunting" is only available where shunting
is possible.

"Send…" does all these steps automatically. Refer to
[Automatic operation](automatic-operation.md#sending-a-train-to-a-track).

## Trains without signals

Signals are only an addition. If the plan has no signals, trains go from section to section. Hradlo
then uses only the sensors. A train can stop on each track that has a sensor. It does not stop in a
short section with switches.

"Send…", timetables and routes that you set by hand work without signals.

When you add the first signal to such a plan, Hradlo asks you how trains go. "From signal to signal"
means that routes start and end only at signals. In the example and in plans with signals from version
0.2.24 and older, trains go from signal to signal. To change this later:

1. Open the editor of the plan.
2. Select nothing.
3. Tick or clear "Trains go from section to section, signals are only an addition".

## Signals

The signal at the start of a route automatically shows the correct aspect. In the signalling
system of ČSD and SŽ it is:

| The next signal | Straight | Over a diverging switch |
|---|---|---|
| allows driving | clear (volno) | speed 40 and clear |
| allows 40 km/h | expect 40 (očekávej 40) | speed 40 and expect 40 |
| shows stop, or the track ends | caution (výstraha) | speed 40 and caution |

In the editor of the plan, each switch has the setting "Speed over the diverging leg, for the signals".
You can set 30 to 160 km/h. The lowest speed of the diverging switches on the route is the speed on the
signal. The signal before it then shows this speed in advance, for example expect 80. This setting
changes only the aspects. It does not change the speed of trains.

The aspect depends on the next signal. It changes when you set a route behind the next signal, or
when a train passes the next signal. Routes from shunting signals and routes to sidings (dashed
tracks) show "shunting permitted". When the train enters the route, the signal goes to stop.

To see the aspect of a signal and its lamps, click the signal. If there is no route, you can also
set an aspect by hand, for example to test the real signal. The list shows all aspects. You cannot
select an aspect that has no command. Hradlo never uses these aspects for a route, you can set them only
by hand:

- call-on (přivolávací návěst)
- ride on sight (jízda podle rozhledových poměrů)
- train ride permitted (jízda vlaku dovolena)

In the editor of the plan, each signal has a table with a command for each aspect. A command is an
address and a position. The table has only the speeds that the
switches of the plan use. Enter only the aspects that the signal can show. If an aspect has no
command, the signal shows the nearest stricter aspect. A simple signal with red and green shows
green. A signal without addresses changes only on the plan and can show all aspects.

If the next signal is nearer than the braking distance, tick "The next signal is nearer than the braking
distance". The signal then repeats the warning, for example repeated caution (opakovaná výstraha). The
signal before it already shows caution.

### Decoders with several addresses

Some decoders put an aspect together from the positions of 2 to 5 addresses, for example ARD-SCOM-MX. Set
such a signal like this:

1. In the editor of the plan, select the signal.
2. Tick "The decoder puts an aspect together from several addresses".
3. Enter the addresses, for example `200-202` or `200, 202, 204`. The first one is the lowest address.
4. For each aspect, choose the combination from the table of the decoder.

Each combination has a number and the positions of its addresses. The sign + is straight, − is diverging. In
the number, the first address counts 1, the next ones 2, 4, 8 and 16.

If the signal shows wrong aspects, the decoder can have the positions the other way round. Then click "Swap +
and −".

Hradlo sends the commands for all the addresses one after another. Set the decoder to wait for all of them
before it changes the aspect. A distant signal has the same settings.

## Distant signals

A distant signal (předvěst) shows in advance the aspect of the next main signal on the track. Trains do
not stop at it. To add a distant signal:

1. In the editor of the plan, click "+ Distant signal". Then click the track in front of the main signal.
2. If the distant signal is for trains going left, press the key `R`.
3. If it is a second distant signal near the main signal, tick "Repeats another distant signal".
4. If the distant signal has a decoder, enter the commands for its aspects.

If you leave the table empty, the distant signal changes only on the plan. A switch that divides the
track must not be between a distant signal and its main signal. The check of the plan shows a distant
signal that has no main signal.

The departure signal of the previous station gives no warning about a main signal that has a distant
signal. If you do not want to draw the distant signal, tick "Has a distant signal" for the main signal.

If a signal has a command for speed 60, expect 60 or call-on, version 0.2.11 and older cannot open
the plan.

Version 0.2.30 and older cannot open the plan if a signal has a command for one of these aspects:

- a speed other than 40 and 60
- a repeated aspect
- ride on sight or train ride permitted

These versions also cannot open a plan in which an aspect has several addresses.

## Signalling systems

A new plan has the signalling system "ČSD and SŽ, since 1962". To change it:

1. Open the editor of the plan.
2. Select nothing.
3. Choose the system in the list "Signalling system".
4. Select each signal and enter the commands for its aspects.

The list has these systems:

- "ČSD and SŽ, since 1962": the light signals of the railways in Czechoslovakia and in the Czech Republic
- "DR, Hl signals": the light signals of the Deutsche Reichsbahn

The change does not move anything on the plan. Tracks, routes and timetables stay the same. Hradlo keeps the
commands for aspects that both systems have. It also keeps the other commands, but it does not use them.
When you return to the first system, they are there again.

The table of a signal always has the aspects of the chosen system. Set the decoder to the same system. Then
enter the address and the position that the decoder has for each aspect.

These are the main aspects of the system Hl. The row is the speed at the signal, the column is the speed at the
next signal:

| Speed | Full speed | 100 km/h | 40 or 60 km/h | Stop |
|---|---|---|---|---|
| Full speed | Hl 1 | Hl 4 | Hl 7 | Hl 10 |
| 100 km/h | Hl 2 | Hl 5 | Hl 8 | Hl 11 |
| 60 km/h | Hl 3b | Hl 6b | Hl 9b | Hl 12b |
| 40 km/h | Hl 3a | Hl 6a | Hl 9a | Hl 12a |

Set the speed 40, 60 or 100 km/h for each switch. A lower speed than 40 shows as 40. For another speed Hradlo
uses the nearest lower speed of the system. You can set these aspects only by hand: Zs 1 (call-on) and Zs 7
(ride on sight).

Hl has no repeated aspects for main signals. If the next signal is nearer than the braking distance, tick it
as in the system of ČSD and SŽ. The signal before then warns too.

## Rule books

The aspects and their lamps follow these rule books:

- System of ČSD and SŽ: [SŽDC D1](https://profesis.ckait.cz/wp-content/uploads/2020/07/szdc-d1.pdf), the traffic and signalling rule book, with changes 1 to 4 (2018)
- System Hl: [Richtlinie 301](https://www.dbinfrago.com/resource/blob/13699534/f8aa2f00d7c281a066d7846bbeb1e41a/Ril-301-INB-2027-data.pdf) of DB InfraGO, the signal book, module 301.0103 (from DV 301 of the Deutsche Reichsbahn)

The pictures of signals follow the drawings in these rule books. They show the order of the lamps, the boards on
the mast and the speed of the flashing.

Hradlo is for model railways. It does not replace these rule books.
