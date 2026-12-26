// Game simulation: the rider, papers, enemies, props, pickups, the Sunday edition, and the arena hand-off.
import { G, S, LOTW, BAND, ROAD_MID, FAR_LANE, NEAR_LANE, PAL, OPT, VIEW, clamp, hyp, shake, flash, fxr, unproject } from './core.js';
import { IN } from './input.js';
import { LEVELS, WEAPONS, WEAPON_IDX } from './levels.js';
import { genLevel, wirePoint, ARENA_LEN, BULB } from './world.js';
import { sfx, playMusic, loop, stopLoops } from './audio.js';
import { blood, gibs, puddle, splatter, smoke, fire, sparks, text, part, decal, resetFx, updateFx } from './fx.js';
import { makeBoss, tickPending } from './bosses.js';

export const P = {};
export const MAXHP = 6;
const G_PAPER = 0.14;     // paper gravity (world px / frame^2)

export function newRun() {
  Object.assign(P, {
    lives: 3, score: 0, tips: 0, weapon: 0, hp: MAXHP,
    ammo: { std: 30, flame: 0, boom: 0, barb: 0, gas: 0, shrap: 0, eye: 0 },
    wlvl: { std: 1, flame: 0, boom: 0, barb: 0, gas: 0, shrap: 0, eye: 0 },
    kills: 0, deliveredTotal: 0, eggs: { cab: 0, doll: 0, eyes: 0 },
  });
  G.levelIdx = 0; G.checkpoint = false;
}

export function startLevel(i, atArena = false) {
  G.levelIdx = i; const lv = G.lv = LEVELS[i];
  resetFx();
  genLevel(lv);
  Object.assign(P, {
    u: -40, v: ROAD_MID + 6, vu: 1.4, vv: 0, facing: 0, pedal: 0, throwT: 0, throwCd: 0, inv: 120, hurt: 0, crash: 0, hp: MAXHP,
    bloodyTires: 0, nukes: 1, nukeCd: 0, delivered: 0, combo: 0, comboT: 0, t: 0, autoT: 0, burn: 0,
  });
  P.ammo.std = Math.max(P.ammo.std, 30);
  G.ens = []; G.eshots = []; G.papers = []; G.fires = []; G.hooks = []; G.boss = null; G.arena = false;
  G.bossDead = 0; G.levelDone = false; G.nuke = null; G.lt = 0; G.gameOver = 0;
  G.nextSpawn = 260; G.banner = { s: lv.title, sub: lv.time, life: 170 };
  stopLoops(); if (lv.id === 4) loop('drip', true, 0.22);
  playMusic(lv.music);
  if (atArena) { P.u = G.routeLen - 30; enterArena(); }
}

// --- helpers ------------------------------------------------------------------------
export const tierOf = hp => hp >= 5 ? 0 : hp >= 3 ? 1 : 2;
export function faceRider(du, dv) { return Math.abs(du) >= Math.abs(dv) ? (du >= 0 ? 0 : 2) : (dv >= 0 ? 1 : 3); }
export function facePeople(du, dv) { return Math.abs(du) >= Math.abs(dv) ? (du >= 0 ? 2 : 0) : (dv >= 0 ? 1 : 3); }
function addScore(n, u, v, label, col = '#fff') { P.score += n; if (label) text(u, v, label, col, 60); }
function addTips(n, u, v) { P.tips += n; text(u + 6, v, `+$${n}`, PAL.neonYellow, 50); sfx('coin', { vol: 0.5 }); }
const weapon = () => WEAPONS[P.weapon];

export function cycleWeapon() {
  for (let k = 1; k <= WEAPONS.length; k++) {
    const i = (P.weapon + k) % WEAPONS.length, w = WEAPONS[i];
    if (w.id === 'std' || P.ammo[w.id] > 0) { P.weapon = i; sfx('ui', { vol: 0.5 }); text(P.u, P.v, w.short, PAL.neonCyan, 40); return; }
  }
}

