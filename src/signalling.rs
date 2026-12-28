//! Signalling systems and the aspects that they have, each by its rule book:
//!
//! - Czech lights since 1962: D1, chapters II and IV; the Slovak Z1 has the same for 40 to 100;
//! - Czech arms: D1, articles 4253 to 4299;
//! - Czechoslovak lights of 1954 to 1962: D1 of 1954, by descriptions of it;
//! - German Hp and Vr, Ks and Hl: Richtlinie 301, modules 301.0101 and 0201, 0102, 0103;
//! - Austrian: EisbBBV, annex 5;
//! - Polish: Ie-1, by the instruction PKM-03 with the same signals.
//!
//! Routes ask for an aspect by its meaning. [`Signalling::fit`] makes of it the aspect that the
//! system of the plan really has, and only that one is shown and has a command. Commands for
//! aspects of another system stay in the plan, but nothing uses them.

use serde::{Deserialize, Serialize};

use crate::lang::pick;
use crate::signals::{Aspect, Limit, Next, Speed};

use Aspect::*;

/// The signalling system of a plan.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Signalling {
    #[default]
    Czech,
    /// Arms: only 40, and only a stop is announced.
    Mechanical,
    /// Two shields over each other. What follows is not said together with a lower speed.
    Csd1954,
    /// Main and distant signals are apart, also on one mast.
    Hv,
    /// One lamp for the ride and figures for speeds.
    Ks,
    /// Speeds 40, 60 and 100 at the signal. The next one is announced only as 100, or as
    /// "40 (60)", which is one aspect.
    Hl,
    /// Apart as in `Hv`, with an aspect also for 60.
    Austrian,
    /// Speeds as in `Hl`.
    Polish,
}

use Signalling::*;

/// A speed over 60 has the aspect without a limit and a figure, a lower one that for 40 (`Hv`).
const FAST: u16 = 70;

impl Signalling {
    pub const ALL: [Signalling; 8] = [Czech, Mechanical, Csd1954, Hv, Ks, Hl, Austrian, Polish];

    pub fn is_default(&self) -> bool {
        *self == Self::default()
    }

    /// Does a signal repeat the warning when the next one is nearer than the braking distance?
    /// Otherwise the signal before it has to warn already.
    pub fn repeats(self) -> bool {
        matches!(self, Czech | Csd1954)
    }

    /// Does a signal announce the next one by a distant signal of its own on the same mast?
    /// It has commands of its own then, and shines only while the main one permits a ride.
    pub fn in_two_parts(self) -> bool {
        matches!(self, Hv | Austrian)
    }

    fn fit_limit(self, limit: Limit) -> Limit {
        let Limit::To(speed) = limit else {
            return limit;
        };
        let speeds: &[u16] = match self {
            Czech | Hv | Ks | Austrian => return limit,
            Mechanical => &[],
            Csd1954 => &[80, 60],
            Hl | Polish => &[100, 60],
        };
        Limit::To(nearest(speeds, speed))
    }

    /// What a signal of the system can say about the next one.
    pub fn fit_next(self, next: Next) -> Next {
        let Next::To(speed) = next else {
            return next;
        };
        let speeds: &[u16] = match self {
            Hv | Ks | Austrian => return next,
            // article 760 of D1: 30 has no warning of its own
            Czech => return Next::To(speed.min(Speed::USUAL)),
            Mechanical => return Next::Stop,
            Csd1954 => &[80, 60],
            Hl | Polish => &[100],
        };
        Next::To(nearest(speeds, speed))
    }

    /// The same for a distant signal. The Austrian repeating one says only that some speed
    /// follows.
    pub fn fit_distant(self, repeats: bool, next: Next) -> Next {
        match self.fit_next(next) {
            Next::To(_) if self == Austrian && repeats => Next::To(Speed::USUAL),
            next => next,
        }
    }

