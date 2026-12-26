import { createGame, extendPath, applyMove } from './game.js';
import { createRenderer } from './render.js';

const BEST_KEY = 'dots.best';

const canvas = document.getElementById('canvas');
const scoreEl = document.getElementById('score');
const movesEl = document.getElementById('moves');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const finalScoreEl = document.getElementById('final-score');
const newBestEl = document.getElementById('new-best');
const restartBtn = document.getElementById('restart');

const renderer = createRenderer(canvas);

let game;
let path = [];
let busy = false;
let best = loadBest();

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage may be blocked (private mode); best score is then session-only.
  }
}

function updateHud() {
  scoreEl.textContent = game.score;
  movesEl.textContent = game.moves;
  bestEl.textContent = best;
}

function startGame() {
  game = createGame();
  path = [];
  busy = false;
  renderer.setPath(path);
  renderer.sync(game.grid);
  overlay.hidden = true;
  updateHud();
}

function endGame() {
  const isNewBest = game.score > best;
  if (isNewBest) {
    best = game.score;
    saveBest(best);
  }
  updateHud();
  finalScoreEl.textContent = game.score;
  newBestEl.hidden = !isNewBest;
  overlay.hidden = false;
}

async function commit() {
  const result = applyMove(game, path);
  path = [];
  renderer.setPath(path);
  if (!result) return;

  busy = true;
  if (navigator.vibrate) navigator.vibrate(10);
  const last = result.cleared[result.cleared.length - 1];
  renderer.floatText(`+${result.gained}`, last.r, last.c);
  updateHud();
  await renderer.pop(result.cleared);
  await renderer.fall(result.falls, game.grid);
  busy = false;
  if (game.moves <= 0) endGame();
}

function onMove(e) {
  if (busy || path.length === 0) return;
  const cell = renderer.cellAt(e.clientX, e.clientY);
  if (!cell) return;
  const next = extendPath(game.grid, path, cell);
  if (next !== path) {
    path = next;
    renderer.setPath(path);
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (busy || game.moves <= 0) return;
  const cell = renderer.cellAt(e.clientX, e.clientY);
  if (!cell) return;
  canvas.setPointerCapture(e.pointerId);
  path = [cell];
  renderer.setPath(path);
});

canvas.addEventListener('pointermove', onMove);

canvas.addEventListener('pointerup', () => {
  if (path.length === 0) return;
  if (path.length < 2) {
    path = [];
    renderer.setPath(path);
    return;
  }
  commit();
});

canvas.addEventListener('pointercancel', () => {
  path = [];
  renderer.setPath(path);
});

restartBtn.addEventListener('click', startGame);

startGame();
