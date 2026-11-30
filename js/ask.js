// Ask box — a free, offline helper that answers questions from the user's own
// data. No AI: it spots what the question is about (price, unpriced, fits,
// sales, counts, cheapest…) plus any brand / category / code in it.
import { C } from './catalog.js';
import { norm, search } from './search.js';
import { money, priceOf, priceText, soldStats, range, suggestQuote } from './prices.js';

const STOP = new Set(('a an the of for is are was what whats which who how much many me my show list all give tell find do does did i we have has ' +
  'in on to with and or please price prices harga berapa cost costs rm ringgit any there our got can you about it its this that these those ' +
  'brand brands model models part parts item items stock want need see know let us check get one ones some our ya lah ke kah tu ni yang ada').split(' '));

const has = (q, re) => re.test(q);
const plural = w => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

function findBrand(words) {
  for (const b of C.brands) {
    const keys = norm(b).split(' ').filter(k => k.length > 1 && k !== 'other');
    if (b.startsWith('Nissan')) keys.push('ud', 'nissan');
    if (b === 'Fuso') keys.push('mitsubishi');
    const hit = words.find(w => keys.includes(w));
    if (hit) return { brand: b, used: [hit] };
  }
  return null;
}

function findCategory(q) {
  let best = null;
  for (const c of C.categories) {
    const names = [c.name, ...(c.aka || '').split(/\s{2,}|,/)].map(norm).filter(Boolean);
    // aka is a list of words/phrases separated by spaces; try the name and each 1-3 word phrase
    const akaWords = norm(c.aka).split(' ');
    const phrases = new Set([norm(c.name), norm(c.name).replace(/ /g, '')]);
    for (let i = 0; i < akaWords.length; i++) for (let n = 1; n <= 3 && i + n <= akaWords.length; n++) phrases.add(akaWords.slice(i, i + n).join(' '));
    for (const ph of [...names, ...phrases]) {
      if (!ph || ph.length < 3) continue;
      const re = new RegExp(`(^| )${ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`);
      if (re.test(q) && (!best || ph.length > best.ph.length)) best = { cat: c, ph };
    }
  }
  return best;
}

function period(q) {
  const d = new Date(), iso = x => x.toISOString().slice(0, 10);
  const start = new Date(d); start.setHours(0, 0, 0, 0);
  if (has(q, /\btoday\b|\bhari ini\b/)) return { from: iso(start), label: 'today' };
  if (has(q, /\byesterday\b|\bsemalam\b/)) { const y = new Date(start); y.setDate(y.getDate() - 1); return { from: iso(y), to: iso(y), label: 'yesterday' }; }
  if (has(q, /\bthis week\b|\bminggu ini\b/)) { const w = new Date(start); w.setDate(w.getDate() - ((w.getDay() + 6) % 7)); return { from: iso(w), label: 'this week' }; }
  if (has(q, /\blast month\b|\bbulan lepas\b/)) { const a = new Date(d.getFullYear(), d.getMonth() - 1, 1), b = new Date(d.getFullYear(), d.getMonth(), 0); return { from: iso(a), to: iso(b), label: 'last month' }; }
  if (has(q, /\bthis month\b|\bbulan ini\b|\bmonth\b/)) return { from: iso(new Date(d.getFullYear(), d.getMonth(), 1)), label: 'this month' };
  if (has(q, /\bthis year\b|\btahun ini\b|\byear\b/)) return { from: `${d.getFullYear()}-01-01`, label: 'this year' };
  return null;
}

function amountFilter(q) {
  const n = s => +s.replace(/,/g, '').replace(/k$/i, '000');
  let m = q.match(/(?:between|antara)\s+(\d[\d,]*k?)\s+(?:and|to|dan|-)\s+(\d[\d,]*k?)/);
  if (m) return { lo: n(m[1]), hi: n(m[2]), label: `between ${money(n(m[1]))} and ${money(n(m[2]))}` };
  m = q.match(/(?:under|below|less than|bawah|max|cheaper than|within)\s+(\d[\d,]*k?)/);
  if (m) return { hi: n(m[1]), label: `under ${money(n(m[1]))}` };
  m = q.match(/(?:over|above|more than|atas|min|at least)\s+(\d[\d,]*k?)/);
  if (m) return { lo: n(m[1]), label: `over ${money(n(m[1]))}` };
  return null;
}

const EXAMPLES = ['Price of GE13', 'Quote GE13', 'Compare GE13 and GH13', 'Hino engines', 'No price yet', 'What fits CD48?', 'Sold this month', 'Engines under 5000', 'Most expensive engine', 'Practice'];

