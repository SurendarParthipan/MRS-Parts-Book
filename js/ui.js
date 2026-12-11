import { icon } from './icons.js';
import { getPhoto, putPhoto, uid } from './db.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- toast ----------
export function toast(msg, { action, onAction, ms = 3200 } = {}) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `${icon('check', 18)}<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  $('#toasts').append(t);
  const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 300); };
  if (action) t.querySelector('button').onclick = () => { onAction?.(); close(); };
  setTimeout(close, ms);
}

// ---------- sheet (modal on desktop, bottom sheet on phone) ----------
const stack = [];
export function sheet({ title, body, foot, wide, cls = '', onClose }) {
  const o = document.createElement('div');
  o.className = 'overlay';
  o.innerHTML = `<div class="scrim"></div>
    <div class="sheet ${wide ? 'wide' : ''} ${cls}" role="dialog" aria-modal="true">
      <div class="grab"></div>
      ${title != null ? `<div class="sheet-h"><h2>${esc(title)}</h2><button class="icon-btn" data-x aria-label="Close">${icon('close')}</button></div>` : ''}
      <div class="sheet-b">${body || ''}</div>
      ${foot ? `<div class="sheet-f">${foot}</div>` : ''}
    </div>`;
  $('#layer').append(o);
  document.body.style.overflow = 'hidden';
  const api = {
    el: o.querySelector('.sheet'),
    close(v) {
      if (o.classList.contains('out')) return;
      o.classList.add('out');
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      if (!stack.length) document.body.style.overflow = '';
      setTimeout(() => o.remove(), 260);
      onClose?.(v);
    },
  };
  o.querySelector('.scrim').onclick = () => api.close();
  o.querySelectorAll('[data-x]').forEach(b => (b.onclick = () => api.close()));
  stack.push(api);
  // swipe the grab handle down to close on phone
  const grab = o.querySelector('.grab, .sheet-h');
  let y0 = null;
  grab?.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
  grab?.addEventListener('touchmove', e => {
    if (y0 == null) return; const dy = e.touches[0].clientY - y0;
    if (dy > 0) api.el.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  grab?.addEventListener('touchend', e => {
    const dy = e.changedTouches[0].clientY - (y0 ?? 0); y0 = null;
    if (dy > 90) api.close(); else api.el.style.transform = '';
  });
  if (matchMedia('(pointer: fine)').matches) setTimeout(() => o.querySelector('[autofocus]')?.focus(), 60);
  return api;
}
export const topSheet = () => stack[stack.length - 1];
document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) { e.preventDefault(); topSheet().close(); } });

// with `cancel` given: resolves true (ok), false (cancel button) or null (closed)
export function confirmBox({ title, text, ok = 'Delete', danger = true, cancel }) {
  return new Promise(res => {
    const s = sheet({
      title, body: `<p class="muted" style="margin:0">${esc(text)}</p>`,
      foot: `<button class="btn" ${cancel ? 'data-no' : 'data-x'}>${esc(cancel || 'Cancel')}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>`,
      onClose: v => res(cancel ? (v === true ? true : v === false ? false : null) : !!v),
    });
    s.el.querySelector('[data-ok]').onclick = () => s.close(true);
    s.el.querySelector('[data-no]')?.addEventListener('click', () => s.close(false));
  });
}

// ---------- photos ----------
const urlCache = new Map();
let fetcher = null; // cloud.js: downloads a photo added on the other device
export const setPhotoFetcher = fn => { fetcher = fn; };
export async function photoURL(p, thumb = true) {
  if (!p) return null;
  if (p.t === 'asset') return p.src;
  const key = p.id + (thumb ? ':t' : ':f');
  if (urlCache.has(key)) return urlCache.get(key);
  const rec = (await getPhoto(p.id)) || (fetcher && (await fetcher(p.id)));
  if (!rec) return null;
  const u = URL.createObjectURL(thumb ? rec.thumb || rec.full : rec.full);
  urlCache.set(key, u);
  return u;
}
export function forgetPhoto(id) {
  for (const k of [id + ':t', id + ':f']) { if (urlCache.has(k)) { URL.revokeObjectURL(urlCache.get(k)); urlCache.delete(k); } }
}

// <img data-ph='json'> placeholders get filled after render
export function imgTag(p, { thumb = true, alt = '', eager = false, fallback = 'image' } = {}) {
  if (!p) return `<div class="noimg">${icon(fallback, 30)}</div>`;
  if (p.t === 'asset') return `<img class="lazy" src="${esc(p.src)}" alt="${esc(alt)}" ${eager ? '' : 'loading="lazy"'} decoding="async" onload="this.classList.add('ok')">`;
  return `<img class="lazy" data-pid="${esc(p.id)}" data-full="${thumb ? '' : '1'}" alt="${esc(alt)}" decoding="async">`;
}
export async function hydrate(root = document) {
  for (const im of $$('img[data-pid]:not([src])', root)) {
    const u = await photoURL({ t: 'blob', id: im.dataset.pid }, !im.dataset.full);
    if (u) { im.onload = () => im.classList.add('ok'); im.src = u; }
  }
  for (const im of $$('img.lazy', root)) if (im.complete && im.naturalWidth) im.classList.add('ok');
}

// resize a picked/camera photo -> { full, thumb } JPEG blobs, saved to IndexedDB
export async function importPhoto(file) {
  const bmp = await (window.createImageBitmap ? createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null) : null) || await loadImg(file);
  const make = (max, q) => {
    const sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise(r => c.toBlob(r, 'image/jpeg', q));
  };
  try {
    const full = await make(1600, .84), thumb = await make(520, .78);
    if (!full || !thumb) throw new Error('The phone could not convert this photo');
    const rec = { id: uid(), full, thumb };
    await putPhoto(rec);
    return { t: 'blob', id: rec.id };
  } finally { bmp.close?.(); if (bmp._url) URL.revokeObjectURL(bmp._url); }
}
function loadImg(file) {
  return new Promise((res, rej) => { const i = new Image(), u = URL.createObjectURL(file); i._url = u; i.onload = () => res(i); i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('This photo could not be opened')); }; i.src = u; });
}
// The <input> stays in the page until the photo arrives: phones (Android
// Chrome especially) can throw away a detached input while the camera app is
// open, and then the photo never comes back.
let livePick = null;
export function pickFiles({ camera = false, multiple = true } = {}) {
  return new Promise(res => {
    livePick?.remove();
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = multiple && !camera;
    if (camera) inp.setAttribute('capture', 'environment');
    inp.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
    document.body.append(inp);
    livePick = inp;
    let done = false;
    const finish = files => { if (done) return; done = true; res(files); setTimeout(() => { inp.remove(); if (livePick === inp) livePick = null; }, 1000); };
    inp.addEventListener('change', () => finish([...(inp.files || [])]));
    inp.addEventListener('cancel', () => finish([]));
    inp.click();
  });
}
// import several photos; failures are reported, never silent
export async function importPhotos(files, onEach) {
  const out = [];
  for (const f of files) {
    try { const p = await importPhoto(f); out.push(p); onEach?.(p); }
    catch (err) { console.error(err); toast(files.length > 1 ? 'One photo could not be saved — try again' : 'That photo could not be saved — try again'); }
  }
  return out;
}

// ---------- lightbox ----------
export async function lightbox(photos, start = 0) {
  let i = start;
  const o = document.createElement('div');
  o.className = 'lightbox';
  o.innerHTML = `<img alt="">
    <button class="icon-btn lx" aria-label="Close">${icon('close', 22)}</button>
    ${photos.length > 1 ? `<button class="icon-btn ll" aria-label="Previous">${icon('back', 22)}</button><button class="icon-btn lr" aria-label="Next">${icon('right', 22)}</button>` : ''}
    <div class="lc"></div>`;
  document.body.append(o);
  const img = o.querySelector('img');
  const show = async () => {
    img.src = await photoURL(photos[i], false) || '';
    img.style.animation = 'none'; img.offsetHeight; img.style.animation = '';
    o.querySelector('.lc').textContent = photos.length > 1 ? `${i + 1} / ${photos.length}` : '';
  };
  const go = d => { i = (i + d + photos.length) % photos.length; show(); };
  const close = () => { o.remove(); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
  document.addEventListener('keydown', key);
  o.querySelector('.lx').onclick = close;
  o.querySelector('.ll')?.addEventListener('click', e => { e.stopPropagation(); go(-1); });
  o.querySelector('.lr')?.addEventListener('click', e => { e.stopPropagation(); go(1); });
  o.addEventListener('click', e => { if (e.target === o) close(); });
  let x0 = null;
  o.addEventListener('touchstart', e => (x0 = e.touches[0].clientX), { passive: true });
  o.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); x0 = null; });
  show();
}

// ---------- pointer spotlight on cards ----------
document.addEventListener('pointermove', e => {
  const c = e.target.closest?.('.spot');
  if (!c) return;
  const r = c.getBoundingClientRect();
  c.style.setProperty('--mx', e.clientX - r.left + 'px');
  c.style.setProperty('--my', e.clientY - r.top + 'px');
}, { passive: true });

// animated number count-up
export function countUp(root = document) {
  for (const el of $$('[data-count]', root)) {
    const end = +el.dataset.count, fmt = el.dataset.fmt;
    const t0 = performance.now(), dur = 900;
    const step = t => {
      const k = Math.min(1, (t - t0) / dur), v = Math.round(end * (1 - Math.pow(1 - k, 3)));
      el.textContent = fmt === 'rm' ? 'RM ' + v.toLocaleString('en-MY') : v.toLocaleString('en-MY');
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

// person avatar colour from the name
const AV = ['#e8ad3f', '#3e70f0', '#3ecf8e', '#e2609c', '#9b7bf5', '#26b5c9', '#f06a56'];
export function avatar(name, size) {
  let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const ini = String(name).trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  return `<span class="av" style="background:${AV[h % AV.length]}${size ? `;width:${size}px;height:${size}px` : ''}">${esc(ini)}</span>`;
}

export function fmtDate(d) {
  if (!d) return '';
  const x = new Date(d);
  return x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: x.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
export const today = () => new Date().toISOString().slice(0, 10);
