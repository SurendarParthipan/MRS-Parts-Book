// v1.5: Quick capture (camera -> category -> price), voice entry, and the
// "Send to customer" picture card for WhatsApp. Free and offline (voice uses
// the phone/browser's own speech recognition, which needs internet on most phones).
import { C, catPhoto } from './catalog.js';
import * as db from './db.js';
import { icon } from './icons.js';
import { $, $$, esc, toast, sheet, confirmBox, imgTag, hydrate, importPhoto, importPhotos, pickFiles, photoURL, avatar, today } from './ui.js';
import { money, num, priceOf, priceText, suggestQuote } from './prices.js';
import { norm } from './search.js';

let X; // helpers from app.js: people, whoText, setPrice, openItemForm, go, copyText
export function initQuick(ctx) { X = ctx; }

// ============================================================ voice
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = !!SR;

// Listens once. onText(text, final) is called as words arrive.
export function listen({ onText, onEnd }) {
  const r = new SR();
  r.lang = 'en-MY'; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
  let err = null;
  r.onresult = e => { let t = ''; for (const res of e.results) t += res[0].transcript; onText(t, e.results[e.results.length - 1].isFinal); };
  r.onerror = e => { err = e.error; };
  r.onend = () => onEnd(err);
  try { r.start(); } catch { onEnd('busy'); }
  return r;
}
const voiceError = e => ({
  'not-allowed': 'Allow the microphone for this app (tap the lock icon next to the address), then try again',
  'service-not-allowed': 'Allow the microphone for this app, then try again',
  'network': 'Voice needs internet on this phone — or type it instead',
  'no-speech': "I didn't hear anything — tap the mic and speak",
  'audio-capture': 'No microphone found',
}[e] || (e && e !== 'aborted' ? 'Voice stopped — try again' : ''));

// mic button: <button data-mic> inside root; result -> onParsed(parse(text))
export function wireMic(root, onParsed, { live } = {}) {
  const btn = $('[data-mic]', root);
  if (!btn) return;
  if (!canListen) { btn.classList.add('mic-off'); btn.onclick = () => toast('Voice is not available in this browser — use the mic on your keyboard instead'); return; }
  let rec = null;
  btn.onclick = () => {
    if (rec) { rec.stop(); return; }
    btn.classList.add('on');
    if (live) live.textContent = 'Listening…';
    rec = listen({
      onText: (t, fin) => { if (live) live.textContent = '“' + t + '”'; if (fin) onParsed(parseSpeech(t), t); },
      onEnd: e => { rec = null; btn.classList.remove('on'); const m = voiceError(e); if (m) { toast(m, { ms: 5000 }); if (live) live.textContent = ''; } },
    });
  };
}

const SMALL = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, lapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11,
};
// "five thousand five hundred" / "lima ribu" / "5.5k" -> 5500
function wordsToNumbers(s) {
  const t = s.split(/\s+/).filter(Boolean), out = [];
  let total = 0, cur = 0, on = false;
  const flush = () => { if (on) out.push(String(total + cur)); total = 0; cur = 0; on = false; };
  for (let i = 0; i < t.length; i++) {
    const w = t[i];
    if (w in SMALL) { cur += SMALL[w]; on = true; }
    else if (/^\d+(\.\d+)?k$/.test(w)) { flush(); out.push(String(Math.round(parseFloat(w) * 1000))); }
    else if (/^\d+(\.\d+)?$/.test(w)) { if (on && !(cur === 0 && total > 0)) flush(); cur = +w; on = true; }
    else if (on && (w === 'hundred' || w === 'ratus')) cur = (cur || 1) * 100;
    else if (w === 'seratus') { cur += 100; on = true; }
    else if (on && (w === 'thousand' || w === 'ribu' || w === 'k')) { total += (cur || 1) * 1000; cur = 0; }
    else if (w === 'seribu') { total += 1000; on = true; }
    else if (on && w === 'puluh') cur *= 10;
    else if (on && w === 'belas') cur += 10;
    else if (on && w === 'and' && t[i + 1] in SMALL && !/^(hundred|thousand)$/.test(t[i + 1])) continue;
    else { flush(); out.push(w); }
  }
  flush();
  return ' ' + out.join(' ') + ' ';
}

