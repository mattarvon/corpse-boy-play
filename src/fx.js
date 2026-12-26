// Particles, ground decals and floating text, all in world space (u, v, z). Dead Alive volumes of blood.
import { G, PAL, FIRE, fxr, sx, sy, OPT } from './core.js';
import { spr } from './sprites.js';

const MAX_PARTS = OPT.fxlite ? 500 : 1600, MAX_DECALS = 700, MAX_GIBS = 140;
export function resetFx() { G.parts = []; G.decals = []; G.texts = []; G.gibs = []; }
export function part(p) { if (G.parts.length < MAX_PARTS) G.parts.push(p); }
export function decal(d) { G.decals.push(d); if (G.decals.length > MAX_DECALS) G.decals.splice(0, G.decals.length - MAX_DECALS); }
export function text(u, v, s, col = '#fff', life = 60, big = false) { G.texts.push({ u, v, z: 30, s, col, life, max: life, big }); }

const BL = [PAL.blood, PAL.blood, PAL.bloodD, PAL.bloodL, '#7a0a10'];
export function blood(u, v, n, { z = 12, speed = 2.4, up = 2.6, dir = null, spread = Math.PI } = {}) {
  for (let i = 0; i < n; i++) {
    const a = dir === null ? fxr() * 6.283 : dir + (fxr() - 0.5) * spread, s = speed * (0.3 + fxr());
    part({ k: 'b', u, v, z: z + fxr() * 4, vu: Math.cos(a) * s, vv: Math.sin(a) * s, vz: up * (0.4 + fxr()), col: BL[(fxr() * 5) | 0], life: 200, sz: fxr() < 0.25 ? 2 : 1 });
  }
}
const GIBK = ['meat', 'meat', 'bone', 'eye', 'hand', 'ribs'];
export function gibs(u, v, n, { z = 14, speed = 2.4, kinds = GIBK } = {}) {
  for (let i = 0; i < n; i++) {
    const a = fxr() * 6.283, s = speed * (0.4 + fxr());
    part({ k: 'g', u, v, z: z + fxr() * 6, vu: Math.cos(a) * s, vv: Math.sin(a) * s, vz: 2 + fxr() * 3, gk: kinds[(fxr() * kinds.length) | 0], rot: (fxr() * 4) | 0, spin: 0, life: 400 });
  }
}
export function puddle(u, v, size = 1) { decal({ k: 'pool', u, v, r: (6 + fxr() * 6) * size, seed: (fxr() * 1e6) | 0, a: 0 }); }
export function smoke(u, v, n = 4, z = 6, col = '#3a3434') { for (let i = 0; i < n; i++) part({ k: 's', u: u + (fxr() - 0.5) * 8, v: v + (fxr() - 0.5) * 8, z: z + fxr() * 6, vu: (fxr() - 0.5) * 0.5, vv: (fxr() - 0.5) * 0.5, vz: 0.4 + fxr() * 0.5, col, life: 50 + fxr() * 40, size: 2 + fxr() * 3 }); }
export function fire(u, v, n = 3, z = 2) { for (let i = 0; i < n; i++) part({ k: 'f', u: u + (fxr() - 0.5) * 8, v: v + (fxr() - 0.5) * 8, z: z + fxr() * 4, vu: (fxr() - 0.5) * 0.4, vv: (fxr() - 0.5) * 0.4, vz: 0.6 + fxr() * 0.9, life: 18 + fxr() * 20 }); }
export function sparks(u, v, n = 6, z = 8, col = '#ffe2a0') { for (let i = 0; i < n; i++) { const a = fxr() * 6.28, s = 1 + fxr() * 2.5; part({ k: 'sp', u, v, z, vu: Math.cos(a) * s, vv: Math.sin(a) * s, vz: fxr() * 2.5, col, life: 16 + fxr() * 12 }); } }
// the big one: a body coming apart
export function splatter(u, v, power = 1, { z = 14, kinds = GIBK } = {}) {
  blood(u, v, Math.round(70 * power), { z, speed: 3.2 * Math.sqrt(power), up: 3.4 });
  gibs(u, v, Math.round(6 * power + 2), { z, speed: 2.6 * Math.sqrt(power), kinds });
  for (let i = 0; i < 2 + power * 2; i++) puddle(u + (fxr() - 0.5) * 22 * power, v + (fxr() - 0.5) * 22 * power, 0.8 + fxr() * power);
  // a fountain that keeps going for a moment
  part({ k: 'fount', u, v, z: z * 0.6, life: Math.round(26 * power), n: Math.round(3 * power) + 1 });
}

export function updateFx() {
  const P = G.parts;
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i]; p.life--;
    if (p.k === 'fount') { blood(p.u, p.v, p.n, { z: p.z, speed: 0.9, up: 4.2 }); if (p.life <= 0) P.splice(i, 1); continue; }
    p.u += p.vu; p.v += p.vv; p.z += p.vz;
    if (p.k === 'b' || p.k === 'g' || p.k === 'sp') p.vz -= 0.22;
    if (p.k === 's') { p.vz *= 0.98; p.size += 0.06; }
    if (p.k === 'f') p.vz *= 0.97;
    if (p.z <= 0 && (p.k === 'b' || p.k === 'g')) {
      if (p.k === 'b') { if (fxr() < 0.5) decal({ k: 'drop', u: p.u, v: p.v, col: p.col, sz: p.sz }); P.splice(i, 1); continue; }
      p.z = 0; p.vz *= -0.35; p.vu *= 0.6; p.vv *= 0.6;
      if (Math.abs(p.vz) < 0.5) { G.gibs.push({ u: p.u, v: p.v, gk: p.gk, rot: p.rot }); if (G.gibs.length > MAX_GIBS) G.gibs.shift(); if (fxr() < 0.6) decal({ k: 'drop', u: p.u, v: p.v, col: PAL.bloodD, sz: 2 }); P.splice(i, 1); continue; }
    }
    if (p.k === 'g') p.spin++;
    if (p.life <= 0) P.splice(i, 1);
  }
  for (let i = G.texts.length - 1; i >= 0; i--) { const t = G.texts[i]; t.z += 0.35; if (--t.life <= 0) G.texts.splice(i, 1); }
}

