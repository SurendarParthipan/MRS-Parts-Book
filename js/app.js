import { WEBSITE_ENGINES } from './data.js';
import { C, loadCatalog, saveCatalog, resetCatalog, catPhoto, newId, catalogData } from './catalog.js';
import * as db from './db.js';
import { icon } from './icons.js';
import { $, $$, esc, toast, sheet, confirmBox, imgTag, hydrate, importPhoto, importPhotos, pickFiles, lightbox, countUp, avatar, fmtDate, today, forgetPhoto, setPhotoFetcher } from './ui.js';
import * as cloud from './cloud.js';
import { initQuick, openQuick, openShare, wireMic, canListen } from './quick.js';
import { initTools, brainStats, toolCards, renderTools, renderPriceList, renderWatch } from './tools.js';
import { money, num, range, priceOf, priceText, needsPrice, soldStats, migrate } from './prices.js';
import { search, highlight, norm } from './search.js';
import { answer } from './ask.js';
import { startNetworkBg } from './bg.js';

const VERSION = '2.2.1';
const view = $('#view');
const ui = {
  group: 'all',
  brand: {},
  sort: localStorage.getItem('mrs-sort') || 'name',
  layout: localStorage.getItem('mrs-layout') || 'grid',
};
let family = ['Father', 'Brother 1', 'Brother 2'];

// ============================================================ helpers
const allIt = () => db.allItems();
const isSold = i => i.status === 'sold';
const items = () => allIt().filter(i => !isSold(i)); // in stock
const inCat = id => items().filter(i => i.cat === id);
const soldIn = id => allIt().filter(i => i.cat === id && isSold(i));
const cover = it => (it.photos || [])[0] || null;
// item photo, or the category photo dimmed as a stand-in
const thumbOf = (it, opts = {}) => {
  const p = cover(it);
  if (p) return imgTag(p, { alt: it.name, ...opts });
  const cp = catPhoto(C.byId[it.cat]);
  return cp ? `<div class="sample">${imgTag(cp)}</div>${opts.tag ? `<span class="nophoto">${icon('camera', 13)}No photo yet</span>` : ''}` : imgTag(null, { fallback: 'box' });
};
const unpriced = () => items().filter(needsPrice);
const isPhone = () => matchMedia('(max-width: 860px)').matches;
const go = h => { if (location.hash === h) render(); else location.hash = h; };
const sub = it => [it.code && it.code !== it.name ? it.code : '', it.fits || it.spec].filter(Boolean).join(' · ') || C.byId[it.cat]?.name || '';
const people = () => [...family, 'Me'];
const whoText = w => (w || []).length ? (w.length === 1 ? w[0] : w.slice(0, -1).join(', ') + ' & ' + w.at(-1)) : '';

function monthSales() {
  const m = today().slice(0, 7);
  const list = items().flatMap(i => (i.sales || []).filter(s => s.date?.startsWith(m)));
  return { n: list.length, total: list.reduce((a, s) => a + (+s.amount || 0), 0) };
}

function sortItems(list) {
  const p = i => priceOf(i)?.min ?? -1;
  const by = {
    name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
    recent: (a, b) => b.updatedAt - a.updatedAt,
    high: (a, b) => p(b) - p(a),
    low: (a, b) => (p(a) < 0 ? 1e12 : p(a)) - (p(b) < 0 ? 1e12 : p(b)),
  }[ui.sort];
  return [...list].sort(by);
}

// ============================================================ shell
function shell(route) {
  const n = unpriced().length;
  const on = r => (route === r ? 'on' : '');
  const g = new URLSearchParams(location.hash.split('?')[1] || '').get('g');
  $('#sidebar').innerHTML = `
    <a class="brand" href="#/"><img src="img/logo-mark.png" alt=""><div><b>Parts Book</b><small>M.R. &amp; Sons Vehicle Parts</small></div></a>
    <button class="nav-search" data-act="search">${icon('search', 16)}<span>Search parts…</span><kbd>Ctrl K</kbd></button>
    <a class="nav-link ${on('home')}" href="#/">${icon('home', 18)}Home</a>
    <button class="nav-link" data-act="quick">${icon('camera', 18)}Quick capture</button>
    <a class="nav-link ${route === 'cats' && !g ? 'on' : ''}" href="#/cats">${icon('grid', 18)}All categories<span class="count">${C.categories.length}</span></a>
    <a class="nav-link ${on('check')}" href="#/check">${icon('tag', 18)}No price yet<span class="count">${n}</span></a>
    <a class="nav-link ${on('tools')}" href="#/tools">${icon('trend', 18)}Business tools</a>
    <a class="nav-link ${on('sales')}" href="#/sales">${icon('cash', 18)}Sales log</a>
    <button class="nav-link ask-link" data-act="ask">${icon('chat', 18)}Ask<span class="count gold">New</span></button>
    <div class="nav-label">Groups</div>
    ${C.groups.map(x => `<a class="nav-link ${route === 'cats' && g === x.id ? 'on' : ''}" href="#/cats?g=${x.id}">${icon(x.icon, 18)}${esc(x.name)}</a>`).join('')}
    <div class="sidebar-foot">
      <a class="nav-link ${on('settings')}" style="flex:1" href="#/settings">${icon('settings', 18)}Settings</a>
      ${syncIcon()}
      <button class="icon-btn" data-act="theme" title="Switch light / dark">${icon(document.documentElement.dataset.theme === 'light' ? 'moon' : 'sun', 18)}</button>
    </div>`;
  $('#tabbar').innerHTML = `
    <a class="tab ${on('home')}" href="#/">${icon('home', 22)}Home</a>
    <a class="tab ${on('cats')}" href="#/cats">${icon('grid', 22)}Parts</a>
    <button class="tab add" data-act="quick" aria-label="Quick capture"><span class="fab">${icon('camera', 24)}</span></button>
    <button class="tab" data-act="ask">${icon('chat', 22)}Ask</button>
    <a class="tab ${['settings', 'sales', 'manage', 'help', 'check', 'tools'].includes(route) ? 'on' : ''}" href="#/settings">${icon('more', 22)}More</a>`;
}

function topbar({ title, back } = {}) {
  $('#topbar').innerHTML = back
    ? `<a class="icon-btn" href="${back}" aria-label="Back">${icon('back', 22)}</a><div class="t-title">${esc(title)}</div>
       <button class="icon-btn" data-act="search" aria-label="Search">${icon('search', 21)}</button>`
    : `<a class="brand" href="#/"><img src="img/logo-mark.png" alt=""><div><b>Parts Book</b></div></a>
       <button class="icon-btn" data-act="search" aria-label="Search">${icon('search', 21)}</button>
       <a class="icon-btn" href="#/help" aria-label="Help">${icon('info', 20)}</a>
       <button class="icon-btn" data-act="theme" aria-label="Theme">${icon(document.documentElement.dataset.theme === 'light' ? 'moon' : 'sun', 20)}</button>`;
}

// ============================================================ pieces
function catCard(c, i = 0) {
  const list = inCat(c.id);
  const priced = list.filter(x => priceOf(x)).length;
  return `<a class="cat spot" href="#/c/${c.id}" style="--i:${i}">
    <div class="ph-img">${catPhoto(c) ? imgTag(catPhoto(c)) : `<div class="noimg">${icon(C.group(c.group).icon, 54)}</div>`}</div>
    <div class="shade"></div>
    <div class="top"><span class="no">${c.n}</span></div>
    <div class="body">
      <div class="name">${esc(c.name)}</div>
      <div class="desc">${esc(c.desc)}</div>
      <div class="meta"><span>${list.length} model${list.length === 1 ? '' : 's'}</span>${list.length ? `<span class="dot"></span><span>${priced} priced</span>` : ''}${soldIn(c.id).length ? `<span class="dot"></span><span>${soldIn(c.id).length} sold</span>` : ''}</div>
    </div>
    <span class="go">${icon('right', 18)}</span>
  </a>`;
}

function priceRow(it) {
  const p = priceOf(it);
  if (!p) return `<div class="pr"><span class="none">No price yet</span></div>`;
  return `<div class="pr"><b class="tnum">${priceText(p, { short: p.min !== p.max })}</b><span>${p.min === p.max ? 'Price' : 'Range'}</span></div>`;
}

function itemCard(it, i = 0) {
  const n = (it.photos || []).length;
  return `<a class="card spot ${isSold(it) ? 'is-sold' : ''}" href="#/i/${it.id}" style="--i:${i}">
    <div class="thumb">${thumbOf(it, { tag: true })}
      ${isSold(it) ? `<div class="tr"><span class="badge green">${icon('check', 12)}Sold</span></div>` : ''}
      <div class="tl">${it.brand ? `<span class="badge glass">${esc(it.brand)}</span>` : ''}</div>
      ${n > 1 ? `<div class="pc"><span class="badge glass">${icon('image', 12)}${n}</span></div>` : ''}
    </div>
    <div class="cb"><div class="t">${esc(it.name)}</div><div class="s">${esc(sub(it))}</div>${priceRow(it)}</div>
  </a>`;
}

function itemRow(it) {
  const p = priceOf(it);
  return `<a class="row" href="#/i/${it.id}">
    <div class="rt">${thumbOf(it)}</div>
    <div class="rm"><b>${esc(it.name)}</b><span>${esc([it.brand, sub(it)].filter(Boolean).join(' · '))}</span></div>
    <div class="rp tnum">${p ? priceText(p) : '<span class="faint" style="font:500 13px var(--f-body)">No price</span>'}</div>
  </a>`;
}

function emptyState({ ic = 'box', title, text, btn, act }) {
  return `<div class="empty"><div class="ei">${icon(ic, 28)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${btn ? `<button class="btn primary" data-act="${act}">${icon('plus', 18)}${esc(btn)}</button>` : ''}</div>`;
}

// ============================================================ screens
function hello() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

// ---------- home = command centre ("parts brain")
const CMDS = [
  ['add', 'plus', 'Add a model', { act: 'add' }],
  ['quick', 'camera', 'Quick capture — photo, voice, price', { act: 'quick' }],
  ['ask', 'chat', 'Open the Ask chat', { act: 'ask' }],
  ['list', 'list', 'Price list — many models at once', { href: '#/pricelist' }],
  ['watch', 'clock', 'Price watch', { href: '#/watch' }],
  ['check', 'tag', 'Models with no price', { href: '#/check' }],
  ['parts', 'grid', 'All categories', { href: '#/cats' }],
  ['sales', 'cash', 'Sales log', { href: '#/sales' }],
  ['sync', 'sync', 'Sync now', { act: 'cloudsync' }],
  ['settings', 'settings', 'Settings', { href: '#/settings' }],
  ['theme', 'sun', 'Switch light / dark', { act: 'theme' }],
  ['help', 'info', 'Help', { href: '#/help' }],
];
const cmdBtn = ([k, ic, t, o]) => `<${o.href ? `a href="${o.href}"` : `button data-act="${o.act}"`} class="cmd-i">${icon(ic, 16)}<b>/${k}</b><span>${t}</span>${icon('right', 15)}</${o.href ? 'a' : 'button'}>`;
const cmdState = { q: '', out: '' };
const stamp = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

function brainAlerts(all) {
  const b = brainStats(), x = syncText(), out = [];
  const add = (tone, ic, t, s, href) => out.push({ tone, ic, t, s, href });
  if (x.cls === 'bad' || x.cls === 'warn') add(x.cls === 'bad' ? 'red' : 'amber', 'cloudoff', x.t, x.d || 'Open cloud settings', '#/settings');
  const np = all.filter(needsPrice).length;
  if (np) add('amber', 'tag', `${plural(np, 'model')} with no price`, 'Ask the family and fill them in', '#/check');
  if (b.stale) add('amber', 'clock', `${plural(b.stale, 'price')} older than 6 months`, 'Check again — the market moves', '#/watch');
  if (b.differ) add('violet', 'users', `Family differ on ${plural(b.differ, 'model')}`, 'Gap of 10% or more between prices', '#/watch');
  if (b.offSale) add('violet', 'cash', `${plural(b.offSale, 'sale')} outside your price`, 'Maybe the price needs changing', '#/watch');
  if (b.moved) add('cyan', 'trend', `${plural(b.moved, 'price')} changed this week`, 'See what went up or down', '#/watch');
  const nph = all.filter(i => !(i.photos || []).length).length;
  if (nph) add('cyan', 'image', `${plural(nph, 'model')} without a photo`, 'Snap them with Quick capture', null);
  return out;
}

function catTile(c, i) {
  const list = inCat(c.id), n = list.length, pr = list.filter(x => priceOf(x)).length;
  const pc = n ? Math.round((pr / n) * 100) : 0;
  return `<a class="cm spot ${n ? '' : 'none'}" href="#/c/${c.id}" style="--i:${i}" title="${esc(c.desc || c.name)}">
    <span class="cm-no">${String(c.n).padStart(2, '0')}</span>
    <span class="cm-ph">${catPhoto(c) ? imgTag(catPhoto(c)) : icon(C.group(c.group).icon, 18)}</span>
    <span class="cm-t"><b>${esc(c.name)}</b><small>${n ? `${n} model${n === 1 ? '' : 's'} · ${pc}% priced` : 'empty'}</small></span>
    <span class="cm-bar"><i style="width:${pc}%"></i></span>
  </a>`;
}

