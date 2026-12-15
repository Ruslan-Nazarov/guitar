import {
  ensureAudio,
  getAudioAnalyser,
  getAudioTime,
  midiToFreq,
  midiToNoteName,
  playClick,
  playHarmonics,
  playPluck,
  playTone
} from './audio.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  return node;
}

function svgEl(tag, attrs = {}, text = '') {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  return node;
}

function createCard(container, title, subtitle) {
  const card = el('section', { class: 'model-card' });
  const header = el('div', { class: 'model-header' });
  const titleWrap = el('div');
  titleWrap.appendChild(el('div', { class: 'model-title' }, title));
  if (subtitle) titleWrap.appendChild(el('div', { class: 'model-subtitle' }, subtitle));
  header.appendChild(titleWrap);

  const body = el('div', { class: 'model-body' });
  const stage = el('div', { class: 'model-stage' });
  const controls = el('div', { class: 'model-controls' });
  const readout = el('div', { class: 'model-readout' });

  body.append(stage, controls, readout);
  card.append(header, body);
  container.replaceChildren(card);
  return { card, header, stage, controls, readout };
}

/* 1. FRETBOARD (Гриф) */
function mountFretboard(container, cfg = {}) {
  const tuning = cfg.tuning || [64, 59, 55, 50, 45, 40]; // 1st (E4) to 6th (E2)
  const frets = Math.min(15, Math.max(5, Number(cfg.frets || 12)));
  const highlights = new Set((cfg.highlights || []).map((p) => `${p[0]}:${p[1]}`));
  const title = cfg.title || 'Интерактивный гриф гитары';
  const subtitle = cfg.subtitle || 'Нажмите на любой лад или открытую струну, чтобы услышать звук';

  const { stage, controls, readout } = createCard(container, title, subtitle);
  const w = 720;
  const h = 220;
  const padL = 46;
  const padR = 18;
  const padT = 26;
  const padB = 28;
  const neckW = w - padL - padR;
  const neckH = h - padT - padB;
  const fretW = neckW / frets;
  const strGap = neckH / (tuning.length - 1);

  const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': title });
  svg.appendChild(svgEl('rect', { x: padL, y: padT - 10, width: neckW, height: neckH + 20, rx: 6, fill: 'var(--bg-muted)' }));
  svg.appendChild(svgEl('rect', { x: padL - 4, y: padT - 10, width: 6, height: neckH + 20, rx: 2, fill: 'var(--text)' }));

  const markers = [3, 5, 7, 9, 12];
  for (let f = 1; f <= frets; f++) {
    const x = padL + f * fretW;
    svg.appendChild(svgEl('line', { x1: x, y1: padT - 10, x2: x, y2: padT + neckH + 10, stroke: 'var(--border)', 'stroke-width': 2 }));
    svg.appendChild(svgEl('text', { x: x - fretW / 2, y: h - 6, 'text-anchor': 'middle', fill: 'var(--text-muted)', 'font-size': 11, 'font-family': 'var(--font-mono)' }, String(f)));
    if (markers.includes(f)) {
      const cx = x - fretW / 2;
      if (f === 12) {
        svg.appendChild(svgEl('circle', { cx, cy: padT + neckH * 0.3, r: 4, fill: 'var(--border)' }));
        svg.appendChild(svgEl('circle', { cx, cy: padT + neckH * 0.7, r: 4, fill: 'var(--border)' }));
      } else {
        svg.appendChild(svgEl('circle', { cx, cy: padT + neckH / 2, r: 4.5, fill: 'var(--border)' }));
      }
    }
  }

  let activeDot = null;
  readout.innerHTML = '<span>Выберите ноту на грифе</span>';

  tuning.forEach((openMidi, sIdx) => {
    const y = padT + sIdx * strGap;
    const thickness = 1.4 + sIdx * 0.45;
    svg.appendChild(svgEl('line', { x1: padL - 22, y1: y, x2: padL + neckW, y2: y, stroke: 'var(--text-muted)', 'stroke-width': thickness }));

    for (let f = 0; f <= frets; f++) {
      const midi = openMidi + f;
      const note = midiToNoteName(midi);
      const freq = midiToFreq(midi);
      const cx = f === 0 ? padL - 18 : padL + (f - 0.5) * fretW;
      const isMarked = highlights.has(`${sIdx + 1}:${f}`);

      const g = svgEl('g', { class: 'fret-hit', style: 'cursor:pointer' });
      const hit = svgEl('circle', {
        cx,
        cy: y,
        r: 13,
        fill: isMarked ? 'var(--accent)' : (f === 0 ? 'var(--bg-elev)' : 'transparent'),
        stroke: isMarked ? 'var(--accent)' : (f === 0 ? 'var(--border)' : 'none'),
        'stroke-width': f === 0 && !isMarked ? '1.5' : '1',
        opacity: isMarked ? '0.92' : '1'
      });
      const label = svgEl('text', {
        x: cx,
        y: y + 3.5,
        'text-anchor': 'middle',
        fill: isMarked ? '#fff' : (f === 0 ? 'var(--text)' : 'transparent'),
        'font-size': 10,
        'font-weight': 700,
        'font-family': 'var(--font-mono)'
      }, f === 0 ? note.replace(/\d+$/, '') : note);

      g.append(hit, label);
      g.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        ensureAudio();
        playPluck(freq, 1.7);
        if (activeDot && activeDot !== hit) {
          activeDot.setAttribute('fill', activeDot.dataset.marked === '1' ? 'var(--accent)' : 'transparent');
        }
        hit.dataset.marked = isMarked ? '1' : '0';
        hit.setAttribute('fill', 'var(--accent-2)');
        label.setAttribute('fill', '#fff');
        activeDot = hit;
        readout.innerHTML = `<span>Струна: <strong>${sIdx + 1}</strong></span><span>Лад: <strong>${f}</strong></span><span>Нота: <strong>${note}</strong></span><span>Частота: <strong>${freq.toFixed(1)} Гц</strong></span>`;
      });
      svg.appendChild(g);
    }
  });

  const openStrBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Провести по открытым');
  openStrBtn.addEventListener('click', () => {
    ensureAudio();
    const now = getAudioTime();
    [...tuning].reverse().forEach((midi, idx) => {
      playPluck(midiToFreq(midi), 1.8, now + idx * 0.085, 0.32);
    });
  });
  controls.appendChild(openStrBtn);
  stage.appendChild(svg);
  return () => {};
}

