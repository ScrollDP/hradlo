//! Aspects of signals and the commands for them.
//!
//! A main signal says two things: how fast to go now, when a switch asks for less than the
//! line, and what to expect at the next signal. A white lamp in it repeats a warning, because
//! the next signal is nearer than the braking distance. A distant signal only says what to
//! expect. Which lamps shine is the business of the signal decoder, the program only sends the
//! command for the aspect. Not every signal has a command for every aspect, see
//! [`Signal::closest`]. Which aspects there are depends on the system, see [`Signalling`].

use std::cmp::{Ordering, Reverse};
use std::collections::BTreeMap;

use serde::{de, Deserialize, Deserializer, Serialize, Serializer};

use crate::lang::pick;
use crate::plan::{DistantSignal, Signal};
pub use crate::signalling::Signalling;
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
                    Limit::To(s) => Next::To(s),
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

    /// Its meaning for the user, see also [`Signal::name_of`].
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

/// Positions of outputs as they have come, with their order.
#[derive(Debug, Default)]
pub struct Heard {
    positions: BTreeMap<u16, (bool, u64)>,
    count: u64,
}

impl Heard {
    pub fn hear(&mut self, (address, position): Output) {
        self.count += 1;
        self.positions.insert(address, (position, self.count));
    }

    pub fn clear(&mut self) {
        self.positions.clear();
    }

    /// Since when the command has all its positions; None = some of them are different.
    fn since(&self, command: &Command) -> Option<u64> {
        let since = command.0.iter().map(|(a, p)| match self.positions.get(a) {
            Some((position, since)) if position == p => Some(*since),
            _ => None,
        });
        since.min().flatten()
    }
}

/// The aspect that the signal shows by what has been heard: the one that has been put together
/// as the last. Several aspects can have the same command, then it is the one asked for last,
/// if it is among them.
pub fn meaning(all: &[(Aspect, Command)], heard: &Heard, asked: Option<Aspect>) -> Option<Aspect> {
    let fits = |c: &Command| heard.since(c).map(|since| (c.clone(), since));
    let fitting: Vec<(Aspect, Command, u64)> = all
        .iter()
        .filter_map(|(a, c)| fits(c).map(|(c, since)| (*a, c, since)))
        .collect();
    // the more addresses, the more it says
    let whole = |c: &Command| !fitting.iter().any(|(_, o, _)| o != c && c.is_part_of(o));
    let last = || fitting.iter().filter(|(_, c, _)| whole(c));
    let since = last().map(|f| f.2).max()?;
    let mut newest = last().filter(|f| f.2 == since).map(|f| f.0);
    let first = newest.clone().next();
    newest.find(|a| Some(*a) == asked).or(first)
}

/// A ride by a main signal in two parts: its limit is said by the main one, what to expect
/// by the distant one.
const fn part_of_main(limit: Limit) -> Aspect {
    Aspect::ride(limit, Next::Clear)
}

const fn part_of_distant(next: Next) -> Aspect {
    Aspect::ride(Limit::None, next)
}

impl Signal {
    /// The aspect of the system that the signal could show for the wanted one, if it had all
    /// the lamps.
    fn fit(&self, system: Signalling, wanted: Aspect) -> Aspect {
        match system.fit(wanted) {
            Stop => Stop,
            _ if self.shunting => Shunting,
            Ride { limit, .. } if self.says_no_next(system) => part_of_main(limit),
            aspect => aspect,
        }
    }

    /// Without a distant signal on its mast it says nothing about the next one.
    fn says_no_next(&self, system: Signalling) -> bool {
        system.in_two_parts() && !self.announces
    }

    /// Can such a signal show the aspect, when it has a command for it?
    pub fn can_show(&self, system: Signalling, aspect: Aspect) -> bool {
        match self.shunting {
            true => matches!(aspect, Stop | Shunting),
            false => system.knows(aspect) && self.fit(system, aspect) == aspect,
        }
    }

