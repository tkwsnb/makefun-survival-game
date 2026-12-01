// Tuning constants, recipes, resources, and the moss-and-amber palette for EMBERFALL.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1600 };
export const STEP = 1 / 60;
export const BEST_KEY = 'emberfall.best';
export const FONT = 'Georgia, "Times New Roman", serif';
export const UI_FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const PALETTE = {
  backdrop: '#0d110e',
  grassBase: '#3c5236',
  grassPatch: '#33472e',
  grassLight: '#49613f',
  grassWet: '#2b3d2b',
  dirt: '#544634',
  pondRim: '#4a5a3a',
  pondWater: '#284a54',
  pondDeep: '#1d3740',
  pondRipple: '#76a4ad',
  treeShadow: 'rgba(13, 20, 14, 0.36)',
  treeTrunk: '#4d3524',
  treeDark: '#263c24',
  treeMid: '#34522e',
  treeLight: '#4b6e3c',
  rockDark: '#4d534f',
  rockMid: '#68706a',
  rockLight: '#8a928a',
  bushDark: '#274225',
  bushLight: '#3c5e33',
  berry: '#d63b3b',
  berryHighlight: '#ff7b72',
  fibre: '#8a9949',
  fibreTip: '#b8be64',
  woodLog: '#7a5230',
  woodCut: '#b88b58',
  wallWood: '#6b472b',
  wallEdge: '#472d1a',
  wallHighlight: '#8e633f',
  emberCore: '#fff1b8',
  emberMid: '#f59e0b',
  emberOuter: '#d95b16',
  cloakDark: '#2a362b',
  cloakMid: '#3b4a3a',
  scarf: '#e89524',
  scarfBright: '#ffc457',
  skin: '#dfc29e',
  axeHead: '#9aa39f',
  wolfBody: '#17191d',
  wolfFur: '#262a31',
  wolfEye: '#ffae2b',
  wolfEyeCore: '#fff2b0',
  meatRaw: '#c94c4c',
  meatCooked: '#a85525',
  meatBone: '#ece1c8',
  hudWood: '#231b14',
  hudWoodMid: '#32261b',
  hudBorder: '#7c5a36',
  hudAmber: '#e69b28',
  hudAmberSoft: '#f6c76d',
  hudText: '#f4ead5',
  hudMuted: '#b8a88d',
  health: '#c94238',
  healthBright: '#e86154',
  hunger: '#d68a24',
  hungerBright: '#f0b14b',
  danger: '#ff4d4d',
  valid: 'rgba(230, 175, 65, 0.55)',
  invalid: 'rgba(220, 62, 54, 0.58)',
  nightOverlay: [8, 12, 18],
  sunsetTint: 'rgba(235, 140, 48, 0.22)',
  dawnTint: 'rgba(238, 162, 110, 0.16)',
  rainTint: 'rgba(22, 36, 48, 0.18)',
};

export const CYCLE = {
  total: 240,
  dayLength: 150,
  nightLength: 90,
  dawnEnd: 24,
  goldenStart: 116,
  nightFade: 14,
  dawnFade: 14,
};

export const PLAYER_CFG = {
  radius: 17,
  speed: 196,
  maxHealth: 100,
  maxHunger: 100,
  hungerDrain: 1.0,
  starveDrain: 4.5,
  fireRegen: 2.8,
  fireWarmRadius: 185,
  swingDuration: 0.24,
  swingCooldown: 0.42,
  axeSwingCooldown: 0.27,
  gatherRange: 78,
  pickupRange: 56,
  autoPickupRange: 30,
  attackRange: 74,
  attackDamage: 22,
  axeAttackDamage: 42,
  knockbackDecay: 8.5,
  invulnTime: 0.55,
  hitFlashTime: 0.28,
  emberLightRadius: 78,
};

export const WOLF_CFG = {
  radius: 18,
  maxHealth: 70,
  speed: 138,
  lungeSpeed: 245,
  fleeSpeed: 215,
  damage: 16,
  biteRange: 38,
  biteCooldown: 1.15,
  lungeDuration: 0.32,
  stalkDistance: 215,
  lightAvoidMargin: 16,
  aggroDistance: 460,
  spawnMinDist: 440,
  spawnMaxDist: 680,
};

export const LIGHT = {
  campfireRadius: 235,
  torchRadius: 150,
  rainFactor: 0.84,
};

export const RECIPES = [
  {
    id: 'campfire',
    key: '1',
    name: 'Campfire',
    kind: 'structure',
    cost: { wood: 5, stone: 3 },
    radius: 26,
    placeDist: 115,
    desc: 'Light & warmth',
  },
  {
    id: 'wall',
    key: '2',
    name: 'Wall',
    kind: 'structure',
    cost: { wood: 3 },
    radius: 24,
    placeDist: 135,
    desc: 'Blocks hounds',
  },
  {
    id: 'torch',
    key: '3',
    name: 'Torch',
    kind: 'structure',
    cost: { wood: 2, fibre: 1 },
    radius: 13,
    placeDist: 125,
    desc: 'Extends light',
  },
  {
    id: 'axe',
    key: '4',
    name: 'Stone Axe',
    kind: 'tool',
    cost: { wood: 3, stone: 2 },
    radius: 0,
    placeDist: 0,
    desc: 'Fast & strong',
  },
];

export const FOOD = {
  berryHunger: 16,
  berryRoastedHunger: 26,
  berryRoastedHealth: 5,
  cookedMeatHunger: 55,
  cookedMeatHealth: 12,
};

export const SCORE_CFG = {
  perDay: 100,
  perKill: 10,
  perBuild: 5,
};

// Bottom craft card rectangles in 1280x720 virtual screen coordinates (shared by input & render).
export const CRAFT_BAR = {
  cardW: 134,
  cardH: 64,
  gap: 12,
  y: VIEW.height - 78,
};

export function craftCardRect(index) {
  const totalW = RECIPES.length * CRAFT_BAR.cardW + (RECIPES.length - 1) * CRAFT_BAR.gap;
  const startX = (VIEW.width - totalW) / 2;
  return {
    x: startX + index * (CRAFT_BAR.cardW + CRAFT_BAR.gap),
    y: CRAFT_BAR.y,
    w: CRAFT_BAR.cardW,
    h: CRAFT_BAR.cardH,
  };
}
