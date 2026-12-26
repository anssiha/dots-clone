import { createGame, extendPath, applyMove, shuffleIfStuck, MOVES } from './game.js';
import { createRenderer } from './render.js';
import { registerServiceWorker } from './pwa.js';
import { serializeSave, parseSave } from './save.js';
import { parseStats, recordMove, recordResult } from './stats.js';
import {
  unlockAudio, isMuted, setMuted,
  playSelect, playBacktrack, playPop, playLoop, playGameOver,
} from './audio.js';

// moves:  fixed number of moves, highest score wins
// time:   fixed time, highest score wins
// sprint: reach a score as fast as possible, lowest time wins
// rush:   start with little time; reaching a score threshold and every loop
//         earns more, highest score wins. Each gap between thresholds is
//         `bonusGrowth` points longer than the last, so the game always ends.
const MODES = {
  moves: { name: 'Siirrot', bestKey: 'dots.best', moves: MOVES },
  time: { name: 'Aikapeli', bestKey: 'dots.best.time', durationMs: 60000 },
  sprint: { name: 'Pikamatka', bestKey: 'dots.best.sprint', target: 300 },
  rush: {
    name: 'Aikalisä',
    bestKey: 'dots.best.rush',
    startMs: 30000,
    bonusEvery: 50,
    bonusGrowth: 10,
    bonusMs: 10000,
    loopBonusMs: 3000,
  },
};

const HELP_SEEN_KEY = 'dots.help-seen';
const SAVE_KEY = 'dots.save';
const STATS_KEY = 'dots.stats';

const canvas = document.getElementById('canvas');
const scoreEl = document.getElementById('score');
const movesLabelEl = document.getElementById('moves-label');
const movesEl = document.getElementById('moves');
const bonusPopEl = document.getElementById('bonus-pop');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const resultTitleEl = document.getElementById('result-title');
const resultLabelEl = document.getElementById('result-label');
const finalScoreEl = document.getElementById('final-score');
const newBestEl = document.getElementById('new-best');
const restartBtn = document.getElementById('restart');
const toMenuBtn = document.getElementById('to-menu');
const menu = document.getElementById('menu');
const menuBtn = document.getElementById('menu-btn');
const menuCloseBtn = document.getElementById('menu-close');
const resetBtn = document.getElementById('reset');
const muteBtn = document.getElementById('mute');
const helpScreen = document.getElementById('help');
const helpBtn = document.getElementById('help-btn');
const helpCloseBtn = document.getElementById('help-close');
const shareBtn = document.getElementById('share');
const statsScreen = document.getElementById('stats');
const statsBody = document.getElementById('stats-body');
const statsBtn = document.getElementById('stats-btn');
const statsCloseBtn = document.getElementById('stats-close');
const updateBar = document.getElementById('update');
const updateBtn = document.getElementById('update-btn');

const renderer = createRenderer(canvas);

let modeId = 'moves';
let game;
let path = [];
let busy = false;
let over = false; // game has ended or is ending once animations finish
let startedAt = null; // set on the first touch, so thinking time is free
let pausedAt = null; // clock is frozen (app in background or game restored) until the next touch
let finishMs = null; // sprint: time at which the target was reached
let extraMs = 0; // rush: time earned so far
let nextBonusAt = 0; // rush: score that earns the next time bonus
let bonusGap = 0; // rush: points between the last threshold and nextBonusAt
let best = 0;
let shareText = ''; // result of the last finished game

const mode = () => MODES[modeId];

// Total time available in a timed mode, or null when the mode has no clock limit.
function timeLimitMs() {
  const m = mode();
  if (m.durationMs) return m.durationMs;
  if (m.startMs) return m.startMs + extraMs;
  return null;
}

function loadBest(key) {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Storage may be blocked (private mode); best score is then session-only.
  }
}

function elapsedMs() {
  if (startedAt === null) return 0;
  return finishMs ?? ((pausedAt ?? performance.now()) - startedAt);
}

function pauseClock() {
  if (startedAt !== null && !over && pausedAt === null) pausedAt = performance.now();
}

function resumeClock() {
  if (pausedAt === null) return;
  startedAt += performance.now() - pausedAt;
  pausedAt = null;
}

function saveGame() {
  if (startedAt === null || over) return;
  try {
    localStorage.setItem(SAVE_KEY, serializeSave({
      mode: modeId,
      grid: game.grid,
      score: game.score,
      moves: game.moves,
      elapsedMs: elapsedMs(),
      extraMs,
      nextBonusAt,
      bonusGap,
    }));
  } catch {
    // Storage may be blocked; the game is then simply not restorable.
  }
}

function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}

function loadSave() {
  try {
    return parseSave(localStorage.getItem(SAVE_KEY), Object.keys(MODES));
  } catch {
    return null;
  }
}

