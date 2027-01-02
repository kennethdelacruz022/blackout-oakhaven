// BLACKOUT: OAKHAVEN — Core Configuration, Weapons, Graphics Presets & 8 Cry of Fear Missions

export const GAME_VERSION = '3.9.0';
export const MAX_PLAYERS = 4;

export const BACKPACK_LEVELS = {
  1: { level: 1, name: 'LV.1 SMALL POUCH',        capacity: 10, color: '#9fb6cc', desc: 'Starter waist pouch (10 slots).' },
  2: { level: 2, name: 'LV.2 TACTICAL DAYPACK',   capacity: 18, color: '#4fc3f7', desc: 'Medium survival pack (18 slots).' },
  3: { level: 3, name: 'LV.3 MILITARY RUCKSACK',  capacity: 26, color: '#6ce8a0', desc: 'Large combat rucksack (26 slots).' },
  4: { level: 4, name: 'LV.4 SPEC-OPS HEAVY PACK',capacity: 36, color: '#ffd166', desc: 'Maximum-capacity spec-ops pack (36 slots).' }
};

export function getWeaponBagSlots(weaponId) {
  const heavy4 = { m249: 1, rpk: 1, m60: 1, sniper: 1, barrett: 1 };
  const med3   = { shotgun: 1, spas12: 1, aa12: 1, doublebarrel: 1, rifle: 1, m4a1: 1, scar: 1, aks74u: 1, aug: 1, mk14: 1 };
  const sm2    = { fireaxe: 1, deagle: 1, revolver: 1, smg: 1, ump45: 1, vector: 1, mp7: 1, p90: 1 };
  if (heavy4[weaponId]) return 4;
  if (med3[weaponId]) return 3;
  if (sm2[weaponId]) return 2;
  return 1;
}

export function generateFriendId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return 'BO-' + code;
}

export function normalizeFriendId(raw) {
  if (!raw) return '';
  const clean = String(raw).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!clean) return '';
  if (clean.startsWith('BO-')) return clean.slice(0, 12);
  if (/^[A-Z0-9]{5}$/.test(clean)) return 'BO-' + clean;
  return clean.slice(0, 16);
}