    /// The aspect of a main signal of this system with the same meaning, or the nearest
    /// stricter one. Only what is slower than its lowest speed gets that one.
    pub fn fit(self, aspect: Aspect) -> Aspect {
        const SLOW: Limit = Limit::To(Speed::USUAL);
        match aspect {
            Ride {
                repeated,
                limit,
                next,
            } => {
                let (limit, next) = match (self.fit_limit(limit), self.fit_next(next)) {
                    (Limit::To(s), next) if self == Csd1954 => match next {
                        Next::Clear if s < Speed::USUAL => (Limit::To(s), next),
                        // "entry over a diverging switch": whatever follows
                        _ => (SLOW, Next::Stop),
                    },
                    both => both,
                };
                let repeated = match self {
                    Czech => repeated,
                    Csd1954 => repeated && next != Next::Clear,
                    _ => false,
                };
                Ride {
                    repeated,
                    limit,
                    next,
                }
            }
            OnSight(_) if self != Czech => OnSight(Limit::None),
            // its arms are only for trains
            Shunting if self == Mechanical => Aspect::ride(SLOW, Next::Stop),
            _ => aspect,
        }
    }

    /// Does a main signal of this system have such an aspect?
    pub fn knows(self, aspect: Aspect) -> bool {
        let has = match aspect {
            TrainAllowed => self == Czech,
            OnSight(_) => !matches!(self, Mechanical | Csd1954 | Polish),
            _ => true,
        };
        has && self.fit(aspect) == aspect
    }

    /// Does a distant signal of this system have it?
    pub fn announces(self, aspect: Aspect) -> bool {
        matches!(aspect, Ride { repeated, limit: Limit::None, next }
            if self.fit_distant(repeated, next) == next)
    }

