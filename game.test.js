import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIZE, MOVES, createGame, extendPath, findLoops, clearSet, applyMove, hasMove, shuffleIfStuck,
} from './game.js';

const cell = (r, c) => ({ r, c });

function gridOf(fill) {
  return Array.from({ length: SIZE }, (_, r) =>
    Array.from({ length: SIZE }, (_, c) => fill(r, c)));
}

test('createGame fills grid and sets moves', () => {
  const g = createGame();
  assert.equal(g.moves, MOVES);
  assert.ok(g.grid.every((row) => row.length === SIZE && row.every((v) => v >= 0 && v < 5)));
});

test('extendPath: adjacent same color only', () => {
  const grid = gridOf((r, c) => (c === 0 ? 1 : 2));
  let path = extendPath(grid, [], cell(0, 0));
  assert.equal(path.length, 1);
  path = extendPath(grid, path, cell(1, 0));
  assert.equal(path.length, 2);
  assert.equal(extendPath(grid, path, cell(1, 1)), path, 'different color rejected');
  assert.equal(extendPath(grid, path, cell(3, 0)), path, 'non-adjacent rejected');
});

test('extendPath: backtrack removes last step', () => {
  const grid = gridOf(() => 1);
  let path = [cell(0, 0), cell(0, 1), cell(0, 2)];
  path = extendPath(grid, path, cell(0, 1));
  assert.deepEqual(path, [cell(0, 0), cell(0, 1)]);
});

test('findLoops detects a square', () => {
  const path = [cell(0, 0), cell(0, 1), cell(1, 1), cell(1, 0), cell(0, 0)];
  const loops = findLoops(path);
  assert.equal(loops.length, 1);
  assert.equal(loops[0].length, 4);
  assert.deepEqual(findLoops(path.slice(0, 4)), []);
});

test('clearSet without loop is just the path', () => {
  const grid = gridOf(() => 1);
  const set = clearSet(grid, [cell(0, 0), cell(0, 1)]);
  assert.equal(set.length, 2);
});

test('loop clears all of that color and enclosed dots', () => {
  // Ring of color 0 around (2,2) with color 3; one stray color 0 elsewhere.
  const grid = gridOf(() => 4);
  const ring = [
    cell(1, 1), cell(1, 2), cell(1, 3), cell(2, 3),
    cell(3, 3), cell(3, 2), cell(3, 1), cell(2, 1), cell(1, 1),
  ];
  ring.forEach(({ r, c }) => { grid[r][c] = 0; });
  grid[2][2] = 3;
  grid[5][5] = 0;
  const set = clearSet(grid, ring);
  const keys = new Set(set.map((p) => `${p.r},${p.c}`));
  assert.ok(keys.has('2,2'), 'enclosed dot cleared');
  assert.ok(keys.has('5,5'), 'same color elsewhere cleared');
  assert.equal(keys.size, 8 + 1 + 1);
  assert.ok(!keys.has('0,0'), 'other colors untouched');
});

test('applyMove: gravity, refill, score, moves', () => {
  const game = createGame(() => 0.99); // refill color 4
  game.grid = gridOf((r) => (r === 5 ? 0 : 1));
  const result = applyMove(game, [cell(5, 0), cell(5, 1)]);
  assert.equal(result.gained, 2);
  assert.equal(game.score, 2);
  assert.equal(game.moves, MOVES - 1);
  assert.ok(game.grid.flat().every((v) => v !== null));
  assert.equal(game.grid[5][0], 1, 'dot above fell down');
  assert.equal(game.grid[0][0], 4, 'new dot spawned on top');
  assert.ok(result.falls.some((f) => f.c === 0 && f.fromR < 0));
});

test('applyMove: loop scores double', () => {
  const game = createGame(() => 0.99);
  game.grid = gridOf(() => 4);
  const square = [cell(0, 0), cell(0, 1), cell(1, 1), cell(1, 0), cell(0, 0)];
  square.forEach(({ r, c }) => { game.grid[r][c] = 0; });
  const result = applyMove(game, square);
  assert.ok(result.loop);
  assert.equal(result.gained, 4 * 2);
});

test('applyMove ignores single dot and finished game', () => {
  const game = createGame();
  assert.equal(applyMove(game, [cell(0, 0)]), null);
  game.moves = 0;
  assert.equal(applyMove(game, [cell(0, 0), cell(0, 1)]), null);
});

test('applyMove: long path earns bonus', () => {
  const game = createGame(() => 0.99);
  game.grid = gridOf((r) => (r === 0 ? 0 : 1));
  const row = [0, 1, 2, 3, 4].map((c) => cell(0, c));
  const result = applyMove(game, row);
  assert.equal(result.bonus, 2);
  assert.equal(result.gained, 5 + 2);
  const six = [0, 1, 2, 3, 4, 5].map((c) => cell(1, c));
  game.grid = gridOf((r) => (r === 1 ? 0 : 1));
  assert.equal(applyMove(game, six).bonus, 4);
});

test('createGame accepts unlimited moves', () => {
  const game = createGame(() => 0.5, Infinity);
  game.grid = gridOf(() => 1);
  applyMove(game, [cell(0, 0), cell(0, 1)]);
  assert.equal(game.moves, Infinity);
});

test('hasMove and shuffleIfStuck', () => {
  // No two neighbours share a color.
  const stuck = () => gridOf((r, c) => (r * 2 + c) % 5);
  assert.equal(hasMove(stuck()), false);
  assert.equal(hasMove(gridOf(() => 1)), true);

  let seed = 1;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const game = createGame(rng);
  game.grid = stuck();
  const before = game.grid.flat().sort();
  assert.equal(shuffleIfStuck(game), true);
  assert.ok(hasMove(game.grid));
  assert.deepEqual(game.grid.flat().sort(), before, 'same dots, new places');
  assert.equal(shuffleIfStuck(game), false);

  game.grid = stuck();
  game.rng = () => 0;
  shuffleIfStuck(game);
  assert.ok(hasMove(game.grid), 'even a useless rng cannot leave the board stuck');
});
