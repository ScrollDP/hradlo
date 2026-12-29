"use strict";
// Pictures of signals by the drawings in the rule books: whole shields with dark lamps, arms, masts
// and boards. Czech: rule book D1, articles 724 to 910, 1539 to 1546 and 4234 to 4299. German:
// Richtlinie 301, modules 301.0003, 0101 to 0103, 0201, 0301 and 0601. Austrian: EisbBBV, annex 5.
// Polish: PKM-03, with the same signals as Ie-1. The lights of 1954 to 1962 are drawn by descriptions of their rule book.

const STEADY = "", SLOW = "flashing", FAST = "flashing fast";      // 54 and 108 times a minute (D1, articles 116 and 123)
/// Rows of dots of the figures 0 to 9, four in a row
const FIGURES = ["6999996", "2622227", "691248f", "6916196", "26aaf22", "f8e1196", "688e996", "f122444", "6996996", "6997116"];

/// Aspects that the signal can show, so its picture has the lamps for them
function shownBy(n) {
  const p = editor ? editor.p : plan, system = signallingOf(p);
  if (n.commands) { const own = Object.keys(n.commands).filter(id => announces(p, id)); return own.length ? own : distantAspects(p, n); }
  const own = Object.keys(n.proceed).filter(id => hasAspect(p, id) && !(system.parts && aspectParts(id).next === "caution"));
  return ["stop", ...(n.stop ? own : aspectsOf(p, n).filter(id => id !== "train_allowed" && !(system !== SIGNALLING.czech && id === "on_sight")))];
}

/// A picture that grows downwards: `y` is the end of what is already there, the middle is at 11.
class SignalPicture {
  constructor(n, aspect, mast) {
    Object.assign(this, {n, aspect, mast, distant:!!n.commands, y:0, left:0, right:22, g:svg("g", {})});
    this.ids = [...shownBy(n), ...(aspect === undefined ? [] : [aspect])];
    this.lights = aspect === undefined ? {} : this.lightsOf(aspect);
    this.can = this.ids.map(id => this.lightsOf(id));
  }
  has(lamp) { return this.can.some(l => l[lamp] !== undefined); }
  shape(tag, attrs) { return svg(tag, attrs, this.g); }
  shield(d) { this.shape("path", {class:"shield", d}); }
  /// Shield with cut corners at the top, with `all` at the bottom too
  cut(y, height, corner = 3, all) { this.shield(all ? `M0 ${y + corner}l${corner} ${-corner}h${22 - 2 * corner}l${corner} ${corner}v${height - 2 * corner}l${-corner} ${corner}h${2 * corner - 22}l${-corner} ${-corner}z` : `M0 ${y + corner}l${corner} ${-corner}h${22 - 2 * corner}l${corner} ${corner}v${height - corner}H0z`); }
  rounded(x, y, w, h, r = 2) { this.shield(`M${x + r} ${y}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - w}q${-r} 0 ${-r} ${-r}v${2 * r - h}q0 ${-r} ${r} ${-r}z`); }
  /// `lit` = undefined: dark
  lamp(x, y, r, color, lit) {
    this.shape("circle", {class:"dark", cx:x, cy:y, r});
    if (lit !== undefined) this.shape("circle", {class:`${color} ${lit}`, cx:x, cy:y, r});
  }
  /// Lamps under each other in a rounded shield; only those that the signal needs
  column(rows, corner = 3.5, r = 3.5) {
    const own = rows.filter(([, l]) => this.has(l));
    if (!own.length) return;
    const step = 2 * r + 2, height = own.length * step + 2 * r - 2;
    this.rounded(11 - r - 4, this.y, 2 * r + 8, height, corner);
    own.forEach(([color, l], i) => this.lamp(11, this.y + 2 * r + i * step, r, color, this.lights[l]));
    this.y += height;
  }
  dots(rows, x, y, dx, dy, color) { rows.forEach((row, i) => [...row].forEach((dot, k) => { if (dot === "1") this.shape("circle", {class:color, cx:x + k * dx, cy:y + i * dy, r:.55}); })); }
  /// Speed by yellow or white dots, in tens
  figure(v, y, color) {
    const all = [...`${v / 10}`].map(c => [...FIGURES[c]].map(h => parseInt(h, 16).toString(2).padStart(4, "0")));
    const rows = FIGURES[0].split("").map((_, i) => all.map(f => f[i]).join("0")), wide = rows[0].length - 1;
    this.dots(rows, 11 - wide * .6, y + 2.4, 1.2, 1.2, color);
  }
  /// Indicator of a speed, dark when it says nothing
  indicator(lamp, color) {
    if (!this.has(lamp)) return;
    this.rounded(4, this.y, 14, 12);
    if (this.lights[lamp]) this.figure(this.lights[lamp], this.y, color);
    this.y += 12.6;
  }
  board(color, x, y, width, height, more) { return this.shape("rect", {class:color, x, y, width, height, ...more}); }
  pole(height, color = "pole") { this.board(color, 9.8, this.y, 2.4, height); }
  striped(all) { let at = this.y; for (const [c, h] of all) { this.board(c, 9.7, at, 2.6, h); at += h; } }
  /// Board with the name, as wide as it needs
  plate(color, y) {
    const {name} = this.n;
    if (!name || name.length > 8) return;
    const wide = Math.max(9, name.length * 3.3 + 3);
    this.board(`${color} plate`, 11 - wide / 2, y, wide, 8, {rx:1.2});
    this.shape("text", {x:11, y:y + 4, ...(color === "white" ? {class:"dark-text"} : {})}).textContent = name;
    this.left = Math.min(this.left, 10.5 - wide / 2); this.right = Math.max(this.right, 11.5 + wide / 2);
  }
  finish() {
    this.draw();
    const wide = this.right - this.left, scale = this.mast ? 1.1 : .8;
    const picture = svg("svg", {class:"lamps", viewBox:`${this.left - .5} -.5 ${wide + 1} ${this.y + 1}`, width:(wide + 1) * scale, height:(this.y + 1) * scale, "aria-hidden":"true"});
    picture.append(this.g);
    return picture;
  }
}