/* 2. STRING VIBRATION (Колебания струны) */
function mountStringVibration(container, cfg = {}) {
  const title = cfg.title || 'Колебания закреплённой струны';
  const subtitle = cfg.subtitle || 'Стоячая волна, узлы и пучности для гармоники n';
  const { stage, controls, readout } = createCard(container, title, subtitle);

  let mode = Number(cfg.mode || 1);
  let amp = Number(cfg.amplitude || 0.75);
  let baseFreq = Number(cfg.baseFreq || 110);
  let running = true;
  let rafId = 0;

  const w = 680;
  const h = 190;
  const padX = 36;
  const midY = h / 2;
  const span = w - padX * 2;

  const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}` });
  svg.appendChild(svgEl('line', { x1: padX, y1: midY, x2: w - padX, y2: midY, stroke: 'var(--border)', 'stroke-dasharray': '5 5' }));
  const envUpper = svgEl('path', { fill: 'none', stroke: 'var(--accent-soft)', 'stroke-width': 2 });
  const envLower = svgEl('path', { fill: 'none', stroke: 'var(--accent-soft)', 'stroke-width': 2 });
  const wavePath = svgEl('path', { fill: 'none', stroke: 'var(--accent)', 'stroke-width': 3.5, 'stroke-linecap': 'round' });
  const nodesGroup = svgEl('g');

  svg.append(envUpper, envLower, wavePath, nodesGroup);
  svg.appendChild(svgEl('circle', { cx: padX, cy: midY, r: 5, fill: 'var(--text)' }));
  svg.appendChild(svgEl('circle', { cx: w - padX, cy: midY, r: 5, fill: 'var(--text)' }));
  stage.appendChild(svg);

  function updateNodes() {
    nodesGroup.replaceChildren();
    for (let k = 0; k <= mode; k++) {
      const nx = padX + (k / mode) * span;
      nodesGroup.appendChild(svgEl('circle', { cx: nx, cy: midY, r: 4.5, fill: 'var(--accent-2)' }));
    }
    const freq = baseFreq * mode;
    readout.innerHTML = `<span>Мода n: <strong>${mode}</strong></span><span>Узлов: <strong>${mode + 1}</strong></span><span>Пучностей: <strong>${mode}</strong></span><span>Частота: <strong>${freq} Гц</strong></span>`;
  }

  function drawFrame(t) {
    const phase = running ? Math.sin(t * 0.005 * mode) : 1;
    const maxY = 64 * amp;
    let d = '';
    let du = '';
    let dl = '';
    const steps = 90;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = padX + u * span;
      const s = Math.sin(mode * Math.PI * u);
      const y = midY - s * maxY * phase;
      const yu = midY - Math.abs(s) * maxY;
      const yl = midY + Math.abs(s) * maxY;
      d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)} `;
      du += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yu.toFixed(1)} `;
      dl += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yl.toFixed(1)} `;
    }
    wavePath.setAttribute('d', d);
    envUpper.setAttribute('d', du);
    envLower.setAttribute('d', dl);
    if (running) rafId = requestAnimationFrame(drawFrame);
  }

  const modeSel = el('select', { 'aria-label': 'Мода колебаний' });
  for (let n = 1; n <= 6; n++) {
    const opt = el('option', { value: n }, `n = ${n}`);
    if (n === mode) opt.selected = true;
    modeSel.appendChild(opt);
  }
  modeSel.addEventListener('change', () => {
    mode = Number(modeSel.value);
    updateNodes();
    if (!running) drawFrame(0);
  });

  const ampInput = el('input', { type: 'range', min: '0.2', max: '1', step: '0.05', value: amp });
  ampInput.addEventListener('input', () => {
    amp = Number(ampInput.value);
    if (!running) drawFrame(0);
  });

  const playBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Звук моды');
  playBtn.addEventListener('click', () => {
    ensureAudio();
    playTone(baseFreq * mode, 1.1, 'sine');
  });

  const g1 = el('div', { class: 'control-group' });
  g1.append(el('label', {}, 'Мода'), modeSel);
  const g2 = el('div', { class: 'control-group' });
  g2.append(el('label', {}, 'Амплитуда'), ampInput);
  controls.append(g1, g2, playBtn);

  updateNodes();
  rafId = requestAnimationFrame(drawFrame);
  return () => cancelAnimationFrame(rafId);
}

