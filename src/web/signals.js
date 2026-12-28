"use strict";
// Aspects of signals: names, lamps as on the real ones, and the commands for them in the editor;
// distant signals on the plan. The names of aspects are those of `Aspect::id` in signals.rs:
// a speed, "repeat" when the next signal is near, and what to expect there.

/// Signalling systems, as `Signalling` in signals.rs. `limit` and `expect` make of a speed the one
/// that the system can show; what is missing here is as in the Czech one.
const SIGNALLING = {
  czech:{name:say("ČSD and SŽ, since 1962", "ČSD a SŽ, od roku 1962", "ČSD und SŽ, seit 1962"), speeds:null, limit:v => v, expect:v => Math.max(v, 40)},
  hl:{name:say("DR, Hl signals", "DR, návěstidla Hl", "DR, Hl-Signale"), speeds:[100, 60, 40], limit:v => v >= 100 ? 100 : v >= 60 ? 60 : 40, expect:v => v >= 100 ? 100 : 40,
    codes:{stop:"Hp 0", call_on:"Zs 1", on_sight:"Zs 7", shunting:"Ra 12",
      clear:["Hl 1", "Hl 2", "Hl 3b", "Hl 3a"], expect_100:["Hl 4", "Hl 5", "Hl 6b", "Hl 6a"], expect_40:["Hl 7", "Hl 8", "Hl 9b", "Hl 9a"], caution:["Hl 10", "Hl 11", "Hl 12b", "Hl 12a"]}}};
const signallingOf = p => SIGNALLING[p && p.signal_system || "czech"];
/// The one that counts now, also while the plan is being edited
const signalling = () => signallingOf(editor ? editor.p : plan);

const SPEEDS = Array.from({length:14}, (_, i) => 160 - 10 * i), USUAL_SPEED = 40;
const OTHER_ASPECTS = {
  stop:say("Stop", "Stůj", "Halt"),
  on_sight:say("Ride on sight", "Jízda podle rozhledových poměrů", "Fahrt auf Sicht"),
  call_on:say("Call-on", "Přivolávací návěst", "Ersatzsignal"),
  train_allowed:say("Train ride permitted", "Jízda vlaku dovolena", "Zugfahrt erlaubt"),
  shunting:say("Shunting permitted", "Posun dovolen", "Rangieren erlaubt")};