/// Masts and lamps in one column, as in Czechoslovakia since 1962
class CzechSignal extends SignalPicture {
  lightsOf(id) {
    const {limit, repeats, next, expect} = aspectParts(id), lights = {};
    if (next === "stop") lights[this.n.shunting ? "blue" : "red"] = STEADY;
    else if (next === "call_on") { lights.red = STEADY; lights.white = SLOW; }
    else if (next === "on_sight") { lights.upper = STEADY; lights.white = SLOW; }
    else if (next === "train_allowed") lights.blue = SLOW;
    else if (next === "shunting") lights.white = STEADY;
    else if (next === "clear") lights.green = STEADY;
    else if (next === "caution") lights.upper = STEADY;
    else if (expect === 40 || expect === 60) lights.upper = expect === 60 ? FAST : SLOW;
    else { lights.green = expect === 80 ? SLOW : FAST; if (expect !== 80 && expect !== 100) lights.above = expect; }
    if (repeats) lights.white = STEADY;
    if (limit) { lights.lower = STEADY; if (limit !== 40) lights.below = limit; }
    if (limit === 30 && next === "on_sight") lights.whiteFigure = true;
    return lights;
  }
  draw() {
    this.indicator("above", "yellow");
    this.column(this.n.shunting ? [["white", "white"], ["blue", "blue"]] : [["yellow", "upper"], ["green", "green"], ["red", "red"], ["white", "white"], ["blue", "blue"], ["yellow", "lower"]]);
    if (this.has("below")) this.speed();
    if (this.distant && !this.n.repeats) {
      // a distant signal before a main one has a board with a cross
      this.pole(3); this.board("white", 6.5, this.y + 3, 9, 12);
      this.shape("path", {class:"line", d:`M6.5 ${this.y + 3}L15.5 ${this.y + 15}M15.5 ${this.y + 3}L6.5 ${this.y + 15}`});
      this.y += 15;
    }
    if (this.mast) this.stand();
  }
  /// Stripes and figures for the speed from the signal on
  speed() {
    const v = this.lights.below, y = this.y + .6;
    this.rounded(4, y, 14, 12);
    if (v === 60 || v === 80) this.dots(["1111111"], 6.2, y + 6, 1.6, 0, v === 60 ? "yellow" : "green");
    else if (v === 100) this.dots(["1111111", "1111111"], 6.2, y + 4, 1.6, 4, "green");
    else if (v) {
      const color = v === 30 && !this.lights.whiteFigure ? "yellow" : "white";
      this.figure(v, y, color);
      if (color === "yellow") for (const x of [5.6, 15]) this.board(color, x, y + 2, 1.4, 8);
    }
    this.y = y + 12;
  }
  stand() {
    if (this.n.automatic) {
      this.board("white", 9.7, this.y, 2.6, 24);
      this.plate("white", this.y + 3);
      this.y += 24;
      return;
    }
    // equal stripes for trains only and for shunting only, short white ones for both
    const both = !this.n.shunting && this.ids.includes("shunting"), color = this.n.shunting ? "blue" : "red";
    this.striped(both ? [[color, 14], ["white", 3], [color, 7]] : [["white", 6], [color, 6], ["white", 6], [color, 6]]);
    this.plate(color, this.y + 3);
    this.y += 24;
  }
}

