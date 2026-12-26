// World renderer (depth-sorted isometric sprites), night lighting, HUD, touch controls, post FX.
import { G, S, VIEW, PAL, OPT, BAND, LOTW, sx, sy, clamp, hyp, fxr } from './core.js';
import { spr, sprTint, META, size } from './sprites.js';
import { drawGround, wirePoint } from './world.js';
import { P, MAXHP, tierOf } from './game.js';
import { WEAPONS } from './levels.js';
import { drawDecals, fxItems, drawTexts } from './fx.js';
import { IN, buttons } from './input.js';

export function txt(c, s, x, y, col = '#fff', size = 8, align = 'left', shadow = true) {
  c.font = `${size}px PressStart, monospace`; c.textAlign = align;
  if (shadow) { c.fillStyle = '#000'; c.fillText(s, x + 1, y + 1); }
  c.fillStyle = col; c.fillText(s, x, y); c.textAlign = 'left';
}

// --- camera ---------------------------------------------------------------------------
export function updateCamera(snap = false) {
  // keep the rider low-left so the street ahead (up-right) and the houses (up-left) are in view
  const fx = G.arena ? 0.5 : (VIEW.w > VIEW.h ? 0.34 : 0.5), fy = G.arena ? 0.58 : 0.64;
  const vFocus = G.arena ? P.v : P.v * 0.45 + 17 * S * 0.55;
  const uFocus = P.u + (G.arena ? 0 : 0);
  const tx = uFocus + vFocus - VIEW.w * fx, ty = (vFocus - uFocus) / 2 - VIEW.h * fy;
  if (snap || !isFinite(G.camX)) { G.camX = tx; G.camY = ty; return; }
  G.camX += (tx - G.camX) * 0.12; G.camY += (ty - G.camY) * 0.12;
}

// wall-aligned quad on a house front (faces +v): u0..u1 at plane v, z0..z1
function wallQuad(c, u0, u1, v, z0, z1, col) {
  c.fillStyle = col;
  for (let u = Math.round(u0); u < u1; u++) { const x = Math.round(sx(u, v)), yt = Math.round(sy(u, v, z1)), yb = Math.round(sy(u, v, z0)); c.fillRect(x, yt, 1, yb - yt); }
}

