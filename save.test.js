import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE } from './game.js';
import { serializeSave, parseSave } from './save.js';

const MODES = ['moves', 'time', 'sprint', 'rush'];
const grid = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(1));
const state = (over = {}) => ({
  mode: 'moves', grid: grid(), score: 12, moves: 20,
  elapsedMs: 4500, extraMs: 0, nextBonusAt: 0, bonusGap: 0, ...over,
});

test('round trip keeps the state', () => {
  assert.deepEqual(parseSave(serializeSave(state()), MODES), state());
});

test('unlimited moves survive as Infinity', () => {
  const saved = parseSave(serializeSave(state({ mode: 'time', moves: Infinity })), MODES);
  assert.equal(saved.moves, Infinity);
});

test('rejects garbage, wrong version, unknown mode and bad grids', () => {
  assert.equal(parseSave(null, MODES), null);
  assert.equal(parseSave('not json', MODES), null);
  assert.equal(parseSave(JSON.stringify({ ...JSON.parse(serializeSave(state())), v: 99 }), MODES), null);
  assert.equal(parseSave(serializeSave(state({ mode: 'nope' })), MODES), null);
  assert.equal(parseSave(serializeSave(state({ grid: [[1]] })), MODES), null);
  const badColor = grid();
  badColor[0][0] = 9;
  assert.equal(parseSave(serializeSave(state({ grid: badColor })), MODES), null);
  assert.equal(parseSave(serializeSave(state({ score: -1 })), MODES), null);
  assert.equal(parseSave(serializeSave(state({ moves: 0 })), MODES), null);
});