/// Lights of 1954 to 1962: two shields over each other, the call-on light alone below
class Csd1954Signal extends CzechSignal {
  lightsOf(id) {
    const {limit, repeats, next, expect} = aspectParts(id), how = repeats ? SLOW : STEADY;
    if (this.n.shunting) return next === "stop" ? {blue:STEADY} : {white:STEADY};
    if (next === "stop") return {red:STEADY};
    if (next === "call_on") return {red:STEADY, white:STEADY};
    if (next === "shunting") return {white:STEADY};
    if (limit) return next === "clear" ? {green:STEADY, green2:STEADY} : {yellow:how, yellow2:how};
    if (next === "clear") return {green:STEADY};
    return expect ? {yellow:how, green:how, ...(expect === 40 ? {} : {below:expect})} : {yellow:how};
  }
  draw() {
    if (this.n.shunting) this.column([["white", "white"], ["blue", "blue"]], 7.5);
    else {
      this.column([["yellow", "yellow"], ["red", "red"], ["green", "green"]], 7.5);
      if (this.has("yellow2") || this.has("green2")) {
        this.y += 1;
        this.rounded(3.5, this.y, 15, 23, 7.5);
        this.lamp(11, this.y + 7, 3.5, "yellow", this.lights.yellow2); this.lamp(11, this.y + 16, 3.5, "green", this.lights.green2);
        this.y += 23;
      }
      if (this.has("white")) { this.y += 1; this.lamp(11, this.y + 3.5, 3.5, "white", this.lights.white); this.y += 7; }
      this.y += .6; this.indicator("below", "white");
    }
    if (this.mast && this.distant) { this.striped([["white", 6], ["dot", 6], ["white", 6], ["dot", 6]]); this.y += 24; }
    else if (this.mast) this.stand();
  }
}

