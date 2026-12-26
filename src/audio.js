// Audio: streamed music (HTMLAudio, crossfaded) + decoded one-shot SFX (WebAudio), plus a few synthesized sounds.
import { OPT, fxr } from './core.js';

const SFX_FILES = {
  splat: ['splat1.flac', 'splat3.flac', 'splat5.flac', 'splat7.flac'], goreBig: ['gore-big.flac'],
  squish: ['squish.mp3', 'squishsplat.mp3', 'squishpop.mp3'], meat: ['meat-rip.mp3'], bone: ['bonecrack1.mp3', 'bonecrack2.mp3'],
  scream: ['scream0.mp3', 'scream1.mp3', 'scream2.mp3'], laugh: ['laugh-evil.mp3'], gate: ['gate.mp3'], stab: ['stab.mp3'],
  zombie: ['zombie0.mp3', 'zombie1.mp3'], win: ['jingle-win.mp3'], lose: ['jingle-lose.mp3'],
  boom: ['explode.wav'], boomS: ['explode-mini.wav'], retroBoom: ['retro-boom.ogg'],
  glass: ['glass1.ogg', 'glass2.ogg', 'glass3.wav'], mailbox: ['mailbox.ogg'], wood: ['wood-break.ogg'], thump: ['thump.ogg'], metal: ['metal-fall.ogg'],
  bell: ['bell.ogg'], horn: ['horn.ogg'], spokes: ['spokes.ogg'],
  pain: ['pain1.wav', 'pain2.wav', 'pain3.wav'], die: ['die1.wav', 'die2.wav'],
  powerup: ['powerup.ogg'], coin: ['coin.ogg'], beep: ['beep.ogg'], laser: ['laser.ogg'], ui: ['ui-select.ogg'], retroDie: ['retro-die.ogg'],
};
const LOOPS = { hell: 'amb-hell.mp3', drip: 'drip-loop.mp3', machine: 'machine-loop.mp3' };
export const MUSIC = {
  title: 'title-cold-night.mp3', shop: 'shop-mist-city.ogg', l1: 'l1-nightly-build-sprint.mp3', l2: 'l2-maximum-overdrive.mp3',
  l3: 'l3-vice-police.mp3', l4: 'l4-detached-head-pursuit.mp3', boss: 'boss-helldrake.ogg', win: 'win-staging-area-sunset.mp3', over: 'over-midnight-drive.ogg',
};

let ctx = null, master = null, sfxBus = null;
const buffers = {};
let unlocked = false;
const A = { musicVol: 0.55, sfxVol: 0.8 };
export const audioState = A;

export function initAudio() {
  if (ctx || OPT.mute) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = A.sfxVol;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    sfxBus.connect(comp); comp.connect(master);
  } catch (e) { ctx = null; return; }
  for (const [k, list] of Object.entries(SFX_FILES)) list.forEach((f, i) => load(`${k}#${i}`, 'assets/sfx/' + f));
  for (const [k, f] of Object.entries(LOOPS)) load('loop:' + k, 'assets/sfx/' + f);
  buffers.whoosh = synthNoise(0.18, t => Math.sin(Math.PI * t) ** 2, 0.5);
  buffers.giggle = synthGiggle();
}
async function load(key, url) {
  try { const r = await fetch(url); const ab = await r.arrayBuffer(); buffers[key] = await ctx.decodeAudioData(ab); }
  catch (e) { /* missing/undecodable: silently skip */ }
}
function synthNoise(dur, env, gain) {
  const n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < n; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.25; d[i] = lp * env(i / n) * gain; }
  return b;
}
function synthGiggle() { // warbling baby-doll giggle, detuned and slowed
  const dur = 1.1, n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / ctx.sampleRate, syl = Math.floor(t * 7), st = (t * 7) % 1;
    const f = 520 - syl * 35 + Math.sin(t * 40) * 30;
    ph += f / ctx.sampleRate;
    const env = Math.sin(Math.PI * st) ** 1.5 * (1 - t / dur);
    d[i] = (Math.sin(ph * 2 * Math.PI) * 0.6 + Math.sin(ph * 4.02 * Math.PI) * 0.25) * env * 0.35 * (0.8 + 0.2 * Math.sin(t * 13));
  }
  return b;
}

export function unlockAudio() {
  initAudio();
  if (ctx && ctx.state === 'suspended') ctx.resume();
  if (!unlocked) { unlocked = true; if (pendingMusic) playMusic(pendingMusic, true); }
}

let lastPlay = {};
export function sfx(name, { vol = 1, rate = 1, vary = 0.08, pan = 0 } = {}) {
  if (!ctx || OPT.mute) return;
  const now = ctx.currentTime;
  if (lastPlay[name] && now - lastPlay[name] < 0.03) return; // de-dupe stacked hits
  lastPlay[name] = now;
  let buf = buffers[name];
  if (!buf) { const n = (SFX_FILES[name] || []).length; if (!n) return; buf = buffers[`${name}#${Math.floor(fxr() * n)}`]; }
  if (!buf) return;
  const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate * (1 + (fxr() * 2 - 1) * vary);
  const g = ctx.createGain(); g.gain.value = vol;
  let node = g;
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); node = p; }
  s.connect(g); node.connect(sfxBus); s.start();
}

const loopNodes = {};
export function loop(name, on, vol = 0.4) {
  if (!ctx) return;
  const cur = loopNodes[name];
  if (on && !cur) {
    const buf = buffers['loop:' + name]; if (!buf) return;
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const g = ctx.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(vol, ctx.currentTime + 1);
    s.connect(g); g.connect(sfxBus); s.start(); loopNodes[name] = { s, g };
  } else if (!on && cur) {
    cur.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6); cur.s.stop(ctx.currentTime + 0.7); delete loopNodes[name];
  }
}
export function stopLoops() { for (const k of Object.keys(loopNodes)) loop(k, false); }

// --- music -----------------------------------------------------------------
let current = null, currentKey = null, pendingMusic = null;
export function playMusic(key, force = false) {
  if (OPT.mute) return;
  if (!unlocked) { pendingMusic = key; return; }
  if (key === currentKey && !force) return;
  const old = current;
  currentKey = key;
  if (old) fade(old, 0, 700, true);
  if (!key) { current = null; return; }
  const a = new Audio('assets/music/' + MUSIC[key]);
  a.loop = true; a.volume = 0; a.preload = 'auto';
  a.play().catch(() => {});
  fade(a, A.musicVol, 900);
  current = a;
}
function fade(a, to, ms, stopAfter) {
  const from = a.volume, t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k < 1) requestAnimationFrame(step); else if (stopAfter) { a.pause(); a.src = ''; }
  };
  step();
}
export function duckMusic(v) { if (current) current.volume = Math.max(0, Math.min(1, A.musicVol * v)); }
export function musicKey() { return currentKey; }
