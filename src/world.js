// Level generation and the static world: lots, houses, mailboxes, lawn junk, poles + wires, the arena.
import { G, S, LOTW, BAND, sx, sy, VIEW } from './core.js';
import { META, spr, size } from './sprites.js';
import { puddle } from './fx.js';

const HOUSE_U = 11 * S;   // house footprint starts this far into the lot
export const ARENA_LEN = 200 * S;
export const BULB = { du: 118 * S, v: 17 * S, r: 64 * S };

export function genLevel(lv) {
  const rng = G.rng, N = lv.lots;
  G.lots = []; G.objs = []; G.wires = []; G.houses = [];
  G.routeLen = N * LOTW;
  G.subsTotal = 0;
  const cabLot = rng.int(Math.floor(N * 0.4), Math.floor(N * 0.75));
  const dollLot = rng.int(3, Math.floor(N * 0.25));
  for (let i = 0; i < N; i++) {
    const u0 = i * LOTW;
    const cab = i === cabLot;
    const side = cab ? 'L' : (rng.chance(0.5) ? 'L' : 'R');
    const sub = !cab && rng.chance(lv.subRatio);
    const lot = { i, u0, side, var: rng.int(0, 2), sub };
    G.lots.push(lot);
    const hm = META.houses[cab ? 'cab' : side];
    const hu = u0 + HOUSE_U, hv = BAND.lawn;
    const house = {
      type: 'house', u: hu, v: hv, side, sub, cab, lot: i,
      sprite: cab ? `house_cab_${sub ? 1 : 0}` : `house_${side}_${sub ? 1 : 0}${lv.hellish > 0.5 ? 1 : 0}`,
      windows: hm.windows.map(w => ({ u: hu + w[0] * S, z: w[2] * S, w: w[3] * S, h: w[4] * S, broken: false, peeper: !!lv.peepers && !sub && rng.chance(lv.peepers * 0.5) })),
      door: hu + hm.door * S, garage: [hu + hm.garage[0] * S, hu + hm.garage[1] * S], cabHit: false,
      key: hv - (hu + 24 * S),
    };
    G.houses.push(house); G.objs.push(house);
    if (sub) G.subsTotal++;
    const mb = { type: 'mailbox', u: hu + hm.garage[1] * S + 4, v: BAND.curb - 4, sub, house, state: 0, r: 4, solid: true };
    G.objs.push(mb); lot.mailbox = mb; house.mailbox = mb;
    house.porch = { u: house.door, v: hv + 4 };
    if (i === dollLot) G.objs.push({ type: 'doll', u: house.door + 16, v: hv + 9 * S, stage: lv.id, stare: false, r: 12, solid: true, hits: 0 });
    const lawnU = () => u0 + rng.range(8, LOTW - 8), lawnV = () => rng.range(BAND.lawn + 12 * S, BAND.walk - 6);
    const clear = u => !(u > house.garage[0] - 6 && u < house.garage[1] + 10) && Math.abs(u - house.door) > 10;
    const place = o => { if (clear(o.u)) G.objs.push(o); };
    if (rng.chance(lv.santas)) place({ type: 'santa', u: lawnU(), v: lawnV(), hp: 2, r: 6, solid: true });
    if (rng.chance(0.3)) place({ type: 'gnome', u: lawnU(), v: lawnV(), hp: 1, r: 2 });
    if (lv.sprinklers && rng.chance(lv.sprinklers)) place({ type: 'sprinkler', u: lawnU(), v: lawnV(), on: true, r: 2 });
    if (rng.chance(0.25)) G.objs.push({ type: 'trash', u: house.garage[1] + 14, v: BAND.walk + 4, down: false, r: 4, solid: true });
    if (rng.chance(0.2)) place({ type: 'hedge', u: u0 + rng.range(20, LOTW - 20), v: BAND.lawn + rng.range(16, 30) * S, box: [13, 4.5], solid: true });
    if (i % 4 === 1) G.objs.push({ type: 'pole', u: u0 + 20, v: BAND.verge + 14 * S, r: 3, solid: true });
    else if (rng.chance(0.5)) G.objs.push({ type: 'tree', u: u0 + rng.range(10, LOTW - 10), v: BAND.verge + rng.range(10, 20) * S, r: 4, solid: true, seed: rng.int(0, 1) });
    if (rng.chance(0.15)) G.objs.push({ type: 'hydrant', u: u0 + rng.range(10, LOTW - 10), v: BAND.nwalk + 5 * S, r: 3, solid: true });
    if (i > 3 && i < N - 3 && rng.chance(0.1)) G.objs.push({ type: 'parked', u: u0 + rng.range(20, LOTW - 20), v: BAND.road1 - 9 * S, kind: rng.pick(['sedan', 'wagon', 'suv']), f: rng.chance(0.5) ? 0 : 2, box: [24, 9], solid: true, hp: 8 });
    if (lv.chains && i > 4 && rng.chance(lv.chains * 0.4)) G.objs.push({ type: 'chain', u: u0 + rng.range(20, LOTW - 20), v: BAND.walk + 5 * S, box: [2, 10], solid: true });
    if (i > 1 && rng.chance(0.3)) G.objs.push({ type: 'pickup', kind: 'bundle', u: u0 + rng.range(10, LOTW - 10), v: rng.range(BAND.road0 + 10, BAND.road1 - 10), r: 10 });
    if (i > 5 && rng.chance(0.1)) G.objs.push({ type: 'pickup', kind: 'heart', u: u0 + rng.range(10, LOTW - 10), v: rng.range(BAND.road0 + 10, BAND.road1 - 10), r: 10 });
    if (i > 3 && rng.chance(0.09)) G.objs.push({ type: 'pickup', kind: 'crate', weapon: rng.pick(['flame', 'boom', 'barb', 'gas', 'shrap', 'eye']), u: u0 + rng.range(10, LOTW - 10), v: rng.range(BAND.road0 + 10, BAND.road1 - 10), r: 10 });
    if (rng.chance(lv.hellish * 0.5)) puddle(u0 + rng.range(0, LOTW), rng.range(BAND.road0, BAND.road1), 0.8 + rng() * lv.hellish * 1.5);
  }
  // decorative houses around the cul-de-sac (the clubhouse stands alone)
  if (lv.id !== 4) for (let k = 0; k < 3; k++) {
    const side = rng.chance(0.5) ? 'L' : 'R', hm = META.houses[side], hu = (N + k) * LOTW + HOUSE_U, hv = BAND.lawn;
    const house = { type: 'house', u: hu, v: hv, side, sub: false, cab: false, lot: N + k, sprite: `house_${side}_0${lv.hellish > 0.5 ? 1 : 0}`,
      windows: hm.windows.map(w => ({ u: hu + w[0] * S, z: w[2] * S, w: w[3] * S, h: w[4] * S, broken: false, peeper: false })), door: hu + hm.door * S, garage: [hu + hm.garage[0] * S, hu + hm.garage[1] * S], key: hv - (hu + 24 * S) };
    G.houses.push(house); G.objs.push(house);
  }
  const poles = G.objs.filter(o => o.type === 'pole');
  for (let k = 0; k + 1 < poles.length; k++) {
    const w = { a: poles[k], b: poles[k + 1], eyes: [] };
    const n = rng.int(1, 3);
    for (let j = 0; j < n; j++) w.eyes.push({ t: rng.range(0.2, 0.8), lane: rng.int(0, 3), dead: false });
    G.wires.push(w);
  }
}

