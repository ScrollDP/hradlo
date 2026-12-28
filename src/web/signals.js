"use strict";
// Aspects of signals: names, lamps as on the real ones, and the commands for them in the editor;
// distant signals on the plan. The names of aspects are those of `Aspect::id` in signals.rs:
// a speed, "repeat" when the next signal is near, and what to expect there.

const SPEEDS = Array.from({length:14}, (_, i) => 160 - 10 * i), USUAL_SPEED = 40;
const OTHER_ASPECTS = {
  stop:[say("Stop", "Stůj", "Halt"), ["red"]],
  on_sight:[say("Ride on sight", "Jízda podle rozhledových poměrů", "Fahrt auf Sicht"), ["yellow", "white flashing"]],
  call_on:[say("Call-on", "Přivolávací návěst", "Ersatzsignal"), ["red", "white flashing"]],
  train_allowed:[say("Train ride permitted", "Jízda vlaku dovolena", "Zugfahrt erlaubt"), ["blue flashing"]],
  shunting:[say("Shunting permitted", "Posun dovolen", "Rangieren erlaubt"), ["white"]]};

/// Parts of an aspect: the speed from this signal (0 = none), is a warning repeated, the speed to
/// expect, and the rest of the name
function aspectParts(id) {
  const [, limit, rest] = /^(?:(\d+)_)?(.*)$/.exec(id), repeats = rest.startsWith("repeat_"), next = repeats ? rest.slice(7) : rest;
  return {limit:+limit || 0, repeats, next, expect:next.startsWith("expect_") ? +next.slice(7) : 0};
}
/// Lamps from the top. Speeds without lamps of their own are said by figures.
function aspectLamps(id) {
  const {limit, repeats, next, expect} = aspectParts(id);
  const ahead = OTHER_ASPECTS[next] ? OTHER_ASPECTS[next][1] : next === "clear" ? ["green"] : next === "caution" ? ["yellow"]
    : {40:["yellow flashing"], 60:["yellow flashing fast"], 80:["green flashing"], 100:["green flashing fast"]}[expect] || [`figure yellow ${expect / 10}`, "green flashing fast"];
  const here = !limit ? [] : ["yellow", ...({40:[], 60:["stripe yellow"], 80:["stripe green"], 100:["stripe green", "stripe green"], 30:["figure yellow 3"]}[limit] || [`figure white ${limit / 10}`])];
  return [...ahead, ...(repeats ? ["white"] : []), ...here];
}

const allows = aspect => aspect !== undefined && aspect !== "stop";
/// `short` = without the speed, where that has been said already
function aspectName(n, id, short) {
  if (id === undefined) return say("Unknown aspect", "Neznámá návěst", "Unbekannter Signalbegriff");
  if (id === "stop" && n.shunting) return say("Shunting forbidden", "Posun zakázán", "Rangieren verboten");
  const {limit, repeats, next, expect} = aspectParts(id);
  const name = OTHER_ASPECTS[next] ? OTHER_ASPECTS[next][0]
    : next === "clear" ? repeats ? say("Repeated clear", "Opakované volno", "Fahrt wiederholt") : say("Clear", "Volno", "Fahrt")
    : next === "caution" ? repeats ? say("Repeated caution", "Opakovaná výstraha", "Halt erwarten wiederholt") : say("Caution", "Výstraha", "Halt erwarten")
    : repeats ? say(`Repeated expect ${expect}`, `Opakované očekávej ${expect}`, `${expect} erwarten wiederholt`) : say(`Expect ${expect}`, `Očekávej ${expect}`, `${expect} erwarten`);
  return limit && !short ? say(`Speed ${limit} and ${inside(name)}`, `Rychlost ${limit} a ${inside(name)}`, `Geschwindigkeit ${limit} und ${name}`) : name;
}
function lamps(n, aspect) {
  const colors = aspect === undefined ? [] : aspect === "stop" && n.shunting ? ["blue"] : aspectLamps(aspect);
  return html("span", {className:"lamps", ariaHidden:"true"}, ...colors.map(c => {
    const figure = /^(figure \w+) (\d+)$/.exec(c);
    return html("i", figure ? {className:figure[1], textContent:figure[2]} : {className:c});
  }));
}

