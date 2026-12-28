//! Aspects of signals and the signalling systems that have them: the Czech one for lights (rule
//! book SŽDC D1, chapters II and IV) and the German Hl (Richtlinie 301, module 301.0103, once
//! DV 301 of the Deutsche Reichsbahn).
//!
//! A main signal says two things: how fast to go now, when a switch asks for less than the
//! line, and what to expect at the next signal. A white lamp in it repeats a warning, because
//! the next signal is nearer than the braking distance. A distant signal only says what to
//! expect. Which lamps shine is the business of the signal decoder, the program only sends the
//! command for the aspect. Not every signal has a command for every aspect, see
//! [`Signal::closest`].
//!
//! Routes ask for an aspect by its meaning. [`Signalling::fit`] makes of it the aspect that the
//! system of the plan really has, and only that one is shown and has a command. Commands for
//! aspects of another system stay in the plan, but nothing uses them.

use std::cmp::{Ordering, Reverse};
use std::collections::BTreeMap;

use serde::{de, Deserialize, Deserializer, Serialize, Serializer};

use crate::lang::pick;
use crate::plan::{DistantSignal, Signal};
use crate::tr;

/// Output of an accessory decoder: address and position, true = straight.
pub type Output = (u16, bool);

/// The most addresses that a decoder puts one aspect together from.
pub const MOST_ADDRESSES: usize = 5;

/// Command for an aspect: usually one output, or positions of several addresses that mean the
/// aspect only together. One is stored without another list around it, as it always was.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Command(Vec<Output>);

impl From<Output> for Command {
    fn from(output: Output) -> Self {
        Command(vec![output])
    }
}

impl Command {
    /// None = without an address, with too many or with one of them twice.
    pub fn new(outputs: Vec<Output>) -> Option<Self> {
        let twice = |(i, o): (usize, &Output)| outputs[..i].iter().any(|p| p.0 == o.0);
        let right =
            (1..=MOST_ADDRESSES).contains(&outputs.len()) && !outputs.iter().enumerate().any(twice);
        right.then_some(Command(outputs))
    }

    pub fn outputs(&self) -> &[Output] {
        &self.0
    }

    pub fn has_address(&self, address: u16) -> bool {
        self.0.iter().any(|o| o.0 == address)
    }

    /// Does this one always come with the other one?
    pub fn is_part_of(&self, other: &Command) -> bool {
        self.0.iter().all(|o| other.0.contains(o))
    }
}

impl Serialize for Command {
    fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        match self.0[..] {
            [one] => one.serialize(s),
            _ => self.0.serialize(s),
        }
    }
}

impl<'de> Deserialize<'de> for Command {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        #[serde(untagged)]
        enum Stored {
            One(Output),
            Several(Vec<Output>),
        }
        let outputs = match Stored::deserialize(d)? {
            Stored::One(o) => vec![o],
            Stored::Several(all) => all,
        };
        let wrong = || de::Error::custom("a command has 1 to 5 different addresses");
        Command::new(outputs).ok_or_else(wrong)
    }
}

/// Speed on a signal in km/h, whole tens. The faster one is less, as everything here goes from
/// the most permissive to the strictest.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Speed(u16);

impl Speed {
    /// Over a diverging switch about which the user has said nothing.
    pub const USUAL: Speed = Speed(40);

    pub fn new(kmh: u16) -> Option<Self> {
        ((30..=160).contains(&kmh) && kmh.is_multiple_of(10)).then_some(Speed(kmh))
    }

    pub fn kmh(self) -> u16 {
        self.0
    }
}

impl Ord for Speed {
    fn cmp(&self, other: &Self) -> Ordering {
        other.0.cmp(&self.0)
    }
}

impl PartialOrd for Speed {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

/// How fast a train may pass the signal, from the fastest.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Limit {
    None,
    To(Speed),
}

/// What the next signal allows, from the best to the worst.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Next {
    Clear,
    To(Speed),
    Stop,
}

/// The order is also the order in lists for the user.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Aspect {
    Stop,
    Ride {
        /// The next signal is nearer than the braking distance and the train has already
        /// been warned about it.
        repeated: bool,
        limit: Limit,
        next: Next,
    },
    /// Into an occupied track. Only by hand, no route leads there.
    OnSight(Limit),
    /// The signal can not permit a ride, but the train may pass it slowly and carefully.
    /// Only by hand, no route asks for it.
    CallOn,
    /// A signal inside a station that says nothing about speed. Only by hand too.
    TrainAllowed,
    Shunting,
}

