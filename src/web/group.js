"use strict";
// Several things of the plan chosen together in the editor and moved as one, such as a whole station.
//
// A group is a set of keys: "signals.3", "switches.1.0" (a symbol of a switch) and "sections.4.0.2", a point
// of a track. Tracks that lead out of the group have only some of their points in it. Those stretch and get a
// bend where the group moves aside, so that everything stays connected.

const PLACED = ["signals", "distant_signals", "labels", "arrows", "turntables"];
/// The least straight piece of a track on both sides of a bend
const STUB = 12;

/// Everything that can be in a group: its key and its place
const placesOf = p => [
  ...p.switches.flatMap((v, i) => v.symbols.map((m, z) => ({key:`switches.${i}.${z}`, at:[m.x, m.y]}))),
  ...PLACED.flatMap(list => (p[list] || []).map((o, i) => ({key:`${list}.${i}`, at:[o.x, o.y]}))),
  ...(p.structures || []).map((t, i) => { const all = t.lines.flat(); return {key:`structures.${i}`, at:[0, 1].map(k => all.reduce((s, b) => s + b[k], 0) / all.length)}; }),
  ...p.sections.flatMap((u, i) => u.lines.flatMap((c, l) => c.map((at, k) => ({key:`sections.${i}.${l}.${k}`, at}))))];
/// Keys of one thing as it is clicked on the plan
const keysOf = (p, {list, i, z}) => list === "sections" ? p.sections[i].lines.flatMap((c, l) => c.map((b, k) => `sections.${i}.${l}.${k}`)) : [list === "switches" ? `switches.${i}.${z || 0}` : `${list}.${i}`];

/// What lies in the rectangle between two corners. Switches that touch each other stay together, and the ends
/// of tracks go with the switch, table or track to which they are joined.
function groupIn(p, [ax, ay], [bx, by]) {
  const inside = ([x, y]) => x >= Math.min(ax, bx) && x <= Math.max(ax, bx) && y >= Math.min(ay, by) && y <= Math.max(ay, by);
  const places = placesOf(p), group = new Set(places.filter(o => inside(o.at)).map(o => o.key));
  const symbols = p.switches.flatMap((v, i) => v.symbols.map((m, z) => ({key:`switches.${i}.${z}`, spots:[[m.x, m.y], ...legEnds(m)]})));
  const meet = (a, b) => a.some(k => b.some(l => gapOf(k, l) <= MEET));
  for (let more = true; more;) {
    more = false;
    for (const s of symbols) if (!group.has(s.key) && symbols.some(o => group.has(o.key) && meet(o.spots, s.spots))) { group.add(s.key); more = true; }
  }
  const points = places.filter(o => o.key.startsWith("sections.")), ends = new Set();
  p.sections.forEach((u, i) => u.lines.forEach((c, l) => { ends.add(`sections.${i}.${l}.0`); ends.add(`sections.${i}.${l}.${c.length - 1}`); }));
  const bound = new Set();
  for (const o of points) {
    const s = symbols.find(s => meet(s.spots, [o.at]));
    const t = (p.turntables || []).findIndex(t => ends.has(o.key) && Math.abs(gapOf(o.at, [t.x, t.y]) - t.radius) < MEET);
    if (!s && t < 0) continue;
    bound.add(o.key);
    if (group.has(s ? s.key : `turntables.${t}`)) group.add(o.key); else group.delete(o.key);
  }
  for (const o of points) if (!bound.has(o.key) && !group.has(o.key) && points.some(q => q !== o && group.has(q.key) && (ends.has(o.key) || ends.has(q.key)) && gapOf(q.at, o.at) <= MEET)) group.add(o.key);
  return group;
}

