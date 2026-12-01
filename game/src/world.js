// 2400x1600 valley generation, resource nodes, structures, drops, particles, and collisions.

import { LIGHT, PALETTE, PLAYER_CFG, VIEW, WORLD } from './config.js';

export const NODE_TREE = 'tree';
export const NODE_ROCK = 'rock';
export const NODE_BUSH = 'bush';
export const NODE_GRASS = 'grass';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(random) {
  const state = {
    clock: 0,
    camera: { x: WORLD.width / 2 - VIEW.width / 2, y: WORLD.height / 2 - VIEW.height / 2 },
    pond: { x: 1510, y: 940, rx: 126, ry: 84 },
    patches: [],
    puddles: [],
    nodes: [],
    structures: [],
    drops: [],
    particles: [],
    popups: [],
  };

  function isInPond(x, y, pad = 0) {
    const dx = (x - state.pond.x) / (state.pond.rx + pad);
    const dy = (y - state.pond.y) / (state.pond.ry + pad);
    return dx * dx + dy * dy < 1;
  }

  function makeRockShape(radius) {
    const pts = [];
    const count = 6 + Math.floor(random() * 3);
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + (random() - 0.5) * 0.28;
      const r = radius * (0.76 + random() * 0.34);
      pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    return pts;
  }

  function makeTreeCanopy(radius) {
    const puffs = [{ x: 0, y: -12, r: radius * 0.72, tone: 1 }];
    const count = 4 + Math.floor(random() * 2);
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + random() * 0.5;
      const dist = radius * (0.34 + random() * 0.22);
      puffs.push({
        x: Math.cos(a) * dist,
        y: -10 + Math.sin(a) * dist * 0.82,
        r: radius * (0.46 + random() * 0.18),
        tone: i % 3,
      });
    }
    return puffs;
  }

  function makeBerryOffsets(radius) {
    const berries = [];
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + random() * 0.4;
      const d = radius * (0.28 + random() * 0.42);
      berries.push({ x: Math.cos(a) * d, y: Math.sin(a) * d });
    }
    return berries;
  }

  function tryAddNode(kind, x, y) {
    const margin = 80;
    if (x < margin || x > WORLD.width - margin || y < margin || y > WORLD.height - margin) return false;
    if (isInPond(x, y, 48)) return false;

    const minSpacing = kind === NODE_TREE ? 78 : kind === NODE_ROCK ? 62 : 44;
    for (let i = 0; i < state.nodes.length; i += 1) {
      const other = state.nodes[i];
      const dx = other.x - x;
      const dy = other.y - y;
      const sep = Math.max(minSpacing, other.radius + 26);
      if (dx * dx + dy * dy < sep * sep) return false;
    }

    if (kind === NODE_TREE) {
      const canopyR = 30 + random() * 11;
      state.nodes.push({
        kind,
        x,
        y,
        radius: 17,
        canopyR,
        puffs: makeTreeCanopy(canopyR),
        hp: 3,
        maxHp: 3,
        shake: 0,
        depleted: false,
      });
    } else if (kind === NODE_ROCK) {
      const radius = 19 + random() * 8;
      state.nodes.push({
        kind,
        x,
        y,
        radius,
        points: makeRockShape(radius),
        hp: 3,
        maxHp: 3,
        shake: 0,
        depleted: false,
      });
    } else if (kind === NODE_BUSH) {
      const radius = 20 + random() * 5;
      state.nodes.push({
        kind,
        x,
        y,
        radius,
        berries: makeBerryOffsets(radius),
        hp: 2,
        maxHp: 2,
        shake: 0,
        depleted: false,
      });
    } else {
      state.nodes.push({
        kind,
        x,
        y,
        radius: 15,
        blades: 5 + Math.floor(random() * 3),
        seed: random() * Math.PI * 2,
        hp: 1,
        maxHp: 1,
        shake: 0,
        depleted: false,
      });
    }
    return true;
  }

  function reset() {
    state.clock = 0;
    state.patches = [];
    state.puddles = [];
    state.nodes = [];
    state.structures = [];
    state.drops = [];
    state.particles = [];
    state.popups = [];

    // Ground moss and clearing patches
    for (let i = 0; i < 65; i += 1) {
      state.patches.push({
        x: random() * WORLD.width,
        y: random() * WORLD.height,
        rx: 46 + random() * 95,
        ry: 32 + random() * 68,
        rot: random() * Math.PI,
        tone: random() < 0.5 ? PALETTE.grassPatch : PALETTE.grassLight,
      });
    }
    // Dirt clearing underfoot near spawn
    state.patches.push({ x: 1200, y: 800, rx: 128, ry: 92, rot: 0.12, tone: 'rgba(88, 72, 50, 0.34)' });

    // Rain puddles (drawn when wet)
    for (let i = 0; i < 34; i += 1) {
      const px = 120 + random() * (WORLD.width - 240);
      const py = 120 + random() * (WORLD.height - 240);
      if (isInPond(px, py, 30)) continue;
      state.puddles.push({
        x: px,
        y: py,
        rx: 18 + random() * 26,
        ry: 9 + random() * 14,
        phase: random() * Math.PI * 2,
      });
    }

    // Starter ring of resources around the clearing so Day 1 gathering flows immediately
    const starterRing = [
      [NODE_TREE, 980, 670],
      [NODE_TREE, 1020, 930],
      [NODE_TREE, 1410, 650],
      [NODE_TREE, 1340, 1010],
      [NODE_TREE, 915, 790],
      [NODE_ROCK, 1065, 620],
      [NODE_ROCK, 1365, 735],
      [NODE_ROCK, 1120, 985],
      [NODE_BUSH, 1045, 730],
      [NODE_BUSH, 1335, 880],
      [NODE_GRASS, 1120, 710],
      [NODE_GRASS, 1285, 700],
      [NODE_GRASS, 1140, 900],
    ];
    for (let i = 0; i < starterRing.length; i += 1) {
      tryAddNode(starterRing[i][0], starterRing[i][1], starterRing[i][2]);
    }

    // Scatter trees, rocks, berry bushes, and tall grass across the valley
    const quotas = [
      [NODE_TREE, 86],
      [NODE_ROCK, 34],
      [NODE_BUSH, 26],
      [NODE_GRASS, 42],
    ];
    for (let q = 0; q < quotas.length; q += 1) {
      const [kind, target] = quotas[q];
      let added = 0;
      let tries = 0;
      while (added < target && tries < target * 14) {
        tries += 1;
        const x = 90 + random() * (WORLD.width - 180);
        const y = 90 + random() * (WORLD.height - 180);
        const dx = x - 1200;
        const dy = y - 800;
        if (dx * dx + dy * dy < 180 * 180) continue;
        if (tryAddNode(kind, x, y)) added += 1;
      }
    }

    state.camera.x = 1200 - VIEW.width / 2;
    state.camera.y = 800 - VIEW.height / 2;
  }

  function regrowResources() {
    for (let i = 0; i < state.nodes.length; i += 1) {
      const node = state.nodes[i];
      if (!node.depleted) continue;
      if (node.kind === NODE_BUSH || node.kind === NODE_GRASS || random() < 0.45) {
        node.depleted = false;
        node.hp = node.maxHp;
      }
    }
  }

  function addStructure(kind, x, y) {
    const radius = kind === 'campfire' ? 24 : kind === 'wall' ? 24 : 12;
    const item = {
      kind,
      x,
      y,
      radius,
      phase: random() * Math.PI * 2,
      hp: kind === 'wall' ? 120 : 100,
    };
    state.structures.push(item);
    return item;
  }

  function addDrop(kind, x, y, amount = 1) {
    state.drops.push({
      kind,
      x,
      y,
      amount,
      age: 0,
      bob: random() * Math.PI * 2,
    });
  }

  function addPopup(text, x, y, color = PALETTE.hudAmberSoft) {
    state.popups.push({
      text,
      x,
      y,
      vy: -34,
      life: 1.05,
      maxLife: 1.05,
      color,
    });
  }

  function addParticles(x, y, color, count, speed = 80, life = 0.45, size = 3.5) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const spd = speed * (0.35 + random() * 0.85);
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: life * (0.65 + random() * 0.6),
        maxLife: life,
        size: size * (0.7 + random() * 0.6),
        color,
      });
    }
  }

  function nearCampfire(x, y, radius = PLAYER_CFG.fireWarmRadius) {
    let best = null;
    let bestDistSq = radius * radius;
    for (let i = 0; i < state.structures.length; i += 1) {
      const s = state.structures[i];
      if (s.kind !== 'campfire') continue;
      const dx = s.x - x;
      const dy = s.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        best = s;
      }
    }
    return best;
  }

  function getLightSources(player, lightScale = 1) {
    const lights = [];
    for (let i = 0; i < state.structures.length; i += 1) {
      const s = state.structures[i];
      if (s.kind === 'campfire') {
        const flicker = Math.sin(state.clock * 7.5 + s.phase) * 7 + Math.cos(state.clock * 13 + s.phase) * 3;
        lights.push({
          x: s.x,
          y: s.y,
          radius: (LIGHT.campfireRadius + flicker) * lightScale,
          kind: 'campfire',
        });
      } else if (s.kind === 'torch') {
        const flicker = Math.sin(state.clock * 9.2 + s.phase) * 5;
        lights.push({
          x: s.x,
          y: s.y - 6,
          radius: (LIGHT.torchRadius + flicker) * (0.5 + 0.5 * lightScale),
          kind: 'torch',
        });
      }
    }
    if (player && player.alive) {
      lights.push({
        x: player.x,
        y: player.y,
        radius: PLAYER_CFG.emberLightRadius,
        kind: 'ember',
      });
    }
    return lights;
  }

  function resolveSolidCollision(entity, radius) {
    entity.x = clamp(entity.x, radius + 16, WORLD.width - radius - 16);
    entity.y = clamp(entity.y, radius + 16, WORLD.height - radius - 16);

    // Pond repulsion
    const prx = state.pond.rx + radius;
    const pry = state.pond.ry + radius;
    const pdx = (entity.x - state.pond.x) / prx;
    const pdy = (entity.y - state.pond.y) / pry;
    const pd2 = pdx * pdx + pdy * pdy;
    if (pd2 < 1 && pd2 > 0.00001) {
      const inv = 1 / Math.sqrt(pd2);
      entity.x = state.pond.x + pdx * inv * prx;
      entity.y = state.pond.y + pdy * inv * pry;
    }

    // Trees & rocks
    for (let i = 0; i < state.nodes.length; i += 1) {
      const n = state.nodes[i];
      if (n.depleted || (n.kind !== NODE_TREE && n.kind !== NODE_ROCK)) continue;
      const dx = entity.x - n.x;
      const dy = entity.y - n.y;
      const minD = radius + n.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD * minD && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = minD - d;
        entity.x += (dx / d) * push;
        entity.y += (dy / d) * push;
      }
    }

    // Walls, campfires, torches
    for (let i = 0; i < state.structures.length; i += 1) {
      const s = state.structures[i];
      const dx = entity.x - s.x;
      const dy = entity.y - s.y;
      const minD = radius + s.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD * minD && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = minD - d;
        entity.x += (dx / d) * push;
        entity.y += (dy / d) * push;
      }
    }
  }

  function updateCamera(player, dt, instant = false) {
    const targetX = clamp(player.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
    const targetY = clamp(player.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
    if (instant) {
      state.camera.x = targetX;
      state.camera.y = targetY;
    } else {
      const t = Math.min(1, dt * 7.5);
      state.camera.x += (targetX - state.camera.x) * t;
      state.camera.y += (targetY - state.camera.y) * t;
    }
  }

  function updateEffects(dt) {
    state.clock += dt;

    for (let i = 0; i < state.nodes.length; i += 1) {
      if (state.nodes[i].shake > 0) {
        state.nodes[i].shake = Math.max(0, state.nodes[i].shake - dt * 5);
      }
    }

    for (let i = 0; i < state.drops.length; i += 1) {
      state.drops[i].age += dt;
    }

    // Rising embers from campfires and torches
    for (let i = 0; i < state.structures.length; i += 1) {
      const s = state.structures[i];
      if (s.kind === 'campfire' && random() < dt * 8) {
        state.particles.push({
          x: s.x + (random() - 0.5) * 16,
          y: s.y - 4,
          vx: (random() - 0.5) * 16,
          vy: -26 - random() * 28,
          life: 0.75 + random() * 0.5,
          maxLife: 1.25,
          size: 2.2 + random() * 1.8,
          color: random() < 0.5 ? PALETTE.emberCore : PALETTE.emberMid,
        });
      } else if (s.kind === 'torch' && random() < dt * 4) {
        state.particles.push({
          x: s.x + (random() - 0.5) * 6,
          y: s.y - 16,
          vx: (random() - 0.5) * 10,
          vy: -20 - random() * 18,
          life: 0.5 + random() * 0.35,
          maxLife: 0.85,
          size: 1.8 + random() * 1.2,
          color: PALETTE.emberMid,
        });
      }
    }

    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - Math.min(0.9, dt * 2.5);
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const pop = state.popups[i];
      pop.y += pop.vy * dt;
      pop.vy *= 1 - Math.min(0.9, dt * 1.8);
      pop.life -= dt;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }
  }

  reset();
  return {
    state,
    reset,
    isInPond,
    regrowResources,
    addStructure,
    addDrop,
    addPopup,
    addParticles,
    nearCampfire,
    getLightSources,
    resolveSolidCollision,
    updateCamera,
    updateEffects,
  };
}