function drawHouse(c, h) {
  const x = sx(h.u, h.v), y = sy(h.u, h.v);
  spr(c, h.sprite, 0, x, y);
  for (const w of h.windows) {
    const u0 = w.u - w.w / 2 + 1, u1 = w.u + w.w / 2 - 1, z0 = w.z - w.h / 2 + 1, z1 = w.z + w.h / 2 - 1;
    if (w.broken) {
      wallQuad(c, u0, u1, h.v + 0.5, z0, z1, '#0a0608');
      c.fillStyle = '#cde';   // jagged glass left in the frame
      for (let k = 0; k < 5; k++) { const u = u0 + ((k * 37) % Math.max(1, Math.round(u1 - u0))); c.fillRect(Math.round(sx(u, h.v)), Math.round(sy(u, h.v, z1 - (k % 3))), 1, 2); }
    } else if (w.peeper) {   // a neighbour, watching
      const xm = Math.round(sx(w.u, h.v)), ym = Math.round(sy(w.u, h.v, w.z));
      c.fillStyle = '#e8c8a0'; c.fillRect(xm - 2, ym - 3, 4, 5); c.fillStyle = '#000'; c.fillRect(xm - 2, ym - 2, 1, 1); c.fillRect(xm + 1, ym - 2, 1, 1);
      if ((G.t >> 4) % 6 === 0) { c.fillStyle = '#7ad7ff'; c.fillRect(xm - 3, ym - 2, 7, 1); }
    }
  }
  if (h.cab && !h.cabHit) {   // the flickering Grodius cabinet in the open garage
    const cu = (h.garage[0] + h.garage[1]) / 2, xm = Math.round(sx(cu, h.v - 9 * S)), ym = Math.round(sy(cu, h.v - 9 * S, 9 * S));
    if ((G.t * 7) % 23 > 3) { c.fillStyle = ['#36ff7a', '#2ff3ff', '#ff2fa8'][(G.t >> 3) % 3]; c.fillRect(xm - 2, ym - 2, 4, 3); }
  }
}
function drawObj(c, o) {
  const x = sx(o.u, o.v), y = sy(o.u, o.v);
  switch (o.type) {
    case 'house': drawHouse(c, o); break;
    case 'mailbox': spr(c, ['mailbox_ok', 'mailbox_flag', 'mailbox_smashed'][o.state], 0, x, y); break;
    case 'santa': spr(c, o.hp >= 2 ? 'santa_ok' : o.hp === 1 ? 'santa_bleed' : 'santa_dead', 0, x, y); break;
    case 'gnome': spr(c, o.hp > 0 ? 'gnome_ok' : 'gnome_smashed', 0, x, y); break;
    case 'trash': spr(c, o.down ? 'trash_down' : 'trash_ok', 0, x, y); break;
    case 'hedge': spr(c, 'hedge', 0, x, y); break;
    case 'tree': spr(c, 'tree', o.seed, x, y); break;
    case 'pole': spr(c, 'pole', 0, x, y); break;
    case 'hydrant': spr(c, 'hydrant', 0, x, y); break;
    case 'chain': spr(c, 'chaintrap', 0, x, y); break;
    case 'sprinkler':
      spr(c, 'sprinkler', 0, x, y);
      if (o.on) { c.fillStyle = '#9fd8ff'; for (let k = 0; k < 6; k++) { const a = (G.t * 0.08 + k) % 6.28, r = 4 + ((G.t + k * 9) % 18); c.fillRect(Math.round(x + Math.cos(a) * r * 1.4), Math.round(y - 4 - Math.sin(((G.t + k * 9) % 18) / 18 * 3.14) * 8 + Math.sin(a) * r * 0.5), 1, 1); } }
      break;
    case 'parked': spr(c, o.wreck ? `car_sedan_wreck_f${o.f}` : `car_${o.kind}_f${o.f}`, 0, x, y); break;
    case 'doll': {
      spr(c, 'doll', o.stage - 1, x, y);
      // pupils: always on; after it's been hit, they follow you
      const look = o.stare ? clamp((sx(P.u, P.v) - x) / 80, -1, 1) : 0, lookY = o.stare ? clamp((sy(P.u, P.v) - y + 20) / 80, -1, 1) : 0.3;
      for (const e of META.dollEyes) {
        const ex = Math.round(x + (e[0] + e[1]) * S + look * 1.4), ey = Math.round(y + ((e[1] - e[0]) / 2 - e[2]) * S + lookY);
        c.fillStyle = o.stare ? '#a10d14' : '#1f5fd1'; c.fillRect(ex - 1, ey - 1, 2, 2); c.fillStyle = '#000'; c.fillRect(ex, ey, 1, 1);
      }
      break;
    }
    case 'pickup': {
      const bob = Math.round(Math.sin(G.t * 0.1 + o.u) * 2) - 3;
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(Math.round(x) - 4, Math.round(y), 9, 2);
      spr(c, o.kind === 'crate' ? 'crate_' + o.weapon : o.kind, 0, x, y + bob);
      if ((G.t >> 3) % 2) { c.fillStyle = o.kind === 'heart' ? PAL.bloodL : PAL.neonCyan; c.fillRect(Math.round(x), Math.round(y + bob - 14), 1, 1); }
      break;
    }
  }
}
const SHOT_COL = { fine: ['#f4efe6', '#c4162a'], citation: ['#ff8ac8', '#fff'], report: ['#7ad7ff', '#fff'], clip: ['#8a6a40', '#e8e0cc'], hook: ['#cfcfd8', '#76767f'] };
function shadow(c, u, v, w = 5) { c.fillStyle = 'rgba(0,0,0,0.38)'; const x = Math.round(sx(u, v)), y = Math.round(sy(u, v)); c.fillRect(x - w, y - 1, w * 2 + 1, 2); c.fillRect(x - w + 2, y - 2, w * 2 - 3, 4); }