    /// Commands for aspects of the system, without stop.
    pub fn commands(&self, system: Signalling) -> Vec<(Aspect, Command)> {
        let all = self.proceed.iter().map(|(a, c)| (*a, c.clone()));
        let mut all: Vec<_> = all.filter(|p| self.can_show(system, p.0)).collect();
        if !system.in_two_parts() || self.shunting {
            return all;
        }
        all.retain(|(a, _)| match a {
            Ride { limit, .. } => *a == part_of_main(*limit),
            _ => true,
        });
        if !self.announces {
            return all;
        }
        let next = self.next_commands(system);
        let mut both = vec![];
        for (aspect, command) in all {
            let Ride { limit, .. } = aspect else {
                both.push((aspect, command));
                continue;
            };
            both.extend(next.iter().map(|(next, more)| {
                let more = more.iter().flat_map(|c| c.0.clone());
                let command = Command(command.0.iter().copied().chain(more).collect());
                (Aspect::ride(limit, *next), command)
            }));
        }
        both
    }

    /// What the distant signal on the same mast can say, with its commands. Without an address
    /// it is only on the screen and there it can show anything.
    fn next_commands(&self, system: Signalling) -> Vec<(Next, Option<Command>)> {
        if self.distant_commands.is_empty() {
            let speeds = (3..=16).rev().filter_map(|t| Speed::new(10 * t));
            let next = [Next::Clear].into_iter().chain(speeds.map(Next::To));
            return next.chain([Next::Stop]).map(|n| (n, None)).collect();
        }
        let own = self.distant_commands.iter();
        own.filter_map(|(a, c)| match a {
            Ride { next, .. } if system.announces(*a) => Some((*next, Some(c.clone()))),
            _ => None,
        })
        .collect()
    }

    /// The aspect that the signal shows when it should show the given one.
    pub fn closest(&self, system: Signalling, wanted: Aspect) -> Aspect {
        let wanted = self.fit(system, wanted);
        // without an output it is only on the screen and there it can show anything
        if wanted == Stop || self.shunting || self.proceed.is_empty() {
            return wanted;
        }
        let commands = self.commands(system);
        let has: Vec<Aspect> = commands.iter().map(|p| p.0).collect();
        if has.contains(&wanted) {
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
        let ride = match self.announces && system.in_two_parts() {
            // each part has its own closest aspect
            true => closest_in_two_parts(&has, limit, next),
            false => closest_ride(&has, repeated, limit, next),
        };
        // white means shunting, it is never used instead of an aspect for trains
        ride.unwrap_or(match has.contains(&Shunting) {
            true => Shunting,
            false => Stop,
        })
    }

    /// Command for an aspect the signal has.
    pub fn command(&self, system: Signalling, aspect: Aspect) -> Option<Command> {
        if aspect == Stop {
            return self.stop.clone();
        }
        let all = self.commands(system);
        all.into_iter().find(|p| p.0 == aspect).map(|p| p.1)
    }

    /// Commands of the system with the one for stop.
    pub fn all_commands(&self, system: Signalling) -> Vec<(Aspect, Command)> {
        let stop = self.stop.iter().map(|c| (Stop, c.clone()));
        stop.chain(self.commands(system)).collect()
    }

    /// Name of its aspect for the user, with what the rule book calls it.
    pub fn name_of(&self, system: Signalling, aspect: Aspect) -> String {
        if self.shunting {
            return with_code(aspect.name(true), system.shunting_code(aspect));
        }
        match (aspect, system.code(aspect)) {
            (Ride { limit, .. }, code) if self.says_no_next(system) => {
                let name = match limit {
                    Limit::None => aspect.name(false),
                    Limit::To(s) => tr!("speed {}", "rychlost {}", "Geschwindigkeit {}", s.kmh()),
                };
                with_code(name, code)
            }
            (Ride { next, .. }, Some(code)) if system.in_two_parts() => {
                let next = system.next_code(false, next);
                let codes = [Some(code), next].into_iter().flatten();
                let codes = codes.collect::<Vec<_>>().join(", ");
                with_code(aspect.name(false), Some(codes))
            }
            (_, code) => with_code(aspect.name(false), code),
        }
    }
}

fn with_code(name: String, code: Option<String>) -> String {
    match code {
        Some(code) => format!("{name} ({code})"),
        None => name,
    }
}

fn closest_in_two_parts(has: &[Aspect], limit: Limit, next: Next) -> Option<Aspect> {
    let rides = has.iter().filter_map(|a| match a {
        Ride { limit, next, .. } => Some((*limit, *next)),
        _ => None,
    });
    let (main, distant): (Vec<_>, Vec<_>) = rides
        .map(|(l, n)| (part_of_main(l), part_of_distant(n)))
        .unzip();
    let main = closest_ride(&main, false, limit, Next::Clear)?;
    let distant = closest_ride(&distant, false, Limit::None, next)?;
    match (main, distant) {
        (Ride { limit, .. }, Ride { next, .. }) => Some(Aspect::ride(limit, next)),
        _ => None,
    }
}

impl DistantSignal {
    pub fn commands(&self, system: Signalling) -> Vec<(Aspect, Command)> {
        let all = self.commands.iter().filter(|p| system.announces(*p.0));
        all.map(|(a, c)| (*a, c.clone())).collect()
    }