function renderHome() {
  topbar();
  const all = items();
  const priced = all.filter(i => priceOf(i)).length;
  const pct = all.length ? Math.round((priced / all.length) * 100) : 0;
  const ms = monthSales();
  const bs = brainStats();
  const sx = syncText();
  const alerts = brainAlerts(all);
  const recent = [...all].filter(i => i.source !== 'website' || i.updatedAt > i.createdAt + 1000).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12);
  const cats = C.categories.filter(c => ui.group === 'all' || c.group === ui.group);
  const kpi = (ic, lbl, val, sub, href, cls = '') => `<${href ? `a href="${href}"` : 'div'} class="stat kpi spot ${cls}"><div class="lbl">${icon(ic, 14)}${lbl}</div><div class="val tnum">${val}</div><div class="sub">${sub}</div></${href ? 'a' : 'div'}>`;
  view.innerHTML = `<div class="enter brain">
    <div class="ph" style="--i:0"><div class="ph-text">
      <div class="eyebrow"><span class="live-dot"></span>MRS://parts-brain <span class="faint">·</span> ${new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} <span class="faint">·</span> ${stamp()}</div>
      <h1>${hello()}<span class="caret">_</span></h1>
      <p>Everything about the business in one place — models, photos, prices, sales and what needs you today.</p>
    </div>
    <button class="btn lg" data-act="add">${icon('plus', 18)}Add a model</button><button class="btn primary lg" data-act="quick">${icon('camera', 18)}Quick capture</button></div>

    <div class="cmd" style="--i:1">
      <label class="cmd-bar"><span class="cmd-pr">&gt;</span><input id="cmdq" placeholder="search a part, ask a question, or type / for commands" autocomplete="off" spellcheck="false" enterkeyhint="go" value="${esc(cmdState.q)}"><kbd>Enter</kbd></label>
      <div class="cmd-out" id="cmdout"></div>
      <div class="cmd-hints" id="cmdhints">${['Price of GE13', 'Hino engines', '/list', '/watch', '/quick', '/sync'].map(h => `<button class="chip" data-cmd="${esc(h)}">${esc(h)}</button>`).join('')}</div>
    </div>

    <div class="brain-grid" style="--i:2">
      <div class="bp">
        <div class="bp-h"><h2>Live stats</h2><span class="badge mono">${icon('cloud', 12)}${esc(sx.t)}</span></div>
        <div class="kpis">
          ${kpi('box', 'Models', `<span data-count="${all.length}">0</span>`, `in ${C.categories.length} categories`, '#/cats')}
          ${kpi('tag', 'Priced', `${pct}<small>%</small>`, `${priced} of ${all.length}<span class="kbar"><i style="width:${pct}%"></i></span>`, '#/check', pct < 60 ? 'warn' : '')}
          ${kpi('chat', 'No price', `<span data-count="${all.length - priced}">0</span>`, all.length - priced ? 'ask the family' : 'all priced', '#/check', all.length - priced ? 'warn' : '')}
          ${kpi('clock', 'Old prices', bs.stale, 'older than 6 months', '#/watch', bs.stale ? 'warn' : '')}
          ${kpi('trend', 'Sold this month', `<span data-count="${ms.total}" data-fmt="rm">RM 0</span>`, `${plural(ms.n, 'sale')} logged`, '#/sales')}
          ${kpi('cash', 'Stock value', money(Math.round(bs.stockValue), { short: true }), `mid price of ${bs.pricedN} priced`, '#/cats')}
        </div>
      </div>
      <div class="bp">
        <div class="bp-h"><h2>Needs you</h2><span class="badge mono ${alerts.length ? 'gold' : 'green'}">${alerts.length || 'OK'}</span></div>
        <div class="feed">${alerts.length ? alerts.map((a, i) => `<${a.href ? `a href="${a.href}"` : 'button data-act="quick"'} class="fd t-${a.tone}" style="--i:${i}">
            <span class="fd-ic">${icon(a.ic, 16)}</span><span class="fd-t"><b>${esc(a.t)}</b><small>${esc(a.s)}</small></span>${icon('right', 15)}</${a.href ? 'a' : 'button'}>`).join('')
          : `<div class="fd t-green"><span class="fd-ic">${icon('check', 16)}</span><span class="fd-t"><b>All clear</b><small>Nothing needs you right now</small></span></div>`}</div>
      </div>
    </div>

    <div class="section" style="--i:3">
      <div class="section-h"><h2>Category map</h2><span class="badge mono">${C.categories.length}</span><a class="link" href="#/cats">Photo view ${icon('right', 16)}</a></div>
      <div class="chips scroll" style="margin-bottom:14px">
        <button class="chip ${ui.group === 'all' ? 'on' : ''}" data-group="all">All <span class="n">${C.categories.length}</span></button>
        ${C.groups.map(g => `<button class="chip ${ui.group === g.id ? 'on' : ''}" data-group="${g.id}">${icon(g.icon, 15)}${esc(g.name)}</button>`).join('')}
      </div>
      <div class="catmap stagger">${cats.map(catTile).join('')}</div>
    </div>

    <div class="section" style="--i:4"><div class="section-h"><h2>Business tools</h2><a class="link" href="#/tools">Open ${icon('right', 16)}</a></div>${toolCards(true)}</div>

    ${recent.length ? `<div class="section" style="--i:5"><div class="section-h"><h2>Recently updated</h2></div>
      <div class="rail">${recent.map((it, i) => itemCard(it, i)).join('')}</div></div>` : ''}
  </div>`;
  countUp(view);
  wireCmd();
}

function wireCmd() {
  const inp = $('#cmdq', view), out = $('#cmdout', view);
  if (!inp) return;
  const show = html => { out.innerHTML = html; out.classList.toggle('on', !!html); $('#cmdhints', view).classList.toggle('hide', !!html); hydrate(out); };
  const live = () => {
    const q = inp.value.trim();
    cmdState.q = inp.value;
    if (!q) { cmdState.out = ''; return show(''); }
    if (q.startsWith('/')) {
      const k = norm(q.slice(1));
      const list = [...CMDS.filter(c => c[0].startsWith(k)), ...CMDS.filter(c => k && !c[0].startsWith(k) && norm(c[2]).includes(k))];
      return show(`<div class="cmd-g">commands</div>${list.length ? list.map(cmdBtn).join('') : `<div class="cmd-none">No command “${esc(q)}”. Type / to see them all.</div>`}`);
    }
    const r = search(q, allIt());
    const res = (r.cats.length ? `<div class="cmd-g">categories</div>${r.cats.slice(0, 3).map(c => palCat(c, q)).join('')}` : '') +
      (r.items.length ? `<div class="cmd-g">models <span>${r.items.length}</span></div>${r.items.slice(0, 6).map(i => palItem(i, q)).join('')}` : '');
    show((cmdState.out || '') + (res || `<div class="cmd-none">No model matches “${esc(q)}” — press <kbd>Enter</kbd> to ask the brain.</div>`) +
      `<button class="cmd-ask" data-cmdask>${icon('chat', 15)}Ask: “${esc(q)}”<kbd>Enter</kbd></button>`);
  };
  const ask = () => {
    const q = inp.value.trim(); if (!q) return;
    if (q.startsWith('/')) { $('.cmd-i', out)?.click(); return; }
    let r;
    try { r = answer(q, allIt()); } catch (err) { console.error(err); r = { text: 'Sorry, I could not answer that. Try asking it another way.' }; }
    cmdState.out = `<div class="cmd-ans"><div class="cmd-g">answer · ${stamp()}</div>${askBubble(r)}</div>`;
    live();
  };
  inp.oninput = () => { cmdState.out = ''; live(); };
  inp.onkeydown = e => {
    if (e.key === 'Enter') { e.preventDefault(); ask(); }
    if (e.key === 'Escape') { inp.value = ''; cmdState.q = ''; cmdState.out = ''; show(''); inp.blur(); }
  };
  view.onclick = e => {
    const h = e.target.closest('[data-cmd]');
    if (h) { inp.value = h.dataset.cmd; cmdState.out = ''; inp.focus(); h.dataset.cmd.startsWith('/') ? live() : ask(); return; }
    if (e.target.closest('[data-cmdask]')) { ask(); return; }
    const c = e.target.closest('[data-ask]'); if (c && out.contains(c)) { inp.value = c.dataset.ask; ask(); return; }
    const p = e.target.closest('.pal-i'); if (p && out.contains(p)) go(p.dataset.href);
  };
  if (cmdState.q) { live(); if (document.activeElement === document.body || cmdState.focus) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }
  inp.onfocus = () => { cmdState.focus = true; };
  inp.onblur = () => { cmdState.focus = false; };
}

function renderCats(g) {
  const grp = (g ? C.groups.find(x => x.id === g) : null);
  topbar({ title: grp ? grp.name : 'All parts', back: '#/' });
  const cats = C.categories.filter(c => !g || c.group === g);
  view.innerHTML = `<div class="enter">
    <div class="ph" style="--i:0"><div class="ph-text"><div class="eyebrow">${icon(grp ? grp.icon : 'grid', 14)}${grp ? 'Group' : 'Lorry spare parts'}</div>
      <h1>${esc(grp ? grp.name : 'All categories')}</h1><p>${cats.length} categories · ${cats.reduce((a, c) => a + inCat(c.id).length, 0)} models recorded</p></div>
      <a class="btn" href="#/manage">${icon('edit', 16)}Manage categories</a></div>
    <div class="chips scroll" style="margin-bottom:16px;--i:1">
      <a class="chip ${!g ? 'on' : ''}" href="#/cats">All</a>
      ${C.groups.map(x => `<a class="chip ${g === x.id ? 'on' : ''}" href="#/cats?g=${x.id}">${icon(x.icon, 15)}${esc(x.name)}</a>`).join('')}
    </div>
    <div class="cat-grid stagger" style="--i:2">${cats.map(catCard).join('')}</div>
  </div>`;
}