// --- targeting + throwing --------------------------------------------------------------
// Everything a paper can be thrown at. {u, v, z, ref, kind, pri}
function targets(mode) {
  const out = [], std = weapon().id === 'std';
  for (const h of G.houses) {
    const d = (h.mailbox ? h.mailbox.u : h.u) - P.u; if (d < -30 || d > 300) continue;
    if (h.sub && h.mailbox && h.mailbox.state === 0) out.push({ u: h.mailbox.u, v: h.mailbox.v, z: 15, ref: h.mailbox, kind: 'mail', pri: std ? -70 : 20 });
    if (!h.sub) for (const w of h.windows) if (!w.broken) out.push({ u: w.u, v: h.v, z: w.z, ref: w, house: h, kind: 'window', pri: 35 });
    if (h.cab && !h.cabHit) out.push({ u: (h.garage[0] + h.garage[1]) / 2, v: h.v - 4, z: 8, ref: h, kind: 'cab', pri: 10 });
  }
  for (const e of G.ens) if (!e.dead) out.push({ u: e.u + (e.vu || 0) * 20, v: e.v + (e.vv || 0) * 20, z: e.car ? 8 : 16, ref: e, kind: 'enemy', pri: mode === 'street' ? -90 : (std ? -10 : -60) });
  if (G.boss && !G.boss.dead) { const b = G.boss; out.push({ u: b.u + (b.vu || 0) * 22, v: b.v + (b.vv || 0) * 22, z: 20, ref: b, kind: 'boss', pri: -120 }); }
  for (const o of G.objs) {
    if (o.type === 'santa' && o.hp > 0) out.push({ u: o.u, v: o.v, z: 14, ref: o, kind: 'prop', pri: 40 });
    if (o.type === 'doll' && !o.stare) out.push({ u: o.u, v: o.v, z: 16, ref: o, kind: 'prop', pri: 15 });
  }
  for (const w of G.wires) for (let k = 0; k < w.eyes.length; k++) { const e = w.eyes[k]; if (!e.dead) { const p = wirePoint(w, e.t, e.lane); out.push({ u: p.u, v: p.v, z: p.z + 3, ref: e, kind: 'eye', pri: 50 }); } }
  return out;
}
function pickTarget(mode) {
  let best = null, bs = 1e9;
  for (const t of targets(mode)) {
    const du = t.u - P.u, dv = t.v - P.v, d = hyp(du, dv);
    if (d > (G.arena ? 320 : 230) || d < 6) continue;
    if (!G.arena && du < -24) continue;                         // can't throw behind you on the route
    const s = d * 0.7 + Math.max(0, -du) * 1.5 + t.pri;
    if (s < bs) { bs = s; best = t; }
  }
  return best;
}
function launch(type, tu, tv, tz, lvl) {
  const pu = P.u + 2, pv = P.v - 2, pz = 18;
  const d = hyp(tu - pu, tv - pv);
  const T = clamp(Math.round(d / 4.4), 14, 46);
  const vz = (tz - pz) / T + G_PAPER * T / 2;
  G.papers.push({ u: pu, v: pv, z: pz, vu: (tu - pu) / T, vv: (tv - pv) / T, vz, type, lvl, spin: (fxr() * 8) | 0, pierce: type === 'barb' ? 1 + lvl : 0, hit: new Set(), life: 240, tz });
  sfx('whoosh', { vol: 0.5, rate: 1 + fxr() * 0.3 });
}
function throwPaper(mode, at) {
  if (P.throwCd > 0 || P.crash > 0) return;
  let w = weapon();
  if (w.id !== 'std' && P.ammo[w.id] <= 0) { P.weapon = 0; w = WEAPONS[0]; }
  if (P.ammo[w.id] <= 0) { if (P.t % 20 === 0) text(P.u, P.v, 'OUT OF PAPERS', '#f55', 40); return; }
  P.ammo[w.id]--;
  if (w.id !== 'std' && P.ammo[w.id] <= 0) P.weapon = 0;
  P.throwCd = 12; P.throwT = 12;
  let t = null;
  if (at) {
    const g = unproject(at.x, at.y);
    let bd = 34;                                               // snap a tap to a target near it
    for (const c of targets('street')) { const p = { x: c.u + c.v, y: (c.v - c.u) / 2 - c.z }; const q = { x: g.u + g.v, y: (g.v - g.u) / 2 }; const dd = hyp(p.x - q.x, (p.y - q.y)); if (dd < bd) { bd = dd; t = c; } }
    if (!t) t = { u: g.u, v: g.v, z: 0 };
  } else t = pickTarget(mode);
  if (!t) t = G.arena ? { u: P.u + [70, 0, -70, 0][P.facing], v: P.v + [0, 70, 0, -70][P.facing], z: 0 } : { u: P.u + 110, v: BAND.curb - 18, z: 0 };
  launch(w.id, t.u, t.v, t.z, P.wlvl[w.id] || 1);
}
function throwSunday() {
  if (P.nukes <= 0 || P.nukeCd > 0 || P.crash > 0) return;
  P.nukes--; P.nukeCd = 60;
  let tu = P.u + 120, tv = ROAD_MID;
  if (G.boss && !G.boss.dead) { tu = G.boss.u; tv = G.boss.v; }
  launch('sunday', tu, tv, 0, 1);
  text(P.u, P.v, 'SUNDAY EDITION!', PAL.neonYellow, 80, true);
  sfx('bell', { vol: 0.9 });
}

