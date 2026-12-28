//! What signals show, by the commands that have passed the command station. A decoder may put
//! an aspect together from the positions of several addresses, and these come one after another:
//! the positions on the way often mean another aspect, which the signal never shows. So such
//! a signal counts only when it has all of them, otherwise the signals before it would blink.

use super::*;
use crate::signals::{Command, Output};

/// Somebody else changes an address after another in a shorter time than this.
const SETTLED: Duration = Duration::from_millis(500);

/// A signal as the owner of outputs.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub(super) enum Lamps {
    Main(usize),
    Distant(usize),
}

impl Controller {
    /// Aspects of a signal with their commands.
    fn commands_of(&self, lamps: Lamps) -> Vec<(Aspect, &Command)> {
        let system = self.plan.signal_system;
        match lamps {
            Lamps::Main(i) => self.plan.signals[i].all_commands(system).collect(),
            Lamps::Distant(i) => self.plan.distant_signals[i].commands(system).collect(),
        }
    }

    pub(super) fn asked_of(&self, lamps: Lamps) -> Option<Aspect> {
        match lamps {
            Lamps::Main(i) => self.asked_aspects.get(&i).copied(),
            Lamps::Distant(i) => self.asked_distant.get(&i).copied(),
        }
    }

    fn all_lamps(&self) -> impl Iterator<Item = Lamps> {
        let main = (0..self.plan.signals.len()).map(Lamps::Main);
        main.chain((0..self.plan.distant_signals.len()).map(Lamps::Distant))
    }

    fn set_shown(&mut self, lamps: Lamps, aspect: Option<Aspect>) {
        let (all, i) = match lamps {
            Lamps::Main(i) => (&mut self.aspects, i),
            Lamps::Distant(i) => (&mut self.distant_aspects, i),
        };
        match aspect {
            Some(a) => all.insert(i, a),
            None => all.remove(&i),
        };
    }

    pub(super) fn output_heard(&mut self, now: Instant, output: Output) {
        self.outputs.insert(output.0, output.1);
        for lamps in self.all_lamps() {
            let all = self.commands_of(lamps);
            if !all.iter().any(|(_, c)| c.has_address(output.0)) {
                continue;
            }
            let asked = self.asked_of(lamps);
            let several = all.iter().any(|(_, c)| c.outputs().len() > 1);
            let aspect = signals::meaning(&all, &self.outputs, output, asked);
            match aspect {
                Some(a) if !several || asked == Some(a) => {
                    self.unsettled.remove(&lamps);
                    self.set_shown(lamps, Some(a));
                }
                _ if several => drop(self.unsettled.insert(lamps, (now, output))),
                _ => (),
            }
        }
    }

    /// Signals with positions that nobody here has asked for, for example from another throttle.
    pub(super) fn settle_aspects(&mut self, now: Instant) {
        for (lamps, (since, output)) in std::mem::take(&mut self.unsettled) {
            let all = self.commands_of(lamps);
            let mut outputs = all.iter().flat_map(|(_, c)| c.outputs());
            if outputs.any(|&(a, p)| self.command_waits(a, p)) {
                // our own command is still on its way
                self.unsettled.insert(lamps, (now, output));
            } else if now.saturating_duration_since(since) < SETTLED {
                self.unsettled.insert(lamps, (since, output));
            } else {
                let asked = self.asked_of(lamps);
                let aspect = signals::meaning(&all, &self.outputs, output, asked);
                // a combination without a meaning: nobody knows what the decoder does with it
                self.set_shown(lamps, aspect);
            }
        }
    }

    /// Sends the command for an aspect, all its addresses one after another.
    pub(super) fn send_aspect(&mut self, now: Instant, command: &Command) {
        for &(address, position) in command.outputs() {
            self.set_switch(now, address, position);
        }
    }