function renderCategory(id) {
  const c = C.byId[id];
  if (!c) return renderMissing();
  topbar({ title: c.name, back: '#/cats' });
  const all = inCat(id);
  const brands = C.brands.filter(b => all.some(i => i.brand === b));
  const br = ui.brand[id] || 'all';
  const sold = soldIn(id);
  const showSold = ui.showSold === id;
  const list = showSold ? sortItems(sold) : sortItems(all.filter(i => br === 'all' || i.brand === br));
  const priced = all.filter(i => priceOf(i)).length;
  const grp = C.group(c.group);
  view.innerHTML = `<div class="enter">
    <div class="crumbs" style="--i:0"><a href="#/">Home</a>${icon('right', 14)}${grp.name !== c.name ? `<a href="#/cats?g=${grp.id}">${esc(grp.name)}</a>${icon('right', 14)}` : ''}<span>${esc(c.name)}</span></div>
    <section class="hero ${catPhoto(c) ? '' : 'noimg'}" style="--i:0"><div class="bgimg">${catPhoto(c) ? imgTag(catPhoto(c), { thumb: false }) : ''}</div>
      <div class="in"><div class="hx"><div class="eyebrow">${icon(grp.icon, 14)}${c.n} · ${esc(grp.name)}</div><h1>${esc(c.name)}</h1><p>${esc(c.desc)}</p>
        <div class="hstats"><div><b class="tnum">${all.length}</b><span>models</span></div><div><b class="tnum">${priced}</b><span>with a price</span></div>${sold.length ? `<div><b class="tnum">${sold.length}</b><span>sold</span></div>` : ''}</div></div>
        ${all.length ? `<button class="btn lg" data-tool="pl-cat" data-cat="${id}">${icon('list', 18)}Price list</button>` : ''}<button class="btn primary lg" data-act="add" data-cat="${id}">${icon('plus', 18)}Add ${esc(c.name.toLowerCase())} model</button></div>
    </section>
    ${all.length || sold.length ? `<div class="toolbar" style="--i:1">
      <div class="grow chips scroll">${brands.length > 1 || sold.length ? `<button class="chip ${br === 'all' && !showSold ? 'on' : ''}" data-brand="all">All <span class="n">${all.length}</span></button>` : ''}
        ${brands.length > 1 ? brands.map(b => `<button class="chip ${br === b && !showSold ? 'on' : ''}" data-brand="${esc(b)}">${esc(b)} <span class="n">${all.filter(i => i.brand === b).length}</span></button>`).join('') : ''}
        ${sold.length ? `<button class="chip ${showSold ? 'on' : ''}" data-showsold="${id}">${icon('check', 14)}Sold <span class="n">${sold.length}</span></button>` : ''}</div>
      <select class="select" data-sort aria-label="Sort">
        ${[['name', 'Name A–Z'], ['recent', 'Recently updated'], ['high', 'Price: high to low'], ['low', 'Price: low to high']].map(([v, l]) => `<option value="${v}" ${ui.sort === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
      <div class="seg"><button class="${ui.layout === 'grid' ? 'on' : ''}" data-layout="grid" aria-label="Grid">${icon('grid', 16)}</button><button class="${ui.layout === 'list' ? 'on' : ''}" data-layout="list" aria-label="List">${icon('list', 16)}</button></div>
    </div>
    ${ui.layout === 'grid'
      ? `<div class="item-grid stagger" style="--i:2">${list.map(itemCard).join('')}${showSold ? '' : `<button class="add-card" data-act="add" data-cat="${id}"><span class="plus">${icon('plus', 24)}</span>Add a model<small>Photo, model and price</small></button>`}</div>`
      : `<div class="rows" style="--i:2">${list.map(itemRow).join('')}</div>`}`
    : `<div style="--i:1">${emptyState({ ic: grp.icon, title: `No ${c.name.toLowerCase()} models yet`, text: 'Add the first one with a photo, the trucks it fits and its price.', btn: 'Add the first model', act: 'add" data-cat="' + id })}</div>`}
  </div>`;
}

function renderItem(id) {
  const it = db.getItem(id);
  if (!it) return renderMissing();
  const c = C.byId[it.cat];
  topbar({ title: it.name, back: '#/c/' + it.cat });
  const photos = it.photos || [];
  const p = priceOf(it);
  const sold = soldStats(it);
  const tab = ui.itemTab || 'history';
  const hist = [...(it.history || [])].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
  const sales = [...(it.sales || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const fact = (l, v, wide) => `<div class="fact ${wide ? 'wide' : ''}"><span>${l}</span><b class="${v ? '' : 'unset'}">${v ? esc(v) : 'Not set'}</b></div>`;

  // bar: your price range as a band, each sale as a dot
  let bar = '';
  if (p && sold) {
    const all = [p.min, p.max, ...sales.map(s => +s.amount)];
    let lo = Math.min(...all), hi = Math.max(...all);
    if (lo === hi) { lo *= .9; hi *= 1.1; }
    const pad = (hi - lo) * .08; lo -= pad; hi += pad;
    const pos = v => ((v - lo) / (hi - lo)) * 100;
    bar = `<div class="rangebar">
      <div class="band" style="left:${pos(p.min)}%;width:${Math.max(1.5, pos(p.max) - pos(p.min))}%"></div>
      ${sales.map(s => `<div class="dot" style="left:${pos(+s.amount)}%" title="Sold ${money(s.amount)}"></div>`).join('')}
      <div class="lab up" style="left:${Math.min(85, Math.max(15, (pos(p.min) + pos(p.max)) / 2))}%">Your price</div>
      <div class="lab" style="left:${Math.min(85, Math.max(15, pos(sold.mid)))}%">${icon('cash', 12)}sold ${money(sold.mid)}</div></div>`;
  }
  let insightTxt = '';
  if (!p) insightTxt = `<b>No price yet.</b> Ask Father or your brothers, then tap <b>Set price</b>. If they say different prices, put both as a range, e.g. 1500 – 1700.`;
  else if (sold) {
    insightTxt = `<b>Sold ${sold.n} time${sold.n > 1 ? 's' : ''}</b>${sold.n > 1 ? `, between ${money(sold.min)} and ${money(sold.max)} (usually ${money(sold.mid)})` : ` for ${money(sold.min)}`}.`;
    if (sold.mid < p.min) insightTxt += ' That is <b>below</b> your price — customers may not pay this much.';
    else if (sold.mid > p.max) insightTxt += ' That is <b>above</b> your price — you may be able to ask for more.';
    else insightTxt += ' That fits inside your price.';
  } else insightTxt = `When it sells, tap <b>Log a sale</b> — you'll see if customers really pay this price.`;

  view.innerHTML = `<div class="enter">
    <div class="crumbs" style="--i:0"><a href="#/">Home</a>${icon('right', 14)}<a href="#/c/${c.id}">${esc(c.name)}</a>${icon('right', 14)}<span>${esc(it.name)}</span></div>
    <div class="detail">
      <div class="gallery" style="--i:1">
        <div class="g-main" ${photos.length ? 'data-act="zoom"' : ''}>
          ${photos.length ? `<div class="g-track">${photos.map((ph, i) => `<div>${imgTag(ph, { thumb: false, alt: it.name, eager: i === 0 })}</div>`).join('')}</div>
            ${photos.length > 1 ? `<button class="g-nav l" data-act="gprev" aria-label="Previous">${icon('back', 20)}</button><button class="g-nav r" data-act="gnext" aria-label="Next">${icon('right', 20)}</button>
            <span class="g-count badge glass">1 / ${photos.length}</span>` : ''}`
          : `<div class="noimg">${icon('camera', 42)}<span>No photo yet</span><button class="btn sm" data-act="addphoto">${icon('plus', 15)}Add photo</button></div>`}
        </div>
        ${photos.length ? `<div class="g-thumbs">${photos.map((ph, i) => `<button class="${i === 0 ? 'on' : ''}" data-g="${i}">${imgTag(ph)}</button>`).join('')}
          <button class="addph" data-act="addphoto" aria-label="Add photo">${icon('plus', 20)}</button></div>` : ''}
      </div>

      <div style="--i:2">
        ${isSold(it) ? `<div class="sold-banner">${icon('check', 18)}<div><b>Sold${it.soldAt ? ' on ' + fmtDate(it.soldAt) : ''}</b><span>Hidden from your lists. Its photos, prices and history are kept.</span></div><button class="btn sm" data-act="restock">Back in stock</button></div>` : ''}
        <div class="d-title"><h1>${esc(it.name)}</h1>
          ${isSold(it) ? '' : `<button class="btn primary" data-act="sold">${icon('cash', 16)}Sold it</button>`}
          <button class="btn" data-act="share">${icon('send', 16)}Send</button>
          <button class="btn" data-act="edit">${icon('edit', 16)}Edit</button></div>
        <div class="d-sub">
          <a class="badge gold" href="#/c/${c.id}">${esc(c.name)}</a>
          ${it.brand ? `<span class="badge navy">${esc(it.brand)}</span>` : ''}
          ${it.condition ? `<span class="badge ${it.condition === 'Needs repair' ? 'red' : it.condition === 'Good' ? 'green' : ''}">${esc(it.condition)}</span>` : ''}
          ${it.source === 'website' ? `<span class="badge">From website</span>` : ''}
        </div>

        <div class="panel price-panel">
          <div class="panel-h"><h3>${icon('tag', 18)}Price</h3><button class="btn sm ${p ? '' : 'primary'}" data-act="prices">${icon(p ? 'edit' : 'plus', 14)}${p ? 'Change' : 'Set price'}</button></div>
          <div class="panel-b">
            ${p ? `<div class="bigprice tnum">${priceText(p)}</div>
              <div class="pmeta">${p.min !== p.max ? '<span class="badge gold">Range</span>' : ''}${p.who?.length ? `<span class="avs">${p.who.map(w => avatar(w, 22)).join('')}</span><span>From ${esc(whoText(p.who))}</span>` : ''}${p.date ? `<span class="faint">· ${fmtDate(p.date)}</span>` : ''}</div>
              ${p.note ? `<div class="pnote">${esc(p.note)}</div>` : ''}`
            : `<div class="bigprice none">No price yet</div>`}
            ${bar}
            <div class="insight">${icon('info', 18)}<div>${insightTxt}</div></div>
            <div class="p-tools"><button class="btn sm" data-tool="pl-add" data-id="${it.id}">${icon('list', 15)}Add to price list</button></div>
          </div>
        </div>

        <div class="facts">
          ${fact('Code / Part no.', it.code)}${fact('Spec', it.spec)}
          ${fact('Fits models', it.fits, true)}
        </div>

        <div class="panel">
          <div class="tabs">
            <button class="${tab === 'history' ? 'on' : ''}" data-tab="history">${icon('chat', 16)}Price history <span class="n">${hist.length}</span></button>
            <button class="${tab === 'sales' ? 'on' : ''}" data-tab="sales">${icon('cash', 16)}Sold <span class="n">${sales.length}</span></button>
            <button class="${tab === 'notes' ? 'on' : ''}" data-tab="notes">${icon('edit', 16)}Notes</button>
          </div>
          ${tab === 'history' ? `<div class="log">${hist.length ? hist.map(h => `
              <div class="log-row">${h.who?.length ? `<span class="avs">${h.who.map(w => avatar(w)).join('')}</span>` : `<span class="av" style="background:var(--surface-3);color:var(--text-2)">${icon('tag', 15)}</span>`}
              <div class="lm"><b>${esc(whoText(h.who) || 'Price set')}</b><span>${fmtDate(h.date)}${h.note ? ' · ' + esc(h.note) : ''}</span></div>
              <div class="la tnum">${priceText(h)}</div><button class="icon-btn log-del" data-del-hist="${h.id}" aria-label="Delete">${icon('trash', 16)}</button></div>`).join('')
              : `<div class="empty-s">Every price you set is kept here with who told you, so you can see how it changes.</div>`}</div>` : ''}
          ${tab === 'sales' ? `<div class="log">${sales.length ? sales.map(s => `
              <div class="log-row"><span class="av" style="background:var(--green-soft);color:var(--green)">${icon('cash', 16)}</span><div class="lm"><b>Sold</b><span>${fmtDate(s.date)}${s.note ? ' · ' + esc(s.note) : ''}</span></div>
              <div class="la tnum">${money(s.amount)}</div><button class="icon-btn log-del" data-del-sale="${s.id}" aria-label="Delete">${icon('trash', 16)}</button></div>`).join('')
              : `<div class="empty-s">Nothing sold yet. Every sale you log shows what customers really pay.</div>`}</div>
            <div class="panel-b" style="border-top:1px solid var(--line)"><button class="btn block" data-act="sold">${icon('plus', 17)}Log a sale</button></div>` : ''}
          ${tab === 'notes' ? `<div class="panel-b">${it.notes ? `<div class="notes">${esc(it.notes)}</div>` : `<div class="empty-s" style="padding:10px">No notes. Add things like what to check before selling, or which truck it came from.</div>`}
            <button class="btn sm" style="margin-top:12px" data-act="edit">${icon('edit', 14)}Edit notes</button></div>` : ''}
        </div>
        <div style="margin-top:18px;display:flex;align-items:center;justify-content:space-between;gap:10px"><span class="faint" style="font-size:12.5px">Updated ${fmtDate(it.updatedAt)}</span><button class="btn ghost danger sm" data-act="delete">${icon('trash', 15)}Delete this model</button></div>
      </div>
    </div>
  </div>`;
  setupGallery(it);
}

function setupGallery(it) {
  const track = $('.g-track', view);
  if (!track) return;
  const n = it.photos.length;
  let i = 0;
  const set = k => {
    i = (k + n) % n;
    track.style.transform = `translateX(${-i * 100}%)`;
    $$('.g-thumbs [data-g]', view).forEach((b, j) => b.classList.toggle('on', j === i));
    const cnt = $('.g-count', view); if (cnt) cnt.textContent = `${i + 1} / ${n}`;
  };
  view._gal = { set, get: () => i };
  let x0 = null, dx = 0;
  const m = $('.g-main', view);
  m.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; dx = 0; track.style.transition = 'none'; }, { passive: true });
  m.addEventListener('touchmove', e => { if (x0 == null) return; dx = e.touches[0].clientX - x0; track.style.transform = `translateX(calc(${-i * 100}% + ${dx}px))`; }, { passive: true });
  m.addEventListener('touchend', () => { track.style.transition = ''; if (Math.abs(dx) > 50) set(i + (dx < 0 ? 1 : -1)); else set(i); x0 = null; m._swiped = Math.abs(dx) > 8; });
}

function renderCheck() {
  topbar({ title: 'No price yet', back: '#/' });
  const list = unpriced();
  const byCat = C.categories.map(c => ({ c, list: list.filter(i => i.cat === c.id).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })) })).filter(x => x.list.length);
  let k = 0;
  view.innerHTML = `<div class="enter">
    <div class="ph" style="--i:0"><div class="ph-text"><div class="eyebrow">${icon('chat', 14)}Ask the family</div><h1>No price yet</h1>
      <p>Models you haven't priced. Ask Father or your brothers and tap <b>Set price</b> — the model leaves this list.</p></div></div>
    ${!list.length ? `<div style="--i:1">${emptyState({ ic: 'check', title: 'Everything has a price', text: 'Nice work. New models without a price will show up here.' })}</div>` : ''}
    ${byCat.map(({ c, list }, gi) => `<div class="section" style="--i:${gi + 1};${gi ? '' : 'margin-top:0'}"><div class="section-h"><h2>${esc(c.name)}</h2><span class="badge">${list.length}</span></div>
      <div class="rows">${list.map(it => `<div class="row" style="--i:${k++}"><a class="rt" href="#/i/${it.id}">${thumbOf(it)}</a>
        <a class="rm" href="#/i/${it.id}"><b>${esc(it.name)}</b><span>${esc([it.brand, sub(it)].filter(Boolean).join(' · '))}</span></a>
        <button class="btn sm" data-price-id="${it.id}">${icon('plus', 14)}Set price</button></div>`).join('')}</div></div>`).join('')}
  </div>`;
}

