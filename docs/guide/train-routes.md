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

The signal at the start of a route automatically shows the correct aspect of the Czech signalling
system:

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