/* 3. SOUND WAVES (Звуковые волны) */
function mountSoundWaves(container, cfg = {}) {
  const title = cfg.title || 'Звуковые волны в воздухе';
  const subtitle = cfg.subtitle || 'Сжатия и разрежения среды и соответствующая синусоида давления';
  const { stage, controls, readout } = createCard(container, title, subtitle);

  let freq = Number(cfg.freq || 220);
  let amp = Number(cfg.amp || 0.7);
  let rafId = 0;

  const w = 680;
  const h = 210;
  const padX = 28;
  const span = w - padX * 2;
  const speedOfSound = 343;

  const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}` });
  const particlesGroup = svgEl('g');
  const wavePath = svgEl('path', { fill: 'none', stroke: 'var(--accent-2)', 'stroke-width': 2.8 });
  svg.appendChild(svgEl('line', { x1: padX, y1: 150, x2: w - padX, y2: 150, stroke: 'var(--border)' }));
  svg.append(particlesGroup, wavePath);

  const cols = 38;
  const rows = 4;
  const dots = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const baseX = padX + (c / (cols - 1)) * span;
      const baseY = 24 + r * 18;
      const dot = svgEl('circle', { cx: baseX, cy: baseY, r: 2.6, fill: 'var(--text)' });
      particlesGroup.appendChild(dot);
      dots.push({ dot, baseX });
    }
  }
  stage.appendChild(svg);

  function updateReadout() {
    const lambda = speedOfSound / freq;
    const periodMs = 1000 / freq;
    readout.innerHTML = `<span>Частота f: <strong>${freq} Гц</strong></span><span>Период T: <strong>${periodMs.toFixed(2)} мс</strong></span><span>Длина волны λ: <strong>${lambda.toFixed(2)} м</strong></span>`;
  }

  function frame(t) {
    const cycles = 1 + (freq - 110) / 140;
    const phase = t * 0.004;
    for (const item of dots) {
      const u = (item.baseX - padX) / span;
      const disp = Math.sin(u * cycles * Math.PI * 2 - phase) * 8 * amp;
      item.dot.setAttribute('cx', (item.baseX + disp).toFixed(1));
    }

    let d = '';
    const steps = 100;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = padX + u * span;
      const y = 150 - Math.sin(u * cycles * Math.PI * 2 - phase) * 38 * amp;
      d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)} `;
    }
    wavePath.setAttribute('d', d);
    rafId = requestAnimationFrame(frame);
  }

  const freqInput = el('input', { type: 'range', min: '110', max: '660', step: '5', value: freq });
  freqInput.addEventListener('input', () => {
    freq = Number(freqInput.value);
    updateReadout();
  });

  const ampInput = el('input', { type: 'range', min: '0.2', max: '1', step: '0.05', value: amp });
  ampInput.addEventListener('input', () => {
    amp = Number(ampInput.value);
  });

  const playBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Прослушать тон');
  playBtn.addEventListener('click', () => {
    ensureAudio();
    playTone(freq, 0.9, 'sine', 0, 0.25 * amp);
  });

  const g1 = el('div', { class: 'control-group' });
  g1.append(el('label', {}, 'Частота'), freqInput);
  const g2 = el('div', { class: 'control-group' });
  g2.append(el('label', {}, 'Амплитуда'), ampInput);
  controls.append(g1, g2, playBtn);

  updateReadout();
  rafId = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(rafId);
}

/* 4. HARMONICS (Гармоники) */
function mountHarmonics(container, cfg = {}) {
  const title = cfg.title || 'Синтез гармоник и тембр';
  const subtitle = cfg.subtitle || 'Сложите обертоны f₁…f₆ и сравните форму волны и звучание';
  const { stage, controls, readout } = createCard(container, title, subtitle);

  const weights = Array.isArray(cfg.weights) ? [...cfg.weights] : [1, 0.5, 0.33, 0.25, 0.15, 0.1];
  while (weights.length < 6) weights.push(0);
  const baseFreq = Number(cfg.baseFreq || 196); // G3

  const w = 680;
  const h = 150;
  const padX = 20;
  const midY = h / 2;
  const span = w - padX * 2;
  const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}` });
  svg.appendChild(svgEl('line', { x1: padX, y1: midY, x2: w - padX, y2: midY, stroke: 'var(--border)' }));
  const path = svgEl('path', { fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2.8 });
  svg.appendChild(path);
  stage.appendChild(svg);

  const grid = el('div', { class: 'harmonics-grid' });
  stage.appendChild(grid);

  function redraw() {
    const samples = 160;
    const vals = [];
    let maxVal = 0.001;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      let y = 0;
      for (let k = 0; k < 6; k++) {
        y += weights[k] * Math.sin(2 * Math.PI * 2 * (k + 1) * u);
      }
      vals.push(y);
      maxVal = Math.max(maxVal, Math.abs(y));
    }
    const scale = 54 / maxVal;
    const d = vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${(padX + (i / samples) * span).toFixed(1)},${(midY - v * scale).toFixed(1)}`).join(' ');
    path.setAttribute('d', d);

    const active = weights.filter((x) => x > 0.02).length;
    readout.innerHTML = `<span>Основной тон f₁: <strong>${baseFreq} Гц</strong></span><span>Активных гармоник: <strong>${active}</strong></span>`;
  }

  weights.slice(0, 6).forEach((val, idx) => {
    const col = el('div', { class: 'harmonic-col' });
    const lbl = el('span', {}, `${idx + 1}f₁`);
    const pct = el('strong', {}, `${Math.round(val * 100)}%`);
    const slider = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: val });
    slider.addEventListener('input', () => {
      weights[idx] = Number(slider.value);
      pct.textContent = `${Math.round(weights[idx] * 100)}%`;
      redraw();
    });
    col.append(lbl, slider, pct);
    grid.appendChild(col);
  });

  const playBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Сыграть тембр');
  playBtn.addEventListener('click', () => {
    ensureAudio();
    playHarmonics(baseFreq, weights, 1.3);
  });

  const resetBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Только 1f₁');
  resetBtn.addEventListener('click', () => {
    weights[0] = 1;
    for (let i = 1; i < 6; i++) weights[i] = 0;
    grid.querySelectorAll('input').forEach((inp, i) => { inp.value = weights[i]; });
    grid.querySelectorAll('strong').forEach((s, i) => { s.textContent = `${Math.round(weights[i] * 100)}%`; });
    redraw();
  });

  controls.append(playBtn, resetBtn);
  redraw();
  return () => {};
}

