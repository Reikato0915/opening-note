// 端末の中の保管。中身は暗号化して localStorage に、鍵は取り出せない形で IndexedDB に置く。
import { seal, unseal } from './sealed.js';

const DB = 'opening-note';
const STORE = 'keys';
const PREFIX = 'opening-note.';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(mode, run) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const loadKey = () => withStore('readonly', (s) => s.get('main'));
export const saveKey = (key) => withStore('readwrite', (s) => s.put(key, 'main'));

/** 同じ名前への書き込みは順番に行う。続けて打った文字が、古い内容で上書きされるのを防ぐ */
const queues = new Map();
export function put(key, name, value) {
  const run = (queues.get(name) ?? Promise.resolve()).then(async () => localStorage.setItem(PREFIX + name, await seal(key, value)));
  queues.set(name, run.catch(() => {}));
  return run;
}

export async function get(key, name, fallback) {
  const text = localStorage.getItem(PREFIX + name);
  if (text === null) return fallback;
  try {
    return await unseal(key, text);
  } catch {
    return fallback;
  }
}
