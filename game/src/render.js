// Canvas 2D renderer: mossy valley terrain, depth-sorted entities, night lightmap, rain, and wood-and-amber HUD.

import {
  CYCLE,
  FONT,
  PALETTE,
  PLAYER_CFG,
  RECIPES,
  SCORE_CFG,
  UI_FONT,
  VIEW,
  craftCardRect,
} from './config.js';
import { canAfford } from './crafting.js';
import { NODE_BUSH, NODE_GRASS, NODE_ROCK, NODE_TREE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWoodPanel(ctx, x, y, w, h, radius = 8, highlight = false) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = PALETTE.hudWood;
  ctx.fill();
  ctx.clip();

  // Subtle horizontal wood grain planks
  ctx.fillStyle = PALETTE.hudWoodMid;
  ctx.fillRect(x, y, w, h * 0.45);
  ctx.strokeStyle = 'rgba(10, 7, 4, 0.35)';
  ctx.lineWidth = 1;
  for (let gy = y + 10; gy < y + h; gy += 14) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
  }
  ctx.restore();

  roundRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = highlight ? PALETTE.hudAmber : PALETTE.hudBorder;
  ctx.lineWidth = highlight ? 2.4 : 1.6;
  ctx.stroke();

  // Inner top amber bevel
  ctx.strokeStyle = highlight ? 'rgba(246, 199, 109, 0.5)' : 'rgba(230, 155, 40, 0.2)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(2, radius - 2));
  ctx.stroke();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // Offscreen darkness mask for night lighting circles
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW.width;
  lightCanvas.height = VIEW.height;
  const lctx = lightCanvas.getContext('2d');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function drawGround(worldState, dnState) {
    const cam = worldState.camera;
    ctx.fillStyle = dnState.rainIntensity > 0.25 ? PALETTE.grassWet : PALETTE.grassBase;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    // Moss & dirt patches
    for (let i = 0; i < worldState.patches.length; i += 1) {
      const p = worldState.patches[i];
      if (p.x + p.rx < cam.x - 40 || p.x - p.rx > cam.x + VIEW.width + 40) continue;
      if (p.y + p.ry < cam.y - 40 || p.y - p.ry > cam.y + VIEW.height + 40) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.tone;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Wet ground puddles and ripples when raining
    if (dnState.rainIntensity > 0.05) {
      const alpha = dnState.rainIntensity;
      for (let i = 0; i < worldState.puddles.length; i += 1) {
        const pd = worldState.puddles[i];
        if (pd.x < cam.x - 50 || pd.x > cam.x + VIEW.width + 50) continue;
        if (pd.y < cam.y - 50 || pd.y > cam.y + VIEW.height + 50) continue;
        ctx.fillStyle = `rgba(60, 98, 112, ${0.32 * alpha})`;
        ctx.beginPath();
        ctx.ellipse(pd.x, pd.y, pd.rx, pd.ry, 0, 0, Math.PI * 2);
        ctx.fill();

        const rProg = (worldState.clock * 1.4 + pd.phase) % 1;
        ctx.strokeStyle = `rgba(170, 210, 220, ${(1 - rProg) * 0.45 * alpha})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(pd.x, pd.y, pd.rx * 0.65 * rProg, pd.ry * 0.65 * rProg, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Scenic pond
    const pond = worldState.pond;
    ctx.fillStyle = PALETTE.pondRim;
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx + 12, pond.ry + 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.pondWater;
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.pondDeep;
    ctx.beginPath();
    ctx.ellipse(pond.x + 8, pond.y + 6, pond.rx * 0.72, pond.ry * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();

    // Animated water ripples
    for (let r = 0; r < 3; r += 1) {
      const prog = (worldState.clock * 0.45 + r * 0.33) % 1;
      const rx = pond.rx * (0.2 + prog * 0.55);
      const ry = pond.ry * (0.2 + prog * 0.55);
      ctx.strokeStyle = `rgba(118, 164, 173, ${(1 - prog) * 0.35})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(pond.x - 10 + r * 14, pond.y - 4 + r * 6, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawTree(n, clock) {
    const shakeX = n.shake > 0 ? Math.sin(clock * 55) * 4 * n.shake : 0;
    ctx.save();
    ctx.translate(n.x + shakeX, n.y);

    if (n.depleted) {
      // Stump
      ctx.fillStyle = PALETTE.treeShadow;
      ctx.beginPath();
      ctx.ellipse(2, 5, 16, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.treeTrunk;
      ctx.fillRect(-10, -4, 20, 10);
      ctx.fillStyle = PALETTE.woodCut;
      ctx.beginPath();
      ctx.ellipse(0, -4, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Shadow
    ctx.fillStyle = PALETTE.treeShadow;
    ctx.beginPath();
    ctx.ellipse(5, 8, n.canopyR * 0.92, n.canopyR * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.fillStyle = PALETTE.treeTrunk;
    ctx.fillRect(-8, -16, 16, 24);

    // Overlapping circle canopies
    const sway = Math.sin(clock * 1.4 + n.x * 0.02) * 1.4;
    const tones = [PALETTE.treeDark, PALETTE.treeMid, PALETTE.treeLight];
    for (let i = 0; i < n.puffs.length; i += 1) {
      const p = n.puffs[i];
      ctx.fillStyle = tones[p.tone];
      ctx.beginPath();
      ctx.arc(p.x + sway, p.y - 10, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sunlit top crown highlight
    ctx.fillStyle = 'rgba(130, 170, 92, 0.28)';
    ctx.beginPath();
    ctx.arc(-6 + sway, -28, n.canopyR * 0.42, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawRock(n, clock) {
    const shakeX = n.shake > 0 ? Math.sin(clock * 55) * 3.5 * n.shake : 0;
    ctx.save();
    ctx.translate(n.x + shakeX, n.y);

    if (n.depleted) {
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.arc(-5, 2, 5, 0, Math.PI * 2);
      ctx.arc(6, -1, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.fillStyle = PALETTE.treeShadow;
    ctx.beginPath();
    ctx.ellipse(3, 7, n.radius * 0.98, n.radius * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < n.points.length; i += 1) {
      const pt = n.points[i];
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.fillStyle = PALETTE.rockMid;
    ctx.fill();
    ctx.strokeStyle = PALETTE.rockDark;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Faceted sunlit highlight
    ctx.beginPath();
    ctx.moveTo(n.points[0].x * 0.65, n.points[0].y * 0.65 - 2);
    ctx.lineTo(n.points[1].x * 0.72, n.points[1].y * 0.72 - 2);
    ctx.lineTo(n.points[2].x * 0.55, n.points[2].y * 0.55 - 2);
    ctx.closePath();
    ctx.fillStyle = PALETTE.rockLight;
    ctx.fill();

    ctx.restore();
  }

  function drawBush(n, clock) {
    const shakeX = n.shake > 0 ? Math.sin(clock * 52) * 3 * n.shake : 0;
    ctx.save();
    ctx.translate(n.x + shakeX, n.y);

    ctx.fillStyle = PALETTE.treeShadow;
    ctx.beginPath();
    ctx.ellipse(2, 6, n.radius * 0.95, n.radius * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.bushDark;
    ctx.beginPath();
    ctx.arc(-8, 0, n.radius * 0.62, 0, Math.PI * 2);
    ctx.arc(8, 1, n.radius * 0.6, 0, Math.PI * 2);
    ctx.arc(0, -6, n.radius * 0.68, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.bushLight;
    ctx.beginPath();
    ctx.arc(-4, -5, n.radius * 0.45, 0, Math.PI * 2);
    ctx.arc(6, -3, n.radius * 0.38, 0, Math.PI * 2);
    ctx.fill();

    if (!n.depleted) {
      for (let i = 0; i < n.berries.length; i += 1) {
        const b = n.berries[i];
        ctx.fillStyle = PALETTE.berry;
        ctx.beginPath();
        ctx.arc(b.x, b.y - 3, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.berryHighlight;
        ctx.beginPath();
        ctx.arc(b.x - 1, b.y - 4, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawGrass(n, clock) {
    if (n.depleted) return;
    ctx.save();
    ctx.translate(n.x, n.y);
    const sway = Math.sin(clock * 2.6 + n.seed) * 2.5;
    ctx.lineCap = 'round';
    for (let i = 0; i < n.blades; i += 1) {
      const bx = (i - (n.blades - 1) / 2) * 4.2;
      const h = 11 + (i % 3) * 4;
      ctx.strokeStyle = i % 2 === 0 ? PALETTE.fibre : PALETTE.fibreTip;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(bx, 4);
      ctx.quadraticCurveTo(bx + sway * 0.5, 4 - h * 0.6, bx + sway + (i - 2) * 1.4, 4 - h);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCampfire(s, clock, rainIntensity) {
    ctx.save();
    ctx.translate(s.x, s.y);

    // Warm base ash circle
    ctx.fillStyle = 'rgba(20, 15, 10, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 25, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone ring
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? PALETTE.rockMid : PALETTE.rockDark;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 18, Math.sin(a) * 12 + 2, 6, 4.5, a, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crossed logs
    ctx.strokeStyle = PALETTE.woodLog;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-11, -3);
    ctx.lineTo(11, 6);
    ctx.moveTo(11, -3);
    ctx.lineTo(-11, 6);
    ctx.stroke();

    // Animated flame
    const rainShrink = 1 - rainIntensity * 0.22;
    const flick = Math.sin(clock * 11 + s.phase) * 3;
    const h = (24 + flick) * rainShrink;

    ctx.fillStyle = PALETTE.emberOuter;
    ctx.beginPath();
    ctx.moveTo(-11, 2);
    ctx.quadraticCurveTo(-8, -h * 0.7, 0, -h);
    ctx.quadraticCurveTo(8, -h * 0.7, 11, 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.emberMid;
    ctx.beginPath();
    ctx.moveTo(-7, 2);
    ctx.quadraticCurveTo(-5, -h * 0.55, 0, -h * 0.78);
    ctx.quadraticCurveTo(5, -h * 0.55, 7, 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.emberCore;
    ctx.beginPath();
    ctx.ellipse(0, -3, 4.5, 6 * rainShrink, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawWall(s) {
    ctx.save();
    ctx.translate(s.x, s.y);

    ctx.fillStyle = PALETTE.treeShadow;
    ctx.beginPath();
    ctx.ellipse(2, 10, 26, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Timber log wall block
    roundRectPath(ctx, -23, -15, 46, 26, 5);
    ctx.fillStyle = PALETTE.wallWood;
    ctx.fill();
    ctx.strokeStyle = PALETTE.wallEdge;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Top highlight & log seams
    ctx.fillStyle = PALETTE.wallHighlight;
    ctx.fillRect(-20, -13, 40, 5);
    ctx.strokeStyle = PALETTE.wallEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-22, -4);
    ctx.lineTo(22, -4);
    ctx.moveTo(-22, 4);
    ctx.lineTo(22, 4);
    ctx.stroke();

    // Corner lashed stakes
    ctx.fillStyle = PALETTE.wallEdge;
    ctx.fillRect(-19, -18, 6, 30);
    ctx.fillRect(13, -18, 6, 30);
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.fillRect(-19, -8, 6, 2.5);
    ctx.fillRect(13, -8, 6, 2.5);

    ctx.restore();
  }

  function drawTorch(s, clock, rainIntensity) {
    ctx.save();
    ctx.translate(s.x, s.y);

    ctx.fillStyle = PALETTE.treeShadow;
    ctx.beginPath();
    ctx.ellipse(2, 5, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stake
    ctx.fillStyle = PALETTE.woodLog;
    ctx.fillRect(-3, -20, 6, 24);
    ctx.fillStyle = PALETTE.rockDark;
    ctx.fillRect(-4.5, -21, 9, 4);

    // Flame
    const shrink = 1 - rainIntensity * 0.16;
    const flick = Math.sin(clock * 13 + s.phase) * 2;
    ctx.fillStyle = PALETTE.emberOuter;
    ctx.beginPath();
    ctx.ellipse(0, -25, 6 * shrink, (8 + flick * 0.4) * shrink, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.emberCore;
    ctx.beginPath();
    ctx.ellipse(0, -24, 3 * shrink, 4.5 * shrink, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawDrop(d, clock) {
    const bob = Math.sin(clock * 4 + d.bob) * 2.5;
    ctx.save();
    ctx.translate(d.x, d.y + bob);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 7 - bob * 0.5, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (d.kind === 'rawMeat') {
      ctx.fillStyle = PALETTE.meatRaw;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 7, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.meatBone;
      ctx.beginPath();
      ctx.arc(-5, -1, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6c1f1f';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else {
      ctx.fillStyle = PALETTE.hudAmber;
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlayer(p, clock) {
    ctx.save();
    ctx.translate(p.x, p.y);

    const bob = Math.sin(p.stepPhase) * 1.8;
    const fx = Math.cos(p.aimAngle);
    const fy = Math.sin(p.aimAngle);

    // Ground shadow
    ctx.fillStyle = PALETTE.treeShadow;
    ctx.beginPath();
    ctx.ellipse(0, 11, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flowing amber scarf tails trailing opposite facing
    const wave = Math.sin(clock * 7 + p.stepPhase * 0.5) * 3;
    ctx.strokeStyle = PALETTE.scarf;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-fx * 4, -2 + bob);
    ctx.quadraticCurveTo(-fx * 13 + wave * 0.5, -2 - fy * 8 + bob, -fx * 21 - fy * 4, 2 - fy * 12 + wave + bob);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.scarfBright;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-fx * 5, -1 + bob);
    ctx.lineTo(-fx * 17, 1 - fy * 9 + wave * 0.7 + bob);
    ctx.stroke();

    // Hooded cloak body
    ctx.fillStyle = PALETTE.cloakDark;
    ctx.beginPath();
    ctx.ellipse(0, 2 + bob, 13, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.cloakMid;
    ctx.beginPath();
    ctx.ellipse(0, -1 + bob, 11, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Amber scarf collar around neck
    ctx.strokeStyle = PALETTE.scarf;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, -3 + bob, 9.5, 0.15, Math.PI - 0.15);
    ctx.stroke();

    // Hood & glimpse of face
    ctx.fillStyle = PALETTE.cloakDark;
    ctx.beginPath();
    ctx.arc(0, -9 + bob, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.arc(fx * 3.5, -8.5 + fy * 2.5 + bob, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Tool / Stone Axe & dynamic swing arc
    const swinging = p.swingTimer > 0;
    const swingProgress = swinging ? 1 - p.swingTimer / PLAYER_CFG.swingDuration : 0;
    const toolAngle = swinging ? p.swingAngle - 1.15 + swingProgress * 2.3 : p.aimAngle + 0.45;

    ctx.save();
    ctx.translate(0, -2 + bob);
    ctx.rotate(toolAngle);
    // Handle
    ctx.strokeStyle = PALETTE.woodCut;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(p.hasAxe ? 28 : 22, 0);
    ctx.stroke();
    // Stone axe blade
    if (p.hasAxe) {
      ctx.fillStyle = PALETTE.axeHead;
      ctx.beginPath();
      ctx.moveTo(22, -2);
      ctx.lineTo(31, -9);
      ctx.lineTo(33, 3);
      ctx.lineTo(22, 3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#4e5552';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();

    if (swinging) {
      ctx.save();
      ctx.strokeStyle = p.hasAxe ? 'rgba(246, 199, 109, 0.72)' : 'rgba(244, 234, 213, 0.5)';
      ctx.lineWidth = p.hasAxe ? 5 : 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -2 + bob, 32, p.swingAngle - 0.95, p.swingAngle - 0.95 + swingProgress * 1.9);
      ctx.stroke();
      ctx.restore();
    }

    // Red flash on hit
    if (p.hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 52, 46, ${(p.hitFlash / PLAYER_CFG.hitFlashTime) * 0.75})`;
      ctx.beginPath();
      ctx.arc(0, -3 + bob, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawWolf(w) {
    ctx.save();
    ctx.translate(w.x, w.y);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 9, 19, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(w.facing);
    const stride = Math.sin(w.stepPhase) * 4;

    // Legs
    ctx.strokeStyle = PALETTE.wolfBody;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, -6);
    ctx.lineTo(-12 - stride, -11);
    ctx.moveTo(-9, 6);
    ctx.lineTo(-12 + stride, 11);
    ctx.moveTo(8, -6);
    ctx.lineTo(12 + stride, -10);
    ctx.moveTo(8, 6);
    ctx.lineTo(12 - stride, 10);
    ctx.stroke();

    // Bushy tail
    ctx.fillStyle = PALETTE.wolfFur;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(-27, -4 + stride * 0.4);
    ctx.lineTo(-25, 4 + stride * 0.4);
    ctx.closePath();
    ctx.fill();

    // Torso
    ctx.fillStyle = w.hitFlash > 0 ? '#a82828' : PALETTE.wolfBody;
    ctx.beginPath();
    ctx.ellipse(-1, 0, 16, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ruff / shoulders
    ctx.fillStyle = w.hitFlash > 0 ? '#cf3c3c' : PALETTE.wolfFur;
    ctx.beginPath();
    ctx.ellipse(7, 0, 8.5, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head & snout
    ctx.fillStyle = w.hitFlash > 0 ? '#a82828' : PALETTE.wolfBody;
    ctx.beginPath();
    ctx.ellipse(15, 0, 8, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pointed ears
    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.lineTo(7, -11);
    ctx.lineTo(14, -5);
    ctx.moveTo(10, 5);
    ctx.lineTo(7, 11);
    ctx.lineTo(14, 5);
    ctx.fill();

    ctx.restore();

    // Small HP bar if damaged
    if (w.hp < w.maxHp) {
      ctx.fillStyle = 'rgba(15, 10, 8, 0.75)';
      ctx.fillRect(w.x - 16, w.y - 24, 32, 4.5);
      ctx.fillStyle = PALETTE.healthBright;
      ctx.fillRect(w.x - 15, w.y - 23, 30 * Math.max(0, w.hp / w.maxHp), 2.5);
    }
  }

  function drawWolfNightRim(w, darkness) {
    // Drawn ABOVE the darkness layer so a gloamhound at the firelight rim
    // still reads as a wolf: lifted cool body tone + faint moonlight rim
    // along the back and head. Eyes (drawn after this) stay the brightest part.
    const k = Math.min(1, Math.max(0, darkness));
    if (k < 0.05) return;
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(w.facing);
    const stride = Math.sin(w.stepPhase) * 4;

    // Slightly lifted dark body tone (cool slate; reddish while hit-flashing)
    ctx.fillStyle = w.hitFlash > 0
      ? `rgba(122, 58, 52, ${0.6 * k})`
      : `rgba(62, 72, 94, ${0.58 * k})`;
    ctx.strokeStyle = ctx.fillStyle;

    // Legs
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, -6);
    ctx.lineTo(-12 - stride, -11);
    ctx.moveTo(-9, 6);
    ctx.lineTo(-12 + stride, 11);
    ctx.moveTo(8, -6);
    ctx.lineTo(12 + stride, -10);
    ctx.moveTo(8, 6);
    ctx.lineTo(12 - stride, 10);
    ctx.stroke();

    // Silhouette, same shapes as drawWolf, slightly enlarged
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(-27, -4 + stride * 0.4);
    ctx.lineTo(-25, 4 + stride * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-1, 0, 16.5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(7, 0, 9, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(15, 0, 8.5, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.lineTo(7, -11);
    ctx.lineTo(14, -5);
    ctx.moveTo(10, 5);
    ctx.lineTo(7, 11);
    ctx.lineTo(14, 5);
    ctx.fill();

    // Cool moonlight rim along the top edge only: back, shoulders, head, ears
    ctx.strokeStyle = `rgba(172, 198, 238, ${0.55 * k})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-1, 0, 16.5, 10, 0, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(7, 0, 9, 8.5, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(15, 0, 8.5, 6.5, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.lineTo(7, -11);
    ctx.lineTo(14, -5);
    ctx.moveTo(10, 5);
    ctx.lineTo(7, 11);
    ctx.lineTo(14, 5);
    ctx.stroke();

    ctx.restore();
  }

  function drawWolfEyes(w) {
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(w.facing);

    // Amber glow halo
    const grad = ctx.createRadialGradient(17, 0, 1, 17, 0, 11);
    grad.addColorStop(0, 'rgba(255, 174, 43, 0.75)');
    grad.addColorStop(1, 'rgba(255, 174, 43, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(17, 0, 11, 0, Math.PI * 2);
    ctx.fill();

    // Twin amber eyes
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(16.5, -2.7, 2.3, 0, Math.PI * 2);
    ctx.arc(16.5, 2.7, 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.wolfEyeCore;
    ctx.beginPath();
    ctx.arc(17.1, -2.7, 1.1, 0, Math.PI * 2);
    ctx.arc(17.1, 2.7, 1.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawGhost(ghost, player, cam) {
    if (!ghost) return;
    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    // Subtle build reach circle
    ctx.strokeStyle = 'rgba(230, 175, 65, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(player.x, player.y, ghost.recipe.placeDist, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ghost structure circle
    ctx.fillStyle = ghost.valid ? PALETTE.valid : PALETTE.invalid;
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, ghost.recipe.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ghost.valid ? PALETTE.hudAmberSoft : PALETTE.danger;
    ctx.lineWidth = 2;
    ctx.stroke();

    if (!ghost.valid && ghost.reason) {
      ctx.font = `600 13px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd5d2';
      ctx.fillText(ghost.reason, ghost.x, ghost.y - ghost.recipe.radius - 8);
    }

    ctx.restore();
  }

  function drawLighting(worldState, playerState, dnState, lights, wolves) {
    const cam = worldState.camera;

    // Warm golden afternoon / dawn / rain atmospheric tints
    if (dnState.golden > 0.02) {
      ctx.fillStyle = `rgba(235, 138, 42, ${dnState.golden * 0.24})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (dnState.dawn > 0.02) {
      ctx.fillStyle = `rgba(236, 152, 108, ${dnState.dawn * 0.2})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (dnState.rainIntensity > 0.02) {
      ctx.fillStyle = `rgba(20, 34, 46, ${dnState.rainIntensity * 0.22})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }

    // Additive warm firelight glow pools on ground
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < lights.length; i += 1) {
      const l = lights[i];
      if (l.kind === 'ember') continue;
      const sx = l.x - cam.x;
      const sy = l.y - cam.y;
      if (sx < -l.radius || sx > VIEW.width + l.radius || sy < -l.radius || sy > VIEW.height + l.radius) continue;
      const intensity = 0.22 + dnState.darkness * 0.3;
      const grad = ctx.createRadialGradient(sx, sy, 8, sx, sy, l.radius * 0.92);
      grad.addColorStop(0, `rgba(255, 185, 78, ${intensity})`);
      grad.addColorStop(0.55, `rgba(225, 118, 32, ${intensity * 0.45})`);
      grad.addColorStop(1, 'rgba(225, 118, 32, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, l.radius * 0.92, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Darkness layer with punched light circles
    if (dnState.darkness > 0.02) {
      lctx.clearRect(0, 0, VIEW.width, VIEW.height);
      lctx.globalCompositeOperation = 'source-over';
      const [nr, ng, nb] = PALETTE.nightOverlay;
      lctx.fillStyle = `rgba(${nr}, ${ng}, ${nb}, ${dnState.darkness})`;
      lctx.fillRect(0, 0, VIEW.width, VIEW.height);

      lctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < lights.length; i += 1) {
        const l = lights[i];
        const sx = l.x - cam.x;
        const sy = l.y - cam.y;
        const punch = l.kind === 'ember' ? 0.72 : 1;
        const grad = lctx.createRadialGradient(sx, sy, l.radius * 0.16, sx, sy, l.radius);
        grad.addColorStop(0, `rgba(0,0,0,${punch})`);
        grad.addColorStop(0.68, `rgba(0,0,0,${punch * 0.78})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = grad;
        lctx.beginPath();
        lctx.arc(sx, sy, l.radius, 0, Math.PI * 2);
        lctx.fill();
      }

      ctx.drawImage(lightCanvas, 0, 0);

      // Re-draw gloamhound silhouettes + glowing amber eyes ABOVE darkness
      // so they pierce the night (rim first, eyes last so eyes stay brightest)
      ctx.save();
      ctx.translate(-cam.x, -cam.y);
      for (let i = 0; i < wolves.length; i += 1) {
        drawWolfNightRim(wolves[i], dnState.darkness);
      }
      for (let i = 0; i < wolves.length; i += 1) {
        drawWolfEyes(wolves[i]);
      }
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(-cam.x, -cam.y);
      for (let i = 0; i < wolves.length; i += 1) {
        drawWolfEyes(wolves[i]);
      }
      ctx.restore();
    }

    // Rain streaks
    if (dnState.rainIntensity > 0.03) {
      ctx.save();
      ctx.strokeStyle = `rgba(182, 214, 224, ${dnState.rainIntensity * 0.45})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const count = Math.floor(dnState.rainDrops.length * dnState.rainIntensity);
      for (let i = 0; i < count; i += 1) {
        const drop = dnState.rainDrops[i];
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x - drop.len * 0.24, drop.y + drop.len);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEffects(worldState) {
    const cam = worldState.camera;
    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    // Particles
    for (let i = 0; i < worldState.particles.length; i += 1) {
      const p = worldState.particles[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating popups ('+3 木', etc.)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < worldState.popups.length; i += 1) {
      const pop = worldState.popups[i];
      const alpha = Math.max(0, Math.min(1, (pop.life / pop.maxLife) * 1.4));
      ctx.globalAlpha = alpha;
      ctx.font = `700 20px ${UI_FONT}`;
      ctx.fillStyle = 'rgba(12, 10, 8, 0.85)';
      ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawItemIcon(kind, x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    if (kind === 'wood') {
      ctx.fillStyle = PALETTE.woodLog;
      roundRectPath(ctx, -9, -4, 18, 8, 3);
      ctx.fill();
      ctx.fillStyle = PALETTE.woodCut;
      ctx.beginPath();
      ctx.ellipse(8, 0, 3, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'stone') {
      ctx.fillStyle = PALETTE.rockMid;
      ctx.beginPath();
      ctx.moveTo(-8, 3);
      ctx.lineTo(-5, -6);
      ctx.lineTo(4, -7);
      ctx.lineTo(9, 1);
      ctx.lineTo(3, 7);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.rockLight;
      ctx.beginPath();
      ctx.moveTo(-4, -5);
      ctx.lineTo(3, -5);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'berries') {
      ctx.fillStyle = PALETTE.bushLight;
      ctx.beginPath();
      ctx.ellipse(0, -5, 6, 3, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.berry;
      ctx.beginPath();
      ctx.arc(-4, 2, 4, 0, Math.PI * 2);
      ctx.arc(4, 2, 4, 0, Math.PI * 2);
      ctx.arc(0, -1, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'fibre') {
      ctx.strokeStyle = PALETTE.fibreTip;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, 6);
      ctx.lineTo(-2, -7);
      ctx.moveTo(0, 7);
      ctx.lineTo(1, -8);
      ctx.moveTo(6, 6);
      ctx.lineTo(4, -6);
      ctx.stroke();
    } else if (kind === 'rawMeat') {
      ctx.fillStyle = PALETTE.meatRaw;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 6, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.meatBone;
      ctx.beginPath();
      ctx.arc(-4, -1, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'cookedMeat') {
      ctx.fillStyle = PALETTE.meatCooked;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 6, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5c260d';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-3, -3);
      ctx.lineTo(3, 3);
      ctx.moveTo(1, -4);
      ctx.lineTo(5, 0);
      ctx.stroke();
      ctx.fillStyle = PALETTE.meatBone;
      ctx.beginPath();
      ctx.arc(-5, -1, 2.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'campfire') {
      ctx.strokeStyle = PALETTE.woodLog;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-7, 5);
      ctx.lineTo(7, 8);
      ctx.moveTo(7, 5);
      ctx.lineTo(-7, 8);
      ctx.stroke();
      ctx.fillStyle = PALETTE.emberOuter;
      ctx.beginPath();
      ctx.moveTo(-6, 5);
      ctx.quadraticCurveTo(0, -10, 6, 5);
      ctx.fill();
      ctx.fillStyle = PALETTE.emberCore;
      ctx.beginPath();
      ctx.arc(0, 2, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'wall') {
      ctx.fillStyle = PALETTE.wallWood;
      roundRectPath(ctx, -10, -5, 20, 11, 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.wallEdge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = PALETTE.hudAmber;
      ctx.fillRect(-8, -2, 3, 2);
      ctx.fillRect(5, -2, 3, 2);
    } else if (kind === 'torch') {
      ctx.fillStyle = PALETTE.woodLog;
      ctx.fillRect(-2, -3, 4, 11);
      ctx.fillStyle = PALETTE.emberMid;
      ctx.beginPath();
      ctx.arc(0, -6, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.emberCore;
      ctx.beginPath();
      ctx.arc(0, -6, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'axe') {
      ctx.strokeStyle = PALETTE.woodCut;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-7, 7);
      ctx.lineTo(6, -6);
      ctx.stroke();
      ctx.fillStyle = PALETTE.axeHead;
      ctx.beginPath();
      ctx.moveTo(1, -6);
      ctx.lineTo(9, -8);
      ctx.lineTo(8, 1);
      ctx.lineTo(2, -1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHud(player, dnState, craftingState, score) {
    const p = player.state;

    // 1. Top-left: Health & Hunger wooden panel
    drawWoodPanel(ctx, 18, 16, 250, 84, 9);

    // Health bar
    ctx.font = `700 12px ${UI_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText('HEALTH', 32, 34);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(`${Math.ceil(p.health)}`, 254, 34);

    roundRectPath(ctx, 32, 43, 222, 11, 5);
    ctx.fillStyle = '#150f0b';
    ctx.fill();
    const hpW = Math.max(0, (p.health / PLAYER_CFG.maxHealth) * 222);
    if (hpW > 0) {
      roundRectPath(ctx, 32, 43, hpW, 11, 5);
      ctx.fillStyle = p.hitFlash > 0 ? '#ff7d75' : PALETTE.health;
      ctx.fill();
      ctx.fillStyle = PALETTE.healthBright;
      ctx.fillRect(34, 44.5, Math.max(0, hpW - 4), 3);
    }

    // Hunger bar
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText('HUNGER', 32, 68);
    ctx.textAlign = 'right';
    ctx.fillStyle = p.hunger < 20 ? PALETTE.danger : PALETTE.hudMuted;
    ctx.fillText(`${Math.ceil(p.hunger)}`, 254, 68);

    roundRectPath(ctx, 32, 77, 222, 11, 5);
    ctx.fillStyle = '#150f0b';
    ctx.fill();
    const huW = Math.max(0, (p.hunger / PLAYER_CFG.maxHunger) * 222);
    if (huW > 0) {
      roundRectPath(ctx, 32, 77, huW, 11, 5);
      ctx.fillStyle = PALETTE.hunger;
      ctx.fill();
      ctx.fillStyle = PALETTE.hungerBright;
      ctx.fillRect(34, 78.5, Math.max(0, huW - 4), 3);
    }

    // Warmth indicator when beside campfire
    if (p.nearFire) {
      drawWoodPanel(ctx, 18, 106, 152, 26, 6, true);
      ctx.fillStyle = PALETTE.hudAmberSoft;
      ctx.font = `600 12px ${UI_FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('Warmth · F Cook/Eat', 28, 119);
    }

    // 2. Top-center: Sun / Moon dial + Day counter
    const cx = VIEW.width / 2;
    drawWoodPanel(ctx, cx - 104, 14, 208, 72, 12);

    // Semicircular sky dial
    const dialX = cx - 44;
    const dialY = 58;
    const dialR = 30;
    ctx.save();
    ctx.beginPath();
    ctx.arc(dialX, dialY, dialR, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = dnState.isNight ? '#151e30' : dnState.golden > 0.25 ? '#6e4926' : '#3d5c66';
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudAmber;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Sun or Moon position along arc
    const phaseProg = dnState.isNight
      ? (dnState.time - CYCLE.dayLength) / CYCLE.nightLength
      : dnState.time / CYCLE.dayLength;
    const orbAngle = Math.PI + phaseProg * Math.PI;
    const ox = dialX + Math.cos(orbAngle) * (dialR - 10);
    const oy = dialY + Math.sin(orbAngle) * (dialR - 10);

    if (dnState.isNight) {
      // Crescent moon
      ctx.fillStyle = '#e8eef7';
      ctx.beginPath();
      ctx.arc(ox, oy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#151e30';
      ctx.beginPath();
      ctx.arc(ox + 3, oy - 1.5, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Sun with warm glow
      ctx.fillStyle = 'rgba(255, 205, 92, 0.35)';
      ctx.beginPath();
      ctx.arc(ox, oy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd15c';
      ctx.beginPath();
      ctx.arc(ox, oy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Day text & phase label
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(`Day ${dnState.day}`, cx - 4, 38);

    ctx.font = `600 12px ${UI_FONT}`;
    ctx.fillStyle = dnState.isNight ? '#9db6df' : PALETTE.hudAmberSoft;
    const phaseName = dnState.isNight
      ? 'Night'
      : dnState.rainIntensity > 0.3
        ? 'Rain'
        : dnState.dawn > 0.2
          ? 'Dawn'
          : dnState.golden > 0.25
            ? 'Dusk'
            : 'Day';
    ctx.fillText(`${phaseName} · Score ${score}`, cx - 4, 61);

    // 3. Top-right: Inventory panel
    const invItems = [
      ['wood', p.inv.wood],
      ['stone', p.inv.stone],
      ['berries', p.inv.berries],
      ['fibre', p.inv.fibre],
      ['rawMeat', p.inv.rawMeat],
      ['cookedMeat', p.inv.cookedMeat],
    ];
    const slotW = 54;
    const invW = invItems.length * slotW + 22;
    const invX = VIEW.width - invW - 18;
    drawWoodPanel(ctx, invX, 16, invW, 66, 9);

    for (let i = 0; i < invItems.length; i += 1) {
      const [kind, count] = invItems[i];
      const sx = invX + 11 + i * slotW + slotW / 2;
      drawItemIcon(kind, sx, 38, 1.05);
      ctx.font = `700 14px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = count > 0 ? PALETTE.hudText : PALETTE.hudMuted;
      ctx.fillText(String(count), sx, 64);
    }

    // 4. Bottom-center: Craft / Build cards (1-4)
    for (let i = 0; i < RECIPES.length; i += 1) {
      const r = RECIPES[i];
      const rect = craftCardRect(i);
      const selected = craftingState.selectedIndex === i;
      const ownedTool = r.kind === 'tool' && p.hasAxe;
      const affordable = !ownedTool && canAfford(p.inv, r);

      drawWoodPanel(ctx, rect.x, rect.y, rect.w, rect.h, 8, selected);

      // Keycap number badge
      ctx.fillStyle = selected ? PALETTE.hudAmber : '#18120d';
      roundRectPath(ctx, rect.x + 6, rect.y + 6, 18, 18, 4);
      ctx.fill();
      ctx.font = `700 11px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = selected ? '#1c1208' : PALETTE.hudAmberSoft;
      ctx.fillText(r.key, rect.x + 15, rect.y + 15.5);

      // Recipe icon & name
      drawItemIcon(r.id, rect.x + 40, rect.y + 24, 1.0);
      ctx.textAlign = 'left';
      ctx.font = `700 13px ${UI_FONT}`;
      ctx.fillStyle = ownedTool || affordable ? PALETTE.hudText : PALETTE.hudMuted;
      ctx.fillText(r.name, rect.x + 56, rect.y + 22);

      // Cost or owned badge
      ctx.font = `600 11px ${UI_FONT}`;
      if (ownedTool) {
        ctx.fillStyle = PALETTE.hudAmberSoft;
        ctx.fillText('Equipped', rect.x + 56, rect.y + 42);
      } else {
        const parts = Object.entries(r.cost).map(([k, v]) => {
          const short = k === 'wood' ? 'W' : k === 'stone' ? 'S' : 'F';
          return `${v}${short}`;
        });
        ctx.fillStyle = affordable ? PALETTE.hudAmberSoft : '#a66b5b';
        ctx.fillText(parts.join(' + '), rect.x + 56, rect.y + 42);
      }
    }

    // Subtle bottom-left control legend
    ctx.font = `500 12px ${UI_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(244, 234, 213, 0.72)';
    ctx.fillText('WASD Move · Click/E Gather & Fight · F Eat/Cook · 1-4 Craft · P Pause', 20, VIEW.height - 16);

    // 5. Nightfall Banner
    if (dnState.bannerTimer > 0 && dnState.bannerText) {
      const fade = Math.min(1, dnState.bannerTimer * 1.2, (4.6 - dnState.bannerTimer) * 2.5 + 0.15);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));
      const bw = 540;
      const bh = 52;
      drawWoodPanel(ctx, (VIEW.width - bw) / 2, 104, bw, bh, 10, true);
      ctx.font = `700 22px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.hudAmberSoft;
      ctx.fillText(dnState.bannerText, VIEW.width / 2, 130);
      ctx.restore();
    }
  }

  function drawModalPanel(title, subtitle, lines, prompt) {
    ctx.fillStyle = 'rgba(8, 10, 9, 0.58)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    const w = 590;
    const h = 158 + lines.length * 32 + 78;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    drawWoodPanel(ctx, x, y, w, h, 14, true);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 46px ${FONT}`;
    ctx.fillStyle = PALETTE.hudAmberSoft;
    ctx.fillText(title, VIEW.width / 2, y + 62);

    ctx.font = `600 16px ${UI_FONT}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(subtitle, VIEW.width / 2, y + 102);

    ctx.font = `500 18px ${UI_FONT}`;
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillStyle = i === lines.length - 1 ? PALETTE.hudAmberSoft : PALETTE.hudText;
      ctx.fillText(lines[i], VIEW.width / 2, y + 148 + i * 32);
    }

    ctx.font = `700 20px ${UI_FONT}`;
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.fillText(prompt, VIEW.width / 2, y + h - 42);
  }

  function draw(world, player, creatures, dayNight, crafting, mouseWorld, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    const wState = world.state;
    const pState = player.state;
    const dnState = dayNight.state;
    const cam = wState.camera;

    drawGround(wState, dnState);

    // Depth-sorted entities inside viewport
    const drawList = [];
    for (let i = 0; i < wState.nodes.length; i += 1) {
      const n = wState.nodes[i];
      if (n.x < cam.x - 80 || n.x > cam.x + VIEW.width + 80) continue;
      if (n.y < cam.y - 80 || n.y > cam.y + VIEW.height + 80) continue;
      drawList.push({ y: n.y, kind: 'node', obj: n });
    }
    for (let i = 0; i < wState.structures.length; i += 1) {
      const s = wState.structures[i];
      drawList.push({ y: s.y, kind: 'struct', obj: s });
    }
    for (let i = 0; i < wState.drops.length; i += 1) {
      const d = wState.drops[i];
      drawList.push({ y: d.y - 4, kind: 'drop', obj: d });
    }
    for (let i = 0; i < creatures.state.wolves.length; i += 1) {
      const w = creatures.state.wolves[i];
      drawList.push({ y: w.y, kind: 'wolf', obj: w });
    }
    if (pState.alive) {
      drawList.push({ y: pState.y, kind: 'player', obj: pState });
    }

    drawList.sort((a, b) => a.y - b.y);

    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    for (let i = 0; i < drawList.length; i += 1) {
      const item = drawList[i];
      if (item.kind === 'node') {
        const n = item.obj;
        if (n.kind === NODE_TREE) drawTree(n, wState.clock);
        else if (n.kind === NODE_ROCK) drawRock(n, wState.clock);
        else if (n.kind === NODE_BUSH) drawBush(n, wState.clock);
        else if (n.kind === NODE_GRASS) drawGrass(n, wState.clock);
      } else if (item.kind === 'struct') {
        const s = item.obj;
        if (s.kind === 'campfire') drawCampfire(s, wState.clock, dnState.rainIntensity);
        else if (s.kind === 'wall') drawWall(s);
        else if (s.kind === 'torch') drawTorch(s, wState.clock, dnState.rainIntensity);
      } else if (item.kind === 'drop') {
        drawDrop(item.obj, wState.clock);
      } else if (item.kind === 'wolf') {
        drawWolf(item.obj);
      } else if (item.kind === 'player') {
        drawPlayer(item.obj, wState.clock);
      }
    }
    ctx.restore();

    if (screen === SCREEN_PLAY && crafting.state.selectedIndex >= 0 && mouseWorld) {
      const ghost = crafting.getGhost(world, pState, mouseWorld);
      drawGhost(ghost, pState, cam);
    }

    const lights = world.getLightSources(pState, dayNight.lightScale());
    drawLighting(wState, pState, dnState, lights, creatures.state.wolves);
    drawEffects(wState);

    const currentScore = player.score(dnState.day);
    if (screen === SCREEN_TITLE) {
      drawModalPanel(
        'EMBERFALL',
        'Gather by day. Hold the fire by night.',
        [
          'WASD / Arrows to move · Mouse aim · Click or E to gather & fight',
          'F to eat berries or cook meat near a campfire',
          '1-4 or click cards to build Campfire, Wall, Torch, Stone Axe',
          best > 0 ? `Best Score: ${best}` : 'Survive the gloamhounds until dawn',
        ],
        'Press Space or Click to Begin',
      );
      return;
    }

    drawHud(player, dnState, crafting.state, currentScore);

    if (screen === SCREEN_PAUSED) {
      drawModalPanel(
        'PAUSED',
        'The embers wait in the valley.',
        [`Day ${dnState.day} · Score ${currentScore}`, 'Press P or Esc to continue'],
        'Resume Survival',
      );
    } else if (screen === SCREEN_OVER) {
      const dPts = dnState.day * SCORE_CFG.perDay;
      const kPts = pState.kills * SCORE_CFG.perKill;
      const bPts = pState.builds * SCORE_CFG.perBuild;
      drawModalPanel(
        'THE FIRE FADES',
        'The valley claimed another wanderer.',
        [
          `Days Survived: ${dnState.day} × ${SCORE_CFG.perDay} = ${dPts}`,
          `Gloamhounds Slain: ${pState.kills} × ${SCORE_CFG.perKill} = ${kPts}`,
          `Structures Built: ${pState.builds} × ${SCORE_CFG.perBuild} = ${bPts}`,
          `Total Score: ${currentScore}   ·   Best: ${best}`,
        ],
        'Press Space or Click to Play Again',
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
