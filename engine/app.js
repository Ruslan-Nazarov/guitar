import { parseMarkdown } from './markdown.js';
import { mountModels } from './models.js';
import {
  isOfflineReady,
  loadReadingPosition,
  loadTheme,
  saveReadingPosition,
  saveTheme,
  setOfflineReady
} from './storage.js';

const el = {
  sidebar: document.getElementById('sidebar'),
  sidebarBackdrop: document.getElementById('sidebar-backdrop'),
  tocToggle: document.getElementById('toc-toggle'),
  sidebarClose: document.getElementById('sidebar-close'),
  tocNav: document.getElementById('toc-nav'),
  chapterContent: document.getElementById('chapter-content'),
  chapterPager: document.getElementById('chapter-pager'),
  topbarTitle: document.getElementById('topbar-section-title'),
  progressFill: document.getElementById('reader-progress-fill'),
  progressSummary: document.getElementById('progress-summary'),
  offlineStatus: document.getElementById('offline-status'),
  cacheAllBtn: document.getElementById('cache-all-btn'),
  themeToggle: document.getElementById('theme-toggle')
};

const state = {
  manifest: null,
  currentId: '',
  sectionCache: new Map(),
  cleanupModels: null,
  headings: []
};

function applyTheme(theme) {
  if (theme === 'dark' || theme === 'light') {
    document.documentElement.setAttribute('data-theme', theme);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const effectiveDark = current === 'dark' || (!current && prefersDark);
  const next = effectiveDark ? 'light' : 'dark';
  applyTheme(next);
  saveTheme(next);
}

const wideLayout = window.matchMedia('(min-width: 1024px) and (orientation: landscape)');
const shell = document.getElementById('app-shell');
let dockedOpen = true;
try { dockedOpen = localStorage.getItem('guitar_toc_docked') !== 'closed'; } catch {}

function setSidebarOpen(open, remember = true) {
  if (wideLayout.matches && remember) {
    dockedOpen = open;
    try { localStorage.setItem('guitar_toc_docked', open ? 'open' : 'closed'); } catch {}
  }
  shell.classList.toggle('toc-collapsed', wideLayout.matches && !open);
  el.sidebar.classList.toggle('is-open', open);
  el.sidebarBackdrop.hidden = wideLayout.matches || !open;
  el.sidebar.inert = !open;
  el.tocToggle.setAttribute('aria-expanded', String(open));
}
function closeOverlayToc() {
  if (!wideLayout.matches) setSidebarOpen(false);
}
function resetTocLayout() {
  setSidebarOpen(wideLayout.matches && dockedOpen, false);
}

function updateOnlineBadge() {
  const online = navigator.onLine;
  const cached = isOfflineReady();
  el.offlineStatus.classList.remove('is-offline', 'is-cached');
  if (!online) {
    el.offlineStatus.textContent = cached ? 'Офлайн (готово)' : 'Нет сети';
    el.offlineStatus.classList.add('is-offline');
  } else if (cached) {
    el.offlineStatus.textContent = 'Готово к офлайну';
    el.offlineStatus.classList.add('is-cached');
  } else {
    el.offlineStatus.textContent = 'Онлайн';
  }
}

async function fetchSection(section) {
  if (state.sectionCache.has(section.id)) {
    return state.sectionCache.get(section.id);
  }

  let sectionData = {};
  if (section.json) {
    try {
      const jsonRes = await fetch(section.json);
      if (jsonRes.ok) sectionData = await jsonRes.json();
    } catch {
      // Optional JSON
    }
  }

  const mdRes = await fetch(section.md);
  if (!mdRes.ok) {
    throw new Error(`Не удалось загрузить раздел: ${section.md}`);
  }
  const mdText = await mdRes.text();
  const parsed = parseMarkdown(mdText, sectionData);
  const entry = { section, sectionData, parsed };
  state.sectionCache.set(section.id, entry);
  return entry;
}

function renderToc() {
  if (!state.manifest) return;
  const frag = document.createDocumentFragment();

  state.manifest.sections.forEach((sec, idx) => {
    const wrap = document.createElement('div');
    wrap.className = 'toc-section';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `toc-link${sec.id === state.currentId ? ' is-active' : ''}`;
    btn.innerHTML = `<span class="toc-num">${String(idx + 1).padStart(2, '0')}</span><span>${sec.title}</span>${sec.status === 'awaiting-source' ? '<span class="toc-badge">ожидает</span>' : ''}`;
    btn.addEventListener('click', () => {
      openSection(sec.id, { scrollToTop: true });
      closeOverlayToc();
    });
    wrap.appendChild(btn);

    if (sec.id === state.currentId && state.headings.length > 0) {
      const ul = document.createElement('ul');
      ul.className = 'toc-sublist';
      state.headings
        .filter((h) => h.level === 2)
        .forEach((h) => {
          const li = document.createElement('li');
          const a = document.createElement('a');
          a.className = 'toc-sublink';
          a.href = `#${h.id}`;
          a.textContent = h.title;
          a.addEventListener('click', (e) => {
            e.preventDefault();
            const target = document.getElementById(h.id);
            if (target) target.scrollIntoView({ behavior: 'smooth' });
            closeOverlayToc();
          });
          li.appendChild(a);
          ul.appendChild(li);
        });
      wrap.appendChild(ul);
    }

    frag.appendChild(wrap);
  });

  el.tocNav.replaceChildren(frag);
}

function renderPager(currentIndex) {
  const sections = state.manifest.sections;
  const prev = currentIndex > 0 ? sections[currentIndex - 1] : null;
  const next = currentIndex < sections.length - 1 ? sections[currentIndex + 1] : null;

  const frag = document.createDocumentFragment();
  if (prev) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pager-btn';
    btn.innerHTML = `<span class="pager-dir">← Предыдущий раздел</span><span class="pager-title">${prev.title}</span>`;
    btn.addEventListener('click', () => openSection(prev.id, { scrollToTop: true }));
    frag.appendChild(btn);
  }
  if (next) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pager-btn';
    btn.innerHTML = `<span class="pager-dir">Следующий раздел →</span><span class="pager-title">${next.title}</span>`;
    btn.addEventListener('click', () => openSection(next.id, { scrollToTop: true }));
    frag.appendChild(btn);
  }
  el.chapterPager.replaceChildren(frag);
}