    /// What the rule book calls an aspect of a main signal, without what `next_code` says.
    /// Some of them have only names.
    pub(crate) fn code(self, aspect: Aspect) -> Option<String> {
        let other = |stop, call_on, on_sight, shunting| match aspect {
            Stop => Some(stop),
            CallOn => Some(call_on),
            OnSight(_) => Some(on_sight),
            Shunting => Some(shunting),
            _ => None,
        };
        let special = match self {
            Hv | Ks => other("Hp 0", "Zs 1", "Zs 7", "Sh 1"),
            Hl => other("Hp 0", "Zs 1", "Zs 7", "Ra 12"),
            Polish => other("S1", "Sz", "", "Ms2"),
            _ => None,
        };
        if let Some(code) = special {
            return Some(code.into());
        }
        let Ride { limit, next, .. } = aspect else {
            return None;
        };
        let speed = match limit {
            Limit::None => 0,
            Limit::To(s) => s.kmh(),
        };
        let row = |all: [[&'static str; 4]; 4]| {
            let of_next = match next {
                Next::Clear => 0,
                Next::To(s) if s.kmh() >= 100 => 1,
                Next::To(_) => 2,
                Next::Stop => 3,
            };
            let of_speed = match speed {
                0 => 0,
                100.. => 1,
                60.. => 2,
                _ => 3,
            };
            Some(all[of_next][of_speed].to_string())
        };
        match self {
            Czech | Mechanical | Austrian => None,
            Csd1954 => match (limit, next) {
                (Limit::None, Next::To(_)) => Some(pick("slow", "pomalu", "langsam")),
                (Limit::None, _) => None,
                (_, Next::Clear) => Some(pick(
                    "passing over a diverging switch",
                    "průjezd odbočkou",
                    "Durchfahrt abzweigend",
                )),
                _ => Some(pick(
                    "entry over a diverging switch",
                    "vjezd odbočkou",
                    "Einfahrt abzweigend",
                )),
            }
            .map(String::from),
            Hv => Some(match speed {
                0 => "Hp 1".into(),
                40 => "Hp 2".into(),
                FAST.. => "Hp 1, Zs 3".into(),
                _ => "Hp 2, Zs 3".into(),
            }),
            Ks => {
                let code = self.next_code(false, next)?;
                Some(if speed == 0 { code } else { code + ", Zs 3" })
            }
            Hl => row([
                ["Hl 1", "Hl 2", "Hl 3b", "Hl 3a"],
                ["Hl 4", "Hl 5", "Hl 6b", "Hl 6a"],
                ["Hl 7", "Hl 8", "Hl 9b", "Hl 9a"],
                ["Hl 10", "Hl 11", "Hl 12b", "Hl 12a"],
            ]),
            Polish => row([
                ["S2", "S6", "S10a", "S10"],
                ["S3", "S7", "S11a", "S11"],
                ["S4", "S8", "S12a", "S12"],
                ["S5", "S9", "S13a", "S13"],
            ]),
        }
    }

    /// The same for a distant signal.
    pub(crate) fn next_code(self, repeats: bool, next: Next) -> Option<String> {
        let code = match (self, next) {
            (Czech | Mechanical | Austrian, _) => return None,
            (Csd1954 | Hl, _) => return self.code(Aspect::ride(Limit::None, next)),
            (Hv, Next::Clear) => "Vr 1",
            (Hv, Next::To(Speed::USUAL)) => "Vr 2",
            (Hv, Next::To(s)) if s.kmh() >= FAST => "Vr 1, Zs 3v",
            (Hv, Next::To(_)) => "Vr 2, Zs 3v",
            (Hv, Next::Stop) => "Vr 0",
            (Ks, Next::Clear) => "Ks 1",
            (Ks, Next::To(_)) => "Ks 1, Zs 3v",
            (Ks, Next::Stop) => "Ks 2",
            (Polish, _) => {
                let number = match next {
                    Next::Stop => 1,
                    Next::Clear => 2,
                    Next::To(s) if s.kmh() >= 100 => 3,
                    Next::To(_) => 4,
                };
                return Some(format!("{}{number}", if repeats { "Sp" } else { "Os" }));
            }
        };
        Some(code.into())
    }

    /// The code of a shunting signal.
    pub(crate) fn shunting_code(self, aspect: Aspect) -> Option<String> {
        match (self, aspect) {
            (Polish, Stop) => Some("Ms1".into()),
            _ => self.code(aspect),
        }
    }
}

/// The highest of the speeds that is not over the given one, otherwise 40.
fn nearest(speeds: &[u16], speed: Speed) -> Speed {
    let fits = speeds.iter().find(|&&v| speed.kmh() >= v);
    fits.and_then(|&v| Speed::new(v)).unwrap_or(Speed::USUAL)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(id: &str) -> Aspect {
        Aspect::from_id(id).unwrap_or_else(|| panic!("{id}"))
    }

    /// Everything a route or the user can ask for.
    fn all() -> Vec<Aspect> {
        let speeds = || (3..=16).map(|t| Speed::new(10 * t).unwrap());
        let mut all = vec![Stop, CallOn, TrainAllowed, Shunting];
        for limit in [Limit::None].into_iter().chain(speeds().map(Limit::To)) {
            all.push(OnSight(limit));
            for next in [Next::Clear, Next::Stop]
                .into_iter()
                .chain(speeds().map(Next::To))
            {
                all.extend([Aspect::ride(limit, next), Aspect::repeated(limit, next)]);
            }
        }
        all
    }

    #[test]
    fn a_fitted_aspect_belongs_to_the_system_and_is_not_faster() {
        for system in Signalling::ALL {
            for wanted in all() {
                let shown = system.fit(wanted);
                assert_eq!(system.fit(shown), shown, "{system:?}: {}", wanted.id());
                let Ride { limit, next, .. } = wanted else {
                    continue;
                };
                let Ride {
                    limit: l, next: n, ..
                } = shown
                else {
                    panic!("{system:?}: {}", wanted.id());
                };
                assert!(system.knows(shown), "{system:?}: {}", shown.id());
                // only 30 can be raised, to the lowest speed of the system
                let lowest = |s: Speed| s.min(Speed::USUAL);
                let limit = match limit {
                    Limit::To(s) if l != limit => Limit::To(lowest(s)),
                    _ => limit,
                };
                let next = match next {
                    Next::To(s) if n != next => Next::To(lowest(s)),
                    _ => next,
                };
                assert!(l >= limit && n >= next, "{system:?}: {}", wanted.id());
            }
        }
    }

    /// Main aspects by the tables in the rule books.
    #[test]
    fn aspects_by_the_rule_books() {
        let next = ["clear", "expect_100", "expect_40", "caution"];
        for (system, limit, codes) in [
            (Hl, "", "Hl 1, Hl 4, Hl 7, Hl 10"),
            (Hl, "100_", "Hl 2, Hl 5, Hl 8, Hl 11"),
            (Hl, "40_", "Hl 3a, Hl 6a, Hl 9a, Hl 12a"),
            (Hl, "60_", "Hl 3b, Hl 6b, Hl 9b, Hl 12b"),
            (Polish, "", "S2, S3, S4, S5"),
            (Polish, "100_", "S6, S7, S8, S9"),
            (Polish, "40_", "S10, S11, S12, S13"),
            (Polish, "60_", "S10a, S11a, S12a, S13a"),
        ] {
            for (next, code) in next.iter().zip(codes.split(", ")) {
                let aspect = a(&format!("{limit}{next}"));
                assert!(system.knows(aspect), "{code}");
                assert_eq!(system.code(aspect).as_deref(), Some(code));
            }
        }
        for (system, id, code) in [
            (Hv, "clear", "Hp 1"),
            (Hv, "40_clear", "Hp 2"),
            (Hv, "60_clear", "Hp 2, Zs 3"),
            (Hv, "70_clear", "Hp 1, Zs 3"),
            (Ks, "clear", "Ks 1"),
            (Ks, "expect_60", "Ks 1, Zs 3v"),
            (Ks, "40_caution", "Ks 2, Zs 3"),
            (Csd1954, "expect_60", "slow"),
            (Csd1954, "60_clear", "passing over a diverging switch"),
        ] {
            assert!(system.knows(a(id)));
            assert_eq!(system.code(a(id)).as_deref(), Some(code));
        }
        let next = |v| Speed::new(v).map_or(Next::Stop, Next::To);
        assert_eq!(Hv.next_code(false, Next::Clear).as_deref(), Some("Vr 1"));
        assert_eq!(Hv.next_code(false, next(40)).as_deref(), Some("Vr 2"));
        assert_eq!(
            Hv.next_code(false, next(80)).as_deref(),
            Some("Vr 1, Zs 3v")
        );
        assert_eq!(Hv.next_code(false, Next::Stop).as_deref(), Some("Vr 0"));
    }

    #[test]
    fn meanings_in_other_systems() {
        for (system, wanted, shown) in [
            // one red and white arm, a yellow one for a stop, two for 40
            (Mechanical, "60_expect_40", "40_caution"),
            (Mechanical, "expect_80", "caution"),
            (Mechanical, "100_clear", "40_clear"),
            (Mechanical, "shunting", "40_caution"),
            (Csd1954, "expect_100", "expect_80"),
            (Csd1954, "100_clear", "80_clear"),
            (Csd1954, "60_expect_60", "40_caution"),
            (Csd1954, "40_clear", "40_caution"),
            (Csd1954, "40_repeat_expect_60", "40_repeat_caution"),
            (Csd1954, "repeat_expect_50", "repeat_expect_40"),
            (Hv, "50_expect_120", "50_expect_120"),
            (Ks, "120_repeat_caution", "120_caution"),
            (Ks, "40_on_sight", "on_sight"),
            (Austrian, "60_expect_80", "60_expect_80"),
            (Polish, "80_expect_60", "60_expect_40"),
        ] {
            assert_eq!(system.fit(a(wanted)), a(shown), "{system:?}: {wanted}");
        }
        for (system, unknown) in [
            (Hl, "expect_60"),
            (Hl, "80_clear"),
            (Hl, "repeat_caution"),
            (Hl, "train_allowed"),
            (Hl, "40_on_sight"),
            (Czech, "expect_30"),
            (Mechanical, "shunting"),
            (Mechanical, "on_sight"),
            (Csd1954, "on_sight"),
            (Polish, "on_sight"),
        ] {
            assert!(!system.knows(a(unknown)), "{system:?}: {unknown}");
        }
        // the Austrian repeating signal has one aspect for all speeds
        assert!(Austrian.announces(a("expect_60")));
        assert!(!Austrian.announces(a("repeat_expect_60")));
        let next = Austrian.fit_distant(true, Next::To(Speed::new(60).unwrap()));
        assert_eq!(next, Next::To(Speed::USUAL));
    }

    /// The panel has its own table of the codes, it must say the same.
    #[test]
    fn the_panel_knows_the_same_codes() {
        let page = include_str!("web/signals.js");
        for system in [Hl, Polish] {
            for next in ["clear", "expect_100", "expect_40", "caution"] {
                let codes = ["", "100_", "60_", "40_"]
                    .map(|limit| system.code(a(&format!("{limit}{next}"))).unwrap());
                let row = format!("{next}:[{}]", codes.map(|c| format!("{c:?}")).join(", "));
                assert!(page.contains(&row), "{row}");
            }
        }
        for system in Signalling::ALL {
            let id = serde_json::to_string(&system).unwrap();
            let row = format!("  {}:{{name:say(", id.trim_matches('"'));
            assert!(page.contains(&row), "{row}");
        }
    }
}