export const WEAPONS = {
  knife: {
    id: 'knife',
    name: 'M9 Bayonet',
    shortName: 'KNIFE',
    slot: 0,
    type: 'melee',
    damage: 58,
    range: 2.5,
    fireRate: 0.46,
    magSize: 0,
    reserveMax: 0,
    reloadTime: 0,
    spread: 0,
    adsSpread: 0,
    recoil: 0.01,
    pellets: 1,
    auto: false,
    adsFov: 66,
    sound: 'knife',
    desc: 'Silent tactical blade. Essential in tight, dark hallways.'
  },
  fireaxe: {
    id: 'fireaxe',
    name: 'Heavy Fire Axe',
    shortName: 'FIRE AXE',
    slot: 1,
    type: 'melee',
    damage: 118,
    range: 2.95,
    fireRate: 0.78,
    magSize: 0,
    reserveMax: 0,
    reloadTime: 0,
    spread: 0,
    adsSpread: 0,
    recoil: 0.025,
    pellets: 1,
    auto: false,
    adsFov: 66,
    sound: 'fireaxe',
    desc: 'Heavy steel rescue axe. Brutal overhead cleave with long reach.'
  },
  pistol: {
    id: 'pistol',
    name: 'M9 Tactical 9mm',
    shortName: 'M9 9MM',
    slot: 2,
    type: 'gun',
    damage: 34,
    range: 55,
    fireRate: 0.24,
    magSize: 15,
    reserveMax: 90,
    startReserve: 45,
    reloadTime: 1.55,
    spread: 0.018,
    adsSpread: 0.005,
    recoil: 0.028,
    pellets: 1,
    auto: false,
    adsFov: 56,
    sound: 'pistol',
    desc: 'Standard 9mm sidearm. Crisp handling in cramped rooms.'
  },
  deagle: {
    id: 'deagle',
    name: 'Desert Eagle .50 AE',
    shortName: 'DEAGLE',
    slot: 3,
    type: 'gun',
    damage: 96,
    range: 76,
    fireRate: 0.36,
    magSize: 7,
    reserveMax: 49,
    startReserve: 28,
    reloadTime: 1.9,
    spread: 0.02,
    adsSpread: 0.004,
    recoil: 0.072,
    pellets: 1,
    auto: false,
    adsFov: 53,
    sound: 'deagle',
    desc: 'Brushed-steel .50 AE hand cannon. Devastating semi-auto punch.'
  },
  revolver: {
    id: 'revolver',
    name: '.357 Python Magnum',
    shortName: '.357 MAG',
    slot: 4,
    type: 'gun',
    damage: 88,
    range: 72,
    fireRate: 0.48,
    magSize: 6,
    reserveMax: 42,
    startReserve: 24,
    reloadTime: 2.25,
    spread: 0.016,
    adsSpread: 0.003,
    recoil: 0.068,
    pellets: 1,
    auto: false,
    adsFov: 52,
    sound: 'revolver',
    desc: 'Heavy stainless .357 Magnum revolver. Crushing headshot stopping power.'
  },
  shotgun: {
    id: 'shotgun',
    name: 'M870 Pump Shotgun',
    shortName: 'M870',
    slot: 5,
    type: 'gun',
    damage: 25,
    range: 26,
    fireRate: 0.88,
    magSize: 6,
    reserveMax: 36,
    startReserve: 18,
    reloadTime: 2.35,
    spread: 0.082,
    adsSpread: 0.052,
    recoil: 0.098,
    pellets: 7,
    auto: false,
    adsFov: 58,
    sound: 'shotgun',
    desc: '12-gauge pump action. Devastating in narrow corridors.'
  },
  spas12: {
    id: 'spas12',
    name: 'SPAS-12 Combat',
    shortName: 'SPAS-12',
    slot: 6,
    type: 'gun',
    damage: 24,
    range: 28,
    fireRate: 0.44,
    magSize: 8,
    reserveMax: 48,
    startReserve: 24,
    reloadTime: 2.55,
    spread: 0.076,
    adsSpread: 0.046,
    recoil: 0.086,
    pellets: 7,
    auto: false,
    adsFov: 57,
    sound: 'spas12',
    desc: 'Semi-auto 12-gauge tactical shotgun with steel heatshield & folding stock.'
  },
  smg: {
    id: 'smg',
    name: 'MP5A3 Tactical',
    shortName: 'MP5',
    slot: 7,
    type: 'gun',
    damage: 24,
    range: 50,
    fireRate: 0.095,
    magSize: 30,
    reserveMax: 180,
    startReserve: 90,
    reloadTime: 1.85,
    spread: 0.032,
    adsSpread: 0.011,
    recoil: 0.021,
    pellets: 1,
    auto: true,
    adsFov: 54,
    sound: 'smg',
    desc: 'Compact 9mm SMG with reflex optic for tight room clearing.'
  },
  ump45: {
    id: 'ump45',
    name: 'UMP-45 Tactical',
    shortName: 'UMP-45',
    slot: 8,
    type: 'gun',
    damage: 34,
    range: 58,
    fireRate: 0.115,
    magSize: 25,
    reserveMax: 175,
    startReserve: 100,
    reloadTime: 1.9,
    spread: 0.026,
    adsSpread: 0.008,
    recoil: 0.024,
    pellets: 1,
    auto: true,
    adsFov: 52,
    sound: 'ump45',
    desc: 'Hard-hitting .45 ACP submachine gun with straight stick mag & crisp reflex dot.'
  },
  vector: {
    id: 'vector',
    name: 'KRISS Vector .45',
    shortName: 'VECTOR',
    slot: 9,
    type: 'gun',
    damage: 22,
    range: 48,
    fireRate: 0.062,
    magSize: 33,
    reserveMax: 231,
    startReserve: 132,
    reloadTime: 1.75,
    spread: 0.030,
    adsSpread: 0.010,
    recoil: 0.014,
    pellets: 1,
    auto: true,
    adsFov: 53,
    sound: 'vector',
    desc: 'Ultra-high-RPM .45 ACP CQB shredder with low-bore-axis recoil mitigation.'
  },
  rifle: {
    id: 'rifle',
    name: 'AK-74M Carbine',
    shortName: 'AK-74M',
    slot: 10,
    type: 'gun',
    damage: 42,
    range: 85,
    fireRate: 0.125,
    magSize: 30,
    reserveMax: 180,
    startReserve: 90,
    reloadTime: 2.15,
    spread: 0.026,
    adsSpread: 0.007,
    recoil: 0.036,
    pellets: 1,
    auto: true,
    adsFov: 48,
    sound: 'rifle',
    desc: '5.45mm assault rifle. Heavy stopping power in the dark.'
  },
  m4a1: {
    id: 'm4a1',
    name: 'M4A1 SOPMOD',
    shortName: 'M4A1',
    slot: 11,
    type: 'gun',
    damage: 38,
    range: 92,
    fireRate: 0.098,
    magSize: 30,
    reserveMax: 210,
    startReserve: 120,
    reloadTime: 1.95,
    spread: 0.021,
    adsSpread: 0.005,
    recoil: 0.027,
    pellets: 1,
    auto: true,
    adsFov: 46,
    sound: 'm4a1',
    desc: 'Spec-ops 5.56mm quad-rail carbine with Holo optic & angled foregrip.'
  },
  scar: {
    id: 'scar',
    name: 'SCAR-H 7.62 Battle Rifle',
    shortName: 'SCAR-H',
    slot: 12,
    type: 'gun',
    damage: 62,
    range: 105,
    fireRate: 0.145,
    magSize: 20,
    reserveMax: 160,
    startReserve: 80,
    reloadTime: 2.2,
    spread: 0.020,
    adsSpread: 0.004,
    recoil: 0.044,
    pellets: 1,
    auto: true,
    adsFov: 43,
    sound: 'scar',
    desc: 'Heavy 7.62 NATO FDE battle rifle with mid-range optic. Tears through armored infected.'
  },
  m249: {
    id: 'm249',
    name: 'M249 SAW LMG',
    shortName: 'M249 SAW',
    slot: 13,
    type: 'gun',
    damage: 36,
    range: 95,
    fireRate: 0.088,
    magSize: 100,
    reserveMax: 300,
    startReserve: 200,
    reloadTime: 3.35,
    spread: 0.038,
    adsSpread: 0.015,
    recoil: 0.034,
    pellets: 1,
    auto: true,
    adsFov: 50,
    sound: 'm249',
    desc: 'Belt-fed 100-round squad automatic weapon. Shreds infected hordes.'
  },
  sniper: {
    id: 'sniper',
    name: 'M24 Hunting Rifle',
    shortName: 'M24',
    slot: 14,
    type: 'gun',
    damage: 140,
    range: 125,
    fireRate: 1.25,
    magSize: 5,
    reserveMax: 30,
    startReserve: 15,
    reloadTime: 2.5,
    spread: 0.04,
    adsSpread: 0.0015,
    recoil: 0.11,
    pellets: 1,
    auto: false,
    adsFov: 28,
    sound: 'sniper',
    desc: 'Bolt-action 7.62mm rifle. Pierces thick blackout fog and bosses.'
  },
  barrett: {
    id: 'barrett',
    name: 'M82A1 .50 Cal Sniper',
    shortName: 'M82 .50',
    slot: 15,
    type: 'gun',
    damage: 240,
    range: 150,
    fireRate: 0.92,
    magSize: 10,
    reserveMax: 40,
    startReserve: 20,
    reloadTime: 2.95,
    spread: 0.045,
    adsSpread: 0.001,
    recoil: 0.135,
    pellets: 1,
    auto: false,
    adsFov: 24,
    sound: 'barrett',
    desc: 'Semi-auto .50 BMG anti-materiel rifle. Obliterates Wardens through blackout fog.'
  },
  machete: {
    id: 'machete',
    name: 'Kukri Combat Machete',
    shortName: 'MACHETE',
    slot: 16,
    type: 'melee',
    damage: 86,
    range: 2.75,
    fireRate: 0.50,
    magSize: 0,
    reserveMax: 0,
    reloadTime: 0,
    spread: 0,
    adsSpread: 0,
    recoil: 0.015,
    pellets: 1,
    auto: false,
    adsFov: 66,
    sound: 'knife',
    desc: 'Curved heavy steel kukri machete. Fast silent decapitation slashes with zero ammo.'
  },
  glock19: {
    id: 'glock19',
    name: 'Glock 19 Tactical',
    shortName: 'GLOCK 19',
    slot: 17,
    type: 'gun',
    damage: 38,
    range: 58,
    fireRate: 0.19,
    magSize: 17,
    reserveMax: 102,
    startReserve: 51,
    reloadTime: 1.4,
    spread: 0.016,
    adsSpread: 0.004,
    recoil: 0.024,
    pellets: 1,
    auto: false,
    adsFov: 56,
    sound: 'glock19',
    desc: 'Polymer-frame 17-round 9mm tactical sidearm with ultra-fast reload & crisp trigger.'
  },
  mp7: {
    id: 'mp7',
    name: 'HK MP7A1 PDW',
    shortName: 'MP7A1',
    slot: 18,
    type: 'gun',
    damage: 33,
    range: 64,
    fireRate: 0.078,
    magSize: 40,
    reserveMax: 200,
    startReserve: 120,
    reloadTime: 1.85,
    spread: 0.022,
    adsSpread: 0.007,
    recoil: 0.020,
    pellets: 1,
    auto: true,
    adsFov: 53,
    sound: 'mp7',
    desc: '4.6mm compact spec-ops PDW with 40-round mag and laser-flat automatic recoil.'
  },
  p90: {
    id: 'p90',
    name: 'FN P90 5.7mm PDW',
    shortName: 'FN P90',
    slot: 19,
    type: 'gun',
    damage: 35,
    range: 68,
    fireRate: 0.072,
    magSize: 50,
    reserveMax: 250,
    startReserve: 150,
    reloadTime: 2.15,
    spread: 0.024,
    adsSpread: 0.007,
    recoil: 0.021,
    pellets: 1,
    auto: true,
    adsFov: 52,
    sound: 'p90',
    desc: 'Iconic bullpup 5.7mm PDW with 50-round top-fed magazine. Shreds dark hallways.'
  },
  aa12: {
    id: 'aa12',
    name: 'AA-12 Auto Shotgun',
    shortName: 'AA-12',
    slot: 20,
    type: 'gun',
    damage: 24,
    range: 28,
    fireRate: 0.24,
    magSize: 20,
    reserveMax: 80,
    startReserve: 40,
    reloadTime: 2.85,
    spread: 0.072,
    adsSpread: 0.045,
    recoil: 0.055,
    pellets: 6,
    auto: true,
    adsFov: 56,
    sound: 'aa12',
    desc: 'Full-auto 20-round drum-fed 12-gauge combat shotgun. Devastating horde clearer.'
  },
  rpk: {
    id: 'rpk',
    name: 'RPK-74 Squad LMG',
    shortName: 'RPK-74',
    slot: 21,
    type: 'gun',
    damage: 54,
    range: 96,
    fireRate: 0.105,
    magSize: 75,
    reserveMax: 225,
    startReserve: 150,
    reloadTime: 3.1,
    spread: 0.032,
    adsSpread: 0.011,
    recoil: 0.046,
    pellets: 1,
    auto: true,
    adsFov: 50,
    sound: 'rpk',
    desc: 'Heavy-barrel 75-round drum LMG. Sustained high-caliber firepower for deep sectors.'
  },
  usp45: {
    id: 'usp45',
    name: 'HK USP .45 Tactical',
    shortName: 'USP .45',
    slot: 22,
    type: 'gun',
    damage: 44,
    range: 56,
    fireRate: 0.21,
    magSize: 12,
    reserveMax: 96,
    startReserve: 48,
    reloadTime: 1.55,
    spread: 0.016,
    adsSpread: 0.004,
    recoil: 0.032,
    pellets: 1,
    auto: false,
    adsFov: 56,
    sound: 'usp45',
    desc: 'Suppressed .45 ACP tactical pistol with crisp stopping power and ultra-low recoil.'
  },
  doublebarrel: {
    id: 'doublebarrel',
    name: 'Coach 12G Double-Barrel',
    shortName: 'COACH 12G',
    slot: 23,
    type: 'gun',
    damage: 34,
    range: 25,
    fireRate: 0.22,
    magSize: 2,
    reserveMax: 44,
    startReserve: 20,
    reloadTime: 1.85,
    spread: 0.088,
    adsSpread: 0.056,
    recoil: 0.095,
    pellets: 10,
    auto: false,
    adsFov: 58,
    sound: 'doublebarrel',
    desc: 'Classic survival-horror break-action twin 12-gauge. Obliterates Bloaters & Butchers up close.'
  },
  aks74u: {
    id: 'aks74u',
    name: 'AKS-74U Krinkov',
    shortName: 'AKS-74U',
    slot: 24,
    type: 'gun',
    damage: 42,
    range: 72,
    fireRate: 0.092,
    magSize: 30,
    reserveMax: 180,
    startReserve: 90,
    reloadTime: 2.05,
    spread: 0.028,
    adsSpread: 0.010,
    recoil: 0.036,
    pellets: 1,
    auto: true,
    adsFov: 51,
    sound: 'aks74u',
    desc: 'Compact folding-stock 5.45mm carbine with fast handling for tight house & tunnel sweeps.'
  },
  aug: {
    id: 'aug',
    name: 'Steyr AUG A3 Bullpup',
    shortName: 'AUG A3',
    slot: 25,
    type: 'gun',
    damage: 48,
    range: 92,
    fireRate: 0.095,
    magSize: 36,
    reserveMax: 180,
    startReserve: 108,
    reloadTime: 2.25,
    spread: 0.022,
    adsSpread: 0.006,
    recoil: 0.031,
    pellets: 1,
    auto: true,
    adsFov: 44,
    sound: 'aug',
    desc: 'Bullpup 5.56mm tactical rifle with integrated 1.8x optic for surgical mid-range headshots.'
  },
  mk14: {
    id: 'mk14',
    name: 'Mk 14 EBR 7.62 DMR',
    shortName: 'MK14 EBR',
    slot: 26,
    type: 'gun',
    damage: 94,
    range: 130,
    fireRate: 0.25,
    magSize: 20,
    reserveMax: 100,
    startReserve: 60,
    reloadTime: 2.45,
    spread: 0.018,
    adsSpread: 0.0025,
    recoil: 0.056,
    pellets: 1,
    auto: false,
    adsFov: 36,
    sound: 'mk14',
    desc: 'Semi-auto 7.62 NATO battle marksman rifle. Punches clean through Armored Butchers & Hazmats.'
  },
  m60: {
    id: 'm60',
    name: 'M60E4 Heavy Machine Gun',
    shortName: 'M60E4',
    slot: 27,
    type: 'gun',
    damage: 62,
    range: 104,
    fireRate: 0.108,
    magSize: 100,
    reserveMax: 300,
    startReserve: 200,
    reloadTime: 3.55,
    spread: 0.036,
    adsSpread: 0.013,
    recoil: 0.052,
    pellets: 1,
    auto: true,
    adsFov: 50,
    sound: 'm60',
    desc: '100-round 7.62mm NATO belt-fed beast. Mows down massive blackout hordes & Wardens.'
  }
};