// --- damage ------------------------------------------------------------------------------
export function hurtPlayer(why = '', dmg = 1, crash = false) {
  if (P.inv > 0 || OPT.god || G.bossDead || G.levelDone || G.gameOver) return;
  P.hp -= dmg; P.hurt = 30; P.inv = 130;
  blood(P.u, P.v, 40, { z: 18, speed: 2.6, up: 3 }); gibs(P.u, P.v, 2, { kinds: ['meat', 'bone', 'hand'] }); puddle(P.u, P.v);
  sfx('bone', { vol: 0.9 }); sfx('zombie', { vol: 0.6 }); shake(6); flash(6, '#a00');
  const lines = ['STILL DELIVERING', 'FLESH WOUND', 'DIDN\'T NEED THAT', 'TIP NOT INCLUDED', 'RIGOR MORTIS: OK', 'SPARE PARTS LOW'];
  text(P.u, P.v, why || lines[Math.floor(fxr() * lines.length)], PAL.bloodL, 70);
  if (crash) { P.crash = 26; P.vu = 0; }
  if (P.hp <= 0) {
    P.lives--;
    splatter(P.u, P.v, 2, {});
    if (P.lives < 0) { G.gameOver = 120; sfx('lose', { vol: 0.8 }); playMusic('over'); }
    else {
      P.hp = MAXHP; P.inv = 180; text(P.u, P.v, 'REASSEMBLED', PAL.neonCyan, 90, true); sfx('meat', { vol: 0.8 });
      if (G.arena) { P.u = G.routeLen + 30; P.v = ROAD_MID; }   // checkpoint: back to the arena mouth, boss keeps its wounds
    }
  }
}
export function killEnemy(e, how = 'std') {
  if (e.dead) return;
  e.dead = true; P.kills++;
  P.combo++; P.comboT = 150;
  const mult = Math.min(8, P.combo);
  addScore(e.score * mult, e.u, e.v, mult > 1 ? `SPLATTER x${mult}` : (e.car ? 'TOTALED' : 'VIOLATION RESOLVED'), mult > 2 ? PAL.neonPink : '#fff');
  if (e.car) { explode(e.u, e.v, 30, 0, false); splatter(e.u, e.v, 1.2); decal({ k: 'scorch', u: e.u, v: e.v, r: 16 }); }
  else if (how === 'flame') { splatter(e.u, e.v, 0.9); smoke(e.u, e.v, 8, 10, '#222'); decal({ k: 'scorch', u: e.u, v: e.v, r: 8 }); }
  else splatter(e.u, e.v, e.kind === 'cultist' ? 1.5 : 1.1);
  sfx(fxr() < 0.45 ? 'scream' : 'die', { vol: 0.55 });
  sfx('splat', { vol: 0.7 });
  if (G.rng() < 0.2) G.objs.push({ type: 'pickup', kind: G.rng() < 0.5 ? 'bundle' : 'heart', u: e.u, v: e.v, r: 10 });
}
export function damageEnemy(e, dmg, how) {
  if (e.dead || !(dmg > 0)) return;
  e.hp -= dmg; e.hurt = 8;
  blood(e.u, e.v, 10 + dmg * 6, { z: 14, speed: 2 });
  if (how === 'flame') e.burn = 120;
  if (how === 'barb') e.bleed = 160;
  if (e.hp <= 0) killEnemy(e, how); else sfx(fxr() < 0.5 ? 'pain' : 'squish', { vol: 0.5 });
}
export function explode(u, v, r, dmg, hurtsPlayer = true, how = 'boom') {
  sfx('boom', { vol: 0.9 }); shake(8); flash(4, '#ffd9a0');
  for (let i = 0; i < 30; i++) { const a = fxr() * 6.28, s = fxr() * 2.4; part({ k: 'f', u, v, z: 4, vu: Math.cos(a) * s, vv: Math.sin(a) * s, vz: fxr() * 1.8, life: 25 + fxr() * 20 }); }
  smoke(u, v, 12, 8); decal({ k: 'scorch', u, v, r: r * 0.6 });
  if (dmg > 0) {
    for (const e of G.ens) if (!e.dead && hyp(e.u - u, e.v - v) < r + 8) damageEnemy(e, dmg, how);
    if (G.boss && !G.boss.dead && hyp(G.boss.u - u, G.boss.v - v) < r + G.boss.r) G.boss.damage(dmg, how);
    for (const o of G.objs) if (o.u !== undefined && hyp(o.u - u, o.v - v) < r) propHit(o, 'boom');
    for (const d of G.decals) if (d.k === 'gas' && !d.lit && hyp(d.u - u, d.v - v) < r + d.r) igniteGas(d);
  }
  if (hurtsPlayer && hyp(P.u - u, P.v - v) < r * 0.5) hurtPlayer('SELF-INFLICTED');
}
function igniteGas(d) { d.lit = true; G.fires.push({ u: d.u, v: d.v, r: d.r + 4, life: 260 }); sfx('boomS', { vol: 0.5 }); }

function deliver(h, u, v, how) {
  if (h.delivered) return;
  h.delivered = true; P.delivered++; P.deliveredTotal++;
  if (how === 'mail') { addScore(250, u, v, 'DELIVERED', PAL.neonCyan); addTips(5 + G.rng.int(0, 6), u, v); sfx('mailbox', { vol: 0.7 }); }
  else { addScore(100, u, v, 'ON THE PORCH', '#9cf'); addTips(2 + G.rng.int(0, 3), u, v); sfx('thump', { vol: 0.6 }); }
}
// props react to papers and blasts
function propHit(o, type) {
  switch (o.type) {
    case 'mailbox':
      if (o.state !== 0) return false;
      if (o.sub && (type === 'std')) { o.state = 1; deliver(o.house, o.u, o.v, 'mail'); }
      else { o.state = 2; addScore(o.sub ? 50 : 120, o.u, o.v, o.sub ? 'AGGRESSIVELY DELIVERED' : 'VANDALISM BONUS', o.sub ? '#fc6' : '#f8a'); sfx('metal', { vol: 0.7 }); sparks(o.u, o.v, 8, 14); if (o.sub) deliver(o.house, o.u, o.v, 'mail'); }
      return true;
    case 'santa':
      if (o.hp <= 0) return false;
      o.hp = type === 'std' ? o.hp - 1 : 0;
      blood(o.u, o.v, 30, { z: 20, speed: 2.4, up: 3.5 }); puddle(o.u, o.v, 0.9); sfx('squish', { vol: 0.7 });
      addScore(o.hp <= 0 ? 300 : 75, o.u, o.v, o.hp <= 0 ? 'HO HO HOLY SH-' : 'SANTA BLEEDS', '#f44');
      if (o.hp <= 0) { gibs(o.u, o.v, 6, { z: 20 }); o.solid = false; }
      return true;
    case 'gnome': if (o.hp > 0) { o.hp = 0; sfx('wood', { vol: 0.5 }); gibs(o.u, o.v, 3, { kinds: ['meat', 'bone'] }); addScore(40, o.u, o.v, 'GNOME VIOLATION'); return true; } return false;
    case 'trash': if (!o.down) { o.down = true; sfx('metal', { vol: 0.5 }); gibs(o.u, o.v, 3, { kinds: ['meat', 'hand'] }); addScore(20, o.u, o.v); return true; } return false;
    case 'sprinkler': if (o.on) { o.on = false; sfx('metal', { vol: 0.4 }); addScore(60, o.u, o.v, 'WATER RESTRICTION'); return true; } return false;
    case 'parked': if (type !== 'std') { o.hp -= 3; if (o.hp <= 0 && !o.wreck) { o.wreck = true; explode(o.u, o.v, 26, 2, false); addScore(300, o.u, o.v, 'TOTALED'); } return true; } return false;
    case 'doll':
      if (!o.stare) { o.stare = true; P.eggs.doll++; sfx('giggle', { vol: 0.9, vary: 0 }); addScore(666, o.u, o.v, 'IT SEES YOU', '#f33'); shake(3); }
      else { blood(o.u, o.v, 8, { z: 14 }); sfx('giggle', { vol: 0.5, rate: 0.8 }); }
      return true;
  }
  return false;
}

