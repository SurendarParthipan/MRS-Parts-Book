// The user's own catalogue setup: groups, categories, brands, conditions and
// shop words. Starts from data.js and is then fully editable inside the app
// (Settings → Manage categories / lists), saved in the kv store as 'catalog'.
import { GROUPS, CATEGORIES, BRANDS, CONDITIONS, SYNONYMS } from './data.js';
import { getKV, setKV } from './db.js';

const clone = x => JSON.parse(JSON.stringify(x));
const strip = c => { const { n, ...rest } = c; return rest; };

function defaults() {
  return {
    groups: clone(GROUPS),
    categories: CATEGORIES.map(strip).map(clone),
    brands: [...BRANDS],
    conditions: [...CONDITIONS],
    words: {}, // the user's own extra words: { word: meaning }
  };
}

let map = null;
export const C = {
  groups: [], categories: [], brands: [], conditions: [], words: {},
  get byId() {
    if (!map) map = Object.fromEntries(this.categories.map((c, i) => [c.id, Object.assign(c, { n: String(i + 1).padStart(2, '0') })]));
    return map;
  },
  group(id) { return this.groups.find(g => g.id === id) || { id: '', name: 'Other', icon: 'box' }; },
  // built-in shop words plus the user's own
  get allWords() { return { ...SYNONYMS, ...this.words }; },
};

export async function loadCatalog() {
  const saved = await getKV('catalog', null);
  const d = defaults();
  Object.assign(C, saved ? { ...d, ...saved } : d);
  map = null;
}

export async function saveCatalog() {
  map = null;
  const { groups, categories, brands, conditions, words } = C;
  await setKV('catalog', clone({ groups, categories: categories.map(strip), brands, conditions, words }));
}

export async function resetCatalog() {
  Object.assign(C, defaults());
  await saveCatalog();
}

export const catPhoto = c => c?.photo || (c?.img ? { t: 'asset', src: c.img } : null);

export function newId(name, taken) {
  let base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '') || 'cat', id = base, k = 2;
  while (taken.has(id)) id = base + k++;
  return id;
}

export const catalogData = () => clone({ groups: C.groups, categories: C.categories.map(strip), brands: C.brands, conditions: C.conditions, words: C.words });