const isAtSwitch = (p, at) => p.switches.some(v => v.symbols.some(m => [[m.x, m.y], ...legEnds(m)].some(l => gapOf(l, at) <= MEET)));
const isAtTable = (p, at) => (p.turntables || []).some(t => Math.abs(gapOf(at, [t.x, t.y]) - t.radius) < MEET);
/// Things on the straight piece of a track from `a` to `b`, in the order from `a`
function thingsOn(p, group, a, b) {
  const found = [], add = (at, key) => {
    const q = nearestOn(at, a, b);
    if (gapOf(q, at) <= 3 && gapOf(q, a) > .5 && gapOf(q, b) > .5) found.push({at:q, moved:group.has(key), item:key, keys:[key], far:gapOf(q, a)});
  };
  p.switches.forEach((v, i) => v.symbols.forEach((m, z) => {
    if (gapOf(nearestOn([m.x, m.y], a, b), [m.x, m.y]) <= MEET) for (const at of [[m.x, m.y], ...legEnds(m)]) add(at, `switches.${i}.${z}`);
  }));
  for (const list of ["signals", "distant_signals", "arrows"]) (p[list] || []).forEach((o, i) => add([o.x, o.y], `${list}.${i}`));
  return found.sort((x, y) => x.far - y.far);
}
/// Tracks as they go through more sections: a place where only two of them meet is a joint inside of one.
/// `parts` says to which lines the pieces between the joints belong.
function throughTracks(p, group) {
  const lines = p.sections.flatMap((u, i) => u.lines.map((c, l) => ({i, l, points:c.map((at, k) => ({at, keys:[`sections.${i}.${l}.${k}`], moved:group.has(`sections.${i}.${l}.${k}`)}))})));
  const end = (n, last) => n.points[last ? n.points.length - 1 : 0];
  const next = (n, last) => {
    const e = end(n, last), near = lines.flatMap(o => o.points.filter(q => q !== e && gapOf(q.at, e.at) <= MEET).map(q => ({o, q})));
    if (near.length !== 1 || near[0].o === n || near[0].q.moved !== e.moved || isAtSwitch(p, e.at) || isAtTable(p, e.at)) return null;
    const {o, q} = near[0];
    return q === end(o, false) ? {n:o, last:false} : q === end(o, true) ? {n:o, last:true} : null;
  };
  const used = new Set(), tracks = [];
  for (const first of lines) if (!used.has(first)) {
    // to one end of the whole track, unless it goes round
    let n = first, last = false;
    for (const seen = new Set([n]); ;) { const o = next(n, last); if (!o || seen.has(o.n)) break; seen.add(o.n); n = o.n; last = !o.last; }
    const track = {points:[], parts:[]};
    for (let from = last; n && !used.has(n);) {
      used.add(n);
      const own = from ? [...n.points].reverse() : [...n.points], joint = track.points[track.points.length - 1];
      if (joint) { joint.joint = true; joint.keys = [...joint.keys, ...own.shift().keys]; }
      track.points.push(...own.map(o => ({...o}))); track.parts.push({i:n.i, l:n.l, back:from});
      const o = next(n, !from);
      [n, from] = o ? [o.n, o.last] : [null, false];
    }
    tracks.push(track);
  }
  return tracks;
}
const axisOf = (a, b) => Math.abs(a[1] - b[1]) < .5 ? 0 : Math.abs(a[0] - b[0]) < .5 ? 1 : null;
/// Points of the track with the things that lie between the group and the rest
const pointsOf = (p, group, points, any = points.some(o => o.moved)) => points.flatMap((o, k) => {
  const next = points[k + 1], between = next && !(o.moved && next.moved) && gapOf(o.at, next.at) ? thingsOn(p, group, o.at, next.at) : [];
  if (!between.length || o.moved === next.moved && !between.some(t => t.moved && (any || t.item.startsWith("switches.")))) return [o];
  return [o, ...between];
});
/// The parts of tracks that belong to the group, for tracks that are not whole in it
const partsOf = (p, group) => throughTracks(p, group).flatMap(({points}) => {
  const all = pointsOf(p, group, points), runs = [];
  if (all.every(o => o.moved)) return [];
  all.forEach((o, k) => { if (o.moved) { if (k && all[k - 1].moved) runs[runs.length - 1].push(o.at); else runs.push([o.at]); } });
  return runs.filter(r => r.length > 1);
});