use Aspect::*;

/// The signalling system of a plan.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Signalling {
    #[default]
    Czech,
    /// Speeds 40, 60 and 100 at the signal. The next one is announced only as 100, or as
    /// "40 (60)", which is one aspect.
    Hl,
}

impl Signalling {
    pub fn is_default(&self) -> bool {
        *self == Self::default()
    }

    /// Does a signal repeat the warning when the next one is nearer than the braking distance?
    /// Otherwise the signal before it has to warn already.
    pub fn repeats(self) -> bool {
        self == Signalling::Czech
    }

    fn fit_next(self, next: Next) -> Next {
        match (self, next) {
            (Signalling::Hl, Next::To(s)) => Next::To(Speed(if s.0 >= 100 { 100 } else { 40 })),
            _ => next,
        }
    }

    /// The aspect of this system with the same meaning, or the nearest stricter one. Nothing
    /// is slower than 40 in Hl.
    pub fn fit(self, aspect: Aspect) -> Aspect {
        match (self, aspect) {
            (Signalling::Czech, _) => aspect,
            (Signalling::Hl, Ride { limit, next, .. }) => {
                let limit = match limit {
                    Limit::None => Limit::None,
                    Limit::To(Speed(100..)) => Limit::To(Speed(100)),
                    Limit::To(Speed(60..)) => Limit::To(Speed(60)),
                    Limit::To(_) => Limit::To(Speed(40)),
                };
                Aspect::ride(limit, self.fit_next(next))
            }
            (Signalling::Hl, OnSight(_)) => OnSight(Limit::None),
            (Signalling::Hl, _) => aspect,
        }
    }

    /// Does a main or shunting signal of this system have such an aspect?
    pub fn knows(self, aspect: Aspect) -> bool {
        self == Signalling::Czech || aspect != TrainAllowed && self.fit(aspect) == aspect
    }

    /// Does a distant signal of this system have it? The white lamp of a repeating one is
    /// the same in both.
    pub fn announces(self, aspect: Aspect) -> bool {
        matches!(aspect, Ride { limit: Limit::None, next, .. } if self.fit_next(next) == next)
    }

    /// What the rule book calls the aspect; the Czech one has only names.
    fn code(self, aspect: Aspect) -> Option<&'static str> {
        if self == Signalling::Czech {
            return None;
        }
        Some(match aspect {
            Stop => "Hp 0",
            CallOn => "Zs 1",
            OnSight(_) => "Zs 7",
            Shunting => "Ra 12",
            TrainAllowed => return None,
            Ride { limit, next, .. } => {
                let of_speed = match limit {
                    Limit::None => 0,
                    Limit::To(Speed(100..)) => 1,
                    Limit::To(Speed(60..)) => 3,
                    Limit::To(_) => 2,
                };
                let of_next = match next {
                    Next::Clear => ["Hl 1", "Hl 2", "Hl 3a", "Hl 3b"],
                    Next::To(Speed(100..)) => ["Hl 4", "Hl 5", "Hl 6a", "Hl 6b"],
                    Next::To(_) => ["Hl 7", "Hl 8", "Hl 9a", "Hl 9b"],
                    Next::Stop => ["Hl 10", "Hl 11", "Hl 12a", "Hl 12b"],
                };
                of_next[of_speed]
            }
        })
    }

    /// Name of its aspect for the user.
    pub fn name(self, aspect: Aspect, shunting_signal: bool) -> String {
        let name = aspect.name(shunting_signal);
        match self.code(aspect) {
            Some(code) => format!("{name} ({code})"),
            None => name,
        }
    }
}

impl Aspect {
    pub const CLEAR: Aspect = Self::ride(Limit::None, Next::Clear);
    pub const CAUTION: Aspect = Self::ride(Limit::None, Next::Stop);

    pub const fn ride(limit: Limit, next: Next) -> Aspect {
        Ride {
            repeated: false,
            limit,
            next,
        }
    }

    pub const fn repeated(limit: Limit, next: Next) -> Aspect {
        Ride {
            repeated: true,
            limit,
            next,
        }
    }

