import { formatDuration, importSessions, listSessions, loadClip, readLegacyJournal } from '../core/journal.mjs';
import { button, byId, element } from './dom.mjs';

export function createJournal(getDatabase, course) {
  const urls = new Set();
  let generation = 0;
  function clear() {
    generation++;
    byId('entries').replaceChildren();
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
  }

  function addText(item, label, value) {
    if (!value) return;
    const paragraph = element('p');
    paragraph.append(element('strong', label), document.createElement('br'), document.createTextNode(value));
    item.append(paragraph);
  }

  function showEntry(db, entry, current) {
    const item = element('article', null, 'entry panel');
    const date = new Date(entry.endedAt).toLocaleString('ru-RU');
    item.append(element('h2', entry.title), element('p', `${date} · ${formatDuration(entry.seconds)}`, 'entry-meta'));
    const tempo = entry.bpm ? ` · ${entry.bpm} долей в минуту` : '';
    if (entry.condition) item.append(element('p', entry.condition + tempo));
    if (entry.pattern) addText(item, 'Учебный рисунок', entry.pattern === 'first' ? 'Первая доля и три паузы' : 'Щипок на каждой доле');
    addText(item, 'Фонограмма', entry.referenceName);
    addText(item, 'Наблюдение', entry.reflection.note);
    addText(item, 'Затруднение', entry.reflection.observation);
    addText(item, 'Проверка и предпринятое действие', entry.reflection.intervention);
    addText(item, 'Результат повтора', entry.reflection.outcome);
    for (const help of entry.help) {
      const details = element('details');
      details.append(element('summary', help.observation),
        element('p', `Возможная причина. ${help.hypothesis}`), element('p', help.check), element('p', help.action));
      item.append(details);
    }
    if (entry.samples.length) {
      const details = element('details');
      const list = element('ul');
      for (const sample of entry.samples) {
        const pitch = sample.hz === null ? 'высота не определена' : `${sample.hz.toFixed(1)} Гц`;
        const position = sample.fret ? `лад ${sample.fret}` : 'открытая';
        list.append(element('li', `${formatDuration(sample.atSeconds)} · струна ${sample.string}, ${position} · ${pitch} · ${sample.level.toFixed(1)} дБFS`));
      }
      details.append(element('summary', `Измерения (${entry.samples.length})`), list);
      item.append(details);
    }
    entry.clips.forEach((clip, index) => {
      const control = button(`Открыть запись ${index + 1}`, async () => {
        control.disabled = true;
        try {
          const result = await loadClip(db, clip.id);
          if (current !== generation) return;
          if (!result) throw Error('Файл записи отсутствует.');
          const media = element('audio');
          media.controls = true;
          const url = URL.createObjectURL(result.blob);
          urls.add(url);
          media.src = url;
          media.setAttribute('aria-label', `Запись ${index + 1}`);
          control.replaceWith(media);
          media.focus();
        } catch (error) {
          control.textContent = error.message;
          control.disabled = false;
        }
      });
      item.append(control);
    });
    return item;
  }

  async function render() {
    clear();
    const current = generation;
    const summary = byId('journal-summary');
    summary.textContent = 'Читаем локальный дневник…';
    try {
      const db = await getDatabase();
      const entries = await listSessions(db);
      if (current !== generation) return;
      entries.sort((a, b) => b.endedAt.localeCompare(a.endedAt));
      const seconds = entries.reduce((total, entry) => total + entry.seconds, 0);
      summary.textContent = entries.length ? `Занятий: ${entries.length} · суммарный интервал практики: ${formatDuration(seconds)}`
        : 'Здесь появятся сохранённые занятия.';
      byId('entries').replaceChildren(...entries.map(entry => showEntry(db, entry, current)));
    } catch (error) {
      if (current === generation) summary.textContent = `Дневник недоступен. ${error.message}`;
    }
  }

  byId('import-legacy').onchange = async event => {
    const input = event.target;
    const [file] = input.files;
    if (!file) return;
    const status = byId('import-status');
    input.disabled = true;
    try {
      if (file.size > 8 * 1024 * 1024) throw Error('Размер экспорта превышает 8 МБ.');
      const entries = readLegacyJournal(JSON.parse(await file.text()), course);
      const added = await importSessions(await getDatabase(), entries);
      status.textContent = `Добавлено занятий: ${added}. Повторных записей: ${entries.length - added}.`;
      if (!byId('journal').hidden) await render();
    } catch (error) {
      status.textContent = `Импорт не выполнен. ${error.message}`;
    } finally {
      input.value = '';
      input.disabled = false;
    }
  };

  return { clear, render };
}