/* 5. SPECTRUM (Спектры) */
function mountSpectrum(container, cfg = {}) {
  const title = cfg.title || 'Спектр звука';
  const subtitle = cfg.subtitle || 'Распределение энергии по частотам (статический пресет или живой FFT-анализ)';
  const { stage, controls, readout } = createCard(container, title, subtitle);

  const presetBars = cfg.bars || [
    { label: 'f₁', freq: 110, amp: 1.0 },
    { label: '2f₁', freq: 220, amp: 0.72 },
    { label: '3f₁', freq: 330, amp: 0.48 },
    { label: '4f₁', freq: 440, amp: 0.36 },
    { label: '5f₁', freq: 550, amp: 0.22 },
    { label: '6f₁', freq: 660, amp: 0.14 },
    { label: '7f₁', freq: 770, amp: 0.08 },
    { label: '8f₁', freq: 880, amp: 0.05 }
  ];

  const w = 680;
  const h = 180;
  const padL = 40;
  const padB = 28;
  const padT = 16;
  const chartW = w - padL - 20;
  const chartH = h - padB - padT;

  const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}` });
  svg.appendChild(svgEl('line', { x1: padL, y1: padT + chartH, x2: w - 20, y2: padT + chartH, stroke: 'var(--border)' }));
  const barsGroup = svgEl('g');
  svg.appendChild(barsGroup);
  stage.appendChild(svg);

  let liveMode = false;
  let rafId = 0;

  function drawPreset() {
    barsGroup.replaceChildren();
    const bw = chartW / presetBars.length;
    presetBars.forEach((b, i) => {
      const barH = b.amp * chartH;
      const x = padL + i * bw + bw * 0.18;
      const y = padT + chartH - barH;
      barsGroup.appendChild(svgEl('rect', { x, y, width: bw * 0.64, height: barH, rx: 4, fill: 'var(--accent-2)' }));
      barsGroup.appendChild(svgEl('text', { x: x + bw * 0.32, y: h - 8, 'text-anchor': 'middle', fill: 'var(--text-muted)', 'font-size': 11, 'font-family': 'var(--font-mono)' }, `${b.freq}`));
    });
    readout.innerHTML = '<span>Режим: <strong>Модельный спектр струны (110 Гц)</strong></span>';
  }

  function drawLive() {
    const analyser = getAudioAnalyser();
    if (!analyser || !liveMode) return;
    const bins = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(bins);
    const showBins = 32;
    barsGroup.replaceChildren();
    const bw = chartW / showBins;
    for (let i = 0; i < showBins; i++) {
      const val = bins[i + 1] / 255;
      const barH = Math.max(2, val * chartH);
      const x = padL + i * bw + 2;
      const y = padT + chartH - barH;
      barsGroup.appendChild(svgEl('rect', { x, y, width: Math.max(4, bw - 4), height: barH, rx: 3, fill: 'var(--accent)' }));
    }
    rafId = requestAnimationFrame(drawLive);
  }

  const pluckBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Щипок A2 + живой FFT');
  pluckBtn.addEventListener('click', () => {
    ensureAudio();
    liveMode = true;
    playPluck(110, 1.8);
    readout.innerHTML = '<span>Режим: <strong>Живой FFT-анализатор Web Audio</strong></span>';
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(drawLive);
  });

  const staticBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Показать эталон');
  staticBtn.addEventListener('click', () => {
    liveMode = false;
    cancelAnimationFrame(rafId);
    drawPreset();
  });

  controls.append(pluckBtn, staticBtn);
  drawPreset();
  return () => cancelAnimationFrame(rafId);
}

/* 6. INTERVALS (Интервалы) */
function mountIntervals(container, cfg = {}) {
  const title = cfg.title || 'Музыкальные интервалы';
  const subtitle = cfg.subtitle || 'Сравните натуральные отношения частот и равномерную темперацию';
  const { stage, controls, readout } = createCard(container, title, subtitle);

  const INTERVALS = [
    { name: 'Прима', semi: 0, ratio: [1, 1] },
    { name: 'Малая терция', semi: 3, ratio: [6, 5] },
    { name: 'Большая терция', semi: 4, ratio: [5, 4] },
    { name: 'Чистая кварта', semi: 5, ratio: [4, 3] },
    { name: 'Чистая квинта', semi: 7, ratio: [3, 2] },
    { name: 'Октава', semi: 12, ratio: [2, 1] }
  ];

  let selected = INTERVALS[4]; // Квинта
  let tuningMode = 'just'; // 'just' | 'et'
  const baseFreq = Number(cfg.baseFreq || 220);

  const w = 680;
  const h = 150;
  const padX = 20;
  const midY = h / 2;
  const span = w - padX * 2;
  const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}` });
  const p1 = svgEl('path', { fill: 'none', stroke: 'var(--accent-2)', 'stroke-width': 2, opacity: 0.7 });
  const p2 = svgEl('path', { fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2.5 });
  svg.append(p1, p2);
  stage.appendChild(svg);

  function getTargetFreq() {
    if (tuningMode === 'just') return baseFreq * (selected.ratio[0] / selected.ratio[1]);
    return baseFreq * Math.pow(2, selected.semi / 12);
  }

  function renderWave() {
    const f2 = getTargetFreq();
    const ratioVal = f2 / baseFreq;
    let d1 = '';
    let d2 = '';
    const steps = 160;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = padX + u * span;
      const y1 = Math.sin(2 * Math.PI * 3 * u);
      const y2 = Math.sin(2 * Math.PI * 3 * ratioVal * u);
      d1 += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${(midY - y1 * 28).toFixed(1)} `;
      d2 += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${(midY - ((y1 + y2) * 0.5) * 48).toFixed(1)} `;
    }
    p1.setAttribute('d', d1);
    p2.setAttribute('d', d2);

    const cents = Math.round(1200 * Math.log2(ratioVal));
    readout.innerHTML = `<span>Интервал: <strong>${selected.name}</strong></span><span>f₁ = <strong>${baseFreq} Гц</strong></span><span>f₂ = <strong>${f2.toFixed(2)} Гц</strong></span><span>Отношение: <strong>${tuningMode === 'just' ? `${selected.ratio[0]}:${selected.ratio[1]}` : ratioVal.toFixed(4)}</strong> (${cents} центов)</span>`;
  }

  const sel = el('select', { 'aria-label': 'Выбор интервала' });
  INTERVALS.forEach((it, idx) => {
    const opt = el('option', { value: idx }, `${it.name} (${it.ratio[0]}:${it.ratio[1]})`);
    if (it === selected) opt.selected = true;
    sel.appendChild(opt);
  });
  sel.addEventListener('change', () => {
    selected = INTERVALS[Number(sel.value)];
    renderWave();
  });

  const sysSel = el('select', { 'aria-label': 'Строй' });
  sysSel.append(
    el('option', { value: 'just' }, 'Натуральный строй'),
    el('option', { value: 'et' }, '12-РДО (равномерная темперация)')
  );
  sysSel.addEventListener('change', () => {
    tuningMode = sysSel.value;
    renderWave();
  });

  const playHarm = el('button', { type: 'button', class: 'pill-btn' }, 'Вместе');
  playHarm.addEventListener('click', () => {
    ensureAudio();
    const f2 = getTargetFreq();
    playTone(baseFreq, 1.2, 'triangle', 0, 0.22);
    playTone(f2, 1.2, 'triangle', 0, 0.22);
  });

  const playMel = el('button', { type: 'button', class: 'pill-btn' }, 'По очереди');
  playMel.addEventListener('click', () => {
    ensureAudio();
    const now = getAudioTime();
    playPluck(baseFreq, 1.2, now, 0.35);
    playPluck(getTargetFreq(), 1.2, now + 0.45, 0.35);
  });

  const g1 = el('div', { class: 'control-group' });
  g1.append(el('label', {}, 'Интервал'), sel);
  const g2 = el('div', { class: 'control-group' });
  g2.append(el('label', {}, 'Строй'), sysSel);
  controls.append(g1, g2, playHarm, playMel);

  renderWave();
  return () => {};
}

