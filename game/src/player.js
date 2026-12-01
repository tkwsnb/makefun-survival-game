// Player movement, aiming, health/hunger, campfire warmth, gathering, eating/cooking, and combat.

import { FOOD, PALETTE, PLAYER_CFG, SCORE_CFG } from './config.js';
import { NODE_BUSH, NODE_GRASS, NODE_ROCK, NODE_TREE } from './world.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createPlayer() {
  const state = {
    x: 1200,
    y: 800,
    vx: 0,
    vy: 0,
    aimAngle: 0,
    health: PLAYER_CFG.maxHealth,
    hunger: PLAYER_CFG.maxHunger,
    hasAxe: false,
    inv: { wood: 0, stone: 0, berries: 0, fibre: 0, rawMeat: 0, cookedMeat: 0 },
    swingTimer: 0,
    swingCooldown: 0,
    swingAngle: 0,
    hitFlash: 0,
    invuln: 0,
    knockVx: 0,
    knockVy: 0,
    nearFire: false,
    kills: 0,
    builds: 0,
    stepPhase: 0,
    alive: true,
  };

  function reset() {
    state.x = 1200;
    state.y = 800;
    state.vx = 0;
    state.vy = 0;
    state.aimAngle = 0;
    state.health = PLAYER_CFG.maxHealth;
    state.hunger = PLAYER_CFG.maxHunger;
    state.hasAxe = false;
    state.inv = { wood: 0, stone: 0, berries: 0, fibre: 0, rawMeat: 0, cookedMeat: 0 };
    state.swingTimer = 0;
    state.swingCooldown = 0;
    state.swingAngle = 0;
    state.hitFlash = 0;
    state.invuln = 0;
    state.knockVx = 0;
    state.knockVy = 0;
    state.nearFire = false;
    state.kills = 0;
    state.builds = 0;
    state.stepPhase = 0;
    state.alive = true;
  }

  function score(day) {
    return day * SCORE_CFG.perDay + state.kills * SCORE_CFG.perKill + state.builds * SCORE_CFG.perBuild;
  }

  function pickupDrops(world, range, audio) {
    let picked = false;
    const drops = world.state.drops;
    for (let i = drops.length - 1; i >= 0; i -= 1) {
      const d = drops[i];
      if (Math.hypot(d.x - state.x, d.y - state.y) <= range) {
        state.inv[d.kind] = (state.inv[d.kind] ?? 0) + d.amount;
        const label =
          d.kind === 'rawMeat'
            ? `+${d.amount} 生肉`
            : d.kind === 'wood'
              ? `+${d.amount} 木`
              : d.kind === 'stone'
                ? `+${d.amount} 石`
                : d.kind === 'berries'
                  ? `+${d.amount} 実`
                  : `+${d.amount} 繊維`;
        world.addPopup(label, d.x, d.y - 16, PALETTE.hudAmberSoft);
        drops.splice(i, 1);
        picked = true;
      }
    }
    if (picked && audio) audio.play('pickup');
    return picked;
  }

  function harvestNode(node, world, audio) {
    node.shake = 1;
    node.hp -= 1;
    if (node.hp <= 0) node.depleted = true;

    if (node.kind === NODE_TREE) {
      const qty = 3;
      state.inv.wood += qty;
      world.addParticles(node.x, node.y - 6, PALETTE.woodCut, 8, 90, 0.42, 3.5);
      world.addPopup(`+${qty} 木`, node.x, node.y - 34, PALETTE.hudAmberSoft);
    } else if (node.kind === NODE_ROCK) {
      const qty = state.hasAxe ? 3 : 2;
      state.inv.stone += qty;
      world.addParticles(node.x, node.y, PALETTE.rockLight, 8, 95, 0.38, 3);
      world.addPopup(`+${qty} 石`, node.x, node.y - 26, '#d9e0dc');
    } else if (node.kind === NODE_BUSH) {
      const qty = 2;
      state.inv.berries += qty;
      world.addParticles(node.x, node.y, PALETTE.berry, 7, 75, 0.4, 3);
      world.addPopup(`+${qty} 実`, node.x, node.y - 24, '#ff8d85');
    } else if (node.kind === NODE_GRASS) {
      const qty = 2;
      state.inv.fibre += qty;
      world.addParticles(node.x, node.y, PALETTE.fibreTip, 6, 70, 0.38, 2.8);
      world.addPopup(`+${qty} 繊維`, node.x, node.y - 20, '#d6de7a');
    }

    if (audio) audio.play('gather');
  }

  function findBestNode(world, maxRange, preferAim) {
    let best = null;
    let bestScore = Infinity;
    const nodes = world.state.nodes;
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      if (n.depleted) continue;
      const dx = n.x - state.x;
      const dy = n.y - state.y;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRange + n.radius) continue;
      const ang = Math.abs(angleDiff(Math.atan2(dy, dx), state.aimAngle));
      if (preferAim && ang > 1.25 && dist > 42) continue;
      const scoreVal = dist + (preferAim ? ang * 34 : 0);
      if (scoreVal < bestScore) {
        bestScore = scoreVal;
        best = n;
      }
    }
    return best;
  }

  function triggerSwing(world, creatures, audio, random) {
    if (!state.alive || state.swingCooldown > 0) return false;
    state.swingTimer = PLAYER_CFG.swingDuration;
    state.swingCooldown = state.hasAxe ? PLAYER_CFG.axeSwingCooldown : PLAYER_CFG.swingCooldown;
    state.swingAngle = state.aimAngle;

    let hitSomething = false;
    const damage = state.hasAxe ? PLAYER_CFG.axeAttackDamage : PLAYER_CFG.attackDamage;

    // Attack gloamhounds in swing arc
    const wolves = creatures.state.wolves;
    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      const w = wolves[i];
      const dx = w.x - state.x;
      const dy = w.y - state.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= PLAYER_CFG.attackRange + w.radius) {
        const ang = Math.abs(angleDiff(Math.atan2(dy, dx), state.aimAngle));
        if (ang <= 1.15 || dist < 42) {
          creatures.damageWolf(w, damage, state.x, state.y, world, state, random, audio);
          hitSomething = true;
        }
      }
    }

    if (!hitSomething) {
      const node = findBestNode(world, PLAYER_CFG.gatherRange, true);
      if (node) {
        harvestNode(node, world, audio);
        hitSomething = true;
      }
    }
    return hitSomething;
  }

  function triggerGather(world, audio) {
    if (!state.alive) return false;
    if (pickupDrops(world, PLAYER_CFG.pickupRange, audio)) return true;
    if (state.swingCooldown > 0) return false;
    const node = findBestNode(world, PLAYER_CFG.gatherRange + 14, false);
    if (!node) return false;
    state.aimAngle = Math.atan2(node.y - state.y, node.x - state.x);
    state.swingAngle = state.aimAngle;
    state.swingTimer = PLAYER_CFG.swingDuration;
    state.swingCooldown = state.hasAxe ? PLAYER_CFG.axeSwingCooldown : PLAYER_CFG.swingCooldown;
    harvestNode(node, world, audio);
    return true;
  }

  function triggerEatOrCook(world, audio) {
    if (!state.alive) return false;
    const fire = world.nearCampfire(state.x, state.y, PLAYER_CFG.fireWarmRadius);
    const inv = state.inv;

    // Cook raw meat at a campfire into cooked meat
    if (fire && inv.rawMeat > 0 && (inv.cookedMeat === 0 || state.hunger > 55)) {
      inv.rawMeat -= 1;
      inv.cookedMeat += 1;
      world.addParticles(fire.x, fire.y - 6, PALETTE.emberCore, 10, 70, 0.5, 3);
      world.addPopup('+1 焼肉', state.x, state.y - 30, PALETTE.hudAmberSoft);
      if (audio) audio.play('craft');
      return true;
    }

    // Eat cooked meat for major hunger & health restoration
    if (inv.cookedMeat > 0 && (state.hunger < PLAYER_CFG.maxHunger - 2 || state.health < PLAYER_CFG.maxHealth - 2)) {
      inv.cookedMeat -= 1;
      state.hunger = Math.min(PLAYER_CFG.maxHunger, state.hunger + FOOD.cookedMeatHunger);
      state.health = Math.min(PLAYER_CFG.maxHealth, state.health + FOOD.cookedMeatHealth);
      world.addParticles(state.x, state.y, PALETTE.hudAmberSoft, 8, 60, 0.45, 3);
      world.addPopup(`+${FOOD.cookedMeatHunger} 満腹`, state.x, state.y - 28, PALETTE.hungerBright);
      if (audio) audio.play('pickup');
      return true;
    }

    // Eat berries (roasted if near campfire for stronger recovery)
    if (inv.berries > 0 && (state.hunger < PLAYER_CFG.maxHunger - 2 || (fire && state.health < PLAYER_CFG.maxHealth - 2))) {
      inv.berries -= 1;
      const gain = fire ? FOOD.berryRoastedHunger : FOOD.berryHunger;
      state.hunger = Math.min(PLAYER_CFG.maxHunger, state.hunger + gain);
      if (fire) state.health = Math.min(PLAYER_CFG.maxHealth, state.health + FOOD.berryRoastedHealth);
      world.addParticles(state.x, state.y, PALETTE.berryHighlight, 6, 55, 0.4, 2.8);
      world.addPopup(fire ? `+${gain} 焼実` : `+${gain} 実`, state.x, state.y - 26, '#ff9a8b');
      if (audio) audio.play('pickup');
      return true;
    }

    // Still cook raw meat if near fire even when full
    if (fire && inv.rawMeat > 0) {
      inv.rawMeat -= 1;
      inv.cookedMeat += 1;
      world.addParticles(fire.x, fire.y - 6, PALETTE.emberCore, 10, 70, 0.5, 3);
      world.addPopup('+1 焼肉', state.x, state.y - 30, PALETTE.hudAmberSoft);
      if (audio) audio.play('craft');
      return true;
    }
    return false;
  }

  function takeDamage(amount, fromX, fromY, world, audio) {
    if (!state.alive || state.invuln > 0) return false;
    state.health = Math.max(0, state.health - amount);
    state.hitFlash = PLAYER_CFG.hitFlashTime;
    state.invuln = PLAYER_CFG.invulnTime;
    const dx = state.x - fromX;
    const dy = state.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    state.knockVx = (dx / d) * 320;
    state.knockVy = (dy / d) * 320;
    world.addParticles(state.x, state.y, PALETTE.danger, 11, 120, 0.4, 3.5);
    world.addPopup(`-${amount}`, state.x, state.y - 26, PALETTE.danger);
    if (audio) audio.play('hurt');
    if (state.health <= 0) state.alive = false;
    return true;
  }

  function update(dt, move, mouseWorld, world, audio) {
    if (!state.alive) return;

    if (mouseWorld) {
      state.aimAngle = Math.atan2(mouseWorld.y - state.y, mouseWorld.x - state.x);
    }

    state.vx = move.x * PLAYER_CFG.speed;
    state.vy = move.y * PLAYER_CFG.speed;
    state.x += (state.vx + state.knockVx) * dt;
    state.y += (state.vy + state.knockVy) * dt;

    const decay = Math.exp(-PLAYER_CFG.knockbackDecay * dt);
    state.knockVx *= decay;
    state.knockVy *= decay;
    if (Math.hypot(state.knockVx, state.knockVy) < 4) {
      state.knockVx = 0;
      state.knockVy = 0;
    }

    if (move.x !== 0 || move.y !== 0) {
      state.stepPhase += dt * 9;
    }

    world.resolveSolidCollision(state, PLAYER_CFG.radius);
    pickupDrops(world, PLAYER_CFG.autoPickupRange, audio);

    if (state.swingTimer > 0) state.swingTimer = Math.max(0, state.swingTimer - dt);
    if (state.swingCooldown > 0) state.swingCooldown = Math.max(0, state.swingCooldown - dt);
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt);
    if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);

    // Hunger drain and starvation / campfire regen
    state.hunger = Math.max(0, state.hunger - PLAYER_CFG.hungerDrain * dt);
    const fire = world.nearCampfire(state.x, state.y, PLAYER_CFG.fireWarmRadius);
    state.nearFire = fire !== null;

    if (state.hunger <= 0) {
      state.health = Math.max(0, state.health - PLAYER_CFG.starveDrain * dt);
      if (state.health <= 0) state.alive = false;
    } else if (state.nearFire && state.health < PLAYER_CFG.maxHealth) {
      state.health = Math.min(PLAYER_CFG.maxHealth, state.health + PLAYER_CFG.fireRegen * dt);
    }
  }

  return {
    state,
    reset,
    score,
    update,
    triggerSwing,
    triggerGather,
    triggerEatOrCook,
    takeDamage,
  };
}