function drawEnemy(c, e) {
  const x = sx(e.u, e.v), y = sy(e.u, e.v);
  let name, i = 0;
  if (e.car) { name = e.kind === 'golfcart' ? `golfcart_f${e.f}` : e.kind === 'mower' ? `mower_f${e.f}` : `car_${e.kind}_f${e.f}`; i = e.t >> 3; }
  else {
    const pose = e.hurt > 3 ? 'hit' : e.atk > 0 ? 'attack' : (e.kind === 'inspector' && e.state === 0) ? 'kneel' : 'walk';
    name = `${e.kind}_f${e.f}_${pose}`; i = pose === 'walk' ? Math.floor(e.t / 8) : 0;
    shadow(c, e.u, e.v, 5);
  }
  if (e.hurt > 5) sprTint(c, name, i, x, y, '#fff'); else spr(c, name, i, x, y);
  if (e.atk > 10 && (e.t >> 2) % 2) { c.fillStyle = PAL.neonYellow; c.fillRect(Math.round(x) - 1, Math.round(y) - 46, 2, 6); c.fillRect(Math.round(x) - 1, Math.round(y) - 38, 2, 2); }   // "!" before a throw
}
function drawPlayer(c) {
  const x = sx(P.u, P.v), y = sy(P.u, P.v), t = tierOf(P.hp);
  shadow(c, P.u, P.v, 9);
  let name, i;
  if (P.crash > 0) { name = `rider${t}_crash`; i = Math.min(3, Math.floor((26 - P.crash) / 5)); }
  else if (P.throwT > 0) { name = `rider${t}_f${P.facing}_throw`; i = Math.min(2, Math.floor((12 - P.throwT) / 4)); }
  else { name = `rider${t}_f${P.facing}_ride`; i = Math.floor(P.pedal) % 8; }
  if (P.inv > 0 && (P.inv >> 2) % 2 && P.inv < 120) spr(c, name, i, x, y, 0.45);
  else if (P.hurt > 24) sprTint(c, name, i, x, y, '#ff2020', 0.9);
  else spr(c, name, i, x, y);
}
function drawPaper(c, p) {
  if (p.type === 'nail') { c.fillStyle = '#cfcfd8'; c.fillRect(Math.round(sx(p.u, p.v)), Math.round(sy(p.u, p.v, p.z)), 1, 1); return; }
  spr(c, 'paper_' + p.type, p.spin >> 2, sx(p.u, p.v), sy(p.u, p.v, p.z));
}
function drawShot(c, s) {
  const x = Math.round(sx(s.u, s.v)), y = Math.round(sy(s.u, s.v, s.z + Math.sin(s.spin * 0.2) * 2)), col = SHOT_COL[s.kind] || SHOT_COL.fine;
  const flip = (s.spin >> 3) % 2;
  c.fillStyle = '#000'; c.fillRect(x - 3, y - 2, 7, 5);
  c.fillStyle = col[0]; c.fillRect(x - 2, y - 1, flip ? 5 : 3, flip ? 3 : 4); c.fillStyle = col[1]; c.fillRect(x, y, 1, 1);
}