const NICK = { father: /\b(father|dad|daddy|appa|bapa|abah|ayah|pa)\b/, me: /\b(myself|saya|me myself|my own)\b/ };
const FILLER = new Set('says said say tell told tells price prices is was the for of a an ringgit rm harga cakap kata dia to and between quote model part about around maybe its it s cost costs selling sell at from by'.split(' '));

// "GE13 Father says 5500", "front axle CD48 1500 to 1700 brother 1"
export function parseSpeech(raw) {
  let s0 = raw.replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/(\d+(?:\.\d+)?)\s*k\b/gi, (m, n) => String(Math.round(parseFloat(n) * 1000))) // 2.5k
    .replace(/(\d)\s*-\s*(\d)/g, '$1 to $2')
    .replace(/(\d)\.(\d)/g, '$1qdotq$2'); // keep 11R22.5 together
  let t = wordsToNumbers(norm(s0));
  // who
  const who = [];
  for (const p of X.people()) {
    const pn = norm(p);
    const re = p === 'Me' ? NICK.me : /^(father|appa|bapa|abah|ayah|dad)$/.test(pn) ? NICK.father : new RegExp(`\\b${pn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
    if (re.test(t)) { who.push(p); t = t.replace(re, ' '); }
  }
  t = t.replace(NICK.father, ' ');
  // price: plain numbers of 50 or more that stand alone
  const toks = t.split(/\s+/).filter(Boolean);
  const nums = toks.map((w, i) => ({ w, i, n: /^\d+(\.\d+)?$/.test(w) ? +w : null })).filter(x => x.n != null && x.n >= 50);
  const prices = nums.slice(-2).map(x => x.n);
  const used = new Set(nums.slice(-2).map(x => x.i));
  // category
  let cat = '';
  const rest = toks.filter((_, i) => !used.has(i)).join(' ');
  let left = ' ' + rest + ' ';
  const byName = Object.fromEntries(C.categories.map(c => [norm(c.name), c]));
  const shopWords = Object.entries(C.allWords).filter(([, m]) => byName[norm(m)]).map(([w, m]) => ({ c: byName[norm(m)], n: norm(w) }));
  const cands = [...C.categories.flatMap(c => [c.name, ...(c.aka || '').split(',')].map(n => ({ c, n: norm(n) }))), ...shopWords]
    .filter(x => x.n.length > 2).sort((a, b) => b.n.length - a.n.length);
  for (const x of cands) if (left.includes(' ' + x.n + ' ')) { cat = x.c.id; left = left.replace(' ' + x.n + ' ', ' '); break; }
  // name = what's left
  const words = left.split(/\s+/).filter(w => w && !FILLER.has(w));
  let name = '';
  if (words.length && words.every(w => w.length <= 3) && words.some(w => /\d/.test(w))) name = words.join('').toUpperCase();
  else name = words.map(w => (/\d/.test(w) || w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ');
  name = name.replace(/QDOTQ/gi, '.');
  const min = prices.length ? Math.min(...prices) : null, max = prices.length ? Math.max(...prices) : null;
  return { name, cat, who, min, max };
}

// ============================================================ quick capture
const RECENT = 'mrs-qc-cats';
const recentCats = () => { try { return JSON.parse(localStorage.getItem(RECENT)) || []; } catch { return []; } };
const useCat = id => localStorage.setItem(RECENT, JSON.stringify([id, ...recentCats().filter(x => x !== id)].slice(0, 6)));

export function openQuick({ cat = '', autoCamera = matchMedia('(pointer: coarse)').matches } = {}) {
  let photos = [], saved = false, closed = false, gen = 0;
  const pending = new Set();
  const st = { cat: cat || recentCats()[0] || '', who: [] };
  const catChips = () => {
    const rec = [...new Set([st.cat, ...recentCats()].filter(id => id && C.byId[id]))].slice(0, 6);
    return rec.map(id => `<button type="button" class="chip ${st.cat === id ? 'on' : ''}" data-qcat="${id}">${esc(C.byId[id].name)}</button>`).join('');
  };
  const s = sheet({
    title: 'Quick capture', cls: 'quick-sheet',
    body: `<div class="form">
      <div class="qc-photos" data-qph></div>
      ${canListen ? `<div class="qc-voice"><button type="button" class="mic" data-mic aria-label="Speak">${icon('mic', 26)}</button>
        <div><b>Tap and speak</b><span data-live>e.g. “GE13, Father says 5500” or “front axle CD48 1500 to 1700”</span></div></div>` : ''}
      <div class="field"><span class="lbl">Category</span>
        <div class="chips" data-qcats>${catChips()}</div>
        <select class="select" data-qsel><option value="">${st.cat ? 'Another category…' : 'Choose a category…'}</option>${C.categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="qc-n">Model / name</label><input class="input" id="qc-n" placeholder="e.g. GE13, CD48 front axle" autocomplete="off" autocapitalize="characters"></div>
      <div class="field"><span class="lbl">Price <span class="opt">· optional, a range if people differ</span></span>
        <div class="range-in"><div class="money-in"><input class="input" id="qc-a" inputmode="decimal" placeholder="1500"></div><span class="to">to</span><div class="money-in"><input class="input" id="qc-b" inputmode="decimal" placeholder="optional"></div></div></div>
      <div class="field"><span class="lbl">Who told you <span class="opt">· optional</span></span>
        <div class="chips" data-qwho>${X.people().map(f => `<button type="button" class="chip" data-v="${esc(f)}">${avatar(f, 20)}${esc(f)}</button>`).join('')}</div></div>
    </div>`,
    foot: `<button class="btn ghost" data-more>${icon('edit', 16)}Save &amp; add details</button><button class="btn" data-next>${icon('camera', 16)}Save &amp; next</button><button class="btn primary" data-save>${icon('check', 17)}Save</button>`,
    onClose: () => { closed = true; if (!saved) photos.forEach(p => db.deletePhoto(p.id)); },
  });
  const el = s.el;
  const drawPhotos = () => {
    $('[data-qph]', el).innerHTML = photos.map((p, i) => `<div class="qc-ph">${imgTag(p)}<button type="button" class="icon-btn" data-rmph="${i}" aria-label="Remove photo">${icon('close', 14)}</button></div>`).join('') +
      [...pending].map(() => `<div class="qc-ph qc-busy"><span class="spin"></span><small>Saving photo…</small></div>`).join('') +
      `<button type="button" class="qc-add" data-cam>${icon('camera', 24)}<span>${photos.length ? 'Another' : 'Take photo'}</span></button>
       <button type="button" class="qc-add ghost" data-gal>${icon('image', 22)}<span>Gallery</span></button>`;
    hydrate($('[data-qph]', el));
  };
  // photos are converted in the background; Save waits for them so none get lost
  const addFiles = files => {
    if (!files.length) return;
    const my = gen;
    const job = importPhotos(files).then(list => {
      pending.delete(job);
      if (closed && !saved) { list.forEach(p => db.deletePhoto(p.id)); return; }
      if (my !== gen) { list.forEach(p => db.deletePhoto(p.id)); return; }
      photos.push(...list); if (!closed) drawPhotos();
    });
    pending.add(job); drawPhotos();
    return job;
  };
  const drawCats = () => { $('[data-qcats]', el).innerHTML = catChips(); };
  const setWho = list => $$('[data-qwho] .chip', el).forEach(c => c.classList.toggle('on', list.includes(c.dataset.v)));
  drawPhotos();

  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.matches('[data-cam]')) addFiles(await pickFiles({ camera: true }));
    else if (b.matches('[data-gal]')) addFiles(await pickFiles({ camera: false }));
    else if (b.dataset.rmph != null) { const [p] = photos.splice(+b.dataset.rmph, 1); db.deletePhoto(p.id); drawPhotos(); }
    else if (b.dataset.qcat) { st.cat = b.dataset.qcat; drawCats(); }
    else if (b.closest('[data-qwho]') && b.dataset.v) b.classList.toggle('on');
  });
  $('[data-qsel]', el).onchange = e => { if (e.target.value) { st.cat = e.target.value; useCat(st.cat); drawCats(); e.target.value = ''; } };
  wireMic(el, r => {
    if (r.name) $('#qc-n', el).value = r.name;
    if (r.cat) { st.cat = r.cat; drawCats(); }
    if (r.min != null) { $('#qc-a', el).value = r.min; $('#qc-b', el).value = r.max !== r.min ? r.max : ''; }
    if (r.who.length) setWho(r.who);
  }, { live: $('[data-live]', el) });

  const reset = () => {
    photos = []; gen++; pending.clear(); drawPhotos();
    ['#qc-n', '#qc-a', '#qc-b'].forEach(q => ($(q, el).value = ''));
    const live = $('[data-live]', el); if (live) live.textContent = 'Next one — tap and speak, or type';
  };
  const save = async mode => {
    if (pending.size) { toast('Saving the photo…'); await Promise.all([...pending]); }
    const name = $('#qc-n', el).value.trim();
    if (!st.cat) return toast('Pick a category');
    if (!name) { $('#qc-n', el).focus(); return toast('Type the model or name'); }
    const a = num($('#qc-a', el).value), b = num($('#qc-b', el).value);
    if (a == null && b != null) return toast('Type the first price');
    const who = $$('[data-qwho] .chip.on', el).map(c => c.dataset.v);
    const pr = a != null ? { min: Math.min(a, b ?? a), max: Math.max(a, b ?? a), who, date: today(), note: '' } : null;
    // same name already in this category? add to it instead of making a copy
    let it = db.allItems().find(i => i.cat === st.cat && norm(i.name).replace(/ /g, '') === norm(name).replace(/ /g, ''));
    if (it) {
      const ans = await confirmBox({ title: `You already have ${it.name}`, text: `Add ${photos.length ? 'these photos' : 'this'}${pr ? ' and the price' : ''} to the ${it.name} you already have? Choose "Make a new one" if it is a different part.`, ok: 'Add to it', cancel: 'Make a new one', danger: false });
      if (ans === null) return;
      if (!ans) it = null;
    }
    if (!it) it = { cat: st.cat, name, photos: [], history: [], sales: [], price: {}, source: 'me' };
    it.photos = [...(it.photos || []), ...photos];
    if (pr) X.setPrice(it, pr);
    saved = true;
    const out = await db.saveItem(it);
    useCat(st.cat);
    toast(`${out.name} saved${pr ? ' · ' + priceText(pr) : ''}`);
    if (mode === 'next') { saved = false; reset(); if (matchMedia('(pointer: coarse)').matches) addFiles(await pickFiles({ camera: true })); return; }
    s.close();
    if (mode === 'more') { X.go('#/i/' + out.id); setTimeout(() => X.openItemForm({ item: db.getItem(out.id) }), 350); }
  };
  $('[data-save]', el).onclick = () => save('done');
  $('[data-next]', el).onclick = () => save('next');
  $('[data-more]', el).onclick = () => save('more');
  if (autoCamera) pickFiles({ camera: true }).then(addFiles);
}

// ============================================================ send to customer (picture card)
let shop = null;
export const getShop = async () => (shop = (await db.getKV('shop', null)) || { name: 'M.R. & Sons Vehicle Parts', phone: '' });

export const loadImage = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

async function drawCard(it, o) {
  const W = 1080, H = 1350, P = 64;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  try { await Promise.all(['700 96px "Barlow Condensed"', '600 30px "Inter"', '400 30px "Inter"'].map(f => document.fonts.load(f))); } catch { }
  g.fillStyle = '#0b0d10'; g.fillRect(0, 0, W, H);
  // photo
  const ph = (it.photos || [])[0] || catPhoto(C.byId[it.cat]);
  const img = await loadImage(ph ? await photoURL(ph, false) : null);
  const PH = 820;
  if (img) {
    const sc = Math.max(W / img.width, PH / img.height), w = img.width * sc, h = img.height * sc;
    g.save(); g.beginPath(); g.rect(0, 0, W, PH); g.clip(); g.drawImage(img, (W - w) / 2, (PH - h) / 2, w, h); g.restore();
  }
  let gr = g.createLinearGradient(0, PH - 360, 0, PH + 2);
  gr.addColorStop(0, 'rgba(11,13,16,0)'); gr.addColorStop(1, 'rgba(11,13,16,1)');
  g.fillStyle = gr; g.fillRect(0, PH - 360, W, 362);
  gr = g.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, 'rgba(11,13,16,.75)'); gr.addColorStop(1, 'rgba(11,13,16,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, 200);
  // logo + shop name
  const logo = await loadImage('img/logo-mark.png');
  if (logo) { const lh = 70, lw = logo.width * (lh / logo.height); g.drawImage(logo, P, 50, lw, lh); g.font = '600 28px Inter'; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(o.shopName.toUpperCase(), P + lw + 20, 86); }
  // text block
  const wrap = (text, x, y, maxW, lh, maxLines) => {
    const words = String(text).split(' '); let line = '', lines = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + ' ' + words[i] : words[i];
      if (g.measureText(test).width > maxW && line) {
        if (lines === maxLines - 1) { while (g.measureText(line + '…').width > maxW) line = line.slice(0, -1); g.fillText(line + '…', x, y); return y + lh; }
        g.fillText(line, x, y); y += lh; lines++; line = words[i];
      } else line = test;
    }
    if (line) { g.fillText(line, x, y); y += lh; }
    return y;
  };
  g.textBaseline = 'alphabetic';
  let y = PH - 40;
  g.fillStyle = '#e8ad3f'; g.font = '600 30px Inter';
  g.fillText([C.byId[it.cat]?.name, it.brand].filter(Boolean).join('  ·  ').toUpperCase(), P, y); y += 96;
  g.fillStyle = '#ffffff'; g.font = '700 104px "Barlow Condensed"';
  y = wrap(it.name.toUpperCase(), P, y, W - P * 2, 100, 2) + 6;
  g.font = '400 31px Inter'; g.fillStyle = '#b8bec8';
  const lines = [o.fits && it.fits ? 'Fits ' + it.fits : '', it.spec, it.condition ? 'Condition: ' + it.condition : ''].filter(Boolean);
  for (const l of lines) { if (y > H - 220) break; y = wrap(l, P, y + 4, W - P * 2, 42, 2); }
  // bottom bar
  const by = H - 170;
  g.fillStyle = '#e8ad3f'; g.fillRect(P, by - 26, 90, 6);
  if (o.price != null) {
    g.font = '700 92px "Barlow Condensed"'; g.fillStyle = '#e8ad3f'; g.textBaseline = 'middle';
    g.fillText(money(o.price), P, by + 60);
    g.font = '600 24px Inter'; g.fillStyle = '#8a919c'; g.fillText('PRICE', P, by + 2 + 10);
  } else { g.font = '600 34px Inter'; g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.fillText('Ask us for the price', P, by + 50); }
  if (o.phone) {
    g.textAlign = 'right'; g.font = '600 24px Inter'; g.fillStyle = '#8a919c'; g.fillText('CALL / WHATSAPP', W - P, by + 12);
    g.font = '700 54px "Barlow Condensed"'; g.fillStyle = '#ffffff'; g.fillText(o.phone, W - P, by + 62); g.textAlign = 'left';
  }
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
}

export async function openShare(it) {
  const sh = await getShop();
  const q = suggestQuote(it, db.allItems());
  const o = { price: null, fits: true, shopName: sh.name || 'M.R. & Sons Vehicle Parts', phone: sh.phone || '' };
  let mode = q.start != null ? 'start' : 'none', blob = null, url = null;
  const s = sheet({
    title: 'Send to customer', cls: 'share-sheet', wide: true,
    body: `<div class="share-grid">
      <div class="share-prev"><img data-prev alt="Card preview"><div class="share-load">${icon('image', 26)}</div></div>
      <div class="form">
        <div class="field"><span class="lbl">Price on the card</span>
          <div class="seg share-seg">${q.start != null ? `<button class="${mode === 'start' ? 'on' : ''}" data-m="start">${money(q.start)}</button>` : ''}<button class="${mode === 'custom' ? 'on' : ''}" data-m="custom">Other</button><button class="${mode === 'none' ? 'on' : ''}" data-m="none">No price</button></div>
          <div class="money-in" data-cwrap style="display:none"><input class="input" data-cprice inputmode="decimal" placeholder="Price for this customer"></div>
          ${q.start != null ? `<div class="fhint">${money(q.start)} is your “start at” price. Lowest: ${money(q.floor)}.</div>` : ''}</div>
        <label class="tog"><input type="checkbox" data-fits checked><span>Show what it fits</span></label>
        <div class="form-row"><div class="field"><label>Shop name</label><input class="input" data-sname value="${esc(o.shopName)}"></div>
          <div class="field"><label>Phone on card <span class="opt">optional</span></label><input class="input" data-sphone value="${esc(o.phone)}" inputmode="tel" placeholder="012-345 6789"></div></div>
        <div class="field"><label>Message</label><textarea class="textarea" data-msg rows="3"></textarea></div>
      </div></div>`,
    foot: `<button class="btn" data-dl>${icon('download', 16)}Save image</button><button class="btn" data-copy>${icon('copy', 16)}Copy text</button><button class="btn primary" data-share>${icon('send', 16)}Share</button>`,
    onClose: () => url && URL.revokeObjectURL(url),
  });
  const el = s.el, prev = $('[data-prev]', el), msg = $('[data-msg]', el);
  const priceNow = () => (mode === 'start' ? q.start : mode === 'custom' ? num($('[data-cprice]', el).value) : null);
  const text = () => [`*${it.name}*${C.byId[it.cat] ? ' — ' + C.byId[it.cat].name : ''}${it.brand ? ' (' + it.brand + ')' : ''}`,
    o.fits && it.fits ? 'Fits: ' + it.fits : '', it.spec || '', priceNow() != null ? 'Price: ' + money(priceNow()) : 'Ask us for the price',
    [o.shopName, o.phone].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
  let msgEdited = false, timer;
  msg.oninput = () => { msgEdited = true; };
  const redraw = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      el.classList.add('busy');
      o.price = priceNow();
      blob = await drawCard(it, o);
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob); prev.src = url;
      el.classList.remove('busy');
      if (!msgEdited) msg.value = text();
    }, 120);
  };
  $$('.share-seg button', el).forEach(b => b.onclick = () => {
    mode = b.dataset.m; $$('.share-seg button', el).forEach(x => x.classList.toggle('on', x === b));
    $('[data-cwrap]', el).style.display = mode === 'custom' ? '' : 'none';
    if (mode === 'custom') $('[data-cprice]', el).focus();
    redraw();
  });
  $('[data-cprice]', el).oninput = redraw;
  $('[data-fits]', el).onchange = e => { o.fits = e.target.checked; redraw(); };
  const saveShop = async () => { shop = { name: o.shopName, phone: o.phone }; await db.setKV('shop', shop); };
  $('[data-sname]', el).onchange = e => { o.shopName = e.target.value.trim() || 'M.R. & Sons Vehicle Parts'; saveShop(); redraw(); };
  $('[data-sphone]', el).onchange = e => { o.phone = e.target.value.trim(); saveShop(); redraw(); };
  const fileName = `${it.name.replace(/[^\w-]+/g, '_')}.jpg`;
  $('[data-dl]', el).onclick = () => { if (!url) return; const a = document.createElement('a'); a.href = url; a.download = fileName; a.click(); toast('Image saved'); };
  $('[data-copy]', el).onclick = async () => { await X.copyText(msg.value); toast('Message copied'); };
  $('[data-share]', el).onclick = async () => {
    if (!blob) return;
    const file = new File([blob], fileName, { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text: msg.value }); } catch (e) { if (e.name !== 'AbortError') toast('Could not share — use Save image'); }
    } else {
      $('[data-dl]', el).click(); await X.copyText(msg.value);
      toast('Image saved and message copied — attach the image in WhatsApp', { ms: 5000 });
    }
  };
  redraw();
}