    /// The aspect for a route. `near` = the next signal is nearer than the braking distance.
    pub fn main(limit: Limit, next: Next, near: bool) -> Aspect {
        const SLOW: Limit = Limit::To(Speed::USUAL);
        let slows_down = match (limit, next) {
            (_, Next::Clear) => false,
            (Limit::None, _) | (_, Next::Stop) => true,
            (Limit::To(l), Next::To(n)) => n > l,
        };
        match limit {
            _ if !near || next == Next::Clear => Self::ride(limit, next),
            Limit::None | SLOW => Self::repeated(limit, next),
            // a train that is slow enough already needs no warning
            _ if !slows_down => Self::ride(limit, next),
            // there is no such aspect for higher speeds, the train could not brake in time
            _ => Self::repeated(limit.max(SLOW), next),
        }
    }

    /// What the signal before it (or its distant signal) says about this one.
    pub fn announced(self) -> Next {
        match self {
            Stop | Shunting | CallOn => Next::Stop,
            OnSight(_) | TrainAllowed => Next::To(Speed::USUAL),
            Ride {
                repeated,
                limit,
                next,
            } => {
                let here = match limit {
                    Limit::None => Next::Clear,
                    // 30 has no warning of its own
                    Limit::To(s) => Next::To(s.min(Speed::USUAL)),
                };
                // the train has to brake already before this signal
                here.max(if repeated { next } else { Next::Clear })
            }
        }
    }

    /// Does it warn about a signal at stop?
    pub fn warns_of_stop(self) -> bool {
        matches!(
            self,
            Ride {
                next: Next::Stop,
                ..
            }
        )
    }

    /// Name in the plan and for the panel.
    pub fn id(self) -> String {
        let before = |limit| match limit {
            Limit::None => String::new(),
            Limit::To(s) => format!("{}_", s.kmh()),
        };
        match self {
            Stop => "stop".into(),
            OnSight(limit) => before(limit) + "on_sight",
            CallOn => "call_on".into(),
            TrainAllowed => "train_allowed".into(),
            Shunting => "shunting".into(),
            Ride {
                repeated,
                limit,
                next,
            } => {
                let next = match next {
                    Next::Clear => "clear".into(),
                    Next::To(s) => format!("expect_{}", s.kmh()),
                    Next::Stop => "caution".into(),
                };
                before(limit) + if repeated { "repeat_" } else { "" } + &next
            }
        }
    }

    pub fn from_id(id: &str) -> Option<Self> {
        let speed = |t: &str| t.parse().ok().and_then(Speed::new);
        let (limit, rest) = match id.split_once('_') {
            Some((t, rest)) if t.starts_with(|c: char| c.is_ascii_digit()) => {
                (Limit::To(speed(t)?), rest)
            }
            _ => (Limit::None, id),
        };
        let aspect = match (limit, rest) {
            (Limit::None, "stop") => Stop,
            (Limit::None, "call_on") => CallOn,
            (Limit::None, "train_allowed") => TrainAllowed,
            (Limit::None, "shunting") => Shunting,
            (_, "on_sight") => OnSight(limit),
            _ => {
                let (repeated, next) = match rest.strip_prefix("repeat_") {
                    Some(next) => (true, next),
                    None => (false, rest),
                };
                let next = match next {
                    "clear" => Next::Clear,
                    "caution" => Next::Stop,
                    _ => Next::To(speed(next.strip_prefix("expect_")?)?),
                };
                Ride {
                    repeated,
                    limit,
                    next,
                }
            }
        };
        // no other spelling, such as 040
        (aspect.id() == id).then_some(aspect)
    }