/* 7. CHORDS (Аккорды) */
function mountChords(container, cfg = {}) {
  const title = cfg.title || 'Аппликатура и звучание аккордов';
  const subtitle = cfg.subtitle || 'Нажмите на аккорд, чтобы увидеть аппликатуру и прослушать гитарный бой';
  const { stage, controls, readout } = createCard(container, title, subtitle);

  const CHORDS = cfg.chords || [
    { name: 'Am', frets: [-1, 0, 2, 2, 1, 0], notes: 'A – E – A – C – E' },
    { name: 'C', frets: [-1, 3, 2, 0, 1, 0], notes: 'C – E – G – C – E' },
    { name: 'G', frets: [3, 2, 0, 0, 0, 3], notes: 'G – B – D – G – B – G' },
    { name: 'Em', frets: [0, 2, 2, 0, 0, 0], notes: 'E – B – E – G – B – E' },
    { name: 'D', frets: [-1, -1, 0, 2, 3, 2], notes: 'D – A – D – F#' }
  ];
  const openLowToHigh = [40, 45, 50, 55, 59, 64]; // E2 A2 D3 G3 B3 E4
  let current = CHORDS[0];

  const w = 260;
  const h = 210;
  const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, style: 'max-width:260px;margin:0 auto' });
  stage.appendChild(svg);

  function drawChord() {
    svg.replaceChildren();
    const padL = 42;
    const padT = 36;
    const boxW = 175;
    const boxH = 140;
    const strGap = boxW / 5;
    const fretGap = boxH / 4;

    svg.appendChild(svgEl('line', { x1: padL, y1: padT, x2: padL + boxW, y2: padT, stroke: 'var(--text)', 'stroke-width': 4 }));
    for (let f = 1; f <= 4; f++) {
      const y = padT + f * fretGap;
      svg.appendChild(svgEl('line', { x1: padL, y1: y, x2: padL + boxW, y2: y, stroke: 'var(--border)', 'stroke-width': 1.5 }));
    }
    for (let s = 0; s < 6; s++) {
      const x = padL + s * strGap;
      svg.appendChild(svgEl('line', { x1: x, y1: padT, x2: x, y2: padT + boxH, stroke: 'var(--text-muted)', 'stroke-width': 1.5 }));
      const f = current.frets[s];
      if (f < 0) {
        svg.appendChild(svgEl('text', { x, y: padT - 12, 'text-anchor': 'middle', fill: 'var(--text-muted)', 'font-size': 13, 'font-weight': 700 }, '×'));
      } else if (f === 0) {
        svg.appendChild(svgEl('circle', { cx: x, cy: padT - 15, r: 5, fill: 'none', stroke: 'var(--accent-2)', 'stroke-width': 2 }));
      } else {
        const cy = padT + (f - 0.5) * fretGap;
        svg.appendChild(svgEl('circle', { cx: x, cy, r: 9, fill: 'var(--accent)' }));
        svg.appendChild(svgEl('text', { x, y: cy + 3.5, 'text-anchor': 'middle', fill: '#fff', 'font-size': 10, 'font-weight': 700 }, String(f)));
      }
    }
    readout.innerHTML = `<span>Аккорд: <strong>${current.name}</strong></span><span>Состав: <strong>${current.notes}</strong></span>`;
  }

  function playChord(arpeggio = false) {
    ensureAudio();
    const now = getAudioTime();
    let step = 0;
    current.frets.forEach((f, s) => {
      if (f < 0) return;
      const freq = midiToFreq(openLowToHigh[s] + f);
      playPluck(freq, 1.9, now + step * (arpeggio ? 0.16 : 0.045), 0.34);
      step++;
    });
  }

  const sel = el('select', { 'aria-label': 'Выбор аккорда' });
  CHORDS.forEach((c, idx) => sel.appendChild(el('option', { value: idx }, c.name)));
  sel.addEventListener('change', () => {
    current = CHORDS[Number(sel.value)];
    drawChord();
    playChord(false);
  });

  const strumBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Бой');
  strumBtn.addEventListener('click', () => playChord(false));

  const arpBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Перебор');
  arpBtn.addEventListener('click', () => playChord(true));

  const g1 = el('div', { class: 'control-group' });
  g1.append(el('label', {}, 'Аккорд'), sel);
  controls.append(g1, strumBtn, arpBtn);
  drawChord();
  return () => {};
}

