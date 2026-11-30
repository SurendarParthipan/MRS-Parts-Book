// Cloud sync with your own free Supabase project (PC <-> phone).
// Plain REST calls, no library. The app always works offline first; this file
// copies changes up and down whenever there is internet.
//
//   table   public.items  (user_id, id, data jsonb, updated_at bigint, deleted, synced_at)
//           one row per model, plus '__kv:family' and '__kv:catalog' for your lists
//   storage bucket 'photos'  ->  {your user id}/{photo id}.jpg and {photo id}_t.jpg
//
// Rule when the same model was changed on both devices: the newest change wins.
import * as db from './db.js';

const LS_CONF = 'mrs-cloud', LS_SES = 'mrs-session', LS_PULL = 'mrs-lastpull', LS_UP = 'mrs-up', LS_LAST = 'mrs-lastsync';
const j = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const put = (k, v) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)));

// ---------- setup ----------
export const conf = () => j(LS_CONF, null);
export function setConf(url, key) {
  url = String(url || '').trim().replace(/\/+$/, '').replace(/\/(rest|auth)\/v1.*$/, '');
  key = String(key || '').trim();
  if (!/^https:\/\/[\w.-]+$/.test(url)) throw new Error('The Project URL should look like https://abcd1234.supabase.co');
  if (key.length < 20) throw new Error('The key looks too short — copy the whole anon / publishable key');
  put(LS_CONF, { url, key });
}
export const session = () => j(LS_SES, null);
export const connected = () => !!(conf() && session());
export const setupLink = () => {
  const c = conf();
  return c ? `${location.origin}${location.pathname}#/connect?u=${encodeURIComponent(c.url)}&k=${encodeURIComponent(c.key)}` : '';
};

// ---------- status ----------
let status = { state: connected() ? 'idle' : 'off', last: +localStorage.getItem(LS_LAST) || 0, error: '' };
const subs = new Set();
export const onStatus = fn => (subs.add(fn), () => subs.delete(fn));
const setStatus = p => { status = { ...status, ...p }; subs.forEach(f => f(getStatus())); };
export const getStatus = () => ({ ...status, pending: db.dirtyIds().length, email: session()?.user?.email || '' });

// ---------- http ----------
async function call(path, { method = 'GET', body, headers = {}, auth = true, raw = false } = {}) {
  const c = conf();
  if (!c) throw new Error('Cloud is not set up');
  const h = { apikey: c.key, ...headers };
  if (auth) h.Authorization = 'Bearer ' + (await token());
  if (body !== undefined && !(body instanceof Blob)) { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
  let r;
  try { r = await fetch(c.url + path, { method, headers: h, body }); }
  catch { throw new Error(navigator.onLine ? 'Could not reach Supabase — check the Project URL' : 'No internet'); }
  if (!r.ok) {
    let m = 'Error ' + r.status;
    try { const e = await r.json(); m = e.msg || e.message || e.error_description || e.error || m; } catch { }
    if (/relation .*items.* does not exist|Could not find the table/i.test(m)) m = 'The table is missing — run the setup SQL (step 2)';
    if (/Invalid API key|No API key/i.test(m)) m = 'The key is wrong — copy the anon / publishable key again';
    if (/Invalid login credentials/i.test(m)) m = 'Wrong email or password';
    if (/already registered/i.test(m)) m = 'That email already has an account — tap Sign in instead';
    const err = new Error(m); err.status = r.status; throw err;
  }
  if (raw) return r;
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

function saveSession(s) {
  put(LS_SES, { access: s.access_token, refresh: s.refresh_token, exp: Date.now() + (s.expires_in || 3600) * 1000, user: { id: s.user.id, email: s.user.email } });
}
let refreshing = null;
async function token() {
  const s = session();
  if (!s) throw new Error('Not signed in');
  if (Date.now() < s.exp - 60000) return s.access;
  refreshing ||= (async () => {
    try {
      const res = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh }, auth: false });
      saveSession(res);
    } catch (e) {
      if (e.status === 400 || e.status === 401) { put(LS_SES, null); setStatus({ state: 'off', error: 'You were signed out — please sign in again' }); }
      throw e;
    } finally { refreshing = null; }
  })();
  await refreshing;
  return session().access;
}