export const WEAPON_ORDER = [
  'knife', 'machete', 'fireaxe', 'pistol', 'glock19', 'usp45', 'deagle', 'revolver',
  'shotgun', 'doublebarrel', 'spas12', 'aa12', 'smg', 'mp7', 'ump45', 'vector', 'p90',
  'aks74u', 'rifle', 'm4a1', 'aug', 'scar', 'mk14', 'rpk', 'm249', 'm60', 'sniper', 'barrett'
];

export const MAPS = [
  {
    id: 'oakhaven',
    name: 'OAKHAVEN TOWN',
    banner: 'OAKHAVEN QUARANTINE — 348m + FORESTS, CANALS & SUBWAY',
    subtitle: '50+ Buildings • 348m + Undergrounds',
    description: 'Massive 348m×348m quarantined town (50+ buildings) with dark outer woods, wrecked convoys, Flooded Canals (-3.2m), West Subway (-3.4m), and East Sewer Catacombs!'
  },
  {
    id: 'hospital',
    name: 'ST. JUDE HOSPITAL',
    banner: 'ST. JUDE COMPLEX — 348m + FORESTS, CANALS & SUBWAY',
    subtitle: '50+ Medical Wings • 348m + Sewers',
    description: 'Enormous 348m×348m blackout hospital campus (50+ wings) with outer quarantine barracks, ambulance wrecks, Flooded Canals, Subway Line B2, and East Sewer Catacombs.'
  },
  {
    id: 'industrial',
    name: 'IRONWORKS DOCKS',
    banner: 'IRONWORKS HARBOR — 348m + CANALS & TUNNELS',
    subtitle: '50+ Facilities • 348m + Canals',
    description: 'Sprawling 348m×348m blackout harbor (50+ buildings) packed with container mazes, abandoned freight yards, Flooded Shipping Canals, Rail Tunnels, and Sewer Catacombs.'
  },
  {
    id: 'suburbs',
    name: 'BLACKWOOD SUBURBS',
    banner: 'BLACKWOOD SUBURBS — 348m + WOODS, CANALS & SUBWAY',
    subtitle: '50+ Homes & Plazas • 348m + Woods',
    description: 'Massive 348m×348m blackout neighborhood (50+ buildings) surrounded by dense dead pine forests, wrecked commuter cars, Flooded Canals, and Underground Subway.'
  },
  {
    id: 'bunker',
    name: 'SITE-09 RAILYARD',
    banner: 'SITE-09 RAILYARD — 348m + FORESTS, SUBWAY & CANALS',
    subtitle: '50+ Bunkers • 348m + Undergrounds',
    description: 'Colossal 348m×348m military rail yard (50+ bunkers) surrounded by dark pine woods, wrecked armored convoys, Flooded Canals, Subway Tunnels, and Sewer Catacombs.'
  },
  {
    id: 'asylum',
    name: 'BLACKWOOD ASYLUM',
    banner: 'BLACKWOOD PSYCHIATRIC ASYLUM — 348m HORROR COMPOUND',
    subtitle: '☠ SCARY • 50+ Dark Wards & Morgue',
    description: 'Terrifying 348m×348m abandoned psychiatric asylum compound (50+ crumbling wards, blood-flicker corridors, dead woods, electroshock pavilion & morgue) over flooded canals and tunnels!'
  },
  {
    id: 'catacombs',
    name: 'CURSED CEMETERY',
    banner: 'HOLLOWBONE CEMETERY & CRYPT — 348m NIGHTMARE FOG',
    subtitle: '☠ SCARY • 50+ Crypts & Bone Woods',
    description: 'Eerie moonlit 348m×348m gothic graveyard & bone crypts (50+ mausoleums, ruined cathedral, gnarled dead forests, wrecked hearses) over massive sunken underground catacombs!'
  },
  {
    id: 'nmo_broadway',
    name: 'NMO: BROADWAY ESCAPE',
    mode: 'nmo',
    banner: 'BROADWAY DISTRICT — 152m×244m MULTI-WING MARATHON',
    subtitle: '★ NMRiH 7-Stage • 32 Buildings • Wide',
    description: 'Expanded non-linear No More Room in Hell marathon (152m×244m, 32 buildings with branching side-streets & alleys): Cut the gate, fuel the Generator, pry Checkpoint 3, blast the Barricade, and hold Evac!'
  },
  {
    id: 'nmo_shelter',
    name: 'NMO: SHELTER 13',
    mode: 'nmo',
    banner: 'SHELTER 13 — 152m×244m MULTI-WING BUNKER',
    subtitle: '★ NMRiH 7-Stage • 32 Rooms • Wide',
    description: 'Sprawling underground No More Room in Hell bunker complex (152m×244m, 32 rooms across central & outer service wings, 4 blast airlocks): Swipe Airlock A, restore Reactor Power, override Bulkhead C, weld the Grate, and hold the Lift!'
  },
  {
    id: 'nmo_canals',
    name: 'NMO: FLOODED CANALS',
    mode: 'nmo',
    banner: 'FLOODED CANALS — 152m×244m MULTI-WING ESCAPE',
    subtitle: '★ NMRiH Sunken Canal • 32 Buildings',
    description: 'Expanded sunken Flooded Canal district (152m×244m, 32 structures across central canal & wide east/west dockyard wings, 4 floodgates): Crank Floodgate 1, power Sluice 2, break Lock 3, detonate the Dam, and hold Evac Dock!'
  },
  {
    id: 'nmo_subway',
    name: 'NMO: SUBWAY UNDERGROUND',
    mode: 'nmo',
    banner: 'SUBWAY LEVEL B2 — 152m×244m UNDERGROUND',
    subtitle: '★ NMRiH Underground • 32 Sub-Rooms',
    description: 'Massive multi-wing Underground Subway & Catacomb labyrinth (152m×244m, 32 subterranean rooms, sunken rail pit & branching service tunnels): Swipe Metro Keycard, power Third-Rail, cut Bulkhead C, weld the Surface Hatch, and hold!'
  },
  {
    id: 'nmo_asylum',
    name: 'NMO: ABANDONED ASYLUM',
    mode: 'nmo',
    banner: 'BLACKWOOD ASYLUM LOCKDOWN — ☠ HORROR ESCAPE',
    subtitle: '☠ SCARY NMRiH • 32 Wards + Morgue',
    description: 'Nightmare multi-wing psychiatric asylum escape (152m×244m, 32 haunted patient wards, sunken -2.0m Morgue Corridor, blood-flicker strobes & 4 lockdown gates): Unlock Cellblock 1, restore Asylum Power, breach Isolation Wing, blast the Gate, and hold Helipad Evac!'
  },
  {
    id: 'nmo_hospital',
    name: 'NMO: ST. JUDE QUARANTINE',
    mode: 'nmo',
    banner: 'ST. JUDE HOSPITAL OUTBREAK — 152m×244m NMRiH ESCAPE',
    subtitle: '★ NMRiH 7-Stage • 32 Medical Wings',
    description: 'Massive quarantined hospital escape (152m×244m, 32 ER wards, ICU, Pharmacy, Operating Theaters & Helipad Plaza, 4 lockdown gates): Swipe ER Keycard, collect 3 Batteries, restore Backup Power, pry Containment Gate, detonate Barricade, and hold Medevac!'
  },
  {
    id: 'nmo_prison',
    name: 'NMO: BLACKGATE PRISON',
    mode: 'nmo',
    banner: 'BLACKGATE PENITENTIARY RIOT — 152m×244m NMRiH ESCAPE',
    subtitle: '☠ SCARY NMRiH • 32 Cellblocks & Yard',
    description: 'Grim maximum-security prison riot escape (152m×244m, 32 cellblocks, cafeteria, armory, solitary & prison yard, 4 steel gates): Unlock Cellblock A, collect 3 Breaker Cores, power Security Grid, cut Death Row Gate, weld Razor-Wire Gate, and hold Convoy Evac!'
  },
  {
    id: 'nmo_docks',
    name: 'NMO: DEADWATER HARBOR',
    mode: 'nmo',
    banner: 'DEADWATER SHIPPING PORT — 152m×244m NMRiH ESCAPE',
    subtitle: '★ NMRiH Port • 32 Depots + Slipway',
    description: 'Fog-drenched container port escape (152m×244m, 32 warehouses, drydocks, freight yards & sunken -2.2m Shipping Slipway, 4 harbor gates): Crank Yard Gate, fuel Crane Generator with 3 Diesel Cans, cut Pier Gate, blast Container Barricade, and hold Ferry Evac!'
  }
];

