// Crafting recipes, build-mode ghost preview, placement validation, and tool upgrades.

import { PALETTE, PLAYER_CFG, RECIPES, WORLD } from './config.js';
import { NODE_ROCK, NODE_TREE } from './world.js';

export function canAfford(inv, recipe) {
  const keys = Object.keys(recipe.cost);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    if ((inv[k] ?? 0) < recipe.cost[k]) return false;
  }
  return true;
}

function spend(inv, recipe) {
  const keys = Object.keys(recipe.cost);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    inv[k] -= recipe.cost[k];
  }
}

export function createCrafting() {
  const state = {
    selectedIndex: -1,
  };

  function cancel() {
    state.selectedIndex = -1;
  }

  function selectRecipe(index, player, world, audio) {
    if (index < 0 || index >= RECIPES.length) return false;
    const recipe = RECIPES[index];

    if (recipe.kind === 'tool') {
      if (player.hasAxe) {
        world.addPopup('Axe equipped', player.x, player.y - 26, PALETTE.hudMuted);
        return false;
      }
      if (!canAfford(player.inv, recipe)) {
        world.addPopup('Need 3 Wood, 2 Stone', player.x, player.y - 26, PALETTE.danger);
        return false;
      }
      spend(player.inv, recipe);
      player.hasAxe = true;
      player.builds += 1;
      state.selectedIndex = -1;
      world.addParticles(player.x, player.y, PALETTE.hudAmberSoft, 12, 90, 0.5, 3.5);
      world.addPopup('Stone Axe!', player.x, player.y - 30, PALETTE.hudAmberSoft);
      if (audio) audio.play('craft');
      return true;
    }

    if (state.selectedIndex === index) {
      state.selectedIndex = -1;
    } else {
      state.selectedIndex = index;
    }
    return true;
  }

  function getGhost(world, player, mouseWorld) {
    if (state.selectedIndex < 0) return null;
    const recipe = RECIPES[state.selectedIndex];
    if (!recipe || recipe.kind !== 'structure') return null;

    let dx = mouseWorld.x - player.x;
    let dy = mouseWorld.y - player.y;
    const dist = Math.hypot(dx, dy);
    const minDist = PLAYER_CFG.radius + recipe.radius + 10;
    const maxDist = recipe.placeDist;
    let x = mouseWorld.x;
    let y = mouseWorld.y;

    if (dist < 1) {
      x = player.x + Math.cos(player.aimAngle) * minDist;
      y = player.y + Math.sin(player.aimAngle) * minDist;
    } else if (dist > maxDist) {
      x = player.x + (dx / dist) * maxDist;
      y = player.y + (dy / dist) * maxDist;
    } else if (dist < minDist) {
      x = player.x + (dx / dist) * minDist;
      y = player.y + (dy / dist) * minDist;
    }

    let valid = canAfford(player.inv, recipe);
    let reason = valid ? '' : 'Need resources';

    if (valid && (x < 40 || x > WORLD.width - 40 || y < 40 || y > WORLD.height - 40)) {
      valid = false;
      reason = 'Out of bounds';
    }
    if (valid && world.isInPond(x, y, recipe.radius + 8)) {
      valid = false;
      reason = 'Water';
    }
    if (valid) {
      const nodes = world.state.nodes;
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        if (n.depleted || (n.kind !== NODE_TREE && n.kind !== NODE_ROCK)) continue;
        const minSep = recipe.radius + n.radius + 4;
        if (Math.hypot(n.x - x, n.y - y) < minSep) {
          valid = false;
          reason = 'Blocked';
          break;
        }
      }
    }
    if (valid) {
      const structs = world.state.structures;
      for (let i = 0; i < structs.length; i += 1) {
        const s = structs[i];
        const minSep = recipe.radius + s.radius + 2;
        if (Math.hypot(s.x - x, s.y - y) < minSep) {
          valid = false;
          reason = 'Too close';
          break;
        }
      }
    }

    return { recipe, x, y, valid, reason };
  }

  function tryPlace(world, player, mouseWorld, audio) {
    const ghost = getGhost(world, player, mouseWorld);
    if (!ghost) return false;
    if (!ghost.valid) {
      if (ghost.reason) world.addPopup(ghost.reason, ghost.x, ghost.y - 22, PALETTE.danger);
      return false;
    }
    spend(player.inv, ghost.recipe);
    world.addStructure(ghost.recipe.id, ghost.x, ghost.y);
    player.builds += 1;
    world.addParticles(ghost.x, ghost.y, PALETTE.hudAmberSoft, 14, 95, 0.55, 3.5);
    world.addPopup(`Built ${ghost.recipe.name}`, ghost.x, ghost.y - 28, PALETTE.hudAmberSoft);
    if (audio) audio.play('craft');
    state.selectedIndex = -1;
    return true;
  }

  return { state, cancel, selectRecipe, getGhost, tryPlace };
}
