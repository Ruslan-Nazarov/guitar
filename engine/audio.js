let ctx = null;
let masterGain = null;
let analyser = null;

export function ensureAudio() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  if (!ctx) {
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.65;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.8;
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function getAudioAnalyser() {
  ensureAudio();
  return analyser;
}

export function getAudioTime() {
  const c = ensureAudio();
  return c ? c.currentTime : 0;
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToNoteName(midi) {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

/**
 * Karplus-Strong plucked string synthesis.
 */
export function playPluck(freq, duration = 1.6, when = 0, gainLevel = 0.42) {
  const c = ensureAudio();
  if (!c || !masterGain) return;

  const startTime = when > 0 ? when : c.currentTime;
  const sampleRate = c.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const period = Math.max(2, Math.round(sampleRate / freq));
  const buffer = c.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  const ring = new Float32Array(period);
  for (let i = 0; i < period; i++) {
    ring[i] = Math.random() * 2 - 1;
  }

  // Low-pass damping factor tuned for warm nylon/acoustic decay
  const damping = 0.994;
  let ptr = 0;
  for (let i = 0; i < length; i++) {
    const nextPtr = (ptr + 1) % period;
    const sample = damping * 0.5 * (ring[ptr] + ring[nextPtr]);
    ring[ptr] = sample;
    data[i] = sample;
    ptr = nextPtr;
  }

  const src = c.createBufferSource();
  src.buffer = buffer;

  const g = c.createGain();
  g.gain.setValueAtTime(gainLevel, startTime);
  g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  src.connect(g);
  g.connect(masterGain);
  src.start(startTime);
  src.stop(startTime + duration + 0.02);
}

export function playHarmonics(baseFreq, weights, duration = 1.2) {
  const c = ensureAudio();
  if (!c || !masterGain) return;

  const now = c.currentTime;
  const sumWeights = weights.reduce((a, b) => a + Math.abs(b), 0) || 1;
  const env = c.createGain();
  env.gain.setValueAtTime(0.001, now);
  env.gain.linearRampToValueAtTime(0.45 / Math.max(1, Math.sqrt(sumWeights)), now + 0.02);
  env.gain.exponentialRampToValueAtTime(0.001, now + duration);
  env.connect(masterGain);

  weights.forEach((w, idx) => {
    if (w <= 0.005) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * (idx + 1), now);
    g.gain.setValueAtTime(w, now);
    osc.connect(g);
    g.connect(env);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  });
}

export function playTone(freq, duration = 0.9, type = 'sine', when = 0, level = 0.25) {
  const c = ensureAudio();
  if (!c || !masterGain) return;

  const start = when > 0 ? when : c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  g.gain.setValueAtTime(0.001, start);
  g.gain.linearRampToValueAtTime(level, start + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, start + duration);

  osc.connect(g);
  g.connect(masterGain);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playClick(accent = false, when = 0, subdivision = false) {
  const c = ensureAudio();
  if (!c || !masterGain) return;

  const start = when > 0 ? when : c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(accent ? 1320 : subdivision ? 660 : 880, start);
  osc.frequency.exponentialRampToValueAtTime(accent ? 520 : 340, start + 0.035);

  const level = accent ? 0.5 : subdivision ? 0.18 : 0.32;
  g.gain.setValueAtTime(level, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + 0.045);

  osc.connect(g);
  g.connect(masterGain);
  osc.start(start);
  osc.stop(start + 0.05);
}
