// Business tools: Price list (bulk) and Price watch.
// Everything is worked out from the user's own prices, history and sales —
// free, offline, no AI.
import { C } from './catalog.js';
import { icon } from './icons.js';
import { $, $$, esc, toast, sheet, hydrate, fmtDate, avatar, photoURL } from './ui.js';
import { getShop, loadImage } from './quick.js';
import { money, num, range, priceOf, priceText, soldStats, midOf, suggestQuote } from './prices.js';
import { search } from './search.js';

let X; // helpers handed over by app.js (view, topbar, thumbOf, allIt, getItem, whoText, copyText, renderKeep)
export function initTools(ctx) { X = ctx; }

const STALE = 180; // a price older than this many days is "old"
const dash = '<span class="faint">—</span>';
const daysSince = d => (d ? Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 864e5)) : Infinity);
const ageText = n => n === Infinity ? 'no date' : n < 1 ? 'today' : n < 2 ? 'yesterday' : n < 45 ? `${n} days ago` : n < 365 ? `${Math.round(n / 30)} months ago` : `${(n / 365).toFixed(1).replace('.0', '')} years ago`;
const pct = (a, b) => Math.round(((a - b) / b) * 100);
const catName = it => C.byId[it.cat]?.name || 'Other';
const subOf = it => [catName(it), it.brand].filter(Boolean).join(' · ');
const priced = (inStock = true) => X.allIt().filter(i => priceOf(i) && (!inStock || i.status !== 'sold'));
const rangeTxt = r => (r.min === r.max ? money(r.min) : `${money(r.min)} – ${money(r.max).replace('RM ', '')}`);
const head = (ic, eyebrow, title, text, btns = '') => `<div class="ph" style="--i:0"><div class="ph-text"><div class="eyebrow">${icon(ic, 14)}${eyebrow}</div><h1>${title}</h1><p>${text}</p></div>${btns}</div>`;
const empty = (ic, title, text, btn = '') => `<div class="empty"><div class="ei">${icon(ic, 28)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${btn}</div>`;
const row = (it, right = '', extra = '') => `<a class="row" href="#/i/${it.id}"><div class="rt">${X.thumbOf(it)}</div>
  <div class="rm"><b>${esc(it.name)}${it.status === 'sold' ? ' <span class="badge green">Sold</span>' : ''}</b><span>${extra || esc(subOf(it))}</span></div>${right}</a>`;

// item history oldest -> newest
const hist = it => [...(it.history || [])].sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.createdAt || 0) - (b.createdAt || 0));

// ============================================================ hub

export function toolCards(compact = false) {
  const pr = priced();
  const stale = pr.filter(i => daysSince(priceOf(i).date) > STALE).length;
  const pl = plLoad().rows.filter(r => X.getItem(r.id)).length;
  const cards = [
    ['pricelist', 'list', 'Price list', 'Pick many models at once — a whole category or a mix — set quantities and a discount, then send one list by WhatsApp, image or PDF.', pl ? `${pl} model${pl === 1 ? '' : 's'} on the list` : 'Start a list'],
    ['watch', 'clock', 'Price watch', 'Prices that went up or down, prices to check again, and where the family gave different prices.', stale ? `${stale} to check again` : 'Nothing old to check'],
  ];
  return `<div class="tool-grid ${compact ? 'compact' : ''}">${cards.map(([r, ic, t, d, s], i) => `<a class="tool spot" href="#/${r}" style="--i:${i}">
    <span class="tool-ic">${icon(ic, 22)}</span><div class="tool-b"><b>${t}</b><p>${d}</p></div>
    <span class="tool-s">${s}${icon('right', 15)}</span></a>`).join('')}</div>`;
}

export function renderTools() {
  X.topbar({ title: 'Business tools', back: '#/' });
  X.view.innerHTML = `<div class="enter">
    ${head('trend', 'Run the business', 'Business tools', 'Send price lists to bulk buyers and keep your prices fresh. Everything works from your own data — free and offline.')}
    <div style="--i:1">${toolCards()}</div>
  </div>`;
}

