export const tuning = [
  { string: 6, name: 'ми', hz: 82.4069 },
  { string: 5, name: 'ля', hz: 110 },
  { string: 4, name: 'ре', hz: 146.8324 },
  { string: 3, name: 'соль', hz: 195.9977 },
  { string: 2, name: 'си', hz: 246.9417 },
  { string: 1, name: 'ми', hz: 329.6276 }
];

export function referenceHz(string, fret) {
  return tuning.find(item => item.string === string).hz * 2 ** (fret / 12);
}

export function centsBetween(hz, reference) {
  return 1200 * Math.log2(hz / reference);
}

// YIN-style difference and cumulative mean normalization on a decimated mono window.
export function measureSound(frame, sampleRate) {
  if (!frame.length || sampleRate < 8000) return { hz: null, level: null };
  const mean = frame.reduce((sum, sample) => sum + sample, 0) / frame.length;
  const rms = Math.sqrt(frame.reduce((sum, sample) => sum + (sample - mean) ** 2, 0) / frame.length);
  const level = rms > 0 ? 20 * Math.log10(rms) : null;
  if (rms < 0.004) return { hz: null, level };

  const stride = Math.max(1, Math.floor(sampleRate / 12000));
  const rate = sampleRate / stride;
  const samples = new Float32Array(Math.floor(frame.length / stride));
  for (let i = 0; i < samples.length; i++) {
    for (let j = 0; j < stride; j++) samples[i] += frame[i * stride + j] / stride;
  }
  const minLag = Math.floor(rate / 400);
  const maxLag = Math.ceil(rate / 70) + 1;
  const windowSize = Math.min(samples.length - maxLag, Math.floor(rate * 0.034));
  if (windowSize < 1.75 * maxLag) return { hz: null, level };

  const difference = new Float64Array(maxLag + 1);
  difference[0] = 1;
  let total = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < windowSize; i++) sum += (samples[i] - samples[i + lag]) ** 2;
    total += sum;
    difference[lag] = total ? sum * lag / total : 1;
  }
  for (let lag = minLag; lag < maxLag; lag++) {
    const left = difference[lag - 1];
    const center = difference[lag];
    const right = difference[lag + 1];
    if (center >= 0.15 || center > left || center >= right) continue;
    const curvature = left - 2 * center + right;
    const peak = curvature ? lag + (left - right) / (2 * curvature) : lag;
    const hz = rate / peak;
    if (hz >= 70 && hz <= 400) return { hz, level };
  }
  return { hz: null, level };
}