export const NMO_OBJECTIVES = {
  nmo_broadway: {
    mapName: 'NMO: BROADWAY ESCAPE',
    extractTime: 60,
    tool1Id: 'nmo_tool_1',
    tool1Name: 'HEAVY BOLT CUTTERS',
    tool1Hint: 'Search Back-Alley Pawnshop (Sector 1 SW)',
    gate1Id: 'nmo_gate_1',
    gate1Name: 'CHAINED BROADWAY GATE',
    gate1Action: 'CUT PADLOCKED CHAIN',
    gate1Sfx: 'boltcut',
    partName: 'GASOLINE CAN',
    partsNeeded: 3,
    genId: 'nmo_gen',
    genName: 'STREET GENERATOR',
    gate2Id: 'nmo_gate_2',
    gate2Name: 'STEEL ROLL-UP SHUTTER',
    gate2Sfx: 'door',
    tool2Id: 'nmo_tool_2',
    tool2Name: 'HYDRAULIC BREACH JAWS',
    tool2Hint: 'Search Fire Rescue Garage (Sector 3)',
    gate3Id: 'nmo_gate_3',
    gate3Name: 'QUARANTINE CHECKPOINT GATE',
    gate3Action: 'PRY OPEN CHECKPOINT GATE',
    gate3Sfx: 'boltcut',
    breachPartName: 'C4 DETONATOR CORE',
    breachPartsNeeded: 2,
    gate4Id: 'nmo_gate_4',
    gate4Name: 'COLLAPSED ALLEY BARRICADE',
    gate4Action: 'PLANT C4 BREACH CHARGE',
    gate4Sfx: 'c4',
    extractId: 'nmo_extract',
    extractName: 'EVACUATION FLARE BEACON',
    extractHoldText: 'HOLD EVACUATION PLAZA AGAINST DOUBLE WARDENS!'
  },
  nmo_shelter: {
    mapName: 'NMO: SHELTER 13',
    extractTime: 65,
    tool1Id: 'nmo_tool_1',
    tool1Name: 'SECURITY OVERRIDE KEYCARD',
    tool1Hint: 'Search Pitch-Black Intake Dormitory (Sector 1)',
    gate1Id: 'nmo_gate_1',
    gate1Name: 'BULKHEAD AIRLOCK A',
    gate1Action: 'SWIPE SECURITY KEYCARD',
    gate1Sfx: 'door',
    partName: 'REACTOR FUSE PACK',
    partsNeeded: 3,
    genId: 'nmo_gen',
    genName: 'REACTOR POWER CONSOLE',
    gate2Id: 'nmo_gate_2',
    gate2Name: 'REACTOR BLAST DOOR B',
    gate2Sfx: 'door',
    tool2Id: 'nmo_tool_2',
    tool2Name: 'SUB-LEVEL OVERRIDE MODULE',
    tool2Hint: 'Search Security Command Desk (Sector 3)',
    gate3Id: 'nmo_gate_3',
    gate3Name: 'BLAST BULKHEAD C',
    gate3Action: 'OVERRIDE BLAST BULKHEAD C',
    gate3Sfx: 'door',
    breachPartName: 'ACETYLENE WELDING TANK',
    breachPartsNeeded: 2,
    gate4Id: 'nmo_gate_4',
    gate4Name: 'WELDED ESCAPE GRATE',
    gate4Action: 'WELD OPEN ESCAPE GRATE',
    gate4Sfx: 'weld',
    extractId: 'nmo_extract',
    extractName: 'SURFACE EXTRACTION LIFT',
    extractHoldText: 'HOLD FINAL AIRLOCK UNTIL SURFACE LIFT ARRIVES!'
  },
  nmo_canals: {
    mapName: 'NMO: FLOODED CANALS',
    extractTime: 65,
    tool1Id: 'nmo_tool_1',
    tool1Name: 'SLUICE VALVE WRENCH',
    tool1Hint: 'Search South Sluice Control (Sector 1 West Towpath)',
    gate1Id: 'nmo_gate_1',
    gate1Name: 'CANAL FLOODGATE #1',
    gate1Action: 'CRANK OPEN FLOODGATE #1',
    gate1Sfx: 'door',
    partName: 'PUMP BATTERY PACK',
    partsNeeded: 3,
    genId: 'nmo_gen',
    genName: 'DRAINAGE PUMP CONSOLE',
    gate2Id: 'nmo_gate_2',
    gate2Name: 'MAIN SLUICE BARRIER #2',
    gate2Sfx: 'door',
    tool2Id: 'nmo_tool_2',
    tool2Name: 'HEAVY BOLT BREAKERS',
    tool2Hint: 'Search Harbor Maintenance Bay (Sector 3)',
    gate3Id: 'nmo_gate_3',
    gate3Name: 'CANAL LOCK GATE #3',
    gate3Action: 'BREAK CANAL LOCK #3',
    gate3Sfx: 'boltcut',
    breachPartName: 'C4 DAM CHARGE',
    breachPartsNeeded: 2,
    gate4Id: 'nmo_gate_4',
    gate4Name: 'COLLAPSED CANAL DAM',
    gate4Action: 'DETONATE COLLAPSED DAM',
    gate4Sfx: 'c4',
    extractId: 'nmo_extract',
    extractName: 'CANAL EVACUATION DOCK',
    extractHoldText: 'HOLD CANAL EVACUATION DOCK FOR RESCUE BOAT!'
  },
  nmo_subway: {
    mapName: 'NMO: SUBWAY UNDERGROUND',
    extractTime: 70,
    tool1Id: 'nmo_tool_1',
    tool1Name: 'METRO MASTER KEYCARD',
    tool1Hint: 'Search South Ticket Concourse (Sector 1 West)',
    gate1Id: 'nmo_gate_1',
    gate1Name: 'TURNSTILE SECURITY GATE',
    gate1Action: 'SWIPE METRO KEYCARD',
    gate1Sfx: 'door',
    partName: 'THIRD-RAIL POWER CELL',
    partsNeeded: 3,
    genId: 'nmo_gen',
    genName: 'THIRD-RAIL SUBSTATION',
    gate2Id: 'nmo_gate_2',
    gate2Name: 'SUBWAY BLAST SHUTTER B',
    gate2Sfx: 'door',
    tool2Id: 'nmo_tool_2',
    tool2Name: 'HYDRAULIC TUNNEL CUTTER',
    tool2Hint: 'Search Track Maintenance Depot (Sector 3)',
    gate3Id: 'nmo_gate_3',
    gate3Name: 'TUNNEL BULKHEAD DOOR C',
    gate3Action: 'CUT TUNNEL BULKHEAD C',
    gate3Sfx: 'boltcut',
    breachPartName: 'ACETYLENE WELDING TANK',
    breachPartsNeeded: 2,
    gate4Id: 'nmo_gate_4',
    gate4Name: 'WELDED SURFACE HATCH',
    gate4Action: 'WELD OPEN SURFACE HATCH',
    gate4Sfx: 'weld',
    extractId: 'nmo_extract',
    extractName: 'SURFACE ESCAPE SHAFT',
    extractHoldText: 'HOLD SURFACE ESCAPE SHAFT AGAINST DOUBLE WARDENS!'
  },
  nmo_asylum: {
    mapName: 'NMO: ABANDONED ASYLUM',
    extractTime: 70,
    tool1Id: 'nmo_tool_1',
    tool1Name: 'WARDEN MASTER KEYRING',
    tool1Hint: 'Search Intake Reception Ward (Sector 1 West)',
    gate1Id: 'nmo_gate_1',
    gate1Name: 'CELLBLOCK IRON GATE A',
    gate1Action: 'UNLOCK CELLBLOCK GATE A',
    gate1Sfx: 'door',
    partName: 'ASYLUM FUSE CARTRIDGE',
    partsNeeded: 3,
    genId: 'nmo_gen',
    genName: 'BASEMENT POWER BREAKER',
    gate2Id: 'nmo_gate_2',
    gate2Name: 'MORGUE SECURITY SHUTTER B',
    gate2Sfx: 'door',
    tool2Id: 'nmo_tool_2',
    tool2Name: 'SURGICAL BOLT SHEARS',
    tool2Hint: 'Search Autopsy & Electroshock Wing (Sector 3)',
    gate3Id: 'nmo_gate_3',
    gate3Name: 'ISOLATION LOCKDOWN GATE C',
    gate3Action: 'SHEAR ISOLATION CHAINS',
    gate3Sfx: 'boltcut',
    breachPartName: 'BREACHING CHARGE PACK',
    breachPartsNeeded: 2,
    gate4Id: 'nmo_gate_4',
    gate4Name: 'BARRICADED COURTYARD GATE',
    gate4Action: 'DETONATE COURTYARD GATE',
    gate4Sfx: 'c4',
    extractId: 'nmo_extract',
    extractName: 'ASYLUM HELIPAD BEACON',
    extractHoldText: 'HOLD ASYLUM COURTYARD HELIPAD AGAINST NIGHTMARE WARDENS!'
  },
  nmo_hospital: {
    mapName: 'NMO: ST. JUDE QUARANTINE',
    extractTime: 70,
    tool1Id: 'nmo_tool_1',
    tool1Name: 'ER MASTER KEYCARD',
    tool1Hint: 'Search Triage & Ambulance Bay (Sector 1)',
    gate1Id: 'nmo_gate_1',
    gate1Name: 'EMERGENCY LOCKDOWN DOOR A',
    gate1Action: 'SWIPE ER KEYCARD',
    gate1Sfx: 'door',
    partName: 'BACKUP BATTERY MODULE',
    partsNeeded: 3,
    genId: 'nmo_gen',
    genName: 'HOSPITAL BACKUP GENERATOR',
    gate2Id: 'nmo_gate_2',
    gate2Name: 'SURGICAL BLAST SHUTTER B',
    gate2Sfx: 'door',
    tool2Id: 'nmo_tool_2',
    tool2Name: 'HYDRAULIC JAWS OF LIFE',
    tool2Hint: 'Search Operating Theater Wing (Sector 3)',
    gate3Id: 'nmo_gate_3',
    gate3Name: 'BIOHAZARD CONTAINMENT GATE C',
    gate3Action: 'PRY CONTAINMENT GATE C',
    gate3Sfx: 'boltcut',
    breachPartName: 'THERMITE BREACH CHARGE',
    breachPartsNeeded: 2,
    gate4Id: 'nmo_gate_4',
    gate4Name: 'COLLAPSED HELIPAD BARRICADE',
    gate4Action: 'DETONATE HELIPAD BARRICADE',
    gate4Sfx: 'c4',
    extractId: 'nmo_extract',
    extractName: 'MEDEVAC CHOPPER BEACON',
    extractHoldText: 'HOLD HOSPITAL HELIPAD FOR MEDEVAC EXTRACTION!'
  },
  nmo_prison: {
    mapName: 'NMO: BLACKGATE PRISON',
    extractTime: 75,
    tool1Id: 'nmo_tool_1',
    tool1Name: 'CELLBLOCK MASTER KEYS',
    tool1Hint: 'Search Prison Intake & Guard Desk (Sector 1)',
    gate1Id: 'nmo_gate_1',
    gate1Name: 'CELLBLOCK A IRON GATE',
    gate1Action: 'UNLOCK CELLBLOCK A GATE',
    gate1Sfx: 'door',
    partName: 'SUBSTATION BREAKER CORE',
    partsNeeded: 3,
    genId: 'nmo_gen',
    genName: 'PRISON SECURITY GENERATOR',
    gate2Id: 'nmo_gate_2',
    gate2Name: 'YARD SECURITY SHUTTER B',
    gate2Sfx: 'door',
    tool2Id: 'nmo_tool_2',
    tool2Name: 'HEAVY PRISON BOLT CUTTERS',
    tool2Hint: 'Search Armory & Guardhouse (Sector 3)',
    gate3Id: 'nmo_gate_3',
    gate3Name: 'DEATH ROW LOCKDOWN GATE C',
    gate3Action: 'CUT DEATH ROW CHAINS',
    gate3Sfx: 'boltcut',
    breachPartName: 'ACETYLENE CUTTING TANK',
    breachPartsNeeded: 2,
    gate4Id: 'nmo_gate_4',
    gate4Name: 'PERIMETER RAZOR-WIRE GATE',
    gate4Action: 'WELD OPEN PERIMETER GATE',
    gate4Sfx: 'weld',
    extractId: 'nmo_extract',
    extractName: 'ARMORED CONVOY SIREN',
    extractHoldText: 'HOLD BLACKGATE PRISON YARD UNTIL RESCUE CONVOY ARRIVES!'
  },
  nmo_docks: {
    mapName: 'NMO: DEADWATER HARBOR',
    extractTime: 75,
    tool1Id: 'nmo_tool_1',
    tool1Name: 'HARBOR GATE WRENCH',
    tool1Hint: 'Search Customs & Port Gatehouse (Sector 1)',
    gate1Id: 'nmo_gate_1',
    gate1Name: 'CONTAINER YARD GATE #1',
    gate1Action: 'CRANK YARD GATE #1',
    gate1Sfx: 'door',
    partName: 'MARINE DIESEL CAN',
    partsNeeded: 3,
    genId: 'nmo_gen',
    genName: 'CRANE POWER GENERATOR',
    gate2Id: 'nmo_gate_2',
    gate2Name: 'DRYDOCK BLAST DOOR #2',
    gate2Sfx: 'door',
    tool2Id: 'nmo_tool_2',
    tool2Name: 'HYDRAULIC CARGO CUTTER',
    tool2Hint: 'Search Drydock Maintenance Bay (Sector 3)',
    gate3Id: 'nmo_gate_3',
    gate3Name: 'PIER SECURITY GATE #3',
    gate3Action: 'CUT PIER SECURITY GATE',
    gate3Sfx: 'boltcut',
    breachPartName: 'C4 DEMOLITION PACK',
    breachPartsNeeded: 2,
    gate4Id: 'nmo_gate_4',
    gate4Name: 'JACKKNIFED CONTAINER BARRICADE',
    gate4Action: 'BLAST CONTAINER BARRICADE',
    gate4Sfx: 'c4',
    extractId: 'nmo_extract',
    extractName: 'RESCUE FERRY HORN',
    extractHoldText: 'HOLD DEADWATER FERRY PIER AGAINST DOUBLE WARDENS!'
  }
};

