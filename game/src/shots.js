// Deterministic screenshot scene staging for ?shot=cover|gather|night|dawn (with fixed seed).

import { PALETTE, PLAYER_CFG } from './config.js';
import { NODE_BUSH, NODE_TREE } from './world.js';
import { SCREEN_PLAY } from './render.js';

function warmupEffects(world, frames) {
  for (let i = 0; i < frames; i += 1) {
    world.updateEffects(1 / 60);
  }
}

export function stageShot(name, world, player, creatures, dayNight, crafting) {
  world.reset();
  player.reset();
  creatures.reset();
  dayNight.reset();
  crafting.cancel();

  const p = player.state;

  if (name === 'gather') {
    // 2-gather.jpg: mid-swing axe hit on a tree with '+3 木' floating text and a berry bush nearby.
    dayNight.setClock(1, 64, 0);
    p.hasAxe = true;
    p.health = 96;
    p.hunger = 88;
    p.inv = { wood: 7, stone: 4, berries: 3, fibre: 2, rawMeat: 0, cookedMeat: 0 };
    p.builds = 1;

    // Locate starter tree & ensure a lush berry bush sits close beside it
    let tree = world.state.nodes.find((n) => n.kind === NODE_TREE && !n.depleted && n.x < 1050 && n.y < 720);
    if (!tree) tree = world.state.nodes.find((n) => n.kind === NODE_TREE && !n.depleted);

    p.x = tree.x + 44;
    p.y = tree.y + 18;
    p.aimAngle = Math.atan2(tree.y - p.y, tree.x - p.x);
    p.swingAngle = p.aimAngle;
    p.swingTimer = PLAYER_CFG.swingDuration * 0.45;

    // Make sure a berry bush with red berries is clearly visible right next to the tree
    const nearbyBush = world.state.nodes.find(
      (n) => n.kind === NODE_BUSH && Math.hypot(n.x - tree.x, n.y - tree.y) < 130,
    );
    if (nearbyBush) {
      nearbyBush.depleted = false;
      nearbyBush.x = tree.x + 88;
      nearbyBush.y = tree.y + 58;
    }

    tree.shake = 0.85;
    world.addParticles(tree.x + 6, tree.y - 6, PALETTE.woodCut, 10, 95, 0.5, 3.6);
    world.addPopup('+3 木', tree.x, tree.y - 34, PALETTE.hudAmberSoft);
    warmupEffects(world, 6);
    world.updateCamera(p, 0, true);
    return { screen: SCREEN_PLAY, best: 320 };
  }

  if (name === 'night') {
    // 3-night.jpg: night, player & torch inside campfire light circle, 2 wolves with glowing eyes at circle edge, moon dial.
    dayNight.setClock(2, 192, 0);
    world.addStructure('campfire', 1200, 800);
    world.addStructure('torch', 1318, 772);
    world.addStructure('wall', 1142, 745);
    world.addStructure('wall', 1255, 738);

    p.x = 1244;
    p.y = 824;
    p.aimAngle = 0.18;
    p.hasAxe = true;
    p.health = 86;
    p.hunger = 74;
    p.nearFire = true;
    p.kills = 1;
    p.builds = 5;
    p.inv = { wood: 6, stone: 3, berries: 4, fibre: 2, rawMeat: 1, cookedMeat: 0 };

    // 2 gloamhounds right at the rim of the firelight eyeing the player
    const w1 = creatures.spawnWolfAt(1462, 858, 'stalk', Math.atan2(p.y - 858, p.x - 1462), 2);
    const w2 = creatures.spawnWolfAt(976, 868, 'stalk', Math.atan2(p.y - 868, p.x - 976), 2);
    w1.stepPhase = 1.2;
    w2.stepPhase = 3.8;

    warmupEffects(world, 28);
    world.updateCamera({ x: 1228, y: 810 }, 0, true);
    return { screen: SCREEN_PLAY, best: 450 };
  }

  if (name === 'dawn') {
    // 4-dawn.jpg: day 3 dawn, camp grown to 4 walls + torches, cooked meat in inventory, a wolf fleeing.
    dayNight.setClock(3, 10, 0);
    world.addStructure('campfire', 1200, 800);
    world.addStructure('wall', 1142, 742);
    world.addStructure('wall', 1200, 734);
    world.addStructure('wall', 1258, 742);
    world.addStructure('wall', 1134, 814);
    world.addStructure('torch', 1292, 788);
    world.addStructure('torch', 1184, 874);

    p.x = 1232;
    p.y = 826;
    p.aimAngle = 0.22;
    p.hasAxe = true;
    p.health = 94;
    p.hunger = 90;
    p.nearFire = true;
    p.kills = 4;
    p.builds = 8;
    p.inv = { wood: 8, stone: 5, berries: 4, fibre: 3, rawMeat: 1, cookedMeat: 2 };

    // Gloamhound fleeing east into the morning woods
    const fleeing = creatures.spawnWolfAt(1455, 862, 'flee', 0.16, 3);
    fleeing.stepPhase = 2.4;
    world.addParticles(1432, 868, 'rgba(180, 175, 140, 0.7)', 7, 55, 0.55, 3.5);

    warmupEffects(world, 26);
    world.updateCamera({ x: 1265, y: 815 }, 0, true);
    return { screen: SCREEN_PLAY, best: 620 };
  }

  // Default: 1-cover.jpg — late golden daylight, small camp with campfire + 2 walls,
  // inventory with wood/stone/berries, health & hunger bars, day dial visible.
  dayNight.setClock(1, 138, 0);
  world.addStructure('campfire', 1200, 800);
  world.addStructure('wall', 1144, 744);
  world.addStructure('wall', 1256, 744);

  p.x = 1238;
  p.y = 842;
  p.aimAngle = 2.55;
  p.hasAxe = false;
  p.health = 92;
  p.hunger = 84;
  p.nearFire = true;
  p.kills = 0;
  p.builds = 3;
  p.inv = { wood: 9, stone: 6, berries: 5, fibre: 3, rawMeat: 0, cookedMeat: 0 };

  warmupEffects(world, 28);
  world.updateCamera({ x: 1250, y: 830 }, 0, true);
  return { screen: SCREEN_PLAY, best: 240 };
}