function renderSales() {
  topbar({ title: 'Sales log', back: '#/settings' });
  const all = allIt().flatMap(it => (it.sales || []).map(s => ({ ...s, it }))).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const byMonth = {};
  for (const s of all) (byMonth[(s.date || '').slice(0, 7)] ||= []).push(s);
  const total = all.reduce((a, s) => a + +s.amount, 0);
  view.innerHTML = `<div class="enter">
    <div class="ph" style="--i:0"><div class="ph-text"><div class="eyebrow">${icon('cash', 14)}What really sold</div><h1>Sales log</h1>
      <p>Every sale you logged across all models — what customers really paid.</p></div></div>
    <div class="stats" style="--i:1;grid-template-columns:repeat(3,1fr)">
      <div class="stat"><div class="lbl">${icon('cash', 16)}Sales logged</div><div class="val tnum" data-count="${all.length}">0</div></div>
      <div class="stat"><div class="lbl">${icon('trend', 16)}Total value</div><div class="val tnum" data-count="${total}" data-fmt="rm">RM 0</div></div>
      <div class="stat"><div class="lbl">${icon('box', 16)}Models sold</div><div class="val tnum">${new Set(all.map(s => s.it.id)).size}</div></div>
    </div>
    ${!all.length ? `<div class="section">${emptyState({ ic: 'cash', title: 'No sales logged yet', text: 'Open any model and tap "Log a sale" after it sells. Over time you will see the real price for everything.' })}</div>` : ''}
    ${Object.entries(byMonth).map(([m, list], k) => `<div class="section" style="--i:${k + 2}"><div class="section-h"><h2>${new Date(m + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2>
      <span class="badge">${money(list.reduce((a, s) => a + +s.amount, 0))}</span></div>
      <div class="rows">${list.map(s => `<a class="row" href="#/i/${s.it.id}"><div class="rt">${thumbOf(s.it)}</div>
        <div class="rm"><b>${esc(s.it.name)}</b><span>${esc(C.byId[s.it.cat]?.name)} · ${fmtDate(s.date)}${s.note ? ' · ' + esc(s.note) : ''}</span></div>
        <div class="rp tnum">${money(s.amount)}</div></a>`).join('')}</div></div>`).join('')}
  </div>`;
  countUp(view);
}

async function renderSettings() {
  topbar({ title: 'Settings', back: '#/' });
  const theme = localStorage.getItem('mrs-theme') || 'dark';
  let usage = '';
  try { const e = await navigator.storage.estimate(); usage = (e.usage / 1048576).toFixed(1) + ' MB used'; } catch { }
  const photoCount = allIt().reduce((a, i) => a + (i.photos || []).filter(p => p.t === 'blob').length, 0);
  view.innerHTML = `<div class="enter">
    <div class="ph" style="--i:0"><div class="ph-text"><div class="eyebrow">${icon('settings', 14)}App</div><h1>Settings</h1></div></div>
    <div class="set-grid" style="--i:1">
      <div>
        <div class="panel" style="margin-top:0"><div class="panel-h"><h3>${icon('users', 18)}Family (who gives prices)</h3></div>
          <div id="fam">${family.map((f, i) => `<div class="person">${avatar(f || '?')}<input class="input" value="${esc(f)}" data-fam="${i}" placeholder="Name"><button class="icon-btn" data-fam-del="${i}" aria-label="Remove">${icon('trash', 16)}</button></div>`).join('')}</div>
          <div class="panel-b" style="border-top:1px solid var(--line)"><button class="btn sm" data-act="famadd">${icon('plus', 15)}Add person</button></div></div>
        <div class="panel"><div class="panel-h"><h3>${icon('sun', 18)}Look</h3></div>
          <div class="set-row"><div class="sx"><b>Theme</b><span>Dark matches the MRS website</span></div>
            <div class="seg">${['dark', 'light', 'auto'].map(t => `<button class="${theme === t ? 'on' : ''}" data-theme-set="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div></div>
        <div class="panel"><div class="panel-h"><h3>${icon('grid', 18)}Your lists</h3></div>
          <a class="set-row" href="#/manage"><div class="sx"><b>Categories &amp; groups</b><span>Add, rename, change photo, move or delete</span></div>${icon('right', 18)}</a>
          <button class="set-row" data-list="brands"><div class="sx"><b>Brands</b><span>${esc(C.brands.join(', '))}</span></div>${icon('right', 18)}</button>
          <button class="set-row" data-list="conditions"><div class="sx"><b>Conditions</b><span>${esc(C.conditions.join(', '))}</span></div>${icon('right', 18)}</button>
          <button class="set-row" data-list="words"><div class="sx"><b>Shop words</b><span>Your own words for search &amp; Ask (e.g. kepala → cabin) · ${Object.keys(C.words).length} added</span></div>${icon('right', 18)}</button></div>
        <div class="panel">
          <a class="set-row" href="#/check"><div class="sx"><b>No price yet</b><span>${items().filter(needsPrice).length} models waiting for a price</span></div>${icon('right', 18)}</a>
          <a class="set-row" href="#/tools"><div class="sx"><b>Business tools</b><span>Price list, price watch</span></div>${icon('right', 18)}</a>
          <a class="set-row" href="#/sales"><div class="sx"><b>Sales log</b><span>Every sale you logged, by month</span></div>${icon('right', 18)}</a>
          <a class="set-row" href="#/help"><div class="sx"><b>Help — how to do things</b><span>Step-by-step for everything in the app</span></div>${icon('right', 18)}</a></div>
      </div>
      <div>
        <div class="panel" style="margin-top:0"><div class="panel-h"><h3>${icon('download', 18)}Backup</h3></div>
          <div class="set-row"><div class="sx"><b>Save a backup file</b><span>${allIt().length} models, ${photoCount} of your photos, your lists · ${usage}</span></div><button class="btn sm" data-act="export">${icon('download', 15)}Save</button></div>
          <div class="set-row"><div class="sx"><b>Restore from backup</b><span>Adds or updates models from a saved file</span></div><button class="btn sm" data-act="import">${icon('upload', 15)}Open</button></div>
          </div>
        <div class="panel"><div class="panel-h"><h3>${icon('cloud', 18)}Cloud sync (PC ↔ phone)</h3></div><div id="cloudrows">${cloudRows()}</div></div>
        <div class="panel"><div class="panel-h"><h3>${icon('box', 18)}Website catalogue</h3></div>
          <div class="set-row"><div class="sx"><b>Add website engines</b><span>${WEBSITE_ENGINES.length} engine codes from the MRS website. Skips ones you already have.</span></div><button class="btn sm" data-act="seed">Add</button></div></div>
        <div class="panel"><div class="set-row"><div class="sx"><b>Reset categories &amp; lists</b><span>Back to the original 38 categories, brands and conditions. Models are kept.</span></div><button class="btn sm" data-act="resetcat">Reset</button></div>
          <div class="set-row"><div class="sx"><b>Erase everything</b><span>Deletes all models, prices and photos on this device</span></div><button class="btn sm danger" data-act="wipe">Erase</button></div></div>
        <p class="faint" style="font-size:12px;margin-top:14px">MRS Parts Book v${VERSION} · ${cloud.connected() ? 'Saved on this device and in your private cloud.' : 'Your data stays on this device.'}</p>
      </div>
    </div></div>`;
}

function renderMissing() {
  topbar({ title: 'Not found', back: '#/' });
  view.innerHTML = emptyState({ ic: 'search', title: 'Not found', text: 'This model may have been deleted.' });
}

// ============================================================ forms
function brandChips(sel) {
  return `<div class="chips" data-pick="brand">${C.brands.map(b => `<button type="button" class="chip ${sel === b ? 'on' : ''}" data-v="${esc(b)}">${esc(b)}</button>`).join('')}</div>`;
}
function pickGroup(root, name, multi = false) {
  $$(`[data-pick="${name}"] .chip`, root).forEach(ch => ch.onclick = () => {
    const was = ch.classList.contains('on');
    if (!multi) $$(`[data-pick="${name}"] .chip`, root).forEach(x => x.classList.remove('on'));
    ch.classList.toggle('on', !was || !multi ? !was : false);
    root.dispatchEvent(new CustomEvent('pick', { detail: { name } }));
  });
}
const picked = (root, name) => $(`[data-pick="${name}"] .chip.on`, root)?.dataset.v || '';

function openItemForm({ cat, item } = {}) {
  const it = item ? structuredClone(item) : { cat: cat || '', photos: [], history: [], sales: [], price: {}, source: 'me' };
  const photos = [...(it.photos || [])];
  const s = sheet({
    title: item ? 'Edit model' : 'Add a model', wide: true,
    body: `<form class="form" id="itf" autocomplete="off">
      <div class="field"><label>Photos <span class="opt">· first photo is the cover</span></label><div class="photo-pick" id="pp"></div></div>
      <div class="form-row">
        <div class="field"><label for="f-cat">Category</label><select class="input select" id="f-cat" required style="height:44px">
          <option value="">Choose…</option>${C.groups.map(g => `<optgroup label="${esc(g.name)}">${C.categories.filter(c => c.group === g.id).map(c => `<option value="${c.id}" ${it.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('')}</select></div>
        <div class="field"><label for="f-name">Model name</label><input class="input" id="f-name" required placeholder="e.g. CD48 Front Axle, GE13" value="${esc(it.name)}" autofocus></div>
      </div>
      <div class="field"><span class="lbl">Brand</span>${brandChips(it.brand)}</div>
      <div class="form-row">
        <div class="field"><label for="f-code">Code / Part no. <span class="opt">optional</span></label><input class="input" id="f-code" placeholder="e.g. J08E, 41201-…" value="${esc(it.code)}"></div>
        <div class="field"><label for="f-spec">Spec <span class="opt">optional</span></label><input class="input" id="f-spec" placeholder="e.g. 6-speed, 13.0L Turbo" value="${esc(it.spec)}"></div>
      </div>
      <div class="field"><label for="f-fits">Fits which trucks <span class="opt">optional</span></label><input class="input" id="f-fits" placeholder="e.g. UD Quon · CD48 · GK4X" value="${esc(it.fits)}"></div>
      <div class="field"><span class="lbl">Condition</span><div class="chips" data-pick="cond">${C.conditions.map(c => `<button type="button" class="chip ${it.condition === c ? 'on' : ''}" data-v="${c}">${c}</button>`).join('')}</div></div>
      ${!item ? priceFields({}) : ''}
      <div class="field"><label for="f-notes">Notes <span class="opt">optional</span></label><textarea class="textarea" id="f-notes" placeholder="Anything worth remembering">${esc(it.notes)}</textarea></div>
    </form>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn primary" data-save>${icon('check', 17)}${item ? 'Save changes' : 'Save model'}</button>`,
  });
  const el = s.el;
  pickGroup(el, 'brand'); pickGroup(el, 'cond'); pickGroup(el, 'who', true);

  const drawPhotos = async () => {
    $('#pp', el).innerHTML = photos.map((p, i) => `<div class="pp ${i === 0 ? 'cover' : ''}">${imgTag(p)}<button type="button" class="x" data-rm="${i}" aria-label="Remove">${icon('close', 14)}</button>
      ${i === 0 ? '<span class="badge gold cv">Cover</span>' : `<button type="button" class="badge glass cv" data-cover="${i}">Make cover</button>`}</div>`).join('')
      + `${isPhone() ? `<button type="button" class="pp-add" data-cam>${icon('camera', 22)}Camera</button>` : ''}<button type="button" class="pp-add" data-gal>${icon('image', 22)}${isPhone() ? 'Gallery' : 'Add photos'}</button>`;
    await hydrate(el);
    $$('[data-rm]', el).forEach(b => b.onclick = () => { photos.splice(+b.dataset.rm, 1); drawPhotos(); });
    $$('[data-cover]', el).forEach(b => b.onclick = () => { const [p] = photos.splice(+b.dataset.cover, 1); photos.unshift(p); drawPhotos(); });
    const add = async camera => {
      const files = await pickFiles({ camera });
      if (!files.length) return;
      const job = importPhotos(files).then(list => { photos.push(...list); el._pending.delete(job); drawPhotos(); });
      el._pending.add(job);
      $('#pp', el).insertAdjacentHTML('afterbegin', '<div class="pp qc-busy"><span class="spin"></span><small>Saving photo…</small></div>');
    };
    $('[data-cam]', el)?.addEventListener('click', () => add(true));
    $('[data-gal]', el).onclick = () => add(false);
  };
  el._pending = new Set();
  drawPhotos();

  el.querySelector('[data-save]').onclick = async () => {
    if (el._pending.size) { toast('Saving the photo…'); await Promise.all([...el._pending]); }
    const v = id => $('#' + id, el)?.value.trim() ?? '';
    if (!v('f-cat')) { $('#f-cat', el).focus(); return toast('Choose a category'); }
    if (!v('f-name')) { $('#f-name', el).focus(); return toast('Type the model name'); }
    Object.assign(it, {
      cat: v('f-cat'), name: v('f-name'), brand: picked(el, 'brand'), code: v('f-code'), spec: v('f-spec'), fits: v('f-fits'),
      condition: picked(el, 'cond'), notes: v('f-notes'), photos,
    });
    if (!item) {
      const pr = readPrice(el);
      if (pr === false) return;
      if (pr) setPrice(it, pr);
    }
    // forget photos that were removed
    for (const old of item?.photos || []) if (old.t === 'blob' && !photos.some(p => p.id === old.id)) { db.deletePhoto(old.id); forgetPhoto(old.id); }
    const saved = await db.saveItem(it);
    s.close();
    toast(item ? 'Changes saved' : `${saved.name} added`);
    if (!item) go('#/i/' + saved.id);
  };
}

// From / To inputs + who told you. Used in Add model and Set price.
function priceFields(p) {
  return `<div class="field"><span class="lbl">Price <span class="opt">· one price, or a range if people said different prices</span></span>
      <div class="range-in"><div class="money-in big"><input class="input" id="p-min" inputmode="decimal" placeholder="1500" value="${p.min ?? ''}" aria-label="Price from"></div>
        <span class="to">to</span>
        <div class="money-in big"><input class="input" id="p-max" inputmode="decimal" placeholder="optional" value="${p.max != null && p.max !== p.min ? p.max : ''}" aria-label="Price to"></div></div></div>
    <div class="field"><span class="lbl">Who told you <span class="opt">· optional, pick one or more</span></span><div class="chips" data-pick="who">${people().map(f => `<button type="button" class="chip ${(p.who || []).includes(f) ? 'on' : ''}" data-v="${esc(f)}">${avatar(f, 20)}${esc(f)}</button>`).join('')}</div></div>`;
}
function readPrice(el) {
  const a = num($('#p-min', el)?.value), b = num($('#p-max', el)?.value);
  if (a == null && b == null) return null;
  if (a == null) { $('#p-min', el).focus(); toast('Type the first price'); return false; }
  const who = $$('[data-pick="who"] .chip.on', el).map(c => c.dataset.v);
  return { min: Math.min(a, b ?? a), max: Math.max(a, b ?? a), who, date: $('#p-date', el)?.value || today(), note: $('#p-note', el)?.value.trim() || '' };
}
function setPrice(it, pr) {
  it.price = pr;
  (it.history ||= []).push({ id: db.uid(), ...pr, createdAt: Date.now() });
}

function openPrices(it) {
  const p = priceOf(it) || {};
  const sold = soldStats(it);
  const s = sheet({
    title: p.min != null ? 'Change price' : 'Set price',
    body: `<div class="form">
      ${canListen ? `<div class="qc-voice sm"><button type="button" class="mic" data-mic aria-label="Speak the price">${icon('mic', 22)}</button><div><b>Speak the price</b><span data-live>e.g. “Father says 5500” or “1500 to 1700, Brother 1”</span></div></div>` : ''}
      ${priceFields(p)}
      ${sold ? `<div class="insight">${icon('trend', 18)}<div>Sold ${sold.n}×, usually <b>${money(sold.mid)}</b>${sold.n > 1 ? ` (${money(sold.min)} – ${money(sold.max)})` : ''}.</div></div>` : ''}
      <div class="form-row"><div class="field"><label for="p-date">Date</label><input class="input" id="p-date" type="date" value="${today()}"></div>
        <div class="field"><label for="p-note">Note <span class="opt">optional</span></label><input class="input" id="p-note" placeholder="e.g. with hub, no brake"></div></div>
      ${p.min != null ? `<div class="fhint">The old price stays in Price history.</div>` : ''}
    </div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn primary" data-save>${icon('check', 17)}Save price</button>`,
  });
  const el = s.el;
  pickGroup(el, 'who', true);
  wireMic(el, r => {
    if (r.min != null) { $('#p-min', el).value = r.min; $('#p-max', el).value = r.max !== r.min ? r.max : ''; }
    else toast("I didn't catch a price — say it like “5500” or “1500 to 1700”");
    if (r.who.length) $$('[data-pick="who"] .chip', el).forEach(c => c.classList.toggle('on', r.who.includes(c.dataset.v)));
  }, { live: $('[data-live]', el) });
  setTimeout(() => { if (matchMedia('(pointer: fine)').matches) $('#p-min', el)?.focus(); }, 60);
  el.querySelector('[data-save]').onclick = async () => {
    const pr = readPrice(el);
    if (pr === false) return;
    if (!pr) { $('#p-min', el).focus(); return toast('Type the price'); }
    setPrice(it, pr);
    await db.saveItem(it);
    s.close(); toast(pr.min === pr.max ? `Price set: ${money(pr.min)}` : `Range set: ${priceText(pr)}`);
  };
}

// "Sold it": logs the sale (price optional) and, if it was the last one,
// hides the model from the lists while keeping all its history.
function openSold(it) {
  const p = priceOf(it);
  const s = sheet({
    title: 'Sold it',
    body: `<div class="form">
      <div class="field"><label for="s-a">Sold for <span class="opt">optional</span></label><div class="money-in big"><input class="input" id="s-a" inputmode="decimal" placeholder="${p ? p.min : '0'}" autofocus></div>
        ${p ? `<div class="fhint">Your price is ${priceText(p)}.</div>` : ''}</div>
      <div class="field"><span class="lbl">What now?</span>
        <div class="choice" data-seg="after">
          <button type="button" class="on" data-v="remove">${icon('check', 18)}<span><b>That was the last one</b><small>Take it off my lists. Keep photos, prices and history.</small></span></button>
          <button type="button" data-v="keep">${icon('box', 18)}<span><b>I still have more</b><small>Just log the sale. It stays on my lists.</small></span></button>
        </div></div>
      <div class="form-row"><div class="field"><label for="s-d">Date</label><input class="input" id="s-d" type="date" value="${today()}"></div>
        <div class="field"><label for="s-n">Note <span class="opt">optional</span></label><input class="input" id="s-n" placeholder="e.g. customer name, Ipoh workshop"></div></div>
    </div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn primary" data-save>${icon('check', 17)}Save</button>`,
  });
  const el = s.el;
  segs(el);
  el.querySelector('[data-save]').onclick = async () => {
    const amount = num($('#s-a', el).value);
    const date = $('#s-d', el).value || today();
    const remove = $('[data-seg="after"] .on', el).dataset.v === 'remove';
    if (!remove && amount == null) { $('#s-a', el).focus(); return toast('Type the sale price'); }
    const before = structuredClone(it);
    if (amount != null) (it.sales ||= []).push({ id: db.uid(), amount, date, note: $('#s-n', el).value.trim(), createdAt: Date.now() });
    if (remove) { it.status = 'sold'; it.soldAt = date; }
    await db.saveItem(it);
    s.close();
    toast(remove ? `${it.name} marked as sold` : 'Sale logged', { action: 'Undo', onAction: async () => { await db.saveItem(before); } });
  };
}

function segs(root) {
  $$('[data-seg]', root).forEach(sg => $$('button', sg).forEach(b => b.onclick = () => { $$('button', sg).forEach(x => x.classList.remove('on')); b.classList.add('on'); }));
}

// choose a category first (from the + button anywhere)
function openAdd(cat) {
  if (cat) return openItemForm({ cat });
  const route = location.hash.match(/^#\/c\/([\w]+)/);
  if (route) return openItemForm({ cat: route[1] });
  const it = location.hash.match(/^#\/i\/([\w]+)/);
  if (it && db.getItem(it[1])) return openItemForm({ cat: db.getItem(it[1]).cat });
  openItemForm({});
}

// ============================================================ search palette
function openSearch() {
  const s = sheet({
    cls: 'palette', body: '',
  });
  const el = s.el;
  el.innerHTML = `<div class="grab"></div><div class="pal-in">${icon('search', 20)}<input id="pq" placeholder="Search models, codes, trucks, categories…" autocomplete="off" enterkeyhint="search"><button class="icon-btn" data-x aria-label="Close">${icon('close', 18)}</button></div>
    <div class="pal-res" id="pr"></div>
    <div class="pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div>`;
  el.querySelector('[data-x]').onclick = () => s.close();
  const inp = $('#pq', el), res = $('#pr', el);
  let sel = 0, links = [];
  const draw = () => {
    const q = inp.value.trim();
    let html = '';
    if (!q) {
      const rec = [...items()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6);
      html = `<div class="pal-g">Jump to</div>` + C.categories.slice(0, 6).map(c => palCat(c, '')).join('') +
        (rec.length ? `<div class="pal-g">Recent models</div>` + rec.map(i => palItem(i, '')).join('') : '');
    } else {
      const r = search(q, allIt());
      if (r.cats.length) html += `<div class="pal-g">Categories</div>` + r.cats.slice(0, 5).map(c => palCat(c, q)).join('');
      if (r.items.length) html += `<div class="pal-g">Models</div>` + r.items.slice(0, 30).map(i => palItem(i, q)).join('');
      if (!r.cats.length && !r.items.length) html = `<div class="empty-s">Nothing found for “${esc(q)}”.<br><button class="btn sm primary" style="margin-top:12px" data-newq>${icon('plus', 15)}Add “${esc(q)}” as a new model</button></div>`;
    }
    res.innerHTML = html;
    hydrate(res);
    links = $$('.pal-i', res);
    sel = 0; mark();
    links.forEach((l, i) => { l.onmouseenter = () => { sel = i; mark(); }; l.onclick = () => { s.close(); go(l.dataset.href); }; });
    $('[data-newq]', res)?.addEventListener('click', () => { s.close(); openItemForm({}); setTimeout(() => { const n = $('#f-name'); if (n) n.value = q; }, 80); });
  };
  const mark = () => links.forEach((l, i) => l.classList.toggle('on', i === sel));
  inp.oninput = draw;
  inp.onkeydown = e => {
    if (e.key === 'ArrowDown') { sel = Math.min(links.length - 1, sel + 1); mark(); links[sel]?.scrollIntoView({ block: 'nearest' }); e.preventDefault(); }
    if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); mark(); links[sel]?.scrollIntoView({ block: 'nearest' }); e.preventDefault(); }
    if (e.key === 'Enter' && links[sel]) { s.close(); go(links[sel].dataset.href); }
  };
  draw();
  setTimeout(() => inp.focus(), 50);
}
function palCat(c, q) {
  return `<div class="pal-i" data-href="#/c/${c.id}"><div class="rt">${catPhoto(c) ? imgTag(catPhoto(c)) : `<div class="noimg">${icon('grid', 16)}</div>`}</div>
    <div class="pm"><b>${highlight(esc(c.name), q)}</b><span>${inCat(c.id).length} models · ${esc(c.desc)}</span></div><span class="go">${icon('right', 16)}</span></div>`;
}
function palItem(i, q) {
  const pr = priceOf(i);
  return `<div class="pal-i" data-href="#/i/${i.id}"><div class="rt">${thumbOf(i)}</div>
    <div class="pm"><b>${highlight(esc(i.name), q)}${isSold(i) ? ' <span class="badge green">Sold</span>' : ''}</b><span>${highlight(esc([C.byId[i.cat]?.name, i.brand, sub(i)].filter(Boolean).join(' · ')), q)}</span></div>
    ${pr ? `<span class="pp2 tnum">${priceText(pr, { short: true })}</span>` : ''}<span class="go">${icon('right', 16)}</span></div>`;
}

// ============================================================ Ask box
const askLog = [];
function askBubble(r) {
  const card = i => {
    const p = priceOf(i);
    return `<a class="ask-item" href="#/i/${i.id}"><div class="rt">${thumbOf(i)}</div><div class="am"><b>${esc(i.name)}${isSold(i) ? ' <span class="badge green">Sold</span>' : ''}</b><span>${esc([C.byId[i.cat]?.name, i.brand].filter(Boolean).join(' · '))}</span></div>
      <span class="ap tnum">${p ? priceText(p, { short: true }) : '<span class="faint">No price</span>'}</span></a>`;
  };
  const sale = s => `<a class="ask-item" href="#/i/${s.it.id}"><div class="rt">${thumbOf(s.it)}</div><div class="am"><b>${esc(s.it.name)}</b><span>${fmtDate(s.date)}${s.note ? ' · ' + esc(s.note) : ''}</span></div><span class="ap tnum">${money(s.amount)}</span></a>`;
  const list = r.list || [];
  return `<div class="msg bot"><div class="bub">${r.text}</div>
    ${list.length ? `<div class="ask-list">${list.slice(0, 10).map(card).join('')}${list.length > 10 ? `<div class="faint" style="font-size:12.5px;padding:4px 6px">…and ${list.length - 10} more</div>` : ''}</div>` : ''}
    ${r.sales?.length ? `<div class="ask-list">${r.sales.map(sale).join('')}</div>` : ''}
    ${r.more ? `<a class="ask-more" href="${r.more.href}">${esc(r.more.label)}${icon('right', 15)}</a>` : ''}
    ${r.chips?.length ? `<div class="chips ask-chips">${r.chips.map(c => `<button class="chip" data-ask="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}</div>`;
}
function openAsk() {
  const s = sheet({
    title: 'Ask', cls: 'ask-sheet', wide: true,
    body: `<div class="ask-log" id="alog"></div>`,
    foot: `<form class="ask-f" id="af"><input class="input" id="aq" placeholder="Ask about a price, model, truck or sale…" autocomplete="off" enterkeyhint="send"><button class="btn primary" aria-label="Send">${icon('send', 18)}</button></form>`,
  });
  const el = s.el, logEl = $('#alog', el), body = $('.sheet-b', el);
  const draw = () => { logEl.innerHTML = askLog.join(''); hydrate(logEl); body.scrollTop = body.scrollHeight; };
  if (!askLog.length) askLog.push(askBubble({
    text: `Hi! Ask me about <b>your</b> parts and prices — I look through everything you've saved in this app. It works offline and is free.`,
    chips: ['Price of GE13', 'No price yet', 'Hino engines', 'What fits CD48?', 'Sold this month', 'Most expensive engine'],
  }));
  draw();
  const ask = q => {
    q = q.trim(); if (!q) return;
    askLog.push(`<div class="msg me"><div class="bub">${esc(q)}</div></div>`);
    let r;
    try { r = answer(q, allIt()); } catch (err) { console.error(err); r = { text: 'Sorry, something went wrong with that question. Try asking it another way.' }; }
    askLog.push(askBubble(r));
    if (askLog.length > 60) askLog.splice(1, 2);
    draw();
  };
  $('#af', el).onsubmit = e => { e.preventDefault(); const i = $('#aq', el); ask(i.value); i.value = ''; i.focus(); };
  el.addEventListener('click', e => {
    const c = e.target.closest('[data-ask]'); if (c) { ask(c.dataset.ask); return; }
    if (e.target.closest('a[href^="#/"]')) s.close();
  });
  setTimeout(() => $('#aq', el).focus(), 80);
}

// ============================================================ manage categories
function renderManage() {
  topbar({ title: 'Categories', back: '#/settings' });
  const known = new Set(C.groups.map(g => g.id));
  const sections = [...C.groups.map(g => ({ g, list: C.categories.filter(c => c.group === g.id) })),
    { g: { id: '', name: 'Other', icon: 'box' }, list: C.categories.filter(c => !known.has(c.group)) }].filter(x => x.list.length || x.g.id);
  view.innerHTML = `<div class="enter">
    <div class="ph" style="--i:0"><div class="ph-text"><div class="eyebrow">${icon('grid', 14)}Your setup</div><h1>Manage categories</h1>
      <p>Add your own categories, rename them, change their photo, move them to another group, or delete them. Nothing here needs code.</p></div>
      <button class="btn" data-list="groups">${icon('edit', 16)}Edit groups</button><button class="btn primary" data-cat-edit="">${icon('plus', 17)}Add category</button></div>
    ${sections.map(({ g, list }, k) => `<div class="section" style="--i:${k + 1};${k ? '' : 'margin-top:0'}"><div class="section-h"><h2>${icon(g.icon, 20)} ${esc(g.name)}</h2><span class="badge">${list.length}</span></div>
      ${list.length ? `<div class="rows">${list.map(c => {
        const n = allIt().filter(i => i.cat === c.id).length, idx = C.categories.indexOf(c);
        return `<div class="row"><div class="rt">${catPhoto(c) ? imgTag(catPhoto(c)) : `<div class="noimg">${icon(g.icon, 20)}</div>`}</div>
          <div class="rm"><b>${esc(c.name)}</b><span>${n} model${n === 1 ? '' : 's'}${c.desc ? ' · ' + esc(c.desc) : ''}</span></div>
          <button class="icon-btn" data-cat-move="${idx}|-1" aria-label="Move up" ${idx === 0 ? 'disabled' : ''}>${icon('up', 18)}</button>
          <button class="icon-btn" data-cat-move="${idx}|1" aria-label="Move down">${icon('down', 18)}</button>
          <button class="btn sm" data-cat-edit="${c.id}">${icon('edit', 14)}Edit</button></div>`;
      }).join('')}</div>` : `<div class="empty-s" style="border:1px dashed var(--line-2);border-radius:14px">No categories in this group yet.</div>`}</div>`).join('')}
  </div>`;
}

function openCatEditor(id) {
  const orig = id ? C.byId[id] : null;
  const c = orig ? structuredClone(orig) : { name: '', group: C.groups[0]?.id || '', desc: '', aka: '' };
  let photo = catPhoto(c);
  const count = id ? allIt().filter(i => i.cat === id).length : 0;
  const s = sheet({
    title: orig ? 'Edit category' : 'Add category',
    body: `<div class="form">
      <div class="field"><span class="lbl">Photo</span><div class="cat-photo"><div class="cp" id="cp"></div>
        <div class="stack" style="gap:8px"><button type="button" class="btn sm" data-cp="pick">${icon('image', 15)}Choose photo</button>
        ${isPhone() ? `<button type="button" class="btn sm" data-cp="cam">${icon('camera', 15)}Take photo</button>` : ''}
        <button type="button" class="btn sm ghost" data-cp="none">${icon('trash', 15)}No photo</button>
        ${orig?.img ? `<button type="button" class="btn sm ghost" data-cp="orig">Use website photo</button>` : ''}</div></div></div>
      <div class="field"><label for="c-name">Name</label><input class="input" id="c-name" value="${esc(c.name)}" placeholder="e.g. Air Tank" autofocus></div>
      <div class="field"><label for="c-group">Group</label><select class="input select" id="c-group" style="height:44px">
        ${C.groups.map(g => `<option value="${g.id}" ${c.group === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}<option value="__new">+ New group…</option></select>
        <input class="input hide" id="c-newgroup" placeholder="New group name"></div>
      <div class="field"><label for="c-desc">Short description <span class="opt">optional</span></label><input class="input" id="c-desc" value="${esc(c.desc)}" placeholder="e.g. Air tanks for brake systems"></div>
      <div class="field"><label for="c-aka">Other names people use <span class="opt">optional · helps search & Ask</span></label><input class="input" id="c-aka" value="${esc(c.aka)}" placeholder="e.g. tangki angin air tank"></div>
      ${orig ? `<div class="fhint">${count} model${count === 1 ? '' : 's'} in this category.</div>` : ''}
    </div>`,
    foot: `${orig ? `<button class="btn danger" data-del style="flex:0 0 auto">${icon('trash', 16)}</button>` : ''}<button class="btn" data-x>Cancel</button><button class="btn primary" data-save>${icon('check', 17)}Save</button>`,
  });
  const el = s.el;
  const drawPhoto = () => { $('#cp', el).innerHTML = photo ? imgTag(photo) : `<div class="noimg">${icon('image', 28)}</div>`; hydrate(el); };
  drawPhoto();
  $$('[data-cp]', el).forEach(b => b.onclick = async () => {
    const k = b.dataset.cp;
    if (k === 'none') photo = null;
    else if (k === 'orig') photo = { t: 'asset', src: orig.img };
    else { const f = (await pickFiles({ camera: k === 'cam', multiple: false }))[0]; if (!f) return; photo = await importPhoto(f); }
    drawPhoto();
  });
  $('#c-group', el).onchange = e => { $('#c-newgroup', el).classList.toggle('hide', e.target.value !== '__new'); if (e.target.value === '__new') $('#c-newgroup', el).focus(); };
  el.querySelector('[data-save]').onclick = async () => {
    const name = $('#c-name', el).value.trim();
    if (!name) { $('#c-name', el).focus(); return toast('Type a name'); }
    let group = $('#c-group', el).value;
    if (group === '__new') {
      const gname = $('#c-newgroup', el).value.trim();
      if (!gname) { $('#c-newgroup', el).focus(); return toast('Type the new group name'); }
      group = newId(gname, new Set(C.groups.map(g => g.id)));
      C.groups.push({ id: group, name: gname, icon: 'box' });
    }
    const data = { name, group, desc: $('#c-desc', el).value.trim(), aka: $('#c-aka', el).value.trim() };
    // photo: keep the website path in img, a picked photo in photo
    if (photo?.t === 'blob') { data.photo = photo; } else { data.photo = null; }
    if (orig) {
      if (photo?.t === 'asset') { data.img = photo.src; data.photo = null; } else if (!photo) { data.img = null; }
      Object.assign(orig, data);
    } else {
      C.categories.push({ id: newId(name, new Set(C.categories.map(x => x.id))), img: null, ...data });
    }
    await saveCatalog();
    s.close(); toast(orig ? 'Category saved' : `${name} added`);
  };
  el.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!count) {
      if (!await confirmBox({ title: `Delete ${orig.name}?`, text: 'This category has no models. It will be removed from your lists.' })) return;
      C.categories.splice(C.categories.indexOf(orig), 1); await saveCatalog(); s.close(); toast('Category deleted');
      if (location.hash === '#/c/' + id) go('#/manage');
      return;
    }
    const others = C.categories.filter(x => x.id !== id);
    const m = sheet({
      title: `Delete ${orig.name}?`,
      body: `<div class="form"><p class="muted" style="margin:0">It has ${count} model${count === 1 ? '' : 's'}. Choose where to move ${count === 1 ? 'it' : 'them'} first — nothing is lost.</p>
        <div class="field"><label for="mv">Move models to</label><select class="input select" id="mv" style="height:44px">${others.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div></div>`,
      foot: `<button class="btn" data-x>Cancel</button><button class="btn danger" data-ok>Move &amp; delete</button>`,
    });
    m.el.querySelector('[data-ok]').onclick = async () => {
      const to = $('#mv', m.el).value;
      await db.saveMany(allIt().filter(i => i.cat === id).map(i => ({ ...i, cat: to, updatedAt: Date.now() })));
      C.categories.splice(C.categories.indexOf(orig), 1); await saveCatalog();
      m.close(); s.close(); toast(`Moved to ${C.byId[to].name} and deleted`);
      if (location.hash === '#/c/' + id) go('#/c/' + to);
    };
  });
}

// generic editor for brands / conditions / groups / shop words
function openListEditor(kind) {
  const conf = {
    brands: { title: 'Brands', hint: 'Renaming a brand also updates the models that use it.', ph: 'Brand name' },
    conditions: { title: 'Conditions', hint: 'Renaming also updates the models that use it.', ph: 'e.g. Like new' },
    groups: { title: 'Groups', hint: 'Groups hold categories. A group that still has categories can be renamed but not deleted.', ph: 'Group name' },
    words: { title: 'Shop words', hint: 'Teach search and Ask your own words. Example: “kepala” means “cabin”, “gearbox” means “speed gear”.', ph: 'Word' },
  }[kind];
  let rows = kind === 'words' ? Object.entries(C.words).map(([w, m]) => ({ a: w, b: m }))
    : kind === 'groups' ? C.groups.map(g => ({ a: g.name, orig: g.name, id: g.id }))
    : C[kind].map(v => ({ a: v, orig: v }));
  const s = sheet({
    title: conf.title,
    body: `<div class="form"><div class="fhint" style="font-size:13px">${conf.hint}</div><div class="list-ed" id="led"></div>
      <button type="button" class="btn sm" data-add style="align-self:flex-start">${icon('plus', 15)}Add</button></div>`,
    foot: `<button class="btn" data-x>Cancel</button><button class="btn primary" data-save>${icon('check', 17)}Save</button>`,
  });
  const el = s.el;
  const read = () => $$('.le-row', el).forEach((r, i) => { rows[i].a = $('[data-a]', r).value; if (kind === 'words') rows[i].b = $('[data-b]', r).value; });
  const draw = () => {
    $('#led', el).innerHTML = rows.map((r, i) => `<div class="le-row">
      <input class="input" data-a value="${esc(r.a)}" placeholder="${conf.ph}">
      ${kind === 'words' ? `<span class="faint">means</span><input class="input" data-b value="${esc(r.b || '')}" placeholder="e.g. cabin">` : ''}
      <button type="button" class="icon-btn" data-rm="${i}" aria-label="Remove">${icon('trash', 16)}</button></div>`).join('') || `<div class="empty-s">Nothing yet — tap Add.</div>`;
    $$('[data-rm]', el).forEach(b => b.onclick = () => {
      read();
      const r = rows[+b.dataset.rm];
      if (kind === 'groups' && r.id && C.categories.some(c => c.group === r.id)) return toast('Move its categories to another group first');
      rows.splice(+b.dataset.rm, 1); draw();
    });
  };
  draw();
  el.querySelector('[data-add]').onclick = () => { read(); rows.push({ a: '', b: '' }); draw(); $$('[data-a]', el).at(-1).focus(); };
  el.querySelector('[data-save]').onclick = async () => {
    read();
    rows = rows.filter(r => r.a.trim() && (kind !== 'words' || (r.b || '').trim()));
    if (kind === 'words') {
      C.words = Object.fromEntries(rows.map(r => [norm(r.a), norm(r.b)]));
    } else if (kind === 'groups') {
      const taken = new Set(C.groups.map(g => g.id));
      C.groups = rows.map(r => r.id ? { ...C.groups.find(g => g.id === r.id), name: r.a.trim() } : (() => { const id = newId(r.a, taken); taken.add(id); return { id, name: r.a.trim(), icon: 'box' }; })());
    } else {
      const field = kind === 'brands' ? 'brand' : 'condition';
      const changed = [];
      for (const r of rows) if (r.orig && r.orig !== r.a.trim()) for (const it of allIt()) if (it[field] === r.orig) { it[field] = r.a.trim(); changed.push(it); }
      if (changed.length) await db.saveMany(changed);
      C[kind] = [...new Set(rows.map(r => r.a.trim()))];
    }
    await saveCatalog();
    s.close(); toast(`${conf.title} saved`);
  };
}

// ============================================================ help
function renderHelp() {
  topbar({ title: 'Help', back: '#/settings' });
  const H = [
    ['plus', 'Add a model', `Tap the gold <b>+</b> (phone) or <b>Add a model</b> (PC). Choose the category, type the model name, add photos — on the phone you can use the camera. Brand, code, fits and price are optional; you can fill them in later with <b>Edit</b>.`],
    ['tag', 'Set or change a price', `Open the model and tap <b>Set price</b> (or <b>Change</b>). If one person told you, type one price. If two people said different prices, type both — e.g. <b>1500</b> to <b>1700</b> — and tap who told you. The old price is kept in <b>Price history</b>.`],
    ['cash', 'I sold something', `Open the model and tap <b>Sold it</b>. Type what it sold for (optional). Choose <b>That was the last one</b> to take it off your lists — photos, prices and history are kept, and you can find it under the <b>Sold</b> chip in its category or with search. Choose <b>I still have more</b> to just log the sale. Made a mistake? Tap <b>Undo</b>, or open it and tap <b>Back in stock</b>.`],
    ['trash', 'Delete a model for good', `Open the model, scroll down and tap <b>Delete this model</b>. This removes everything, so use <b>Sold it</b> instead if you want to keep the history.`],
    ['image', 'Photos', `Add photos from <b>Edit</b> or the <b>+</b> next to the photos. The first photo is the cover — tap <b>Make cover</b> on another one to change it. Tap a photo to see it full screen.`],
    ['grid', 'Add, rename or delete a category', `Settings → <b>Categories &amp; groups</b>. Tap <b>Add category</b> for a new one, or <b>Edit</b> on any category to rename it, change its photo, move it to another group or delete it. If it has models you'll be asked where to move them. Use the arrows to change the order.`],
    ['edit', 'Brands, conditions and groups', `Settings → <b>Brands</b> / <b>Conditions</b>, or <b>Edit groups</b> on the categories page. Add, rename or remove items. Renaming a brand updates every model that uses it.`],
    ['chat', 'The Ask box', `Tap <b>Ask</b> and type a question, e.g. <i>price of GE13</i>, <i>Hino engines</i>, <i>no price yet</i>, <i>what fits CD48</i>, <i>sold this month</i>, <i>engines under 5000</i>, <i>cheapest rim</i>, <i>how many Isuzu engines</i>, <i>what is laibar</i>. It only knows what you've saved in the app. If it doesn't understand a word, add it in Settings → <b>Shop words</b>.`],
    ['search', 'Search', `Tap the search icon (or press <b>Ctrl K</b> on PC). Type any part of a name, code, brand or truck model — small typos are fine.`],
    ['users', 'Family names', `Settings → <b>Family</b>. Change “Brother 1 / Brother 2” to real names, or add more people. These are the names you tap when setting a price.`],
    ['download', 'Backup & moving to a new device', `Settings → <b>Save a backup file</b> saves everything (models, photos, prices, your categories and lists) into one file. On another PC or phone open the app and use <b>Restore from backup</b>. Even with cloud sync on, save a backup once a month — it is your own copy.`],
    ['camera', 'Quick capture, voice and sending to customers', `<b>Quick capture</b> (the camera button at the bottom on the phone, or in the sidebar): the camera opens straight away. Take the photo, tap the category, type or say the name and price, then <b>Save</b>. <b>Save &amp; next</b> keeps the category and opens the camera again — good for walking the yard. If you already have that model, it asks whether to add the photo and price to it.<br><br><b>Voice:</b> tap the round mic and speak, e.g. “GE13, Father says 5500” or “front axle CD48, 1500 to 1700, Brother 1”. It fills in the model, category, price and who — check it, then Save. The mic is also in <b>Set price</b>. Voice needs internet on most phones and works best in Chrome. If the mic is blocked, tap the lock icon next to the web address and allow it.<br><br><b>Send to customer:</b> on a model tap <b>Send</b> (or on the quote page). It makes a picture card with the photo, name, what it fits and the price (your “start at” price, another price, or no price). Tap <b>Share</b> and pick WhatsApp. Put your phone number on the card once — it is remembered.`],
    ['trend', 'Business tools — price list & price watch', `Open <b>Business tools</b> (sidebar, Home, or Settings on the phone).<br><br><b>Price list:</b> for bulk buyers. Tap <b>Pick models</b> and tick as many as you want (search, filter by category, or <b>Select all shown</b>), or add a whole category in one go. You can also tap <b>Add to price list</b> on any model, or <b>Price list</b> on a category page. Use + / − for how many pieces. Tap a price to give a <b>deal price</b> for this list only. Choose which price to show (top, range, lowest or none), type a discount like <b>10%</b> or <b>500</b>, then <b>Copy for WhatsApp</b>, <b>Share as image</b> or <b>Print / save PDF</b>. The list stays until you clear it.<br><br><b>Price watch:</b> prices that went up or down, ranges where the family differ a lot, sales that don't match your price, and prices you haven't checked for a while.`],
    ['cloud', 'Cloud sync — PC and phone together', `<b>Set up (once, on the PC):</b> Settings → <b>Set up cloud sync</b> and follow the 5 steps. Your data goes to your own free Supabase project; only you can sign in.<br><br><b>Phone:</b> on the PC open Settings → <b>Cloud settings</b> → <b>Copy phone setup link</b>, send it to yourself, open it on the phone and sign in with the same email and password. Then in the phone's browser menu tap <b>Add to Home screen</b> (Chrome) or <b>Share → Add to Home Screen</b> (Safari).<br><br><b>Every day:</b> nothing to do. Changes upload by themselves within a few seconds, and the other device picks them up within a minute or when you open the app. The cloud icon next to Settings shows green = up to date, gold = syncing, red = problem. No internet? Keep working — it syncs when you are back online.<br><br><b>Same model changed on both?</b> The newest change wins.<br><b>Problem?</b> Settings → Cloud sync shows the reason. "Wrong email or password" → sign in again. "The table is missing" → run the setup code again (step 2). Free Supabase projects pause after a week with no use — open supabase.com and press <b>Restore</b>, your data is safe.`],
    ['sun', 'Light or dark', `Tap the sun/moon icon, or Settings → <b>Theme</b>.`],
    ['alert', 'Something looks wrong', `Close and reopen the app first. If categories got messed up, Settings → <b>Reset categories &amp; lists</b> brings back the original 38 (your models are kept). Your data is only lost if you use <b>Erase everything</b> or clear the browser's data — so keep a backup.`],
  ];
  view.innerHTML = `<div class="enter">
    <div class="ph" style="--i:0"><div class="ph-text"><div class="eyebrow">${icon('help', 14)}Help</div><h1>How to do things</h1>
      <p>Everything in this app can be done from the screens — tap a topic to see the steps.</p></div>
      <button class="btn primary" data-act="ask">${icon('chat', 17)}Open Ask</button></div>
    <div class="help stagger" style="--i:1">${H.map(([ic, t, b], i) => `<details class="help-i" style="--i:${i}" ${i === 0 ? 'open' : ''}><summary>${icon(ic, 18)}<b>${t}</b>${icon('down', 18, 'chev')}</summary><div class="help-b">${b}</div></details>`).join('')}</div>
  </div>`;
}

// ============================================================ cloud sync
function ago(t) {
  if (!t) return 'never';
  const s = (Date.now() - t) / 1000;
  if (s < 50) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  return fmtDate(new Date(t).toISOString().slice(0, 10));
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function syncText(st = cloud.getStatus()) {
  if (!cloud.conf()) return { t: 'Not set up', d: 'Use the same models, prices and photos on your PC and phone', cls: 'off' };
  if (!cloud.session()) return { t: 'Signed out', d: st.error || 'Sign in to keep syncing', cls: 'warn' };
  if (st.state === 'syncing') return { t: 'Syncing…', d: st.email, cls: 'busy' };
  if (st.state === 'offline') return { t: 'Offline', d: `${st.pending ? plural(st.pending, 'change') + ' waiting · ' : ''}syncs when the internet is back`, cls: 'warn' };
  if (st.state === 'error') return { t: 'Sync problem', d: st.error, cls: 'bad' };
  return { t: st.pending ? `${plural(st.pending, 'change')} to upload` : 'Up to date', d: `${st.email} · last synced ${ago(st.last)}`, cls: st.pending ? 'busy' : 'ok' };
}
function syncIcon() {
  const x = syncText();
  return `<a class="icon-btn sync-ic" id="syncic" data-s="${x.cls}" href="#/settings" title="Cloud: ${esc(x.t)}">${icon(x.cls === 'off' ? 'cloudoff' : 'cloud', 18)}<i></i></a>`;
}
function cloudRows() {
  const x = syncText(), on = cloud.connected();
  return `<div class="set-row"><span class="sync-dot" data-s="${x.cls}"></span><div class="sx"><b>${esc(x.t)}</b><span>${esc(x.d)}</span></div>
      ${on ? `<button class="btn sm" data-act="cloudsync" ${x.t === 'Syncing…' ? 'disabled' : ''}>${icon('sync', 15)}Sync now</button>` : ''}</div>
    <button class="set-row" data-act="cloud"><div class="sx"><b>${on ? 'Cloud settings' : cloud.conf() ? 'Sign in' : 'Set up cloud sync'}</b><span>${on ? 'Phone setup link, sign out' : 'Free, private Supabase account — step by step'}</span></div>${icon('right', 18)}</button>`;
}
function updateSyncUI() {
  const old = $('#syncic');
  if (old) old.outerHTML = syncIcon();
  const rows = $('#cloudrows');
  if (rows) rows.innerHTML = cloudRows();
  const live = $('#cloud-live');
  if (live) { const x = syncText(); live.innerHTML = `<span class="sync-dot" data-s="${x.cls}"></span><div><b>${esc(x.t)}</b><span>${esc(x.d)}</span></div>`; }
}

function connectFromLink(qs) {
  try {
    cloud.setConf(qs.get('u'), qs.get('k'));
    history.replaceState(null, '', location.pathname + '#/settings'); // keep the key out of the address bar
    render();
    toast('Cloud details added — now sign in');
    setTimeout(openCloud, 300);
  } catch (e) { toast(e.message); go('#/settings'); }
}

function openCloud() {
  const c = cloud.conf(), on = cloud.connected();
  const step = (n, title, body) => `<div class="cstep" style="--i:${n}"><span class="cnum">${n}</span><div class="cstep-b"><b>${title}</b>${body}</div></div>`;
  const login = `<div class="form-row"><div class="field"><label>Email</label><input class="input" data-cemail type="email" autocomplete="username" value="${esc(cloud.session()?.user?.email || '')}" placeholder="you@gmail.com"></div>
      <div class="field"><label>Password</label><input class="input" data-cpass type="password" autocomplete="current-password" placeholder="At least 6 characters"></div></div>
    <div class="cbtns"><button class="btn primary" data-signin>${icon('key', 16)}Sign in</button><button class="btn" data-signup>${icon('plus', 16)}Create my account</button></div>
    <p class="fhint">First time: tap <b>Create my account</b> on the PC. On the phone tap <b>Sign in</b> with the same email and password.</p>`;
  const body = on ? `
    <div class="cloud-live" id="cloud-live"></div>
    <div class="cblock"><b>${icon('link', 16)}Set up your phone in 10 seconds</b>
      <p>Copy this link and send it to yourself (WhatsApp or email). Open it on the phone, then sign in with the same email and password.</p>
      <div class="cbtns"><button class="btn" data-copylink>${icon('copy', 16)}Copy phone setup link</button></div></div>
    <div class="cblock"><b>${icon('alert', 16)}Lock your account (do this once)</b>
      <p>In Supabase: <b>Authentication → Sign In / Providers</b> → turn off <b>Allow new users to sign up</b> → Save. Then nobody else can make an account in your project.</p></div>
    <div class="cblock"><b>${icon('info', 16)}How it works</b>
      <p>The app always saves on the device first, so it works with no internet. When online it uploads your changes and picks up the other device's changes within a minute (or tap Sync now). If the same model was changed on both, the newest change wins. Photos download the first time you open them.</p></div>`
    : c ? `
    <div class="cloud-live"><span class="sync-dot" data-s="ok"></span><div><b>Project linked</b><span>${esc(c.url)}</span></div></div>
    <div class="cblock"><b>${icon('key', 16)}Sign in</b>
      <p>Use the same email and password as on your other device.</p>${login}</div>
    <details class="cblock cmore"><summary><b>${icon('settings', 16)}Change project details</b>${icon('down', 16, 'chev')}</summary>
      <div class="form"><div class="field"><label>Project URL</label><input class="input" data-curl value="${esc(c.url)}" spellcheck="false" autocapitalize="off" autocomplete="off"></div>
      <div class="field"><label>anon / publishable key</label><input class="input" data-ckey value="${esc(c.key)}" spellcheck="false" autocapitalize="off" autocomplete="off"></div>
      <div class="cbtns"><button class="btn sm" data-copysql>${icon('copy', 15)}Copy setup code</button><button class="btn sm danger" data-cforget>Remove these details</button></div></div></details>`
    : `<div class="csteps">
    ${step(1, 'Make a free Supabase account and project', `<p>Go to <b>supabase.com</b> → <b>Start your project</b> → sign up. Then <b>New project</b>: name it <i>mrs-parts-book</i>, make a database password (save it somewhere), region <b>Southeast Asia (Singapore)</b> → Create. Wait 1–2 minutes.</p>`)}
    ${step(2, 'Create the storage for your data', `<p>In the project open <b>SQL Editor</b> → <b>New query</b> → paste the setup code → <b>Run</b>. It should say <i>Success. No rows returned</i>.</p><div class="cbtns"><button class="btn sm" data-copysql>${icon('copy', 15)}Copy setup code</button></div>`)}
    ${step(3, 'Turn off email confirmation', `<p><b>Authentication → Sign In / Providers → Email</b> → turn off <b>Confirm email</b> → Save. (Or leave it on and click the link Supabase emails you.)</p>`)}
    ${step(4, 'Paste your project details', `<p><b>Project URL:</b> tap <b>Connect</b> at the top → <b>Server</b> tab → copy the value next to <b>SUPABASE_URL</b> (it looks like https://abcd1234.supabase.co).<br><b>Key:</b> <b>Project Settings → API Keys</b> → copy the <b>Publishable key</b> (starts with sb_publishable_). Never use the <b>Secret</b> key.</p>
      <div class="form"><div class="field"><label>Project URL</label><input class="input" data-curl value="${esc(c?.url || '')}" placeholder="https://abcd1234.supabase.co" spellcheck="false" autocapitalize="off" autocomplete="off"></div>
      <div class="field"><label>anon / publishable key</label><input class="input" data-ckey value="${esc(c?.key || '')}" placeholder="eyJhbGciOi…  or  sb_publishable_…" spellcheck="false" autocapitalize="off" autocomplete="off"></div></div>`)}
    ${step(5, 'Sign in', login)}
    <p class="fhint">On the phone? If the PC is already set up, open the <b>phone setup link</b> (PC → Settings → Cloud settings) instead — then only step 5 is left.</p>
  </div>`;
  const s = sheet({
    title: on ? 'Cloud sync' : 'Set up cloud sync',
    wide: true, cls: 'cloud-sheet', body,
    foot: on ? `<button class="btn danger" data-signout>${icon('logout', 16)}Sign out</button><button class="btn primary" data-csync>${icon('sync', 16)}Sync now</button>`
      : `<button class="btn" data-x>Close</button>`,
  });
  const el = s.el;
  updateSyncUI();
  const busy = (b, v) => { b.disabled = v; b.classList.toggle('is-busy', v); };
  const login2 = async (create, btn) => {
    const email = $('[data-cemail]', el).value.trim(), pass = $('[data-cpass]', el).value;
    try {
      const u = $('[data-curl]', el), k = $('[data-ckey]', el);
      if (u) cloud.setConf(u.value, k.value);
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Type your email');
      if (pass.length < 6) throw new Error('The password needs at least 6 characters');
      busy(btn, true);
      await cloud.signIn(email, pass, create);
      s.close();
      const st = cloud.getStatus();
      toast(st.state === 'idle' ? 'Connected — your data is synced' : st.error || 'Signed in', { ms: 5000 });
      renderKeep();
      setTimeout(openCloud, 450); // show the phone link + lock-account tip
    } catch (e) { toast(e.message, { ms: 6500 }); }
    finally { busy(btn, false); }
  };
  $('[data-signin]', el)?.addEventListener('click', e => login2(false, e.currentTarget));
  $('[data-signup]', el)?.addEventListener('click', e => login2(true, e.currentTarget));
  $('[data-copysql]', el)?.addEventListener('click', async () => { await copyText(cloud.SETUP_SQL); toast('Setup code copied — paste it in the SQL Editor'); });
  $('[data-copylink]', el)?.addEventListener('click', async () => { await copyText(cloud.setupLink()); toast('Phone setup link copied'); });
  $('[data-cforget]', el)?.addEventListener('click', () => { cloud.forget(); s.close(); renderKeep(); setTimeout(openCloud, 350); });
  $('[data-csync]', el)?.addEventListener('click', async e => { const b = e.currentTarget; busy(b, true); await cloud.sync(); busy(b, false); });
  $('[data-signout]', el)?.addEventListener('click', async () => {
    if (!(await confirmBox({ title: 'Sign out of cloud?', text: 'Your data stays on this device. Changes you make later upload after you sign in again.', ok: 'Sign out', danger: false }))) return;
    cloud.signOut(); s.close(); toast('Signed out'); renderKeep();
  });
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); }
  catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
}

// ============================================================ backup
const toDataURL = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
const fromDataURL = u => fetch(u).then(r => r.blob());

async function exportBackup() {
  toast('Preparing backup…', { ms: 1500 });
  const photos = [];
  for (const p of await db.allPhotos()) photos.push({ id: p.id, full: await toDataURL(p.full), thumb: p.thumb ? await toDataURL(p.thumb) : null });
  const data = { app: 'mrs-parts-book', v: 2, exportedAt: new Date().toISOString(), family, catalog: catalogData(), items: allIt(), photos };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `MRS Parts Book backup ${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Backup saved');
}

async function importBackup() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    try {
      const data = JSON.parse(await inp.files[0].text());
      if (data.app !== 'mrs-parts-book') throw new Error('not ours');
      for (const p of data.photos || []) await db.putPhoto({ id: p.id, full: await fromDataURL(p.full), thumb: p.thumb ? await fromDataURL(p.thumb) : null });
      const mine = Object.fromEntries(allIt().map(i => [i.id, i]));
      (data.items || []).forEach(migrate);
      const incoming = (data.items || []).filter(i => !mine[i.id] || (i.updatedAt || 0) > (mine[i.id].updatedAt || 0));
      await db.saveMany(incoming);
      if (Array.isArray(data.family) && data.family.length) { family = data.family; await db.setKV('family', family); }
      if (data.catalog?.categories) { Object.assign(C, data.catalog); await saveCatalog(); }
      toast(`Restored ${incoming.length} model${incoming.length === 1 ? '' : 's'}`);
    } catch { toast('That file is not an MRS Parts Book backup'); }
  };
  inp.click();
}

async function seedWebsite({ quiet } = {}) {
  const have = new Set(allIt().filter(i => i.cat === 'engine').map(i => (i.code || i.name).toUpperCase()));
  const now = Date.now();
  const add = WEBSITE_ENGINES.filter(e => !have.has(e.code.toUpperCase())).map((e, k) => ({
    id: db.uid() + k, cat: 'engine', name: e.code, code: e.code, brand: e.brand, fits: e.fits, spec: e.spec,
    photos: e.photo ? [{ t: 'asset', src: `img/eng/${e.photo}.jpg` }] : [], price: {}, history: [], sales: [],
    source: 'website', createdAt: now, updatedAt: now,
  }));
  if (add.length) await db.saveMany(add);
  if (!quiet) toast(add.length ? `Added ${add.length} engines` : 'You already have all website engines');
}

// ============================================================ events
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-cat-move],[data-showsold],[data-list],[data-cat-edit],[data-act],[data-group],[data-brand],[data-layout],[data-tab],[data-g],[data-del-hist],[data-del-sale],[data-theme-set],[data-fam-del],[data-price-id],[data-share-id]');
  if (!t) return;
  const id = (location.hash.match(/^#\/i\/([\w]+)/) || [])[1];
  const it = id && db.getItem(id);
  const d = t.dataset;
  if (d.group) { ui.group = d.group; renderKeep(); return; }
  if (d.brand) { const c = location.hash.split('/')[2]; ui.brand[c] = d.brand; ui.showSold = null; renderKeep(); return; }
  if (d.layout) { ui.layout = d.layout; localStorage.setItem('mrs-layout', d.layout); renderKeep(); return; }
  if (d.tab) { ui.itemTab = d.tab; renderKeep(); return; }
  if (d.g != null && view._gal) { view._gal.set(+d.g); return; }
  if (d.themeSet) { setTheme(d.themeSet); renderKeep(); return; }
  if (d.famDel != null) { family.splice(+d.famDel, 1); await db.setKV('family', family); return; }
  if (d.catMove) {
    const [i, dir] = d.catMove.split('|').map(Number), j = i + dir;
    if (j < 0 || j >= C.categories.length) return;
    [C.categories[i], C.categories[j]] = [C.categories[j], C.categories[i]];
    await saveCatalog(); return;
  }
  if (d.showsold) { ui.showSold = ui.showSold === d.showsold ? null : d.showsold; renderKeep(); return; }
  if (d.list) { openListEditor(d.list); return; }
  if (d.catEdit != null) { openCatEditor(d.catEdit || null); return; }
  if (d.shareId) { const x = db.getItem(d.shareId); if (x) openShare(x); return; }
  if (d.priceId) { const x = db.getItem(d.priceId); if (x) openPrices(x); return; }
  if (d.delHist && it) {
    const h = it.history.find(x => x.id === d.delHist);
    it.history = it.history.filter(x => x !== h); await db.saveItem(it);
    toast('Removed from history', { action: 'Undo', onAction: async () => { it.history.push(h); await db.saveItem(it); } });
    return;
  }
  if (d.delSale && it) {
    const s = it.sales.find(x => x.id === d.delSale);
    it.sales = it.sales.filter(x => x !== s); await db.saveItem(it);
    toast('Sale deleted', { action: 'Undo', onAction: async () => { it.sales.push(s); await db.saveItem(it); } });
    return;
  }
  switch (d.act) {
    case 'search': openSearch(); break;
    case 'add': openAdd(d.cat); break;
    case 'theme': setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'); renderKeep(); break;
    case 'edit': it && openItemForm({ item: it }); break;
    case 'prices': it && openPrices(it); break;
    case 'sold': it && openSold(it); break;
    case 'restock': if (it) { delete it.status; delete it.soldAt; await db.saveItem(it); toast(`${it.name} is back on your lists`); } break;
    case 'ask': openAsk(); break;
    case 'quick': openQuick({ cat: (location.hash.match(/^#\/c\/([\w]+)/) || [])[1] || (it && it.cat) || '' }); break;
    case 'share': it && openShare(it); break;
    case 'resetcat': if (await confirmBox({ title: 'Reset categories & lists?', text: 'Categories, groups, brands, conditions and shop words go back to the original setup. Your models are kept — any in a category you added will show under "Other".', ok: 'Reset', danger: false })) {
      await resetCatalog(); toast('Categories and lists reset');
    } break;
    case 'zoom': if (it && !$('.g-main', view)._swiped) lightbox(it.photos, view._gal?.get() || 0); if ($('.g-main', view)) $('.g-main', view)._swiped = false; break;
    case 'gprev': e.stopPropagation(); view._gal?.set(view._gal.get() - 1); break;
    case 'gnext': e.stopPropagation(); view._gal?.set(view._gal.get() + 1); break;
    case 'addphoto': if (it) {
      const files = await pickFiles({ camera: false });
      if (!files.length) break;
      toast('Saving photo…');
      const list = await importPhotos(files);
      if (!list.length) break;
      it.photos.push(...list);
      await db.saveItem(it); toast(list.length > 1 ? `${list.length} photos added` : 'Photo added');
    } break;
    case 'delete': if (it && await confirmBox({ title: 'Delete this model?', text: `${it.name} with its photos, prices and sales will be removed for good. If you sold it, use "Sold it" instead — that keeps the history.`, ok: 'Delete for good' })) {
      const cat = it.cat; await db.deleteItem(it.id); toast('Model deleted'); go('#/c/' + cat);
    } break;
    case 'famadd': family.push(''); await db.setKV('family', family); setTimeout(() => $$('[data-fam]').at(-1)?.focus(), 30); break;
    case 'cloud': openCloud(); break;
    case 'cloudsync': await cloud.sync(); { const st = cloud.getStatus(); toast(st.state === 'idle' ? 'Synced' : st.error || 'Will sync when online'); } break;
    case 'export': exportBackup(); break;
    case 'import': importBackup(); break;
    case 'seed': seedWebsite(); break;
    case 'wipe': if (await confirmBox({ title: 'Erase everything?', text: cloud.connected() ? 'Everything on THIS device is deleted. Your cloud copy is not touched and downloads again on the next sync.' : 'All models, prices, sales and photos on this device will be deleted. Save a backup first if you might need them.', ok: 'Erase all' })) {
      await db.wipeAll(); toast('Everything erased'); go('#/');
    } break;
  }
});
document.addEventListener('change', e => {
  if (e.target.matches('[data-sort]')) { ui.sort = e.target.value; localStorage.setItem('mrs-sort', ui.sort); renderKeep(); }
  if (e.target.matches('[data-fam]')) { family[+e.target.dataset.fam] = e.target.value.trim(); family = family.filter(Boolean); db.setKV('family', family); }
});
document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
    const cq = !typing && e.key === '/' && $('#cmdq');
    if (cq) { e.preventDefault(); cq.focus(); cq.value = '/'; cq.dispatchEvent(new Event('input')); }
    else if (!$('.palette')) { e.preventDefault(); openSearch(); }
  }
});

function setTheme(t) {
  localStorage.setItem('mrs-theme', t);
  const real = t === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t;
  document.documentElement.dataset.theme = real;
  $('meta[name="theme-color"]').content = real === 'light' ? '#f4f5f7' : '#060a10';
}

// ============================================================ router
let lastRoute = null;
function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const [a, b] = path.split('/');
  return { a: a || 'home', b, qs: new URLSearchParams(qs || '') };
}
async function draw() {
  const { a, b, qs } = parse();
  view.onclick = null;
  shell(a === 'c' ? 'cats' : a === 'i' ? 'cats' : ['pricelist', 'watch'].includes(a) ? 'tools' : a);
  if (a === 'home') renderHome();
  else if (a === 'cats') renderCats(qs.get('g'));
  else if (a === 'c') renderCategory(b);
  else if (a === 'i') renderItem(b);
  else if (a === 'check') renderCheck();
  else if (a === 'sales') renderSales();
  else if (a === 'settings') await renderSettings();
  else if (a === 'manage') renderManage();
  else if (a === 'help') renderHelp();
  else if (a === 'tools') renderTools();
  else if (a === 'pricelist') renderPriceList(qs);
  else if (a === 'compare' || a === 'quote') { location.replace('#/tools'); return; }
  else if (a === 'practice') { location.replace('#/tools'); return; }
  else if (a === 'watch') renderWatch();
  else if (a === 'connect') { connectFromLink(qs); return; }
  else renderMissing();
  hydrate(view);
}
function render() {
  const key = location.hash;
  const first = lastRoute === null;
  const changed = key !== lastRoute;
  if (changed && !key.startsWith('#/i/')) ui.itemTab = 'history';
  lastRoute = key;
  const run = async () => { await draw(); if (changed) window.scrollTo(0, 0); };
  if (changed && !first && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const vt = document.startViewTransition(run);
    [vt.ready, vt.finished, vt.updateCallbackDone].forEach(p => p.catch(() => {}));
  }
  else run();
}
// re-render in place (keeps scroll, no page animation)
function renderKeep() {
  const y = scrollY;
  draw().then(() => {
    view.querySelectorAll('.enter > *, .stagger > *').forEach(el => (el.style.animation = 'none'));
    scrollTo(0, y);
  });
}

// ============================================================ start
(async function start() {
  startNetworkBg();
  await db.loadItems();
  await loadCatalog();
  family = await db.getKV('family', family);
  const old = items().filter(migrate);
  if (old.length) await db.saveMany(old);
  if (!(await db.getKV('seeded', false))) { await seedWebsite({ quiet: true }); await db.setKV('seeded', true); }
  db.persist();
  db.onChange(() => renderKeep());
  setPhotoFetcher(cloud.fetchPhoto);
  cloud.onStatus(updateSyncUI);
  initQuick({ people, whoText, setPrice, openItemForm, go, copyText });
  initTools({ view, topbar, thumbOf, allIt, getItem: db.getItem, whoText, copyText, renderKeep });
  cloud.initCloud({
    onRemoteChange: async () => { // the other device changed something
      family = await db.getKV('family', family);
      await loadCatalog();
      db.refresh();
    },
  });
  addEventListener('hashchange', render);
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
})();
