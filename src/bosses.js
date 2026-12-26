// The four board members. Each telegraphs every attack clearly (pose + text + ground marker) before it lands.
import { G, S, PAL, clamp, hyp, fxr, sx, sy, shake, flash } from './core.js';
import { P, hurtPlayer, shotAt, spawnEnemy, facePeople, faceRider, arenaBounds } from './game.js';
import { blood, gibs, splatter, smoke, text, puddle, decal, sparks } from './fx.js';
import { sfx } from './audio.js';

const HP = { treasurer: 60, dale: 80, bev: 64, gordon: 84 };

function base(kind, u0) {
  const b = arenaBounds();
  const cu = b.kind === 'circle' ? b.cu : (b.u0 + b.u1) / 2, cv = b.kind === 'circle' ? b.cv : 0;
  return {
    kind, u: cu + 40, v: cv - 10, vu: 0, vv: 0, r: 10, h: 40, hp: HP[kind], max: HP[kind], phase: 0, dead: false, t: 0, state: 'intro', st: 0,
    f: 0, hurt: 0, cu, cv, arena: b, deadT: 0, minions: 0,
    damage(n, how) {
      if (this.dead || this.state === 'intro' || !(n > 0)) return;
      const mult = this.state === 'stunned' ? 2 : 1;
      this.hp -= n * mult; this.hurt = 8;
      blood(this.u, this.v, 14 + n * 6, { z: 22, speed: 2.2 });
      sfx(fxr() < 0.5 ? 'pain' : 'squish', { vol: 0.6 });
      if (mult > 1 && fxr() < 0.3) text(this.u, this.v, 'CRITICAL!', PAL.neonYellow, 40);
      if (this.phase === 0 && this.hp <= this.max * 0.5) {
        this.phase = 1; this.state = 'rage'; this.st = 0;
        shake(10); flash(8, '#600'); sfx('meat', { vol: 1 }); sfx('laugh', { vol: 0.8 });
        splatter(this.u, this.v, 1.2, { z: 20 });
        text(this.u, this.v, PHASE2[kind], PAL.bloodL, 110, true);
      }
      if (this.hp <= 0) this.die();
    },
    die() {
      this.dead = true; this.hp = 0;
      for (let i = 0; i < 5; i++) setTimeoutTick(i * 12, () => splatter(this.u + (fxr() - 0.5) * 20, this.v + (fxr() - 0.5) * 14, 1.6, { z: 24 }));
      sfx('goreBig', { vol: 1 }); sfx('scream', { vol: 0.8 }); shake(18); flash(14, '#fff');
      text(this.u, this.v, 'MOTION TO ADJOURN: CARRIED', PAL.neonPink, 150, true);
      P.score += 5000; P.tips += 60;
    },
    // keep inside the arena
    keepIn() {
      const a = this.arena;
      if (a.kind === 'rect') { this.u = clamp(this.u, a.u0 + 10, a.u1 - 10); this.v = clamp(this.v, a.v0 + 10, a.v1 - 10); return false; }
      const du = this.u - a.cu, dv = this.v - a.cv, d = hyp(du, dv), R = a.r - 10;
      if (d > R) { this.u = a.cu + du / d * R; this.v = a.cv + dv / d * R; return true; }
      return false;
    },
    randomSpot() { const a = G.rng() * 6.28, r = (this.arena.kind === 'rect' ? 70 : this.arena.r * 0.6) * Math.sqrt(G.rng()); return { u: this.cu + Math.cos(a) * r, v: this.cv + Math.sin(a) * r * 0.8 }; },
  };
}
const PHASE2 = { treasurer: 'THE BOOKS ARE OPEN', dale: 'THE MULCHER HUNGERS', bev: 'SHE SEES THROUGH WALLS', gordon: 'THE MEETING IS IN SESSION' };
// tiny scheduler for staggered death gore
const pending = [];
function setTimeoutTick(n, fn) { pending.push({ t: n, fn }); }
export function tickPending() { for (let i = pending.length - 1; i >= 0; i--) if (--pending[i].t <= 0) { pending[i].fn(); pending.splice(i, 1); } }