// --- enemies -----------------------------------------------------------------------------
const ENEMY = {
  collector: { hp: 2, score: 150, r: 6, sp: 0.55 }, inspector: { hp: 2, score: 175, r: 6, sp: 0.8 }, patrol: { hp: 3, score: 200, r: 6, sp: 0.6 },
  cultist: { hp: 3, score: 250, r: 7, sp: 0.5 },
  sedan: { hp: 8, score: 400, car: 1, box: [24, 9] }, wagon: { hp: 8, score: 400, car: 1, box: [24, 9] }, suv: { hp: 10, score: 500, car: 1, box: [23, 10] },
  golfcart: { hp: 4, score: 300, car: 1, box: [15, 8] }, mower: { hp: 5, score: 350, car: 1, box: [12, 8] },
};
export function spawnEnemy(kind, u, v, extra = {}) {
  const d = ENEMY[kind];
  const e = { kind, u, v, vu: 0, vv: 0, hp: d.hp, max: d.hp, score: d.score, r: d.r || 8, car: !!d.car, box: d.box, sp: d.sp || 0, t: 0, cd: 90 + G.rng.int(0, 60), state: 0, dead: false, hurt: 0, burn: 0, bleed: 0, f: 0, atk: 0, ...extra };
  G.ens.push(e); return e;
}
function spawnAhead() {
  const lv = G.lv, rng = G.rng;
  const u = G.nextSpawn;
  G.nextSpawn += rng.range(150, 260) / lv.density;
  if (u > G.routeLen - 60) return;
  let r = rng(), kind = 'collector';
  for (const [k, p] of Object.entries(lv.enemies)) { if ((r -= p) <= 0) { kind = k; break; } }
  if (kind === 'car') {
    const car = rng.pick(['sedan', 'wagon', 'suv']);
    if (rng.chance(0.55)) { spawnEnemy(car, u + 160, FAR_LANE, { vu: -1.5, f: 2 }); sfx('horn', { vol: 0.25, rate: 0.7 }); }   // oncoming, far lane
    else spawnEnemy(car, u + 60, NEAR_LANE + 6, { vu: 0.7, f: 0 });                                                         // slow, same direction
  } else if (kind === 'golfcart') spawnEnemy('golfcart', u + 40, BAND.lawn + 20 * S, { vv: 0.55, f: 1 });
  else if (kind === 'mower') spawnEnemy('mower', u + 120, BAND.walk + 4 * S, { vu: -0.7, f: 2 });
  else if (kind === 'cultist') { const n = rng.int(2, 3); for (let i = 0; i < n; i++) spawnEnemy('cultist', u + i * 18, BAND.walk - 10 - i * 8); }
  else if (kind === 'inspector') spawnEnemy('inspector', u, rng.range(BAND.lawn + 14 * S, BAND.walk - 8), { state: 0 });
  else spawnEnemy(kind, u, rng.chance(0.75) ? rng.range(BAND.lawn + 14 * S, BAND.walk) : rng.range(BAND.nwalk, BAND.verge + 6 * S));
}
function enemyShot(e, kind, speed) {
  // aim at where the rider will be, a little loosely: these are suburban dads, not snipers
  const T = hyp(P.u - e.u, P.v - e.v) / speed;
  const tu = P.u + P.vu * T * 0.7 + (G.rng() - 0.5) * 14, tv = P.v + P.vv * T * 0.5 + (G.rng() - 0.5) * 10;
  const d = hyp(tu - e.u, tv - e.v) || 1;
  G.eshots.push({ u: e.u, v: e.v, z: 16, vu: (tu - e.u) / d * speed, vv: (tv - e.v) / d * speed, kind, life: 200, spin: 0 });
}
export function shotAt(u, v, vu, vv, kind, life = 220) { G.eshots.push({ u, v, z: 16, vu, vv, kind, life, spin: 0 }); }