/// Arms and discs. By night there are lamps, they shine here all the time.
class MechanicalSignal extends SignalPicture {
  lightsOf(id) {
    const {limit, next} = aspectParts(id);
    if (this.n.shunting) return {disc:next === "stop" ? "up" : "flat", lamp:next === "stop" ? "blue" : "white"};
    if (this.distant) return {disc:next === "clear" ? "flat" : "up", lamp:next === "clear" ? "green" : "yellow"};
    const arms = {upper:next === "stop" || next === "call_on" ? "level" : "up", lamp:next === "stop" || next === "call_on" ? "red" : next === "caution" ? "yellow" : "green"};
    if (limit) arms.lower = "up";
    if (next === "caution") arms.warning = "level";
    if (next === "call_on") arms.white = SLOW;
    return arms;
  }
  /// `how` = "level", "up" or undefined, then it hangs along the mast
  arm(y, color, how) {
    const g = svg("g", {transform:`translate(11 ${y}) rotate(${how === "level" ? 0 : how === "up" ? -45 : 90})`}, this.g);
    svg("rect", {class:`${color} edge`, x:-2.5, y:-2.4, width:21, height:4.8}, g);
    svg("rect", {class:"white", x:1.5, y:-.7, width:17, height:1.4}, g);
  }
  draw() {
    const l = this.lights, dark = this.aspect === undefined;
    if (this.distant || this.n.shunting) return this.disc();
    const two = this.has("lower"), down = two || this.has("warning"), top = 16, height = this.mast ? 62 : down ? 44 : 28;
    [this.left, this.right] = [4, 31];
    this.board("white edge", 9, top - 6, 4, height - top + 6, {rx:2});
    if (this.mast) { for (const at of [44, 56]) this.board("red", 9, at, 4, 6); this.plate("red", 48); }
    if (this.has("white")) {
      const y = top + (down ? 25 : 9);
      this.shape("circle", {class:"shield", cx:11, cy:y, r:4.2}); this.lamp(11, y, 2, "white", l.white);
    }
    // hanging arms first, so that the others are over them
    if (two && !l.lower) this.arm(top + 6, "red");
    if (this.has("warning") && l.warning) this.arm(top + 1, "yellow", "level");
    if (two && l.lower) this.arm(top + 13, "red", "up");
    this.arm(top, "red", dark ? "level" : l.upper);
    if (!dark) this.shape("circle", {class:l.lamp, cx:l.lower ? 18 : l.lamp === "yellow" ? 19 : 17, cy:top + (l.lower ? 18 : 7), r:2.2});
    this.y = height;
  }
  /// Distant and shunting signals: a disc or a square turned to the driver, or folded flat
  disc() {
    const l = this.lights, {shunting} = this.n, up = l.disc !== "flat", color = shunting ? "blue" : "yellow";
    this.board("pole", 10, 11, 2, this.mast ? 28 : 15);
    if (this.mast && shunting) for (const [c, y] of [["blue", 21], ["white", 27], ["blue", 33]]) this.board(c, 10, y, 2, 6);
    if (!up) this.board("pole", 1, 11, 20, 1.8);
    else if (shunting) { this.shape("path", {class:"white", d:"M11 0L22 11L11 22L0 11Z"}); this.shape("path", {class:color, d:"M11 3L19 11L11 19L3 11Z"}); }
    else { this.shape("circle", {class:"white", cx:11, cy:11, r:11}); this.shape("circle", {class:`${color} edge`, cx:11, cy:11, r:8.4}); }
    if (l.lamp) this.shape("circle", {class:l.lamp, cx:18, cy:up ? 24 : 19, r:2.4});
    if (this.mast) { if (shunting) this.plate("blue", 28); this.y = 39; }
    else this.y = 27;
  }
}

/// What the German systems have in common: figures for speeds, call-on and other small lights
class GermanSignal extends SignalPicture {
  /// Call-on, ride on sight and shunting; null = another aspect
  special(next) {
    if (next === "stop") return {red:STEADY, red2:STEADY};
    if (next === "call_on") return {red:STEADY, red2:STEADY, callOn:STEADY};
    if (next === "on_sight") return {red:STEADY, red2:STEADY, careful:STEADY};
    return next === "shunting" ? {red:STEADY, white:STEADY, white2:STEADY} : null;
  }
  /// Low shunting signal
  low() {
    const {red, white, white2} = this.lights;
    this.shield("M0 6L6 0H16L22 6V15H0Z");
    this.lamp(5.7, 4.6, 1.7, "red"); this.lamp(16.6, 4.6, 1.7, "red", white === undefined ? red : undefined);
    this.lamp(12.4, 4.6, 1.7, "white", white); this.lamp(5.7, 11, 1.7, "white", white2);
    this.y = 15;
  }
  /// Three white lamps as an A (Zs 1), three yellow ones as a V (Zs 7)
  letters() {
    if (this.has("callOn")) {
      this.shield(`M6 ${this.y + 1}H16L22 ${this.y + 10}V${this.y + 16}H0V${this.y + 10}Z`);
      for (const [x, y] of [[11, 5], [6, 12], [16, 12]]) this.lamp(x, this.y + y, 2.2, "white", this.lights.callOn);
      this.y += 16;
    }
    if (this.has("careful")) {
      this.shield(`M0 ${this.y + 1}H22v15H0Z`);
      for (const [x, y] of [[6, 5.5], [16, 5.5], [11, 12]]) this.lamp(x, this.y + y, 2.4, "yellow", this.lights.careful);
      this.y += 16;
    }
  }
  /// Boards that tell distant signals apart: a ring at a repeating one, otherwise two angles (Ne 2)
  distantBoard(angles) {
    if (!this.n.repeats && !angles) return;
    const y = this.y + 3;
    this.pole(3);
    if (this.n.repeats) { this.board("white", 6, y, 10, 10); this.shape("circle", {class:"line", cx:11, cy:y + 5, r:3}); this.y += 13; }
    else { this.board("white edge", 6.5, y, 9, 13); this.shape("path", {class:"line", d:`M7.5 ${y + 1}L11 ${y + 6.5}L14.5 ${y + 1}M7.5 ${y + 12}L11 ${y + 6.5}L14.5 ${y + 12}`}); this.y += 16; }
  }
  stand(warns) {
    this.pole(29);
    if (this.n.shunting) { this.board("white", 8.5, this.y + 4, 5, 14); for (const at of [8, 14]) this.shape("circle", {class:"dot", cx:11, cy:this.y + at, r:1.5}); }
    else {
      if (!this.distant) { this.board("white", 8.5, this.y + 3, 5, 14); this.board("red", 8.5, this.y + 6, 5, 8); }
      if (warns) this.shape("path", {class:"yellow", d:`M8.2 ${this.y + 18}h5.6L11 ${this.y + 28}z`});
    }
    this.y += 29;
  }
  /// Does it say what the next signal shows?
  warns() { return this.ids.some(id => { const {next, expect} = aspectParts(id); return expect || next === "caution"; }); }
}