function walkTo(b, tu, tv, sp) {
  const du = tu - b.u, dv = tv - b.v, d = hyp(du, dv);
  if (d < 2) { b.vu = b.vv = 0; return true; }
  b.vu = du / d * sp; b.vv = dv / d * sp; b.u += b.vu; b.v += b.vv;
  return false;
}
function fan(b, n, spread, speed, kind) {
  const a0 = Math.atan2(P.v - b.v, P.u - b.u);
  for (let k = 0; k < n; k++) { const a = a0 + (n > 1 ? (k / (n - 1) - 0.5) * spread : 0); shotAt(b.u, b.v, Math.cos(a) * speed, Math.sin(a) * speed, kind, 260); }
}
function minion(b, kind, max) {
  if (G.ens.filter(e => !e.dead).length >= max) return;
  const a = fxr() * 6.28; spawnEnemy(kind, b.cu + Math.cos(a) * 50, b.cv + Math.sin(a) * 40, { cd: 120 });
}

// ----------------------------------------------------------------------------------- MARJORIE
function treasurer(u0) {
  const b = base('treasurer', u0);
  b.update = function () {
    this.t++; this.st++; if (this.hurt > 0) this.hurt--;
    if (this.dead) return;
    const p2 = this.phase === 1;
    switch (this.state) {
      case 'intro': if (this.st > 90) { this.state = 'walk'; this.st = 0; this.dest = this.randomSpot(); } break;
      case 'rage': if (this.st > 60) { this.state = 'walk'; this.st = 0; this.dest = this.randomSpot(); } break;
      case 'walk':
        if (walkTo(this, this.dest.u, this.dest.v, p2 ? 0.75 : 0.6) || this.st > 200) { this.state = 'wind'; this.st = 0; text(this.u, this.v, fxr() < 0.5 ? 'LATE FEE!' : 'PAST DUE!', PAL.neonYellow, 40); sfx('laugh', { vol: 0.4, rate: 1.3 }); }
        break;
      case 'wind': this.vu = this.vv = 0; if (this.st > 34) { fan(this, p2 ? 5 : 3, p2 ? 1.1 : 0.7, p2 ? 1.5 : 1.3, 'fine'); sfx('whoosh', { vol: 0.6 }); this.state = 'recover'; this.st = 0; } break;
      case 'recover': if (this.st > 40) { this.state = 'walk'; this.st = 0; this.dest = this.randomSpot(); if (p2 && fxr() < 0.4) minion(this, 'collector', 2); } break;
    }
    this.keepIn();
    this.f = this.state === 'walk' ? facePeople(this.vu, this.vv) : facePeople(P.u - this.u, P.v - this.v);
    if (hyp(P.u - this.u, P.v - this.v) < this.r + 6) hurtPlayer('AUDITED');
  };
  b.sprite = function () { const pose = this.hurt > 4 ? 'hit' : (this.state === 'wind' ? 'attack' : 'walk'); return { name: `treasurer${this.phase}_f${this.f}_${pose}`, i: pose === 'walk' ? Math.floor(this.t / 9) : 0 }; };
  return b;
}

