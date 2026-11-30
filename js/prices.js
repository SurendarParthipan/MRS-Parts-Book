// Prices are one simple range per model: { min, max, who:[names], date, note }.
// One person -> one price (min = max). Two people who differ -> 1500 – 1700.
// Every time the price is set, a copy goes into item.history.

export function money(n, { short = false } = {}) {
  if (n == null || n === '' || isNaN(n)) return '—';
  n = Number(n);
  if (short && n >= 10000) return 'RM ' + (n / 1000).toFixed(n % 1000 ? 1 : 0) + 'k';
  return 'RM ' + n.toLocaleString('en-MY', { maximumFractionDigits: 2 });
}

export const num = v => (v === '' || v == null || isNaN(+String(v).replace(/,/g, '')) ? null : +String(v).replace(/,/g, ''));

const median = a => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function range(values) {
  const v = values.filter(x => x != null).map(Number);
  if (!v.length) return null;
  return { min: Math.min(...v), max: Math.max(...v), mid: median(v), n: v.length };
}

export function priceOf(it) {
  const p = it?.price;
  if (!p || p.min == null) return null;
  const max = p.max != null && p.max > p.min ? p.max : p.min;
  return { ...p, min: p.min, max };
}

export function priceText(p, { short = false } = {}) {
  if (!p) return '—';
  if (p.min === p.max) return money(p.min, { short });
  return `${money(p.min, { short })} – ${money(p.max, { short }).replace('RM ', '')}`;
}

export const needsPrice = it => !priceOf(it);

export const soldStats = it => range((it.sales || []).map(s => s.amount));

export const midOf = p => (p.min + p.max) / 2;

// other priced models in the same category, same brand first
export function similarTo(it, all, n = 6) {
  return all.filter(o => o.id !== it.id && o.cat === it.cat && priceOf(o))
    .sort((a, b) => (b.brand === it.brand) - (a.brand === it.brand) || (b.status !== 'sold') - (a.status !== 'sold') || (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, n);
}

// "What should I quote?" — a simple, explainable rule:
//   start at the top of your range (or what it usually sold for, if that is higher)
//   don't go below the bottom of your range (or the lowest sale, if there is no price)
export function suggestQuote(it, all) {
  const p = priceOf(it), s = soldStats(it), sims = similarTo(it, all);
  const simR = range(sims.map(o => midOf(priceOf(o))));
  let start = null, floor = null;
  if (p) { start = p.max; floor = p.min; if (s && s.mid > p.max) start = Math.round(s.mid); }
  else if (s) { start = s.max; floor = s.min; }
  return { p, s, sims, simR, start, floor };
}

// Old data (walk-in / workshop / lowest + family quotes) -> the simple range.
export function migrate(it) {
  let changed = false;
  const p = it.price || {};
  if ('walkin' in p || 'workshop' in p || 'lowest' in p) {
    const r = range([p.walkin, p.workshop]);
    it.price = r ? { min: r.min, max: r.max, who: [], date: null, note: '' } : {};
    changed = true;
  }
  if (it.quotes?.length) {
    it.history = it.history || [];
    for (const q of it.quotes) it.history.push({ id: q.id, min: q.amount, max: q.amount, who: [q.who], date: q.date, note: q.note || '', createdAt: q.createdAt });
    if (!priceOf(it)) {
      const r = range(it.quotes.map(q => q.amount));
      it.price = { min: r.min, max: r.max, who: [...new Set(it.quotes.map(q => q.who))], date: it.quotes.at(-1).date, note: '' };
    }
    delete it.quotes;
    changed = true;
  } else if ('quotes' in it) { delete it.quotes; changed = true; }
  if ('location' in it && !it.location) { delete it.location; changed = true; }
  for (const s of it.sales || []) if ('kind' in s) { delete s.kind; changed = true; }
  return changed;
}