// ============================================================ price list (bulk)
// Pick many models at once (a whole category or a mix), set how many, give a
// discount, then send ONE list: WhatsApp text, an image, or print / PDF.
const PL = 'mrs-pricelist';
const plDef = () => ({ rows: [], show: 'top', fits: true, disc: '', title: '' });
const plLoad = () => { try { return { ...plDef(), ...JSON.parse(localStorage.getItem(PL)) }; } catch { return plDef(); } };
const plSave = s => localStorage.setItem(PL, JSON.stringify(s));
const plRows = s => s.rows.map(r => ({ ...r, it: X.getItem(r.id) })).filter(r => r.it);
export function plAdd(ids) {
  const s = plLoad(), have = new Set(s.rows.map(r => r.id));
  const add = ids.filter(id => !have.has(id));
  s.rows.push(...add.map(id => ({ id, qty: 1, price: null })));
  plSave(s);
  return { added: add.length, total: s.rows.length };
}
// unit price of a row -> {min,max} or null
function plUnit(r, show) {
  if (r.price != null) return { min: r.price, max: r.price };
  const p = priceOf(r.it);
  if (!p || show === 'none') return null;
  if (show === 'top') return { min: p.max, max: p.max };
  if (show === 'low') return { min: p.min, max: p.min };
  return { min: p.min, max: p.max };
}
const plMoney = u => (!u ? '' : u.min === u.max ? money(u.min) : `${money(u.min)} – ${money(u.max).replace('RM ', '')}`);
function plDisc(txt, sub) { // "10%" or "500"
  const t = String(txt || '').replace(/[,\s]|rm/gi, '');
  if (!t) return null;
  const pc = t.endsWith('%'), v = parseFloat(t);
  if (!(v > 0)) return null;
  return { pc, v, amt: u => Math.round(pc ? (u * Math.min(v, 100)) / 100 : Math.min(v, u)) , label: pc ? `Discount ${v}%` : 'Discount' };
}
function plTotals(s, rows) {
  let min = 0, max = 0, n = 0, miss = 0;
  for (const r of rows) { const u = plUnit(r, s.show); if (!u) { miss++; continue; } n++; min += u.min * r.qty; max += u.max * r.qty; }
  const d = s.show === 'none' && !rows.some(r => r.price != null) ? null : plDisc(s.disc, max);
  const dmin = d ? d.amt(min) : 0, dmax = d ? d.amt(max) : 0;
  return { sub: { min, max }, d, dAmt: { min: dmin, max: dmax }, total: { min: min - dmin, max: max - dmax }, n, miss, qty: rows.reduce((t, r) => t + r.qty, 0) };
}
const plDate = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const plTitle = s => s.title.trim() || 'Price list';
const fitsOf = it => it.fits || it.spec || '';

