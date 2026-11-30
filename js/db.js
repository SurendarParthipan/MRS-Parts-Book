// Local storage (IndexedDB). Everything the app keeps goes through here so the
// cloud sync (js/cloud.js, Supabase) can hook in at one place.
//   items  : { id, cat, name, brand, code, fits, spec, condition, notes, status, soldAt,
//              photos:[{t:'asset',src}|{t:'blob',id}], price:{min,max,who,date,note},
//              history:[…], sales:[{id,amount,date,note}], source:'website'|'me', createdAt, updatedAt }
//   photos : { id, full:Blob, thumb:Blob }
//   kv     : { k, v }   settings (family names, theme, seeded…)

const DB_NAME = 'mrsPartsBook';
let dbp;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore('items', { keyPath: 'id' });
      db.createObjectStore('photos', { keyPath: 'id' });
      db.createObjectStore('kv', { keyPath: 'k' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then(v => { out = v; });
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---- items (kept in memory too, the list is small) ----
let items = null;
const listeners = new Set();
export const onChange = fn => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach(f => f());

// ---- sync tracking: which rows changed on this device since the last cloud push ----
// '__kv:family' / '__kv:catalog' stand for those settings. Deleted items stay in the
// dirty list so the cloud learns about the delete.
export const SYNC_KV = ['family', 'catalog', 'shop'];
const LS_DIRTY = 'mrs-dirty', LS_KVTS = 'mrs-kvts';
const readLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const dirtyMap = () => readLS(LS_DIRTY, {});           // { id: time it changed }
export const dirtyIds = () => Object.keys(dirtyMap());
export function markDirty(ids) {
  const d = readLS(LS_DIRTY, {}), now = Date.now();
  for (const id of ids) d[id] = now;
  localStorage.setItem(LS_DIRTY, JSON.stringify(d));
  syncHook();
}
export function clearDirty(ids) {
  const d = readLS(LS_DIRTY, {});
  for (const id of ids) delete d[id];
  localStorage.setItem(LS_DIRTY, JSON.stringify(d));
}
export const kvTime = k => readLS(LS_KVTS, {})[k] || 0;
const setKvTime = (k, t) => { const m = readLS(LS_KVTS, {}); m[k] = t; localStorage.setItem(LS_KVTS, JSON.stringify(m)); };
let syncHook = () => {};
export const onLocalChange = fn => { syncHook = fn; };

export async function loadItems() {
  if (!items) items = await tx('items', 'readonly', s => req(s.getAll()));
  return items;
}
export const allItems = () => items || [];
export const getItem = id => allItems().find(i => i.id === id);

export async function saveItem(it) {
  const now = Date.now();
  it.updatedAt = now;
  if (!it.createdAt) it.createdAt = now;
  if (!it.id) it.id = uid();
  await tx('items', 'readwrite', s => s.put(it));
  const i = items.findIndex(x => x.id === it.id);
  if (i >= 0) items[i] = it; else items.push(it);
  markDirty([it.id]);
  emit();
  return it;
}

export async function saveMany(list) {
  await tx('items', 'readwrite', s => list.forEach(it => s.put(it)));
  for (const it of list) {
    const i = items.findIndex(x => x.id === it.id);
    if (i >= 0) items[i] = it; else items.push(it);
  }
  if (list.length) markDirty(list.map(it => it.id));
  emit();
}

export async function deleteItem(id) {
  const it = getItem(id);
  if (!it) return;
  const blobIds = (it.photos || []).filter(p => p.t === 'blob').map(p => p.id);
  await tx('items', 'readwrite', s => s.delete(id));
  if (blobIds.length) await tx('photos', 'readwrite', s => blobIds.forEach(b => s.delete(b)));
  items = items.filter(x => x.id !== id);
  markDirty([id]);
  emit();
}

// ---- writes that come FROM the cloud (not marked dirty) ----
export async function putRemote(list) {
  if (!list.length) return;
  await tx('items', 'readwrite', s => list.forEach(it => s.put(it)));
  for (const it of list) {
    const i = items.findIndex(x => x.id === it.id);
    if (i >= 0) items[i] = it; else items.push(it);
  }
}
export async function removeRemote(ids) {
  if (!ids.length) return;
  const gone = new Set(ids);
  const blobIds = items.filter(x => gone.has(x.id)).flatMap(x => (x.photos || []).filter(p => p.t === 'blob').map(p => p.id));
  await tx('items', 'readwrite', s => ids.forEach(id => s.delete(id)));
  if (blobIds.length) await tx('photos', 'readwrite', s => blobIds.forEach(b => s.delete(b)));
  items = items.filter(x => !gone.has(x.id));
}
export async function setKVRemote(k, v, t) {
  kvCache[k] = v;
  await tx('kv', 'readwrite', s => s.put({ k, v }));
  setKvTime(k, t);
}
export const refresh = () => emit();

// ---- photos ----
export const putPhoto = p => tx('photos', 'readwrite', s => s.put(p));
export const getPhoto = id => tx('photos', 'readonly', s => req(s.get(id)));
export const allPhotos = () => tx('photos', 'readonly', s => req(s.getAll()));
export const photoKeys = () => tx('photos', 'readonly', s => req(s.getAllKeys()));
export const deletePhoto = id => tx('photos', 'readwrite', s => s.delete(id));

// ---- settings ----
const kvCache = {};
export async function getKV(k, def) {
  if (k in kvCache) return kvCache[k];
  const r = await tx('kv', 'readonly', s => req(s.get(k)));
  return (kvCache[k] = r ? r.v : def);
}
export async function setKV(k, v) {
  kvCache[k] = v;
  await tx('kv', 'readwrite', s => s.put({ k, v }));
  if (SYNC_KV.includes(k)) { setKvTime(k, Date.now()); markDirty(['__kv:' + k]); }
  emit();
}

export async function wipeAll() {
  await tx('items', 'readwrite', s => s.clear());
  await tx('photos', 'readwrite', s => s.clear());
  items = [];
  // the cloud copy is untouched; forget sync progress so it downloads again
  localStorage.removeItem(LS_DIRTY); localStorage.removeItem('mrs-lastpull'); localStorage.removeItem('mrs-up');
  emit();
}

// ask the browser not to clear our data when storage is low
export const persist = () => navigator.storage?.persist?.().catch(() => {});