/// Parts of an aspect: the speed from this signal (0 = none), is a warning repeated, the speed to
/// expect, and the rest of the name
function aspectParts(id) {
  const [, limit, rest] = /^(?:(\d+)_)?(.*)$/.exec(id), repeats = rest.startsWith("repeat_"), next = repeats ? rest.slice(7) : rest;
  return {limit:+limit || 0, repeats, next, expect:next.startsWith("expect_") ? +next.slice(7) : 0};
}
const allows = aspect => aspect !== undefined && aspect !== "stop";
/// What the rule book calls the aspect
function aspectCode(id) {
  const {codes, speeds} = signalling(), {limit, next} = aspectParts(id), code = codes && codes[next];
  return Array.isArray(code) ? code[limit ? 1 + speeds.indexOf(limit) : 0] : code;
}
/// `short` = without the speed, where that has been said already
function aspectName(n, id, short) {
  if (id === undefined) return say("Unknown aspect", "Neznámá návěst", "Unbekannter Signalbegriff");
  const code = aspectCode(id);
  return aspectMeaning(n, id, short) + (code ? ` (${code.replace(" ", "\u00a0")})` : "");
}
function aspectMeaning(n, id, short) {
  if (id === "stop" && n.shunting) return say("Shunting forbidden", "Posun zakázán", "Rangieren verboten");
  const {limit, repeats, next, expect:v} = aspectParts(id), expect = v === 40 && signalling().codes ? say("40 or 60", "40 nebo 60", "40 oder 60") : v;
  const name = OTHER_ASPECTS[next] ? OTHER_ASPECTS[next]
    : next === "clear" ? repeats ? say("Repeated clear", "Opakované volno", "Fahrt wiederholt") : say("Clear", "Volno", "Fahrt")
    : next === "caution" ? repeats ? say("Repeated caution", "Opakovaná výstraha", "Halt erwarten wiederholt") : say("Caution", "Výstraha", "Halt erwarten")
    : repeats ? say(`Repeated expect ${expect}`, `Opakované očekávej ${expect}`, `${expect} erwarten wiederholt`) : say(`Expect ${expect}`, `Očekávej ${expect}`, `${expect} erwarten`);
  return limit && !short ? say(`Speed ${limit} and ${inside(name)}`, `Rychlost ${limit} a ${inside(name)}`, `Geschwindigkeit ${limit} und ${name}`) : name;
}
/// Has the system such an aspect? Commands for the others stay in the plan until the user returns to their system.
function hasAspect(p, id) {
  const system = signallingOf(p), {limit, repeats, next, expect} = aspectParts(id);
  if (!system.codes) return true;
  return OTHER_ASPECTS[id] ? id in system.codes : next in system.codes && !OTHER_ASPECTS[next] && !(repeats && limit) && (!limit || system.limit(limit) === limit) && (!expect || system.expect(expect) === expect);
}
/// Speeds that signals of the plan can say: those of its switches, and those with a command
const speedsOf = (p, commands) => {
  const system = signallingOf(p), said = Object.keys(commands).filter(id => hasAspect(p, id)).flatMap(id => { const {limit, expect} = aspectParts(id); return [limit, expect]; });
  const used = new Set([USUAL_SPEED, ...p.switches.map(v => system.limit(v.speed || USUAL_SPEED)), ...said]);
  return SPEEDS.filter(v => used.has(v));
};
/// Speeds to expect at the next signal
const expected = (p, speeds) => [...new Set(speeds.map(signallingOf(p).expect))].map(v => `expect_${v}`);
/// Aspects a signal may need on this plan, in the order for lists. The rule book has no repeated
/// warning for speeds over 40, and 30 is announced as 40.
function aspectsOf(p, n) {
  if (n.shunting) return ["stop", "shunting"];
  const commands = n.proceed, speeds = speedsOf(p, commands), next = ["clear", ...expected(p, speeds), "caution"];
  if (signallingOf(p).codes) return ["stop", ...[0, ...speeds].flatMap(v => next.map(id => (v ? `${v}_` : "") + id)), "call_on", "on_sight", "shunting"];
  const repeats = n.near || Object.keys(commands).some(id => aspectParts(id).repeats);
  const from = v => {
    const before = v ? `${v}_` : "", slow = v <= USUAL_SPEED;
    return [...next.map(id => before + id), ...(repeats && slow ? next.slice(v === 30 ? -1 : 1).map(id => `${before}repeat_${id}`) : []), ...(slow ? [`${before}on_sight`] : [])];
  };
  const all = ["stop", ...[0, ...speeds].flatMap(from), "call_on", "train_allowed", "shunting"];
  return [...all, ...Object.keys(commands).filter(id => !all.includes(id))];
}
const distantAspects = (p, d) => ["caution", ...expected(p, speedsOf(p, d.commands)).reverse(), "clear"].map(id => (d.repeats ? "repeat_" : "") + id);

/// Choice of an aspect for a signal without a route. Those without a command are there
/// too, but can not be chosen: the signal has no output for them. A signal without an
/// address is only on the plan and can show anything.
function aspectChoice(n, i) {
  if (n.shunting) return [];
  const can = id => !n.stop || !!n.proceed[id];
  const s = html("select", {ariaLabel:say("Another aspect", "Jiná návěst", "Anderer Signalbegriff")}, html("option", {value:"", textContent:say("Another aspect…", "Jiná návěst…", "Anderer Signalbegriff…")}),
    ...aspectsOf(plan, n).slice(1).map(id => html("option", {value:id, disabled:!can(id), textContent:aspectName(n, id) + (can(id) ? "" : say(" (no command)", " (nemá povel)", " (kein Befehl)"))})));
  s.onchange = () => { const id = s.value; s.value = ""; if (id) command(`signal ${i} ${id}`); };
  return [s];
}