function updateEnemies() {
  for (const e of G.ens) {
    if (e.dead) continue;
    e.t++; if (e.hurt > 0) e.hurt--;
    const du = P.u - e.u, dv = P.v - e.v, d = hyp(du, dv);
    if (e.burn > 0) { e.burn--; if (e.t % 4 === 0) fire(e.u, e.v, 1, 6); if (e.t % 40 === 0) damageEnemy(e, 1, 'flame'); }
    if (e.bleed > 0) { e.bleed--; if (e.t % 3 === 0) blood(e.u, e.v, 2, { z: 10, speed: 0.8 }); if (e.t % 50 === 0) damageEnemy(e, 1, 'barb'); }
    if (e.car) {
      if (e.kind === 'golfcart' && e.v > BAND.verge + 20 * S) e.vv = 0;
      e.u += e.vu; e.v += e.vv;
      if (e.kind === 'mower' && e.t % 5 === 0) decal({ k: 'grass', u: e.u + 6, v: e.v + (fxr() - 0.5) * 8 });
    } else {
      if (e.kind === 'inspector' && e.state === 0) {   // measuring a blade of grass until you're close
        if (d < 140 && du < 40) { e.state = 1; text(e.u, e.v, '2.6 INCHES?!', '#ff6', 50); }
      } else if (e.atk > 0) {
        e.atk--;
        if (e.atk === 10) enemyShot(e, e.kind === 'patrol' ? 'citation' : 'fine', e.kind === 'patrol' ? 1.6 : 1.35);
      } else {
        // shuffle toward the rider's path, never too fast
        const ahead = P.u + 30 - e.u;
        let mu = 0, mv = 0;
        if (d < 260) { mu = clamp(-ahead * 0.02, -1, 1) * 0.4; mv = clamp(dv * 0.04, -1, 1); }
        const m = hyp(mu, mv) || 1, sp = e.sp * (e.kind === 'inspector' && e.state ? 1.3 : 1);
        e.vu = mu / m * sp * Math.min(1, m); e.vv = mv / m * sp * Math.min(1, m);
        e.u += e.vu; e.v += e.vv;
        e.v = clamp(e.v, BAND.lawn + 8 * S, BAND.verge + 18 * S);
        if (--e.cd <= 0 && d < 190 && d > 40 && e.kind !== 'cultist') { e.cd = e.kind === 'patrol' ? 150 : 190; e.atk = 28; }
      }
      e.f = e.atk > 0 ? facePeople(du, dv) : (Math.abs(e.vu) + Math.abs(e.vv) > 0.05 ? facePeople(e.vu, e.vv) : facePeople(du, dv));
    }
    // contact
    if (P.inv <= 0 && !P.crash) {
      if (e.car) { if (Math.abs(P.u - e.u) < e.box[0] / 2 + 6 && Math.abs(P.v - e.v) < e.box[1] + 4) { hurtPlayer(e.kind === 'mower' ? 'MULCHED' : 'RUN OVER (AGAIN)', e.kind === 'golfcart' || e.kind === 'mower' ? 1 : 2, true); } }
      else if (d < e.r + 7) { hurtPlayer(e.kind === 'cultist' ? 'THE BOARD HAS YOU' : 'CITED'); e.cd = 120; }
    }
    if (e.u < P.u - 420 || e.u > P.u + 900 && !G.arena) e.dead = true, e.gone = true;
  }
  G.ens = G.ens.filter(e => !e.dead || !e.gone).filter(e => !e.dead);
}
function updateShots() {
  for (let i = G.eshots.length - 1; i >= 0; i--) {
    const s = G.eshots[i]; s.u += s.vu; s.v += s.vv; s.life--; s.spin++;
    if (hyp(s.u - P.u, s.v - P.v) < 8 && P.inv <= 0) { hurtPlayer({ fine: 'LATE FEE', citation: 'CITED', report: 'REPORTED', clip: 'MOTION CARRIED', hook: 'HOOKED' }[s.kind] || ''); G.eshots.splice(i, 1); continue; }
    if (s.life <= 0) G.eshots.splice(i, 1);
  }
}