    /// Its meaning for the user, see also [`Signalling::name`].
    fn name(self, shunting_signal: bool) -> String {
        let with_limit = |limit, what: String| match limit {
            Limit::None => what,
            Limit::To(s) => tr!(
                "speed {} and {what}",
                "rychlost {} a {what}",
                "Geschwindigkeit {} und {what}",
                s.kmh()
            ),
        };
        match self {
            Stop if shunting_signal => {
                pick("shunting forbidden", "posun zakázán", "Rangieren verboten").into()
            }
            Stop => pick("stop", "stůj", "Halt").into(),
            CallOn => pick("call-on", "přivolávací návěst", "Ersatzsignal").into(),
            Shunting => pick("shunting permitted", "posun dovolen", "Rangieren erlaubt").into(),
            TrainAllowed => pick(
                "train ride permitted",
                "jízda vlaku dovolena",
                "Zugfahrt erlaubt",
            )
            .into(),
            OnSight(limit) => with_limit(
                limit,
                pick(
                    "ride on sight",
                    "jízda podle rozhledových poměrů",
                    "Fahrt auf Sicht",
                )
                .into(),
            ),
            Ride {
                repeated: false,
                limit,
                next,
            } => with_limit(
                limit,
                match next {
                    Next::Clear => pick("clear", "volno", "Fahrt").into(),
                    Next::To(s) => tr!("expect {}", "očekávej {}", "{} erwarten", s.kmh()),
                    Next::Stop => pick("caution", "výstraha", "Halt erwarten").into(),
                },
            ),
            Ride { limit, next, .. } => with_limit(
                limit,
                match next {
                    Next::Clear => {
                        pick("repeated clear", "opakované volno", "Fahrt wiederholt").into()
                    }
                    Next::To(s) => tr!(
                        "repeated expect {}",
                        "opakované očekávej {}",
                        "{} erwarten wiederholt",
                        s.kmh()
                    ),
                    Next::Stop => pick(
                        "repeated caution",
                        "opakovaná výstraha",
                        "Halt erwarten wiederholt",
                    )
                    .into(),
                },
            ),
        }
    }
}

impl Serialize for Aspect {
    fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&self.id())
    }
}

impl<'de> Deserialize<'de> for Aspect {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        let id = String::deserialize(d)?;
        Aspect::from_id(&id).ok_or_else(|| de::Error::custom(format!("unknown aspect {id}")))
    }
}

/// The aspect for a ride that is shown instead of the wanted one, among those with a command.
/// A stricter one is used, and only when there is none it promises more than it should: a simple
/// signal has just red and green.
fn closest_ride(has: &[Aspect], repeated: bool, limit: Limit, next: Next) -> Option<Aspect> {
    // a warning is repeated only where the next signal is near, or when there is no other
    let known = |also_repeated: bool| {
        has.iter().filter_map(move |&a| match a {
            Ride {
                repeated: r,
                limit,
                next,
            } if also_repeated || !r => Some((a, r != repeated, limit, next)),
            _ => None,
        })
    };
    let stricter = |also_repeated| {
        known(also_repeated)
            .filter(|a| a.2 >= limit && a.3 >= next)
            .min_by_key(|a| (a.2, a.3, a.1))
            .or_else(|| {
                known(also_repeated)
                    .filter(|a| a.3 >= next)
                    .min_by_key(|a| (a.3, Reverse(a.2), a.1))
            })
    };
    stricter(repeated)
        .or_else(|| stricter(true))
        .or_else(|| known(true).max_by_key(|a| (a.3, a.2)))
        .map(|a| a.0)
}

/// The aspect that has come with the output, when the others are as in `known`. Several aspects
/// can have the same command, then it is the one asked for last, if it is among them.
pub fn meaning(
    all: &[(Aspect, &Command)],
    known: &BTreeMap<u16, bool>,
    output: Output,
    asked: Option<Aspect>,
) -> Option<Aspect> {
    let fits = |c: &Command| {
        let mut outputs = c.0.iter();
        c.0.contains(&output)
            && outputs.all(|&(a, p)| (a, p) == output || known.get(&a) == Some(&p))
    };
    let fitting = || all.iter().filter(|(_, c)| fits(c));
    let same = fitting().find(|(a, _)| Some(*a) == asked);
    // the more addresses, the more it says; the first of the same ones
    let most = || fitting().rev().max_by_key(|(_, c)| c.0.len());
    same.or_else(most).map(|(a, _)| *a)
}

impl Signal {
    /// Commands for aspects of the system, without stop.
    pub fn commands(&self, system: Signalling) -> impl Iterator<Item = (Aspect, &Command)> + Clone {
        let all = self.proceed.iter().map(|p| (*p.0, p.1));
        all.filter(move |p| system.knows(p.0))
    }