// --- pictures of signals, by the drawings in the rule books: D1, articles 724 to 910 and 1539 to 1546;
// Richtlinie 301, modules 301.0003, 301.0101, 301.0103, 301.0301 and 301.0601
const STEADY = "", SLOW = "flashing", FAST = "flashing fast";      // 54 and 108 times a minute (D1, articles 116 and 123)
/// Rows of dots of the figures 0 to 9, four in a row
const FIGURES = ["6999996", "2622227", "691248f", "6916196", "26aaf22", "f8e1196", "688e996", "f122444", "6996996", "6997116"];
/// Which lamps shine at an aspect, and how. `above` and `below` are speeds said by an indicator there.
function lightsOf(id) {
  const {limit, repeats, next, expect} = aspectParts(id), hl = !!signalling().codes, lights = {};
  if (next === "stop") lights.red = STEADY;
  else if (next === "call_on") { lights.red = STEADY; lights.white = SLOW; }
  else if (next === "on_sight") { if (hl) { lights.red = STEADY; lights.careful = STEADY; } else { lights.upper = STEADY; lights.white = SLOW; } }
  else if (next === "train_allowed") lights.blue = SLOW;
  else if (next === "shunting") { lights.white = STEADY; if (hl) { lights.red = STEADY; lights.white2 = STEADY; } }
  else if (next === "clear") lights.green = STEADY;
  else if (next === "caution") lights.upper = STEADY;
  else if (expect === 40 || expect === 60) lights.upper = expect === 60 ? FAST : SLOW;
  else { lights.green = expect === 80 || hl ? SLOW : FAST; if (expect !== 80 && expect !== 100) lights.above = expect; }
  if (repeats && !hl) lights.white = STEADY;
  if (limit) { lights.lower = STEADY; if (limit !== 40) lights.below = limit; }
  if (limit === 30 && next === "on_sight") lights.whiteFigure = true;
  return lights;
}
/// Aspects that the signal can show, so its picture has the lamps for them
function shownBy(n) {
  const p = editor ? editor.p : plan;
  if (n.commands) { const own = Object.keys(n.commands).filter(id => hasAspect(p, id)); return own.length ? own : distantAspects(p, n); }
  const own = Object.keys(n.proceed).filter(id => hasAspect(p, id));
  return ["stop", ...(n.stop ? own : aspectsOf(p, n).filter(id => id !== "train_allowed" && !(signallingOf(p).codes && id === "on_sight")))];
}
/// The signal with all its lamps. `mast` = also with its mast and boards.
function signalPicture(n, aspect, mast) {
  const hl = !!signalling().codes, distant = !!n.commands, now = aspect === undefined ? {} : lightsOf(aspect);
  const all = [...shownBy(n), ...(aspect === undefined ? [] : [aspect])], can = all.map(lightsOf), has = lamp => can.some(l => l[lamp] !== undefined);
  const g = svg("g", {}), box = attrs => svg("path", {class:"shield", ...attrs}, g);
  const lamp = (x, y, r, color, how) => { svg("circle", {class:"dark", cx:x, cy:y, r}, g); if (how !== undefined) svg("circle", {class:`${color} ${how}`, cx:x, cy:y, r}, g); };
  const dots = (rows, x, y, dx, dy, color) => rows.forEach((row, i) => [...row].forEach((dot, k) => { if (dot === "1") svg("circle", {class:color, cx:x + k * dx, cy:y + i * dy, r:.55}, g); }));
  const rounded = (x, y, w, h, r = 2) => box({d:`M${x + r} ${y}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - w}q${-r} 0 ${-r} ${-r}v${2 * r - h}q0 ${-r} ${r} ${-r}z`});
  /// Speed by yellow or white dots, in tens
  const figure = (v, y, color) => {
    const all = [...`${v / 10}`].map(c => [...FIGURES[c]].map(h => parseInt(h, 16).toString(2).padStart(4, "0")));
    const rows = FIGURES[0].split("").map((_, i) => all.map(f => f[i]).join("0")), wide = rows[0].length - 1;
    dots(rows, 11 - wide * .6, y + 2.4, 1.2, 1.2, color);
  };
  let y = 0;
  if (hl && n.shunting) {
    box({d:"M0 6L6 0H16L22 6V15H0Z"});
    lamp(5.7, 4.6, 1.7, "red"); lamp(16.6, 4.6, 1.7, "red", now.white === undefined ? now.red : undefined);
    lamp(12.4, 4.6, 1.7, "white", now.white); lamp(5.7, 11, 1.7, "white", now.white2);
    y = 15;
  } else if (hl) {
    box({d:`M0 3L3 0H19L22 3V${distant ? 30 : 46}H0Z`});
    lamp(6, 7.3, 3, "yellow", now.upper); lamp(16, 7.3, 3, "green", now.green);
    y = distant ? 30 : 46;
    if (!distant) {
      lamp(11, 21.7, 3, "red", now.red); lamp(6, 38, 3, "yellow", now.lower); lamp(16, 38, 3, "yellow");
      if (has("white")) lamp(5, 28.6, 2, "white", now.white);
      if (has("white2")) lamp(17.5, 14.8, 2, "white", now.white2);
    }
    if (has("below")) {
      box({d:`M0 ${y + 1}H22v14H0Z`});
      for (const [row, v, color] of [[5, 60, "yellow"], [11, 100, "green"]]) for (const x of [4, 8.7, 13.3, 18]) lamp(x, y + row, 1.6, color, now.below === v ? STEADY : undefined);
      y += 15;
    }
    if (has("careful")) {
      box({d:`M0 ${y + 1}H22v15H0Z`});
      for (const [x, at] of [[6, 5.5], [16, 5.5], [11, 12]]) lamp(x, y + at, 2.4, "yellow", now.careful);
      y += 16;
    }
  } else {
    if (has("above")) { rounded(4, 0, 14, 12); if (now.above) figure(now.above, 0, "yellow"); y = 12.6; }
    const row = n.shunting ? [["white", "white"], ["blue", "blue"]] : [["yellow", "upper"], ["green", "green"], ["red", "red"], ["white", "white"], ["blue", "blue"], ["yellow", "lower"]].filter(([, l]) => has(l));
    if (n.shunting && now.red !== undefined) { now.blue = STEADY; delete now.red; }
    rounded(3.5, y, 15, row.length * 9 + 5, 3);
    row.forEach(([color, l], i) => lamp(11, y + 7 + i * 9, 3.5, color, now[l]));
    y += row.length * 9 + 5;
    if (has("below")) {
      const v = now.below, at = y + .6;
      rounded(4, at, 14, 12);
      if (v === 60 || v === 80) dots(["1111111"], 6.2, at + 6, 1.6, 0, v === 60 ? "yellow" : "green");
      else if (v === 100) dots(["1111111", "1111111"], 6.2, at + 4, 1.6, 4, "green");
      else if (v) {
        const color = v === 30 && !now.whiteFigure ? "yellow" : "white";
        figure(v, at, color);
        if (color === "yellow") for (const x of [5.6, 15]) svg("rect", {class:color, x, y:at + 2, width:1.4, height:8}, g);
      }
      y = at + 12;
    }
  }
  const board = (color, x, at, width, height) => svg("rect", {class:color, x, y:at, width, height}, g);
  if (distant && !!n.repeats === hl) {
    // boards that tell distant signals apart: a cross before a main signal, in Hl a ring at a repeating one
    board("pole", 9.8, y, 2.4, 3); board("white", hl ? 6 : 6.5, y + 3, hl ? 10 : 9, hl ? 10 : 12);
    svg(hl ? "circle" : "path", {class:"line", ...(hl ? {cx:11, cy:y + 8, r:3} : {d:`M6.5 ${y + 3}L15.5 ${y + 15}M15.5 ${y + 3}L6.5 ${y + 15}`})}, g);
    y += hl ? 13 : 15;
  }
  if (mast) {
    if (hl) {
      board("pole", 9.8, y, 2.4, 29);
      if (n.shunting) { board("white", 8.5, y + 4, 5, 14); for (const at of [8, 14]) svg("circle", {class:"dot", cx:11, cy:y + at, r:1.5}, g); }
      else {
        board("white", 8.5, y + 3, 5, 14); board("red", 8.5, y + 6, 5, 8);
        if (all.some(id => ["caution", "expect_40", "expect_100"].includes(aspectParts(id).next))) svg("path", {class:"yellow", d:`M8.2 ${y + 18}h5.6L11 ${y + 28}z`}, g);
      }
    } else {
      // equal stripes for trains only and for shunting only, short white ones for both
      const both = !n.shunting && has("white") && all.includes("shunting"), color = n.shunting ? "blue" : "red";
      const stripes = both ? [[color, 14], ["white", 3], [color, 7]] : [["white", 6], [color, 6], ["white", 6], [color, 6]];
      let at = y;
      for (const [c, h] of stripes) { board(c, 9.7, at, 2.6, h); at += h; }
      if (n.name.length <= 8) {
        const wide = Math.max(9, n.name.length * 3.3 + 3);
        svg("rect", {class:`${color} plate`, x:11 - wide / 2, y:y + 3, width:wide, height:8, rx:1.2}, g);
        svg("text", {x:11, y:y + 7}, g).textContent = n.name;
      }
    }
    y += hl ? 29 : 24;
  }
  const wide = mast && !hl ? Math.max(22, n.name.length <= 8 ? n.name.length * 3.3 + 4 : 0) : 22, scale = mast ? 1.1 : .8;
  const picture = svg("svg", {class:"lamps", viewBox:`${10.5 - wide / 2} -.5 ${wide + 1} ${y + 1}`, width:(wide + 1) * scale, height:(y + 1) * scale, "aria-hidden":"true"});
  picture.append(g);
  return picture;
}