// --- night lighting ---------------------------------------------------------------------------
let lightCv = null, lightC = null;
function light(x, y, r) {
  // stepped (pixel-art) light pools: three bands
  for (const [k, a] of [[1, 0.35], [0.72, 0.35], [0.45, 0.5]]) {
    lightC.globalAlpha = a; lightC.beginPath(); lightC.ellipse(Math.round(x), Math.round(y), Math.round(r * k * 1.4), Math.round(r * k * 0.72), 0, 0, 6.29); lightC.fill();
  }
}
function drawNight(c, lv) {
  if (!lv.night) return;
  if (!lightCv || lightCv.width !== VIEW.w || lightCv.height !== VIEW.h) { lightCv = document.createElement('canvas'); lightCv.width = VIEW.w; lightCv.height = VIEW.h; lightC = lightCv.getContext('2d'); }
  lightC.globalCompositeOperation = 'source-over'; lightC.globalAlpha = 1;
  lightC.clearRect(0, 0, VIEW.w, VIEW.h);
  lightC.fillStyle = `rgba(6,4,24,${lv.night})`; lightC.fillRect(0, 0, VIEW.w, VIEW.h);
  lightC.globalCompositeOperation = 'destination-out'; lightC.fillStyle = '#fff';
  for (const o of G.objs) if (o.type === 'pole') { const x = sx(o.u, o.v), y = sy(o.u, o.v); if (x > -100 && x < VIEW.w + 100) light(x - 10, y + 4, 60); }
  for (const h of G.houses) if (h.sub) { const x = sx(h.u + 24 * S, h.v), y = sy(h.u + 24 * S, h.v); if (x > -100 && x < VIEW.w + 100) light(x, y + 16, 40); }
  for (const f of G.fires) light(sx(f.u, f.v), sy(f.u, f.v), 30 + f.r);
  for (const e of G.ens) if (e.car && !e.dead) light(sx(e.u + (e.f === 0 ? 30 : -30), e.v), sy(e.u + (e.f === 0 ? 30 : -30), e.v), 36);
  light(sx(P.u, P.v), sy(P.u, P.v), 36);
  if (G.arena) { const b = G.boss; if (b) light(sx(b.u, b.v), sy(b.u, b.v), 46); if (lv.id === 4) for (let k = 0; k < 14; k++) { const a = k * 6.283 / 14, u = G.routeLen + 110 * S + Math.cos(a) * 48 * S, v = Math.sin(a) * 48 * S; light(sx(u, v), sy(u, v), 22 + ((G.t + k * 7) % 9 > 6 ? 3 : 0)); } }
  for (const p of G.parts) if (p.k === 'f') { lightC.globalAlpha = 0.25; lightC.fillRect(Math.round(sx(p.u, p.v)) - 6, Math.round(sy(p.u, p.v, p.z)) - 4, 12, 8); }
  c.drawImage(lightCv, 0, 0);
}