export function answer(raw, all) {
  const q = norm(raw);
  const stock = all.filter(i => i.status !== 'sold');
  if (!q) return { text: 'Type a question, or tap one of these:', chips: EXAMPLES.slice(0, 6) };

  if (has(q, /^(hi|hello|hey|hai|helo|help|tolong|what can you do|how to use)\b/)) {
    return {
      text: `I answer from <b>your own data</b> — the models, prices and sales in this app. I'm not connected to the internet. Try asking:`,
      chips: EXAMPLES,
    };
  }

  // ---- price tools ----
  if (has(q, /\b(practi[cs]e|quiz|test me|latih|flash ?cards?)\b/)) {
    return { text: `<b>Practice cards</b> show you a part — you guess the price, then see the real one. Parts you miss come back more often.`, more: { href: '#/practice', label: 'Open practice cards' } };
  }
  if (has(q, /\b(price watch|price changes?|prices? changed|went up|went down|naik|turun|old prices?|outdated|check again|disagree)\b/)) {
    return { text: `<b>Price watch</b> shows prices that went up or down, ranges where the family differ a lot, sales that don't match your price, and prices you haven't checked for a while.`, more: { href: '#/watch', label: 'Open price watch' } };
  }
  const pick = s => { const t = norm(s).replace(/\b(compare|banding|bandingkan|quote|quoting|price|prices|harga|of|for|the|a|what|should|i|to|ask|charge|sell|how|much|berapa|sebut|nak|with|between)\b/g, ' ').trim(); return t ? search(t, all).items[0] : null; };
  if (has(q, /\b(compare|banding|bandingkan|vs|versus)\b/)) {
    const parts = raw.replace(/\b(compare|bandingkan|banding)\b/ig, '').split(/\s+(?:vs\.?|versus|and|dan|dengan|with|&)\s+|,|\//i).map(pick).filter(Boolean);
    const ids = [...new Set(parts.map(i => i.id))].slice(0, 4);
    if (ids.length < 2) return { text: `Tell me two models, like “compare GE13 and GH13”. Or open Compare and pick them.`, more: { href: '#/compare', label: 'Open compare' } };
    const list = ids.map(id => all.find(i => i.id === id));
    const pr = list.filter(priceOf).sort((a, b) => priceOf(a).min - priceOf(b).min);
    let t = `Comparing ${list.map(i => `<b>${esc(i.name)}</b>`).join(' and ')}.`;
    if (pr.length > 1) { const lo = pr[0], hi = pr.at(-1), d = priceOf(hi).min - priceOf(lo).min; t += d ? ` <b>${esc(lo.name)}</b> is cheaper by about <b>${money(d)}</b>.` : ' They cost about the same.'; }
    return { text: t, list, more: { href: '#/compare?ids=' + ids.join(','), label: 'See them side by side' } };
  }
  if (has(q, /\b(quote|quoting|sebut harga)\b/) || has(q, /\bwhat (price )?(should|to) i (ask|charge|sell|quote)\b/) || has(q, /\bhow much (should|to) (i )?(ask|charge|quote)\b/)) {
    const it = pick(raw);
    if (!it) return { text: `Which part? Try “quote GE13” or “what should I quote for front axle CD48”.`, more: { href: '#/quote', label: 'Open the quote helper' } };
    const s = suggestQuote(it, all), rng = r => (r.min === r.max ? money(r.min) : `${money(r.min)} to ${money(r.max)}`);
    const t = s.start != null
      ? `For <b>${esc(it.name)}</b>: start at <b>${money(s.start)}</b>, don't go below <b>${money(s.floor)}</b>.${s.simR ? ` Similar models: ${rng(s.simR)}.` : ''}`
      : `<b>${esc(it.name)}</b> has no price yet.${s.simR ? ` Similar models are ${rng(s.simR)} — ask the family before you quote.` : ' Ask the family, then set the price.'}`;
    return { text: t, list: [it], more: { href: '#/quote?id=' + it.id, label: 'Open the quote helper' } };
  }

  // shop words -> meaning (e.g. "kepala" -> "cabin")
  let words = q.split(' ').map(plural);
  const syn = C.allWords;
  const expanded = norm(words.map(w => syn[w] && !/^(ud|nissan|fuso|mitsubishi)$/.test(w) ? syn[w] : w).join(' '));
  words = expanded.split(' ');

  const brandHit = findBrand(words);
  const catHit = findCategory(expanded);
  const per = period(q);
  const amt = amountFilter(q);
  const used = new Set([...(brandHit?.used || []), ...(catHit ? catHit.ph.split(' ') : []), ...norm(catHit?.cat.name).split(' ')]);
  const timeWords = new Set('today yesterday this last week month year hari ini semalam minggu bulan lepas tahun'.split(' '));
  const intentWords = new Set('no not without unpriced missing belum tiada need fit fits for muat suit compatible sold sell sale sales jual many count total most expensive highest cheapest lowest murah mahal recent latest new added under below less than over above more between and bawah atas antara max min least what explain meaning apa itu'.split(' '));
  const rest = words.filter(w => !STOP.has(w) && !used.has(w) && !timeWords.has(w) && !intentWords.has(w) && !/^\d[\d,]*k?$/.test(w)).join(' ');

  const scope = list => list.filter(i => (!brandHit || i.brand === brandHit.brand) && (!catHit || i.cat === catHit.cat.id));
  const catName = catHit ? catHit.cat.name.toLowerCase() : '';
  const pl = w => (/s$/.test(w) ? w : w + 's');
  const what = [brandHit?.brand, catHit ? pl(catName) : 'models'].filter(Boolean).join(' ');
  const one = [brandHit?.brand, catHit ? catName : 'model'].filter(Boolean).join(' ');
  const cnt = n => `<b>${n}</b> ${n === 1 ? one : what}`;
  const rtxt = r => (r.min === r.max ? money(r.min) : `${money(r.min)} to ${money(r.max)}`);
  const catLink = catHit ? { label: `Open ${catHit.cat.name}`, href: `#/c/${catHit.cat.id}` } : null;

  // ---- sales ----
  if (has(q, /\b(sold|sell|sale|sales|jual|terjual)\b/) && !has(q, /\b(price|harga)\b/)) {
    if (has(q, /sold out|marked|removed|habis|gone|which.*sold|sold items|sold model/)) {
      const list = scope(all.filter(i => i.status === 'sold')).sort((a, b) => (b.soldAt || '').localeCompare(a.soldAt || ''));
      return { text: list.length ? `${cnt(list.length)} marked as sold (hidden from your lists, history kept):` : `Nothing marked as sold yet.`, list };
    }
    let sales = scope(all).flatMap(i => (i.sales || []).map(s => ({ ...s, it: i })));
    if (per) sales = sales.filter(s => s.date >= per.from && (!per.to || s.date <= per.to));
    sales.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const total = sales.reduce((a, s) => a + +s.amount, 0);
    if (!sales.length) return { text: `No sales logged${per ? ' ' + per.label : ''}${brandHit || catHit ? ' for ' + what : ''}.`, chips: ['Sold this month', 'Sold this year'] };
    return {
      text: `<b>${sales.length} sale${sales.length > 1 ? 's' : ''}</b>${per ? ' ' + per.label : ''}${brandHit || catHit ? ' of ' + what : ''}, total <b>${money(total)}</b>.`,
      sales: sales.slice(0, 12), more: sales.length > 12 ? { label: 'Open the sales log', href: '#/sales' } : null,
    };
  }

  // ---- no price yet ----
  if (has(q, /\b(no price|not priced|without price|unpriced|missing price|belum|tiada harga|need price|need a price|no prices)\b/)) {
    const list = scope(stock).filter(i => !priceOf(i));
    return {
      text: list.length ? `${cnt(list.length)} ${list.length === 1 ? 'has' : 'have'} no price yet. Ask the family and set them:` : `Every ${one} has a price. 👍`,
      list, more: { label: 'Open the No price yet list', href: '#/check' },
    };
  }

  // ---- how many ----
  if (has(q, /\b(how many|count|total|berapa banyak|jumlah)\b/)) {
    const list = scope(stock), priced = list.filter(priceOf).length;
    return { text: `You have ${cnt(list.length)} on your lists — <b>${priced}</b> with a price, ${list.length - priced} without.`, list: list.slice(0, 6), more: catLink };
  }

  // ---- most expensive / cheapest ----
  const hi = has(q, /\b(most expensive|highest|mahal|priciest|top)\b/), lo = has(q, /\b(cheapest|lowest|murah|cheap)\b/);
  if (hi || lo) {
    const list = scope(stock).filter(priceOf).sort((a, b) => hi ? priceOf(b).max - priceOf(a).max : priceOf(a).min - priceOf(b).min);
    if (!list.length) return { text: `No ${what} with a price yet, so I can't compare.`, chips: ['No price yet'] };
    return { text: `${hi ? 'Most expensive' : 'Cheapest'} ${one}: <b>${esc(list[0].name)}</b> at <b>${priceText(priceOf(list[0]))}</b>.`, list: list.slice(0, 5) };
  }

  // ---- under / over an amount ----
  if (amt) {
    const list = scope(stock).filter(i => { const p = priceOf(i); return p && (amt.lo == null || p.max >= amt.lo) && (amt.hi == null || p.min <= amt.hi); })
      .sort((a, b) => priceOf(a).min - priceOf(b).min);
    return { text: list.length ? `${cnt(list.length)} priced ${amt.label}:` : `No ${what} priced ${amt.label}.`, list };
  }

  // ---- what fits X ----
  const fitsQ = has(q, /\b(fit|fits|muat|suit|suits|compatible|for)\b/);
  if (fitsQ && rest && !has(q, /(price|harga|how much|berapa|cost)/)) {
    const t = rest.replace(/ /g, '');
    const list = scope(stock).filter(i => norm([i.fits, i.name, i.code, i.notes].join(' ')).replace(/ /g, '').includes(t));
    return { text: list.length ? `${cnt(list.length)} that mention <b>${esc(rest.toUpperCase())}</b>:` : `I found nothing that mentions “${esc(rest)}” in “Fits which trucks”. Try the truck code, like CD48 or FV515.`, list };
  }

  // ---- recently added / updated ----
  if (has(q, /\b(recent|latest|new|added|baru)\b/)) {
    const list = scope(stock).filter(i => i.source !== 'website' || i.updatedAt > i.createdAt + 1000).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8);
    return { text: list.length ? `Recently added or changed ${what}:` : `Nothing changed recently.`, list };
  }

  // ---- what is a <category> ----
  if (has(q, /^(what is|what s|whats|what are|apa itu|apa|explain|meaning)\b/) && catHit && !rest) {
    const c = catHit.cat, list = stock.filter(i => i.cat === c.id), r = range(list.flatMap(i => { const p = priceOf(i); return p ? [p.min, p.max] : []; }));
    return {
      text: `<b>${esc(c.name)}</b> — ${esc(c.desc || 'no description yet')}.${c.aka ? ` Also called: <i>${esc(c.aka)}</i>.` : ''} You have <b>${list.length}</b> model${list.length === 1 ? '' : 's'}${r ? `, priced ${rtxt(r)}` : ''}.<br><span class="faint">I only know what's in your app — ask the family for more detail, then add it to the notes.</span>`,
      list: list.slice(0, 4), more: catLink,
    };
  }

  // ---- a specific model (price of X / X) ----
  if (rest) {
    let found = search(rest, scope(all)).items;
    if (!found.length && (brandHit || catHit)) found = search(rest, all).items;
    if (found.length) {
      const exact = found.filter(i => norm(i.name).replace(/ /g, '') === rest.replace(/ /g, '') || norm(i.code).replace(/ /g, '') === rest.replace(/ /g, ''));
      const top = (exact.length ? exact : found).slice(0, exact.length ? 3 : 6);
      if (top.length === 1 || exact.length) {
        const lines = top.map(i => {
          const p = priceOf(i), s = soldStats(i);
          const cat = C.byId[i.cat]?.name || '';
          let t = `<b>${esc(i.name)}</b> <span class="faint">(${esc([cat, i.brand].filter(Boolean).join(' · '))})</span>: `;
          t += p ? `<b>${priceText(p)}</b>${p.who?.length ? ` — from ${esc(p.who.join(' & '))}` : ''}${p.date ? ` on ${new Date(p.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}.` : `no price yet.`;
          if (s) t += ` Sold ${s.n}×${s.n > 1 ? `, usually ${money(s.mid)}` : ` for ${money(s.min)}`}.`;
          if (i.status === 'sold') t += ' <span class="badge green">Sold</span>';
          return t;
        });
        return { text: lines.join('<br>'), list: top, more: top.length === 1 ? { href: '#/quote?id=' + top[0].id, label: 'What should I quote?' } : null };
      }
      return { text: `I found <b>${found.length}</b> matches for “${esc(rest)}”${found.length > 6 ? ' — here are the closest' : ''}:`, list: top };
    }
    if (!brandHit && !catHit) return { text: `I couldn't find “${esc(raw)}” in your models. Check the spelling, or add it as a new model. You can also teach me a word in Settings → Shop words.`, chips: EXAMPLES.slice(0, 4) };
  }

  // ---- just a brand and/or category: list them ----
  if (brandHit || catHit) {
    const list = scope(stock).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const priced = list.filter(priceOf);
    const r = range(priced.flatMap(i => [priceOf(i).min, priceOf(i).max]));
    return {
      text: list.length ? `${cnt(list.length)}${priced.length ? `, ${priced.length} priced (${rtxt(r)})` : ', none priced yet'}:` : `No ${what} on your lists yet.`,
      list: list.slice(0, 10), more: catLink,
    };
  }

  return { text: `I'm not sure what you mean. I can answer things like:`, chips: EXAMPLES };
}

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