/// A command is one output [address, straight], or a list of those that mean the aspect only
/// together, see `Command` in signals.rs.
const outputsOf = c => !c ? [] : Array.isArray(c[0]) ? c : [c];
const commandsOf = n => n.commands ? Object.values(n.commands) : [n.stop, ...Object.values(n.proceed)].filter(Boolean);
/// Addresses whose positions together make an aspect; null = every aspect has a command of its own
function combined(n) {
  const all = commandsOf(n).map(outputsOf).reduce((a, b) => b.length > a.length ? b : a, []);
  return all.length > 1 ? all.map(o => o[0]) : null;
}
/// Combinations are numbered as in the tables of decoders: straight is 1, the first address 1, the next 2, 4…
const combination = (addresses, k) => addresses.map((a, i) => [a, !!(k >> i & 1)]);
const numberOf = c => outputsOf(c).reduce((k, o, i) => k + (o[1] ? 1 << i : 0), 0);
const signsOf = c => outputsOf(c).map(o => o[1] ? "+" : "−").join(" ");
const MOST_ADDRESSES = 5;
/// "200-202" or "200, 202"; null = not 2 to 5 different addresses
function readAddresses(t) {
  const all = [];
  for (const part of t.trim().split(/[\s,;]+/)) {
    const m = /^(\d+)(?:[-–](\d+))?$/.exec(part);
    if (!m || +(m[2] || m[1]) - m[1] > MOST_ADDRESSES) return null;
    for (let a = +m[1]; a <= +(m[2] || m[1]); a++) all.push(a);
  }
  return all.length > 1 && all.length <= MOST_ADDRESSES && new Set(all).size === all.length && all.every(a => a >= 1 && a <= 2048) ? all : null;
}
const writeAddresses = all => all.every((a, i) => !i || a === all[i - 1] + 1) ? `${all[0]}–${all[all.length - 1]}` : all.join(", ");