/* 8. RHYTHM (Ритм) */
function mountRhythm(container, cfg = {}) {
  const title = cfg.title || 'Ритмическая сетка и пульсация';
  const subtitle = cfg.subtitle || 'Переключайте доли в такте и запускайте цикл';
  const { stage, controls, readout } = createCard(container, title, subtitle);

  const stepsCount = Number(cfg.steps || 8);
  let bpm = Number(cfg.bpm || 96);
  const pattern = Array.isArray(cfg.pattern) && cfg.pattern.length === stepsCount
    ? [...cfg.pattern]
    : Array.from({ length: stepsCount }, (_, i) => (i % 2 === 0 ? 1 : 0));

  const grid = el('div', { class: 'rhythm-grid' });
  const row = el('div', { class: 'rhythm-row' });
  row.appendChild(el('div', { class: 'rhythm-label' }, 'Пульс'));
  const stepsWrap = el('div', { class: 'rhythm-steps' });
  row.appendChild(stepsWrap);
  grid.appendChild(row);
  stage.appendChild(grid);

  const stepButtons = [];
  for (let i = 0; i < stepsCount; i++) {
    const btn = el('button', {
      type: 'button',
      class: `rhythm-step${pattern[i] ? ' is-on' : ''}${i === 0 ? ' is-accent' : ''}`
    }, String(i + 1));
    btn.addEventListener('click', () => {
      pattern[i] = pattern[i] ? 0 : 1;
      btn.classList.toggle('is-on', Boolean(pattern[i]));
    });
    stepsWrap.appendChild(btn);
    stepButtons.push(btn);
  }

  let timer = null;
  let stepIdx = 0;

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    stepButtons.forEach((b) => b.classList.remove('is-playhead'));
    toggleBtn.textContent = 'Старт';
    toggleBtn.classList.remove('is-active');
  }

  function start() {
    ensureAudio();
    stop();
    stepIdx = 0;
    const intervalMs = (60 / bpm / 2) * 1000;
    const tick = () => {
      stepButtons.forEach((b, idx) => b.classList.toggle('is-playhead', idx === stepIdx));
      if (pattern[stepIdx]) {
        playClick(stepIdx === 0, 0, stepIdx % 2 !== 0);
      }
      stepIdx = (stepIdx + 1) % stepsCount;
    };
    tick();
    timer = setInterval(tick, intervalMs);
    toggleBtn.textContent = 'Стоп';
    toggleBtn.classList.add('is-active');
  }

  const toggleBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Старт');
  toggleBtn.addEventListener('click', () => (timer ? stop() : start()));

  const bpmInput = el('input', { type: 'range', min: '60', max: '150', step: '2', value: bpm });
  bpmInput.addEventListener('input', () => {
    bpm = Number(bpmInput.value);
    readout.innerHTML = `<span>Темп: <strong>${bpm} BPM</strong></span><span>Шагов в такте: <strong>${stepsCount}</strong></span>`;
    if (timer) start();
  });

  const g1 = el('div', { class: 'control-group' });
  g1.append(el('label', {}, 'Темп'), bpmInput);
  controls.append(toggleBtn, g1);
  readout.innerHTML = `<span>Темп: <strong>${bpm} BPM</strong></span><span>Шагов в такте: <strong>${stepsCount}</strong></span>`;

  return () => stop();
}