    /// The aspect that the signal shows when it should show the given one.
    pub fn closest(&self, system: Signalling, wanted: Aspect) -> Aspect {
        let wanted = system.fit(wanted);
        if wanted == Stop {
            return Stop;
        }
        if self.shunting {
            return Shunting;
        }
        // without an output it is only on the screen and there it can show anything
        if self.proceed.is_empty() || self.proceed.contains_key(&wanted) {
            return wanted;
        }
        let (repeated, limit, next) = match wanted {
            Ride {
                repeated,
                limit,
                next,
            } => (repeated, limit, next),
            Shunting => (false, Limit::To(Speed::USUAL), Next::Stop),
            // these are never replaced by another aspect
            _ => return Stop,
        };
        // white means shunting, it is never used instead of an aspect for trains
        let has: Vec<Aspect> = self.commands(system).map(|p| p.0).collect();
        closest_ride(&has, repeated, limit, next).unwrap_or(
            match self.proceed.contains_key(&Shunting) {
                true => Shunting,
                false => Stop,
            },
        )
    }

    /// Command for an aspect the signal has.
    pub fn command(&self, aspect: Aspect) -> Option<&Command> {
        match aspect {
            Stop => self.stop.as_ref(),
            _ => self.proceed.get(&aspect),
        }
    }

    /// Commands of the system with the one for stop.
    pub fn all_commands(&self, system: Signalling) -> impl Iterator<Item = (Aspect, &Command)> {
        let stop = self.stop.iter().map(|c| (Stop, c));
        stop.chain(self.commands(system))
    }
}

impl DistantSignal {
    pub fn commands(&self, system: Signalling) -> impl Iterator<Item = (Aspect, &Command)> + Clone {
        let all = self.commands.iter().map(|p| (*p.0, p.1));
        all.filter(move |p| system.announces(p.0))
    }

    /// What it shows when the main signal announces this.
    pub fn aspect(&self, system: Signalling, next: Next) -> Aspect {
        let next = system.fit_next(next);
        let wanted = Ride {
            repeated: self.repeats,
            limit: Limit::None,
            next,
        };
        if self.commands.is_empty() || self.commands.contains_key(&wanted) {
            return wanted;
        }
        let has: Vec<Aspect> = self.commands(system).map(|p| p.0).collect();
        closest_ride(&has, self.repeats, Limit::None, next).unwrap_or(wanted)
    }

    /// Can it show such an aspect at all?
    pub fn allows(&self, aspect: Aspect) -> bool {
        matches!(aspect, Ride { repeated, limit: Limit::None, .. } if repeated == self.repeats)
    }
}

#[cfg(test)]
mod tests {
    use super::Signalling::{Czech, Hl};
    use super::*;

    fn a(id: &str) -> Aspect {
        Aspect::from_id(id).unwrap_or_else(|| panic!("{id}"))
    }

    fn commands(ids: &str) -> BTreeMap<Aspect, Command> {
        let all = ids.split_whitespace().map(a);
        (101..)
            .zip(all)
            .map(|(i, a)| (a, (i, true).into()))
            .collect()
    }

    fn signal(ids: &str) -> Signal {
        Signal {
            stop: Some((100, true).into()),
            proceed: commands(ids),
            ..Signal::default()
        }
    }

