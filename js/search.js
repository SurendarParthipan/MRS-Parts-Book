// Forgiving search: ignores spaces/dashes/case, understands shop & Malay words,
// and lets one small typo through on longer words.
import { C } from './catalog.js';

export const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const squash = s => norm(s).replace(/ /g, '');

function near(a, b) { // one typo: a wrong, missing, extra or swapped letter
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    const diff = [];
    for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) diff.push(k);
    if (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]]) return true;
  }
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++d > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return d + (a.length - i) + (b.length - j) <= 1;
}

function tokenScore(tok, hay, hayWords, hayFlat) {
  if (hayFlat.includes(tok)) return hayWords.some(w => w.startsWith(tok)) ? 3 : 2;
  if (tok.length >= 4 && hayWords.some(w => near(tok, w.slice(0, tok.length)) || near(tok, w))) return 1;
  return 0;
}

function score(query, fields) {
  const toks = norm(query).split(' ').filter(Boolean);
  if (!toks.length) return 0;
  const hay = norm(fields.join(' '));
  const hayWords = hay.split(' ');
  const hayFlat = squash(hay);
  let total = 0;
  for (const t of toks) {
    let s = tokenScore(t, hay, hayWords, hayFlat);
    const syn = C.allWords[t];
    if (!s && syn) s = squash(syn) && hayFlat.includes(squash(syn)) ? 2 : 0;
    if (!s) return 0; // every word must match something
    total += s;
  }
  // whole query matching flat (e.g. "j08e" vs "J08E", "front axle" vs "frontaxle")
  if (hayFlat.includes(squash(query))) total += 2;
  return total;
}

export function search(query, items) {
  const cats = C.categories
    .map(c => ({ c, s: score(query, [c.name, c.aka, c.desc]) * 1.3 }))
    .filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.c);
  const its = items
    .map(i => ({ i, s: score(query, [i.name, i.code, i.brand, i.fits, i.spec, i.location, i.notes, C.byId[i.cat]?.name, C.byId[i.cat]?.aka]) + (score(query, [i.name, i.code]) ? 2 : 0) }))
    .filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.i);
  return { cats, items: its };
}

// wrap matched words in <mark> (text is already escaped)
export function highlight(escaped, query) {
  const toks = norm(query).split(' ').filter(t => t.length > 1);
  if (!toks.length) return escaped;
  const re = new RegExp('(' + toks.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  return escaped.replace(re, '<mark>$1</mark>');
}