// --- papers in flight --------------------------------------------------------------------
function paperDamage(p) { return (({ std: 1, flame: 1, boom: 0, barb: 2, gas: 1, shrap: 1, eye: 3, sunday: 0, nail: 1 })[p.type] || 1) * (p.type === 'std' ? 1 : 1 + (p.lvl - 1) * 0.5); }
function paperLand(p) {
  const L = p.lvl;
  switch (p.type) {
    case 'boom': explode(p.u, p.v, 26 + L * 6, 2 + L); break;
    case 'flame': for (let i = 0; i < 8; i++) fire(p.u, p.v, 2); G.fires.push({ u: p.u, v: p.v, r: 9 + L * 3, life: 120 + L * 40 }); sfx('boomS', { vol: 0.4 }); break;
    case 'gas': decal({ k: 'gas', u: p.u, v: p.v, r: 12 + L * 4, lit: false }); sfx('squish', { vol: 0.4 }); break;
    case 'shrap': for (let k = 0; k < 4 + L * 2; k++) { const a = k / (4 + L * 2) * 6.28; G.papers.push({ u: p.u, v: p.v, z: 4, vu: Math.cos(a) * 3.2, vv: Math.sin(a) * 3.2, vz: 0.5, type: 'nail', lvl: 1, spin: 0, pierce: 0, hit: new Set(), life: 26 }); } sparks(p.u, p.v, 10, 4); sfx('metal', { vol: 0.5 }); break;
    case 'eye': explode(p.u, p.v, 22 + L * 4, 2 + L, false, 'eye'); blood(p.u, p.v, 30, { z: 4 }); break;
    case 'sunday': nuke(p.u, p.v); break;
    default: sfx('thump', { vol: 0.25, rate: 1.4 });
  }
}
function updatePapers() {
  for (let i = G.papers.length - 1; i >= 0; i--) {
    const p = G.papers[i];
    // eyeball grenades steer toward the nearest violator
    if (p.type === 'eye' && p.z > 4) {
      let best = null, bd = 120; for (const e of G.ens) if (!e.dead) { const d = hyp(e.u - p.u, e.v - p.v); if (d < bd) { bd = d; best = e; } }
      if (G.boss && !G.boss.dead && hyp(G.boss.u - p.u, G.boss.v - p.v) < 160) best = G.boss;
      if (best) { p.vu += clamp(best.u - p.u, -1, 1) * 0.12; p.vv += clamp(best.v - p.v, -1, 1) * 0.12; }
    }
    p.u += p.vu; p.v += p.vv; p.z += p.vz; if (p.type !== 'nail') p.vz -= G_PAPER; p.spin++; p.life--;
    let gone = false;
    const dmg = paperDamage(p);
    // enemies
    for (const e of G.ens) {
      if (e.dead || p.hit.has(e)) continue;
      const hitE = e.car ? (Math.abs(p.u - e.u) < e.box[0] / 2 + 2 && Math.abs(p.v - e.v) < e.box[1] + 2 && p.z < 18) : (hyp(p.u - e.u, p.v - e.v) < e.r + 4 && p.z < 30);
      if (!hitE) continue;
      p.hit.add(e);
      if (p.type === 'boom' || p.type === 'eye' || p.type === 'sunday' || p.type === 'shrap') { paperLand(p); gone = true; break; }
      damageEnemy(e, dmg, p.type); if (p.type === 'flame') e.burn = 120; if (p.type === 'gas') e.gassed = 300;
      if (p.pierce-- <= 0) { gone = true; break; }
    }
    if (!gone && G.boss && !G.boss.dead && !p.hit.has(G.boss) && hyp(p.u - G.boss.u, p.v - G.boss.v) < G.boss.r + 4 && p.z < G.boss.h) {
      p.hit.add(G.boss);
      if (p.type === 'boom' || p.type === 'eye' || p.type === 'sunday' || p.type === 'shrap') { paperLand(p); gone = true; }
      else { G.boss.damage(Math.max(1, dmg), p.type); if (p.pierce-- <= 0) gone = true; }
    }
    if (!gone && p.type !== 'nail') {
      // props near the ground
      for (const o of G.objs) {
        if (o.u === undefined || o.type === 'house' || o.type === 'pickup' || p.hit.has(o)) continue;
        const r = o.type === 'mailbox' ? 7 : o.type === 'doll' ? 14 : o.type === 'santa' ? 8 : 5;
        const h = o.type === 'mailbox' ? 20 : o.type === 'doll' ? 30 : 20;
        if (hyp(p.u - o.u, p.v - o.v) < r && p.z < h && p.z > 2) { p.hit.add(o); if (propHit(o, p.type)) { if (p.type === 'std' || p.type === 'barb') gone = true; else { paperLand(p); gone = true; } break; } }
      }
      // wire eyeballs
      if (!gone) for (const w of G.wires) for (const e of w.eyes) {
        if (e.dead) continue; const q = wirePoint(w, e.t, e.lane);
        if (hyp(p.u - q.u, p.v - q.v) < 7 && Math.abs(p.z - q.z) < 8) { e.dead = true; P.eggs.eyes++; blood(q.u, q.v, 24, { z: q.z, speed: 1.6 }); sfx('squish', { vol: 0.7 }); addScore(150, q.u, q.v, 'EYE POPPED', '#f66'); gone = true; }
      }
      // houses: windows, the porch, the Grodius cabinet, the walls
      if (!gone) for (const h of G.houses) {
        if (p.u < h.u - 4 || p.u > h.u + 48 * S + 4) continue;
        if (p.v > h.v + 2 || p.v < h.v - 34 * S) continue;
        if (p.z > 46) continue;
        // crossed the front wall plane
        if (h.cab && !h.cabHit && p.u > h.garage[0] && p.u < h.garage[1] && p.z < 20) {
          h.cabHit = true; P.eggs.cab++; P.nukes++; P.ammo.eye += 6;
          addScore(2000, p.u, h.v, 'GRODIUS: EXTRA SUNDAY', PAL.neonGreen); sfx('laser', { vol: 0.8 }); sfx('powerup', { vol: 0.7 }); gone = true; break;
        }
        for (const w of h.windows) {
          if (w.broken || Math.abs(p.u - w.u) > w.w / 2 + 2 || Math.abs(p.z - w.z) > w.h / 2 + 3) continue;
          w.broken = true; sfx('glass', { vol: 0.7 }); sparks(w.u, h.v, 8, w.z, '#cde');
          if (w.peeper) { w.peeper = false; blood(w.u, h.v, 24, { z: w.z }); sfx('scream', { vol: 0.5 }); addScore(400, w.u, h.v, 'NOSY NO MORE', '#f8a'); P.kills++; }
          else addScore(h.sub ? 10 : 100, w.u, h.v, h.sub ? 'OOPS' : 'WINDOW BONUS');
          gone = true; break;
        }
        if (!gone) { if (h.sub && !h.delivered && p.type === 'std' && Math.abs(p.u - h.door) < 14) deliver(h, p.u, h.v, 'porch'); else sfx('thump', { vol: 0.4 }); if (p.type !== 'std' && p.type !== 'barb') paperLand(p); gone = true; }
        break;
      }
    }
    if (!gone && p.z <= 0) {
      // landing near a subscriber's porch counts too
      if (p.type === 'std') for (const h of G.houses) if (h.sub && !h.delivered && Math.abs(p.u - h.door) < 14 && p.v < h.v + 16 && p.v > h.v - 2) deliver(h, p.u, p.v, 'porch');
      paperLand(p); gone = true;
    }
    if (gone || p.life <= 0) G.papers.splice(i, 1);
  }
}

