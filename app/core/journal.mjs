const databaseName = 'papanda-guitar-public';
const sessionStore = 'sessions';
const clipStore = 'clips';

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function openJournal() {
  const request = indexedDB.open(databaseName, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(sessionStore, { keyPath: 'id' });
    request.result.createObjectStore(clipStore, { keyPath: 'id' });
  };
  return requestResult(request);
}

export function saveSession(db, session, clips) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([sessionStore, clipStore], 'readwrite');
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || Error('Сохранение прервано.'));
    try {
      transaction.objectStore(sessionStore).add(session);
      for (const clip of clips) transaction.objectStore(clipStore).add(clip);
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

export function listSessions(db) {
  return requestResult(db.transaction(sessionStore).objectStore(sessionStore).getAll());
}

export function loadClip(db, id) {
  return requestResult(db.transaction(clipStore).objectStore(clipStore).get(id));
}

export function formatDuration(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function readLegacyJournal(data, course) {
  if (!data || data.version !== 1 || !Array.isArray(data.entries)) throw Error('Ожидается экспорт дневника из версии 0.1.');
  return data.entries.map(entry => {
    if (!entry || typeof entry.id !== 'string' || !entry.id || entry.id.length > 100
      || typeof entry.note !== 'string' || entry.note.length > 2000
      || !Number.isInteger(entry.step) || !course.nodes[entry.step]
      || !Number.isFinite(entry.seconds) || entry.seconds < 0 || entry.seconds > 86400
      || typeof entry.date !== 'string' || !Number.isFinite(Date.parse(entry.date))) {
      throw Error('В экспорте есть запись с неверными данными.');
    }
    const node = course.nodes[entry.step];
    return {
      id: `v1:${entry.id}`, courseId: course.id, nodeId: node.id, title: node.title,
      endedAt: new Date(entry.date).toISOString(), seconds: Math.round(entry.seconds),
      reflection: { note: entry.note }, samples: [], clips: [], help: []
    };
  });
}

export function importSessions(db, entries) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(sessionStore, 'readwrite');
    const store = transaction.objectStore(sessionStore);
    let added = 0;
    transaction.oncomplete = () => resolve(added);
    transaction.onabort = () => reject(transaction.error);
    for (const entry of entries) {
      const request = store.add(entry);
      request.onsuccess = () => { added++; };
      request.onerror = event => {
        if (request.error.name === 'ConstraintError') {
          event.preventDefault();
          event.stopPropagation();
        }
      };
    }
  });
}