// --- the world -------------------------------------------------------------------------------
export function renderWorld(c) {
  const lv = G.lv;
  c.fillStyle = lv.night > 0.5 ? '#05030c' : '#140e18'; c.fillRect(0, 0, VIEW.w, VIEW.h);
  drawGround(c, lv);
  drawDecals(c);
  if (G.boss && G.boss.ground) G.boss.ground(c);
  for (const p of G.papers) if (p.z > 0) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(Math.round(sx(p.u, p.v)) - 1, Math.round(sy(p.u, p.v)), 3, 1); }
  for (const s of G.eshots) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(Math.round(sx(s.u, s.v)) - 2, Math.round(sy(s.u, s.v)), 5, 1); }
  // depth sort everything that stands up: far (small v - u) first
  const items = [];
  const uMin = P.u - 500, uMax = P.u + 800;
  for (const o of G.objs) { if (o.u < uMin || o.u > uMax) continue; items.push({ key: o.type === 'house' ? o.key : o.v - o.u, o }); }
  for (const e of G.ens) if (!e.dead) items.push({ key: e.v - e.u, e });
  if (G.boss && !G.boss.dead) items.push({ key: G.boss.v - G.boss.u, b: G.boss });
  items.push({ key: P.v - P.u, player: true });
  for (const p of G.papers) items.push({ key: p.v - p.u, p });
  for (const s of G.eshots) items.push({ key: s.v - s.u, s });
  fxItems(items);
  items.sort((a, b) => a.key - b.key);
  for (const it of items) {
    if (it.draw) it.draw(c);
    else if (it.o) drawObj(c, it.o);
    else if (it.e) drawEnemy(c, it.e);
    else if (it.b) { const b = it.b, s = b.sprite(), x = sx(b.u, b.v), y = sy(b.u, b.v); shadow(c, b.u, b.v, 9); if (b.hurt > 5) sprTint(c, s.name, s.i, x, y, '#fff'); else spr(c, s.name, s.i, x, y); }
    else if (it.player) drawPlayer(c);
    else if (it.p) drawPaper(c, it.p);
    else if (it.s) drawShot(c, it.s);
  }
  // power lines + the eyeballs that live on them
  for (const w of G.wires) {
    if (w.b.u < uMin || w.a.u > uMax) continue;
    c.fillStyle = '#16121a';
    for (let lane = 0; lane < 4; lane++) for (let k = 0; k <= 40; k++) { const p = wirePoint(w, k / 40, lane); c.fillRect(Math.round(sx(p.u, p.v)), Math.round(sy(p.u, p.v, p.z)), 2, 1); }
    for (const e of w.eyes) {
      if (e.dead) continue; const p = wirePoint(w, e.t, e.lane), x = Math.round(sx(p.u, p.v)), y = Math.round(sy(p.u, p.v, p.z)) - 3;
      const lx = clamp(Math.round((sx(P.u, P.v) - x) / 60), -1, 1), blink = (G.t + e.t * 997) % 300 < 6;
      c.fillStyle = '#16121a'; c.fillRect(x - 3, y - 2, 7, 6);
      c.fillStyle = blink ? '#a86a5a' : '#f4efe6'; c.fillRect(x - 2, y - 1, 5, 4);
      if (!blink) { c.fillStyle = '#c4162a'; c.fillRect(x - 1 + lx, y, 2, 2); c.fillStyle = '#000'; c.fillRect(x + lx, y, 1, 1); c.fillStyle = '#e0242c'; c.fillRect(x - 2, y + 2, 1, 1); }
      c.fillStyle = '#a10d14'; if ((G.t + e.t * 300) % 90 < 30) c.fillRect(x, y + 3 + ((G.t % 30) >> 2), 1, 1);
    }
  }
  if (G.boss && G.boss.air) G.boss.air(c);
  // subscriber markers (never occluded)
  if (!G.arena) for (const h of G.houses) if (h.sub && !h.delivered) {
    const m = h.mailbox; if (m.u < P.u - 80 || m.u > P.u + 500) continue;
    const x = Math.round(sx(m.u, m.v)), y = Math.round(sy(m.u, m.v, 30 + Math.sin(G.t * 0.12) * 2));
    c.fillStyle = '#000'; c.fillRect(x - 4, y - 1, 9, 6);
    c.fillStyle = PAL.neonCyan; c.fillRect(x - 3, y, 7, 1); c.fillRect(x - 2, y + 1, 5, 1); c.fillRect(x - 1, y + 2, 3, 1); c.fillRect(x, y + 3, 1, 1);
  }
  if (G.nuke) drawNuke(c);
  drawNight(c, lv);
  if (lv.tint && !OPT.fxlite) { c.fillStyle = lv.tint; c.fillRect(0, 0, VIEW.w, VIEW.h); }
  drawTexts(c, txt);
}
function drawNuke(c) {   // shockwave ring along the ground (the cloud itself is particles)
  const n = G.nuke, x = Math.round(sx(n.u, n.v)), y = Math.round(sy(n.u, n.v)), r = n.t * 4;
  if (n.t > 60) return;
  c.globalAlpha = 1 - n.t / 60; c.strokeStyle = n.t < 20 ? '#fff6d0' : '#ffb347'; c.lineWidth = 2;
  c.beginPath(); c.ellipse(x, y, r * 1.41, r * 0.71, 0, 0, 6.29); c.stroke(); c.globalAlpha = 1;
}