export const DIFFICULTIES = [
  {
    id: 'easy',
    name: 'SURVIVOR',
    tag: 'EASY',
    color: '#43c57b',
    hpMult: 0.72,
    dmgMult: 0.65,
    speedMult: 0.86,
    maxAliveDelta: -3,
    spawnDelayMult: 1.35,
    bleedMult: 0.50,
    infectMult: 0.45,
    hearRadius: 20,
    packAlertRadius: 12,
    flankAggro: 0.25,
    runnerBias: 0.16,
    startBandages: 3,
    startPills: 2,
    desc: 'Forgiving survival horror — slower zombies, lower damage, extra bandages & pills.'
  },
  {
    id: 'normal',
    name: 'BLACKOUT',
    tag: 'NORMAL',
    color: '#e6a83a',
    hpMult: 1.0,
    dmgMult: 1.0,
    speedMult: 1.0,
    maxAliveDelta: 0,
    spawnDelayMult: 1.0,
    bleedMult: 1.0,
    infectMult: 1.0,
    hearRadius: 30,
    packAlertRadius: 18,
    flankAggro: 0.65,
    runnerBias: 0.28,
    startBandages: 2,
    startPills: 1,
    desc: 'Balanced tactical horror — zombies hunt gunfire, flank corridors & swarm doorways.'
  },
  {
    id: 'hard',
    name: 'NIGHTMARE',
    tag: 'HARD',
    color: '#ef5350',
    hpMult: 1.32,
    dmgMult: 1.35,
    speedMult: 1.14,
    maxAliveDelta: 3,
    spawnDelayMult: 0.78,
    bleedMult: 1.35,
    infectMult: 1.35,
    hearRadius: 44,
    packAlertRadius: 24,
    flankAggro: 0.90,
    runnerBias: 0.40,
    startBandages: 2,
    startPills: 1,
    desc: 'Relentless infected — faster flanking packs, keen hearing, higher bleed & infection risk.'
  },
  {
    id: 'insane',
    name: 'NO ROOM IN HELL',
    tag: 'INSANE',
    color: '#ff2e2e',
    hpMult: 1.65,
    dmgMult: 1.65,
    speedMult: 1.24,
    maxAliveDelta: 5,
    spawnDelayMult: 0.64,
    bleedMult: 1.65,
    infectMult: 1.65,
    hearRadius: 60,
    packAlertRadius: 30,
    flankAggro: 1.0,
    runnerBias: 0.52,
    startBandages: 1,
    startPills: 1,
    desc: 'Brutal hardcore blackout — lethal headshots essential, aggressive sprinting hordes & pack ambushes.'
  }
];

