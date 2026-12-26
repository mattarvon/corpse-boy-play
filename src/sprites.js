// Sprite atlases built by tools/sprites/build.py. Frame = [atlas, x, y, w, h, anchorX, anchorY].
let DATA = null; const IMG = [];
export let META = null;
export async function loadSprites() {
  DATA = await (await fetch('assets/sprites/sprites.json')).json();
  META = DATA.meta;
  await Promise.all(DATA.atlases.map((name, i) => new Promise(res => {
    const im = new Image(); im.onload = res; im.onerror = res; im.src = `assets/sprites/${name}.png`; IMG[i] = im;
  })));
}
export const has = name => !!(DATA && DATA.frames[name]);
export const nframes = name => (DATA.frames[name] || []).length;
export function frame(name, i = 0) { const f = DATA.frames[name]; return f ? f[((i % f.length) + f.length) % f.length] : null; }

// draw a sprite so its anchor (ground point) lands on (x, y)
export function spr(c, name, i, x, y, alpha = 1) {
  const f = frame(name, i); if (!f) return;
  if (alpha !== 1) c.globalAlpha = alpha;
  c.drawImage(IMG[f[0]], f[1], f[2], f[3], f[4], Math.round(x - f[5]), Math.round(y - f[6]), f[3], f[4]);
  if (alpha !== 1) c.globalAlpha = 1;
}
// a silhouette/tinted copy (hit flash), cached per frame
const tintCache = new Map();
export function sprTint(c, name, i, x, y, col, alpha = 1) {
  const f = frame(name, i); if (!f) return;
  const key = name + '#' + (i % DATA.frames[name].length) + col;
  let cv = tintCache.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = f[3]; cv.height = f[4];
    const t = cv.getContext('2d'); t.drawImage(IMG[f[0]], f[1], f[2], f[3], f[4], 0, 0, f[3], f[4]);
    t.globalCompositeOperation = 'source-atop'; t.fillStyle = col; t.fillRect(0, 0, f[3], f[4]);
    tintCache.set(key, cv);
  }
  c.globalAlpha = alpha; c.drawImage(cv, Math.round(x - f[5]), Math.round(y - f[6])); c.globalAlpha = 1;
}
export function size(name, i = 0) { const f = frame(name, i); return f ? { w: f[3], h: f[4], ax: f[5], ay: f[6] } : { w: 0, h: 0, ax: 0, ay: 0 }; }