/// Speeds that signals of the plan can say: those of its switches, and those with a command
const speedsOf = (p, commands) => {
  const used = new Set([USUAL_SPEED, ...p.switches.map(v => v.speed || USUAL_SPEED), ...Object.keys(commands).flatMap(id => { const {limit, expect} = aspectParts(id); return [limit, expect]; })]);
  return SPEEDS.filter(v => used.has(v));
};
/// Aspects a signal may need on this plan, in the order for lists. The rule book has no repeated
/// warning for speeds over 40, and 30 is announced as 40.
function aspectsOf(p, n) {
  if (n.shunting) return ["stop", "shunting"];
  const commands = n.proceed, speeds = speedsOf(p, commands), next = ["clear", ...speeds.filter(v => v >= USUAL_SPEED).map(v => `expect_${v}`), "caution"];
  const repeats = n.near || Object.keys(commands).some(id => aspectParts(id).repeats);
  const from = v => {
    const before = v ? `${v}_` : "", slow = v <= USUAL_SPEED;
    return [...next.map(id => before + id), ...(repeats && slow ? next.slice(v === 30 ? -1 : 1).map(id => `${before}repeat_${id}`) : []), ...(slow ? [`${before}on_sight`] : [])];
  };
  const all = ["stop", ...[0, ...speeds].flatMap(from), "call_on", "train_allowed", "shunting"];
  return [...all, ...Object.keys(commands).filter(id => !all.includes(id))];
}
const distantAspects = (p, d) => ["caution", ...speedsOf(p, d.commands).filter(v => v >= USUAL_SPEED).map(v => `expect_${v}`).reverse(), "clear"].map(id => (d.repeats ? "repeat_" : "") + id);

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

/// Table of commands in the editor, main signals have it divided by the speed. `get` and `set` work with the command of one aspect,
/// `change` runs a change of the plan and redraws, `reject` says what is wrong.
function commandTable(n, ids, get, set, change, reject) {
  const groupOf = id => ["call_on", "train_allowed", "shunting"].includes(id) ? -1 : aspectParts(id).limit, divided = ids.some(groupOf) && !n.shunting;
  const heading = group => html("tr", {}, html("th", {colSpan:4, scope:"rowgroup", textContent:group > 0 ? say(`Speed ${group}`, `Rychlost ${group}`, `Geschwindigkeit ${group}`) : group ? say("Other aspects", "Další návěsti", "Weitere Begriffe") : say("Without a speed limit", "Bez omezení rychlosti", "Ohne Geschwindigkeitsbegrenzung")}));
  return html("table", {className:"aspects"}, html("tbody", {}, ...ids.flatMap((id, i) => {
    const c = get(id), name = aspectName(n, id), group = groupOf(id);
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
    const row = html("tr", {}, html("td", {}, lamps(n, id)), html("td", {textContent:aspectName(n, id, divided)}), html("td", {}, address), html("td", {}, position));
    return divided && (!i || group !== groupOf(ids[i - 1])) ? [heading(group), row] : [row];
  })));
}
function aspectTable(p, n, change, reject) {
  return commandTable(n, aspectsOf(p, n), id => id === "stop" ? n.stop : n.proceed[id], (id, c) => {
    if (id !== "stop") { if (c) n.proceed[id] = c; else delete n.proceed[id]; return; }
    // the simplest signal: one address, two positions
    if (c && !n.stop && !Object.keys(n.proceed).length) n.proceed[n.shunting ? "shunting" : "clear"] = [c[0], true];
    n.stop = c;
    if (!c) n.proceed = {};
  }, change, reject);
}
function distantTable(p, d, change, reject) {
  const ids = distantAspects(p, d);
  return commandTable({}, ids, id => d.commands[id], (id, c) => {
    if (id === ids[0] && c && !Object.keys(d.commands).length) d.commands[ids[ids.length - 1]] = [c[0], true];
    if (c) d.commands[id] = c; else delete d.commands[id];
    if (id === ids[0] && !c) d.commands = {};
  }, change, reject);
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
