// Price tools: What to quote, Compare, Price watch.
// Everything is worked out from the user's own prices, history and sales —
// free, offline, no AI.
import { C } from './catalog.js';
import { icon } from './icons.js';
import { $, $$, esc, toast, sheet, hydrate, fmtDate, avatar } from './ui.js';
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
  const cards = [
    ['quote', 'target', 'What should I quote?', 'A customer asks for a part — see your price, what it really sold for and similar parts, with a starting price.', `${pr.length} model${pr.length === 1 ? '' : 's'} with a price`],
    ['compare', 'compare', 'Compare models', 'Put 2 to 4 models side by side — price, brand, condition and what they fit.', compareIds().length ? `${compareIds().length} picked` : 'Pick any models'],
    ['watch', 'clock', 'Price watch', 'Prices that went up or down, prices to check again, and where the family gave different prices.', stale ? `${stale} to check again` : 'Nothing old to check'],
  ];
  return `<div class="tool-grid ${compact ? 'compact' : ''}">${cards.map(([r, ic, t, d, s], i) => `<a class="tool spot" href="#/${r}" style="--i:${i}">
    <span class="tool-ic">${icon(ic, 22)}</span><div class="tool-b"><b>${t}</b><p>${d}</p></div>
    <span class="tool-s">${s}${icon('right', 15)}</span></a>`).join('')}</div>`;
}

export function renderTools() {
  X.topbar({ title: 'Price tools', back: '#/' });
  const n = priced().length;
  X.view.innerHTML = `<div class="enter">
    ${head('trend', 'Learn the market', 'Price tools', 'Tools that use your own prices, price history and sales to help you quote with confidence. Free and offline.')}
    <div style="--i:1">${toolCards()}</div>
    ${n < 5 ? `<div class="insight" style="--i:2;margin-top:18px">${icon('info', 18)}<div>These tools get smarter with more prices. You have <b>${n}</b> priced model${n === 1 ? '' : 's'} — set prices for the parts you sell most in <a href="#/check"><b>No price yet</b></a>.</div></div>` : ''}
  </div>`;
}