// --- HUD -------------------------------------------------------------------------------------
export function drawHUD(c) {
  const W = VIEW.w, H = VIEW.h, lv = G.lv;
  c.fillStyle = 'rgba(8,4,10,0.72)'; c.fillRect(0, 0, W, 22); c.fillStyle = PAL.neonPink; c.fillRect(0, 22, W, 1);
  txt(c, String(P.score).padStart(7, '0'), 6, 14, '#fff');
  txt(c, '$' + P.tips, 72, 14, PAL.neonYellow);
  // body parts left
  for (let k = 0; k < MAXHP; k++) { const x = 118 + k * 9; c.fillStyle = '#000'; c.fillRect(x - 1, 5, 8, 12); c.fillStyle = k < P.hp ? (k < 2 ? PAL.bloodL : k < 4 ? PAL.flesh : PAL.rot) : '#2a1a1e'; c.fillRect(x, 6, 6, 10); if (k < P.hp) { c.fillStyle = PAL.bone; c.fillRect(x + 2, 8, 2, 6); } }
  txt(c, 'x' + Math.max(0, P.lives), 176, 14, '#fff');
  const w = WEAPONS[P.weapon];
  txt(c, w.short + ' ' + (P.ammo[w.id]), W - 6, 14, PAL.neonCyan, 8, 'right');
  for (let k = 0; k < P.nukes; k++) { c.fillStyle = PAL.neonYellow; c.fillRect(W - 120 - k * 9, 6, 6, 10); c.fillStyle = '#c4162a'; c.fillRect(W - 120 - k * 9, 10, 6, 2); }
  if (!G.arena) {
    txt(c, `${P.delivered}/${G.subsTotal}`, 212, 14, PAL.neonCyan);
    // route progress
    const bw = Math.max(40, W - 400), bx = 260, k = clamp(P.u / G.routeLen, 0, 1);
    if (bw > 40) { c.fillStyle = '#2a2030'; c.fillRect(bx, 9, bw, 4); c.fillStyle = PAL.neonPink; c.fillRect(bx, 9, Math.round(bw * k), 4); c.fillStyle = '#fff'; c.fillRect(bx + Math.round(bw * k) - 1, 7, 2, 8); c.fillStyle = PAL.bloodL; c.fillRect(bx + bw - 2, 6, 3, 10); }
  } else if (G.boss) {
    const b = G.boss, bw = Math.min(260, W - 40), bx = (W - bw) >> 1, by = H - 18;
    txt(c, lv.bossName, W / 2, by - 4, PAL.bloodL, 8, 'center');
    c.fillStyle = '#000'; c.fillRect(bx - 1, by - 1, bw + 2, 8); c.fillStyle = '#3a0a10'; c.fillRect(bx, by, bw, 6);
    c.fillStyle = b.phase ? PAL.bloodL : PAL.neonPink; c.fillRect(bx, by, Math.round(bw * Math.max(0, b.hp) / b.max), 6);
    c.fillStyle = '#fff'; c.fillRect(bx + (bw >> 1), by - 1, 1, 8);
  }
  if (P.combo > 1) txt(c, `COMBO x${Math.min(8, P.combo)}`, 6, 36, PAL.neonPink);
  if (G.banner && G.banner.life > 0) {
    const a = Math.min(1, G.banner.life / 20, (170 - G.banner.life) / 10);
    c.globalAlpha = a;
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, H * 0.3 - 26, W, 46);
    c.font = '26px RacingSans, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#000'; c.fillText(G.banner.s, W / 2 + 2, H * 0.3 + 2); c.fillStyle = PAL.neonCyan; c.fillText(G.banner.s, W / 2, H * 0.3); c.textAlign = 'left';
    txt(c, G.banner.sub, W / 2, H * 0.3 + 14, PAL.neonPink, 8, 'center');
    c.globalAlpha = 1;
  }
  if (G.gameOver) { c.fillStyle = 'rgba(80,0,0,0.3)'; c.fillRect(0, 0, W, H); }
  drawTouch(c);
}
export const isTouch = () => IN.touchUsed || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
function drawTouch(c) {
  if (!isTouch()) return;
  for (const b of buttons()) {
    c.globalAlpha = 0.28; c.fillStyle = b.id === 'throw' ? PAL.neonPink : b.id === 'nuke' ? PAL.neonYellow : PAL.neonCyan;
    c.beginPath(); c.arc(b.x, b.y, b.r, 0, 6.29); c.fill();
    c.globalAlpha = 0.7; c.strokeStyle = c.fillStyle; c.lineWidth = 2; c.beginPath(); c.arc(b.x, b.y, b.r, 0, 6.29); c.stroke();
    c.globalAlpha = 0.9; txt(c, b.id === 'nuke' ? `SUN ${P.nukes}` : b.id === 'cycle' ? WEAPONS[P.weapon].short : b.label, b.x, b.y + 4, '#fff', 8, 'center');
    c.globalAlpha = 1;
  }
  if (IN.stick) {
    const s = IN.stick; c.globalAlpha = 0.3; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(s.ox, s.oy, 26, 0, 6.29); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(s.x, s.y, 9, 0, 6.29); c.fill(); c.globalAlpha = 1;
  } else if (G.lt < 600) {
    c.globalAlpha = 0.35 + 0.2 * Math.sin(G.t * 0.1); txt(c, 'DRAG HERE TO STEER', VIEW.w * 0.2, VIEW.h - 18, '#fff', 8, 'center'); txt(c, 'TAP SCREEN TO THROW AT IT', VIEW.w * 0.62, VIEW.h - 18, '#fff', 8, 'center'); c.globalAlpha = 1;
  }
}

