// Autopilot that plays like a person: reaction delay, re-decides only every few frames, misjudges sometimes.
// Used by the playtests to measure difficulty (?bot&skill=0..1).
import { G, OPT, BAND, ROAD_MID, clamp, hyp } from './core.js';
import { P } from './game.js';
import { arenaBounds } from './game.js';

const skill = () => OPT.botSkill;
let plan = { mu: 0.3, mv: 0, until: 0 }, lastThrow = 0, rngS = 99;
const rnd = () => (rngS = (rngS * 16807) % 2147483647) / 2147483647;

function dangerAt(u, v, horizon) {
  let d = 0;
  for (const o of G.objs) {
    if (!o.solid || o.u < u - 10 || o.u > u + horizon) continue;
    const half = o.box ? o.box[1] + 8 : (o.r || 4) + 9;
    if (Math.abs(o.v - v) < half) d += 10 / (1 + (o.u - u) / 40);
  }
  for (const e of G.ens) {
    if (e.dead) continue;
    const t = clamp((e.u - u) / Math.max(0.5, P.vu - (e.vu || 0)), 0, 120);
    const eu = e.u + (e.vu || 0) * t, ev = e.v + (e.vv || 0) * t;
    if (eu < u - 20 || eu > u + horizon + 40) continue;
    const half = e.car ? e.box[1] + 12 : 14;
    if (Math.abs(ev - v) < half) d += (e.car ? 20 : 8) / (1 + Math.abs(eu - u) / 50);
  }
  for (const s of G.eshots) { if (Math.abs(s.u - u) < 60 && Math.abs(s.v - v) < 12) d += 6; }
  for (const f of G.fires) if (Math.abs(f.u - u - 40) < 50 && Math.abs(f.v - v) < f.r + 8) d += 8;
  return d;
}

function routeInput() {
  const out = { mu: plan.mu, mv: 0 };
  if (G.lt >= plan.until) {
    // re-decide which line to ride
    const react = Math.round(22 - 14 * skill());
    plan.until = G.lt + react;
    const lanes = []; for (let v = BAND.walk + 4; v <= BAND.nwalk + 10; v += 8) lanes.push(v);
    let best = P.v, bs = 1e9;
    for (const v of lanes) {
      const s = dangerAt(P.u, v, 90 + P.vu * 30) * (0.7 + skill() * 0.6) + Math.abs(v - (ROAD_MID - 6)) * 0.04 + Math.abs(v - P.v) * 0.02;
      if (s < bs) { bs = s; best = v; }
    }
    if (rnd() < (1 - skill()) * 0.18) best = lanes[Math.floor(rnd() * lanes.length)];   // a lapse
    plan.v = best;
    plan.mu = dangerAt(P.u, P.v, 50) > 6 ? -0.6 : (rnd() < 0.3 ? 0.4 : 0);
  }
  out.mv = clamp((plan.v - P.v) / 10, -1, 1);
  out.mu = plan.mu;
  // throw at undelivered subscribers / nearby enemies, at a human-ish rate
  const rate = Math.round(40 - 24 * skill());
  if (G.lt - lastThrow > rate) {
    let want = false;
    for (const h of G.houses) if (h.sub && !h.delivered && h.mailbox.u - P.u > 50 && h.mailbox.u - P.u < 190) want = true;
    for (const e of G.ens) if (!e.dead && !e.car && hyp(e.u - P.u, e.v - P.v) < 140 && e.u > P.u - 10) want = true;
    if (want && rnd() < 0.55 + skill() * 0.4) { out.throw = true; lastThrow = G.lt; }
  }
  return out;
}

function arenaInput() {
  const b = G.boss, out = { mu: 0, mv: 0 };
  if (!b || b.dead) return out;
  if (G.lt >= plan.until) {
    plan.until = G.lt + Math.round(16 - 10 * skill());
    const A = arenaBounds(), cu = A.kind === 'circle' ? A.cu : (A.u0 + A.u1) / 2, cv = A.kind === 'circle' ? A.cv : 0;
    let du = P.u - b.u, dv = P.v - b.v, d = hyp(du, dv) || 1;
    // keep at a throwing distance, circle around, stay off the walls
    const want = b.kind === 'dale' ? 120 : b.kind === 'gordon' ? 110 : 100;
    let mu = du / d * (want - d) * 0.03, mv = dv / d * (want - d) * 0.03;
    mu += -dv / d * 0.7; mv += du / d * 0.7;                                         // orbit
    if (b.kind === 'dale' && (b.state === 'aim' || b.state === 'charge')) { const a = b.dir || 0; mu += -Math.sin(a) * 1.6; mv += Math.cos(a) * 1.6; }
    if (b.kind === 'bev' && b.seen > 10) { const a = b.look; mu += -Math.sin(a) * 1.4; mv += Math.cos(a) * 1.4; }
    for (const s of G.eshots) { const sd = hyp(s.u - P.u, s.v - P.v); if (sd < 70) { const k = 1.4 * skill() + 0.3; mu += -s.vv * k / 1.5; mv += s.vu * k / 1.5; } }
    for (const h of G.hooks || []) { const hd = hyp(h.u - P.u, h.v - P.v); if (hd < 26) { mu += (P.u - h.u) / hd * 1.5; mv += (P.v - h.v) / hd * 1.5; } }
    for (const o of G.objs) if (o.type === 'pickup' && hyp(o.u - P.u, o.v - P.v) < 90 && (o.kind !== 'heart' || P.hp < 5)) { mu += (o.u - P.u) / 90; mv += (o.v - P.v) / 90; }
    const wd = hyp(P.u - cu, P.v - cv); if (wd > 60) { mu += (cu - P.u) / wd * 0.6; mv += (cv - P.v) / wd * 0.6; }
    if (rnd() < (1 - skill()) * 0.15) { mu = rnd() * 2 - 1; mv = rnd() * 2 - 1; }
    const m = hyp(mu, mv) || 1; plan.mu = mu / Math.max(1, m); plan.mv = mv / Math.max(1, m);
  }
  out.mu = plan.mu; out.mv = plan.mv;
  if (G.lt - lastThrow > Math.round(34 - 18 * skill()) && hyp(b.u - P.u, b.v - P.v) < 260 && b.state !== 'intro') { out.throw = true; lastThrow = G.lt; }
  if (P.nukes > 0 && b.hp < b.max * 0.8 && rnd() < 0.01) out.nuke = true;
  return out;
}

let lastLt = 0;
export function botInput() {
  if (G.lt < lastLt) { plan = { mu: 0.3, mv: 0, until: 0 }; lastThrow = 0; }   // new level: forget old timers
  lastLt = G.lt;
  return G.arena ? arenaInput() : routeInput();
}