function loadStats() {
  try {
    return parseStats(localStorage.getItem(STATS_KEY));
  } catch {
    return parseStats(null);
  }
}

function saveStats(stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Storage may be blocked; statistics are then not kept.
  }
}

function formatTime(ms) {
  const tenths = Math.floor(ms / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths % 10}`;
}

function updateHud() {
  const m = mode();
  const goal = m.target ?? (m.startMs ? nextBonusAt : null);
  scoreEl.textContent = goal ? `${game.score}/${goal}` : game.score;
  const limit = timeLimitMs();
  const clockLabel = pausedAt !== null ? 'Tauko' : 'Aika';
  if (limit !== null) {
    movesLabelEl.textContent = clockLabel;
    movesEl.textContent = Math.max(0, Math.ceil((limit - elapsedMs()) / 1000));
  } else if (m.target) {
    movesLabelEl.textContent = clockLabel;
    movesEl.textContent = formatTime(elapsedMs());
  } else {
    movesLabelEl.textContent = 'Siirrot';
    movesEl.textContent = game.moves;
  }
  bestEl.textContent = m.target ? (best ? formatTime(best) : '–') : best;
}

function startGame(id = modeId) {
  modeId = id;
  game = createGame(Math.random, mode().moves ?? Infinity);
  path = [];
  busy = false;
  over = false;
  startedAt = null;
  pausedAt = null;
  finishMs = null;
  extraMs = 0;
  nextBonusAt = mode().bonusEvery ?? 0;
  bonusGap = nextBonusAt;
  bonusPopEl.textContent = '';
  clearSave();
  best = loadBest(mode().bestKey);
  renderer.setPath(path);
  renderer.sync(game.grid);
  overlay.hidden = true;
  menu.hidden = true;
  updateHud();
}

// Puts a saved game back on the board. The clock stays frozen until the first touch.
function restoreGame(saved) {
  startGame(saved.mode);
  game.grid = saved.grid;
  game.score = saved.score;
  game.moves = saved.moves;
  extraMs = saved.extraMs;
  nextBonusAt = saved.nextBonusAt;
  bonusGap = saved.bonusGap;
  startedAt = performance.now() - saved.elapsedMs;
  pausedAt = performance.now();
  shuffleIfStuck(game);
  renderer.sync(game.grid);
  updateHud();
}

function addElement(parent, tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}

function showStats() {
  const stats = loadStats();
  statsBody.replaceChildren();
  addElement(statsBody, 'p', `Pisin polku: ${stats.longestPath || '–'}`);
  addElement(statsBody, 'p', `Suurin siirto: ${stats.biggestGain || '–'}`);
  for (const [id, m] of Object.entries(MODES)) {
    addElement(statsBody, 'h2', m.name);
    let list = stats.top[id] ?? [];
    const oldBest = loadBest(m.bestKey);
    if (list.length === 0 && oldBest > 0) list = [oldBest];
    if (list.length === 0) {
      addElement(statsBody, 'p', 'Ei vielä tuloksia');
      continue;
    }
    const ol = addElement(statsBody, 'ol', '');
    for (const value of list) addElement(ol, 'li', m.target ? formatTime(value) : `${value} pistettä`);
  }
  statsScreen.hidden = false;
}

async function shareResult() {
  const url = location.origin + location.pathname;
  if (navigator.share) {
    try {
      await navigator.share({ text: shareText, url });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return; // the player closed the share sheet
    }
  }
  try {
    await navigator.clipboard.writeText(`${shareText} ${url}`);
    shareBtn.textContent = 'Kopioitu!';
  } catch {
    shareBtn.textContent = 'Jakaminen ei onnistunut';
  }
}

function updateMuteButton() {
  muteBtn.textContent = isMuted() ? '\u{1F507}' : '\u{1F50A}';
}

function endGame() {
  clearSave();
  playGameOver();
  const m = mode();
  const value = m.target ? finishMs : game.score;
  const isNewBest = m.target ? (best === 0 || value < best) : value > best;
  saveStats(recordResult(loadStats(), modeId, value, { lowerIsBetter: Boolean(m.target), previousBest: best }));
  shareText = m.target
    ? `Plink · ${m.name}: ${m.target} pistettä ajassa ${formatTime(value)}.`
    : `Plink · ${m.name}: ${value} pistettä.`;
  shareBtn.textContent = 'Jaa tulos';
  if (isNewBest) {
    best = value;
    saveBest(m.bestKey, best);
  }
  updateHud();
  resultTitleEl.textContent = m.target ? 'Valmis!' : 'Peli ohi';
  resultLabelEl.textContent = m.target ? 'Aika' : 'Pisteet';
  finalScoreEl.textContent = m.target ? formatTime(value) : value;
  newBestEl.hidden = !isNewBest;
  overlay.hidden = false;
}

// Rush mode: add time for loops and for each score threshold reached.
function awardTime(m, result) {
  let earned = result.loop ? m.loopBonusMs : 0;
  while (game.score >= nextBonusAt) {
    earned += m.bonusMs;
    bonusGap += m.bonusGrowth;
    nextBonusAt += bonusGap;
  }
  if (earned === 0) return;
  extraMs += earned;
  bonusPopEl.textContent = `+${earned / 1000} s`;
  bonusPopEl.classList.remove('show');
  void bonusPopEl.offsetWidth; // restart the CSS animation
  bonusPopEl.classList.add('show');
}

async function commit() {
  const color = path.length > 0 ? game.grid[path[0].r][path[0].c] : 0;
  const result = applyMove(game, path);
  path = [];
  renderer.setPath(path);
  if (!result) return;

  busy = true;
  const m = mode();
  if (m.target && game.score >= m.target) {
    finishMs = performance.now() - startedAt;
    over = true;
  }
  if (game.moves <= 0) over = true;
  if (m.startMs) awardTime(m, result);
  if (over) clearSave();
  else saveGame();
  saveStats(recordMove(loadStats(), result));

  if (navigator.vibrate) navigator.vibrate(10);
  const last = result.cleared[result.cleared.length - 1];
  renderer.floatText(`+${result.gained}`, last.r, last.c);
  if (result.loop) playLoop();
  else playPop(result.cleared.length);
  updateHud();
  await renderer.pop(result.cleared, { loop: result.loop, color });
  await renderer.fall(result.falls, game.grid);
  if (!over && shuffleIfStuck(game)) {
    renderer.sync(game.grid);
    renderer.floatText('Sekoitus', 2.5, 2.5);
    saveGame();
  }
  busy = false;
  if (over) endGame();
}

// Runs every 100 ms: refreshes the clock and ends a time game when it runs out.
function tick() {
  if (startedAt === null || over) return;
  updateHud();
  const limit = timeLimitMs();
  if (limit !== null && elapsedMs() >= limit) {
    over = true;
    clearSave();
    path = [];
    renderer.setPath(path);
    if (!busy) endGame();
  }
}

function onMove(e) {
  if (busy || over || path.length === 0) return;
  const cell = renderer.cellAt(e.clientX, e.clientY);
  if (!cell) return;
  const next = extendPath(game.grid, path, cell);
  if (next !== path) {
    if (next.length > path.length) playSelect(next.length);
    else playBacktrack();
    path = next;
    renderer.setPath(path);
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (busy || over) return;
  const cell = renderer.cellAt(e.clientX, e.clientY);
  if (!cell) return;
  unlockAudio();
  resumeClock();
  if (startedAt === null) startedAt = performance.now();
  canvas.setPointerCapture(e.pointerId);
  path = [cell];
  playSelect(1);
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

// Asks before throwing away a game that has been started and not finished.
function confirmDiscard() {
  if (startedAt === null || over) return true;
  return confirm('Aloitetaanko peli alusta? Nykyinen peli menetetään.');
}

restartBtn.addEventListener('click', () => startGame());

toMenuBtn.addEventListener('click', () => {
  menu.hidden = false;
});

resetBtn.addEventListener('click', () => {
  if (busy || !confirmDiscard()) return;
  startGame();
});

menuBtn.addEventListener('click', () => {
  menu.hidden = false;
});

menuCloseBtn.addEventListener('click', () => {
  menu.hidden = true;
});

for (const btn of document.querySelectorAll('.mode-btn')) {
  btn.addEventListener('click', () => {
    if (busy || !confirmDiscard()) return;
    startGame(btn.dataset.mode);
  });
}

muteBtn.addEventListener('click', () => {
  setMuted(!isMuted());
  unlockAudio();
  updateMuteButton();
});

shareBtn.addEventListener('click', shareResult);

statsBtn.addEventListener('click', showStats);

statsCloseBtn.addEventListener('click', () => {
  statsScreen.hidden = true;
});

helpBtn.addEventListener('click', () => {
  helpScreen.hidden = false;
});

helpCloseBtn.addEventListener('click', () => {
  helpScreen.hidden = true;
  try {
    localStorage.setItem(HELP_SEEN_KEY, '1');
  } catch {
    // Storage may be blocked; the help is then shown on every visit.
  }
});

function helpSeen() {
  try {
    return localStorage.getItem(HELP_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

// Leaving the app freezes the clock and saves the game; it restarts on the next touch.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  path = [];
  renderer.setPath(path);
  pauseClock();
  saveGame();
  updateHud();
});
window.addEventListener('pagehide', saveGame);

updateMuteButton();
const saved = loadSave();
if (saved) {
  restoreGame(saved);
} else {
  startGame();
  menu.hidden = false;
}
helpScreen.hidden = helpSeen();
setInterval(tick, 100);

registerServiceWorker((applyUpdate) => {
  updateBar.hidden = false;
  updateBtn.addEventListener('click', applyUpdate, { once: true });
});