function updateScrollProgress() {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  el.progressFill.style.width = `${(ratio * 100).toFixed(1)}%`;

  if (state.currentId) {
    saveReadingPosition({ sectionId: state.currentId, scrollRatio: ratio });
    el.progressSummary.textContent = `Прочитано в разделе: ${Math.round(ratio * 100)}%`;
  }
}

async function openSection(sectionId, opts = {}) {
  const sections = state.manifest.sections;
  const idx = sections.findIndex((s) => s.id === sectionId);
  const section = idx >= 0 ? sections[idx] : sections[0];
  if (!section) return;

  if (state.cleanupModels) {
    state.cleanupModels();
    state.cleanupModels = null;
  }

  state.currentId = section.id;
  el.topbarTitle.textContent = section.title;
  el.chapterContent.innerHTML = '<div class="loading-state">Загрузка раздела…</div>';

  try {
    const { sectionData, parsed } = await fetchSection(section);
    state.headings = parsed.headings;

    const kicker = section.kicker || sectionData.kicker || `Раздел ${idx + 1}`;
    el.chapterContent.innerHTML = `<div class="chapter-kicker">${kicker}</div>${parsed.html}`;
    if (Number.isInteger(section.revision) && section.revision > 0 && /^\d{4}-\d{2}-\d{2}$/.test(section.updatedAt || '')) {
      const [year, month, day] = section.updatedAt.split('-');
      const meta = document.createElement('p');
      meta.className = 'chapter-revision';
      meta.append(document.createTextNode(`Рабочая редакция ${section.revision} · Обновлено: `));
      const time = document.createElement('time');
      time.dateTime = section.updatedAt;
      time.textContent = `${day}.${month}.${year}`;
      meta.append(time);
      el.chapterContent.querySelector('.chapter-kicker').after(meta);
    }
    state.cleanupModels = mountModels(el.chapterContent, parsed.models);

    renderToc();
    renderPager(idx >= 0 ? idx : 0);

    if (opts.scrollRatio && opts.scrollRatio > 0) {
      requestAnimationFrame(() => {
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo({ top: maxScroll * opts.scrollRatio, behavior: 'instant' });
        updateScrollProgress();
      });
    } else if (opts.scrollToTop) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      updateScrollProgress();
    } else {
      updateScrollProgress();
    }

    history.replaceState(null, '', `#${encodeURIComponent(section.id)}`);
  } catch (err) {
    el.chapterContent.innerHTML = `<div class="callout callout--important"><div class="callout-title">Ошибка загрузки</div><p>${err.message}</p></div>`;
  }
}

async function cacheAllSections() {
  if (!state.manifest) return;
  el.cacheAllBtn.disabled = true;
  el.cacheAllBtn.textContent = 'Сохранение…';

  try {
    for (const sec of state.manifest.sections) {
      await fetchSection(sec);
    }
    setOfflineReady(true);
    el.cacheAllBtn.textContent = 'Сохранено';
    el.cacheAllBtn.classList.add('is-active');
    updateOnlineBadge();
  } catch {
    el.cacheAllBtn.textContent = 'Повторить';
  } finally {
    el.cacheAllBtn.disabled = false;
  }
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js');
  } catch {
    // Ignore SW registration error on unsupported origins
  }
}

async function init() {
  applyTheme(loadTheme());
  updateOnlineBadge();
  registerServiceWorker();

  resetTocLayout();
  if (wideLayout.addEventListener) wideLayout.addEventListener('change', resetTocLayout);
  else if (wideLayout.addListener) wideLayout.addListener(resetTocLayout);
  el.tocToggle.addEventListener('click', () => setSidebarOpen(!el.sidebar.classList.contains('is-open')));
  el.sidebarClose.addEventListener('click', () => setSidebarOpen(false));
  el.sidebarBackdrop.addEventListener('click', () => setSidebarOpen(false));
  el.themeToggle.addEventListener('click', toggleTheme);
  el.cacheAllBtn.addEventListener('click', cacheAllSections);

  window.addEventListener('online', updateOnlineBadge);
  window.addEventListener('offline', updateOnlineBadge);

  let scrollTimer = 0;
  window.addEventListener('scroll', () => {
    if (scrollTimer) return;
    scrollTimer = window.setTimeout(() => {
      scrollTimer = 0;
      updateScrollProgress();
    }, 120);
  }, { passive: true });

  const res = await fetch('content/manifest.json', { cache: 'no-cache' });
  state.manifest = await res.json();

  const hashId = decodeURIComponent(location.hash.replace(/^#/, ''));
  const saved = loadReadingPosition();
  const initialId =
    (hashId && state.manifest.sections.some((s) => s.id === hashId) && hashId) ||
    (saved && saved.sectionId && state.manifest.sections.some((s) => s.id === saved.sectionId) && saved.sectionId) ||
    state.manifest.sections[0]?.id;

  const restoreRatio = saved && saved.sectionId === initialId && !hashId ? saved.scrollRatio : 0;
  await openSection(initialId, { scrollRatio: restoreRatio });
}

init();