    #[test]
    fn closest_aspect_is_not_more_permissive() {
        for (has, wanted, shown) in [
            // departure signals
            ("clear 40_caution shunting", "caution", "40_caution"),
            ("clear 40_caution shunting", "40_clear", "40_caution"),
            ("40_clear 40_caution shunting", "clear", "40_clear"),
            ("40_clear 40_caution shunting", "40_expect_40", "40_caution"),
            (
                "clear 40_clear 40_caution 40_expect_40",
                "expect_40",
                "40_expect_40",
            ),
            // three lamps: speed can not be shown, the next signal can
            ("clear caution", "40_clear", "clear"),
            ("clear caution", "40_caution", "caution"),
            ("clear caution", "expect_40", "caution"),
            // only red and green
            ("clear", "40_caution", "clear"),
            ("clear", "shunting", "clear"),
            ("clear 40_caution", "shunting", "40_caution"),
            ("", "expect_40", "expect_40"),
            ("clear", "stop", "stop"),
            // without 60 the signal shows 40, and never the other way round
            ("clear 40_clear 40_caution", "60_clear", "40_clear"),
            ("clear 40_clear 40_caution", "60_expect_60", "40_caution"),
            ("clear caution expect_40", "expect_60", "expect_40"),
            ("clear 60_clear 40_caution", "40_clear", "40_caution"),
            ("clear 60_clear 60_caution", "60_expect_40", "60_caution"),
            ("clear 60_clear", "40_clear", "60_clear"),
            // a decoder without figures shows the lower speed that it has
            ("clear 40_clear 60_clear 80_clear", "70_clear", "60_clear"),
            (
                "clear caution expect_40 expect_100",
                "expect_120",
                "expect_100",
            ),
            ("clear 40_clear 30_clear", "30_clear", "30_clear"),
            ("clear call_on", "call_on", "call_on"),
            ("clear", "call_on", "stop"),
            ("clear", "on_sight", "stop"),
            ("clear", "train_allowed", "stop"),
            ("call_on on_sight train_allowed", "clear", "stop"),
            // the white lamp
            (
                "clear caution repeat_caution",
                "repeat_caution",
                "repeat_caution",
            ),
            ("clear caution repeat_caution", "caution", "caution"),
            ("clear caution", "repeat_caution", "caution"),
            ("clear repeat_caution", "caution", "repeat_caution"),
            (
                "clear caution 40_repeat_caution",
                "repeat_caution",
                "caution",
            ),
            (
                "clear caution 40_caution 40_repeat_caution",
                "40_repeat_expect_40",
                "40_repeat_caution",
            ),
        ] {
            assert_eq!(
                signal(has).closest(Czech, a(wanted)),
                a(shown),
                "{has}: {wanted}"
            );
        }
        let mut n = signal("shunting");
        n.shunting = true;
        assert_eq!(n.closest(Czech, Aspect::CLEAR), Shunting);
    }

    fn shown(
        n: &Signal,
        system: Signalling,
        output: Output,
        asked: Option<Aspect>,
    ) -> Option<Aspect> {
        let all: Vec<_> = n.all_commands(system).collect();
        meaning(&all, &BTreeMap::new(), output, asked)
    }

    #[test]
    fn commands_as_stored() {
        let read = |t: &str| serde_json::from_str::<Command>(t);
        for t in ["[200,true]", "[[200,true],[201,false]]"] {
            assert_eq!(serde_json::to_string(&read(t).unwrap()).unwrap(), t);
        }
        assert_eq!(read("[[200,true]]").unwrap(), (200, true).into());
        let many: Vec<Output> = (1..7).map(|a| (a, true)).collect();
        let many = serde_json::to_string(&many).unwrap();
        for wrong in ["[]", "[[200,true],[200,false]]", "[200]", &many] {
            assert!(read(wrong).is_err(), "{wrong}");
        }
    }

    #[test]
    fn combination_needs_all_its_addresses() {
        let two = |a, b| Command::new(vec![(1, a), (2, b)]).unwrap();
        let one = Command::from((1, true));
        let (stop, clear, slow) = (two(false, false), two(true, false), two(true, true));
        let all = [
            (Stop, &stop),
            (Aspect::CLEAR, &clear),
            (Aspect::CAUTION, &slow),
            (Shunting, &one),
        ];
        let known = |b: Option<bool>| b.map(|b| (2, b)).into_iter().collect::<BTreeMap<_, _>>();
        let heard = |a, b| meaning(&all, &known(b), (1, a), None);
        assert_eq!(heard(false, None), None);
        assert_eq!(heard(false, Some(false)), Some(Stop));
        assert_eq!(heard(true, Some(true)), Some(Aspect::CAUTION));
        assert_eq!(heard(true, Some(false)), Some(Aspect::CLEAR));
        assert_eq!(heard(true, None), Some(Shunting));
        assert!(one.is_part_of(&slow) && !slow.is_part_of(&one));
    }

    #[test]
    fn aspects_with_the_same_command() {
        let mut n = signal("clear caution");
        let (clear, caution) = (Aspect::CLEAR, Aspect::CAUTION);
        n.proceed.insert(caution, (101, true).into());
        assert_eq!(shown(&n, Czech, (101, true), Some(caution)), Some(caution));
        assert_eq!(shown(&n, Czech, (101, true), None), Some(clear));
        assert_eq!(shown(&n, Czech, (100, true), Some(caution)), Some(Stop));
        assert_eq!(shown(&n, Czech, (100, false), Some(caution)), None);
    }