// ---------- sign in / out ----------
export async function signIn(email, password, create = false) {
  const res = await call(create ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password',
    { method: 'POST', body: { email: email.trim(), password }, auth: false });
  if (!res?.access_token) {
    if (create) throw new Error('Account made, but Supabase wants the email confirmed. Click the link in your email (or turn off "Confirm email", step 3), then tap Sign in.');
    throw new Error('Could not sign in');
  }
  const prev = session()?.user?.id;
  saveSession(res);
  if (prev !== res.user.id) { put(LS_PULL, null); put(LS_UP, null); }
  // everything on this device is offered to the cloud once; the newest copy wins
  db.markDirty([...db.allItems().map(i => i.id), ...db.SYNC_KV.map(k => '__kv:' + k)]);
  setStatus({ state: 'idle', error: '' });
  begin();
  return sync();
}
export function signOut() {
  put(LS_SES, null);
  setStatus({ state: 'off', error: '' });
}
export function forget() { signOut(); put(LS_CONF, null); put(LS_PULL, null); put(LS_UP, null); }

// ---------- sync ----------
let running = null, again = false, onRemote = () => {};
export function sync() {
  if (!connected()) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => { do { again = false; await syncOnce(); } while (again); })().finally(() => (running = null));
  return running;
}

async function syncOnce() {
  if (!navigator.onLine) return setStatus({ state: 'offline' });
  setStatus({ state: 'syncing', error: '' });
  try {
    const changed = await pull();
    await push();
    await pushPhotos();
    localStorage.setItem(LS_LAST, Date.now());
    setStatus({ state: 'idle', last: Date.now() });
    if (changed) await onRemote();
  } catch (e) {
    setStatus({ state: !connected() ? 'off' : navigator.onLine ? 'error' : 'offline', error: e.message });
  }
}

const isUntouchedWebsite = it => it.source === 'website' && !it.price?.min && !(it.history || []).length && !(it.sales || []).length && !it.status;
const codeKey = it => `${it.cat}|${String(it.code || it.name).toUpperCase()}`;

async function pull() {
  const first = !localStorage.getItem(LS_PULL);
  const since = localStorage.getItem(LS_PULL) || '1970-01-01T00:00:00Z';
  const dirty = db.dirtyMap();
  const ups = [], dels = [], kvs = [], settled = [], seen = new Set();
  let max = since, off = 0, page;
  do {
    page = await call(`/rest/v1/items?select=id,data,updated_at,deleted,synced_at&synced_at=gte.${encodeURIComponent(since)}&order=synced_at.asc,id.asc&limit=500&offset=${off}`);
    off += page.length;
    for (const r of page) {
      if (r.synced_at > max) max = r.synced_at;
      seen.add(r.id);
      const rt = +r.updated_at || 0;
      if (r.id.startsWith('__kv:')) {
        const k = r.id.slice(5), lt = db.kvTime(k);
        if (rt > lt && !r.deleted && r.data != null) { kvs.push([k, r.data, rt]); settled.push(r.id); }
        else if (rt === lt) settled.push(r.id);
        continue;
      }
      const local = db.getItem(r.id);
      const lt = local ? local.updatedAt || 0 : dirty[r.id] || 0;
      if (rt > lt) {
        if (r.deleted) { if (local) dels.push(r.id); }
        else if (r.data) ups.push(r.data);
        settled.push(r.id);
      } else if (rt === lt) settled.push(r.id);
    }
  } while (page.length === 500);

  // first time on a new device: drop its own copy of the website engines when the cloud already has them
  if (first && ups.length) {
    const remote = new Set(ups.map(codeKey));
    const dupes = db.allItems().filter(it => !seen.has(it.id) && isUntouchedWebsite(it) && remote.has(codeKey(it))).map(it => it.id);
    dels.push(...dupes); settled.push(...dupes);
  }

  await db.putRemote(ups);
  await db.removeRemote(dels);
  for (const [k, v, t] of kvs) await db.setKVRemote(k, v, t);
  db.clearDirty(settled);
  localStorage.setItem(LS_PULL, max);
  return !!(ups.length || dels.length || kvs.length);
}

