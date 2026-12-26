// Small Web Audio synth, so the game needs no sound files.

const MUTE_KEY = 'dots.muted';

// C major pentatonic, so any climb up a path sounds pleasant.
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

let ctx = null;
let muted = loadMuted();

function loadMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

// Browsers only allow audio after a user gesture, so call this from one.
export function unlockAudio() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // Storage may be blocked; the setting is then session-only.
  }
}

function tone(freq, { start = 0, duration = 0.15, type = 'sine', volume = 0.15 } = {}) {
  if (muted || !ctx) return;
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

// Pitch climbs with each dot added to the path.
export function playSelect(pathLength) {
  tone(SCALE[Math.min(pathLength - 1, SCALE.length - 1)], { duration: 0.18 });
}

export function playBacktrack() {
  tone(180, { duration: 0.08, type: 'triangle', volume: 0.1 });
}

export function playPop(count) {
  const pops = Math.min(count, 6);
  for (let i = 0; i < pops; i++) {
    tone(500 + i * 90, { start: i * 0.035, duration: 0.09, type: 'triangle', volume: 0.12 });
  }
}

export function playLoop() {
  [0, 2, 4, 5, 7].forEach((step, i) => {
    tone(SCALE[step], { start: i * 0.07, duration: 0.3, volume: 0.13 });
  });
}

export function playGameOver() {
  [392, 330, 262].forEach((f, i) => {
    tone(f, { start: i * 0.18, duration: 0.35, type: 'triangle', volume: 0.14 });
  });
}
