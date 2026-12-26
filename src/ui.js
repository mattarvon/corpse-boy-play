// UI screens, laid out against the live view size (any aspect): logo/title, story, dossier, tally, shop, game over, win, credits.
import { G, VIEW, PAL, makeRng } from './core.js';
import { txt } from './render.js';
import { spr } from './sprites.js';
import { P, MAXHP } from './game.js';
import { LEVELS, WEAPONS } from './levels.js';

const R = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

// --- the logo: chrome 80s lettering (Racing Sans One, OFL) with blood, gore and eyeballs dripping off it
const LW = 320, LH = 150;
let logo = null, drips = [];
export function buildLogo() {
  const cv = document.createElement('canvas'); cv.width = LW; cv.height = LH; const c = cv.getContext('2d');
  const word = (s, y, size, skew) => {
    c.save(); c.translate(LW / 2, y); c.transform(1, 0, -skew, 1, 0, 0);
    c.font = `${size}px RacingSans, Impact, sans-serif`; c.textAlign = 'center'; c.lineJoin = 'round';
    c.strokeStyle = PAL.neonPink; c.lineWidth = 9; c.shadowColor = PAL.neonPink; c.shadowBlur = 10; c.strokeText(s, 0, 0); c.shadowBlur = 0;
    c.strokeStyle = '#12051c'; c.lineWidth = 5; c.strokeText(s, 0, 0);
    const m = c.measureText(s), top = -size * 0.78;
    const g = c.createLinearGradient(0, top, 0, 2);
    g.addColorStop(0, '#2b6bff'); g.addColorStop(0.28, '#9fe8ff'); g.addColorStop(0.48, '#ffffff'); g.addColorStop(0.5, '#3a1050');
    g.addColorStop(0.62, '#ff2fa8'); g.addColorStop(0.85, '#ff9a3a'); g.addColorStop(1, '#ffe14d');
    c.fillStyle = g; c.fillText(s, 0, 0);
    c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 3; i++) c.fillRect(-m.width / 2 + 10 + i * m.width / 3, top + size * 0.3, 3, 2);
    c.globalCompositeOperation = 'source-over'; c.restore();
  };
  word('CORPSE', 66, 62, 0.18); word('BOY', 124, 62, 0.18);
  const id = c.getImageData(0, 0, LW, LH).data, rng = makeRng(666);
  drips = [];
  for (let x = 6; x < LW - 6; x += 3) for (const yb of [[70, 40], [128, 98]]) {
    let found = -1;
    for (let y = yb[0]; y > yb[1]; y--) if (id[(y * LW + x) * 4 + 3] > 200) { found = y; break; }
    if (found > 0 && rng() < 0.33) drips.push({ x, y: found, len: 3 + rng() * 18, speed: 0.02 + rng() * 0.05, ph: rng() * 6, eye: rng() < 0.1, chunk: rng() < 0.12 });
  }
  logo = cv;
}
function eyeball(c, x, y, look, t) {
  R(c, '#16121a', x - 3, y - 3, 7, 7); R(c, '#f4efe6', x - 2, y - 2, 5, 5);
  const lx = Math.round(look); R(c, '#c4162a', x - 1 + lx, y - 1, 2, 2); R(c, '#000', x + lx, y, 1, 1);
}
function drawLogo(c, cx, y, t) {
  if (!logo) buildLogo();
  const x = Math.round(cx - LW / 2);
  c.drawImage(logo, x, y);
  for (const d of drips) {
    const grow = Math.min(1, (t * d.speed * 0.05) % 1.4), len = d.len * grow, wob = Math.sin(t * 0.05 + d.ph) * 0.5;
    R(c, PAL.blood, x + d.x, y + d.y, 2, len); R(c, PAL.bloodL, x + d.x, y + d.y, 1, len * 0.7);
    R(c, PAL.blood, x + d.x - 1, y + d.y + len - 1, 4, 3);
    if (d.eye) { for (let k = 0; k < 4; k++) R(c, PAL.bloodD, x + d.x + wob * k, y + d.y + len + k, 1, 1); eyeball(c, x + d.x + wob * 4, y + d.y + len + 7, Math.sin(t * 0.03 + d.ph), t); }
    if (d.chunk) { R(c, PAL.flesh, x + d.x - 1, y + d.y + len - 1, 4, 3); R(c, PAL.fleshL, x + d.x, y + d.y + len - 1, 1, 1); }
    const ft = (t + d.ph * 100) % 120; if (grow >= 1 && ft < 40) R(c, PAL.blood, x + d.x, y + d.y + len + ft * 1.5, 1, 2);
  }
  c.font = '12px Monoton, sans-serif'; c.textAlign = 'center'; c.fillStyle = PAL.neonCyan; c.shadowColor = PAL.neonCyan; c.shadowBlur = 6;
  c.fillText('HE STILL DELIVERS', cx, y + 148); c.shadowBlur = 0; c.textAlign = 'left';
}
// vaporwave sunset over identical houses, filling whatever screen we have
function drawSunset(c, t, horizonK = 0.62) {
  const W = VIEW.w, H = VIEW.h, horizon = Math.round(H * horizonK);
  const g = c.createLinearGradient(0, 0, 0, horizon);
  g.addColorStop(0, '#0a0420'); g.addColorStop(0.45, '#3a0e5a'); g.addColorStop(0.8, '#c2186e'); g.addColorStop(1, '#ff7a3a');
  c.fillStyle = g; c.fillRect(0, 0, W, horizon);
  const sr = Math.round(Math.min(64, H * 0.16)), scy = horizon - Math.round(sr * 0.55);
  for (let y = -sr; y < 0; y++) {
    if (y > -sr * 0.55 && (y + 60) % 6 < 2 + (y + sr * 0.55) / -6) continue;
    const half = Math.sqrt(sr * sr - y * y), k = (y + sr) / sr;
    c.fillStyle = `rgb(255,${Math.round(225 - k * 140)},${Math.round(80 + k * 40)})`; c.fillRect(Math.round(W / 2 - half), scy + y, Math.round(half * 2), 1);
  }
  const r = makeRng(7); for (let i = 0; i < W / 6; i++) { const x = r() * W, y = r() * horizon * 0.6; if ((t + i * 13) % 90 > 3) R(c, '#fff', x, y, 1, 1); }
  c.fillStyle = '#12061e';
  for (let x = -6; x < W; x += 34) { c.fillRect(x, horizon - 16, 28, 16); c.beginPath(); c.moveTo(x - 2, horizon - 16); c.lineTo(x + 14, horizon - 28); c.lineTo(x + 30, horizon - 16); c.fill(); }
  for (let x = 20; x < W; x += 80) { c.fillRect(x, horizon - 50, 2, 50); c.fillRect(x - 6, horizon - 48, 14, 2); }
  c.fillRect(0, horizon - 47, W, 1);
  for (let x = 40; x < W; x += 47) eyeball(c, x, horizon - 51, Math.sin(t * 0.02 + x), t);
  c.fillStyle = '#0d0418'; c.fillRect(0, horizon, W, H - horizon);
  c.strokeStyle = 'rgba(255,47,168,0.55)'; c.lineWidth = 1;
  for (let i = -20; i <= 20; i++) { c.beginPath(); c.moveTo(W / 2 + i * 8, horizon); c.lineTo(W / 2 + i * 70, H); c.stroke(); }
  for (let k = 0; k < 14; k++) { const z = (k + (t * 0.02) % 1) / 14, y = horizon + (H - horizon) * z * z; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
}
function big(c, s, x, y, col, size = 24) { c.font = `${size}px RacingSans, sans-serif`; c.textAlign = 'center'; c.fillStyle = '#000'; c.fillText(s, x + 2, y + 2); c.fillStyle = col; c.fillText(s, x, y); c.textAlign = 'left'; }
function rider(c, x, y, t, k = 2) {
  c.save(); c.translate(Math.round(x), Math.round(y)); c.scale(k, k); spr(c, 'rider0_f1_ride', Math.floor(t / 5), 0, 0); c.restore();
}

// --- screens -------------------------------------------------------------------------------
const STORY = [
  'OAK HOLLOW ESTATES, 1986.', '',
  'A KID ON A CHROME BMX DELIVERS THE MORNING PAPER.', '',
  'THE HOA PRESIDENT\'S GOLF CART RUNS HIM DOWN FOR', '"UNAUTHORIZED WHEELED USE OF A COMMON AREA."', '',
  'HE WAS TOO STUBBORN TO STOP. SO HE DIDN\'T.', '',
  'NOW HE DELIVERS FOREVER. AND HE HAS A LIST.', '',
  'KILL THE WHOLE BOARD.',
];
export function titleCreditsZone() { return { y0: VIEW.h - 30, y1: VIEW.h - 12 }; }
export function drawTitle(c, t) {
  const W = VIEW.w, H = VIEW.h;
  drawSunset(c, t, 0.66);
  const land = W > H * 1.2;
  const ly = land ? Math.round(H * 0.06) : Math.round(H * 0.12);
  drawLogo(c, land ? W * 0.4 : W / 2, ly, t);
  const k = H >= 300 ? 2 : 1;
  rider(c, land ? W * 0.78 : W / 2, land ? H * 0.72 : H * 0.7, t, k);
  if ((t >> 5) % 2) txt(c, 'PRESS START / TAP', W / 2, H - 44, '#fff', 8, 'center');
  txt(c, 'CREDITS (C / TAP HERE)', W / 2, H - 20, '#bbb', 8, 'center');
}
export function drawStory(c, t, k) {
  const W = VIEW.w, H = VIEW.h;
  drawSunset(c, t, 0.98); R(c, 'rgba(0,0,0,0.6)', 0, 0, W, H);
  const shown = Math.floor(k / 14), lh = Math.min(18, (H - 70) / STORY.length), y0 = Math.max(24, (H - STORY.length * lh) / 2 - 10);
  const sz = W < 420 ? 6 : 8;
  STORY.forEach((s, i) => { if (i <= shown) txt(c, s, W / 2, y0 + i * lh, i === STORY.length - 1 ? PAL.bloodL : i === 0 ? PAL.neonCyan : '#eee', sz, 'center'); });
  if ((t >> 5) % 2 && shown >= STORY.length) txt(c, 'TAP TO RIDE', W / 2, H - 16, PAL.neonYellow, 8, 'center');
}
export function drawDossier(c, t, lv) {
  const W = VIEW.w, H = VIEW.h;
  drawSunset(c, t, 0.98); R(c, 'rgba(0,0,0,0.6)', 0, 0, W, H);
  const fw = Math.min(W - 20, 520), fh = Math.min(H - 30, 300), fx = (W - fw) / 2, fy = (H - fh) / 2 - 6;
  R(c, '#c9b07a', fx, fy, fw, fh); R(c, '#b89e66', fx, fy, 90, 12); R(c, '#a8915e', fx, fy + 12, fw, 2);
  txt(c, `BOARD MEMBER ${lv.id}/4`, fx + 10, fy + 30, '#3a2a10', 8, 'left', false);
  R(c, '#6a1010', fx + fw - 100, fy + 18, 90, 16); txt(c, 'TERMINATE', fx + fw - 55, fy + 30, '#f4d0d0', 8, 'center', false);
  const zk = fh >= 250 && fw >= 400 ? 2 : 1, pw = zk === 2 ? 130 : 92, ph = zk === 2 ? Math.min(170, fh - 110) : 120, px = fx + 10, py = fy + 42;
  R(c, '#e8e0cc', px, py, pw, ph); R(c, '#8a8a90', px + 2, py + 2, pw - 4, ph - 4);
  const sprite = lv.boss === 'dale' ? 'dale0_f1_drive' : `${lv.boss}0_f1_walk`;
  c.save(); c.beginPath(); c.rect(px + 2, py + 2, pw - 4, ph - 4); c.clip(); c.translate(Math.round(px + pw / 2), Math.round(py + ph - 8)); c.scale(zk, zk); spr(c, sprite, Math.floor(t / 10), 0, 0); c.restore();
  R(c, PAL.blood, px + 4, py + 10, pw - 8, 2); R(c, PAL.blood, px + 8, py + 6, 2, 40);
  const tx = px + pw + 12;
  big(c, lv.bossName, tx + (fw - pw - 30) / 2, py + 20, '#1a1008', 20);
  txt(c, lv.bossRole, tx + (fw - pw - 30) / 2, py + 36, '#5a2a10', 8, 'center', false);
  const sz = fw < 400 ? 6 : 8;
  lv.dossier.forEach((s, i) => txt(c, s, tx, py + 60 + i * 16, '#2a1a08', sz, 'left', false));
  txt(c, `${lv.title}  -  ${lv.time}`, fx + 10, fy + fh - 44, '#3a2a10', 8, 'left', false);
  txt(c, 'DELIVER TO MAILBOXES UNDER THE CYAN ARROWS.', fx + 10, fy + fh - 28, '#1f3f8f', sz, 'left', false);
  txt(c, 'EVERYTHING ELSE IS FAIR GAME.', fx + 10, fy + fh - 14, '#6a1010', sz, 'left', false);
  if ((t >> 5) % 2) txt(c, 'TAP TO RIDE', W / 2, H - 6, PAL.neonYellow, 8, 'center');
}
export function drawTally(c, t, r) {
  const W = VIEW.w, H = VIEW.h;
  drawSunset(c, t, 0.98); R(c, 'rgba(0,0,0,0.6)', 0, 0, W, H);
  big(c, 'ROUTE COMPLETE', W / 2, 44, PAL.neonCyan, 28);
  const rows = [['DELIVERED', `${r.delivered}/${r.subs}`], ['BOARD STAFF REMOVED', `${r.kills}`], ['DELIVERY BONUS', `${r.delivBonus}`], ['PERFECT ROUTE', r.perfect ? '5000' : '-'], ['TIPS', `$${P.tips}`], ['SCORE', `${P.score}`]];
  const cw = Math.min(W - 40, 400), x0 = (W - cw) / 2, lh = Math.min(24, (H - 120) / rows.length);
  rows.forEach(([a, b], i) => { if (t > i * 20) { txt(c, a, x0, 80 + i * lh, '#ddd', 8); txt(c, b, x0 + cw, 80 + i * lh, PAL.neonYellow, 8, 'right'); } });
  if (r.eggs) txt(c, r.eggs, W / 2, H - 40, PAL.neonGreen, 8, 'center');
  if ((t >> 5) % 2 && t > 140) txt(c, 'TAP: DEAD LETTER OFFICE', W / 2, H - 14, PAL.neonYellow, 8, 'center');
}

export function shopItems() {
  const items = [];
  items.push({ id: 'papers', label: '+15 MORNING EDITIONS', cost: 10, buy: () => { P.ammo.std += 15; } });
  for (const w of WEAPONS) {
    if (w.id === 'std') continue;
    const lvl = P.wlvl[w.id] || 0;
    if (lvl === 0) items.push({ id: w.id, label: w.name, sub: w.desc, cost: w.cost, buy: () => { P.wlvl[w.id] = 1; P.ammo[w.id] += 8; } });
    else {
      items.push({ id: w.id + 'a', label: `+8 ${w.short} (LV${lvl})`, sub: w.desc, cost: w.ammoCost, buy: () => { P.ammo[w.id] += 8; } });
      if (lvl < 3) items.push({ id: w.id + 'u', label: `UPGRADE ${w.short} TO LV${lvl + 1}`, sub: 'More of everything.', cost: Math.round(w.cost * (lvl === 1 ? 1.2 : 1.8)), buy: () => { P.wlvl[w.id] = lvl + 1; } });
    }
  }
  items.push({ id: 'life', label: 'EXTRA STUBBORNNESS (+1 LIFE)', sub: 'Pure spite.', cost: 150, buy: () => { P.lives++; } });
  items.push({ id: 'go', label: '>> RIDE TO THE NEXT ROUTE', cost: 0, go: true });
  return items;
}
export const SHOP = { rowH: 30, y0: 66 };
export function shopVisibleRows() { return Math.max(3, Math.floor((VIEW.h - SHOP.y0 - 30) / SHOP.rowH)); }
export function drawShop(c, t, sel, items, scroll, msg) {
  const W = VIEW.w, H = VIEW.h;
  drawSunset(c, t, 0.98); R(c, 'rgba(0,0,0,0.72)', 0, 0, W, H);
  big(c, 'DEAD LETTER OFFICE', W / 2, 30, PAL.neonPink, 24);
  txt(c, `TIPS: $${P.tips}`, W / 2, 48, PAL.neonYellow, 8, 'center');
  const cw = Math.min(W - 16, 480), x0 = (W - cw) / 2, rows = shopVisibleRows();
  items.forEach((it, i) => {
    const row = i - scroll; it._y = undefined;
    if (row < 0 || row >= rows) return;
    const y = SHOP.y0 + row * SHOP.rowH;
    const afford = it.go || P.tips >= it.cost;
    if (i === sel) { R(c, 'rgba(255,47,168,0.25)', x0, y - 2, cw, SHOP.rowH - 4); R(c, PAL.neonPink, x0, y - 2, 2, SHOP.rowH - 4); }
    txt(c, it.label, x0 + 8, y + 10, it.go ? PAL.neonCyan : afford ? '#fff' : '#666', 8);
    if (!it.go) txt(c, `$${it.cost}`, x0 + cw - 6, y + 10, afford ? PAL.neonYellow : '#664', 8, 'right');
    if (it.sub) txt(c, it.sub, x0 + 8, y + 21, '#999', 6);
    it._y = y; it._h = SHOP.rowH;
  });
  if (msg) txt(c, msg, W / 2, H - 22, PAL.neonCyan, 8, 'center');
  txt(c, 'UP/DOWN  J=BUY  ENTER=RIDE  (OR TAP TWICE)', W / 2, H - 8, '#888', 6, 'center');
}
export function drawGameOver(c, t) {
  const W = VIEW.w, H = VIEW.h;
  R(c, '#0a0204', 0, 0, W, H);
  for (let i = 0; i < W / 6; i++) R(c, PAL.blood, (i * 37) % W, (t * (1 + i % 3) + i * 50) % H, 1, 6);
  big(c, 'SUBSCRIPTION LAPSED', W / 2, H * 0.4, PAL.bloodL, 30);
  txt(c, `SCORE ${P.score}`, W / 2, H * 0.4 + 30, '#fff', 8, 'center');
  txt(c, 'HE IS TOO STUBBORN FOR THIS.', W / 2, H * 0.4 + 50, '#bbb', 8, 'center');
  if ((t >> 5) % 2 && t > 60) txt(c, 'TAP: CONTINUE FROM THE BOSS (SCORE RESET)', W / 2, H * 0.4 + 80, PAL.neonYellow, 8, 'center');
}
export function drawWin(c, t) {
  const W = VIEW.w, H = VIEW.h;
  drawSunset(c, t, 0.7);
  big(c, 'THE HOA HAS BEEN', W / 2, H * 0.18, PAL.neonCyan, 26); big(c, 'DISSOLVED', W / 2, H * 0.18 + 30, PAL.neonPink, 30);
  txt(c, 'ALSO LIQUEFIED.', W / 2, H * 0.18 + 50, PAL.bloodL, 8, 'center');
  txt(c, `FINAL SCORE ${P.score}`, W / 2, H * 0.18 + 74, '#fff', 8, 'center');
  txt(c, `DELIVERIES ${P.deliveredTotal}   KILLS ${P.kills}`, W / 2, H * 0.18 + 90, '#ddd', 8, 'center');
  txt(c, `GRODIUS ${P.eggs.cab}/4  DOLL ${P.eggs.doll}/4  EYES ${P.eggs.eyes}`, W / 2, H * 0.18 + 106, PAL.neonGreen, 8, 'center');
  rider(c, W / 2, H * 0.86, t, H >= 300 ? 2 : 1);
  if ((t >> 5) % 2 && t > 120) txt(c, 'TAP: CREDITS', W / 2, H - 8, PAL.neonYellow, 8, 'center');
}
export const CREDIT_LINES = [
  'CORPSE BOY', '', 'AN ORIGINAL GAME', 'ALL SPRITES BUILT FROM CODE (VOXEL -> PIXEL)', '', '- MUSIC -',
  'COLD NIGHT  KIM LIGHTYEAR  CC BY 3.0', 'MIST CITY  SECTION7  CC BY 4.0', 'NIGHTLY BUILD SPRINT', 'DETACHED HEAD PURSUIT', 'STAGING AREA SUNSET', '  NEON HUSKY "CONTRIBUTION RUN"', '  NEONHUSKY.DEV  CC BY 4.0',
  'MAXIMUM OVERDRIVE  BOGART VGM  CC BY 3.0', 'VICE POLICE  TAUSDEI  CC BY 3.0', 'HELLDRAKE  CENTURION_OF_WAR  CC BY 4.0', 'MIDNIGHT DRIVE  CONGUSBONGUS  CC0', '',
  '- SOUND -', 'HORROR SOUND EFFECTS LIBRARY', '  LITTLE ROBOT SOUND FACTORY  CC BY 3.0', 'EXPLOSIONS + PAIN SOUNDS', '  MICHEL BARADARI APOLLO-MUSIC.DE  CC BY 3.0',
  'SPLATTER  QUBODUP/INDEPENDENT.NU  CC0', 'SQUISH  EZDUZZITEH  CC0', 'RIPPING INTO MEAT  ELDRITCH GRIM  CC0', 'BREAKING/HITS + RETRO SFX  RUBBERDUCK  CC0',
  'GLASS  TINYWORLDS  CC0', 'BICYCLE  ANTUMDELUGE  CC0', '', '- FONTS (SIL OFL 1.1) -', 'RACING SANS ONE  IMPALLARI/FUENZALIDA', 'MONOTON  VERNON ADAMS', 'PRESS START 2P  CODEMAN38', '',
  'FULL LIST: CREDITS.MD', '', 'NO HOMEOWNERS ASSOCIATIONS', 'WERE HARMED. REGRETTABLY.',
];
export function drawCredits(c, t) {
  const W = VIEW.w, H = VIEW.h;
  R(c, '#08030e', 0, 0, W, H);
  const y0 = H - t * 0.5;
  CREDIT_LINES.forEach((s, i) => { const y = y0 + i * 14; if (y > -10 && y < H + 10) txt(c, s, W / 2, y, s.startsWith('-') ? PAL.neonPink : i === 0 ? PAL.neonCyan : '#ddd', s.startsWith('  ') ? 6 : 8, 'center'); });
  return y0 + CREDIT_LINES.length * 14 < 0;
}
export function drawPause(c) { const W = VIEW.w, H = VIEW.h; R(c, 'rgba(0,0,0,0.6)', 0, 0, W, H); big(c, 'PAUSED', W / 2, H / 2, PAL.neonCyan, 30); txt(c, 'P / ESC / TAP TO RESUME', W / 2, H / 2 + 24, '#ccc', 8, 'center'); }
