import { button, byId, element, fretboard } from './dom.mjs';

export function createBook(course, openPractice, show) {
  byId('book-title').textContent = course.title;
  byId('book-work').textContent = course.work;
  byId('book-diagram').replaceChildren(fretboard(course.nodes[0].practice.visual, 0));
  const chapter = byId('chapter-select');
  course.nodes.forEach((node, index) => {
    const option = element('option', node.title);
    option.value = index;
    chapter.append(option);
  });
  let current;
  function select(index, focus = false) {
    current = course.nodes[index];
    chapter.value = index;
    byId('node-title').textContent = current.title;
    byId('node-prompt').textContent = current.prompt;
    byId('paragraphs').replaceChildren(...current.paragraphs.map(text => element('p', text)));
    byId('concepts').replaceChildren(...current.concepts.flatMap(concept => [
      element('dt', concept.name), element('dd', concept.definition)
    ]));
    byId('sources').replaceChildren(...current.history.map(id => {
      const source = course.sources[id];
      const item = element('li');
      const link = element('a', source.label);
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      item.append(link);
      return item;
    }));
    byId('contents').replaceChildren(...course.nodes.map((node, position) => {
      const item = element('li');
      const control = button(node.title, () => select(position, true));
      if (position === index) control.setAttribute('aria-current', 'step');
      item.append(control);
      return item;
    }));
    const next = course.nodes[index + 1];
    byId('book-next').replaceChildren(...(next ? [button(`Далее · ${next.title}`, () => select(index + 1, true))] : []));
    if (focus) byId('node-title').focus();
  }
  chapter.onchange = () => select(Number(chapter.value), true);
  byId('practice-open').onclick = () => openPractice(current);
  byId('show-graph').onclick = () => show('graph');
  const name = id => course.nodes.find(node => node.id === id)?.title || 'Участие в целой песне';
  const groups = { logical: 'Связи между действиями', practice: 'Возвращение к песне', history: 'Исторические свидетельства' };
  for (const [kind, title] of Object.entries(groups)) {
    const group = element('section', null, 'panel');
    group.append(element('h2', title));
    for (const edge of course.graph.filter(edge => edge.kind === kind)) {
      const source = kind === 'history' ? course.sources[edge.from] : null;
      const item = element('p');
      if (source) {
        const link = element('a', source.label);
        link.href = source.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        item.append(element('strong', name(edge.to)), element('br'), document.createTextNode(edge.reason + ' '), link);
      } else {
        item.append(element('strong', `${name(edge.from)} → ${name(edge.to)}`), element('br'), document.createTextNode(edge.reason));
      }
      group.append(item);
    }
    byId('graph-edges').append(group);
  }
  select(0);
  return {
    selectNode(id) {
      const index = course.nodes.findIndex(node => node.id === id);
      if (index >= 0) select(index);
      return current;
    },
    current: () => current
  };
}
