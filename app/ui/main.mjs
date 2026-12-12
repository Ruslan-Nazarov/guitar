import { openJournal } from '../core/journal.mjs';
import { createBook } from './book.mjs';
import { byId } from './dom.mjs';
import { createJournal } from './journal.mjs';
import { createPairingView } from './pair.mjs';
import { createPractice } from './practice.mjs';
import { createTools } from './tools.mjs';

async function start() {
  const response = await fetch('/content/osen.json');
  if (!response.ok) throw Error('Материал книги недоступен.');
  const course = await response.json();
  let database;
  function getJournal() {
    if (!database) database = openJournal().catch(error => { database = null; throw error; });
    return database;
  }

  let currentView;
  const views = Array.from(document.querySelectorAll('.view'));
  const navigation = [...document.querySelectorAll('nav button')];
  const practice = createPractice(course, getJournal, show);
  const book = createBook(course, practice.open, show);
  const journal = createJournal(getJournal, course);
  const tools = createTools();
  const pair = createPairingView(book.current, offer => {
    const node = book.selectNode(offer.nodeId);
    if (offer.module === 'practice') return practice.open(node);
    if (offer.module === 'tuner' || offer.module === 'pulse') {
      show('tools');
      if (offer.module === 'pulse') tools.openMetronome();
    } else show(offer.module);
  });

  function show(view) {
    if (currentView === 'journal' && view !== 'journal') journal.clear();
    if (currentView === 'tools' && view !== 'tools') tools.stop();
    currentView = view;
    views.forEach(item => { item.hidden = item.id !== view; });
    byId('site-header').hidden = view === 'practice' || view === 'reflection';
    navigation.forEach(control => {
      if (control.dataset.view === view) control.setAttribute('aria-current', 'page');
      else control.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    const heading = byId(view).querySelector('h1[tabindex]');
    if (heading) heading.focus({ preventScroll: true });
    if (view === 'journal') void journal.render();
    if (view === 'pair') pair.show();
  }

  for (const control of document.querySelectorAll('[data-view]')) {
    control.onclick = () => show(control.dataset.view);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (currentView === 'practice') practice.suspend();
    if (currentView === 'tools') tools.stop();
  });
  window.papandaBack = () => {
    if (currentView === 'practice') { void practice.finish(); return true; }
    if (currentView === 'reflection') return true;
    if (currentView === 'book') return false;
    show('book');
    return true;
  };
  byId('boot-message').hidden = true;
  show('book');
}

start().catch(error => { byId('boot-message').textContent = `Не удалось открыть приложение. ${error.message}`; });
