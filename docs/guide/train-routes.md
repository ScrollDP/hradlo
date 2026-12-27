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

In the editor of the plan, a switch has the setting "Speed 60 over the diverging leg". If all
diverging switches of a route have this setting, the signal shows speed 60 instead of speed 40. The
signal before it then shows expect 60. This setting changes only the aspects. It does not change the
speed of trains.

The aspect depends on the next signal. It changes when you set a route behind the next signal, or
when a train passes the next signal. Routes from shunting signals and routes to sidings (dashed
tracks) show "shunting permitted". When the train enters the route, the signal goes to stop.

To see the aspect of a signal and its lamps, click the signal. If there is no route, you can also
set an aspect by hand, for example to test the real signal. The list shows all aspects. You cannot
select an aspect that has no command. You can set the call-on aspect (přivolávací návěst) only by
hand. No route uses it.

In the editor of the plan, each signal has a table with a command for each aspect. A command is an
address and a position. Enter only the aspects that the signal can show. If an aspect has no
command, the signal shows the nearest stricter aspect. A simple signal with red and green shows
green. A signal without addresses changes only on the plan and can show all aspects.

Use "Has a distant signal" for an entry signal after a long line. The departure signal of the
previous station then gives no warning about this entry signal.

If a signal has a command for speed 60, expect 60 or call-on, version 0.2.11 and older cannot open
the plan.
