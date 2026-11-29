# CalTrack — Daily Calorie Tracker (PWA)

A simple, ad-free, mobile-first PWA for daily calorie tracking. Install it on your Android
home screen and it behaves like a native app. All data stays on your device (localStorage).

## Features

- **Natural-language entry** — type what you ate, in English or Hebrew
  (`"two slices of bread with cheese"` or `"שתי פרוסות לחם עם גבינה"`); quantities, units
  (slices, cups, grams, spoons…), and multi-item descriptions are parsed automatically
  against a built-in database of ~110 common foods.
- **Barcode scanning** — scan a product barcode with the camera (or type the digits) and
  calories are pulled from [Open Food Facts](https://world.openfoodfacts.org) (free, keyless,
  no ads). Products can be added per serving / per 100 g / per package.
- **Open Food Facts text search** — for branded or prepared foods not in the built-in DB.
- **Day tracking** — everything is saved per calendar day; a configurable "day starts at"
  hour keeps late-night snacks on the previous day.
- **History** — last 14 days at a glance, tap a day to open it; export/import as JSON.
- **Optional AI estimation** — no account or key required by default; you can optionally add
  a Mistral / OpenAI / custom API key in Settings for smarter estimates of complex dishes.

No accounts, no ads, no tracking, no server: static files only.

## Install on Android

1. Publish the app (see below) and open its URL in Chrome.
2. Tap the **⋮** menu → **Add to Home screen** → **Install**.
3. Launch from the home screen; it runs full-screen and works offline (service worker).

> Camera scanning requires HTTPS (GitHub Pages or any static host with TLS).

## Publish (GitHub Pages)

Any static hosting works. For GitHub Pages:

```bash
git init
git add .
git commit -m "CalTrack PWA"
# create a repo on GitHub, then:
git remote add origin https://github.com/<user>/<repo>.git
git push -u origin main
```

Then in the repo: **Settings → Pages → Deploy from branch → main / root**.
The app will be at `https://<user>.github.io/<repo>/`.

## Local development

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Serve over HTTP(S) — opening `index.html` directly from the filesystem will not work
(ES module-free but service worker and camera need a proper origin).

## Project structure

```
index.html          app shell (English UI, mobile-first)
css/style.css       dark mobile-first styles
js/foods.js         built-in food database (kcal/100 g + portion weights, EN+HE names)
js/parser.js        natural-language quantity parser (EN + HE)
js/off.js           Open Food Facts barcode lookup + text search
js/app.js           state, UI, day tracking, scanner wiring, optional AI
manifest.webmanifest / sw.js / icons/   PWA installability + offline shell
```

## Notes

- Calorie values are rounded typical averages (USDA/Open Food Facts style); the app shows
  editable estimates before you add them, so you can always correct a number.
- Your data lives only in your browser storage — use **Settings → Export JSON** for backups.
