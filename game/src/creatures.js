// Gloamhound (dark wolf) AI: spawns at night, avoids light circles, stalks, bites, and flees at dawn.

import { PALETTE, WOLF_CFG, WORLD } from './config.js';

export function createCreatures() {
  const state = {
    wolves: [],
    spawnTimer: 2.5,
  };

  function reset() {
    state.wolves = [];
    state.spawnTimer = 2.5;
  }

  function makeWolf(x, y, day = 1, mode = 'stalk', facing = 0) {
    const scale = 1 + (day - 1) * 0.08;
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      knockVx: 0,
      knockVy: 0,
      facing,
      radius: WOLF_CFG.radius,
      hp: Math.round(WOLF_CFG.maxHealth * scale),
      maxHp: Math.round(WOLF_CFG.maxHealth * scale),
      speed: WOLF_CFG.speed * Math.min(1.35, scale),
      mode, // 'stalk' | 'lunge' | 'recoil' | 'flee'
      timer: 0,
      biteCooldown: 0,
      hitFlash: 0,
      orbitDir: Math.random() < 0.5 ? 1 : -1,
      stepPhase: 0,
    };
  }

  function spawnWolfAt(x, y, mode = 'stalk', facing = 0, day = 1) {
    const w = makeWolf(x, y, day, mode, facing);
    state.wolves.push(w);
    return w;
  }

  function spawnNearPlayer(world, player, lights, random, day) {
    for (let attempt = 0; attempt < 18; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const dist = WOLF_CFG.spawnMinDist + random() * (WOLF_CFG.spawnMaxDist - WOLF_CFG.spawnMinDist);
      const x = Math.max(60, Math.min(WORLD.width - 60, player.x + Math.cos(angle) * dist));
      const y = Math.max(60, Math.min(WORLD.height - 60, player.y + Math.sin(angle) * dist));
      if (world.isInPond(x, y, 40)) continue;

      let lit = false;
      for (let i = 0; i < lights.length; i += 1) {
        const l = lights[i];
        if (l.kind === 'ember') continue;
        if (Math.hypot(x - l.x, y - l.y) < l.radius + 70) {
          lit = true;
          break;
        }
      }
      if (lit) continue;

      const w = makeWolf(x, y, day, 'stalk', Math.atan2(player.y - y, player.x - x));
      w.orbitDir = random() < 0.5 ? 1 : -1;
      state.wolves.push(w);
      return true;
    }
    return false;
  }

  function onDawn() {
    for (let i = 0; i < state.wolves.length; i += 1) {
      state.wolves[i].mode = 'flee';
      state.wolves[i].timer = 0;
    }
  }

  function damageWolf(wolf, amount, fromX, fromY, world, playerState, random, audio) {
    wolf.hp -= amount;
    wolf.hitFlash = 0.24;
    const dx = wolf.x - fromX;
    const dy = wolf.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    wolf.knockVx = (dx / d) * 290;
    wolf.knockVy = (dy / d) * 290;
    world.addParticles(wolf.x, wolf.y, PALETTE.wolfEye, 8, 110, 0.36, 3);
    world.addPopup(`-${amount}`, wolf.x, wolf.y - 24, PALETTE.hudAmberSoft);
    if (audio) audio.play('gather');

    if (wolf.hp <= 0) {
      const idx = state.wolves.indexOf(wolf);
      if (idx !== -1) state.wolves.splice(idx, 1);
      playerState.kills += 1;
      const meatCount = random() < 0.35 ? 2 : 1;
      world.addDrop('rawMeat', wolf.x, wolf.y, meatCount);
      world.addParticles(wolf.x, wolf.y, PALETTE.wolfFur, 14, 120, 0.55, 4);
      if (audio) audio.play('pickup');
    } else if (wolf.mode !== 'flee') {
      wolf.mode = 'recoil';
      wolf.timer = 0.45;
    }
  }

  function isPointProtected(x, y, lights) {
    for (let i = 0; i < lights.length; i += 1) {
      const l = lights[i];
      if (l.kind === 'ember') continue;
      if (Math.hypot(x - l.x, y - l.y) < l.radius - 14) return true;
    }
    return false;
  }

  function update(dt, world, player, dayNight, random, audio) {
    const pState = player.state;
    const lights = world.getLightSources(pState, dayNight.lightScale());

    // Spawn gloamhounds during night
    if (dayNight.state.isNight && pState.alive) {
      const targetCount = Math.min(7, 2 + dayNight.state.day);
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && state.wolves.length < targetCount) {
        spawnNearPlayer(world, pState, lights, random, dayNight.state.day);
        state.spawnTimer = Math.max(3.2, 6.8 - dayNight.state.day * 0.6);
      }
    }

    const playerSafe = isPointProtected(pState.x, pState.y, lights);

    for (let i = state.wolves.length - 1; i >= 0; i -= 1) {
      const w = state.wolves[i];
      if (w.hitFlash > 0) w.hitFlash = Math.max(0, w.hitFlash - dt);
      if (w.biteCooldown > 0) w.biteCooldown = Math.max(0, w.biteCooldown - dt);

      const toPx = pState.x - w.x;
      const toPy = pState.y - w.y;
      const distToPlayer = Math.hypot(toPx, toPy) || 1;
      let moveX = 0;
      let moveY = 0;
      let speed = w.speed;

      if (w.mode === 'flee') {
        moveX = -toPx / distToPlayer;
        moveY = -toPy / distToPlayer;
        speed = WOLF_CFG.fleeSpeed;
        if (
          distToPlayer > 760 ||
          w.x < 45 ||
          w.x > WORLD.width - 45 ||
          w.y < 45 ||
          w.y > WORLD.height - 45
        ) {
          state.wolves.splice(i, 1);
          continue;
        }
      } else if (w.mode === 'recoil') {
        w.timer -= dt;
        moveX = -toPx / distToPlayer;
        moveY = -toPy / distToPlayer;
        speed = w.speed * 0.95;
        if (w.timer <= 0) w.mode = 'stalk';
      } else if (w.mode === 'lunge') {
        w.timer -= dt;
        moveX = toPx / distToPlayer;
        moveY = toPy / distToPlayer;
        speed = WOLF_CFG.lungeSpeed;
        if (distToPlayer <= WOLF_CFG.biteRange && w.biteCooldown <= 0) {
          player.takeDamage(WOLF_CFG.damage, w.x, w.y, world, audio);
          w.biteCooldown = WOLF_CFG.biteCooldown;
          w.mode = 'recoil';
          w.timer = 0.65;
        } else if (w.timer <= 0) {
          w.mode = 'stalk';
        }
      } else {
        // Stalk: approach the player, or circle around light edges if player is in firelight
        const dirX = toPx / distToPlayer;
        const dirY = toPy / distToPlayer;
        if (playerSafe) {
          // Orbit menacingly at the rim of the safe circle
          const tangX = -dirY * w.orbitDir;
          const tangY = dirX * w.orbitDir;
          const approach = distToPlayer > 230 ? 0.8 : distToPlayer < 170 ? -0.35 : 0.15;
          moveX = dirX * approach + tangX * 0.72;
          moveY = dirY * approach + tangY * 0.72;
          speed = w.speed * 0.88;
        } else {
          moveX = dirX;
          moveY = dirY;
          if (distToPlayer < 118 && w.biteCooldown <= 0) {
            w.mode = 'lunge';
            w.timer = WOLF_CFG.lungeDuration;
          }
        }
      }

      // Repel from campfire & torch light circles (stronger when stalking, still pushes back lunges)
      if (w.mode !== 'flee') {
        for (let lIdx = 0; lIdx < lights.length; lIdx += 1) {
          const l = lights[lIdx];
          if (l.kind === 'ember') continue;
          const ldx = w.x - l.x;
          const ldy = w.y - l.y;
          const ld = Math.hypot(ldx, ldy) || 1;
          const avoidR = l.radius + WOLF_CFG.lightAvoidMargin;
          if (ld < avoidR) {
            const strength = ((avoidR - ld) / avoidR) * 2.8;
            moveX += (ldx / ld) * strength;
            moveY += (ldy / ld) * strength;
            if (w.mode === 'lunge' && ld < l.radius * 0.82) {
              w.mode = 'recoil';
              w.timer = 0.5;
            }
          }
        }
      }

      // Soft separation between wolves
      for (let j = 0; j < state.wolves.length; j += 1) {
        if (i === j) continue;
        const o = state.wolves[j];
        const sdx = w.x - o.x;
        const sdy = w.y - o.y;
        const sd = Math.hypot(sdx, sdy);
        if (sd < 44 && sd > 0.1) {
          moveX += (sdx / sd) * 0.8;
          moveY += (sdy / sd) * 0.8;
        }
      }

      const mLen = Math.hypot(moveX, moveY);
      if (mLen > 0.01) {
        w.vx = (moveX / mLen) * speed;
        w.vy = (moveY / mLen) * speed;
        w.facing = w.mode === 'flee' ? Math.atan2(w.vy, w.vx) : Math.atan2(toPy, toPx);
        w.stepPhase += dt * (speed * 0.07);
      } else {
        w.vx = 0;
        w.vy = 0;
      }

      w.x += (w.vx + w.knockVx) * dt;
      w.y += (w.vy + w.knockVy) * dt;

      const decay = Math.exp(-8 * dt);
      w.knockVx *= decay;
      w.knockVy *= decay;

      world.resolveSolidCollision(w, w.radius);

      // Bite check if wolf touches player directly while chasing
      if (w.mode !== 'flee' && w.mode !== 'recoil' && w.biteCooldown <= 0) {
        if (Math.hypot(pState.x - w.x, pState.y - w.y) <= WOLF_CFG.biteRange) {
          player.takeDamage(WOLF_CFG.damage, w.x, w.y, world, audio);
          w.biteCooldown = WOLF_CFG.biteCooldown;
          w.mode = 'recoil';
          w.timer = 0.65;
        }
      }
    }
  }

  return { state, reset, spawnWolfAt, onDawn, damageWolf, update };
}