// ============================================================ model picker
function pickModel({ title, skip = [], near = null, onPick }) {
  const s = sheet({ title, body: `<div class="form"><input class="input" data-pq placeholder="Type a model, code, brand or category…" autocomplete="off" enterkeyhint="search"><div class="rows pick-list" data-pl></div></div>` });
  const el = s.el, inp = $('[data-pq]', el), out = $('[data-pl]', el);
  const suggest = () => {
    const all = X.allIt().filter(i => !skip.includes(i.id));
    const same = near ? all.filter(i => i.cat === near.cat) : [];
    const rest = all.filter(i => priceOf(i) && !same.includes(i)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return [...same, ...rest];
  };
  const draw = () => {
    const q = inp.value.trim();
    const list = (q ? search(q, X.allIt()).items : suggest()).filter(i => !skip.includes(i.id)).slice(0, 14);
    out.innerHTML = (!q && list.length ? `<div class="pick-h">${near ? `Same category as ${esc(near.name)}, then recently priced` : 'Recently priced'}</div>` : '') +
      (list.map(it => { const p = priceOf(it); return `<button type="button" class="row" data-id="${it.id}"><div class="rt">${X.thumbOf(it)}</div>
        <div class="rm"><b>${esc(it.name)}${it.status === 'sold' ? ' <span class="badge green">Sold</span>' : ''}</b><span>${esc(subOf(it))}</span></div>
        <div class="rp tnum">${p ? priceText(p, { short: true }) : '<span class="faint" style="font:500 12.5px var(--f-body)">No price</span>'}</div></button>`; }).join('')
      || `<div class="empty-s">${q ? `Nothing found for “${esc(q)}”.` : 'No models yet.'}</div>`);
    hydrate(out);
  };
  inp.oninput = draw;
  draw();
  out.onclick = e => { const b = e.target.closest('[data-id]'); if (b) { s.close(); onPick(X.getItem(b.dataset.id)); } };
  setTimeout(() => inp.focus(), 90);
}

// ============================================================ compare
const CMP = 'mrs-compare';
export const compareIds = () => { try { return (JSON.parse(localStorage.getItem(CMP)) || []).filter(id => X.getItem(id)); } catch { return []; } };
const saveCmp = ids => localStorage.setItem(CMP, JSON.stringify([...new Set(ids)].slice(-4)));
export function addToCompare(id) { saveCmp([...compareIds().filter(x => x !== id), id]); location.hash = '#/compare'; }

export function renderCompare(qs) {
  if (qs.get('ids')) { saveCmp(qs.get('ids').split(',').filter(id => X.getItem(id))); history.replaceState(null, '', location.pathname + '#/compare'); }
  X.topbar({ title: 'Compare', back: '#/tools' });
  const list = compareIds().map(X.getItem);
  const n = list.length;
  const btns = `${n < 4 ? `<button class="btn primary" data-tool="cmp-add">${icon('plus', 17)}Add a model</button>` : ''}${n ? `<button class="btn" data-tool="cmp-clear">${icon('close', 16)}Clear</button>` : ''}`;
  const top = head('compare', 'Price tools', 'Compare models', 'Up to 4 models side by side. Cheapest price in green, highest in gold. Rows that are the same for all are faded.', btns);
  if (!n) {
    X.view.innerHTML = `<div class="enter">${top}<div style="--i:1">${empty('compare', 'Pick models to compare', 'For example two engines a customer is choosing between. You can also tap Compare on any model page.', `<button class="btn primary" data-tool="cmp-add">${icon('plus', 18)}Pick the first model</button>`)}</div></div>`;
    return;
  }
  const ps = list.map(priceOf), mids = ps.map(p => (p ? midOf(p) : null));
  const valid = mids.filter(v => v != null);
  const lo = valid.length ? Math.min(...valid) : null, hi = valid.length ? Math.max(...valid) : null;
  const two = valid.length > 1 && lo !== hi;
  const field = (label, get) => ({ label, get: i => get(list[i], i), key: i => String(get(list[i], i)) });
  const rows = [
    { label: 'Price', cls: i => (two && mids[i] === lo ? 'lo' : two && mids[i] === hi ? 'hi' : ''), get: i => ps[i]
      ? `<b class="cmp-price tnum">${priceText(ps[i])}</b>${two ? (mids[i] === lo ? `<span class="badge green">${icon('check', 12)}Cheapest</span>` : `<span class="cmp-diff">+${money(mids[i] - lo)} <small>(+${pct(mids[i], lo)}%)</small></span>`) : ''}`
      : `<span class="faint">No price yet</span>` },
    { label: 'Really sold for', get: i => { const s = soldStats(list[i]); return s ? `${s.n}× · usually <b>${money(s.mid)}</b>` : '<span class="faint">Not sold yet</span>'; } },
    { label: 'Price from', get: i => ps[i] ? `${ps[i].who?.length ? esc(X.whoText(ps[i].who)) : 'Price set'}${ps[i].date ? `<small>${fmtDate(ps[i].date)}</small>` : ''}` : dash },
    field('Brand', it => esc(it.brand || '') || dash),
    field('Condition', it => esc(it.condition || '') || dash),
    field('Code / part no.', it => esc(it.code || '') || dash),
    field('Fits', it => esc(it.fits || '') || dash),
    field('Spec', it => esc(it.spec || '') || dash),
    field('Category', it => esc(catName(it))),
  ];
  let summary = '';
  if (valid.length > 1) {
    const cheap = list[mids.indexOf(lo)], dear = list[mids.indexOf(hi)];
    summary = lo === hi ? `All priced models cost about the same: <b>${money(lo)}</b>.`
      : `<b>${esc(cheap.name)}</b> is the cheapest. <b>${esc(dear.name)}</b> costs <b>${money(hi - lo)}</b> more (+${pct(hi, lo)}%).`;
    const np = n - valid.length;
    if (np) summary += ` ${np} model${np > 1 ? 's have' : ' has'} no price yet.`;
  } else summary = valid.length ? 'Only one of these has a price — set the others to compare them.' : 'None of these has a price yet — set prices to compare them.';

  X.view.innerHTML = `<div class="enter">${top}
    <div class="insight" style="--i:1;margin:0 0 18px">${icon('compare', 18)}<div>${summary}</div></div>
    <div class="cmp-wrap" style="--i:2"><table class="cmp">
      <thead><tr><th class="cmp-l"></th>${list.map(it => `<th><div class="cmp-h">
        <a class="cmp-img" href="#/i/${it.id}">${X.thumbOf(it)}</a>
        <button class="icon-btn cmp-x" data-tool="cmp-rm" data-id="${it.id}" aria-label="Remove ${esc(it.name)}">${icon('close', 15)}</button>
        <a class="cmp-n" href="#/i/${it.id}">${esc(it.name)}</a><span>${esc(catName(it))}</span>
        <a class="btn sm ghost cmp-q" href="#/quote?id=${it.id}">${icon('target', 14)}Quote</a></div></th>`).join('')}
        ${n < 4 ? `<th class="cmp-addcol"><button class="cmp-add" data-tool="cmp-add"><span class="plus">${icon('plus', 22)}</span>Add a model</button></th>` : ''}</tr></thead>
      <tbody>${rows.map(r => {
        const vals = list.map((_, i) => r.get(i));
        const same = r.key && n > 1 && new Set(list.map((_, i) => r.key(i))).size === 1;
        return `<tr class="${same ? 'same' : ''}"><th class="cmp-l">${r.label}</th>${vals.map((v, i) => `<td class="${r.cls ? r.cls(i) : ''}">${v}</td>`).join('')}${n < 4 ? '<td class="cmp-addcol"></td>' : ''}</tr>`;
      }).join('')}</tbody></table></div>
  </div>`;
}

// ============================================================ what to quote
let quoteQ = '';
export function renderQuote(qs) {
  const it = qs.get('id') && X.getItem(qs.get('id'));
  X.topbar({ title: 'What to quote', back: '#/tools' });
  if (!it) return quotePicker();
  const { p, s, sims, simR, start, floor } = suggestQuote(it, X.allIt());
  const age = p ? daysSince(p.date) : null;
  const why = [];
  if (p) why.push(['tag', `Your price is <b>${priceText(p)}</b>${p.who?.length ? ` from ${esc(X.whoText(p.who))}` : ''}${p.date ? `, set ${ageText(age)}` : ''}.`]);
  if (p && p.min !== p.max) why.push(['users', `People gave different prices, so start at the top (<b>${money(p.max)}</b>) and come down towards <b>${money(p.min)}</b> only if the customer bargains.`]);
  if (s) {
    let t = `Sold ${s.n}×${s.n > 1 ? ` between ${money(s.min)} and ${money(s.max)} — usually <b>${money(s.mid)}</b>` : ` for <b>${money(s.min)}</b>`}.`;
    if (p && s.mid > p.max) t += ' Customers paid <b>more</b> than your price, so you can start higher.';
    else if (p && s.mid < p.min) t += ' Customers paid <b>less</b> than your price — expect bargaining, or check the price again.';
    why.push(['cash', t]);
  }
  if (simR) {
    const ref = p ? midOf(p) : null;
    let t = `${sims.length} similar ${esc(catName(it).toLowerCase())} model${sims.length > 1 ? 's are' : ' is'} priced <b>${rangeTxt(simR)}</b>`;
    t += ref != null && sims.length > 1 ? (ref > simR.max ? ' — yours is <b>above</b> all of them.' : ref < simR.min ? ' — yours is <b>below</b> all of them.' : ' — yours is in the same range.') : '.';
    why.push(['compare', t]);
  }
  const voices = hist(it).filter(h => h.who?.length);
  const latest = {};
  for (const h of voices) for (const w of h.who) latest[w] = h;
  const said = [...new Set(Object.values(latest))];

  let warn = '';
  if (p && age > STALE) warn = `This price was set ${ageText(age)}. Prices change — check with the family before you promise it.`;
  else if (p && !p.date) warn = `This price has no date, so you can't tell how old it is. Check it with the family when you can.`;
  else if (!p && !s) warn = simR ? `You have no price for ${esc(it.name)} yet. The similar models below give you an idea, but ask the family before you quote.` : `You have no price for ${esc(it.name)} and nothing similar is priced yet. Ask the family, then tap Set price.`;

  // scale: similar models (grey ticks), your range (gold band), sales (green dots)
  const vals = [...(p ? [p.min, p.max] : []), ...(it.sales || []).map(x => +x.amount), ...sims.map(o => midOf(priceOf(o)))].filter(v => v > 0);
  let scale = '';
  if (vals.length) {
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (lo === hi) { lo *= .85; hi *= 1.15; }
    const pad = (hi - lo) * .07; lo -= pad; hi += pad;
    const pos = v => ((v - lo) / (hi - lo)) * 100;
    scale = `<div class="qscale">
      <div class="track"></div>
      ${sims.map(o => `<a class="tick" href="#/quote?id=${o.id}" style="left:${pos(midOf(priceOf(o)))}%" title="${esc(o.name)} · ${priceText(priceOf(o))}"></a>`).join('')}
      ${p ? `<div class="band" style="left:${pos(p.min)}%;width:${Math.max(1.2, pos(p.max) - pos(p.min))}%"></div>` : ''}
      ${(it.sales || []).map(x => `<div class="dot" style="left:${pos(+x.amount)}%" title="Sold ${money(x.amount)} · ${fmtDate(x.date)}"></div>`).join('')}
      <span class="end l">${money(Math.round(lo))}</span><span class="end r">${money(Math.round(hi))}</span>
    </div>
    <div class="qlegend">${p ? `<span><i class="lg-band"></i>Your price</span>` : ''}${it.sales?.length ? `<span><i class="lg-dot"></i>Sold for</span>` : ''}${sims.length ? `<span><i class="lg-tick"></i>Similar models</span>` : ''}</div>`;
  }

  X.view.innerHTML = `<div class="enter">
    <div class="crumbs" style="--i:0"><a href="#/tools">Price tools</a>${icon('right', 14)}<span>What to quote</span></div>
    <div class="quote" style="--i:1">
      <div class="q-item">
        <a class="q-img" href="#/i/${it.id}">${X.thumbOf(it, { thumb: false })}</a>
        <div class="q-meta"><div class="eyebrow">${icon('target', 14)}${esc(catName(it))}${it.brand ? ' · ' + esc(it.brand) : ''}</div>
          <h1>${esc(it.name)}</h1><p>${esc([it.code && it.code !== it.name ? it.code : '', it.fits, it.spec].filter(Boolean).join(' · ') || 'No details yet')}</p>
          <button class="btn sm" data-tool="q-change">${icon('search', 15)}Another part</button></div>
      </div>
      <div class="panel q-panel">
        ${start != null ? `<div class="q-nums">
            <div class="q-num start"><span>Start at</span><b class="tnum">${money(start)}</b></div>
            <div class="q-num floor"><span>Don't go below</span><b class="tnum">${money(floor)}</b></div></div>`
          : `<div class="q-none"><b>No price yet</b><span>${simR ? `Similar models: ${rangeTxt(simR)}` : 'Nothing similar priced yet'}</span></div>`}
        ${scale}
        ${warn ? `<div class="q-warn">${icon('alert', 17)}<div>${warn}</div></div>` : ''}
        <div class="q-acts">
          ${start != null ? `<button class="btn primary" data-tool="q-copy" data-id="${it.id}">${icon('copy', 16)}Copy for WhatsApp</button>` : ''}
          <button class="btn ${start != null ? '' : 'primary'}" data-price-id="${it.id}">${icon(p ? 'edit' : 'plus', 16)}${p ? 'Update price' : 'Set price'}</button>
          <button class="btn" data-share-id="${it.id}">${icon('send', 16)}Send card</button>
          <a class="btn" href="#/i/${it.id}">${icon('box', 16)}Open model</a>
        </div>
      </div>
    </div>
    ${why.length ? `<div class="section" style="--i:2"><div class="section-h"><h2>Why this price</h2></div>
      <div class="why">${why.map(([ic, t]) => `<div class="why-i">${icon(ic, 18)}<div>${t}</div></div>`).join('')}</div></div>` : ''}
    ${said.length > 1 || said.some(h => h.who.length > 1) ? `<div class="section" style="--i:3"><div class="section-h"><h2>What each person said</h2><span class="faint" style="font-size:12.5px">latest from each</span></div>
      <div class="rows">${said.sort((a, b) => midOf(a) - midOf(b)).map(h => `<div class="row"><span class="avs">${h.who.map(w => avatar(w, 30)).join('')}</span>
        <div class="rm"><b>${esc(X.whoText(h.who))}</b><span>${fmtDate(h.date)}${h.note ? ' · ' + esc(h.note) : ''}</span></div><div class="rp tnum">${priceText(h)}</div></div>`).join('')}</div></div>` : ''}
    ${sims.length ? `<div class="section" style="--i:4"><div class="section-h"><h2>Similar ${esc(catName(it).toLowerCase())} models</h2>
      <a class="link" href="#/compare?ids=${[it.id, ...sims.slice(0, 3).map(o => o.id)].join(',')}">Compare side by side ${icon('right', 16)}</a></div>
      <div class="rows">${sims.map(o => row(o, `<div class="rp tnum">${priceText(priceOf(o))}</div>`)).join('')}</div></div>` : ''}
  </div>`;
}

function quotePicker() {
  const all = X.allIt();
  const recent = all.filter(i => priceOf(i) && i.status !== 'sold').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 8);
  X.view.innerHTML = `<div class="enter">
    ${head('target', 'Price tools', 'What should I quote?', 'Which part is the customer asking for? Pick it and you get a starting price, the lowest to go, and why.')}
    <div class="q-search" style="--i:1">${icon('search', 20)}<input class="input" data-tool-q placeholder="Type a model, code, brand or truck…" value="${esc(quoteQ)}" autocomplete="off" enterkeyhint="search"></div>
    <div class="rows" data-qres style="--i:2;margin-top:14px"></div>
  </div>`;
  const inp = $('[data-tool-q]', X.view), out = $('[data-qres]', X.view);
  const draw = () => {
    quoteQ = inp.value;
    const q = inp.value.trim();
    const list = q ? search(q, all).items.slice(0, 12) : recent;
    out.innerHTML = (!q && list.length ? `<div class="pick-h">Recently priced</div>` : '') + (list.map(it => {
      const p = priceOf(it);
      return `<a class="row" href="#/quote?id=${it.id}"><div class="rt">${X.thumbOf(it)}</div><div class="rm"><b>${esc(it.name)}${it.status === 'sold' ? ' <span class="badge green">Sold</span>' : ''}</b><span>${esc(subOf(it))}</span></div>
        <div class="rp tnum">${p ? priceText(p, { short: true }) : '<span class="faint" style="font:500 12.5px var(--f-body)">No price</span>'}</div></a>`;
    }).join('') || `<div class="empty-s">${q ? `Nothing found for “${esc(q)}”. Try the code or the truck it fits.` : 'Set some prices first — then they show up here.'}</div>`);
    hydrate(out);
  };
  inp.oninput = draw;
  draw();
  if (matchMedia('(pointer: fine)').matches) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
}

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
    ${head('clock', 'Price tools', 'Price watch', 'Keep your prices fresh: what changed, where the family disagree, where sales don\'t match, and what you haven\'t checked for a while.')}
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
    case 'cmp-add': {
      const ids = compareIds();
      pickModel({ title: 'Add to compare', skip: ids, near: X.getItem(ids[0]), onPick: it => { saveCmp([...ids, it.id]); X.renderKeep(); } });
      break;
    }
    case 'cmp-rm': saveCmp(compareIds().filter(x => x !== d.id)); X.renderKeep(); break;
    case 'cmp-clear': saveCmp([]); X.renderKeep(); break;
    case 'cmp-item': addToCompare(d.id); break;
    case 'q-change': pickModel({ title: 'Which part?', onPick: it => { location.hash = '#/quote?id=' + it.id; } }); break;
    case 'q-copy': {
      const it = X.getItem(d.id), q = suggestQuote(it, X.allIt());
      await X.copyText(`${it.name} (${[catName(it), it.brand].filter(Boolean).join(', ')}) — ${money(q.start)}`);
      toast('Copied — paste it in WhatsApp');
      break;
    }
    case 'w-days': wDays = +d.v; X.renderKeep(); break;
    case 'w-jump': document.getElementById(d.to)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
  }
});