// world point on a wire at fraction t (sags in the middle)
export function wirePoint(w, t, lane) {
  const top = META.wires[lane];
  return { u: w.a.u + (w.b.u - w.a.u) * t, v: w.a.v + top[1] * S, z: top[2] * S - Math.sin(Math.PI * t) * 7 };
}

function visible(name, x, y) { const s = size(name); return x - s.ax < VIEW.w + 4 && x - s.ax + s.w > -4 && y - s.ay < VIEW.h + 4 && y - s.ay + s.h > -4; }
function yards(c, which) {
  const n = G.lots.length + 4;
  for (let i = -4; i < n; i++) {
    const u0 = i * LOTW, x = sx(u0, 0), y = sy(u0, 0), f = ((i % 6) + 6) % 6;
    const s = size(which, f); if (x - s.ax > VIEW.w + 4 || x - s.ax + s.w < -4 || y - s.ay > VIEW.h + 4 || y - s.ay + s.h < -4) continue;
    spr(c, which, f, x, y);
  }
}
export function drawGround(c, lv) {
  yards(c, 'yard_far');
  for (let i = -4; i < 0; i++) { const u0 = i * LOTW, x = sx(u0, 0), y = sy(u0, 0); if (visible('ground_road', x, y)) spr(c, 'ground_road', 0, x, y); }
  for (const lot of G.lots) {
    const name = `ground_${lot.side}${lot.var}`, x = sx(lot.u0, 0), y = sy(lot.u0, 0);
    if (visible(name, x, y)) spr(c, name, 0, x, y);
  }
  const an = lv.id === 4 ? 'arena_club' : 'arena_culdesac', x = sx(G.routeLen, 0), y = sy(G.routeLen, 0);
  if (visible(an, x, y)) spr(c, an, 0, x, y);
  yards(c, 'yard_near');
}
