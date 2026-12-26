// Core: view size, projection, seeded RNG, helpers, palette, shared game state.
//
// World space (world px): u runs along the street (up-right on screen), v runs across it toward the
// viewer (down-right on screen), z is up. Screen: sx = u + v, sy = (v - u) / 2 - z  (2:1 dimetric).

// Logical view size changes with the device: the canvas always fills the whole screen at an integer
// pixel scale (no letterbox). main.js sets these.
export const VIEW = { w: 640, h: 360, k: 3 };

export const S = 1.6;            // world px per model unit (sprite pipeline)
export const LOTW = 70 * S;      // one lot along the street
// Street cross-section (v, world px). Each value is the start of that band.
export const BAND = {
  house: -106 * S, lawn: -72 * S, walk: -21 * S, curb: -12 * S, road0: -10 * S, road1: 44 * S, nwalk: 46 * S, verge: 55 * S, end: 81 * S,
};
export const ROAD_MID = 17 * S;
export const FAR_LANE = 5 * S, NEAR_LANE = 30 * S;

export const PAL = {
  blood: '#a10d14', bloodD: '#5e0509', bloodL: '#e0242c', gore: '#7a0a10',
  flesh: '#b5604f', fleshD: '#6e2b26', fleshL: '#de8d76', fat: '#e3c48f', bone: '#e8e0cc',
  rot: '#7f8f5a', rotD: '#4c5a33', rotL: '#a8b878',
  neonPink: '#ff2fa8', neonCyan: '#2ff3ff', neonPurple: '#9b4dff', neonYellow: '#ffe14d', neonOrange: '#ff7a1a', neonGreen: '#36ff7a',
  ink: '#0c0809', white: '#f4efe6', lanyard: '#1f5fd1',
};
export const FIRE = ['#ffb347', '#ff6a1a', '#ffe2a0', '#ff3a10', '#fff1c0'];

// Seeded RNG (mulberry32). All gameplay randomness goes through G.rng so runs are reproducible.
export function makeRng(seed) {
  let a = seed >>> 0;
  const f = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + f() * (hi - lo);
  f.int = (lo, hi) => Math.floor(lo + f() * (hi - lo + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.chance = p => f() < p;
  return f;
}
export const fxr = makeRng(1234);   // cosmetic only

export const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const hyp = Math.hypot;

const q = new URLSearchParams(location.search);
export const OPT = {
  seed: +(q.get('seed') || 0) || ((Date.now() & 0xffff) + 1),
  bot: q.has('bot'), god: q.has('god'), test: q.has('test'), mute: q.has('mute'),
  level: q.has('level') ? +q.get('level') : null, skipIntro: q.has('skipintro'), fxlite: q.has('fxlite'),
  arena: q.has('arena'),           // jump straight to the boss (testing)
  botSkill: q.has('skill') ? +q.get('skill') : 0.6,   // 0 = clumsy human, 1 = sharp human
};

export const G = { t: 0, scene: 'boot', rng: makeRng(OPT.seed), shake: 0, flash: 0, flashCol: '#fff', camX: 0, camY: 0 };

// world -> screen (logical px, camera applied)
export const sx = (u, v) => u + v - G.camX;
export const sy = (u, v, z = 0) => (v - u) / 2 - z - G.camY;
// screen -> ground point (z = 0)
export function unproject(x, y) {
  const a = x + G.camX, b = (y + G.camY) * 2;   // a = u + v, b = v - u
  return { u: (a - b) / 2, v: (a + b) / 2 };
}

export function shake(n) { G.shake = Math.max(G.shake, n); }
export function flash(n, col = '#fff') { G.flash = Math.max(G.flash, n); G.flashCol = col; }
