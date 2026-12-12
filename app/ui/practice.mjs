import { MusicalAudio } from '../core/audio.mjs';
import { referenceHz } from '../core/music.mjs';
import { formatDuration, saveSession } from '../core/journal.mjs';
import { button, byId, createPulse, element, fretboard } from './dom.mjs';

function drawWave(canvas, frame) {
  const pen = canvas.getContext('2d');
  const { width, height } = canvas;
  pen.clearRect(0, 0, width, height);
  pen.strokeStyle = getComputedStyle(canvas).getPropertyValue('--accent').trim();
  pen.beginPath();
  for (let x = 0; x < width; x++) {
    const y = height / 2 - frame[Math.floor(x / width * frame.length)] * height / 2;
    if (x === 0) pen.moveTo(x, y);
    else pen.lineTo(x, y);
  }
  pen.stroke();
}

export function createPractice(course, getJournal, show) {
  const audio = new MusicalAudio();
  const status = text => { byId('practice-status').textContent = text; };
  const pulse = createPulse(byId('practice-pulse'), audio, status, bpm => { session.bpm = bpm; });
  const fields = ['note', 'observation', 'intervention', 'outcome'];
  const track = byId('reference-track');
  let trackUrl, node, session, clips, started, seconds, timer, measurementTimer, lastSample;
  let transition = false;
  let microphoneBusy = false;
  let nativeFullscreen = false;
  let fret;
  const patterns = element('div', null, 'switch pulse-patterns');
  for (const [id, label] of [['every', 'На каждую долю'], ['first', 'Первая и паузы']]) {
    const control = button(label, () => setPattern(id));
    control.dataset.pattern = id;
    patterns.append(control);
  }
  byId('practice-pulse').append(patterns);

  function setPattern(id) {
    session.pattern = id;
    pulse.showPattern(id === 'first');
    for (const control of patterns.children) control.setAttribute('aria-pressed', String(control.dataset.pattern === id));
  }

  function renderDiagram() {
    const { visual } = node.practice;
    const caption = element('p', null, 'diagram-caption');
    caption.append(element('strong', `Струна ${visual.string} · ${fret ? `лад ${fret}` : 'открытая'}`));
    caption.append(element('span', visual.motion));
    const diagram = byId('practice-diagram');
    diagram.replaceChildren(caption, fretboard(visual, fret));
    if (visual.frets.length > 1) {
      const controls = element('div', null, 'switch');
      for (const position of visual.frets) {
        const control = button(position ? `Лад ${position} · палец ${visual.finger}` : 'Открытая', () => {
          fret = position;
          lastSample = null;
          byId('take-sample').disabled = true;
          renderDiagram();
          diagram.querySelector('.switch [aria-pressed="true"]').focus();
        });
        control.setAttribute('aria-pressed', String(position === fret));
        controls.append(control);
      }
      diagram.append(controls);
    }
  }

  function tick() {
    const elapsed = seconds + (started === null ? 0 : (performance.now() - started) / 1000);
    byId('elapsed').textContent = formatDuration(Math.floor(elapsed));
  }

  function resume() {
    started = performance.now();
    timer = setInterval(tick, 250);
    tick();
    show('practice');
  }

  function open(item) {
    if (session) return;
    node = item;
    clips = [];
    seconds = 0;
    session = {
      id: crypto.randomUUID(), courseId: course.id, contentSchema: course.schema,
      nodeId: item.id, title: item.title, startedAt: new Date().toISOString(),
      condition: item.practice.condition, samples: [], help: [], bpm: null
    };
    fields.forEach(id => { byId(id).value = ''; });
    const { practice } = item;
    fret = practice.visual.frets[0];
    byId('practice-title').textContent = item.title;
    byId('practice-position').textContent = `Практика ${course.nodes.indexOf(item) + 1} из ${course.nodes.length}`;
    byId('practice-instruction').textContent = practice.instruction;
    byId('practice-compare').textContent = practice.compare;
    byId('difficulty').textContent = practice.difficulty;
    byId('whole').textContent = item.whole;
    for (const detail of byId('practice').querySelectorAll('details')) detail.open = false;
    byId('help-cards').replaceChildren(...practice.help.map(renderHelp));
    byId('practice-pulse').hidden = practice.kind !== 'pulse';
    if (practice.kind === 'pulse') {
      session.bpm = 60;
      setPattern('every');
    }
    pulse.reset(60);
    renderDiagram();
    status('');
    resume();
  }

  function renderHelp(item) {
    const card = element('article', null, 'panel help-card');
    const tryHelp = button('Отметить затруднение', () => {
      session.help.push(item);
      tryHelp.disabled = true;
      tryHelp.textContent = 'Отмечено для дневника';
      if (!byId('observation').value.trim()) byId('observation').value = item.observation;
    });
    card.append(element('h3', item.observation), element('p', `Возможная причина. ${item.hypothesis}`),
      element('p', `Как проверить. ${item.check}`), element('p', item.action), tryHelp);
    return card;
  }

  function updateRecording() {
    const record = byId('record');
    record.hidden = !audio.stream;
    record.disabled = clips.length >= 3 && !audio.capture;
    record.textContent = audio.capture ? 'Остановить запись' : 'Начать запись';
    record.setAttribute('aria-pressed', String(Boolean(audio.capture)));
  }

  async function closeMic() {
    clearInterval(measurementTimer);
    lastSample = null;
    byId('take-sample').disabled = true;
    byId('measurement').hidden = true;
    await audio.closeMic();
    byId('mic').textContent = 'Включить микрофон';
    updateRecording();
  }

  function measure() {
    const result = audio.measure();
    if (!result) return;
    const { hz, level } = result;
    const clear = level !== null && level >= -48;
    drawWave(byId('waveform'), result.frame);
    lastSample = clear ? { hz, level, fret, string: node.practice.visual.string } : null;
    byId('measurement-value').textContent = clear
      ? `${hz === null ? 'Высота не определена' : hz.toFixed(1) + ' Гц'} · ${level.toFixed(1)} дБFS`
      : 'Ожидаем звук. Сыграйте одну струну в тишине.';
    byId('take-sample').disabled = !lastSample || session.samples.length >= 100;
  }

  byId('mic').onclick = async () => {
    if (microphoneBusy || transition) return;
    microphoneBusy = true;
    byId('mic').disabled = true;
    try {
      if (audio.stream) {
        await closeMic();
      } else if (await audio.openMic(() => { void closeMic(); status('Микрофон отключился.'); })) {
        byId('mic').textContent = 'Выключить микрофон';
        byId('measurement').hidden = false;
        updateRecording();
        measure();
        measurementTimer = setInterval(measure, 170);
      }
    } catch (error) {
      status(`Микрофон недоступен. ${error.message}`);
    } finally {
      microphoneBusy = false;
      byId('mic').disabled = false;
    }
  };

  byId('tone').onclick = () => audio.tone(referenceHz(node.practice.visual.string, fret)).catch(error => status(error.message));
  byId('record').onclick = async () => {
    try {
      if (audio.capture) {
        await audio.stopRecording();
      } else {
        const recordedAt = new Date().toISOString();
        audio.record(blob => {
          clips.push({ id: crypto.randomUUID(), blob, recordedAt });
          status(`Аудиозаписей в занятии: ${clips.length}.`);
          updateRecording();
        }, status);
        status('Идёт запись микрофона.');
      }
      updateRecording();
    } catch (error) { status(error.message); }
  };

  byId('take-sample').onclick = () => {
    if (!lastSample || session.samples.length >= 100) return;
    session.samples.push({ ...lastSample, atSeconds: Math.floor(seconds + (performance.now() - started) / 1000) });
    status(`Измерений в занятии: ${session.samples.length}.`);
  };

  function toggleFullScreen(enabled) {
    const control = byId('fullscreen');
    if (window.PapandaNative) {
      nativeFullscreen = enabled;
      window.PapandaNative.fullScreen(enabled);
      control.textContent = enabled ? 'Уменьшить экран' : 'На весь экран';
    } else if (enabled && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen().catch(() => status('Режим во всё окно уже доступен.'));
    } else if (!enabled && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  }

  document.addEventListener('fullscreenchange', () => {
    byId('fullscreen').textContent = document.fullscreenElement ? 'Уменьшить экран' : 'На весь экран';
  });
  byId('fullscreen').onclick = () => toggleFullScreen(!(nativeFullscreen || document.fullscreenElement));
  window.papandaExitFullscreen = () => toggleFullScreen(false);

  byId('reference-file').onchange = event => {
    const [file] = event.target.files;
    if (!file) return;
    if (trackUrl) URL.revokeObjectURL(trackUrl);
    trackUrl = URL.createObjectURL(file);
    track.src = trackUrl;
    track.hidden = false;
    session.referenceName = file.name;
  };

  async function finish() {
    if (transition || started === null) return;
    transition = true;
    seconds += (performance.now() - started) / 1000;
    started = null;
    clearInterval(timer);
    byId('finish').disabled = true;
    track.pause();
    pulse.stop();
    await closeMic();
    toggleFullScreen(false);
    byId('reflection-summary').textContent =
      `${node.title} · ${formatDuration(Math.round(seconds))} · измерений ${session.samples.length} · аудиозаписей ${clips.length}`;
    byId('save-status').textContent = '';
    byId('finish').disabled = false;
    transition = false;
    show('reflection');
  }

  function leave() {
    session = null;
    track.removeAttribute('src');
    if (trackUrl) URL.revokeObjectURL(trackUrl);
    trackUrl = null;
    track.hidden = true;
    byId('reference-file').value = '';
  }

  byId('finish').onclick = finish;
  byId('practice-back').onclick = finish;
  byId('resume-practice').onclick = () => { if (!transition) resume(); };
  const discard = button('Выйти без сохранения', () => {
    if (transition || !window.confirm('Удалить результаты этого занятия?')) return;
    leave();
    show('book');
  }, 'link-button');
  byId('resume-practice').after(discard);
  byId('reflection-form').onsubmit = async event => {
    event.preventDefault();
    if (transition) return;
    transition = true;
    byId('save-session').disabled = true;
    try {
      const reflection = Object.fromEntries(fields.map(id => [id, byId(id).value.trim()]));
      const entry = { ...session, reflection, seconds: Math.round(seconds), endedAt: new Date().toISOString(),
        clips: clips.map(({ id, recordedAt }) => ({ id, recordedAt })) };
      const db = await getJournal();
      await saveSession(db, entry, clips);
      leave();
      show('journal');
    } catch (error) {
      byId('save-status').textContent = `Сохранение не удалось. Занятие остаётся открытым. ${error.message}`;
    } finally {
      transition = false;
      byId('save-session').disabled = false;
    }
  };

  return {
    open, finish,
    suspend() {
      if (started === null || !session) return;
      track.pause();
      pulse.stop();
      void closeMic();
    }
  };
}