/// Table of commands in the editor, main signals have it divided by the speed. `get` and `set`
/// work with the command of one aspect, `change` runs a change of the plan and redraws, `reject`
/// says what is wrong. The first aspect is the one that stops or warns.
function commandTable(n, ids, get, set, change, reject) {
  const groupOf = id => ["call_on", "train_allowed", "shunting"].includes(id) || signalling().codes && id === "on_sight" ? -1 : aspectParts(id).limit, divided = ids.some(groupOf) && !n.shunting;
  const heading = group => html("tr", {}, html("th", {colSpan:4, scope:"rowgroup", textContent:group > 0 ? say(`Speed ${group}`, `Rychlost ${group}`, `Geschwindigkeit ${group}`) : group ? say("Other aspects", "Další návěsti", "Weitere Begriffe") : say("Without a speed limit", "Bez omezení rychlosti", "Ohne Geschwindigkeitsbegrenzung")}));
  const addresses = combined(n);
  const own = (id, name) => {
    const c = get(id);
    const address = html("input", {value:c ? c[0] : "", inputMode:"numeric", autocomplete:"off", ariaLabel:`${name}: ${say("address", "adresa", "Adresse")}`});
    const position = html("select", {disabled:!c, ariaLabel:`${name}: ${say("position", "poloha", "Stellung")}`},
      html("option", {value:"1", textContent:say("straight", "přímo", "gerade")}), html("option", {value:"0", textContent:say("diverging", "odbočkou", "abzweigend")}));
    position.value = c && !c[1] ? "0" : "1";
    address.onchange = () => {
      const t = address.value.trim();
      if (t && !(/^\d+$/.test(t) && +t >= 1 && +t <= 2048)) return reject(say("The address of a signal is 1 to 2048.", "Adresa návěstidla je 1 až 2048.", "Die Adresse eines Signals ist 1 bis 2048."));
      change(() => set(id, t ? [+t, c ? c[1] : id !== ids[0]] : null));
    };
    position.onchange = () => change(() => set(id, [c[0], position.value === "1"]));
    return [html("td", {}, address), html("td", {}, position)];
  };
  const together = (id, name) => {
    const c = get(id), same = c && outputsOf(c).map(o => o[0]).join() === addresses.join();
    const all = Array.from({length:1 << addresses.length}, (_, k) => combination(addresses, k));
    const list = html("select", {className:"combination", ariaLabel:`${name}: ${say("combination", "kombinace", "Kombination")}`},
      ...(id === ids[0] ? [] : [html("option", {value:"", textContent:say("none", "nemá", "keine")})]),
      // only a plan put together by hand has such a command
      ...(c && !same ? [html("option", {value:"own", textContent:outputsOf(c).map(o => o[0] + (o[1] ? "+" : "−")).join(" ")})] : []),
      ...all.map((k, i) => html("option", {value:i, textContent:`${i}: ${signsOf(k)}`})));
    list.value = !c ? "" : same ? numberOf(c) : "own";
    list.onchange = () => { if (list.value !== "own") change(() => set(id, list.value === "" ? null : all[list.value])); };
    return [html("td", {colSpan:2}, list)];
  };
  return html("table", {className:"aspects"}, html("tbody", {}, ...ids.flatMap((id, i) => {
    const name = aspectName(n, id), group = groupOf(id);
    const row = html("tr", {}, html("td", {}, signalPicture(n, id)), html("td", {textContent:aspectName(n, id, divided)}), ...(addresses ? together : own)(id, name));
    return divided && (!i || group !== groupOf(ids[i - 1])) ? [heading(group), row] : [row];
  })));
}
/// The table and above it the choice how the decoder gets its aspects. `free` = an address for a
/// signal that has none yet.
function commandFields(p, n, free, change, reject) {
  const distant = !!n.commands, ids = distant ? distantAspects(p, n) : aspectsOf(p, n), addresses = combined(n);
  const get = id => distant ? n.commands[id] : id === "stop" ? n.stop : n.proceed[id];
  const put = (id, c) => { if (!distant && id === "stop") n.stop = c; else { const all = distant ? n.commands : n.proceed; if (c) all[id] = c; else delete all[id]; } };
  const set = (id, c) => {
    // the simplest signal: one address, two positions
    if (id === ids[0] && c && !commandsOf(n).length) put(distant ? ids[ids.length - 1] : n.shunting ? "shunting" : "clear", [c[0], true]);
    put(id, c);
    if (id === ids[0] && !c) { if (distant) n.commands = {}; else n.proceed = {}; }
  };
  const turn = on => {
    let has = ids.filter(get);
    if (has.length > 1 << MOST_ADDRESSES) return reject(say("Five addresses have 32 combinations. Clear some of the aspects first.", "Pět adres má 32 kombinací. Nejdřív některé návěsti vymažte.", "Fünf Adressen haben 32 Kombinationen. Löschen Sie zuerst einige Begriffe."));
    if (has.length < 2) has = [ids[0], distant ? ids[ids.length - 1] : n.shunting ? "shunting" : "clear"];
    const first = Math.min(...commandsOf(n).flatMap(outputsOf).map(o => o[0]), Infinity), start = first === Infinity ? free() : first;
    const count = Math.max(2, Math.ceil(Math.log2(has.length))), all = Array.from({length:count}, (_, i) => start + i);
    change(() => has.forEach((id, i) => put(id, on ? combination(all, i) : [start + (i >> 1), !!(i & 1)])));
  };
  const table = commandTable(n, ids, get, set, change, reject);
  const choice = html("label", {className:"inline"}, html("input", {type:"checkbox", id:"combined", checked:!!addresses, onchange:e => turn(e.target.checked)}),
    say("The decoder puts an aspect together from several addresses", "Dekodér skládá návěst z několika adres", "Der Decoder setzt einen Begriff aus mehreren Adressen zusammen"));
  if (!addresses) return [choice, table];
  const list = html("input", {id:"addresses", value:writeAddresses(addresses), autocomplete:"off"});
  list.onchange = () => {
    const all = readAddresses(list.value);
    if (!all) return reject(say("Enter 2 to 5 different addresses from 1 to 2048, for example 200-202.", "Zadejte 2 až 5 různých adres od 1 do 2048, například 200-202.", "Geben Sie 2 bis 5 verschiedene Adressen von 1 bis 2048 ein, zum Beispiel 200-202."));
    // numbers of the combinations stay; what does not fit into fewer addresses is left out
    change(() => { for (const id of ids.filter(get)) { const k = numberOf(get(id)); put(id, k < 1 << all.length ? combination(all, k) : id === ids[0] ? combination(all, 0) : null); } });
  };
  const swap = html("button", {type:"button", textContent:say("Swap + and −", "Prohodit + a −", "+ und − vertauschen"), onclick:() => change(() => { for (const id of ids.filter(get)) put(id, outputsOf(get(id)).map(([a, on]) => [a, !on])); })});
  return [choice, html("label", {}, say("Addresses", "Adresy", "Adressen"), list), swap,
    html("p", {textContent:say("+ is straight, − is diverging, in the order of the addresses. The number is that of the combination in the table of the decoder: the first address counts 1, the next ones 2, 4, 8 and 16.", "+ je přímo, − je odbočkou, v pořadí adres. Číslo je pořadí kombinace v tabulce dekodéru: první adresa má hodnotu 1, další 2, 4, 8 a 16.", "+ ist gerade, − ist abzweigend, in der Reihenfolge der Adressen. Die Zahl ist die Nummer der Kombination in der Tabelle des Decoders: Die erste Adresse zählt 1, die nächsten 2, 4, 8 und 16.")}), table];
}