    /// What it shows when the main signal announces this.
    pub fn aspect(&self, system: Signalling, next: Next) -> Aspect {
        let next = system.fit_distant(self.repeats, next);
        let wanted = Ride {
            repeated: self.repeats,
            limit: Limit::None,
            next,
        };
        if self.commands.is_empty() || self.commands.contains_key(&wanted) {
            return wanted;
        }
        let has: Vec<Aspect> = self.commands(system).iter().map(|p| p.0).collect();
        closest_ride(&has, self.repeats, Limit::None, next).unwrap_or(wanted)
    }

    /// Can it show such an aspect at all?
    pub fn allows(&self, aspect: Aspect) -> bool {
        matches!(aspect, Ride { repeated, limit: Limit::None, .. } if repeated == self.repeats)
    }

    /// Name of its aspect for the user.
    pub fn name_of(&self, system: Signalling, aspect: Aspect) -> String {
        let Ride { next, .. } = aspect else {
            return aspect.name(false);
        };
        if self.repeats && system == Signalling::Austrian && matches!(next, Next::To(_)) {
            let name = pick(
                "repeated expect a lower speed",
                "opakované očekávej nižší rychlost",
                "geringere Geschwindigkeit erwarten wiederholt",
            );
            return name.into();
        }
        with_code(aspect.name(false), system.next_code(self.repeats, next))
    }
}

#[cfg(test)]
mod tests {
    use super::Signalling::{Czech, Hl, Hv};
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
        meaning(&n.all_commands(system), &heard(&[output]), asked)
    }

    fn heard(outputs: &[Output]) -> Heard {
        let mut heard = Heard::default();
        outputs.iter().for_each(|&o| heard.hear(o));
        heard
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
            (Stop, stop),
            (Aspect::CLEAR, clear),
            (Aspect::CAUTION, slow.clone()),
            (Shunting, one.clone()),
        ];
        let heard = |a, b: Option<bool>| {
            let outputs: Vec<Output> = b.map(|b| (2, b)).into_iter().chain([(1, a)]).collect();
            meaning(&all, &heard(&outputs), None)
        };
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
            ("30_clear", next(30)),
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
        // article 760 of D1
        let slow = distant("", false).aspect(Czech, a("30_clear").announced());
        assert_eq!(slow, a("expect_40"));
        assert!(!distant("", false).allows(a("40_caution")));
        assert!(!distant("", false).allows(a("repeat_caution")));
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