// --- post FX (rebuilt when the view size changes) -----------------------------------------------
let post = null;
function buildPost() {
  const W = VIEW.w, H = VIEW.h;
  const scan = document.createElement('canvas'); scan.width = W; scan.height = H; const s = scan.getContext('2d');
  s.fillStyle = 'rgba(0,0,0,0.13)'; for (let y = 0; y < H; y += 2) s.fillRect(0, y, W, 1);
  const vig = document.createElement('canvas'); vig.width = W; vig.height = H; const v = vig.getContext('2d');
  const g = v.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,0,10,0.55)'); v.fillStyle = g; v.fillRect(0, 0, W, H);
  const grain = [];
  for (let k = 0; k < 3; k++) { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const gc = cv.getContext('2d'); for (let i = 0; i < W * H * 0.02; i++) { gc.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)'; gc.fillRect((Math.random() * W) | 0, (Math.random() * H) | 0, 1, 1); } grain.push(cv); }
  post = { W, H, scan, vig, grain };
}
export function postFx(c) {
  if (G.flash > 0) { c.globalAlpha = Math.min(1, G.flash / 12); c.fillStyle = G.flashCol; c.fillRect(0, 0, VIEW.w, VIEW.h); c.globalAlpha = 1; }
  if (OPT.fxlite) return;
  if (!post || post.W !== VIEW.w || post.H !== VIEW.h) buildPost();
  c.drawImage(post.grain[(G.t >> 1) % 3], 0, 0); c.drawImage(post.scan, 0, 0); c.drawImage(post.vig, 0, 0);
  const k = G.t % 900;
  if (k < 36) { const y = (k * 11) % VIEW.h; c.globalAlpha = 0.1; c.fillStyle = '#fff'; c.fillRect(0, y, VIEW.w, 3); c.fillStyle = PAL.neonPink; c.fillRect(0, y + 3, VIEW.w, 1); c.globalAlpha = 1; }
}
