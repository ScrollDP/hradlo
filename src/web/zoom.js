"use strict";
// Zoom and movement of the plan: wheel, trackpad, fingers, buttons and the keys + - 0.
// Only the viewBox of the drawing changes, so clicks and the plan editor work at any zoom.

const ZOOM_MAX = 8;
// base = rectangle with the whole plan, k = magnification, x and y = middle of the view
const zoom = {base:[0, 0, 1, 1], k:1, x:0, y:0};
/// The editor can also zoom out, to draw next to the plan
const limitZoom = k => Math.max(editor ? .5 : 1, Math.min(ZOOM_MAX, k));
const planPoint = (x, y) => new DOMPoint(x, y).matrixTransform(canvas.getScreenCTM().inverse());

/// A redrawn plan keeps the zoom
function setView(base) { zoom.base = base; showView(); }
/// The plan has become bigger in the editor. What is visible stays where it is.
function growView(base) {
  if (goal) land();
  const r = canvas.getBoundingClientRect(), fit = ([, , w, h]) => Math.min(r.width / w, r.height / h);
  zoom.k *= fit(zoom.base) / fit(base);
  zoom.base = base;
}
/// The nearest view that is allowed
function allowed(view) {
  const [bx, by, bw, bh] = zoom.base, k = limitZoom(view.k), w = bw / k, h = bh / k;
  // the editor also shows a piece beside the plan, to draw there
  const inside = (c, from, whole, part) => {
    const middle = from + whole / 2, far = Math.abs(whole - part) / 2 + (editor ? part / 4 : 0);
    return Math.max(middle - far, Math.min(middle + far, c));
  };
  return {k, x:inside(view.x, bx, bw, w), y:inside(view.y, by, bh, h)};
}
function showView() {
  if (!canvas) return;
  Object.assign(zoom, allowed(zoom));
  const {k} = zoom, w = zoom.base[2] / k, h = zoom.base[3] / k;
  canvas.setAttribute("viewBox", [zoom.x - w / 2, zoom.y - h / 2, w, h].join(" "));
  $("#plan").classList.toggle("zoomed", k !== 1);
  // the buttons go by where the view is moving to
  const end = goal ? goal() : zoom, home = homeView(), near = (a, b) => Math.abs(a - b) < .5;
  $("#zoomAll").hidden = near(home.k * 100, end.k * 100) && near(home.x, end.x) && near(home.y, end.y);
  $("#zoomAll").textContent = plan && !editor && currentPanel() ? say("Whole panel", "Celý panel", "Ganze Ansicht") : say("Whole plan", "Celý plán", "Ganzer Plan");
  $("#zoomIn").disabled = end.k >= ZOOM_MAX; $("#zoomOut").disabled = end.k <= limitZoom(0);
  showGrid();
}
/// Dots of the editor lie on the grid to which things snap
function showGrid() {
  if (!canvas || !editor || timetable) return;
  const m = canvas.getScreenCTM(), r = canvas.getBoundingClientRect();
  let step = GRID * m.a;
  while (step < 12) step *= 2;
  canvas.style.backgroundSize = `${step}px ${step}px`;
  canvas.style.backgroundPosition = `${m.e - r.x - step / 2}px ${m.f - r.y - step / 2}px`;
}
/// The place at the given point of the screen stays where it is
function zoomBy(factor, clientX, clientY) {
  if (!canvas) return;
  stopFlight();
  const p = planPoint(clientX, clientY), g = limitZoom(zoom.k * factor) / zoom.k;
  zoom.k *= g; zoom.x = p.x - (p.x - zoom.x) / g; zoom.y = p.y - (p.y - zoom.y) / g;
  showView();
}
/// By the buttons and keys. Another press during the movement goes on from where it leads to.
function zoomMiddle(factor) {
  if (!canvas) return;
  const from = goal ? goal() : zoom, to = allowed({k:from.k * factor, x:from.x, y:from.y});
  fly(() => to, 220, t => 1 - (1 - t) ** 3);
}
function moveView(dx, dy) {
  stopFlight();
  const scale = canvas.getScreenCTM().a;
  zoom.x -= dx / scale; zoom.y -= dy / scale;
  showView();
}
/// Moves the plan only when the place is not in sight
function showPlace([x, y]) {
  const p = new DOMPoint(x, y).matrixTransform(canvas.getScreenCTM()), r = $("#plan").getBoundingClientRect();
  if (p.x > r.left + 40 && p.x < r.right - 40 && p.y > r.top + 40 && p.y < r.bottom - 40) return;
  stopFlight();
  zoom.x = x; zoom.y = y;
  showView();
}
const zoomAll = () => fly(() => allowed(homeView()), 450);

