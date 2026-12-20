<img src="assets/icon.svg" width="64" height="64" alt="">

# For Cessy ♡

A small interactive love letter for Cessy. She scans a QR code and her phone opens a pastel page: a little bear holding a heart, an envelope with a wax seal that opens in 3D, a letter that writes itself line by line, and two bears running into a hug.

It's plain HTML, CSS and JavaScript, with no build step, backend or tracking, so it runs on any free static host.

---

## What's inside

```
index.html              the letter (all four scenes)
style.css               styling, fonts, animations
script.js               scene flow, particles, letter writing, Web Audio piano
assets/
  illustrations.js      original SVG bears, hearts, flowers (shared with the QR card)
  fonts/                Dancing Script, Lora, Caveat (self-hosted, OFL)
  favicon.svg, icon.svg, apple-touch-icon.png
qr/
  index.html            QR code studio (in the browser, not linked from the letter)
  generate-qr.mjs       QR code generator (command line)
  qr-art.js             shared QR + card renderer
  vendor/               qrcode-generator (MIT) and jsQR (Apache-2.0)
scripts/
  serve.mjs             tiny local web server
  test-site.mjs         automated browser test of the whole experience
```

The music is an original gentle piano melody played with the Web Audio API, so there's no audio file to license. It starts only after her first tap (phones require that), there's a music button in the top-right corner, and everything still works with the sound off.

---

## 1. Run it on your computer

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install      # only needed for the QR generator and the tests
npm start
```

Then open **http://localhost:8080/**. The terminal also prints an address like `http://192.168.x.x:8080/`. Open that on your phone (on the same Wi-Fi) to try it on a real phone.

> Don't make the QR code from these local addresses. They only work on your own Wi-Fi.

No Node? Any static server works, for example `python -m http.server 8080` in this folder.

## 2. Deploy it for free

Pick **one** of these. Each gives you a public `https://` address.

### Option A: GitHub Pages
1. Push this folder to a GitHub repository (this one is already set up as `3stann-gg/qr-love`).
2. On GitHub, open the repo, then **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, branch **master** (or main), folder **/ (root)**, then **Save**.
4. Wait a minute. Your address will be **`https://<your-username>.github.io/<repo-name>/`**.
   For this repo that's `https://3stann-gg.github.io/qr-love/`.

### Option B: Netlify (drag and drop)
1. Go to https://app.netlify.com/drop.
2. Drag this whole folder onto the page (the `node_modules` folder is not needed).
3. You'll get an address like `https://something-cute.netlify.app/`. You can rename it under **Site configuration → Change site name**.

### Option C: Vercel
1. Go to https://vercel.com/new and import the GitHub repository.
2. Framework preset: **Other**. No build command, output directory `.`, then **Deploy**.
3. You'll get an address like `https://qr-love.vercel.app/`.

**Open the address on your own phone first** and make sure the letter appears.

## 3. Make the QR code

Use the real deployed address from step 2. The generator refuses `localhost`, local Wi-Fi addresses and placeholder addresses.

### Option A: the QR studio (easiest, no install)
1. Open `https://<your-deployed-address>/qr/`. The address box is filled in for you.
   (Or locally: `npm start`, then http://localhost:8080/qr/.)
2. Paste or confirm the address and press **Make my QR code ♡**.
3. Wait for the green ✓ checks. The studio decodes its own PNG, SVG and card and confirms they open exactly your address. Downloads stay disabled if any check fails.
4. Download what you need:
   - **PNG**: a 2025 × 2025 px QR code
   - **SVG**: a vector QR code for any print size
   - **Card PNG / SVG**: the 4 × 6 inch card "Something special for you, Cessy ♡ / Scan me 💌"
   - **Print card**: opens the card ready to print at 4 × 6 in

### Option B: the command line
```bash
npm install
npm run qr -- https://3stann-gg.github.io/qr-love/
```
(Replace the address with yours. You can also put it in `qr/qr.config.json` as `{ "url": "https://..." }` and just run `npm run qr`.)

This command:
1. Checks the address is a real public `https://` address.
2. Opens it and confirms it really serves this letter (it looks for a marker in the page). If the site isn't live yet, it stops. `--skip-live-check` overrides this.
3. Builds the QR code: dark maroon on white, error correction **H**, 4-module quiet zone, and a small pink heart in the center.
4. Decodes the PNG at 2025, 720, 360 and 220 px, the SVG and the finished card, and confirms each one reads back as exactly your address.
5. Writes everything to `qr/output/`:
   `cessy-qr.png`, `cessy-qr.svg`, `cessy-qr-card.svg`, `cessy-qr-card.png`, `cessy-qr-card.pdf`
   (the card PNG/PDF need Microsoft Edge or Google Chrome installed; the QR files don't).

**Before printing, scan the code once with your own phone camera.**

### Printing tips
- Print the card at 100% / "actual size" on 4 × 6 in photo paper, or on A4/Letter and trim it.
- For a QR on its own, keep it at least **3 cm (1.2 in)** wide.
- Matte paper scans better than glossy paper under bright light.

## 4. Test everything (optional)

```bash
npm test
```
This opens the letter in Edge or Chrome at several phone sizes (320 px, iPhone SE, iPhone 15, Pixel 7) and on desktop, plus a reduced-motion run. It taps through all four scenes and checks:
- the letter text matches the original word for word
- tapping the letter reveals everything at once
- nothing scrolls sideways and no console errors appear
- "Read again" replays from the start

Screenshots go to `test-screenshots/`.

---

## Notes

- **The letter text** is in `index.html` and is shown exactly as written. The script only wraps each word in a span for the writing animation and checks that the text is unchanged.
- **Reduced motion:** if her phone has "Reduce motion" turned on, the letter uses soft fades instead of movement.
- **Privacy:** the page has `noindex` so search engines skip it. Anyone with the link can still open it.
- **The QR studio** at `/qr/` is deployed along with the site but nothing in the letter links to it.