// pre-rendered iso blood pools (a ground circle is a 2:1 ellipse on screen)
const poolCache = new Map();
function poolCanvas(r, seed) {
  const key = Math.round(r) + ':' + (seed % 16);
  let cv = poolCache.get(key); if (cv) return cv;
  const R = Math.round(r), w = R * 3 + 4, h = R * 2 + 4; cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'); let s = seed % 16 + 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const blobs = [[0, 0, 1]]; for (let i = 0; i < 5; i++) blobs.push([(rnd() - 0.5) * R * 1.4, (rnd() - 0.5) * R * 0.7, 0.35 + rnd() * 0.4]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x - w / 2, Y = y - h / 2;
    let inside = 0;
    for (const [bx, by, br] of blobs) { const d = ((X - bx) / (R * 1.41 * br)) ** 2 + ((Y - by) / (R * 0.71 * br)) ** 2; if (d < 1) inside = Math.max(inside, 1 - d); }
    if (inside > 0) { c.fillStyle = inside > 0.55 && rnd() < 0.08 ? PAL.bloodL : inside > 0.25 ? PAL.blood : PAL.bloodD; c.fillRect(x, y, 1, 1); }
  }
  poolCache.set(key, cv); return cv;
}
export function drawDecals(c) {
  for (const d of G.decals) {
    const x = Math.round(sx(d.u, d.v)), y = Math.round(sy(d.u, d.v));
    if (x < -60 || y < -40 || x > c.canvas.width + 60 || y > c.canvas.height + 40) continue;
    if (d.k === 'pool') { const cv = poolCanvas(d.r, d.seed); c.drawImage(cv, x - (cv.width >> 1), y - (cv.height >> 1)); }
    else if (d.k === 'drop') { c.fillStyle = d.col; c.fillRect(x, y, d.sz + 1, d.sz); }
    else if (d.k === 'track') { c.fillStyle = d.a > 0.5 ? PAL.blood : PAL.bloodD; c.fillRect(x, y, 2, 1); }
    else if (d.k === 'scorch') { c.globalAlpha = 0.55; c.fillStyle = '#120c0c'; c.beginPath(); c.ellipse(x, y, d.r * 1.41, d.r * 0.71, 0, 0, 6.29); c.fill(); c.globalAlpha = 1; }
    else if (d.k === 'gas') { c.globalAlpha = 0.6; c.fillStyle = '#2a3a1c'; c.beginPath(); c.ellipse(x, y, d.r * 1.41, d.r * 0.71, 0, 0, 6.29); c.fill(); c.fillStyle = '#9b4dff'; c.globalAlpha = 0.25; c.fillRect(x - d.r * 0.6, y - 1, d.r * 0.5, 1); c.globalAlpha = 1; }
    else if (d.k === 'grass') { c.fillStyle = '#7a9a44'; c.fillRect(x, y, 2, 1); }
  }
  for (const g of G.gibs) spr(c, 'gib_' + g.gk, g.rot, sx(g.u, g.v), sy(g.u, g.v));
}
// particles are returned as depth-sortable draw items so blood sprays go behind/in front of things properly
export function fxItems(out) {
  for (const p of G.parts) {
    if (p.k === 'fount') continue;
    out.push({ key: p.v - p.u, draw: c => drawPart(c, p) });
  }
}
function drawPart(c, p) {
  const x = Math.round(sx(p.u, p.v)), y = Math.round(sy(p.u, p.v, p.z));
  if (p.k === 'b') { c.fillStyle = p.col; c.fillRect(x, y, p.sz, p.sz + (p.vz < -1 ? 1 : 0)); }
  else if (p.k === 'g') spr(c, 'gib_' + p.gk, p.rot + (p.spin >> 3), x, y + p.z * 0);
  else if (p.k === 's') { c.globalAlpha = Math.min(0.6, p.life / 50); c.fillStyle = p.col; const s = Math.min(5, Math.round(p.size)), h = s >> 1; c.fillRect(x - s, y - h, s * 2, s); c.fillRect(x - h, y - s, s, s * 2); c.globalAlpha = 1; }
  else if (p.k === 'f') { c.fillStyle = FIRE[(p.life + (x & 3)) % 5]; const s = p.life > 20 ? 3 : p.life > 10 ? 2 : 1; c.fillRect(x - (s >> 1), y - s, s, s); }
  else if (p.k === 'sp') { c.fillStyle = p.col; c.fillRect(x, y, 1, 1); }
}
export function drawTexts(c, txt) {
  for (const t of G.texts) {
    const a = Math.min(1, t.life / 15);
    c.globalAlpha = a; txt(c, t.s, Math.round(sx(t.u, t.v)), Math.round(sy(t.u, t.v, t.z)), t.col, t.big ? 16 : 8, 'center'); c.globalAlpha = 1;
  }
}