// --- the view flies, so that one can see which part of the plan it is
let flight = 0, goal = null;                         // the next step of it and where it ends
function stopFlight() {
  cancelAnimationFrame(flight); flight = 0; goal = null;
  $("#plan").classList.remove("flying");
}
/// Shows the end of the flight at once
function land() {
  const to = goal();
  stopFlight();
  Object.assign(zoom, to);
  showView();
}
/// Zooms from the present view to another one. Only the view moves, tracks change their colors at once as
/// always. Until the end a click on the plan does nothing, see `.flying` in panel.css.
function fly(where, time, ease = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2) {
  stopFlight();
  if (!canvas) return;
  goal = where;
  const from = {k:zoom.k, x:zoom.x, y:zoom.y}, to = goal(), ratio = to.k / from.k, same = Math.abs(ratio - 1) < .01, began = performance.now(), drawing = editor;
  if (calm.matches || same && Math.hypot(to.x - from.x, to.y - from.y) < 1) return land();
  const step = now => {
    const t = Math.max(0, now - began) / time, eased = ease(Math.min(1, t));
    // the editor has been opened or closed meanwhile
    if (editor !== drawing) { stopFlight(); return showView(); }
    if (t >= 1) return land();
    // the magnification grows evenly and the middle moves with it, so the panel never leaves the view
    const k = from.k * ratio ** eased, part = same ? eased : (1 / from.k - 1 / k) / (1 / from.k - 1 / to.k);
    Object.assign(zoom, {k, x:from.x + (to.x - from.x) * part, y:from.y + (to.y - from.y) * part});
    flight = requestAnimationFrame(step);
    showView();
  };
  $("#plan").classList.add("flying");
  step(began);
}
/// To a panel, from the view `from`
function flyHome(from, time) {
  stopFlight();
  Object.assign(zoom, from);
  fly(() => allowed(homeView()), time);
}

{
  const area = $("#plan"), fingers = new Map();
  let drag = null, moved = false, gesture = 1;

  area.addEventListener("wheel", e => {
    if (!canvas || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    // nothing more to zoom out: let the page scroll
    if (e.deltaY > 0 && zoom.k <= limitZoom(0) && !e.ctrlKey) return;
    e.preventDefault();
    const d = Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 20 : 1)));
    // browsers report a pinch on a trackpad as a wheel with Ctrl and small steps
    zoomBy(Math.exp(-d * (e.ctrlKey ? .01 : .002)), e.clientX, e.clientY);
  }, {passive:false});

  // a pinch on a trackpad in the application window on macOS
  area.addEventListener("gesturestart", e => { e.preventDefault(); gesture = 1; });
  area.addEventListener("gesturechange", e => {
    e.preventDefault();
    if (!fingers.size && canvas) zoomBy(e.scale / gesture, e.clientX, e.clientY);
    gesture = e.scale;
  });

  area.addEventListener("pointerdown", e => {
    moved = false;
    if (!canvas || e.button > 1) return;
    // the editor needs the left button itself, except on an empty place
    const busy = editor && !timetable && (editor.tool !== "select" || editor.drag);
    if (busy && e.button !== 1) return;
    if (e.pointerType === "touch") fingers.set(e.pointerId, [e.clientX, e.clientY]);
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, on:false};
    // the editor has just redrawn the plan, the touched element is gone
    if (editor) area.setPointerCapture(e.pointerId);
  });
  area.addEventListener("pointermove", e => {
    if (fingers.has(e.pointerId)) {
      const before = [...fingers.values()];
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.size === 2) {
        const now = [...fingers.values()], size = ([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
        const middle = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], from = middle(before), to = middle(now);
        moved = true;
        moveView(to[0] - from[0], to[1] - from[1]);
        zoomBy(size(now) / size(before), ...to);
        return;
      }
    }
    // released where this page could not see it
    if (!e.buttons) end(e);
    if (!drag || drag.id !== e.pointerId || zoom.k === 1 && !editor) return;
    // a small movement is still a click
    if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    if (!drag.on) { drag.on = moved = true; area.setPointerCapture(e.pointerId); area.classList.add("moving"); }
    moveView(e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const end = e => {
    fingers.delete(e.pointerId);
    if (drag && drag.id === e.pointerId) { drag = null; area.classList.remove("moving"); }
  };
  // the button may be released anywhere, not only over the plan
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  // moving the plan must not throw the switch under the pointer
  area.addEventListener("click", e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  // a switch or signal reached by the keyboard has to be visible
  area.addEventListener("focusin", e => {
    if (!e.target.matches(":focus-visible")) return;
    const r = e.target.getBoundingClientRect(), a = area.getBoundingClientRect();
    if (r.x >= a.x && r.right <= a.right && r.y >= a.y && r.bottom <= a.bottom) return;
    const p = planPoint(r.x + r.width / 2, r.y + r.height / 2);
    stopFlight();
    zoom.x = p.x; zoom.y = p.y; showView();
  });
  new ResizeObserver(showGrid).observe(area);

  $("#zoomIn").onclick = () => zoomMiddle(1.4);
  $("#zoomOut").onclick = () => zoomMiddle(1 / 1.4);
  $("#zoomAll").onclick = zoomAll;
  addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input,select,textarea,dialog")) return;
    if (e.key === "+" || e.key === "=") zoomMiddle(1.4);
    else if (e.key === "-") zoomMiddle(1 / 1.4);
    else if (e.key === "0") zoomAll();
  });
}
