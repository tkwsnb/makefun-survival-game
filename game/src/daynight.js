// 240-second day/night cycle (150s day / 90s night), ambient light, banner, and daytime rain.

import { CYCLE, LIGHT } from './config.js';

export const NIGHTFALL_TEXT = 'Night falls — the gloamhounds wake';

export function createDayNight(random) {
  const state = {
    day: 1,
    time: 26, // Start in fresh morning daylight
    isNight: false,
    darkness: 0,
    golden: 0,
    dawn: 0,
    bannerText: '',
    bannerTimer: 0,
    rainIntensity: 0,
    rainTarget: 0,
    rainTimer: 36,
    rainActive: false,
    rainDrops: [],
  };

  for (let i = 0; i < 110; i += 1) {
    state.rainDrops.push({
      x: random() * 1280,
      y: random() * 720,
      len: 12 + random() * 12,
      speed: 520 + random() * 200,
    });
  }

  function computeLighting() {
    const t = state.time;
    state.isNight = t >= CYCLE.dayLength;

    if (t < CYCLE.dawnEnd) {
      state.dawn = 1 - t / CYCLE.dawnEnd;
    } else {
      state.dawn = 0;
    }

    if (t >= CYCLE.goldenStart && t < CYCLE.dayLength) {
      state.golden = (t - CYCLE.goldenStart) / (CYCLE.dayLength - CYCLE.goldenStart);
    } else if (t >= CYCLE.dayLength && t < CYCLE.dayLength + CYCLE.nightFade) {
      state.golden = 1 - (t - CYCLE.dayLength) / CYCLE.nightFade;
    } else {
      state.golden = 0;
    }

    if (t < CYCLE.dayLength - 8) {
      state.darkness = Math.max(0, (1 - t / 10) * 0.35);
    } else if (t < CYCLE.dayLength) {
      state.darkness = ((t - (CYCLE.dayLength - 8)) / 8) * 0.34;
    } else if (t < CYCLE.dayLength + CYCLE.nightFade) {
      const p = (t - CYCLE.dayLength) / CYCLE.nightFade;
      state.darkness = 0.34 + p * 0.56;
    } else if (t < CYCLE.total - CYCLE.dawnFade) {
      state.darkness = 0.9;
    } else {
      const p = (t - (CYCLE.total - CYCLE.dawnFade)) / CYCLE.dawnFade;
      state.darkness = 0.9 - p * 0.55;
    }
  }

  function reset() {
    state.day = 1;
    state.time = 26;
    state.bannerText = '';
    state.bannerTimer = 0;
    state.rainIntensity = 0;
    state.rainTarget = 0;
    state.rainActive = false;
    state.rainTimer = 34 + random() * 28;
    computeLighting();
  }

  function setClock(day, time, rainIntensity = 0) {
    state.day = day;
    state.time = ((time % CYCLE.total) + CYCLE.total) % CYCLE.total;
    state.rainIntensity = rainIntensity;
    state.rainTarget = rainIntensity;
    state.rainActive = rainIntensity > 0.1;
    computeLighting();
  }

  function step(dt) {
    const wasNight = state.isNight;
    let events = { nightfall: false, dawn: false };

    state.time += dt;
    if (state.time >= CYCLE.total) {
      state.time -= CYCLE.total;
      state.day += 1;
      events.dawn = true;
    }

    computeLighting();

    if (!wasNight && state.isNight) {
      events.nightfall = true;
      state.bannerText = NIGHTFALL_TEXT;
      state.bannerTimer = 4.6;
      state.rainTarget = 0;
      state.rainActive = false;
    }

    if (state.bannerTimer > 0) {
      state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    }

    // Occasional daytime rain
    if (!state.isNight && state.time > 20 && state.time < CYCLE.dayLength - 18) {
      state.rainTimer -= dt;
      if (state.rainTimer <= 0) {
        if (!state.rainActive && random() < 0.48) {
          state.rainActive = true;
          state.rainTarget = 0.85;
          state.rainTimer = 26 + random() * 18;
        } else {
          state.rainActive = false;
          state.rainTarget = 0;
          state.rainTimer = 32 + random() * 34;
        }
      }
    } else {
      state.rainActive = false;
      state.rainTarget = 0;
    }

    const rainDiff = state.rainTarget - state.rainIntensity;
    state.rainIntensity += rainDiff * Math.min(1, dt * 0.9);
    if (state.rainIntensity < 0.01 && state.rainTarget === 0) state.rainIntensity = 0;

    if (state.rainIntensity > 0.02) {
      for (let i = 0; i < state.rainDrops.length; i += 1) {
        const drop = state.rainDrops[i];
        drop.x -= drop.speed * 0.24 * dt;
        drop.y += drop.speed * dt;
        if (drop.y > 730) {
          drop.y = -20;
          drop.x = random() * 1440;
        }
        if (drop.x < -20) drop.x += 1340;
      }
    }

    return events;
  }

  function lightScale() {
    return 1 - state.rainIntensity * (1 - LIGHT.rainFactor);
  }

  computeLighting();
  return { state, reset, setClock, step, lightScale };
}