// --- distant signals: hollow, they never stop a train
let distantViews = [];
const distantName = i => {
  const [, main] = state && state.distant[i] || [], n = main === undefined || main === null ? null : plan.signals[main], repeats = (plan.distant_signals[i] || {}).repeats;
  return [repeats ? say("Repeating distant signal", "Opakovací předvěst", "Vorsignalwiederholer") : say("Distant signal", "Předvěst", "Vorsignal"), n && n.name].filter(Boolean).join(" ");
};
function drawDistantSignals(p, s) {
  distantViews = (p.distant_signals || []).map((d, i) => {
    const g = svg("g", {"data-list":"distant_signals", "data-i":i}, s), k = d.left ? -1 : 1, {x, y} = d, t = svg("title", {}, g);
    svg("path", {class:"mark", d:`M${x - 4 * k} ${y - 7}Q${x + 5 * k} ${y - 5} ${x + 5 * k} ${y}Q${x + 5 * k} ${y + 5} ${x - 4 * k} ${y + 7}Z${d.repeats ? `M${x - 9 * k} ${y - 7}V${y + 7}` : ""}`}, g);
    svg("rect", {x:x - 12, y:y - 13, width:24, height:26, class:"touch"}, g);
    return {g, t};
  });
}
function refreshDistantSignals(alive) {
  distantViews.forEach(({g, t}, i) => {
    const [aspect] = alive && state.distant[i] || [];
    const shown = `distant${!aspect ? " unknown" : aspectParts(aspect).next === "caution" ? "" : " proceed"}${editor && editor.isSelected(g) ? " selected" : ""}`;
    if (g.getAttribute("class") !== shown) g.setAttribute("class", shown);
    text(t, editor ? say("Distant signal", "Předvěst", "Vorsignal") : `${distantName(i)}: ${inside(aspectName({}, aspect))}`);
  });
}