class HlSignal extends GermanSignal {
  lightsOf(id) {
    const {limit, repeats, next, expect} = aspectParts(id), special = this.special(next), lights = special || {};
    if (next === "call_on") { delete lights.callOn; lights.flash = SLOW; }
    if (special) return lights;
    if (next === "clear" || expect === 100) lights.green = expect ? SLOW : STEADY;
    else lights.upper = expect ? SLOW : STEADY;
    if (repeats) lights.extra = STEADY;
    if (limit) { lights.lower = STEADY; if (limit !== 40) lights.below = limit; }
    return lights;
  }
  draw() {
    const l = this.lights;
    if (this.n.shunting) this.low();
    else {
      this.cut(0, this.distant ? 30 : 46);
      this.lamp(6, 7.3, 3, "yellow", l.upper); this.lamp(16, 7.3, 3, "green", l.green);
      if (this.has("extra")) this.lamp(5, 24, 2, "white", l.extra);
      if (!this.distant) {
        this.lamp(11, 21.7, 3, "red", l.red); this.lamp(6, 38, 3, "yellow", l.lower); this.lamp(16, 38, 3, "yellow");
        if (this.has("white") || this.has("flash")) this.lamp(5, 28.6, 2, "white", l.white === undefined ? l.flash : l.white);
        if (this.has("white2")) this.lamp(17.5, 14.8, 2, "white", l.white2);
      }
      this.y = this.distant ? 30 : 46;
      if (this.has("below")) {
        this.shield(`M0 ${this.y + 1}H22v14H0Z`);
        for (const [row, v, color] of [[5, 60, "yellow"], [11, 100, "green"]]) for (const x of [4, 8.7, 13.3, 18]) this.lamp(x, this.y + row, 1.6, color, l.below === v ? STEADY : undefined);
        this.y += 15;
      }
      this.letters();
    }
    if (this.distant) this.distantBoard();
    if (this.mast) this.stand(this.warns());
  }
}

/// Main signals Hp and distant ones Vr, also both on one mast
class HvSignal extends GermanSignal {
  lightsOf(id) {
    const {limit, next, expect} = aspectParts(id), lights = this.special(next);
    if (lights) return lights;
    // over 60 the figure alone, otherwise "slow" and a figure when it is not 40
    const main = this.distant ? {} : {green:STEADY, ...(limit && limit <= 60 ? {yellow:STEADY} : {}), ...(limit && limit !== 40 ? {above:limit} : {})};
    if (!this.distant && !this.n.announces) return main;
    const slow = expect && expect <= 60, stop = next === "caution";
    return {...main, [stop || slow ? "yellowLeft" : "greenLeft"]:STEADY, [stop ? "yellowRight" : "greenRight"]:STEADY, extra:STEADY, ...(expect && expect !== 40 ? {expected:expect} : {})};
  }
  draw() {
    const l = this.lights;
    if (this.n.shunting) this.low();
    else if (!this.distant) {
      const y = this.has("above") ? 12.6 : 0, two = this.has("white");
      this.indicator("above", "white");
      this.cut(y, 42);
      this.lamp(6, y + 6.5, 2.8, "yellow"); this.lamp(16, y + 6.5, 2.8, "green", l.green);
      if (two) { this.lamp(5.5, y + 16, 2.8, "red", l.red); this.lamp(16.5, y + 16, 2.8, "red", l.red2); this.lamp(6, y + 29, 1.9, "white", l.white2); this.lamp(15, y + 23.5, 1.9, "white", l.white); }
      else this.lamp(11, y + 20.5, 2.8, "red", l.red);
      this.lamp(6, y + 35.5, 2.8, "yellow"); this.lamp(16, y + 35.5, 2.8, "yellow", l.yellow);
      this.y = y + 42;
      this.letters();
    }
    if (this.distant || this.n.announces) {
      if (!this.distant) { this.pole(4); this.y += 4; }
      const {y} = this;
      this.shield(`M0 ${y}H22V${y + 31}H0Z`);
      this.lamp(16.8, y + 5.2, 2.7, "green", l.greenRight); this.lamp(16.8, y + 12, 2.7, "yellow", l.yellowRight);
      this.lamp(5.2, y + 19, 2.7, "green", l.greenLeft); this.lamp(5.2, y + 25.8, 2.7, "yellow", l.yellowLeft);
      // the white lamp of a shortened distance and of repeating signals
      if (this.n.repeats || this.n.near && !this.distant) this.lamp(5.2, y + 6.5, 1.9, "white", l.extra);
      this.y += 31.6;
      this.indicator("expected", "yellow");
    }
    if (this.distant) this.distantBoard(true);
    if (this.mast) this.stand();
  }
}

