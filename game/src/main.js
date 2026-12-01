// Boot, fixed-timestep loop, screen transitions, localStorage best score, and ?shot= staging.

import { BEST_KEY, RECIPES, STEP, craftCardRect } from './config.js';
import { createRandom } from './random.js';
import {
  ACT_CANCEL,
  ACT_CLICK,
  ACT_CONFIRM,
  ACT_EAT,
  ACT_GATHER,
  ACT_PAUSE,
  createInput,
} from './input.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createCreatures } from './creatures.js';
import { createCrafting } from './crafting.js';
import { createDayNight } from './daynight.js';
import { createAudio } from './audio.js';
import {
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

const random = createRandom(seed);
const world = createWorld(random);
const player = createPlayer();
const creatures = createCreatures();
const crafting = createCrafting();
const dayNight = createDayNight(random);
const audio = createAudio();
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage unavailable in private contexts; keep in memory for this visit.
  }
}

function announce(message) {
  if (statusEl) statusEl.textContent = message;
}

function hitCraftCard(mx, my) {
  for (let i = 0; i < RECIPES.length; i += 1) {
    const r = craftCardRect(i);
    if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) return i;
  }
  return -1;
}

function runShot(name) {
  const scene = stageShot(name, world, player, creatures, dayNight, crafting);
  let painted = 0;
  function paint() {
    renderer.draw(world, player, creatures, dayNight, crafting, null, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.view);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Stage an atmospheric camp backdrop on the title screen
  function setupTitleBackdrop() {
    world.reset();
    player.reset();
    creatures.reset();
    dayNight.reset();
    crafting.cancel();
    dayNight.setClock(1, 134, 0);
    world.addStructure('campfire', 1200, 800);
    world.addStructure('wall', 1144, 744);
    world.addStructure('wall', 1256, 744);
    player.state.x = 1236;
    player.state.y = 840;
    world.updateCamera(player.state, 0, true);
  }

  function startGame() {
    audio.unlock();
    world.reset();
    player.reset();
    creatures.reset();
    dayNight.reset();
    crafting.cancel();
    world.updateCamera(player.state, 0, true);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('EMBERFALL started. Day 1. Gather wood and stone before nightfall.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    crafting.cancel();
    const finalScore = player.score(dayNight.state.day);
    if (finalScore > best) {
      best = finalScore;
      saveBest(best);
    }
    announce(`Game over. Day ${dayNight.state.day}. Score ${finalScore}. Best ${best}.`);
  }

  function handleActions(mouseScreen, mouseWorld) {
    const actions = input.takeActions();
    const recipePick = input.takeRecipePick();

    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & ACT_CONFIRM) startGame();
      return;
    }

    if (screen === SCREEN_PAUSED) {
      if (actions & (ACT_PAUSE | ACT_CANCEL | ACT_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Resumed.');
      }
      return;
    }

    // Playing screen
    if (actions & ACT_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & ACT_CANCEL) {
      if (crafting.state.selectedIndex >= 0) {
        crafting.cancel();
      } else {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
      return;
    }

    if (recipePick >= 0) {
      audio.unlock();
      crafting.selectRecipe(recipePick, player.state, world, audio);
    }

    if (actions & ACT_GATHER) {
      audio.unlock();
      player.triggerGather(world, audio);
    }

    if (actions & ACT_EAT) {
      audio.unlock();
      player.triggerEatOrCook(world, audio);
    }

    if (actions & ACT_CLICK) {
      audio.unlock();
      const cardIdx = hitCraftCard(mouseScreen.x, mouseScreen.y);
      if (cardIdx >= 0) {
        crafting.selectRecipe(cardIdx, player.state, world, audio);
      } else if (crafting.state.selectedIndex >= 0) {
        crafting.tryPlace(world, player.state, mouseWorld, audio);
      } else {
        player.triggerSwing(world, creatures, audio, random);
      }
    }
  }

  function stepSim(mouseWorld) {
    if (screen === SCREEN_TITLE) {
      world.updateEffects(STEP);
      return;
    }

    const dnEvents = dayNight.step(STEP);
    if (dnEvents.nightfall) {
      audio.play('nightfall');
      announce('Night falls — the gloamhounds wake.');
    }
    if (dnEvents.dawn) {
      creatures.onDawn();
      world.regrowResources();
      announce(`Day ${dayNight.state.day} dawns.`);
    }

    const move = input.moveVector();
    player.update(STEP, move, mouseWorld, world, audio);
    creatures.update(STEP, world, player, dayNight, random, audio);
    world.updateEffects(STEP);
    world.updateCamera(player.state, STEP, false);

    if (!player.state.alive) {
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const mouseScreen = input.mousePos();
    const mouseWorld = {
      x: mouseScreen.x + world.state.camera.x,
      y: mouseScreen.y + world.state.camera.y,
    };

    handleActions(mouseScreen, mouseWorld);

    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        stepSim(mouseWorld);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }

    renderer.draw(world, player, creatures, dayNight, crafting, mouseWorld, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  setupTitleBackdrop();
  announce('EMBERFALL. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
