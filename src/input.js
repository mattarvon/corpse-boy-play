// Input: keyboard, mouse and touch, collapsed into a per-frame snapshot IN.
//   IN.mu / IN.mv: movement in world axes (-1..1): mu = along the street (pedal / brake), mv = across it (+ = toward the viewer)
//   IN.throw: auto-aimed throw   IN.throwAt: {x, y} screen point to throw at (tap / click)   IN.nuke, IN.cycle, IN.pause
//   IN.start / IN.tap / IN.up / IN.down: menu edges
import { VIEW } from './core.js';

export const IN = { mu: 0, mv: 0, throw: false, throwStreet: false, throwAt: null, nuke: false, cycle: false, start: false, pause: false, up: false, down: false, left: false, right: false, tap: null, stick: null, touchUsed: false };
const held = new Set(), pressed = new Set();
const K = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  throw: ['KeyJ', 'KeyZ', 'Space'], throwStreet: ['KeyK', 'KeyX'], nuke: ['KeyN', 'KeyB'], cycle: ['KeyQ', 'KeyC', 'Tab'],
  start: ['Enter', 'Space', 'KeyJ', 'KeyZ'], pause: ['KeyP', 'Escape'],
};
const any = (list, set) => list.some(k => set.has(k));
addEventListener('keydown', e => {
  if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (!held.has(e.code)) pressed.add(e.code);
  held.add(e.code);
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());

// --- touch layout (logical px; recomputed from VIEW each frame) ----------------------
export function buttons() {
  const w = VIEW.w, h = VIEW.h, r = Math.round(Math.min(46, h * 0.13));
  return [
    { id: 'throw', x: w - r - 10, y: h - r - 10, r, label: 'THROW' },
    { id: 'nuke', x: w - r * 2.9 - 10, y: h - r * 0.75 - 8, r: Math.round(r * 0.62), label: 'SUNDAY' },
    { id: 'cycle', x: w - r * 0.9 - 10, y: h - r * 2.75 - 10, r: Math.round(r * 0.58), label: 'PAPER' },
  ];
}
let toLogical = (cx, cy) => ({ x: cx, y: cy });
export function setMapper(fn) { toLogical = fn; }
const touches = new Map();          // id -> {role: 'stick'|'btn'|'aim', ox, oy, x, y, btn}
const btnEdge = new Set();
let tapPos = null, aimPos = null;
const hitBtn = p => buttons().find(b => Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 6);

function onStart(e) {
  e.preventDefault(); IN.touchUsed = true;
  for (const t of e.changedTouches) {
    const p = toLogical(t.clientX, t.clientY);
    tapPos = p;
    const b = hitBtn(p);
    if (b) { touches.set(t.identifier, { role: 'btn', btn: b.id }); btnEdge.add(b.id); continue; }
    if (p.x < VIEW.w * 0.45) touches.set(t.identifier, { role: 'stick', ox: p.x, oy: p.y, x: p.x, y: p.y });
    else { touches.set(t.identifier, { role: 'aim' }); aimPos = p; }
  }
}
function onMove(e) {
  e.preventDefault();
  for (const t of e.changedTouches) {
    const s = touches.get(t.identifier); if (!s || s.role !== 'stick') continue;
    const p = toLogical(t.clientX, t.clientY); s.x = p.x; s.y = p.y;
    const R = 26, dx = s.x - s.ox, dy = s.y - s.oy, d = Math.hypot(dx, dy);
    if (d > R) { s.ox = s.x - dx / d * R; s.oy = s.y - dy / d * R; }   // the stick base follows the thumb
  }
}
function onEnd(e) { for (const t of e.changedTouches) touches.delete(t.identifier); }
export function bindTouch(el) {
  el.addEventListener('touchstart', onStart, { passive: false });
  el.addEventListener('touchmove', onMove, { passive: false });
  el.addEventListener('touchend', onEnd); el.addEventListener('touchcancel', onEnd);
  el.addEventListener('mousedown', e => { const p = toLogical(e.clientX, e.clientY); tapPos = p; if (!IN.touchUsed) aimPos = p; });
}

let scripted = null;
export function setScripted(s) { scripted = s; }

export function pollInput() {
  const kb = (n) => any(K[n], held), ed = (n) => any(K[n], pressed);
  let mu = (kb('right') ? 1 : 0) - (kb('left') ? 1 : 0);
  let mv = (kb('down') ? 1 : 0) - (kb('up') ? 1 : 0);
  IN.stick = null;
  for (const s of touches.values()) {
    if (s.role !== 'stick') continue;
    const dx = (s.x - s.ox) / 26, dy = (s.y - s.oy) / 26;
    IN.stick = { ox: s.ox, oy: s.oy, x: s.x, y: s.y };
    // screen direction -> world axes (sx = u + v, sy = (v - u) / 2)
    let du = (dx - 2 * dy) / 2, dv = (dx + 2 * dy) / 2;
    const m = Math.hypot(du, dv), mag = Math.min(1, Math.hypot(dx, dy));
    if (m > 0.05) { mu = du / m * mag; mv = dv / m * mag; }
  }
  const btnHeld = id => [...touches.values()].some(s => s.role === 'btn' && s.btn === id);
  IN.mu = mu; IN.mv = mv;
  IN.throw = ed('throw') || btnEdge.has('throw') || (btnHeld('throw') && IN.autoFire);
  IN.throwStreet = ed('throwStreet');
  IN.throwAt = aimPos; aimPos = null;
  IN.nuke = ed('nuke') || btnEdge.has('nuke');
  IN.cycle = ed('cycle') || btnEdge.has('cycle');
  IN.pause = ed('pause');
  IN.start = ed('start') || !!tapPos;
  IN.tap = tapPos; tapPos = null;
  IN.up = ed('up'); IN.down = ed('down'); IN.left = ed('left'); IN.right = ed('right');
  IN.holdThrow = btnHeld('throw') || kb('throw');
  pressed.clear(); btnEdge.clear();
  if (scripted) { Object.assign(IN, { throw: false, throwStreet: false, throwAt: null, nuke: false, cycle: false, start: false, tap: null, up: false, down: false }, scripted); }
}
