// BLACKOUT: OAKHAVEN — Core Configuration, Weapons, Graphics Presets & 8 Cry of Fear Missions

export const GAME_VERSION = '3.4.0';
export const MAX_PLAYERS = 4;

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
  }
};

export const WEAPON_ORDER = [
  'knife', 'fireaxe', 'pistol', 'deagle', 'revolver',
  'shotgun', 'spas12', 'smg', 'ump45', 'vector',
  'rifle', 'm4a1', 'scar', 'm249', 'sniper', 'barrett'
];

export const MAPS = [
  {
    id: 'oakhaven',
    name: 'OAKHAVEN TOWN',
    banner: 'OAKHAVEN QUARANTINE — 288m + CANALS & SUBWAY',
    subtitle: '37 Buildings • 288m + Undergrounds',
    description: 'Massive 288m×288m quarantined town (37 buildings) encircled by North/South Flooded Canals (-3.2m), West Underground Subway Tunnel (-3.4m), and East Sewer Catacombs!'
  },
  {
    id: 'hospital',
    name: 'ST. JUDE HOSPITAL',
    banner: 'ST. JUDE COMPLEX — 288m + CANALS & SUBWAY',
    subtitle: '37 Medical Wings • 288m + Sewers',
    description: 'Enormous 288m×288m blackout hospital campus (37 wings) with sunken Flooded Drainage Canals, Underground Subway Line B2, and pitch-black East Sewer Catacombs.'
  },
  {
    id: 'industrial',
    name: 'IRONWORKS DOCKS',
    banner: 'IRONWORKS HARBOR — 288m + CANALS & TUNNELS',
    subtitle: '37 Facilities • 288m + Canals',
    description: 'Sprawling 288m×288m blackout harbor (37 buildings) packed with container mazes, massive Flooded Shipping Canals, Underground Rail Tunnels, and Sewer Catacombs.'
  },
  {
    id: 'suburbs',
    name: 'BLACKWOOD SUBURBS',
    banner: 'BLACKWOOD SUBURBS — 288m + CANALS & SUBWAY',
    subtitle: '37 Homes & Plazas • 288m + Canals',
    description: 'Massive 288m×288m blackout neighborhood (37 buildings) surrounded by Flooded Drainage Canals, West Underground Subway Line, and East Storm Sewer Catacombs.'
  },
  {
    id: 'bunker',
    name: 'SITE-09 RAILYARD',
    banner: 'SITE-09 RAILYARD — 288m + SUBWAY & CANALS',
    subtitle: '37 Bunkers • 288m + Undergrounds',
    description: 'Colossal 288m×288m military rail yard (37 bunkers) linked to a 1,000m perimeter ring of Flooded Canals, Underground Subway Tunnels, and Deep Sewer Catacombs.'
  },
  {
    id: 'nmo_broadway',
    name: 'NMO: BROADWAY ESCAPE',
    mode: 'nmo',
    banner: 'BROADWAY DISTRICT — 5-SECTOR MARATHON',
    subtitle: '★ NMRiH 7-Stage • 4 Gates • 244m',
    description: 'Long No More Room in Hell marathon (244m, 22 buildings, 4 locked gates): Cut the chained gate, scavenge 3 Gas Cans for the Generator, pry open the Checkpoint Gate, gather 2 C4 Cores to blast the barricade, and hold Evac Plaza for 60s!'
  },
  {
    id: 'nmo_shelter',
    name: 'NMO: SHELTER 13',
    mode: 'nmo',
    banner: 'SHELTER 13 — 5-SECTOR MARATHON',
    subtitle: '★ NMRiH 7-Stage • 4 Airlocks • 244m',
    description: 'Deep underground No More Room in Hell bunker marathon (244m, 22 rooms, 4 blast barriers): Swipe Airlock A, restore Reactor Power with 3 Fuse Packs, override Bulkhead C, find 2 Welding Tanks for the Escape Grate, and hold the Surface Lift for 65s!'
  },
  {
    id: 'nmo_canals',
    name: 'NMO: FLOODED CANALS',
    mode: 'nmo',
    banner: 'FLOODED CANALS — 5-SECTOR NMRiH MARATHON',
    subtitle: '★ NMRiH Sunken Canal • 4 Floodgates',
    description: 'Massive sunken Flooded Drainage Canal escape (244m, 22 canal structures, 4 floodgates): Open Floodgate 1 with the Sluice Wrench, scavenge 3 Pump Batteries to raise Sluice 2, break Canal Lock 3, plant 2 C4 Charges on the Collapsed Dam, and hold Evac Dock for 65s!'
  },
  {
    id: 'nmo_subway',
    name: 'NMO: SUBWAY UNDERGROUND',
    mode: 'nmo',
    banner: 'SUBWAY LEVEL B2 — 5-SECTOR NMRiH MARATHON',
    subtitle: '★ NMRiH Underground • 4 Bulkheads',
    description: 'Claustrophobic enclosed Underground Subway & Catacomb marathon (244m, 22 subterranean rooms, sunken rail pit): Swipe the Metro Keycard, restore Third-Rail Power with 3 Cells, cut Bulkhead C, weld open the Surface Hatch with 2 Tanks, and hold for 70s!'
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
  showRadar: true,
  haptics: true,
  masterVolume: 0.82,
  sfxVolume: 0.92,
  ambientVolume: 0.78,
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

// 8 Extended Cry of Fear-Style Blackout Missions scaled to the massive 248m (33-building) maps!
export const MISSIONS = [
  {
    id: 'blackout_protocol',
    title: 'CH.1 — BLACKOUT PROTOCOL',
    subtitle: 'Long 4-Stage Campaign (8 Fuses + 2 Wardens + 65s)',
    description: 'Explore inner, mid & far-outer districts for weapons and 8 Fuse Cells, restart the Substation Generator, slay Twin Wardens, and hold extraction for 65s at the Radio Tower.',
    difficulty: 'CAMPAIGN'
  },
  {
    id: 'lost_squad',
    title: 'CH.2 — MISSING IN THE DARK',
    subtitle: 'Recover 12 Fallen Dog Tags + 60s Escape',
    description: 'Alpha & Bravo Squads vanished across the massive 33-building quarantine zone. Locate all 12 Dog Tags in pitch-dark rooms, then hold the Radio Tower for 60 seconds.',
    difficulty: 'HORROR'
  },
  {
    id: 'cursed_totems',
    title: 'CH.3 — BLOOD RITUAL',
    subtitle: 'Destroy 12 Cursed Relics + Boss Ambushes',
    description: 'Twelve crimson relics hidden across inner, mid, and far-outer blackout buildings are summoning hordes and Wardens from the fog. Shatter all 12 relics to break the curse.',
    difficulty: 'CREEPY'
  },
  {
    id: 'black_box',
    title: 'CH.4 — SIGNAL UPLOAD',
    subtitle: 'Recover 3 Far-Outer Drives & Hold (75s)',
    description: 'Recover all 3 Encrypted Black-Box Drives from the far-outer corners (NW, NE, SE), carry them back to the flickering Emergency Terminal, and hold for 75 seconds while uploading.',
    difficulty: 'TENSE'
  },
  {
    id: 'house_sweep',
    title: 'CH.5 — SECTOR PURGE',
    subtitle: 'Eliminate 45 Entities Across 248m',
    description: 'Sweep through expanded quarantine avenues and 33 dark buildings. Scavenge SCAR-H, Vector, M249, and .50 Cal rifles to purge 45 Stalkers, Crawlers, and Screamers.',
    difficulty: 'TACTICAL'
  },
  {
    id: 'twin_wardens',
    title: 'CH.6 — WARDEN PACK HUNT',
    subtitle: 'Marathon Boss Hunt (5 Wardens)',
    description: 'Five towering Wardens are stalking the 248m blackout districts. Scavenge heavy firearms like the M82A1 .50 Cal, SCAR-H, and M249 SAW to bring all five monsters down.',
    difficulty: 'BOSS'
  },
  {
    id: 'cry_of_darkness',
    title: 'CH.7 — CRY OF DARKNESS',
    subtitle: 'Long Nightmare Purge (35 Kills + 45s Extract)',
    description: 'Extreme psychological blackout horror: tighter darkness and relentless hordes around every corner. Eliminate 35 entities and hold extraction for 45 seconds at the Radio Tower.',
    difficulty: 'NIGHTMARE'
  },
  {
    id: 'endless_night',
    title: 'CH.8 — ENDLESS BLACKOUT',
    subtitle: 'Marathon Co-op Wave Survival (1–4 Players)',
    description: 'Hold the massive 248m blackout sector (33 buildings) with up to 4 online players against escalating waves of Stalkers, Crawlers, Screamers, and Wardens until dawn never comes.',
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
