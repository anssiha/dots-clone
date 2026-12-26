// Serialization of an unfinished game, so it survives the page being closed.
// Pure functions: storage itself is handled in main.js.

import { SIZE, COLOR_COUNT } from './game.js';

export const SAVE_VERSION = 2;

const isCount = (n) => Number.isInteger(n) && n >= 0;

export function serializeSave(state) {
  return JSON.stringify({
    v: SAVE_VERSION,
    ...state,
    // JSON has no Infinity; modes without a move limit are stored as null.
    moves: Number.isFinite(state.moves) ? state.moves : null,
  });
}

// Returns the saved state, or null when the text is missing, from another
// version, or does not describe a valid game.
export function parseSave(text, modeIds) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || data.v !== SAVE_VERSION || !modeIds.includes(data.mode)) return null;

  const gridOk = Array.isArray(data.grid) && data.grid.length === SIZE &&
    data.grid.every((row) => Array.isArray(row) && row.length === SIZE &&
      row.every((v) => Number.isInteger(v) && v >= 0 && v < COLOR_COUNT));
  const movesOk = data.moves === null || (Number.isInteger(data.moves) && data.moves > 0);
  const numbersOk = isCount(data.score) && isCount(data.nextBonusAt) && isCount(data.bonusGap) &&
    Number.isFinite(data.elapsedMs) && data.elapsedMs >= 0 &&
    Number.isFinite(data.extraMs) && data.extraMs >= 0;
  if (!gridOk || !movesOk || !numbersOk) return null;

  return {
    mode: data.mode,
    grid: data.grid,
    score: data.score,
    moves: data.moves === null ? Infinity : data.moves,
    elapsedMs: data.elapsedMs,
    extraMs: data.extraMs,
    nextBonusAt: data.nextBonusAt,
    bonusGap: data.bonusGap,
  };
}