export const GRAPHICS_PRESETS = {
  ultra_low: {
    label: 'Ultra Low (Low-End Max FPS)',
    resolutionScale: 0.50,
    shadows: 'off',
    shadowMapSize: 256,
    antialias: false,
    volumetricBeams: false,
    remoteLightsMode: 'beams',
    particles: 'off',
    drawDistance: 38,
    postFX: false,
    targetFps: 60
  },
  low: {
    label: 'Low (Smooth Mobile)',
    resolutionScale: 0.62,
    shadows: 'off',
    shadowMapSize: 256,
    antialias: false,
    volumetricBeams: true,
    remoteLightsMode: 'beams',
    particles: 'off',
    drawDistance: 48,
    postFX: false,
    targetFps: 60
  },
  medium: {
    label: 'Medium (Balanced)',
    resolutionScale: 0.72,
    shadows: 'low',
    shadowMapSize: 512,
    antialias: false,
    volumetricBeams: true,
    remoteLightsMode: 'beams',
    particles: 'minimal',
    drawDistance: 58,
    postFX: true,
    targetFps: 60
  },
  high: {
    label: 'High (Realistic)',
    resolutionScale: 0.88,
    shadows: 'medium',
    shadowMapSize: 1024,
    antialias: true,
    volumetricBeams: true,
    remoteLightsMode: 'full',
    particles: 'standard',
    drawDistance: 72,
    postFX: true,
    targetFps: 60
  },
  ultra: {
    label: 'Ultra (Cinematic)',
    resolutionScale: 1.0,
    shadows: 'high',
    shadowMapSize: 2048,
    antialias: true,
    volumetricBeams: true,
    remoteLightsMode: 'full',
    particles: 'rich',
    drawDistance: 90,
    postFX: true,
    targetFps: 120
  }
};

