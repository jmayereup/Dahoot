const SFX_MUTED_KEY = 'dahoot_sfx_muted';

const PENTATONIC_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

let audioCtx = null;
const muteListeners = new Set();

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      audioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSfxMuted() {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SFX_MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSfxMuted(muted) {
  const next = Boolean(muted);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SFX_MUTED_KEY, next ? 'true' : 'false');
    } catch {
      // Ignore storage failures in restricted modes
    }
  }
  muteListeners.forEach((listener) => {
    try {
      listener(next);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function toggleSfxMuted() {
  const next = !isSfxMuted();
  setSfxMuted(next);
  return next;
}

export function subscribeSfxMuted(listener) {
  muteListeners.add(listener);
  return () => {
    muteListeners.delete(listener);
  };
}

export function duckBackgroundMusic(durationMs = 1000) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('dahoot:duck-music', { detail: { durationMs } }));
  } catch {
    // Ignore CustomEvent failures
  }
}

export function startBackgroundMusicDuck(maxDurationMs = 15000) {
  duckBackgroundMusic(maxDurationMs);
}

export function endBackgroundMusicDuck() {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('dahoot:unduck-music'));
  } catch {
    // Ignore CustomEvent failures
  }
}

function playTone({
  freq,
  endFreq = null,
  type = 'sine',
  duration = 0.14,
  gain = 0.14,
  delay = 0
}) {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Ignore Web Audio scheduling errors
  }
}

export function playCorrect(streak = 1) {
  if (isSfxMuted()) return;
  const idx = Math.max(0, Math.min(PENTATONIC_SCALE.length - 1, (streak || 1) - 1));
  const baseFreq = PENTATONIC_SCALE[idx];

  // Warm marimba fundamental + soft triangle overtone
  playTone({ freq: baseFreq, type: 'sine', duration: 0.24, gain: 0.17 });
  playTone({ freq: baseFreq * 2, type: 'triangle', duration: 0.14, gain: 0.05 });

  // Extra sparkle fifth/octave shimmer for streaks >= 3
  if (streak >= 3) {
    playTone({ freq: baseFreq * 1.5, type: 'sine', duration: 0.22, gain: 0.09, delay: 0.07 });
  }
}

export function playWrong() {
  if (isSfxMuted()) return;
  // Gentle descending two-note woodblock cue
  playTone({ freq: 240, endFreq: 215, type: 'triangle', duration: 0.12, gain: 0.14 });
  playTone({ freq: 185, endFreq: 160, type: 'triangle', duration: 0.18, gain: 0.13, delay: 0.09 });
}

export function playTap() {
  playTone({ freq: 420, endFreq: 360, type: 'sine', duration: 0.045, gain: 0.09 });
}

export function playChipPlace() {
  playTone({ freq: 360, endFreq: 520, type: 'sine', duration: 0.065, gain: 0.11 });
}

export function playChipRemove() {
  playTone({ freq: 480, endFreq: 320, type: 'sine', duration: 0.065, gain: 0.1 });
}

export function playFlip() {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const duration = 0.09;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2200, ctx.currentTime + duration);
    filter.Q.value = 1.4;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, ctx.currentTime);
    env.gain.linearRampToValueAtTime(0.11, ctx.currentTime + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);

    noise.start();
    noise.stop(ctx.currentTime + duration + 0.01);
  } catch {
    // Ignore Web Audio noise errors
  }
}

export function playHint() {
  playTone({ freq: 880, endFreq: 1174.66, type: 'sine', duration: 0.08, gain: 0.11 });
}

export function playCardSwipe() {
  playTone({ freq: 340, endFreq: 540, type: 'triangle', duration: 0.075, gain: 0.1 });
}

export function playRoundComplete() {
  if (isSfxMuted()) return;
  const notes = [523.25, 659.25, 783.99];
  notes.forEach((freq, i) => {
    playTone({ freq, type: 'sine', duration: 0.25, gain: 0.14, delay: i * 0.085 });
  });
}

export function playTimerTick(isUrgent = false) {
  playTone({
    freq: isUrgent ? 880 : 620,
    type: 'sine',
    duration: 0.05,
    gain: isUrgent ? 0.11 : 0.06
  });
}

export function playVictory() {
  if (isSfxMuted()) return;
  duckBackgroundMusic(1400);
  const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
  notes.forEach((freq, i) => {
    playTone({
      freq,
      type: i === notes.length - 1 ? 'triangle' : 'sine',
      duration: i === notes.length - 1 ? 0.45 : 0.22,
      gain: 0.15,
      delay: i * 0.08
    });
  });
}
