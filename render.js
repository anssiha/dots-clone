import { SIZE, clearSet, findLoops } from './game.js';

export const PALETTE = ['#e4572e', '#3d7cff', '#f9c80e', '#5cc84a', '#b565d9'];

const POP_MS = 160;
const FALL_MS = 280;
const PULSE_MS = 260;
const FLASH_MS = 450;
// Keeps the outer dots away from the screen edge, where the system back/forward
// swipe gesture would otherwise steal the touch.
const EDGE_GUTTER = 24; // CSS px
const HIT_RADIUS = 0.4; // fraction of a cell, measured from the dot center

const easeOut = (t) => 1 - (1 - t) ** 3;

function tween(ms, step) {
  return new Promise((resolve) => {
    const start = performance.now();
    function frame(now) {
      const t = Math.min(1, (now - start) / ms);
      step(t);
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let sprites = []; // { r, c, color, s } with r possibly fractional
  let path = [];
  let grid = null;
  let floaters = []; // { x, y, text, age }
  let flashes = []; // { color, start } full-board color flash after a loop
  let cell = 0;
  let originX = 0;
  let originY = 0;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = Math.floor((Math.min(w, h) - 2 * EDGE_GUTTER) / SIZE);
    originX = (w - cell * SIZE) / 2;
    originY = (h - cell * SIZE) / 2;
  }

  const centerX = (c) => originX + (c + 0.5) * cell;
  const centerY = (r) => originY + (r + 0.5) * cell;

  function sync(newGrid) {
    grid = newGrid;
    sprites = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        sprites.push({ r, c, color: grid[r][c], s: 1 });
      }
    }
  }

  function setPath(p) {
    path = p;
  }

  // Maps a client-space point to the grid cell whose dot it is touching.
  function cellAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const c = Math.floor((x - originX) / cell);
    const r = Math.floor((y - originY) / cell);
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return null;
    const dx = x - centerX(c);
    const dy = y - centerY(r);
    if (Math.hypot(dx, dy) > cell * HIT_RADIUS) return null;
    return { r, c };
  }

  // For a loop, flash the board in the loop color and pulse the dots first.
  async function pop(cells, { loop = false, color = 0 } = {}) {
    const hit = sprites.filter((sp) => cells.some((p) => p.r === sp.r && p.c === sp.c));
    if (loop) {
      flashes.push({ color: PALETTE[color], start: performance.now() });
      await tween(PULSE_MS, (t) => {
        for (const sp of hit) sp.s = 1 + 0.35 * Math.sin(t * Math.PI);
      });
    }
    await tween(POP_MS, (t) => {
      for (const sp of hit) sp.s = 1 - easeOut(t);
    });
    sprites = sprites.filter((sp) => !hit.includes(sp));
  }

  // `falls` come from applyMove; `newGrid` is the post-move grid.
  async function fall(falls, newGrid) {
    sync(newGrid);
    const moving = [];
    for (const f of falls) {
      const sp = sprites.find((s) => s.r === f.toR && s.c === f.c);
      moving.push({ sp, from: f.fromR, to: f.toR });
      sp.r = f.fromR;
    }
    await tween(FALL_MS, (t) => {
      const e = easeOut(t);
      for (const m of moving) m.sp.r = m.from + (m.to - m.from) * e;
    });
  }

  function floatText(text, r, c) {
    floaters.push({ x: centerX(c), y: centerY(r), text, age: 0 });
  }

  function drawDot(x, y, color, scale) {
    if (scale <= 0) return;
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.26 * scale, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function draw() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);

    // Clip so spawning dots slide in from above the board edge.
    ctx.save();
    ctx.beginPath();
    ctx.rect(originX, originY, cell * SIZE, cell * SIZE);
    ctx.clip();

    // Ring the dots that a loop would also clear.
    if (grid && path.length > 1 && findLoops(path).length > 0) {
      ctx.lineWidth = Math.max(2, cell * 0.04);
      ctx.strokeStyle = PALETTE[grid[path[0].r][path[0].c]];
      for (const p of clearSet(grid, path)) {
        ctx.beginPath();
        ctx.arc(centerX(p.c), centerY(p.r), cell * 0.36, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    for (const sp of sprites) {
      drawDot(centerX(sp.c), centerY(sp.r), PALETTE[sp.color], sp.s);
    }

    if (grid && path.length > 0) {
      const color = PALETTE[grid[path[0].r][path[0].c]];
      ctx.strokeStyle = color;
      ctx.lineWidth = cell * 0.14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      path.forEach((p, i) => {
        if (i === 0) ctx.moveTo(centerX(p.c), centerY(p.r));
        else ctx.lineTo(centerX(p.c), centerY(p.r));
      });
      ctx.stroke();
      // Selected dots grow a little.
      for (const p of path) drawDot(centerX(p.c), centerY(p.r), color, 1.15);
    }

    const now = performance.now();
    flashes = flashes.filter((f) => now - f.start < FLASH_MS);
    for (const f of flashes) {
      ctx.globalAlpha = 0.35 * (1 - (now - f.start) / FLASH_MS);
      ctx.fillStyle = f.color;
      ctx.fillRect(originX, originY, cell * SIZE, cell * SIZE);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.font = `700 ${Math.round(cell * 0.4)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of floaters) {
      f.age += 1 / 60;
      ctx.globalAlpha = Math.max(0, 1 - f.age / 0.9);
      ctx.fillStyle = '#eceef5';
      ctx.fillText(f.text, f.x, f.y - f.age * cell * 0.8);
    }
    ctx.globalAlpha = 1;
    floaters = floaters.filter((f) => f.age < 0.9);
  }

  function loop() {
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(loop);

  return { resize, sync, setPath, cellAt, pop, fall, floatText };
}
