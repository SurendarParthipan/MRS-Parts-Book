# MRS Parts Book

A personal parts and price reference app for M.R. & Sons Vehicle Parts. It runs in the browser on a PC or phone, can be installed like an app, and works offline.

## What it does
- **38 categories** (the lorry spare parts list), in 6 groups. Each category has a photo from the MRS website.
- **Models** inside each category, with photos (camera or gallery), brand, code or part number, spec, which trucks it fits, condition and notes.
- **38 website engines** are added on first run (code, brand, fits, spec, photo where the website has one).
- **Price:** one price, or a range when people said different prices (e.g. Brother 1 says 1500, Brother 2 says 1700 → RM 1,500 – 1,700), plus who told you and the date. Every change is kept in **Price history**. Older walk-in/workshop prices and family quotes are converted to a range automatically.
- **No price yet** list: every model without a price, with a Set price button.
- **Sold it:** log what it sold for. "That was the last one" hides the model from the lists but keeps its photos, prices and history (see the **Sold** chip in its category; **Back in stock** undoes it). "I still have more" just logs the sale.
- **Ask box** (Ask in the sidebar / bottom bar): free and offline. It answers from your own data, e.g. "price of GE13", "Hino engines", "no price yet", "what fits CD48", "sold this month", "engines under 5000", "cheapest rim", "how many Isuzu engines", "what is laibar". The logic is in `js/ask.js`.
- **Everything is editable in the app (no code):** Settings → Categories & groups (add, rename, photo, move, reorder, delete with "move models to…"), Brands, Conditions, Shop words. Settings → Reset categories & lists brings back the original setup. **Help** in Settings explains every task step by step.
- **Search** (Ctrl+K or `/` on PC): it ignores spaces and case, allows one typo, and understands shop and Malay words (laibar, tayar, enjin, kabin, ekzos…).
- **Cloud sync (PC ↔ phone):** your own free, private Supabase project. Settings → Set up cloud sync walks through it (5 steps, with a Copy setup code button). Works offline first; changes upload in a few seconds and the other device gets them within a minute. Newest change wins. Phone setup = one link from the PC. Logic in `js/cloud.js`.
- **Quick capture** (camera button on the phone, sidebar on PC): camera opens straight away → category → name → price → Save, or *Save & next* to keep going. Offers to add to an existing model with the same name.
- **Voice entry** (mic in Quick capture and Set price): “GE13, Father says 5500”, “front axle CD48 1500 to 1700 Brother 1”, “lima ribu”. Uses the browser's own speech recognition (free; needs internet on most phones). Parser: `parseSpeech()` in `js/quick.js`.
- **Send to customer**: a 1080×1350 picture card (photo, name, fits, price or no price, shop phone) shared to WhatsApp, plus a ready message. Shop name/phone saved in kv `shop` (synced).
- **Price tools** (sidebar / Home): **What should I quote?** (start-at and lowest price with the reasons, copy for WhatsApp), **Compare** 2–4 models side by side, **Practice cards** (guess the price; missed ones come back more), **Price watch** (price changes, family gaps, sales that don't match, old prices). Logic in `js/tools.js` and `suggestQuote()` in `js/prices.js`.
- **Backup:** Settings → Save a backup file / Restore. The file includes photos.
- Dark theme (matches the website), light theme, or auto.

## Files
| Path | What it is |
|---|---|
| `index.html` | App shell |
| `css/app.css` | The whole design system |
| `js/app.js` | Screens, forms, router, backup |
| `js/data.js` | The *starting* categories, groups, brands, website engines, search words |
| `js/catalog.js` | The user's editable copy of categories / groups / brands / conditions / shop words (kv `catalog`) |
| `js/quick.js` | Quick capture, voice entry, Send-to-customer card |
| `js/tools.js` | Price tools: quote helper, compare, practice cards, price watch |
| `js/ask.js` | The Ask box (rule-based, offline) |
| `js/db.js` | Local storage (IndexedDB `mrsPartsBook`: items, photos, kv) and the list of changes waiting to upload |
| `js/cloud.js` | Supabase login + sync (plain REST, no library) and the one-time setup SQL |
| `js/prices.js` | Price range logic, sold stats, conversion of old data |
| `js/search.js` | Search |
| `js/ui.js`, `js/icons.js` | Sheets, toasts, lightbox, photo resizing, icons |
| `sw.js` | Offline cache. **Bump `CACHE` after changing any file.** |
| `img/` | Category and engine photos, app icons (made by `tools/make_images.py` from `../MRS Website/images`) |

## Online (phone and PC)
Hosted free on GitHub Pages: **https://surendarparthipan.github.io/MRS-Parts-Book/** — open it on the phone and use *Add to Home screen*. The repository is public but holds **code only**: no prices, photos or models (`.gitignore` also blocks backup files).

To publish a change: edit the files, bump `CACHE` in `sw.js`, then from this folder run `git add -A`, `git commit -m "what changed"`, `git push`. The site updates in about a minute.

## Run on this PC
Double-click `Open Parts Book.bat` (keep its black window open while using the app). Or from `SURENDAR PERSONAL`: `python -m http.server 5522 --directory "MRS Parts Book"`, then open http://localhost:5522. In Claude it is the `partsbook` preview.

## Privacy
Prices, sales and your photos are stored in the browser on each device and, if you turn on cloud sync, in your own Supabase project (row-level security: only your account can read or write it; turn off new sign-ups after making your account). Nothing is in the code folder or on GitHub. Don't put backup files in a public place.

## Next phases
2. ~~Supabase login + sync, hosting~~ — done in v1.3.
3. ~~Price tools: compare, what to quote, practice cards, price watch~~ — done in v1.4.