function nuke(u, v) {
  G.nuke = { u, v, t: 0 };
  for (let i = 0; i < 160; i++) {   // the column and the cap, built from fire and smoke
    const k = fxr(), a = fxr() * 6.28, r = fxr();
    if (k < 0.45) part({ k: 'f', u: u + (fxr() - 0.5) * 10, v: v + (fxr() - 0.5) * 10, z: fxr() * 20, vu: (fxr() - 0.5) * 0.3, vv: (fxr() - 0.5) * 0.3, vz: 1.2 + fxr() * 1.6, life: 40 + fxr() * 40 });
    else part({ k: 's', u: u + Math.cos(a) * r * 30, v: v + Math.sin(a) * r * 30, z: 60 + fxr() * 40, vu: Math.cos(a) * 0.5, vv: Math.sin(a) * 0.5, vz: 0.2 + fxr() * 0.3, col: fxr() < 0.5 ? '#5a2a20' : '#ff6a1a', life: 90 + fxr() * 60, size: 3 + fxr() * 4 });
  }
  decal({ k: 'scorch', u, v, r: 60 });
  sfx('retroBoom', { vol: 1 }); sfx('boom', { vol: 1, rate: 0.6 }); shake(22); flash(30, '#fff6d0');
  for (const e of G.ens) if (!e.dead && Math.abs(e.u - P.u) < 500) { killEnemy(e, 'boom'); }
  if (G.boss && !G.boss.dead) G.boss.damage(14, 'nuke');
  for (let i = 0; i < 6; i++) splatter(u + (fxr() - 0.5) * 120, v + (fxr() - 0.5) * 60, 1.2);
  for (const o of G.objs) if (o.u !== undefined && Math.abs(o.u - u) < 260) propHit(o, 'boom');
  for (const h of G.houses) if (Math.abs(h.u - u) < 300) for (const w of h.windows) w.broken = true;
  addScore(1000, u, v, 'EXTRA! EXTRA!', PAL.neonYellow);
}

// --- pickups / hazards ---------------------------------------------------------------------
function updateObjects() {
  for (let i = G.objs.length - 1; i >= 0; i--) {
    const o = G.objs[i];
    if (o.type === 'pickup') {
      if (hyp(o.u - P.u, o.v - P.v) < o.r + 4) {
        if (o.kind === 'bundle') { P.ammo.std += 10; text(o.u, o.v, '+10 PAPERS', '#fff', 40); sfx('powerup', { vol: 0.5 }); }
        if (o.kind === 'heart') { P.hp = Math.min(MAXHP, P.hp + 2); text(o.u, o.v, 'FRESH ORGAN', PAL.bloodL, 50); sfx('meat', { vol: 0.6 }); }
        if (o.kind === 'crate') { const w = o.weapon; if (!P.wlvl[w]) P.wlvl[w] = 1; P.ammo[w] += 6; P.weapon = WEAPON_IDX[w]; text(o.u, o.v, WEAPONS[WEAPON_IDX[w]].short + ' +6', PAL.neonCyan, 50); sfx('powerup', { vol: 0.7 }); }
        G.objs.splice(i, 1);
      }
      continue;
    }
    if (o.type === 'doll' && o.stare && G.t % 240 === 0 && hyp(o.u - P.u, o.v - P.v) < 200) sfx('giggle', { vol: 0.3, rate: 0.7 });
  }
  for (let i = G.fires.length - 1; i >= 0; i--) {
    const f = G.fires[i]; f.life--;
    if (G.t % 3 === 0) fire(f.u + (fxr() - 0.5) * f.r, f.v + (fxr() - 0.5) * f.r, 1);
    for (const e of G.ens) if (!e.dead && hyp(e.u - f.u, e.v - f.v) < f.r) { e.burn = Math.max(e.burn, 60); }
    if (G.boss && !G.boss.dead && hyp(G.boss.u - f.u, G.boss.v - f.v) < f.r + G.boss.r && G.t % 30 === 0) G.boss.damage(1, 'flame');
    if (hyp(P.u - f.u, P.v - f.v) < f.r * 0.6 && P.inv <= 0) { hurtPlayer('CREMATED'); }
    if (f.life <= 0) G.fires.splice(i, 1);
  }
}
function collideSolids() {
  for (const o of G.objs) {
    if (!o.solid || o.u === undefined) continue;
    if (Math.abs(o.u - P.u) > 40) continue;
    let hit = false, nu = 0, nv = 0;
    if (o.box) { const du = P.u - o.u, dv = P.v - o.v; if (Math.abs(du) < o.box[0] + 4 && Math.abs(dv) < o.box[1] + 3) { hit = true; nu = du < 0 ? -1 : 1; } }
    else { const d = hyp(P.u - o.u, P.v - o.v); if (d < o.r + 5) { hit = true; nu = (P.u - o.u) / (d || 1); nv = (P.v - o.v) / (d || 1); } }
    if (!hit) continue;
    if (o.type === 'mailbox' && o.state !== 2) { o.state = 2; sfx('metal', { vol: 0.6 }); }
    if (o.type === 'trash' && !o.down) { o.down = true; sfx('metal', { vol: 0.6 }); gibs(o.u, o.v, 3, { kinds: ['meat', 'hand'] }); }
    if (o.type === 'trash' || (o.type === 'mailbox')) { o.solid = false; if (P.inv <= 0) hurtPlayer('', 1, true); continue; }
    P.u += nu * 3; P.v += nv * 3 + (nu === 0 && nv === 0 ? 3 : 0);
    if (P.inv <= 0) hurtPlayer(o.type === 'santa' ? 'SANTA WINS' : o.type === 'chain' ? 'HOOKED' : '', 1, true);
  }
}