// ----------------------------------------------------------------------------------- DALE (on THE MULCHER)
function dale(u0) {
  const b = base('dale', u0); b.r = 12; b.h = 34;
  b.update = function () {
    this.t++; this.st++; if (this.hurt > 0) this.hurt--;
    if (this.dead) return;
    const p2 = this.phase === 1;
    if (this.t % 4 === 0 && this.state !== 'stunned') decal({ k: 'grass', u: this.u - 6, v: this.v + (fxr() - 0.5) * 10 });
    switch (this.state) {
      case 'intro': if (this.st > 90) { this.state = 'aim'; this.st = 0; } break;
      case 'rage': if (this.st > 50) { this.state = 'aim'; this.st = 0; } break;
      case 'aim': {   // revs up, ground line shows the charge path
        const a = Math.atan2(P.v - this.v, P.u - this.u); this.dir = a;
        this.vu = this.vv = 0;
        if (this.st % 6 === 0) smoke(this.u - Math.cos(a) * 10, this.v - Math.sin(a) * 10, 2, 8, '#555');
        if (this.st === 1) { sfx('metal', { vol: 0.3, rate: 0.5 }); text(this.u, this.v, '2.5 INCHES!', '#ff6', 40); }
        if (this.st > (p2 ? 44 : 60)) { this.state = 'charge'; this.st = 0; sfx('horn', { vol: 0.4, rate: 0.5 }); }
        break;
      }
      case 'charge': {
        const sp = p2 ? 3.6 : 3.0;
        this.vu = Math.cos(this.dir) * sp; this.vv = Math.sin(this.dir) * sp;
        this.u += this.vu; this.v += this.vv;
        if (this.keepIn() || this.st > 80) { this.state = 'stunned'; this.st = 0; shake(8); sfx('metal', { vol: 0.8 }); sparks(this.u, this.v, 14, 10); text(this.u, this.v, 'STALLED! HIT HIM!', PAL.neonCyan, 60); }
        break;
      }
      case 'stunned': this.vu = this.vv = 0; if (this.st % 8 === 0) smoke(this.u, this.v, 2, 14, '#333'); if (this.st > (p2 ? 80 : 110)) { this.state = 'aim'; this.st = 0; } break;
    }
    this.keepIn();
    this.f = faceRider(this.state === 'aim' ? Math.cos(this.dir || 0) : this.vu, this.state === 'aim' ? Math.sin(this.dir || 0) : this.vv);
    if (hyp(P.u - this.u, P.v - this.v) < this.r + 6 && this.state === 'charge') hurtPlayer('MULCHED', 1, true);
  };
  b.ground = function (c) {   // charge path telegraph
    if (this.state !== 'aim') return;
    const a = this.dir, n = 14;
    c.fillStyle = (this.st >> 2) % 2 ? 'rgba(255,40,40,0.7)' : 'rgba(255,220,80,0.6)';
    for (let k = 1; k < n; k++) { const u = this.u + Math.cos(a) * k * 12, v = this.v + Math.sin(a) * k * 12; c.fillRect(Math.round(sx(u, v)) - 1, Math.round(sy(u, v)), 3, 1); }
  };
  b.sprite = function () { return { name: `dale${this.phase}_f${this.f}_${this.hurt > 4 ? 'hit' : 'drive'}`, i: Math.floor(this.t / (this.state === 'charge' ? 3 : 8)) }; };
  return b;
}