export function renderPriceList(qs) {
  if (qs?.get('cat')) {
    const ids = X.allIt().filter(i => i.cat === qs.get('cat') && i.status !== 'sold').map(i => i.id);
    plAdd(ids);
    history.replaceState(null, '', location.pathname + '#/pricelist');
  }
  X.topbar({ title: 'Price list', back: '#/tools' });
  const s = plLoad(), rows = plRows(s), T = plTotals(s, rows);
  const btns = `<button class="btn primary" data-tool="pl-pick">${icon('plus', 17)}Pick models</button>${rows.length ? `<button class="btn" data-tool="pl-clear">${icon('close', 16)}Clear</button>` : ''}`;
  const top = head('list', 'Business tools', 'Price list', 'Pick many models at once — a whole category or a mix — set how many, and send one clean list. Made for bulk buyers.', btns);
  const catSel = `<select class="select" data-pl="cat"><option value="">+ Add a whole category…</option>${C.categories.map(c => { const n = X.allIt().filter(i => i.cat === c.id && i.status !== 'sold').length; return n ? `<option value="${c.id}">${esc(c.name)} (${n})</option>` : ''; }).join('')}</select>`;
  if (!rows.length) {
    X.view.innerHTML = `<div class="enter">${top}<div style="--i:1">${empty('list', 'Your list is empty', 'Pick the models a customer wants, or add a whole category in one go. You can also tap “Add to price list” on any model.', `<div class="pl-empty-b"><button class="btn primary" data-tool="pl-pick">${icon('plus', 18)}Pick models</button>${catSel}</div>`)}</div></div>`;
    return;
  }
  const showSeg = [['top', 'Top price'], ['range', 'Range'], ['low', 'Lowest'], ['none', 'No prices']];
  X.view.innerHTML = `<div class="enter">${top}
    <div class="pl-grid" style="--i:1">
      <div class="pl-main">
        <div class="pl-bar"><span class="badge mono">${rows.length} model${rows.length === 1 ? '' : 's'} · ${T.qty} pcs</span>${catSel}</div>
        <div class="rows pl-rows">${rows.map(r => { const u = plUnit(r, s.show), line = u ? { min: u.min * r.qty, max: u.max * r.qty } : null;
          return `<div class="row pl-row">
            <a class="rt" href="#/i/${r.it.id}">${X.thumbOf(r.it)}</a>
            <a class="rm" href="#/i/${r.it.id}"><b>${esc(r.it.name)}${r.it.status === 'sold' ? ' <span class="badge green">Sold</span>' : ''}</b><span>${esc([catName(r.it), r.it.brand, s.fits ? fitsOf(r.it) : ''].filter(Boolean).join(' · '))}</span></a>
            <div class="pl-qty"><button data-tool="pl-qty" data-id="${r.id}" data-v="-1" aria-label="Less">−</button><b class="tnum">${r.qty}</b><button data-tool="pl-qty" data-id="${r.id}" data-v="1" aria-label="More">+</button></div>
            <button class="pl-price tnum ${r.price != null ? 'set' : ''}" data-tool="pl-price" data-id="${r.id}" title="Tap to set a deal price for this list">
              ${u ? `<b>${plMoney(line)}</b>${r.qty > 1 ? `<small>${plMoney(u)} each</small>` : ''}${r.price != null ? '<small class="deal">deal price</small>' : ''}` : `<span class="faint">${s.show === 'none' ? 'hidden' : 'no price'}</span>`}
            </button>
            <button class="icon-btn pl-x" data-tool="pl-rm" data-id="${r.id}" aria-label="Remove">${icon('close', 16)}</button>
          </div>`; }).join('')}</div>
        ${s.show !== 'none' || rows.some(r => r.price != null) ? `<div class="pl-tot">
          <div><span>Subtotal</span><b class="tnum">${plMoney(T.sub)}</b></div>
          ${T.d ? `<div class="pl-d"><span>${esc(T.d.label)}</span><b class="tnum">− ${plMoney(T.dAmt)}</b></div>` : ''}
          <div class="pl-grand"><span>Total</span><b class="tnum">${plMoney(T.total)}</b></div>
          ${T.miss ? `<p class="fhint">${T.miss} model${T.miss === 1 ? ' has' : 's have'} no price and ${T.miss === 1 ? 'is' : 'are'} not in the total — tap the price to set one.</p>` : ''}
        </div>` : ''}
      </div>
      <aside class="pl-side bp">
        <div class="bp-h"><h2>Send</h2></div>
        <div class="form">
          <div class="field"><label>Title</label><input class="input" data-pl="title" value="${esc(s.title)}" placeholder="e.g. Engines for Ah Seng"></div>
          <div class="field"><span class="lbl">Price to show</span><div class="seg pl-seg">${showSeg.map(([v, t]) => `<button class="${s.show === v ? 'on' : ''}" data-tool="pl-show" data-v="${v}">${t}</button>`).join('')}</div></div>
          <div class="field"><label>Discount <span class="opt">— 10% or 500</span></label><input class="input" data-pl="disc" value="${esc(s.disc)}" placeholder="none" inputmode="decimal"></div>
          <label class="tog"><input type="checkbox" data-pl="fits" ${s.fits ? 'checked' : ''}><span>Show what each part fits</span></label>
          <div class="pl-acts">
            <button class="btn primary block" data-tool="pl-copy">${icon('copy', 17)}Copy for WhatsApp</button>
            <button class="btn block" data-tool="pl-img">${icon('image', 17)}Share as image</button>
            <button class="btn block" data-tool="pl-print">${icon('download', 17)}Print / save PDF</button>
          </div>
          <p class="fhint">Shop name and phone come from <b>Send</b> on a model page. Deal prices only change this list, not the model.</p>
        </div>
      </aside>
    </div>
    <div id="pl-print"></div>
  </div>`;
}