// --- the arena -------------------------------------------------------------------------------
function enterArena() {
  G.arena = true; G.arenaT = 0;
  G.ens = G.ens.filter(e => false);
  G.boss = makeBoss(G.lv.boss, G.routeLen);
  playMusic('boss');
  P.ammo.std += 15;
  const lv = G.lv;
  G.banner = { s: lv.bossName, sub: lv.bossRole, life: 170 };
  if (lv.id === 4) { sfx('wood', { vol: 1 }); sfx('glass', { vol: 0.9 }); shake(14); flash(10, '#fff'); for (let i = 0; i < 20; i++) part({ k: 'g', u: P.u + 20, v: P.v + (fxr() - 0.5) * 30, z: 10, vu: 1 + fxr() * 2, vv: (fxr() - 0.5) * 2, vz: 2 + fxr() * 2, gk: 'bone', rot: 0, spin: 0, life: 300 }); }
  loop('hell', true, 0.18);
}
export function arenaBounds() {
  const u0 = G.routeLen;
  if (G.lv.id === 4) return { kind: 'rect', u0: u0 + 8, u1: u0 + ARENA_LEN - 10, v0: -64 * S, v1: 64 * S };
  return { kind: 'circle', cu: u0 + BULB.du, cv: BULB.v, r: BULB.r - 8, mouth: u0 + 14 };
}
function confine() {
  const b = arenaBounds();
  if (b.kind === 'rect') { P.u = clamp(P.u, b.u0, b.u1); P.v = clamp(P.v, b.v0, b.v1); return; }
  // the bulb plus the mouth of the road into it
  const du = P.u - b.cu, dv = P.v - b.cv, d = hyp(du, dv);
  const inMouth = P.u < b.cu && P.v > BAND.road0 + 6 && P.v < BAND.road1 - 6;
  if (!inMouth && d > b.r) { P.u = b.cu + du / d * b.r; P.v = b.cv + dv / d * b.r; }
  P.u = Math.max(P.u, b.mouth);
  if (inMouth || P.u < b.cu - b.r * 0.6) P.v = clamp(P.v, BAND.road0 + 6, BAND.road1 - 6);
}
function onBossDead() {
  G.bossDead = 1;
  stopLoops();
  sfx('win', { vol: 0.8 });
}

// --- the step --------------------------------------------------------------------------------
export function stepGame() {
  G.lt++; P.t++;
  if (G.banner && G.banner.life > 0) G.banner.life--;
  if (P.inv > 0) P.inv--; if (P.hurt > 0) P.hurt--; if (P.throwCd > 0) P.throwCd--; if (P.throwT > 0) P.throwT--; if (P.nukeCd > 0) P.nukeCd--;
  if (P.comboT > 0 && --P.comboT === 0) P.combo = 0;
  if (G.gameOver > 0) { G.gameOver--; if (G.gameOver === 1) return; updateFx(); return; }

  // movement
  if (P.crash > 0) { P.crash--; P.vu *= 0.85; P.vv *= 0.85; }
  else if (!G.arena) {
    const tgt = 1.55 + IN.mu * (IN.mu > 0 ? 0.95 : 0.85);     // cruise, pedal hard, or brake (never fully stops)
    P.vu += (tgt - P.vu) * 0.08;
    P.vv += (IN.mv * 1.5 - P.vv) * 0.2;
    if (P.v < BAND.walk || P.v > BAND.nwalk + 9 * S) P.vu *= 0.985;   // grass drags
  } else {
    const m = hyp(IN.mu, IN.mv), k = m > 1 ? 1 / m : 1;
    P.vu += (IN.mu * k * 2.0 - P.vu) * 0.15; P.vv += (IN.mv * k * 2.0 - P.vv) * 0.15;
  }
  P.u += P.vu; P.v += P.vv;
  if (!G.arena) P.v = clamp(P.v, BAND.lawn + 14 * S, BAND.end - 8);
  else confine();
  const spd = hyp(P.vu, P.vv);
  P.pedal += spd * 0.11;
  if (G.arena) { if (spd > 0.4) P.facing = faceRider(P.vu, P.vv); } else P.facing = 0;
  // bloody tyre tracks
  for (const d of G.decals) if (d.k === 'pool' && Math.abs(d.u - P.u) < d.r && Math.abs(d.v - P.v) < d.r * 0.7) { if (P.bloodyTires < 200) { P.bloodyTires = 240; } break; }
  if (P.bloodyTires > 0 && spd > 0.3) { P.bloodyTires--; if (G.lt % 2 === 0) decal({ k: 'track', u: P.u - 8, v: P.v, a: P.bloodyTires / 240 }); }

  // throwing
  if (IN.throw || IN.throwStreet || IN.throwAt) { throwPaper(IN.throwStreet ? 'street' : 'auto', IN.throwAt); P.autoT = 0; }
  else if (IN.holdThrow) { if (++P.autoT > 18) { P.autoT = 6; throwPaper('auto', null); } }
  else P.autoT = 0;
  if (IN.nuke) throwSunday();
  if (IN.cycle) cycleWeapon();

  if (!G.arena) {
    while (G.nextSpawn < P.u + 320) spawnAhead();
    collideSolids();
    if (P.u >= G.routeLen + 10) enterArena();
  } else {
    G.arenaT++;
    if (P.ammo.std < 8 && G.arenaT % 30 === 0) P.ammo.std++;
    if (G.arenaT % 480 === 240 && !G.bossDead) { const b = arenaBounds(); const cu = b.cu || (b.u0 + b.u1) / 2, cv = b.cv !== undefined ? b.cv : 0; G.objs.push({ type: 'pickup', kind: G.rng() < 0.4 ? 'heart' : 'bundle', u: cu + (G.rng() - 0.5) * 120, v: cv + (G.rng() - 0.5) * 70, r: 10 }); }
    if (G.boss) { G.boss.update(); if (G.boss.dead && !G.bossDead) onBossDead(); }
    if (G.bossDead) { if (++G.bossDead > 200) G.levelDone = true; }
  }
  tickPending(); updateEnemies(); updateShots(); updatePapers(); updateObjects(); updateFx();
  if (G.nuke) { G.nuke.t++; if (G.nuke.t > 140) G.nuke = null; }
}
