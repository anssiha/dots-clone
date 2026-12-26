import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyStats, parseStats, recordMove, recordResult } from './stats.js';

test('keeps the five best results in order', () => {
  let stats = emptyStats();
  for (const v of [10, 50, 30, 20, 60, 40]) stats = recordResult(stats, 'moves', v);
  assert.deepEqual(stats.top.moves, [60, 50, 40, 30, 20]);
});

test('timed results sort lowest first and zero is ignored', () => {
  let stats = recordResult(emptyStats(), 'sprint', 9000, { lowerIsBetter: true });
  stats = recordResult(stats, 'sprint', 7000, { lowerIsBetter: true });
  stats = recordResult(stats, 'sprint', 0, { lowerIsBetter: true });
  assert.deepEqual(stats.top.sprint, [7000, 9000]);
});

test('an old record seeds an empty list once', () => {
  let stats = recordResult(emptyStats(), 'moves', 10, { previousBest: 99 });
  stats = recordResult(stats, 'moves', 20, { previousBest: 99 });
  assert.deepEqual(stats.top.moves, [99, 20, 10]);
});

test('tracks longest path and biggest move', () => {
  let stats = recordMove(emptyStats(), { length: 6, gained: 10 });
  stats = recordMove(stats, { length: 3, gained: 30 });
  assert.equal(stats.longestPath, 6);
  assert.equal(stats.biggestGain, 30);
});

test('parseStats survives missing or broken data', () => {
  assert.deepEqual(parseStats(null), emptyStats());
  assert.deepEqual(parseStats('nope'), emptyStats());
  assert.deepEqual(parseStats('{"top":{"moves":[5,"x",-1]}}').top.moves, [5]);
});