async function plText() {
  const s = plLoad(), rows = plRows(s), T = plTotals(s, rows), sh = await getShop();
  const L = [`*${sh.name || 'M.R. & Sons Vehicle Parts'}*`, `*${plTitle(s)}* — ${plDate()}`, ''];
  rows.forEach((r, i) => {
    const u = plUnit(r, s.show);
    const head = `${i + 1}. ${r.it.name}${r.it.brand ? ` (${r.it.brand})` : ''}${r.qty > 1 ? ` × ${r.qty}` : ''}`;
    L.push(u ? `${head} — ${r.qty > 1 ? `${plMoney(u)} each = ${plMoney({ min: u.min * r.qty, max: u.max * r.qty })}` : plMoney(u)}` : s.show === 'none' ? head : `${head} — ask us`);
    if (s.fits && fitsOf(r.it)) L.push(`    ${fitsOf(r.it)}`);
  });
  if (T.n) {
    L.push('');
    if (T.d) L.push(`Subtotal: ${plMoney(T.sub)}`, `${T.d.label}: − ${plMoney(T.dAmt)}`);
    L.push(`*Total: ${plMoney(T.total)}*`);
  }
  if (sh.phone) L.push('', `Call / WhatsApp: ${sh.phone}`);
  return L.join('\n');
}

async function plImage() {
  const s = plLoad(), rows = plRows(s), T = plTotals(s, rows), sh = await getShop();
  const W = 1080, P = 60, RH = s.fits ? 132 : 108, top = 250;
  const tot = T.n ? (T.d ? 230 : 150) : 30;
  const H = top + rows.length * RH + tot + (sh.phone ? 130 : 70);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  try { await Promise.all(['700 64px "Barlow Condensed"', '600 30px "Inter"', '400 26px "Inter"'].map(f => document.fonts.load(f))); } catch { }
  g.fillStyle = '#0b0d10'; g.fillRect(0, 0, W, H);
  const gold = '#e8ad3f';
  const logo = await loadImage('img/logo-mark.png');
  let x = P;
  if (logo) { const lh = 64, lw = logo.width * (lh / logo.height); g.drawImage(logo, P, 48, lw, lh); x = P + lw + 20; }
  g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = '600 28px Inter'; g.fillText((sh.name || 'M.R. & Sons Vehicle Parts').toUpperCase(), x, 80);
  g.fillStyle = gold; g.fillRect(P, 150, 90, 6);
  g.font = '700 64px "Barlow Condensed"'; g.fillStyle = '#fff'; g.fillText(plTitle(s).toUpperCase(), P, 200);
  g.font = '400 24px Inter'; g.fillStyle = '#9aa1ab'; g.textAlign = 'right'; g.fillText(plDate(), W - P, 200); g.textAlign = 'left';
  const fit = (t, w) => { if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; };
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], y = top + i * RH, u = plUnit(r, s.show), th = RH - 28;
    g.fillStyle = i % 2 ? '#101317' : '#14181d'; g.fillRect(P - 20, y, W - 2 * P + 40, RH - 8);
    const ph = (r.it.photos || [])[0];
    const img = await loadImage(ph ? await photoURL(ph, true) : null);
    if (img) { const sc = Math.max(th / img.width, th / img.height); g.save(); g.beginPath(); g.rect(P, y + 10, th, th); g.clip(); g.drawImage(img, P + (th - img.width * sc) / 2, y + 10 + (th - img.height * sc) / 2, img.width * sc, img.height * sc); g.restore(); }
    else { g.fillStyle = '#1a1f26'; g.fillRect(P, y + 10, th, th); }
    const tx = P + th + 24, pw = 300;
    g.textBaseline = 'alphabetic';
    g.font = '600 32px Inter'; g.fillStyle = '#fff'; g.fillText(fit(`${r.it.name}${r.qty > 1 ? `  × ${r.qty}` : ''}`, W - P - pw - tx), tx, y + 50);
    g.font = '400 24px Inter'; g.fillStyle = '#9aa1ab'; g.fillText(fit([catName(r.it), r.it.brand].filter(Boolean).join(' · '), W - P - pw - tx), tx, y + 86);
    if (s.fits && fitsOf(r.it)) { g.fillStyle = '#6f7682'; g.fillText(fit(fitsOf(r.it), W - P - pw - tx), tx, y + 118); }
    g.textAlign = 'right';
    if (u) {
      g.font = '700 44px "Barlow Condensed"'; g.fillStyle = gold; g.fillText(plMoney({ min: u.min * r.qty, max: u.max * r.qty }), W - P, y + 56);
      if (r.qty > 1) { g.font = '400 22px Inter'; g.fillStyle = '#9aa1ab'; g.fillText(`${plMoney(u)} each`, W - P, y + 88); }
    } else if (s.show !== 'none') { g.font = '400 24px Inter'; g.fillStyle = '#9aa1ab'; g.fillText('Ask us', W - P, y + 56); }
    g.textAlign = 'left';
  }
  let y = top + rows.length * RH + 20;
  if (T.n) {
    g.textAlign = 'right';
    if (T.d) {
      g.font = '400 28px Inter'; g.fillStyle = '#9aa1ab';
      g.fillText(`Subtotal   ${plMoney(T.sub)}`, W - P, y + 30); g.fillText(`${T.d.label}   − ${plMoney(T.dAmt)}`, W - P, y + 74); y += 90;
    }
    g.fillStyle = gold; g.fillRect(W - P - 420, y + 10, 420, 3);
    g.font = '700 30px Inter'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText('TOTAL', W - P - 420, y + 80);
    g.font = '700 64px "Barlow Condensed"'; g.fillStyle = gold; g.textAlign = 'right'; g.fillText(plMoney(T.total), W - P, y + 86);
    g.textAlign = 'left'; y += 130;
  }
  if (sh.phone) {
    g.fillStyle = gold; g.fillRect(0, H - 110, W, 110);
    g.fillStyle = '#1a1408'; g.font = '600 28px Inter'; g.fillText('CALL / WHATSAPP', P, H - 55);
    g.font = '700 52px "Barlow Condensed"'; g.textAlign = 'right'; g.fillText(sh.phone, W - P, H - 52); g.textAlign = 'left';
  }
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
}