/// The way from the last moved point `points[from]` out of the group to the first thing that has to stay in its
/// place. Joints of sections in between only slide along the track, with `loose` signals too. An older bend is
/// taken away, so that a group moved more times does not leave stairs behind.
function wayOut(p, group, points, from, d, loose) {
  const start = points[from], first = points[from + d], axis = axisOf(start.at, first.at);
  if (axis === null) return {end:start, fixed:first, axis, slid:[], to:from + d};
  const way = Math.sign(first.at[axis] - start.at[axis]), straight = (a, b) => axisOf(a, b) === axis && Math.sign(b[axis] - a[axis]) === way;
  // a corner to which nothing else is joined, it can be a joint too
  const plain = o => !o.item && !isAtSwitch(p, o.at) && p.sections.flatMap(u => u.lines).flat().filter(q => gapOf(q, o.at) <= MEET).length === o.keys.length;
  const turns = (a, b, c) => Math.abs((b.at[0] - a.at[0]) * (c.at[1] - b.at[1]) - (b.at[1] - a.at[1]) * (c.at[0] - b.at[0])) > .02 * gapOf(a.at, b.at) * gapOf(b.at, c.at);
  const slid = [], stays = o => o.item ? o.item.startsWith("switches.") || !loose : !o.joint;
  // things on a piece whose ends are both outside are not among the points yet
  const outside = [];
  for (let k = from + d; points[k]; k += d) {
    const before = points[k - d], now = points[k];
    if (k !== from + d && !before.item && !now.item && gapOf(before.at, now.at)) outside.push(...thingsOn(p, group, before.at, now.at).map(o => ({...o, to:k})));
    outside.push({...now, to:k});
    if (now.moved) break;
  }
  for (let n = 0; n < outside.length; n++) {
    const o = outside[n];
    if (o.moved) return {inside:true, to:o.to};
    const next = outside[n + 1];
    if (!stays(o) && next && (next.item || straight(o.at, next.at) || o.item)) { slid.push(o); continue; }
    // an older bend: a corner, a slanted piece with nothing but joints and signals, and a corner back to the same way
    if (next && plain(o) && axisOf(o.at, next.at) === null) {
      let m = n + 1;
      while (outside[m + 1] && !outside[m].moved && (outside[m].joint || outside[m].item && !outside[m].item.startsWith("switches.")) && !turns(o, outside[m], outside[m + 1])) m++;
      const c = outside[m], after = outside[m + 1];
      if (c && after && !c.moved && plain(c) && straight(c.at, after.at)) { slid.push(...outside.slice(n, m + 1).filter(q => q.joint || q.item)); n = m; continue; }
    }
    return {end:start, fixed:o, axis, way, slid, to:o.to};
  }
  const last = outside[outside.length - 1];
  return {end:start, fixed:last, axis, way, slid:slid.filter(o => o !== last), to:last.to};
}

/// Moves the group by whole steps of the grid. Returns the new plan, the group in it and what is wrong:
/// a text when some track has no room for a bend. Before that the group takes more of such a track with
/// it: signals, corners and ends of sections, but never a switch. At last signals get into the bend.
function moveGroup(p, group, dx, dy) {
  let result = null;
  for (const loose of [false, true]) for (let own = group, turn = 0; turn < 20; turn++) {
    result = shifted(p, own, dx, dy, loose);
    if (!result.tight.length) return {p:result.p, group:result.group, wrong:null};
    const more = result.tight.flatMap(o => nextOn(p, own, o));
    if (!more.length) break;
    own = new Set([...own, ...more]);
  }
  return {p:result.p, group:result.group, wrong:say("The tracks that lead out have no room for a bend.", "Koleje, které vedou ven, nemají místo na ohyb.", "Die hinausführenden Gleise haben keinen Platz für einen Bogen.")};
}
/// The point of a track and what belongs to it: ends of other tracks and signals. Empty at a switch or a table.
const nextOn = (p, group, {at, keys}) => isAtSwitch(p, at) || isAtTable(p, at) ? []
  : [...keys, ...placesOf(p).filter(o => /^(sections|signals|distant_signals|arrows)/.test(o.key) && gapOf(o.at, at) <= 8).map(o => o.key)].filter(k => !group.has(k));
