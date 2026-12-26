// The HOA board, one member per route. All names and characters are original.
export const LEVELS = [
  {
    id: 1, key: 'l1', music: 'l1', title: 'ROUTE 1: DUES', time: 'DUSK',
    boss: 'treasurer', bossName: 'MARJORIE PELL', bossRole: 'HOA TREASURER',
    dossier: ['Collected $48,112 in late fees', 'from a dead child. Twice.', 'Keeps the cash box chained to her wrist.'],
    lots: 34, sky: '#e8875a', tint: 'rgba(255,140,60,0.10)', grassTint: '#5d7a35', night: 0,
    enemies: { collector: 0.6, golfcart: 0.15, car: 0.25 }, density: 0.7, santas: 0.35, hooks: 0, subRatio: 0.55, hellish: 0.1,
  },
  {
    id: 2, key: 'l2', music: 'l2', title: 'ROUTE 2: COMPLIANCE', time: 'NOON',
    boss: 'dale', bossName: 'DALE KETTERING', bossRole: 'LANDSCAPE COMPLIANCE CHAIR',
    dossier: ['Measures every blade. 2.5 inches.', 'Not 2.6. Never 2.6.', 'Rides a mower he calls THE MULCHER.'],
    lots: 38, sky: '#d9e39a', tint: 'rgba(220,255,120,0.07)', grassTint: '#6a8a30', night: 0,
    enemies: { inspector: 0.5, mower: 0.25, car: 0.25 }, density: 0.8, santas: 0.3, hooks: 1, subRatio: 0.5, hellish: 0.3,
    sprinklers: 0.35,
  },
  {
    id: 3, key: 'l3', music: 'l3', title: 'ROUTE 3: THE WATCH', time: 'EVENING',
    boss: 'bev', bossName: 'BEV THORNQUIST', bossRole: 'NEIGHBORHOOD WATCH CAPTAIN',
    dossier: ['Has watched you since 1983.', 'Through binoculars. Through walls.', 'Calls it in. Always calls it in.'],
    lots: 42, sky: '#8a4a9a', tint: 'rgba(120,40,160,0.16)', grassTint: '#46612c', night: 0.35,
    enemies: { patrol: 0.4, collector: 0.2, car: 0.4 }, density: 0.9, santas: 0.4, hooks: 2, subRatio: 0.5, hellish: 0.55,
    peepers: 0.6,
  },
  {
    id: 4, key: 'l4', music: 'l4', title: 'ROUTE 4: THE MEETING', time: 'MIDNIGHT',
    boss: 'gordon', bossName: 'GORDON HALE', bossRole: 'HOA PRESIDENT',
    dossier: ['Lanyard. Clipboard. Hedge trimmer.', 'Has never lost a vote.', 'Tonight the board meets in the clubhouse.'],
    lots: 46, sky: '#1a1440', tint: 'rgba(20,20,90,0.30)', grassTint: '#2f4420', night: 0.6,
    enemies: { cultist: 0.55, patrol: 0.15, golfcart: 0.1, car: 0.2 }, density: 1.0, santas: 0.45, hooks: 4, subRatio: 0.45, hellish: 0.95,
    peepers: 0.3, chains: 0.3,
  },
];

// Paper types. lvl = upgrade level 1..3 bought in the shop.
export const WEAPONS = [
  { id: 'std', name: 'MORNING EDITION', short: 'PAPER', desc: 'Delivers. Bruises.', cost: 0, ammoCost: 0 },
  { id: 'flame', name: 'FLAMING EDITION', short: 'FLAME', desc: 'Sets the board on fire. Lights gasoline.', cost: 60, ammoCost: 15 },
  { id: 'boom', name: 'EXPLOSIVE EDITION', short: 'BOOM', desc: 'Front page. Back page. Everywhere.', cost: 90, ammoCost: 20 },
  { id: 'barb', name: 'BARBED-WIRE EDITION', short: 'BARB', desc: 'Rolled in razor wire. Goes through people.', cost: 80, ammoCost: 15 },
  { id: 'gas', name: 'GASOLINE EDITION', short: 'GAS', desc: 'Soaked. Leaves a slick. Add fire.', cost: 50, ammoCost: 10 },
  { id: 'shrap', name: 'SHRAPNEL EDITION', short: 'SHRAP', desc: 'Packed with roofing nails. Splits on impact.', cost: 100, ammoCost: 20 },
  { id: 'eye', name: 'EYEBALL GRENADE', short: 'EYE', desc: 'It rolls. It looks. It finds them. It pops.', cost: 140, ammoCost: 30 },
];
export const WEAPON_IDX = Object.fromEntries(WEAPONS.map((w, i) => [w.id, i]));