async function plPrint() {
  const s = plLoad(), rows = plRows(s), T = plTotals(s, rows), sh = await getShop();
  const el = $('#pl-print'); if (!el) return;
  el.innerHTML = `<h1>${esc(sh.name || 'M.R. & Sons Vehicle Parts')}</h1><h2>${esc(plTitle(s))} <span>${plDate()}</span></h2>
    <table><thead><tr><th>#</th><th>Part</th><th>Qty</th><th>Price</th></tr></thead><tbody>${rows.map((r, i) => { const u = plUnit(r, s.show);
      return `<tr><td>${i + 1}</td><td><b>${esc(r.it.name)}</b><br><small>${esc([catName(r.it), r.it.brand, s.fits ? fitsOf(r.it) : ''].filter(Boolean).join(' · '))}</small></td><td>${r.qty}</td><td>${u ? plMoney({ min: u.min * r.qty, max: u.max * r.qty }) + (r.qty > 1 ? `<br><small>${plMoney(u)} each</small>` : '') : (s.show === 'none' ? '' : 'Ask us')}</td></tr>`; }).join('')}</tbody>
    ${T.n ? `<tfoot>${T.d ? `<tr><td colspan="3">Subtotal</td><td>${plMoney(T.sub)}</td></tr><tr><td colspan="3">${esc(T.d.label)}</td><td>− ${plMoney(T.dAmt)}</td></tr>` : ''}<tr class="g"><td colspan="3">Total</td><td>${plMoney(T.total)}</td></tr></tfoot>` : ''}</table>
    ${sh.phone ? `<p>Call / WhatsApp: <b>${esc(sh.phone)}</b></p>` : ''}`;
  window.print();
}

