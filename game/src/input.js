// Keyboard and pointer input mapped into virtual 1280x720 canvas space.

import { VIEW } from './config.js';

export const ACT_CONFIRM = 1;
export const ACT_PAUSE = 2;
export const ACT_GATHER = 4;
export const ACT_EAT = 8;
export const ACT_CLICK = 16;
export const ACT_CANCEL = 32;

const MOVE_UP = new Set(['KeyW', 'ArrowUp']);
const MOVE_DOWN = new Set(['KeyS', 'ArrowDown']);
const MOVE_LEFT = new Set(['KeyA', 'ArrowLeft']);
const MOVE_RIGHT = new Set(['KeyD', 'ArrowRight']);
const CONFIRM = new Set(['Space', 'Enter']);
const RECIPE_KEYS = new Map([
  ['Digit1', 0],
  ['Digit2', 1],
  ['Digit3', 2],
  ['Digit4', 3],
]);

export function createInput(canvas, viewTransform) {
  const held = { up: false, down: false, left: false, right: false };
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2, down: false };
  let actions = 0;
  let recipePick = -1;

  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    const ratioX = canvas.width / Math.max(1, rect.width);
    const ratioY = canvas.height / Math.max(1, rect.height);
    const px = (event.clientX - rect.left) * ratioX;
    const py = (event.clientY - rect.top) * ratioY;
    mouse.x = (px - viewTransform.x) / viewTransform.scale;
    mouse.y = (py - viewTransform.y) / viewTransform.scale;
  }

  window.addEventListener('keydown', (event) => {
    if (MOVE_UP.has(event.code)) held.up = true;
    else if (MOVE_DOWN.has(event.code)) held.down = true;
    else if (MOVE_LEFT.has(event.code)) held.left = true;
    else if (MOVE_RIGHT.has(event.code)) held.right = true;
    else if (event.code === 'KeyE') {
      if (!event.repeat) actions |= ACT_GATHER;
    } else if (event.code === 'KeyF') {
      if (!event.repeat) actions |= ACT_EAT;
    } else if (event.code === 'KeyP') {
      if (!event.repeat) actions |= ACT_PAUSE;
    } else if (event.code === 'Escape') {
      if (!event.repeat) actions |= ACT_CANCEL;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACT_CONFIRM;
    } else if (RECIPE_KEYS.has(event.code)) {
      if (!event.repeat) recipePick = RECIPE_KEYS.get(event.code);
    } else {
      return;
    }
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (MOVE_UP.has(event.code)) held.up = false;
    else if (MOVE_DOWN.has(event.code)) held.down = false;
    else if (MOVE_LEFT.has(event.code)) held.left = false;
    else if (MOVE_RIGHT.has(event.code)) held.right = false;
  });

  window.addEventListener('blur', () => {
    held.up = false;
    held.down = false;
    held.left = false;
    held.right = false;
    mouse.down = false;
  });

  canvas.addEventListener('pointermove', updateMouse);

  canvas.addEventListener('pointerdown', (event) => {
    updateMouse(event);
    if (event.button === 2) {
      actions |= ACT_CANCEL;
      return;
    }
    if (event.button === 0) {
      mouse.down = true;
      actions |= ACT_CLICK | ACT_CONFIRM;
    }
  });

  window.addEventListener('pointerup', () => {
    mouse.down = false;
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  return {
    moveVector() {
      let x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      let y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (x !== 0 && y !== 0) {
        const inv = 1 / Math.SQRT2;
        x *= inv;
        y *= inv;
      }
      return { x, y };
    },
    mousePos() {
      return { x: mouse.x, y: mouse.y, down: mouse.down };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeRecipePick() {
      const pick = recipePick;
      recipePick = -1;
      return pick;
    },
  };
}