class KsSignal extends GermanSignal {
  lightsOf(id) {
    const {limit, next, expect} = aspectParts(id), special = this.special(next);
    if (special) return special;
    const lights = next === "caution" ? {yellow:STEADY} : {green:expect ? SLOW : STEADY};
    if (expect) lights.expected = expect;
    if (limit) lights.above = limit;
    if (next !== "clear") lights.extra = STEADY;
    return lights;
  }
  draw() {
    const l = this.lights;
    if (this.n.shunting) this.low();
    else {
      this.indicator("above", "white");
      const {y} = this;
      this.cut(y, 43);
      if (!this.distant) this.lamp(11, y + 8, 3, "red", l.red);
      this.lamp(6, y + 22, 3, "green", l.green); this.lamp(16, y + 22, 3, "yellow", l.yellow);
      if (this.n.near && !this.distant) this.lamp(4, y + 5, 1.7, "white", l.extra);
      if (this.n.repeats) this.lamp(4, y + 38, 1.7, "white", l.extra);
      if (this.has("white")) { this.lamp(6.5, y + 37.5, 1.9, "white", l.white2); this.lamp(15.5, y + 32, 1.9, "white", l.white); }
      this.y = y + 43.6;
      this.letters();
      this.indicator("expected", "yellow");
    }
    if (this.distant) this.distantBoard(true);
    if (this.mast) this.stand(!this.distant && this.warns());
  }
}

