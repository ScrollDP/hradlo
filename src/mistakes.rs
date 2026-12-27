//! What keeps trains from riding on a drawn plan: tracks that do not meet, switches without a
//! track, missing numbers. The editor lists it before the plan is saved and repairs a part of it.

use std::collections::BTreeSet;

use serde::Serialize;

use crate::lang::pick;
use crate::plan::{Plan, SwitchSymbol};
use crate::routes::{Point, Tracks};
use crate::tr;

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Mistake {
    pub text: String,
    /// Where it is on the plan.
    pub at: Option<Point>,
    /// List of the plan and the index of what has to be changed.
    pub item: Option<(&'static str, usize)>,
    /// What the editor can do about it after one click.
    pub repair: Option<Repair>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Repair {
    /// Turn this symbol of the switch as the tracks under it lead.
    Turn(usize, SwitchSymbol),
    /// Put a new switch there.
    AddSwitch(SwitchSymbol),
    /// The track ends there on purpose.
    DeadEnd,
}

/// All mistakes of the plan, those that are only not filled in yet at the end.
pub fn mistakes(plan: &Plan) -> Vec<Mistake> {
    let tracks = Tracks::new(plan);
    let mut found = tracks.problems.clone();
    if tracks.is_empty() {
        return found;
    }
    let track = |i: usize, text: String| Mistake {
        text,
        at: Some(middle(&plan.sections[i].lines)),
        item: Some(("sections", i)),
        repair: None,
    };
    for i in 0..plan.sections.len() {
        if let Some(other) = apart(plan, &tracks, i) {
            let sensor = plan.sections[i].sensor.unwrap_or_default();
            let mut text = tr!(
                "two separate tracks have the same sensor {sensor}, Hradlo takes them for one",
                "dvě oddělené koleje mají stejný snímač {sensor}, Hradlo je bere jako jednu",
                "zwei getrennte Gleise haben denselben Melder {sensor}, Hradlo hält sie für eines"
            );
            let names = [other, i].map(|s| plan.sections[s].name.as_str());
            if names.iter().all(|n| !n.is_empty()) {
                text += &format!(" ({})", names.join(", "));
            }
            found.push(track(i, text));
        }
    }
    let at_table = |p: &Point| {
        let away = |t: &crate::turntables::Turntable| (p[0] - t.x).hypot(p[1] - t.y) - t.radius;
        plan.turntables.iter().any(|t| away(t).abs() <= 6.0)
    };
    let mut ends = tracks.loose_ends(plan);
    // a line drawn in two places goes on from one edge of the plan to the other
    ends.retain(|e| !at_table(&e.1) && tracks.pieces(plan, e.0).len() < 2);
    for (i, u) in plan.sections.iter().enumerate() {
        let name = name(plan, i);
        let known = || tracks.lacks_switch(i) || u.lines.iter().flatten().any(at_table);
        if !tracks.is_joined(i) && !known() {
            found.push(track(
                i,
                tr!(
                    "{name} is not connected to any other track",
                    "{name} není spojená s žádnou další kolejí",
                    "{name} ist mit keinem anderen Gleis verbunden"
                ),
            ));
        } else if let Some(end) = ends.iter().find(|e| e.0 == i) {
            found.push(Mistake {
                at: Some(end.1),
                repair: Some(Repair::DeadEnd),
                ..track(
                    i,
                    tr!(
                        "{name} has an end that is not connected to anything",
                        "{name} má konec, který na nic nenavazuje",
                        "{name} hat ein Ende, das mit nichts verbunden ist"
                    ),
                )
            });
        }
    }
    for (i, u) in plan.sections.iter().enumerate() {
        if u.sensor.is_none() {
            let name = name(plan, i);
            found.push(track(
                i,
                tr!(
                    "{name} has no sensor number",
                    "{name} nemá číslo snímače",
                    "{name} hat keine Meldernummer"
                ),
            ));
        }
    }
    found
}

fn name(plan: &Plan, section: usize) -> String {
    let u = &plan.sections[section];
    match (u.name.as_str(), u.sensor) {
        ("", Some(s)) => tr!(
            "a track with sensor {s}",
            "kolej se snímačem {s}",
            "ein Gleis mit Melder {s}"
        ),
        ("", None) => pick("a track", "kolej", "ein Gleis").into(),
        (name, _) => name.into(),
    }
}

/// An earlier section with the same sensor, when no track of that sensor joins them. Those that
/// touch each other are one section, which is fine.
fn apart(plan: &Plan, tracks: &Tracks, section: usize) -> Option<usize> {
    let first = tracks.section(section).filter(|&f| f < section)?;
    let same = |s: &usize| tracks.section(*s) == Some(first);
    let before: Vec<usize> = (first..section).filter(same).collect();
    let pieces = |s: usize| tracks.pieces(plan, s);
    let known: BTreeSet<usize> = before.iter().flat_map(|&s| pieces(s)).collect();
    let own = pieces(section);
    (!own.is_empty() && own.is_disjoint(&known)).then_some(first)
}

/// Middle of the longest straight piece.
fn middle(lines: &[Vec<Point>]) -> Point {
    let long = |w: &&[Point]| (w[0][0] - w[1][0]).hypot(w[0][1] - w[1][1]);
    let all = lines.iter().flat_map(|l| l.windows(2));
    let longest = all.max_by(|a, b| long(a).total_cmp(&long(b)));
    longest.map_or([0.0, 0.0], |w| {
        [(w[0][0] + w[1][0]) / 2.0, (w[0][1] + w[1][1]) / 2.0]
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::plan::{Section, Switch};

    fn track(sensor: Option<u16>, line: &[Point]) -> Section {
        Section {
            sensor,
            name: String::new(),
            lines: vec![line.to_vec()],
            dead_end: false,
            slow: false,
            length: None,
            free_delay: 0.0,
        }
    }

    /// A station with two tracks, closed by a buffer stop on both sides.
    fn station() -> Plan {
        let symbol = |x: f64, right: bool| SwitchSymbol {
            x,
            y: 100.0,
            right,
            down: true,
            slanted: false,
        };
        let switch = |address: u16, x: f64, right: bool| Switch {
            address,
            name: format!("{address}"),
            symbols: vec![symbol(x, right)],
            ..Switch::default()
        };
        let mut p = Plan {
            sections: vec![
                track(Some(1), &[[0.0, 100.0], [140.0, 100.0]]),
                track(Some(2), &[[140.0, 100.0], [360.0, 100.0]]),
                track(
                    Some(3),
                    &[
                        [100.0, 100.0],
                        [120.0, 140.0],
                        [380.0, 140.0],
                        [400.0, 100.0],
                    ],
                ),
                track(Some(4), &[[360.0, 100.0], [500.0, 100.0]]),
            ],
            switches: vec![switch(1, 100.0, true), switch(2, 400.0, false)],
            by_sections: true,
            ..Plan::default()
        };
        p.sections[0].dead_end = true;
        p.sections[3].dead_end = true;
        p
    }

    fn texts(p: &Plan) -> Vec<String> {
        let found = mistakes(&p.clone().with_track_ends());
        found.into_iter().map(|m| m.text).collect()
    }

    #[test]
    fn finished_plans_have_none() {
        for p in [station(), Plan::test(), crate::profiles::example()] {
            assert_eq!(texts(&p), Vec::<String>::new());
        }
        assert_eq!(texts(&Plan::default()), Vec::<String>::new());
    }

    /// The editor divides a track where a switch is put on it. While both parts have the same
    /// sensor, trains must go exactly as before.
    #[test]
    fn divided_track_is_one_section() {
        let ways = |p: &Plan| {
            let p = p.clone().with_track_ends();
            let sensor = |i: usize| p.sections[i].sensor;
            let routes = Tracks::new(&p).routes;
            let ends = routes.iter().map(|r| (sensor(r.start), sensor(r.target)));
            ends.collect::<BTreeSet<_>>()
        };
        let whole = station();
        let mut p = station();
        p.sections[0].lines = vec![vec![[0.0, 100.0], [100.0, 100.0]]];
        let mut rest = track(Some(1), &[[100.0, 100.0], [140.0, 100.0]]);
        p.sections.push(rest.clone());
        assert_eq!(texts(&p), Vec::<String>::new());
        assert!(!ways(&whole).is_empty());
        assert_eq!(ways(&p), ways(&whole));
        // with a sensor of its own it is another section
        rest.sensor = Some(5);
        p.sections[4] = rest;
        assert_eq!(texts(&p), Vec::<String>::new());
        assert!(ways(&p).contains(&(Some(5), Some(2))));
    }

    /// What people do wrong when they draw their first plan.
    #[test]
    fn beginner() {
        let only = |p: &Plan, text: &str| {
            let found = mistakes(&p.clone().with_track_ends());
            assert_eq!(found.len(), 1, "{text}: {found:#?}");
            assert!(found[0].text.contains(text), "{:?}", found[0]);
            assert!(found[0].at.is_some());
            found[0].clone()
        };
        // both tracks of the station have the number of the station
        let mut p = station();
        p.sections[2].sensor = Some(2);
        assert_eq!(only(&p, "the same sensor 2").item, Some(("sections", 2)));
        // two pieces of one line may share it
        let mut p = station();
        p.sections[3].lines = vec![vec![[360.0, 100.0], [450.0, 100.0]]];
        p.sections[3].dead_end = false;
        p.sections
            .push(track(Some(4), &[[450.0, 100.0], [500.0, 100.0]]));
        p.sections[4].dead_end = true;
        assert_eq!(texts(&p), Vec::<String>::new());

        let mut p = station();
        p.sections[1].sensor = None;
        only(&p, "has no sensor number");

        let mut p = station();
        p.sections[3].dead_end = false;
        let found = only(&p, "is not connected to anything");
        assert_eq!(
            (found.at, found.repair),
            (Some([500.0, 100.0]), Some(Repair::DeadEnd))
        );

        let mut p = station();
        p.sections
            .push(track(Some(9), &[[0.0, 300.0], [200.0, 300.0]]));
        assert_eq!(
            only(&p, "not connected to any other").item,
            Some(("sections", 4))
        );

        // the second track ends in the middle of the first one, and nobody has added a switch
        let mut p = station();
        let gone = p.switches.remove(1);
        let found = only(&p, "but there is no switch");
        assert_eq!(
            found.repair,
            Some(Repair::AddSwitch(gone.symbols[0].clone()))
        );

        let mut p = station();
        let right = p.switches[0].symbols[0].clone();
        for (to_right, down) in [(true, false), (false, true), (false, false)] {
            let m = &mut p.switches[0].symbols[0];
            (m.right, m.down) = (to_right, down);
            let found = only(&p, "is turned otherwise");
            assert_eq!(found.repair, Some(Repair::Turn(0, right.clone())));
        }

        // a switch with nothing at its branch
        let mut p = station();
        p.sections[1].lines[0].push([360.0, 100.0]);
        let mut extra = p.switches[0].clone();
        (extra.address, extra.symbols[0].x) = (3, 250.0);
        p.switches.push(extra);
        assert_eq!(
            only(&p, "does not have a track at every leg").at,
            Some([260.0, 120.0])
        );
    }
}
