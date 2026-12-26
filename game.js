// Pure game logic. No DOM access, so it runs in the browser and in node tests.

export const SIZE = 6;
export const COLOR_COUNT = 5;
export const MOVES = 30;
export const LOOP_MULTIPLIER = 2;
// Paths of this many distinct dots or more earn LONG_PATH_BONUS per extra dot.
export const LONG_PATH_FROM = 5;
export const LONG_PATH_BONUS = 2;

// `moves` may be Infinity for modes that end on a timer or a score goal instead.
export function createGame(rng = Math.random, moves = MOVES) {
  const grid = [];
  for (let r = 0; r < SIZE; r++) {
    grid.push(Array.from({ length: SIZE }, () => randomColor(rng)));
  }
  const game = { grid, score: 0, moves, rng };
  shuffleIfStuck(game);
  return game;
}

// True when at least two neighbouring dots share a color.
export function hasMove(grid) {
  return grid.some((row, r) => row.some((color, c) =>
    (c + 1 < SIZE && row[c + 1] === color) || (r + 1 < SIZE && grid[r + 1][c] === color)));
}

// Rearranges the dots when no move is possible. Returns true if it did.
export function shuffleIfStuck(game) {
  const { grid, rng } = game;
  if (hasMove(grid)) return false;
  const colors = grid.flat();
  for (let attempt = 0; attempt < 20 && !hasMove(grid); attempt++) {
    for (let i = colors.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [colors[i], colors[j]] = [colors[j], colors[i]];
    }
    colors.forEach((color, i) => { grid[Math.floor(i / SIZE)][i % SIZE] = color; });
  }
  // Last resort, so the board can never stay stuck.
  if (!hasMove(grid)) grid[0][1] = grid[0][0];
  return true;
}

function randomColor(rng) {
  return Math.floor(rng() * COLOR_COUNT);
}

const same = (a, b) => a.r === b.r && a.c === b.c;
const isAdjacent = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;

// Returns the path after trying to step onto `cell`. Returns the same array
// when the step is not allowed.
//  - stepping back onto the previous cell undoes the last step
//  - stepping onto an earlier path cell closes a loop (allowed)
export function extendPath(grid, path, cell) {
  if (path.length === 0) return [cell];
  const last = path[path.length - 1];
  if (same(last, cell)) return path;
  if (!isAdjacent(last, cell)) return path;
  if (grid[cell.r][cell.c] !== grid[last.r][last.c]) return path;
  if (path.length >= 2 && same(path[path.length - 2], cell)) {
    return path.slice(0, -1);
  }
  return [...path, cell];
}

// Every closed cycle in the path, as arrays of cells (the repeated cell is
// not included twice).
export function findLoops(path) {
  const loops = [];
  const firstSeen = new Map();
  path.forEach((cell, j) => {
    const key = cell.r * SIZE + cell.c;
    if (firstSeen.has(key)) {
      loops.push(path.slice(firstSeen.get(key), j));
    } else {
      firstSeen.set(key, j);
    }
  });
  return loops;
}

function insidePolygon(point, polygon) {
  // Ray casting on cell centers: x = column, y = row.
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.r > point.r !== b.r > point.r &&
        point.c < ((b.c - a.c) * (point.r - a.r)) / (b.r - a.r) + a.c) {
      inside = !inside;
    }
  }
  return inside;
}

// Cells that disappear when `path` is released.
export function clearSet(grid, path) {
  const loops = findLoops(path);
  const keys = new Set();
  if (loops.length === 0) {
    path.forEach((p) => keys.add(p.r * SIZE + p.c));
  } else {
    const color = grid[path[0].r][path[0].c];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (grid[r][c] === color) keys.add(r * SIZE + c);
      }
    }
    for (const loop of loops) {
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (insidePolygon({ r, c }, loop)) keys.add(r * SIZE + c);
        }
      }
    }
  }
  return [...keys].map((k) => ({ r: Math.floor(k / SIZE), c: k % SIZE }));
}

// Commits a path. Mutates `game`. Returns what the renderer needs to animate:
//  cleared: cells removed, length: distinct dots in the path, gained: points (incl. long-path bonus), loop: boolean,
//  falls: [{ c, fromR, toR, color }] (fromR < 0 for newly spawned dots)
export function applyMove(game, path) {
  if (path.length < 2 || game.moves <= 0) return null;
  const { grid, rng } = game;
  const loop = findLoops(path).length > 0;
  const cleared = clearSet(grid, path);
  const uniqueInPath = new Set(path.map((p) => p.r * SIZE + p.c)).size;
  const bonus = uniqueInPath >= LONG_PATH_FROM ? (uniqueInPath - LONG_PATH_FROM + 1) * LONG_PATH_BONUS : 0;
  const gained = cleared.length * (loop ? LOOP_MULTIPLIER : 1) + bonus;

  for (const { r, c } of cleared) grid[r][c] = null;

  const falls = [];
  for (let c = 0; c < SIZE; c++) {
    const survivors = [];
    for (let r = SIZE - 1; r >= 0; r--) {
      if (grid[r][c] !== null) survivors.push({ fromR: r, color: grid[r][c] });
    }
    const missing = SIZE - survivors.length;
    for (let i = 0; i < missing; i++) {
      survivors.push({ fromR: -1 - i, color: randomColor(rng) });
    }
    survivors.forEach((s, i) => {
      const toR = SIZE - 1 - i;
      grid[toR][c] = s.color;
      if (s.fromR !== toR) falls.push({ c, fromR: s.fromR, toR, color: s.color });
    });
  }

  game.score += gained;
  game.moves -= 1;
  return { cleared, length: uniqueInPath, gained, bonus, loop, falls };
}
