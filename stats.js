// Personal statistics: top results per mode, longest path and biggest single move.
// Pure functions: storage itself is handled in main.js.

export const TOP_COUNT = 5;

export function emptyStats() {
  return { top: {}, longestPath: 0, biggestGain: 0 };
}

// Returns the stored statistics, falling back to empty values for anything invalid.
export function parseStats(text) {
  const stats = emptyStats();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return stats;
  }
  if (!data) return stats;
  for (const [mode, list] of Object.entries(data.top ?? {})) {
    if (Array.isArray(list)) stats.top[mode] = list.filter((v) => Number.isFinite(v) && v > 0);
  }
  if (Number.isFinite(data.longestPath)) stats.longestPath = data.longestPath;
  if (Number.isFinite(data.biggestGain)) stats.biggestGain = data.biggestGain;
  return stats;
}

export function recordMove(stats, { length, gained }) {
  return {
    ...stats,
    longestPath: Math.max(stats.longestPath, length),
    biggestGain: Math.max(stats.biggestGain, gained),
  };
}

// `lowerIsBetter` is for timed results. `previousBest` seeds an empty list with
// a record set before statistics existed.
export function recordResult(stats, mode, value, { lowerIsBetter = false, previousBest = 0 } = {}) {
  const list = [...(stats.top[mode] ?? [])];
  if (list.length === 0 && previousBest > 0) list.push(previousBest);
  if (value > 0) list.push(value);
  list.sort((a, b) => (lowerIsBetter ? a - b : b - a));
  return { ...stats, top: { ...stats.top, [mode]: list.slice(0, TOP_COUNT) } };
}
