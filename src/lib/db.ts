export type Clip = { id: string; created: number; title: string; text: string; voice: string; seconds: number; bytes: number; blob: Blob };
const KEEP = 30;
let dbp: Promise<IDBDatabase> | null = null;
function open() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('texttovoice', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('clips', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
const run = async <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  return new Promise((res, rej) => { const q = f(db.transaction('clips', mode).objectStore('clips')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
};
export async function listClips(): Promise<Clip[]> { try { return ((await run('readonly', (s) => s.getAll())) as Clip[]).sort((a, b) => b.created - a.created); } catch { return []; } }
export async function saveClip(c: Clip) {
  await run('readwrite', (s) => s.put(c));
  const all = await listClips(); for (const old of all.slice(KEEP)) await run('readwrite', (s) => s.delete(old.id));
}
export const deleteClip = (id: string) => run('readwrite', (s) => s.delete(id));
export const clearClips = () => run('readwrite', (s) => s.clear());