export const DEFAULT_SETTINGS = {
  preset: 'medium',
  resolutionScale: 0.72,
  targetFps: 60,
  autoOptimizeFps: true,
  shadows: 'low',
  volumetricBeams: true,
  remoteLightsMode: 'beams',
  particles: 'minimal', // rain only (no floating white dust!)
  drawDistance: 58,
  postFX: true,
  fov: 72,
  touchSensitivity: 1.0,
  adsSensitivity: 0.55,
  joystickMode: 'floating', // 'floating' (Floating & Follow) | 'fixed'
  gyroMode: 'always', // 'off' | 'always' | 'ads'
  gyroSensitivity: 1.2,
  gyroSensX: 1.2,
  gyroSensY: 1.0,
  gyroAdsSens: 0.75,
  gyroSmooth: 0.30,
  gyroInvert: false,
  gyroInvertX: false,
  gyroInvertY: false,
  invertY: false,
  hudScale: 1.0,
  hudLayout: {},
  showFps: true,
  haptics: true,
  masterVolume: 0.82,
  sfxVolume: 0.92,
  ambientVolume: 0.78,
  voiceEnabled: true,
  voiceVolume: 1.0,
  voiceRadioFilter: true,
  playerId: '',
  playerName: 'OP-' + Math.floor(100 + Math.random() * 899),
  friends: [],
  selectedMap: 'oakhaven',
  selectedDifficulty: 'normal',
  selectedMission: 'blackout_protocol',
  skipIntro: false,
  // Customizable Tactical Crosshair
  crosshairEnabled: true,
  crosshairStyle: 'cross',
  crosshairColor: '#e8f1fa',
  crosshairSize: 8,
  crosshairThickness: 2,
  crosshairGap: 5,
  crosshairOpacity: 0.90,
  crosshairCenterDot: true,
  crosshairDynamic: true
};