async function push() {
  const map = db.dirtyMap(), ids = Object.keys(map);
  if (!ids.length) return;
  const user = session().user.id, rows = [], skip = [];
  for (const id of ids) {
    if (id.startsWith('__kv:')) {
      const k = id.slice(5), v = await db.getKV(k, null);
      if (v == null) { skip.push(id); continue; }
      rows.push({ user_id: user, id, data: v, updated_at: db.kvTime(k) || map[id], deleted: false });
    } else {
      const it = db.getItem(id);
      rows.push(it ? { user_id: user, id, data: it, updated_at: it.updatedAt || map[id], deleted: false }
        : { user_id: user, id, data: null, updated_at: map[id], deleted: true });
    }
  }
  db.clearDirty(skip);
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    await call('/rest/v1/items?on_conflict=user_id,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: chunk });
    const now = db.dirtyMap(); // anything edited again while uploading stays dirty
    db.clearDirty(chunk.map(r => r.id).filter(id => now[id] === map[id]));
    setStatus({});
  }
}

const photoPath = (id, thumb, read) => `/storage/v1/object/${read ? 'authenticated/' : ''}photos/${session().user.id}/${id}${thumb ? '_t' : ''}.jpg`;

async function pushPhotos() {
  const up = new Set(j(LS_UP, []));
  const keys = (await db.photoKeys()).filter(k => !up.has(k));
  for (const k of keys) {
    const p = await db.getPhoto(k);
    if (!p) continue;
    const send = (blob, t) => call(photoPath(k, t), { method: 'POST', headers: { 'x-upsert': 'true', 'Content-Type': blob.type || 'image/jpeg' }, body: blob, raw: true });
    await send(p.full, false);
    if (p.thumb) await send(p.thumb, true);
    up.add(k); put(LS_UP, [...up]);
  }
}

// a photo this device has not got yet (added on the other device): download it once
const fetching = new Map();
export function fetchPhoto(id) {
  if (!connected() || !navigator.onLine) return null;
  if (!fetching.has(id)) {
    fetching.set(id, (async () => {
      const get = t => call(photoPath(id, t, true), { raw: true }).then(r => r.blob()).catch(() => null);
      const [thumb, full] = await Promise.all([get(true), get(false)]);
      if (!full && !thumb) { setTimeout(() => fetching.delete(id), 30000); return null; }
      const rec = { id, full: full || thumb, thumb: thumb || null };
      await db.putPhoto(rec);
      const up = new Set(j(LS_UP, [])); up.add(id); put(LS_UP, [...up]);
      return rec;
    })());
  }
  return fetching.get(id);
}

// ---------- start ----------
let begun = false, timer;
function begin() {
  if (begun) return;
  begun = true;
  addEventListener('online', () => sync());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 60000);
}
export function initCloud({ onRemoteChange } = {}) {
  if (onRemoteChange) onRemote = onRemoteChange;
  db.onLocalChange(() => { setStatus({}); if (connected()) { clearTimeout(timer); timer = setTimeout(sync, 2000); } });
  if (connected()) { begin(); sync(); }
}

// ---------- the SQL the user runs once in Supabase ----------
export const SETUP_SQL = `-- MRS Parts Book: run this once in Supabase -> SQL Editor -> New query -> Run
create table if not exists public.items (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  id         text not null,
  data       jsonb,
  updated_at bigint not null default 0,
  deleted    boolean not null default false,
  synced_at  timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists items_synced on public.items (user_id, synced_at);
grant select, insert, update, delete on public.items to authenticated;
alter table public.items enable row level security;
drop policy if exists "own rows" on public.items;
create policy "own rows" on public.items for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- newest change wins, and every change gets a fresh synced_at so the other device sees it
create or replace function public.items_touch() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    new.data = old.data;
    new.updated_at = old.updated_at;
    new.deleted = old.deleted;
  end if;
  new.synced_at = now();
  return new;
end $$;
drop trigger if exists items_touch on public.items;
create trigger items_touch before insert or update on public.items
  for each row execute function public.items_touch();

-- private photo storage: each account can only see its own folder
insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
  on conflict (id) do nothing;
drop policy if exists "photos read"   on storage.objects;
drop policy if exists "photos add"    on storage.objects;
drop policy if exists "photos change" on storage.objects;
drop policy if exists "photos remove" on storage.objects;
create policy "photos read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos add" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos change" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos remove" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
`;