/* 9. METRONOME (Метроном) */
function mountMetronome(container, cfg = {}) {
  const title = cfg.title || 'Метроном';
  const subtitle = cfg.subtitle || 'Точный отсчёт долей с акцентом на первую долю и Tap Tempo';
  const { stage, controls, readout } = createCard(container, title, subtitle);

  let bpm = Number(cfg.bpm || 90);
  let beats = Number(cfg.beats || 4);
  let running = false;
  let timer = null;
  let nextNoteTime = 0;
  let currentBeat = 0;
  let tapTimes = [];

  const bpmDisplay = el('div', { class: 'metro-bpm-display' }, `${bpm} BPM`);
  const dotsWrap = el('div', { class: 'metro-beats' });
  stage.append(bpmDisplay, dotsWrap);

  let dots = [];
  function buildDots() {
    dotsWrap.replaceChildren();
    dots = [];
    for (let i = 0; i < beats; i++) {
      const d = el('div', { class: `metro-dot${i === 0 ? ' is-accent' : ''}` });
      dotsWrap.appendChild(d);
      dots.push(d);
    }
  }

  function scheduler() {
    const now = getAudioTime();
    while (nextNoteTime < now + 0.1) {
      const beatToShow = currentBeat;
      playClick(beatToShow === 0, nextNoteTime, false);
      const delayMs = Math.max(0, (nextNoteTime - now) * 1000);
      setTimeout(() => {
        if (!running) return;
        dots.forEach((d, idx) => d.classList.toggle('is-active', idx === beatToShow));
      }, delayMs);
      nextNoteTime += 60 / bpm;
      currentBeat = (currentBeat + 1) % beats;
    }
  }

  function stop() {
    running = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    dots.forEach((d) => d.classList.remove('is-active'));
    startBtn.textContent = 'Запустить';
    startBtn.classList.remove('is-active');
  }

  function start() {
    ensureAudio();
    running = true;
    currentBeat = 0;
    nextNoteTime = getAudioTime() + 0.04;
    timer = setInterval(scheduler, 25);
    startBtn.textContent = 'Остановить';
    startBtn.classList.add('is-active');
  }

  const startBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Запустить');
  startBtn.addEventListener('click', () => (running ? stop() : start()));

  const bpmSlider = el('input', { type: 'range', min: '40', max: '200', step: '1', value: bpm });
  bpmSlider.addEventListener('input', () => {
    bpm = Number(bpmSlider.value);
    bpmDisplay.textContent = `${bpm} BPM`;
    readout.innerHTML = `<span>Темп: <strong>${bpm} уд/мин</strong></span><span>Размер: <strong>${beats}/4</strong></span>`;
  });

  const sigSel = el('select', { 'aria-label': 'Размер такта' });
  [2, 3, 4, 6].forEach((b) => {
    const opt = el('option', { value: b }, `${b}/4`);
    if (b === beats) opt.selected = true;
    sigSel.appendChild(opt);
  });
  sigSel.addEventListener('change', () => {
    beats = Number(sigSel.value);
    currentBeat = 0;
    buildDots();
    readout.innerHTML = `<span>Темп: <strong>${bpm} уд/мин</strong></span><span>Размер: <strong>${beats}/4</strong></span>`;
  });

  const tapBtn = el('button', { type: 'button', class: 'pill-btn' }, 'Tap Tempo');
  tapBtn.addEventListener('click', () => {
    const now = performance.now();
    if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2000) {
      tapTimes = [];
    }
    tapTimes.push(now);
    if (tapTimes.length > 5) tapTimes.shift();
    if (tapTimes.length >= 2) {
      const diffs = [];
      for (let i = 1; i < tapTimes.length; i++) diffs.push(tapTimes[i] - tapTimes[i - 1]);
      const avg = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      bpm = Math.min(200, Math.max(40, Math.round(60000 / avg)));
      bpmSlider.value = bpm;
      bpmDisplay.textContent = `${bpm} BPM`;
      readout.innerHTML = `<span>Темп: <strong>${bpm} уд/мин</strong></span><span>Размер: <strong>${beats}/4</strong></span>`;
    }
  });

  const g1 = el('div', { class: 'control-group' });
  g1.append(el('label', {}, 'BPM'), bpmSlider);
  const g2 = el('div', { class: 'control-group' });
  g2.append(el('label', {}, 'Размер'), sigSel);
  controls.append(startBtn, g1, g2, tapBtn);

  buildDots();
  readout.innerHTML = `<span>Темп: <strong>${bpm} уд/мин</strong></span><span>Размер: <strong>${beats}/4</strong></span>`;
  return () => stop();
}