    /// A main and a distant signal on one mast have commands of their own.
    #[test]
    fn two_signals_on_one_mast() {
        let mut n = signal("clear 40_clear caution 80_clear call_on");
        // without the distant one it says nothing about the next signal
        for (wanted, shown) in [
            ("caution", "clear"),
            ("60_expect_40", "40_clear"),
            ("100_clear", "80_clear"),
            ("call_on", "call_on"),
            ("stop", "stop"),
        ] {
            assert_eq!(n.closest(Hv, a(wanted)), a(shown), "{wanted}");
        }
        assert_eq!(n.name_of(Hv, a("40_clear")), "speed 40 (Hp 2)");
        n.announces = true;
        // the distant one has no address: it changes on the plan only
        assert_eq!(n.closest(Hv, a("60_expect_50")), a("40_expect_50"));
        let command = |n: &Signal, id| n.command(Hv, a(id)).map(|c| c.outputs().to_vec());
        assert_eq!(command(&n, "40_expect_50"), Some(vec![(102, true)]));

        n.distant_commands = [("clear", true), ("caution", false)]
            .map(|(id, p)| (a(id), (200, p).into()))
            .into();
        for (wanted, shown, outputs) in [
            ("clear", "clear", vec![(101, true), (200, true)]),
            ("40_caution", "40_caution", vec![(102, true), (200, false)]),
            (
                "60_expect_40",
                "40_caution",
                vec![(102, true), (200, false)],
            ),
            ("call_on", "call_on", vec![(105, true)]),
            ("stop", "stop", vec![(100, true)]),
        ] {
            assert_eq!(n.closest(Hv, a(wanted)), a(shown), "{wanted}");
            assert_eq!(command(&n, shown), Some(outputs), "{shown}");
        }
        assert_eq!(command(&n, "60_expect_40"), None);
        assert_eq!(
            n.name_of(Hv, a("40_caution")),
            "speed 40 and caution (Hp 2, Vr 0)"
        );

        // the outputs of the main signal stay where they were, only the last one counts
        let all = n.all_commands(Hv);
        let mut outputs = vec![];
        for (output, shown) in [
            ((102, true), None),
            ((200, false), Some("40_caution")),
            ((101, true), Some("caution")),
            ((200, true), Some("clear")),
            ((100, true), Some("stop")),
            ((200, false), Some("stop")),
            ((102, true), Some("40_caution")),
        ] {
            outputs.push(output);
            let shown = shown.map(a);
            assert_eq!(meaning(&all, &heard(&outputs), None), shown, "{outputs:?}");
        }
    }

    #[test]
    fn codes_of_other_systems() {
        use Signalling::{Csd1954, Ks, Polish};
        let n = |announces| Signal {
            announces,
            ..Signal::default()
        };
        for (system, id, name) in [
            (Czech, "60_caution", "speed 60 and caution"),
            (Hl, "60_caution", "speed 60 and caution (Hl 12b)"),
            (Hl, "stop", "stop (Hp 0)"),
            (
                Ks,
                "80_expect_60",
                "speed 80 and expect 60 (Ks 1, Zs 3v, Zs 3)",
            ),
            (
                Hv,
                "80_expect_60",
                "speed 80 and expect 60 (Hp 1, Zs 3, Vr 2, Zs 3v)",
            ),
            (Polish, "60_expect_40", "speed 60 and expect 40 (S12a)"),
            (
                Csd1954,
                "40_caution",
                "speed 40 and caution (entry over a diverging switch)",
            ),
        ] {
            assert_eq!(n(true).name_of(system, a(id)), name);
        }
        let shunting = Signal {
            shunting: true,
            ..Signal::default()
        };
        assert_eq!(shunting.name_of(Polish, Stop), "shunting forbidden (Ms1)");
        let d = |repeats| DistantSignal {
            repeats,
            ..DistantSignal::default()
        };
        assert_eq!(d(false).name_of(Polish, Aspect::CAUTION), "caution (Os1)");
        assert_eq!(
            d(true).name_of(Polish, a("repeat_expect_100")),
            "repeated expect 100 (Sp3)"
        );
    }
}