function pickMany() {
  const s0 = plLoad(), sel = new Set(s0.rows.map(r => r.id));
  let cat = '';
  const sh = sheet({
    title: 'Pick models', wide: true,
    body: `<div class="form pm-f"><div class="pm-top"><input class="input" data-pq placeholder="Type a model, code, brand or truck…" autocomplete="off" enterkeyhint="search">
      <select class="select" data-pc><option value="">All categories</option>${C.categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
      <div class="pm-bar"><button type="button" class="btn sm" data-all>${icon('check', 14)}Select all shown</button><button type="button" class="btn sm ghost" data-none>Clear shown</button><span class="faint" data-cnt></span></div>
      <div class="rows pick-list" data-pl></div></div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>${icon('check', 17)}<span data-okt>Done</span></button>`,
  });
  const el = sh.el, inp = $('[data-pq]', el), out = $('[data-pl]', el);
  let shown = [];
  const count = () => { $('[data-cnt]', el).textContent = `${sel.size} picked`; $('[data-okt]', el).textContent = `Use ${sel.size} model${sel.size === 1 ? '' : 's'}`; };
  const draw = () => {
    const q = inp.value.trim();
    let list = q ? search(q, X.allIt()).items : [...X.allIt()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    list = list.filter(i => i.status !== 'sold' && (!cat || i.cat === cat));
    shown = list.slice(0, 200);
    out.innerHTML = shown.map(it => { const p = priceOf(it); return `<button type="button" class="row pm-row ${sel.has(it.id) ? 'on' : ''}" data-id="${it.id}"><span class="pm-ck">${icon('check', 14)}</span><div class="rt">${X.thumbOf(it)}</div>
      <div class="rm"><b>${esc(it.name)}</b><span>${esc(subOf(it))}</span></div>
      <div class="rp tnum">${p ? priceText(p, { short: true }) : '<span class="faint" style="font:500 12.5px var(--f-body)">No price</span>'}</div></button>`; }).join('')
      || `<div class="empty-s">${q ? `Nothing found for “${esc(q)}”.` : 'No models here.'}</div>`;
    hydrate(out); count();
  };
  inp.oninput = draw;
  $('[data-pc]', el).onchange = e => { cat = e.target.value; draw(); };
  out.onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; const id = b.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id); b.classList.toggle('on', sel.has(id)); count(); };
  $('[data-all]', el).onclick = () => { shown.forEach(i => sel.add(i.id)); draw(); };
  $('[data-none]', el).onclick = () => { shown.forEach(i => sel.delete(i.id)); draw(); };
  $('[data-x]', el).onclick = () => sh.close();
  $('[data-ok]', el).onclick = () => {
    const s = plLoad();
    s.rows = s.rows.filter(r => sel.has(r.id));
    const have = new Set(s.rows.map(r => r.id));
    for (const id of sel) if (!have.has(id)) s.rows.push({ id, qty: 1, price: null });
    plSave(s); sh.close(); X.renderKeep();
  };
  draw();
  if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => inp.focus(), 90);
}

function plSetPrice(id) {
  const s = plLoad(), r = s.rows.find(x => x.id === id); if (!r) return;
  const it = X.getItem(id), p = priceOf(it);
  const sh = sheet({
    title: 'Deal price',
    body: `<div class="form"><p class="muted" style="margin:0">${esc(it.name)} — price for <b>one piece</b> on this list only.${p ? ` Your price: <b>${priceText(p)}</b>.` : ''}</p>
      <div class="money-in big"><input class="input" data-dp inputmode="decimal" value="${r.price ?? ''}" placeholder="${p ? p.max : ''}"></div></div>`,
    foot: `${r.price != null ? `<button class="btn" data-reset>Use normal price</button>` : '<button class="btn" data-x>Cancel</button>'}<button class="btn primary" data-ok>${icon('check', 17)}Save</button>`,
  });
  const el = sh.el, inp = $('[data-dp]', el);
  const save = v => { const s2 = plLoad(), r2 = s2.rows.find(x => x.id === id); if (r2) { r2.price = v; plSave(s2); } sh.close(); X.renderKeep(); };
  $('[data-ok]', el).onclick = () => { const v = num(inp.value); save(v > 0 ? v : null); };
  $('[data-reset]', el)?.addEventListener('click', () => save(null));
  $('[data-x]', el)?.addEventListener('click', () => sh.close());
  inp.onkeydown = e => { if (e.key === 'Enter') $('[data-ok]', el).click(); };
  setTimeout(() => inp.focus(), 90);
}

document.addEventListener('change', e => {
  const t = e.target.closest('[data-pl]'); if (!t || !X) return;
  const s = plLoad();
  if (t.dataset.pl === 'cat') { if (!t.value) return; const r = plAdd(X.allIt().filter(i => i.cat === t.value && i.status !== 'sold').map(i => i.id)); toast(r.added ? `Added ${r.added} model${r.added === 1 ? '' : 's'}` : 'Already on the list'); X.renderKeep(); return; }
  if (t.dataset.pl === 'title') s.title = t.value;
  if (t.dataset.pl === 'disc') s.disc = t.value.trim();
  if (t.dataset.pl === 'fits') s.fits = t.checked;
  plSave(s); X.renderKeep();
});

// ============================================================ price watch
let wDays = 180;
export function priceMoves() {
  const out = [];
  for (const it of X.allIt()) {
    const h = hist(it);
    if (h.length < 2) continue;
    const a = h.at(-2), b = h.at(-1);
    if (midOf(a) !== midOf(b) && midOf(a) > 0) out.push({ it, a, b, d: pct(midOf(b), midOf(a)) });
  }
  return out.sort((x, y) => (y.b.date || '').localeCompare(x.b.date || '') || (y.b.createdAt || 0) - (x.b.createdAt || 0));
}