// ----------------------------------------------------------------------------------- BEV (binoculars)
function bev(u0) {
  const b = base('bev', u0);
  b.look = 0; b.seen = 0;
  b.update = function () {
    this.t++; this.st++; if (this.hurt > 0) this.hurt--;
    if (this.dead) return;
    const p2 = this.phase === 1;
    const toP = Math.atan2(P.v - this.v, P.u - this.u);
    let dl = ((toP - this.look + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.look += clamp(dl, -0.012, 0.012) * (p2 ? 1.5 : 1);      // the gaze sweeps after you, slowly
    const half = p2 ? 0.42 : 0.32;
    const inCone = Math.abs(dl) < half && hyp(P.u - this.u, P.v - this.v) < 220;
    switch (this.state) {
      case 'intro': if (this.st > 90) { this.state = 'watch'; this.st = 0; } break;
      case 'rage': if (this.st > 60) { this.state = 'watch'; this.st = 0; } break;
      case 'watch':
        this.vu = this.vv = 0;
        this.seen = inCone ? this.seen + 1 : Math.max(0, this.seen - 2);
        if (this.seen > 50) { this.state = 'report'; this.st = 0; this.seen = 0; text(this.u, this.v, 'I SEE YOU', PAL.bloodL, 50); sfx('beep', { vol: 0.6, rate: 0.6 }); }
        if (this.st > 300) { this.state = 'move'; this.st = 0; this.dest = this.randomSpot(); }
        break;
      case 'report':
        if (this.st === 24 || this.st === 44 || (p2 && this.st === 64)) { fan(this, p2 ? 3 : 2, 0.5, 1.5, 'report'); sfx('laser', { vol: 0.4, rate: 0.7 }); }
        if (this.st > 80) { if (fxr() < (p2 ? 0.6 : 0.35)) minion(this, 'patrol', 2); this.state = 'move'; this.st = 0; this.dest = this.randomSpot(); }
        break;
      case 'move': if (walkTo(this, this.dest.u, this.dest.v, 0.7) || this.st > 220) { this.state = 'watch'; this.st = 0; } break;
    }
    this.keepIn();
    this.f = this.state === 'move' ? facePeople(this.vu, this.vv) : facePeople(Math.cos(this.look), Math.sin(this.look));
    if (hyp(P.u - this.u, P.v - this.v) < this.r + 6) hurtPlayer('REPORTED');
  };
  b.ground = function (c) {   // the binocular cone, drawn on the ground
    if (this.state === 'intro' || this.dead) return;
    const half = this.phase ? 0.42 : 0.32, L = 220, a = this.look;
    c.globalAlpha = 0.1 + Math.min(0.25, this.seen / 200);
    c.fillStyle = this.seen > 25 ? '#ff3030' : '#7ad7ff';
    c.beginPath(); c.moveTo(sx(this.u, this.v), sy(this.u, this.v));
    for (let k = 0; k <= 8; k++) { const t = a - half + (k / 8) * half * 2; c.lineTo(sx(this.u + Math.cos(t) * L, this.v + Math.sin(t) * L), sy(this.u + Math.cos(t) * L, this.v + Math.sin(t) * L)); }
    c.closePath(); c.fill(); c.globalAlpha = 1;
  };
  b.sprite = function () { const pose = this.hurt > 4 ? 'hit' : this.state === 'report' ? 'attack' : 'walk'; return { name: `bev${this.phase}_f${this.f}_${pose}`, i: this.state === 'move' ? Math.floor(this.t / 9) : 0 }; };
  return b;
}

// ----------------------------------------------------------------------------------- GORDON
function gordon(u0) {
  const b = base('gordon', u0); b.r = 11; b.h = 44;
  b.update = function () {
    this.t++; this.st++; if (this.hurt > 0) this.hurt--;
    if (this.dead) return;
    const p2 = this.phase === 1;
    const d = hyp(P.u - this.u, P.v - this.v);
    switch (this.state) {
      case 'intro': if (this.st > 110) { this.state = 'stalk'; this.st = 0; } break;
      case 'rage': if (this.st > 70) { this.state = 'stalk'; this.st = 0; } break;
      case 'stalk':
        walkTo(this, P.u, P.v, p2 ? 0.6 : 0.5);
        if (d < 46 && this.st > 30) { this.state = 'wind'; this.st = 0; this.dir = Math.atan2(P.v - this.v, P.u - this.u); text(this.u, this.v, 'MOTION DENIED', PAL.bloodL, 40); sfx('stab', { vol: 0.5 }); }
        else if (this.st > (p2 ? 150 : 130)) { this.state = 'toss'; this.st = 0; }
        if (p2 && this.st % 140 === 70) this.hookRain();
        break;
      case 'wind': this.vu = this.vv = 0; if (this.st > 36) { this.state = 'lunge'; this.st = 0; sfx('stab', { vol: 0.7 }); } break;
      case 'lunge':
        this.vu = Math.cos(this.dir) * 3.0; this.vv = Math.sin(this.dir) * 3.0; this.u += this.vu; this.v += this.vv;
        if (d < this.r + 10) hurtPlayer('TRIMMED', 1);
        if (this.st > 16) { this.state = 'recover'; this.st = 0; }
        break;
      case 'toss': this.vu = this.vv = 0; if (this.st === 24) { fan(this, p2 ? 3 : 1, 0.5, 1.4, 'clip'); sfx('whoosh', { vol: 0.6 }); } if (this.st > 44) { this.state = 'stalk'; this.st = 0; if (p2 && fxr() < 0.3) minion(this, 'cultist', 2); } break;
      case 'recover': if (this.st > 50) { this.state = 'stalk'; this.st = 0; } break;
    }
    this.keepIn();
    this.f = (this.state === 'wind' || this.state === 'lunge') ? facePeople(Math.cos(this.dir), Math.sin(this.dir)) : facePeople(P.u - this.u, P.v - this.v);
    if (d < this.r + 5 && this.state !== 'lunge') hurtPlayer('OVERRULED');
    // falling hooks
    for (let i = G.hooks.length - 1; i >= 0; i--) {
      const h = G.hooks[i]; h.t++;
      if (h.t === 64) { shake(4); sfx('metal', { vol: 0.5 }); blood(h.u, h.v, 8, { z: 2 }); if (hyp(P.u - h.u, P.v - h.v) < 12) hurtPlayer('HOOKED'); }
      if (h.t > 90) G.hooks.splice(i, 1);
    }
  };
  b.hookRain = function () {
    text(this.u, this.v, 'ALL IN FAVOUR', PAL.neonPink, 40);
    G.hooks.push({ u: P.u + P.vu * 30, v: P.v + P.vv * 30, t: 0 });
    for (let k = 0; k < 2; k++) G.hooks.push({ u: P.u + (fxr() - 0.5) * 70, v: P.v + (fxr() - 0.5) * 50, t: -10 * k });
  };
  b.ground = function (c) {
    if (this.state === 'wind') {   // lunge telegraph
      c.fillStyle = (this.st >> 2) % 2 ? 'rgba(255,40,40,0.7)' : 'rgba(255,220,80,0.6)';
      for (let k = 1; k < 5; k++) { const u = this.u + Math.cos(this.dir) * k * 11, v = this.v + Math.sin(this.dir) * k * 11; c.fillRect(Math.round(sx(u, v)) - 1, Math.round(sy(u, v)), 3, 1); }
    }
    for (const h of G.hooks) {     // shadows grow as the hooks come down
      if (h.t < 0) continue;
      const k = Math.min(1, h.t / 64), x = Math.round(sx(h.u, h.v)), y = Math.round(sy(h.u, h.v));
      c.globalAlpha = 0.35 + k * 0.4; c.fillStyle = h.t < 64 ? '#200' : PAL.bloodD;
      c.beginPath(); c.ellipse(x, y, 4 + k * 13, 2 + k * 6.5, 0, 0, 6.29); c.fill(); c.globalAlpha = 1;
    }
  };
  b.air = function (c) {           // the hooks and chains themselves, coming down from the dark
    for (const h of G.hooks) {
      if (h.t < 0) continue;
      const z = Math.max(0, 140 - h.t * 2.2), x = Math.round(sx(h.u, h.v)), y = Math.round(sy(h.u, h.v, z));
      c.fillStyle = '#76767f'; for (let k = 0; k < 40; k += 3) c.fillRect(x, y - 8 - k, 1, 2);
      c.fillStyle = '#cfcfd8'; c.fillRect(x, y - 8, 1, 6); c.fillRect(x + 1, y - 2, 2, 1); c.fillRect(x + 3, y - 4, 1, 2);
    }
  };
  b.sprite = function () { const pose = this.hurt > 4 ? 'hit' : (this.state === 'wind' || this.state === 'lunge' || this.state === 'toss') ? 'attack' : 'walk'; return { name: `gordon${this.phase}_f${this.f}_${pose}`, i: pose === 'walk' ? Math.floor(this.t / 10) : 0 }; };
  return b;
}

export function makeBoss(kind, u0) { return ({ treasurer, dale, bev, gordon })[kind](u0); }
