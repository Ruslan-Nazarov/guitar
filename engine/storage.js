const KEYS = {
  position: 'guitar_book_position_v1',
  theme: 'guitar_book_theme_v1',
  offlineReady: 'guitar_book_offline_v1'
};

export function saveReadingPosition(state) {
  try {
    localStorage.setItem(KEYS.position, JSON.stringify({
      sectionId: state.sectionId || '',
      scrollRatio: Number(state.scrollRatio || 0),
      anchorId: state.anchorId || '',
      updatedAt: Date.now()
    }));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadReadingPosition() {
  try {
    const raw = localStorage.getItem(KEYS.position);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(KEYS.theme, theme);
  } catch {
    // Ignore
  }
}

export function loadTheme() {
  try {
    return localStorage.getItem(KEYS.theme) || 'auto';
  } catch {
    return 'auto';
  }
}

export function setOfflineReady(ready) {
  try {
    localStorage.setItem(KEYS.offlineReady, ready ? '1' : '0');
  } catch {
    // Ignore
  }
}

export function isOfflineReady() {
  try {
    return localStorage.getItem(KEYS.offlineReady) === '1';
  } catch {
    return false;
  }
}
