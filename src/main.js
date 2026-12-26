// Boot, full-screen pixel scaling, fixed-step loop, scene machine, test hooks.
import { G, VIEW, OPT, PAL } from './core.js';
import { IN, pollInput, bindTouch, setMapper, setScripted } from './input.js';
import { initAudio, unlockAudio, playMusic, sfx, stopLoops } from './audio.js';
import { loadSprites } from './sprites.js';
import { renderWorld, postFx, drawHUD, updateCamera, txt } from './render.js';
import { P, newRun, startLevel, stepGame } from './game.js';
import { LEVELS } from './levels.js';
import { buildLogo, drawTitle, drawStory, drawDossier, drawTally, drawShop, shopItems, shopVisibleRows, drawGameOver, drawWin, drawCredits, drawPause, titleCreditsZone } from './ui.js';
import { botInput } from './bot.js';

const cv = document.getElementById('game');
const c = cv.getContext('2d', { alpha: false });

// Fill the whole screen at an integer pixel scale. Logical size targets about 640x360 worth of pixels,
// so phones (landscape or portrait), foldables and desktops all get a full-bleed view, no letterbox.
function fit() {
  const dpr = window.devicePixelRatio || 1;
  const vw = (window.visualViewport ? visualViewport.width : innerWidth), vh = (window.visualViewport ? visualViewport.height : innerHeight);
  const pw = Math.round(vw * dpr), ph = Math.round(vh * dpr);
  let k = Math.max(1, Math.floor(Math.sqrt(pw * ph / (640 * 360)) + 0.2));
  while (k > 1 && Math.min(pw, ph) / k < 280) k--;
  VIEW.k = k; VIEW.w = Math.ceil(pw / k); VIEW.h = Math.ceil(ph / k);
  cv.width = VIEW.w; cv.height = VIEW.h;
  cv.style.width = (VIEW.w * k / dpr) + 'px'; cv.style.height = (VIEW.h * k / dpr) + 'px';
  c.imageSmoothingEnabled = false;
  if (G.lv) updateCamera(true);
}
addEventListener('resize', fit); if (window.visualViewport) visualViewport.addEventListener('resize', fit);
addEventListener('orientationchange', () => setTimeout(fit, 200));
fit();
setMapper((cx, cy) => { const r = cv.getBoundingClientRect(); return { x: (cx - r.left) / r.width * VIEW.w, y: (cy - r.top) / r.height * VIEW.h }; });
bindTouch(document.body);
// first touch: audio unlock, and go fullscreen + landscape on phones
function goFull() {
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen && ('ontouchstart' in window)) {
    el.requestFullscreen({ navigationUI: 'hide' }).then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} setTimeout(fit, 250); }).catch(() => {});
  }
}
['touchend', 'mousedown', 'keydown'].forEach(ev => addEventListener(ev, () => { unlockAudio(); if (ev === 'touchend') goFull(); }, { passive: true }));

let scene = 'boot', st = 0, paused = false, sceneData = {};
const errors = [];
addEventListener('error', e => errors.push(String(e.message)));
addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
const sceneLog = [];
function go(s, data = {}) { scene = s; st = 0; sceneData = data; G.scene = s; sceneLog.push(s + (s === 'play' || s === 'dossier' ? (G.levelIdx + 1) : '')); }

function startRun() {
  newRun();
  if (OPT.level) { G.levelIdx = OPT.level - 1; for (const k of ['flame', 'boom', 'barb', 'gas', 'shrap', 'eye']) { P.wlvl[k] = 1 + Math.min(2, OPT.level - 1); P.ammo[k] = 6; } }
  go(OPT.skipIntro || OPT.level ? 'dossier' : 'story');
}
function beginLevel() { startLevel(G.levelIdx, G.checkpoint || OPT.arena); G.checkpoint = false; updateCamera(true); go('play'); }