export function renderWatch() {
  X.topbar({ title: 'Price watch', back: '#/tools' });
  const pr = priced();
  const moves = priceMoves();
  const differ = pr.filter(i => { const p = priceOf(i); return p.max > p.min && (p.max - p.min) / p.min >= 0.1; })
    .sort((a, b) => { const r = i => { const p = priceOf(i); return (p.max - p.min) / p.min; }; return r(b) - r(a); });
  const offSale = pr.filter(i => { const p = priceOf(i), s = soldStats(i); return s && (s.mid < p.min * 0.97 || s.mid > p.max * 1.03); });
  const old = pr.filter(i => daysSince(priceOf(i).date) > wDays).sort((a, b) => (priceOf(a).date || '').localeCompare(priceOf(b).date || ''));
  const tile = (id, ic, label, n, sub) => `<button class="stat spot" data-tool="w-jump" data-to="${id}"><div class="lbl">${icon(ic, 16)}${label}</div><div class="val tnum">${n}</div><div class="sub">${sub}</div></button>`;
  const sec = (id, i, title, hint, n, body) => `<div class="section" id="${id}" style="--i:${i}"><div class="section-h"><h2>${title}</h2><span class="badge">${n}</span></div><p class="w-hint">${hint}</p>${body}</div>`;
  const checkBtn = it => `<button class="btn sm" data-price-id="${it.id}">${icon('edit', 14)}Check</button>`;
  const rowB = (it, right, extra) => `<div class="row"><a class="rt" href="#/i/${it.id}">${X.thumbOf(it)}</a><a class="rm" href="#/i/${it.id}"><b>${esc(it.name)}</b><span>${extra}</span></a>${right}</div>`;

  X.view.innerHTML = `<div class="enter">
    ${head('clock', 'Business tools', 'Price watch', 'Keep your prices fresh: what changed, where the family disagree, where sales don\'t match, and what you haven\'t checked for a while.')}
    <div class="stats w-stats" style="--i:1">
      ${tile('w-moves', 'trend', 'Price changes', moves.length, 'went up or down')}
      ${tile('w-differ', 'users', 'Family differ', differ.length, 'gap of 10% or more')}
      ${tile('w-sale', 'cash', 'Sales don\'t match', offSale.length, 'sold outside your price')}
      ${tile('w-old', 'clock', 'Check again', old.length, `older than ${wDays / 30} months`)}
    </div>
    ${sec('w-moves', 2, 'Price changes', 'The last two prices you saved for each model, newest first.', moves.length, moves.length
      ? `<div class="rows">${moves.slice(0, 40).map(m => rowB(m.it, `<div class="rp tnum w-move"><span class="faint">${priceText(m.a, { short: true })}</span> → ${priceText(m.b, { short: true })}<small><span class="pill ${m.d > 0 ? 'up' : 'down'}">${icon(m.d > 0 ? 'arrowup' : 'arrowdown', 12)}${m.d > 0 ? '+' : ''}${m.d}%</span></small></div>`,
          `${esc(X.whoText(m.b.who) || 'Price set')} · ${fmtDate(m.b.date)}`)).join('')}</div>`
      : `<div class="rows"><div class="empty-s">No changes yet. When you set a new price for a model, the old and new price show here.</div></div>`)}
    ${sec('w-differ', 3, 'Family gave different prices', 'Big gaps in a range. Ask again and agree on one price — or keep the range and start at the top.', differ.length, differ.length
      ? `<div class="rows">${differ.map(it => { const p = priceOf(it); return rowB(it, `<div class="rp tnum">${priceText(p, { short: true })}<small>gap ${money(p.max - p.min)}</small></div>${checkBtn(it)}`, `${esc(X.whoText(p.who) || subOf(it))}`); }).join('')}</div>`
      : `<div class="rows"><div class="empty-s">No big gaps — the family mostly agree.</div></div>`)}
    ${sec('w-sale', 4, 'Sales don\'t match your price', 'What customers really paid is outside your price. Maybe the price needs changing.', offSale.length, offSale.length
      ? `<div class="rows">${offSale.map(it => { const p = priceOf(it), s = soldStats(it); const up = s.mid > p.max; return rowB(it, `<div class="rp tnum">${money(s.mid)}<small><span class="pill ${up ? 'up' : 'down'}">${up ? 'sold higher' : 'sold lower'}</span></small></div>${checkBtn(it)}`, `Your price ${priceText(p)} · sold ${s.n}×`); }).join('')}</div>`
      : `<div class="rows"><div class="empty-s">Every logged sale fits its price${pr.some(i => soldStats(i)) ? '' : ' (log sales with “Sold it” to use this)'}.</div></div>`)}
    ${sec('w-old', 5, 'Not checked for a while', 'Prices you set long ago. Ask again and save the new price (the old one stays in history).', old.length,
      `<div class="seg w-seg">${[90, 180, 365].map(d => `<button class="${wDays === d ? 'on' : ''}" data-tool="w-days" data-v="${d}">${d === 365 ? '1 year' : d / 30 + ' months'}</button>`).join('')}</div>` + (old.length
      ? `<div class="rows">${old.slice(0, 60).map(it => { const p = priceOf(it); return rowB(it, `<div class="rp tnum">${priceText(p, { short: true })}<small>${ageText(daysSince(p.date))}</small></div>${checkBtn(it)}`, esc(subOf(it))); }).join('')}</div>`
      : `<div class="rows"><div class="empty-s">All your prices were checked in the last ${wDays === 365 ? 'year' : wDays / 30 + ' months'}.</div></div>`))}
  </div>`;
}