// 8 Extended Cry of Fear-Style Blackout Missions scaled to the massive 348m (50+ building) maps!
export const MISSIONS = [
  {
    id: 'blackout_protocol',
    title: 'CH.1 — BLACKOUT PROTOCOL',
    subtitle: 'Extended 5-Stage Campaign (10 Fuses + 3 Bosses + 70s)',
    description: 'Search 50+ dark buildings & outer woods for 10 Fuse Cells, restart the Substation Generator, survive a Butcher & Twin Warden ambush, and hold extraction for 70s at the Radio Tower.',
    difficulty: 'CAMPAIGN'
  },
  {
    id: 'lost_squad',
    title: 'CH.2 — MISSING IN THE DARK',
    subtitle: 'Recover 16 Fallen Dog Tags + 65s Escape',
    description: 'Alpha, Bravo & Echo Squads vanished across the 348m quarantine zone. Locate all 16 Dog Tags in pitch-dark buildings and outer woods, then hold extraction for 65 seconds.',
    difficulty: 'HORROR'
  },
  {
    id: 'cursed_totems',
    title: 'CH.3 — BLOOD RITUAL',
    subtitle: 'Destroy 16 Cursed Relics + Boss Ambushes',
    description: 'Sixteen crimson relics hidden across inner, outer, and forest blackout structures are summoning Phantoms, Bloaters, and Wardens from the fog. Shatter all 16 relics to break the curse.',
    difficulty: 'CREEPY'
  },
  {
    id: 'black_box',
    title: 'CH.4 — SIGNAL UPLOAD',
    subtitle: 'Recover 4 Far-Outer Drives & Hold (80s)',
    description: 'Recover all 4 Encrypted Black-Box Drives from the far corners of the 348m quarantine perimeter, carry them back to the Emergency Terminal, and hold for 80 seconds while uploading.',
    difficulty: 'TENSE'
  },
  {
    id: 'house_sweep',
    title: 'CH.5 — SECTOR PURGE',
    subtitle: 'Eliminate 60 Infected Across 348m',
    description: 'Sweep through expanded quarantine avenues, forests, and 50+ dark buildings. Scavenge M60E4, AUG A3, Mk 14 EBR, and .50 Cal rifles to purge 60 infected monstrosities.',
    difficulty: 'TACTICAL'
  },
  {
    id: 'twin_wardens',
    title: 'CH.6 — WARDEN PACK HUNT',
    subtitle: 'Marathon Boss Hunt (6 Heavy Bosses)',
    description: 'Six towering Wardens and Armored Butchers are stalking the 348m blackout districts. Scavenge heavy firearms like the M82A1 .50 Cal, M60E4, and Coach 12G to bring them all down.',
    difficulty: 'BOSS'
  },
  {
    id: 'cry_of_darkness',
    title: 'CH.7 — CRY OF DARKNESS',
    subtitle: 'Nightmare Purge (45 Kills + 50s Extract)',
    description: 'Extreme psychological blackout horror: pitch-black fog, storm flashes, Phantoms, Bloaters & relentless hordes around every corner. Eliminate 45 entities and hold extraction for 50s.',
    difficulty: 'NIGHTMARE'
  },
  {
    id: 'endless_night',
    title: 'CH.8 — ENDLESS BLACKOUT',
    subtitle: 'Marathon Co-op Wave Survival (1–4 Players)',
    description: 'Hold the massive 348m blackout sector (50+ buildings) with up to 4 online players against escalating waves of all 9 undead horror types until dawn never comes.',
    difficulty: 'SURVIVAL'
  }
];

export const QUICK_COMMS = [
  'Stay close — narrow corridor ahead!',
  'Found a gun in this room!',
  'Something is inside this room!',
  'Watch my flashlight beam!',
  'Low ammo / need medkit!',
  'Warden spotted nearby!'
];

const SETTINGS_KEY = 'blackout_oakhaven_settings_v2';

export function loadSettings() {
  let raw = '';
  // 1. Prefer native Android SharedPreferences (permanent across app restarts/reboots)
  try {
    if (typeof window !== 'undefined' && window.AndroidBridge && typeof window.AndroidBridge.loadSettingsJson === 'function') {
      const nativeRaw = window.AndroidBridge.loadSettingsJson();
      if (nativeRaw && nativeRaw.trim().length > 2) raw = nativeRaw;
    }
  } catch {}
  // 2. Fallback to browser/WebView localStorage
  if (!raw) {
    try {
      const lsRaw = localStorage.getItem(SETTINGS_KEY);
      if (lsRaw && lsRaw.trim().length > 2) raw = lsRaw;
    } catch {}
  }
  if (!raw) {
    const initial = { ...DEFAULT_SETTINGS, playerId: generateFriendId(), friends: [] };
    saveSettings(initial);
    return initial;
  }
  try {
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_SETTINGS, ...parsed };
    if (!merged.playerId || typeof merged.playerId !== 'string' || merged.playerId.length < 4) {
      merged.playerId = generateFriendId();
    }
    if (!Array.isArray(merged.friends)) {
      merged.friends = [];
    } else {
      merged.friends = merged.friends
        .filter((f) => f && f.id)
        .map((f) => ({
          id: normalizeFriendId(f.id),
          name: String(f.name || f.id).slice(0, 14),
          addedAt: f.addedAt || Date.now(),
          pending: Boolean(f.pending)
        }));
    }
    // Sync back to both stores so AndroidBridge and localStorage stay identical
    try {
      const json = JSON.stringify(merged);
      localStorage.setItem(SETTINGS_KEY, json);
      if (typeof window !== 'undefined' && window.AndroidBridge && typeof window.AndroidBridge.saveSettingsJson === 'function') {
        window.AndroidBridge.saveSettingsJson(json);
      }
    } catch {}
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS, playerId: generateFriendId(), friends: [] };
  }
}

export function saveSettings(settings) {
  let json = '';
  try {
    json = JSON.stringify(settings);
  } catch {
    return;
  }
  // Write synchronously to native Android SharedPreferences first
  try {
    if (typeof window !== 'undefined' && window.AndroidBridge && typeof window.AndroidBridge.saveSettingsJson === 'function') {
      window.AndroidBridge.saveSettingsJson(json);
    }
  } catch {}
  // Also mirror to localStorage
  try {
    localStorage.setItem(SETTINGS_KEY, json);
  } catch {}
}

export function applyPresetToSettings(settings, presetKey) {
  const p = GRAPHICS_PRESETS[presetKey];
  if (!p) return settings;
  return {
    ...settings,
    preset: presetKey,
    resolutionScale: p.resolutionScale,
    shadows: p.shadows,
    volumetricBeams: p.volumetricBeams,
    remoteLightsMode: p.remoteLightsMode,
    particles: p.particles,
    drawDistance: p.drawDistance,
    postFX: p.postFX,
    targetFps: p.targetFps
  };
}