function tick() {
  G.t++; st++;
  if (G.flash > 0) G.flash--;
  if (G.shake > 0) { G.shake *= 0.86; if (G.shake < 0.4) G.shake = 0; }
  if (scene !== 'play') { G.flash = 0; G.shake = 0; }
  if (OPT.bot) setScripted(scene === 'play' && !paused ? botInput() : botMenu());
  pollInput();
  switch (scene) {
    case 'title': {
      const z = titleCreditsZone();
      if (IN.cycle || (IN.tap && IN.tap.y > z.y0 && IN.tap.y < z.y1)) { go('credits', { back: 'title' }); break; }
      if (IN.start && st > 10) { sfx('bell'); startRun(); }
      break;
    }
    case 'story': if (IN.start && st > 20) { if (st < 12 * 14) st = 12 * 14; else go('dossier'); } break;
    case 'dossier': if (st === 2) playMusic('shop'); if (IN.start && st > 20) beginLevel(); break;
    case 'play':
      if (IN.pause || (paused && IN.tap)) paused = !paused;
      if (paused) break;
      stepGame(); updateCamera();
      if (G.levelDone) {
        const r = { delivered: P.delivered, subs: G.subsTotal, kills: P.kills, delivBonus: P.delivered * 100, perfect: P.delivered >= G.subsTotal };
        P.score += r.delivBonus + (r.perfect ? 5000 : 0);
        const egg = [];
        if (G.houses.some(h => h.cabHit)) egg.push('GRODIUS CABINET FOUND');
        if (G.objs.some(o => o.type === 'doll' && o.stare)) egg.push('THE DOLL SAW YOU');
        r.eggs = egg.join('  /  ');
        stopLoops(); playMusic('shop'); go('tally', r);
      }
      if (G.gameOver === 1) { G.gameOver = 0; go('gameover', { arena: G.arena }); }
      break;
    case 'tally': if (IN.start && st > 60) { if (G.levelIdx >= LEVELS.length - 1) { playMusic('win'); go('win'); } else go('shop', { sel: 0, scroll: 0, items: shopItems(), msg: '' }); } break;
    case 'shop': shopTick(); break;
    case 'gameover': if (IN.start && st > 60) { P.score = 0; P.lives = 2; G.checkpoint = sceneData.arena; go('dossier'); } break;
    case 'win': if (IN.start && st > 120) go('credits', { back: 'title' }); break;
    case 'credits': if ((IN.start && st > 30) || sceneData.done) { playMusic('title'); go('title'); } break;
  }
}
function shopTick() {
  const d = sceneData, items = d.items;
  if (IN.up) { d.sel = (d.sel + items.length - 1) % items.length; sfx('ui', { vol: 0.4 }); }
  if (IN.down) { d.sel = (d.sel + 1) % items.length; sfx('ui', { vol: 0.4 }); }
  let buy = IN.throw;
  if (IN.tap) { const hit = items.findIndex(it => it._y !== undefined && IN.tap.y >= it._y - 2 && IN.tap.y < it._y + it._h - 4); if (hit >= 0) { if (hit === d.sel) buy = true; else d.sel = hit; } }
  const rows = shopVisibleRows();
  d.scroll = Math.max(0, Math.min(items.length - rows, d.sel - Math.floor(rows / 2)));
  const it = items[d.sel];
  const enter = IN.start && !IN.tap && !IN.throw;
  if ((buy || (enter && it.go)) && st > 10) {
    if (it.go) { G.levelIdx++; go('dossier'); return; }
    if (P.tips >= it.cost) { P.tips -= it.cost; it.buy(); sfx('coin', { vol: 0.7 }); d.msg = 'SOLD. NO REFUNDS.'; const sel = d.sel; d.items = shopItems(); d.sel = Math.min(sel, d.items.length - 1); }
    else { sfx('beep', { vol: 0.5, rate: 0.5 }); d.msg = 'INSUFFICIENT TIPS'; }
  } else if (enter && st > 10) { d.sel = items.length - 1; }
}
function botMenu() {
  if (scene === 'shop') {
    const d = sceneData, items = d.items;
    const want = items.findIndex(it => !it.go && P.tips >= it.cost && it.id !== 'papers' && it.id !== 'life');
    if (want >= 0 && st % 12 === 0) { d.sel = want; return { throw: true }; }
    if (want < 0) { d.sel = items.findIndex(it => it.go); return { start: st % 20 === 19 }; }
    return {};
  }
  if (scene === 'title' && st < 15) return {};
  return { start: st % 30 === 29 };
}