// ============================================================ numbers for the home "brain" panel
export function brainStats() {
  const pr = priced();
  const week = Date.now() - 7 * 864e5;
  return {
    stale: pr.filter(i => daysSince(priceOf(i).date) > STALE).length,
    differ: pr.filter(i => { const p = priceOf(i); return p.max > p.min && (p.max - p.min) / p.min >= 0.1; }).length,
    offSale: pr.filter(i => { const p = priceOf(i), s = soldStats(i); return s && (s.mid < p.min * 0.97 || s.mid > p.max * 1.03); }).length,
    moved: priceMoves().filter(m => (m.b.createdAt || new Date(m.b.date || 0).getTime()) > week).length,
    stockValue: pr.reduce((t, i) => t + midOf(priceOf(i)), 0),
    pricedN: pr.length,
  };
}

// ============================================================ clicks
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tool]');
  if (!t || !X) return;
  const d = t.dataset;
  switch (d.tool) {
    case 'pl-pick': pickMany(); break;
    case 'pl-add': { const r = plAdd([d.id]); toast(r.added ? `Added — ${r.total} on the price list` : 'Already on the price list', { action: 'Open', onAction: () => { location.hash = '#/pricelist'; } }); break; }
    case 'pl-cat': plAdd(X.allIt().filter(i => i.cat === d.cat && i.status !== 'sold').map(i => i.id)); location.hash = '#/pricelist'; break;
    case 'pl-clear': { const old = plLoad(); plSave({ ...old, rows: [] }); X.renderKeep(); toast('List cleared', { action: 'Undo', onAction: () => { plSave(old); X.renderKeep(); } }); break; }
    case 'pl-rm': { const s1 = plLoad(); s1.rows = s1.rows.filter(r => r.id !== d.id); plSave(s1); X.renderKeep(); break; }
    case 'pl-qty': { const s1 = plLoad(), r = s1.rows.find(x => x.id === d.id); if (r) { r.qty = Math.max(1, Math.min(999, r.qty + +d.v)); plSave(s1); X.renderKeep(); } break; }
    case 'pl-show': { const s1 = plLoad(); s1.show = d.v; plSave(s1); X.renderKeep(); break; }
    case 'pl-price': plSetPrice(d.id); break;
    case 'pl-copy': await X.copyText(await plText()); toast('Copied — paste it in WhatsApp'); break;
    case 'pl-print': plPrint(); break;
    case 'pl-img': {
      t.disabled = true;
      try {
        const blob = await plImage(), name = plTitle(plLoad()).replace(/[^\w-]+/g, '-') + '.jpg';
        const file = new File([blob], name, { type: 'image/jpeg' });
        if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: await plText() }); } catch { } }
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Image saved'); }
      } finally { t.disabled = false; }
      break;
    }
    case 'w-days': wDays = +d.v; X.renderKeep(); break;
    case 'w-jump': document.getElementById(d.to)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
  }
});