/* One physical string, two mathematical components; no audio. */
function mountWaveComposition(container,cfg={}) {
  const {stage,controls,readout}=createCard(container,'Как складываются движения','Двигайте ползунок: внизу всегда одна результирующая струна. Звук не синтезируется.');
  const svg=svgEl('svg',{viewBox:'0 0 500 294',role:'img','aria-label':'Два вклада в движение струны и их сумма'});
  const bases=[66,155,244], left=28, right=472, w=right-left, scale=18;
  const labels=['Вклад 1','Вклад 2','Реальное положение струны'];
  const colors=['var(--accent)','var(--accent-2)','var(--text)'];
  const paths=[], dots=[];
  for(let i=0;i<3;i++){
    svg.append(svgEl('text',{x:left,y:bases[i]-41,fill:'currentColor','font-size':14,'font-weight':i===2?700:400},labels[i]));
    svg.append(svgEl('line',{x1:left,y1:bases[i],x2:right,y2:bases[i],stroke:'var(--text-muted)','stroke-dasharray':'4 4',opacity:.6}));
    const p=svgEl('path',{fill:'none',stroke:colors[i],'stroke-width':i===2?3.5:2.5});
    const dot=svgEl('circle',{r:4,fill:colors[i]});svg.append(p,dot);paths.push(p);dots.push(dot);
  }
  const marker=svgEl('line',{x1:left+w*.35,y1:38,x2:left+w*.35,y2:278,stroke:'var(--text-muted)','stroke-dasharray':'3 4',opacity:.5});svg.insertBefore(marker,paths[0]);
  for(const x of [left,right])svg.append(svgEl('circle',{cx:x,cy:bases[2],r:4,fill:'currentColor'}));
  stage.append(svg);
  const select=el('select',{'aria-label':'Что складываем'});
  select.append(el('option',{value:'meeting'},'Две встречные волны'),el('option',{value:'harmonics'},'Две формы колебания'));
  const slider=el('input',{type:'range',min:0,max:360,value:0,step:1,'aria-label':'Момент движения'});
  const group=el('div',{class:'control-group'});group.append(el('label',{},'Момент движения'),slider);
  const play=el('button',{type:'button',class:'pill-btn'},'Движение');
  controls.append(select,group,play);
  let raf=0,start=0;
  function values(x,t){return select.value==='meeting'?[Math.sin(Math.PI*x-t),Math.sin(Math.PI*x+t)]:[Math.sin(Math.PI*x)*Math.cos(t),.55*Math.sin(2*Math.PI*x)*Math.cos(2*t)];}
  function draw(){
    const t=Number(slider.value)*Math.PI/180;
    for(let j=0;j<3;j++){
      let d='';for(let i=0;i<=100;i++){const x=i/100,[a,b]=values(x,t),v=j===0?a:j===1?b:a+b;d+=(i?'L':'M')+(left+x*w).toFixed(1)+','+(bases[j]-v*scale).toFixed(1)+' ';}
      paths[j].setAttribute('d',d);const [a,b]=values(.35,t),v=j===0?a:j===1?b:a+b;
      dots[j].setAttribute('cx',left+w*.35);dots[j].setAttribute('cy',bases[j]-v*scale);
    }
    const [a,b]=values(.35,t),fmt=v=>(v>=0?'+':'')+(Math.abs(v)<.005?0:v).toFixed(2).replace('.',',');
    readout.textContent='В отмеченной точке: '+fmt(a)+' + ('+fmt(b)+') = '+fmt(a+b)+' (условные единицы отклонения; вверх — плюс).';
  }
  function stop(){if(raf)cancelAnimationFrame(raf);raf=0;play.textContent='Движение';}
  function frame(now){slider.value=String(((now-start)/20)%360);draw();raf=requestAnimationFrame(frame);}
  play.addEventListener('click',()=>{if(raf)stop();else{start=performance.now()-Number(slider.value)*20;play.textContent='Пауза';raf=requestAnimationFrame(frame);}});
  slider.addEventListener('input',()=>{stop();draw();});select.addEventListener('change',()=>{stop();draw();});draw();
  return stop;
}

const REGISTRY = {
  fretboard: mountFretboard,
  'string-vibration': mountStringVibration,
  'wave-composition': mountWaveComposition,
  'sound-waves': mountSoundWaves,
  harmonics: mountHarmonics,
  spectrum: mountSpectrum,
  intervals: mountIntervals,
  chords: mountChords,
  rhythm: mountRhythm,
  metronome: mountMetronome
};

export function getSupportedModels() {
  return Object.keys(REGISTRY);
}

export function mountModels(root, modelsList) {
  const cleanups = [];
  for (const item of modelsList) {
    const host = root.querySelector(`#${item.mountId}`);
    if (!host) continue;
    const mounter = REGISTRY[item.type];
    if (!mounter) {
      host.innerHTML = `<div class="callout callout--important"><div class="callout-title">Неизвестная модель</div><p>Компонент <code>${item.type}</code> не зарегистрирован.</p></div>`;
      continue;
    }
    const cleanup = mounter(host, item.config || {});
    if (typeof cleanup === 'function') cleanups.push(cleanup);
  }
  return () => cleanups.forEach((fn) => fn());
}