    /// Which signal such a command belongs to, and the aspect if it is known. With several
    /// addresses one of them alone says little, so only the aspect asked for counts.
    pub(super) fn owner_of(&self, output: Output) -> Option<(Lamps, Option<Aspect>)> {
        self.all_lamps().find_map(|lamps| {
            let all = self.commands_of(lamps);
            let asked = self.asked_of(lamps);
            let mut fits = all.iter().filter(|(_, c)| c.outputs().contains(&output));
            let own = fits.clone().find(|(a, _)| asked == Some(*a));
            let alone = own.or_else(|| fits.clone().find(|(_, c)| c.outputs().len() == 1));
            match alone {
                Some((a, _)) => Some((lamps, Some(*a))),
                None => fits.next().map(|_| (lamps, None)),
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::super::tests::{emptied, Bench};
    use super::*;
    use crate::plan::{DistantSignal, Plan};

    /// Three addresses as in ARD-SCOM-MX, the first one is the lowest bit.
    fn combination(first: u16, number: u16) -> Command {
        let bit = |i: u16| (first + i, number >> i & 1 == 1);
        Command::new((0..3).map(bit).collect()).unwrap()
    }

    const ASPECTS: [&str; 7] = [
        "clear",
        "caution",
        "expect_40",
        "40_clear",
        "40_caution",
        "40_expect_40",
        "call_on",
    ];

    /// Entry and departure signals with such decoders and a distant signal with two addresses.
    fn bench() -> (Bench, [usize; 2]) {
        let mut plan = Plan::test();
        let find = |name: &str| plan.signals.iter().position(|n| n.name == name).unwrap();
        let both = [find("Sig-3-F"), find("Sig-2-H")];
        for (i, first) in both.into_iter().zip([1100, 1200]) {
            let all = (1..).zip(ASPECTS);
            plan.signals[i].stop = Some(combination(first, 0));
            plan.signals[i].proceed = all
                .map(|(k, id)| (Aspect::from_id(id).unwrap(), combination(first, k)))
                .collect();
        }
        let n = &plan.signals[both[0]];
        let distant = DistantSignal {
            x: n.x + if n.left { 10.0 } else { -10.0 },
            y: n.y,
            left: n.left,
            commands: [("caution", false), ("clear", true)]
                .map(|(id, p)| {
                    let command = Command::new(vec![(1300, p), (1301, p)]).unwrap();
                    (Aspect::from_id(id).unwrap(), command)
                })
                .into(),
            ..DistantSignal::default()
        };
        plan.distant_signals = vec![distant];
        assert_eq!(Plan::from_json(&plan.json()), Ok(plan.clone()));
        let mut z = Bench::on(plan, None);
        z.settle();
        (emptied(z), both)
    }

    fn sent(z: &Bench, first: u16) -> Vec<(u16, bool)> {
        let all = z.sent.iter().filter_map(|b| match decode(b) {
            Ok(Message::Switch {
                address,
                straight,
                active: true,
            }) => Some((address, straight)),
            _ => None,
        });
        all.filter(|c| (first..first + 3).contains(&c.0)).collect()
    }

    #[test]
    fn aspects_from_several_addresses() {
        let (mut z, [entry, departure]) = bench();
        for i in [entry, departure] {
            assert_eq!(z.r.aspects[&i], Aspect::Stop);
        }
        z.sent.clear();
        z.ready("Sig-3-F", 5);
        assert_eq!(z.aspect("Sig-3-F"), "caution");
        let caution = [(1100, false), (1101, true), (1102, false)];
        assert!(sent(&z, 1100).ends_with(&caution));
        z.run(1.0);
        let shown = |z: &Bench| z.r.distant_aspects[&0].id();
        assert_eq!(shown(&z), "clear");

        z.sent.clear();
        z.ready("Sig-2-H", 23);
        z.run(1.0);
        assert_eq!(z.aspect("Sig-2-H"), "40_clear");
        let slow = [(1200, false), (1201, false), (1202, true)];
        assert!(sent(&z, 1200).ends_with(&slow));
        // the positions on the way never reach the signal before it: one command only
        assert_eq!(z.aspect("Sig-3-F"), "expect_40");
        assert_eq!(sent(&z, 1100), [(1100, true), (1101, true), (1102, false)]);
        // and it stays so
        z.sent.clear();
        z.run(3.0);
        assert_eq!(sent(&z, 1100), []);
        assert_eq!(sent(&z, 1300), []);
        assert!(z.r.unsettled.is_empty());
    }

    #[test]
    fn positions_from_another_throttle() {
        let (mut z, [entry, _]) = bench();
        let heard = |z: &mut Bench, address: u16, straight: bool| {
            let b = z.r.switch_command(address, straight, true);
            z.receive(&b);
        };
        // 0 -> 3, on the way it is 1 = clear
        heard(&mut z, 1100, true);
        assert_eq!(z.r.aspects[&entry], Aspect::Stop);
        z.run(0.2);
        heard(&mut z, 1101, true);
        assert_eq!(z.r.aspects[&entry], Aspect::Stop);
        z.run(1.0);
        assert_eq!(z.r.aspects[&entry].id(), "expect_40");
        assert_eq!(z.r.distant_aspects[&0].id(), "clear");
        // a combination without a meaning is not known, so the one before warns
        z.r.plan.signals[entry].proceed.remove(&Aspect::CLEAR);
        heard(&mut z, 1101, false);
        z.run(1.0);
        assert_eq!(z.r.aspects.get(&entry), None);
        assert_eq!(z.r.distant_aspects[&0].id(), "caution");
    }

    /// Stop overtakes nothing in the queue here, but it must be the last word.
    #[test]
    fn stop_right_after_another_aspect() {
        let (mut z, [entry, _]) = bench();
        z.command(&format!("signal {entry} 40_expect_40 1"))
            .unwrap();
        z.command(&format!("signal {entry} 0")).unwrap();
        z.run(1.0);
        assert_eq!(z.r.aspects[&entry], Aspect::Stop);
        let all = sent(&z, 1100);
        for address in 1100..1103 {
            let last = all.iter().rfind(|c| c.0 == address);
            assert_eq!(last, Some(&(address, false)));
        }
    }

    #[test]
    fn messages_name_the_signal() {
        let (mut z, [entry, _]) = bench();
        let text = |z: &Bench, address, straight| {
            let b = z.r.switch_command(address, straight, true);
            z.r.describe(&b)
        };
        z.command(&format!("signal {entry} caution 1")).unwrap();
        assert_eq!(
            text(&z, 1101, true),
            "signal Sig-3-F: caution, 1101 straight (LT1101)"
        );
        assert_eq!(
            text(&z, 1101, false),
            "signal Sig-3-F: 1101 diverging (LT1101)"
        );
    }
}