class AustrianSignal extends SignalPicture {
  lightsOf(id) {
    const {limit, next, expect} = aspectParts(id);
    if (this.n.shunting) return next === "stop" ? {white:STEADY, level:STEADY} : {white:STEADY, rising:STEADY};
    if (this.n.repeats) return {row:next === "caution" ? "level" : expect ? "down" : "up"};
    if (next === "stop") return {red:STEADY};
    if (next === "call_on") return {flash:SLOW};
    if (next === "on_sight") return {red:SLOW};
    if (next === "shunting") return {red:STEADY, white:STEADY, rising:STEADY};
    const main = this.distant ? {} : {green:STEADY, ...(limit === 60 ? {green2:STEADY} : limit && limit < 60 ? {yellow:STEADY} : {}), ...(limit && limit !== 40 && limit !== 60 ? {above:limit} : {})};
    if (!this.distant && !this.n.announces) return main;
    const slow = expect && expect < 60;
    return {...main, ...(next === "caution" ? {yellowLeft:STEADY, yellowRight:STEADY} : slow ? {yellowLeft:STEADY, yellowRight:STEADY, greenLeft:STEADY} : {greenLeft:STEADY, greenRight:STEADY, ...(expect === 60 ? {yellowLeft:STEADY} : {})}),
      ...(expect && expect !== 40 && expect !== 60 ? {expected:expect} : {})};
  }
  draw() {
    const l = this.lights;
    if (this.n.repeats) this.repeating();
    else {
      if (!this.distant && !this.n.shunting) {
        this.indicator("above", "white");
        const {y} = this;
        this.cut(y, 37, 3, true);
        this.lamp(16.3, y + 6.5, 3, "green", l.green); this.lamp(16.3, y + 18.5, 3, "yellow", l.yellow); this.lamp(16.3, y + 30, 3, "green", l.green2);
        this.lamp(5.7, y + 30, 3, "red", l.red);
        if (this.has("flash")) this.lamp(5.7, y + 6.5, 2.2, "white", l.flash);
        this.y = y + 37.6;
      }
      if (this.has("white")) {
        const {y} = this;
        this.shield(`M2 ${y}H20V${y + 22}H2Z`);
        this.lamp(6.5, y + 13, 2, "white", l.white); this.lamp(15.5, y + 13, 2, "white", l.level); this.lamp(15.5, y + 6, 2, "white", l.rising);
        this.y += 22.6;
      }
      if (this.distant || this.n.announces && !this.n.shunting) {
        const {y} = this;
        this.cut(y, 23, 3, true);
        this.lamp(5.7, y + 6, 3, "yellow", l.yellowLeft); this.lamp(16.3, y + 6, 3, "yellow", l.yellowRight);
        this.lamp(5.7, y + 17, 3, "green", l.greenLeft); this.lamp(16.3, y + 13.5, 3, "green", l.greenRight);
        this.y = y + 23.6;
        this.indicator("expected", "yellow");
      }
    }
    if (this.mast) { this.pole(24); this.y += 24; }
  }
  /// Rows of white lamps show the position of the arm of the main signal
  repeating() {
    this.shield("M2 0H20V30H2Z");
    const row = (x, y, dx, dy) => { for (let i = 0; i < 5; i++) this.shape("circle", {class:"white", cx:x + i * dx, cy:y + i * dy, r:.9}); };
    if (this.lights.row) {
      row(6, 15, 0, 2.6);
      if (this.lights.row === "level") row(7.5, 12, 2.4, 0);
      else if (this.lights.row === "up") row(7, 11.5, 1.7, -2);
      else row(8, 14, 2, 2.2);
    }
    this.y = 30;
  }
}

class PolishSignal extends SignalPicture {
  lightsOf(id) {
    const {limit, repeats, next, expect} = aspectParts(id);
    if (this.n.shunting) return next === "stop" ? {blue:STEADY} : {white:STEADY};
    if (next === "stop") return {red:STEADY};
    if (next === "call_on") return {red:STEADY, white:SLOW};
    if (next === "shunting") return {white:STEADY};
    const lights = next === "clear" || expect === 100 ? {green:expect ? SLOW : STEADY} : {upper:expect ? SLOW : STEADY};
    if (repeats) lights.white = STEADY;
    if (limit) { lights.lower = STEADY; if (limit !== 40) lights.bar = limit; }
    return lights;
  }
  draw() {
    this.column(this.n.shunting ? [["blue", "blue"], ["white", "white"]] : this.distant ? [["orange", "upper"], ["green", "green"], ["white", "white"]]
      : [["green", "green"], ["orange", "upper"], ["red", "red"], ["orange", "lower"], ["white", "white"]], 7.5);
    for (const [v, color] of [[100, "green"], [60, "orange"]]) if (this.can.some(l => l.bar === v)) {
      this.shield(`M1 ${this.y + 1}H21v4H1Z`);
      if (this.lights.bar === v) this.board(color, 2, this.y + 2, 18, 2);
      this.y += 5.6;
    }
    if (this.distant && this.n.repeats) {
      // stripes count the repeating signals up to the main one, a plan does not know how many there are
      this.pole(3); this.board("white", 6, this.y + 3, 10, 10); this.board("dot", 10.2, this.y + 4.5, 1.6, 7);
      this.y += 13;
    }
    if (!this.mast) return;
    if (this.distant || this.n.shunting) this.pole(24);
    // the lowest stripe is red
    else this.striped([["red", 5], ["white", 5], ["red", 5], ["white", 4], ["red", 5]]);
    this.y += 24;
  }
}

const SIGNAL_PICTURES = {czech:CzechSignal, csd1954:Csd1954Signal, mechanical:MechanicalSignal, hv:HvSignal, ks:KsSignal, hl:HlSignal, austrian:AustrianSignal, polish:PolishSignal};
/// The signal with all its lamps. `mast` = also with its mast and boards.
const signalPicture = (n, aspect, mast) => new SIGNAL_PICTURES[(editor ? editor.p : plan).signal_system || "czech"](n, aspect, mast).finish();
