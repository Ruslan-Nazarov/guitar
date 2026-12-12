import { tuning } from '../core/music.mjs';

export const byId = id => document.getElementById(id);

export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function button(text, action, className) {
  const node = element('button', text, className);
  node.type = 'button';
  node.onclick = action;
  return node;
}

export function fretboard(visual, fret) {
  const board = element('div', null, 'fretboard');
  board.setAttribute('role', 'img');
  board.setAttribute('aria-label', `Струна ${visual.string}. ${fret ? `Лад ${fret}, палец ${visual.finger}` : 'Открытая'}`);
  const labels = element('div', null, 'string-labels');
  const strings = element('div', null, 'strings');
  tuning.forEach((item, index) => {
    const selected = item.string === visual.string;
    labels.append(element(selected ? 'strong' : 'span', `${item.string} ${item.name}`));
    const line = element('span', null, selected ? 'string play' : 'string');
    line.style.setProperty('--thickness', `${2.8 - index * 0.33}px`);
    strings.append(line);
  });
  // The XII-fret view magnifies the last four spaces so the place of the finger is legible.
  const positions = fret ? [33, 48, 62, 75, 87] : [9, 31, 51, 69, 86];
  positions.forEach((position, index) => {
    const line = element('span', null, !fret && index === 0 ? 'fret-line nut' : 'fret-line');
    line.style.left = `${position}%`;
    strings.append(line);
  });
  const marker = element('span', fret ? String(visual.finger) : '○', 'string-marker selected');
  marker.style.top = `${(6 - visual.string + 0.5) / 6 * 100}%`;
  marker.style.left = fret ? '71%' : '9%';
  strings.append(marker);
  board.append(labels, strings);
  return board;
}

export function createPulse(container, audio, onError, tempoChanged = () => {}) {
  const beats = element('div', null, 'beats');
  const marks = [1, 2, 3, 4].map(value => element('span', value));
  beats.append(...marks);
  beats.setAttribute('aria-hidden', 'true');
  const input = element('input');
  input.type = 'number';
  input.min = '35';
  input.max = '180';
  input.step = '1';
  input.value = '60';
  input.setAttribute('aria-label', 'Долей в минуту');
  const control = button('Запустить метроном', async () => {
    if (audio.clock) return stop();
    if (!input.reportValidity() || !input.value) return;
    input.disabled = true;
    control.textContent = 'Остановить метроном';
    try {
      await audio.metronome(Number(input.value), beat => {
        marks.forEach((mark, index) => mark.classList.toggle('beat-now', beat === index));
      });
    } catch (error) {
      stop();
      onError(error.message);
    }
  });
  const stop = () => {
    audio.stopMetronome();
    marks.forEach(mark => mark.classList.remove('beat-now'));
    input.disabled = false;
    control.textContent = 'Запустить метроном';
  };
  input.addEventListener('change', () => { if (input.value && input.checkValidity()) tempoChanged(Number(input.value)); });
  const row = element('div', null, 'tempo');
  row.append(input, element('span', 'долей в минуту'), control);
  container.append(beats, row);
  return {
    stop,
    reset(bpm) { stop(); input.value = String(bpm); },
    showPattern(firstOnly) {
      marks.forEach((mark, index) => {
        const cue = firstOnly && index !== 0 ? 'Пауза' : 'Щипок';
        mark.replaceChildren(document.createTextNode(String(index + 1)), element('small', cue));
      });
    }
  };
}