function render() {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#000'; c.fillRect(0, 0, VIEW.w, VIEW.h);
  let ox = 0, oy = 0;
  if (G.shake > 0) { ox = Math.round((Math.random() - 0.5) * G.shake); oy = Math.round((Math.random() - 0.5) * G.shake); }
  c.setTransform(1, 0, 0, 1, ox, oy);
  switch (scene) {
    case 'boot': txt(c, 'LOADING...', VIEW.w / 2, VIEW.h / 2, '#fff', 8, 'center'); break;
    case 'title': drawTitle(c, G.t); break;
    case 'story': drawStory(c, G.t, st); break;
    case 'dossier': drawDossier(c, G.t, LEVELS[G.levelIdx]); break;
    case 'play': renderWorld(c); c.setTransform(1, 0, 0, 1, 0, 0); drawHUD(c); if (paused) drawPause(c); break;
    case 'tally': drawTally(c, st, sceneData); break;
    case 'shop': drawShop(c, G.t, sceneData.sel, sceneData.items, sceneData.scroll, sceneData.msg); break;
    case 'gameover': drawGameOver(c, st); break;
    case 'win': drawWin(c, st); break;
    case 'credits': if (drawCredits(c, st)) sceneData.done = true; break;
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  postFx(c);
}

let acc = 0, last = 0;
function frame(now) {
  if (!last) last = now;
  acc += Math.min(100, now - last); last = now;
  const stepMs = 1000 / 60; let n = 0;
  while (acc >= stepMs && n < 5) { tick(); acc -= stepMs; n++; }
  render();
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && scene === 'play' && !OPT.test) paused = true; });

async function boot() {
  const fonts = [['RacingSans', 'RacingSansOne-Regular.ttf'], ['PressStart', 'PressStart2P-Regular.ttf'], ['Monoton', 'Monoton-Regular.ttf']];
  await Promise.all(fonts.map(async ([n, f]) => { try { const ff = new FontFace(n, `url(assets/fonts/${f})`); await ff.load(); document.fonts.add(ff); } catch (e) { errors.push('font ' + n); } }));
  await loadSprites();
  initAudio(); buildLogo();
  go('title'); playMusic('title');
  if (OPT.level || OPT.skipIntro) startRun();
  if (!OPT.test) requestAnimationFrame(frame); else render();
}
boot();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// --- test hooks -----------------------------------------------------------------------
window.CB = {
  G, P, errors, sceneLog, VIEW,
  get scene() { return scene; },
  step(n = 1) { for (let i = 0; i < n; i++) tick(); render(); return this.state(); },
  render() { render(); },
  state() {
    return {
      scene, log: sceneLog.join(','), level: G.levelIdx + 1, t: G.t, u: Math.round(P.u || 0), v: Math.round(P.v || 0), routeLen: Math.round(G.routeLen || 0), arena: !!G.arena,
      boss: G.boss ? { kind: G.boss.kind, hp: Math.round(G.boss.hp), max: G.boss.max, dead: G.boss.dead, phase: G.boss.phase, state: G.boss.state } : null,
      lives: P.lives, hp: P.hp, score: P.score, tips: P.tips, delivered: P.delivered, subs: G.subsTotal, kills: P.kills, ens: (G.ens || []).length, parts: (G.parts || []).length, decals: (G.decals || []).length, errors: errors.length, view: [VIEW.w, VIEW.h, VIEW.k],
    };
  },
};