function shifted(p, group, dx, dy, loose) {
  const after = copy(p), now = new Set([...group].filter(k => !k.startsWith("sections."))), links = [], tracks = [];
  const by = o => { o.x += dx; o.y += dy; }, moved = ([x, y]) => [x + dx, y + dy];
  after.switches.forEach((v, i) => v.symbols.forEach((m, z) => { if (group.has(`switches.${i}.${z}`)) by(m); }));
  for (const list of PLACED) (after[list] || []).forEach((o, i) => { if (group.has(`${list}.${i}`)) { by(o); if (o.tracks) o.tracks.forEach(by); } });
  (after.structures || []).forEach((t, i) => { if (group.has(`structures.${i}`)) t.lines = t.lines.map(c => c.map(moved)); });
  // a panel goes with the group when it shows nothing else
  const places = placesOf(p);
  for (const a of after.panels || []) {
    const shown = places.filter(({at:[x, y]}) => x >= a.x && x <= a.x + a.width && y >= a.y && y <= a.y + a.height);
    if (shown.length && shown.every(o => group.has(o.key))) by(a);
  }
  for (const track of throughTracks(p, group)) {
    if (!track.points.some(o => o.moved) && !pointsOf(p, group, track.points).some(o => o.moved)) {
      track.points.forEach(o => o.after = o.at); track.whole = track.points; tracks.push(track); continue;
    }
    const points = pointsOf(p, group, track.points), gone = new Set(), found = [], inside = points.map(() => false);
    // what lies between two parts of the group goes with them
    points.forEach((o, k) => { if (o.moved) for (const d of [1, -1]) if (points[k + d] && !points[k + d].moved) {
      const out = wayOut(p, group, points, k, d, loose);
      if (out.inside) for (let m = k + d; m !== out.to; m += d) inside[m] = true;
    } });
    points.forEach((o, k) => { if (inside[k]) o.moved = true; });
    for (let k = 0; k < points.length; k++) if (points[k].moved) for (const d of [1, -1]) {
      if (!points[k + d] || points[k + d].moved) continue;
      const out = wayOut(p, group, points, k, d, loose);
      const passed = []; for (let m = k + d; m !== out.to; m += d) passed.push(points[m]);
      // what is on the way is put back on the new track later
      if (out.fixed.item && !points.includes(out.fixed) && points[out.to] !== out.fixed) {
        const same = points[out.to].item === out.fixed.item && gapOf(points[out.to].at, out.fixed.at) < .5;
        if (same) out.fixed = points[out.to]; else { const add = {...out.fixed}; points.splice(d > 0 ? out.to : out.to + 1, 0, add); out.fixed = add; if (d < 0) k++; }
      } else out.fixed = points[out.to];
      passed.forEach(o => gone.add(o));
      const link = {end:points[d < 0 ? points.indexOf(out.end) : k], fixed:out.fixed, axis:out.axis, way:out.way, slid:out.slid, d};
      links.push(link); found.push(link);
    }
    points.forEach(o => o.after = o.moved ? moved(o.at) : o.at);
    track.whole = points.filter(o => !gone.has(o)); track.links = found; tracks.push(track);
  }
  const tight = bend(links);
  for (const track of tracks) {
    let all = track.whole;
    for (const {end, fixed, path, slid} of track.links || []) {
      const k = all.indexOf(end), m = all.indexOf(fixed), way = m > k ? path : [...path].reverse();
      const between = [...way.slice(1, -1).filter(c => !slid.some(o => !o.item && gapOf(o.after, c) < .5)).map(after => ({after, keys:[]})), ...slid];
      const from = way[0], to = way[way.length - 1], along = o => (o.after[0] - from[0]) * (to[0] - from[0]) + (o.after[1] - from[1]) * (to[1] - from[1]);
      between.sort((a, b) => along(a) - along(b));
      all = [...all.slice(0, Math.min(k, m) + 1), ...between, ...all.slice(Math.max(k, m))];
    }
    for (const o of all) if (o.item && !o.moved && !o.item.startsWith("switches.") && gapOf(o.after, o.at) > .01) { const [list, i] = o.item.split("."); [after[list][i].x, after[list][i].y] = o.after; }
    // things on the track are no points of it, unless the track bends there
    const line = all.filter((o, k) => {
      const [a, b] = [all[k - 1], all[k + 1]];
      return !o.item || !a || !b || Math.abs((b.after[0] - a.after[0]) * (o.after[1] - a.after[1]) - (b.after[1] - a.after[1]) * (o.after[0] - a.after[0])) > .01 * gapOf(a.after, b.after);
    });
    let k = 0;
    for (const {i, l, back} of track.parts) {
      const own = [line[k++]];
      while (k < line.length) { own.push(line[k]); if (line[k].joint) break; k++; }
      if (back) own.reverse();
      after.sections[i].lines[l] = own.map(o => o.after);
      own.forEach((o, n) => { if (o.moved) now.add(`sections.${i}.${l}.${n}`); });
    }
  }
  return {p:after, group:now, tight};
}
/// Finds the path for the pieces between the group and the rest. Returns the points outside where there is no room.
function bend(links) {
  const tight = [], waiting = new Map();
  const put = (link, corners) => {
    const {end, fixed, axis, slid} = link, a = fixed.after, b = end.after;
    link.path = [a, ...corners, b];
    // a joint keeps its place along the track when it can, its height is that of the new track
    for (const o of slid) {
      const low = Math.min(a[axis], b[axis]) + MEET, high = Math.max(a[axis], b[axis]) - MEET, part = (o.at[axis] - fixed.at[axis]) / (end.at[axis] - fixed.at[axis] || 1);
      const s = o.at[axis] >= low && o.at[axis] <= high ? o.at[axis] : a[axis] + part * (b[axis] - a[axis]);
      const k = Math.max(1, link.path.findIndex((q, n) => n && (q[axis] - s) * (link.path[n - 1][axis] - s) <= 0)), [q, r] = [link.path[k - 1], link.path[k]];
      const side = q[1 - axis] + (r[1 - axis] - q[1 - axis]) * (r[axis] === q[axis] ? 0 : (s - q[axis]) / (r[axis] - q[axis]));
      o.after = axis ? [side, s] : [s, side];
      // a joint next to a corner is the corner itself
      const corner = !o.item && corners.find(c => gapOf(c, o.after) <= MEET);
      if (corner) o.after = [...corner];
    }
    // the path goes from the group outwards
    link.path.reverse();
  };
  for (const link of links) {
    const a = link.fixed.after, b = link.end.after, o = [0, 1].map(k => link.end.at[k] - link.fixed.at[k]), v = [b[0] - a[0], b[1] - a[1]], k = link.axis;
    put(link, []);
    if (k !== null) {
      const way = -link.way, side = v[1 - k], slope = k ? Math.abs(side) * 2 : Math.abs(side) / 2, edge = STUB + slope / 2;
      if (Math.abs(side) < .5) { if (v[k] * way < 1) tight.push(link.fixed); continue; }
      if (v[k] * way < 2 * edge) { tight.push(link.fixed); continue; }
      const key = `${k} ${way}`;
      if (!waiting.has(key)) waiting.set(key, []);
      // both ends of the room for the middle of the bend, counted along the way to the group
      waiting.get(key).push({link, k, way, slope, from:a[k] * way + edge, to:b[k] * way - edge});
      continue;
    }
    // a slanted piece keeps its direction at both ends and gets a level one in the middle
    const part = v[1] / o[1], level = v[0] - part * o[0];
    if (Math.abs(level) < .5 && part > 0) continue;
    if (part * Math.hypot(...o) < 2 * MEET || level * o[0] < 0) { tight.push(link.fixed); continue; }
    const c = [a[0] + o[0] * part / 2, a[1] + o[1] * part / 2];
    put(link, [c, [c[0] + level, c[1]]]);
  }
  // tracks next to each other bend at the same place, otherwise they would cross. As near to the group as it goes.
  for (const all of waiting.values()) for (let left = all.sort((x, y) => x.to - y.to); left.length;) {
    const middle = left[0].to;
    for (const {link, k, way, slope} of left.filter(w => w.from <= middle)) {
      const at = (along, end) => k ? [end[0], along * way] : [along * way, end[1]];
      put(link, [at(middle - slope / 2, link.fixed.after), at(middle + slope / 2, link.end.after)]);
    }
    left = left.filter(w => w.from > middle);
  }
  return tight;
}
/// Takes the group out of the plan. A track that only leads out of it stays.
function deleteGroup(p, group) {
  const whole = p.sections.map((u, i) => keysOf(p, {list:"sections", i}).every(k => group.has(k)));
  p.sections = p.sections.filter((u, i) => !whole[i]);
  p.switches.forEach((v, i) => v.symbols = v.symbols.filter((m, z) => !group.has(`switches.${i}.${z}`)));
  p.switches = p.switches.filter(v => v.symbols.length);
  for (const list of [...PLACED, "structures"]) if (p[list]) p[list] = p[list].filter((o, i) => !group.has(`${list}.${i}`));
}