    #[test]
    fn names() {
        let speeds = || (3..=16).map(|t| Speed::new(10 * t).unwrap());
        let limits = || [Limit::None].into_iter().chain(speeds().map(Limit::To));
        let mut all = vec![Stop, CallOn, TrainAllowed, Shunting];
        for limit in limits() {
            all.push(OnSight(limit));
            let next = speeds().map(Next::To);
            for next in next.chain([Next::Clear, Next::Stop]) {
                all.extend([Aspect::ride(limit, next), Aspect::repeated(limit, next)]);
            }
        }
        let mut ids: Vec<String> = all.iter().map(|a| a.id()).collect();
        for (a, id) in all.iter().zip(&ids) {
            assert_eq!(Aspect::from_id(id), Some(*a), "{id}");
            assert_eq!(serde_json::to_value(a).unwrap(), id.as_str());
        }
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), all.len());
        for wrong in [
            "",
            "40",
            "40_",
            "45_clear",
            "20_clear",
            "170_clear",
            "expect_",
            "40_stop",
            "repeat_",
            "40_shunting",
            "expect_45",
            "repeat_stop",
            "repeat_on_sight",
            "+40_clear",
            "040_clear",
            "expect_+40",
        ] {
            assert_eq!(Aspect::from_id(wrong), None, "{wrong}");
        }
        assert_eq!(
            a("80_repeat_expect_40").name(false),
            "speed 80 and repeated expect 40"
        );
        assert_eq!(a("stop").name(true), "shunting forbidden");
    }

    /// The next signal nearer than the braking distance (D1, articles 774 and 856 to 869).
    #[test]
    fn near_signals() {
        let limit = |v| Speed::new(v).map_or(Limit::None, Limit::To);
        let next = |v| Speed::new(v).map_or(Next::Stop, Next::To);
        for (here, ahead, shown) in [
            (0, 0, "repeat_caution"),
            (0, 60, "repeat_expect_60"),
            (40, 0, "40_repeat_caution"),
            (40, 80, "40_repeat_expect_80"),
            (30, 0, "30_repeat_caution"),
            (30, 40, "30_expect_40"),
            (80, 80, "80_expect_80"),
            (80, 100, "80_expect_100"),
            (80, 60, "40_repeat_expect_60"),
            (80, 0, "40_repeat_caution"),
        ] {
            assert_eq!(Aspect::main(limit(here), next(ahead), true), a(shown));
        }
        assert_eq!(Aspect::main(limit(0), Next::Clear, true), Aspect::CLEAR);
        assert_eq!(Aspect::main(limit(80), next(60), false), a("80_expect_60"));
    }

    #[test]
    fn what_a_signal_announces() {
        let next = |v| Next::To(Speed::new(v).unwrap());
        for (shown, ahead) in [
            ("stop", Next::Stop),
            ("call_on", Next::Stop),
            ("shunting", Next::Stop),
            ("clear", Next::Clear),
            ("caution", Next::Clear),
            ("120_caution", next(120)),
            ("40_clear", next(40)),
            // article 760
            ("30_clear", next(40)),
            // four aspects: stop, repeated caution, caution, clear
            ("repeat_caution", Next::Stop),
            ("40_repeat_expect_80", next(40)),
            ("repeat_expect_60", next(60)),
            ("on_sight", next(40)),
        ] {
            assert_eq!(a(shown).announced(), ahead, "{shown}");
        }
    }

    #[test]
    fn distant_signals() {
        let distant = |ids: &str, repeats| DistantSignal {
            repeats,
            commands: commands(ids),
            ..DistantSignal::default()
        };
        for (has, repeats, main, shown) in [
            ("", false, "stop", "caution"),
            ("", false, "caution", "clear"),
            ("", false, "120_clear", "expect_120"),
            ("", true, "stop", "repeat_caution"),
            ("", true, "clear", "repeat_clear"),
            ("clear caution", false, "40_clear", "caution"),
            ("clear caution expect_40", false, "60_clear", "expect_40"),
            (
                "repeat_clear repeat_caution",
                true,
                "40_clear",
                "repeat_caution",
            ),
        ] {
            let d = distant(has, repeats);
            let aspect = d.aspect(Czech, a(main).announced());
            assert_eq!(aspect, a(shown), "{has}: {main}");
            assert!(d.allows(aspect));
        }
        assert!(!distant("", false).allows(a("40_caution")));
        assert!(!distant("", false).allows(a("repeat_caution")));
    }

    /// Richtlinie 301, module 301.0103: all aspects of main signals by their meaning.
    #[test]
    fn hl_aspects() {
        let mut codes = vec![];
        for (limit, all) in [
            ("", "Hl 1, Hl 4, Hl 7, Hl 10"),
            ("100_", "Hl 2, Hl 5, Hl 8, Hl 11"),
            ("40_", "Hl 3a, Hl 6a, Hl 9a, Hl 12a"),
            ("60_", "Hl 3b, Hl 6b, Hl 9b, Hl 12b"),
        ] {
            let next = ["clear", "expect_100", "expect_40", "caution"];
            for (next, code) in next.iter().zip(all.split(", ")) {
                let aspect = a(&format!("{limit}{next}"));
                assert!(Hl.knows(aspect), "{code}");
                assert_eq!(Hl.code(aspect), Some(code));
                codes.push(code);
            }
        }
        codes.sort();
        codes.dedup();
        assert_eq!(codes.len(), 16);
        assert_eq!(
            Hl.name(a("60_caution"), false),
            "speed 60 and caution (Hl 12b)"
        );
        assert_eq!(Hl.name(Stop, false), "stop (Hp 0)");
        assert_eq!(Czech.name(a("60_caution"), false), "speed 60 and caution");
        for unknown in [
            "expect_60",
            "80_clear",
            "repeat_caution",
            "train_allowed",
            "40_on_sight",
        ] {
            assert!(!Hl.knows(a(unknown)), "{unknown}");
        }
    }

    /// The panel has its own table of the codes, it must say the same.
    #[test]
    fn the_panel_knows_the_same_codes() {
        let page = include_str!("web/signals.js");
        for next in ["clear", "expect_100", "expect_40", "caution"] {
            let codes =
                ["", "100_", "60_", "40_"].map(|limit| Hl.code(a(&format!("{limit}{next}"))));
            let codes: Vec<String> = codes.iter().map(|c| format!("{:?}", c.unwrap())).collect();
            let row = format!("{next}:[{}]", codes.join(", "));
            assert!(page.contains(&row), "{row}");
        }
        for id in ["stop", "call_on", "on_sight", "shunting"] {
            let row = format!("{id}:{:?}", Hl.code(a(id)).unwrap());
            assert!(page.contains(&row), "{row}");
        }
    }

    #[test]
    fn hl_shows_the_nearest_of_its_aspects() {
        for (has, wanted, shown) in [
            ("", "60_expect_60", "60_expect_40"),
            ("", "expect_80", "expect_40"),
            ("", "80_clear", "60_clear"),
            ("", "120_expect_160", "100_expect_100"),
            ("", "50_caution", "40_caution"),
            ("", "30_caution", "40_caution"),
            ("", "repeat_caution", "caution"),
            // "expect 40 (60)" is one aspect with one command
            ("clear expect_40 caution", "expect_60", "expect_40"),
            ("clear 60_clear 40_caution", "60_expect_40", "40_caution"),
            // commands left from the Czech system are never used
            ("clear caution expect_60", "expect_60", "caution"),
            ("clear 80_clear 40_clear", "80_clear", "40_clear"),
            ("clear repeat_caution 40_caution", "caution", "40_caution"),
        ] {
            let aspect = signal(has).closest(Hl, a(wanted));
            assert_eq!(aspect, a(shown), "{has}: {wanted}");
            assert!(Hl.knows(aspect));
        }
        let n = signal("expect_60 caution");
        assert_eq!(shown(&n, Hl, (101, true), None), None);
        assert_eq!(shown(&n, Hl, (102, true), None), Some(Aspect::CAUTION));
        let mut d = DistantSignal::default();
        let next = |v| Next::To(Speed::new(v).unwrap());
        assert_eq!(d.aspect(Hl, next(60)), a("expect_40"));
        d.repeats = true;
        assert_eq!(d.aspect(Hl, next(120)), a("repeat_expect_100"));
        assert!(Hl.announces(a("repeat_expect_100")) && !Hl.announces(a("expect_60")));
    }
}
