#!/usr/bin/env node
// Generate Cessy's QR code (PNG + SVG) and a printable card, then decode the
// results again to prove they open exactly the right address.
//
// Usage:
//   npm run qr -- https://your-real-address/
//   node qr/generate-qr.mjs https://your-real-address/ [--out folder] [--skip-live-check]
//
// Or put the address in qr/qr.config.json  ->  { "url": "https://..." }  and run: npm run qr
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const qrcode = require('qrcode-generator');
const jsQR = require('jsqr');
const { PNG } = require('pngjs');
const QRArt = require('./qr-art.js');

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const positional = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');

const ok = (m) => console.log('  \x1b[32m✓\x1b[0m ' + m);
const info = (m) => console.log('  · ' + m);
const warn = (m) => console.log('  \x1b[33m!\x1b[0m ' + m);
class Stop extends Error {}
function fail(m) { throw new Stop(m); }

async function readConfigUrl() {
  const file = path.join(here, 'qr.config.json');
  if (!existsSync(file)) return null;
  try { return JSON.parse(await readFile(file, 'utf8')).url || null; } catch { return null; }
}

function toPng(raster) {
  const png = new PNG({ width: raster.width, height: raster.height });
  png.data = Buffer.from(raster.data.buffer, raster.data.byteOffset, raster.data.byteLength);
  return PNG.sync.write(png);
}

async function liveCheck(url) {
  let res;
  try {
    res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'qr-love-generator' } });
  } catch (e) {
    return { ok: false, reason: 'could not reach it (' + (e.cause && e.cause.code || e.message) + ')' };
  }
  if (!res.ok) return { ok: false, reason: 'it answered with HTTP ' + res.status };
  const html = await res.text();
  if (!/<meta[^>]+name=["']cessy-letter["']/i.test(html)) {
    return { ok: false, reason: 'it opened, but it is not the love letter page (marker not found). Is this the right address?' };
  }
  return { ok: true, finalUrl: res.url };
}

async function findBrowser() {
  let chromium;
  try { ({ chromium } = require('playwright-core')); } catch { return null; }
  for (const channel of ['msedge', 'chrome']) {
    try { return await chromium.launch({ channel }); } catch { /* next */ }
  }
  return null;
}

async function main() {
  console.log('\n  ♡ QR code for Cessy\n');
  const input = positional[0] || (await readConfigUrl());
  if (!input) {
    fail('No address given.\n\n    Run:  npm run qr -- https://your-deployed-address/\n    (or put it in qr/qr.config.json as { "url": "https://..." })');
  }
  const v = QRArt.validateUrl(input);
  if (!v.ok) fail(v.error);
  const url = v.url;
  if (v.warning) warn(v.warning);
  info('Address: ' + url);

  if (flag('--skip-live-check')) {
    warn('Skipping the live check — make sure the address really opens the letter before you print.');
  } else {
    const live = await liveCheck(url);
    if (!live.ok) {
      fail('The address is not live yet: ' + live.reason + '.\n\n    Deploy the site first (see README), then run this again.\n    (Use --skip-live-check only if you are sure.)');
    }
    ok('The address is live and shows the letter');
    if (live.finalUrl && live.finalUrl !== url) warn('It redirects to ' + live.finalUrl + ' — that is fine, but you could use that address directly.');
  }

  const built = QRArt.build(qrcode, jsQR, url);
  if (!built.model) fail('Could not make a code that reads reliably. Try a shorter address.');
  const m = built.model;
  ok(`Made a version ${m.version} code (${m.n}×${m.n} modules, error correction H, quiet zone ${m.quiet})` + (built.heart ? '' : ' — without the heart, so it stays readable'));
  if (m.version >= 7) warn('This is a fairly long address; a shorter one gives a cleaner, easier-to-scan code.');

  const outDir = path.resolve(option('--out') || path.join(here, 'output'));
  await mkdir(outDir, { recursive: true });

  // QR PNG + SVG
  const raster = QRArt.rasterize(m, { size: 2048 });
  const check = QRArt.verify(jsQR, raster, url);
  if (!check.ok) fail('The PNG did not decode back to the address: ' + JSON.stringify(check.results));
  ok('PNG decodes to the exact address at ' + check.results.map((r) => r.size + 'px').join(', '));
  const pngPath = path.join(outDir, 'cessy-qr.png');
  await writeFile(pngPath, toPng(raster));
  const svgPath = path.join(outDir, 'cessy-qr.svg');
  await writeFile(svgPath, QRArt.toSVG(m, { px: 1024 }));

  // Card SVG with embedded fonts
  const fontData = async (f) => 'data:font/woff2;base64,' + (await readFile(path.join(root, 'assets', 'fonts', f))).toString('base64');
  const card = QRArt.cardSVG(m, { script: await fontData('dancing-script-latin.woff2'), hand: await fontData('caveat-latin.woff2') });
  const cardSvgPath = path.join(outDir, 'cessy-qr-card.svg');
  await writeFile(cardSvgPath, card);

  // Render SVG + card through a real browser (Edge/Chrome) if one is installed:
  // proves the SVG itself scans, and gives a print-ready PNG and PDF.
  const written = [pngPath, svgPath, cardSvgPath];
  const browser = await findBrowser();
  if (!browser) {
    warn('No Edge/Chrome found, so the card PNG/PDF were skipped. Open qr/index.html in a browser to download them.');
  } else {
    try {
      const page = await browser.newPage({ viewport: { width: 1200, height: 1800 }, deviceScaleFactor: 1 });
      const decodeShot = async (buf, label) => {
        const png = PNG.sync.read(buf);
        const r = jsQR(new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.byteLength), png.width, png.height);
        if (!r || r.data !== url) fail(label + ' did not decode back to the address (got: ' + (r && r.data) + ')');
        ok(label + ' decodes to the exact address');
      };

      await page.setContent(`<html><body style="margin:0;background:#fff">${QRArt.toSVG(m, { px: 900 }).replace(/^<\?xml[^>]*>\s*/, '')}</body></html>`);
      await decodeShot(await page.locator('svg').screenshot(), 'SVG (rendered in a browser)');

      await page.setContent(`<html><body style="margin:0">${card.replace(/^<\?xml[^>]*>\s*/, '')}</body></html>`);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      const cardPng = await page.locator('svg').first().screenshot();
      await decodeShot(cardPng, 'Card');
      const cardPngPath = path.join(outDir, 'cessy-qr-card.png');
      await writeFile(cardPngPath, cardPng);
      written.push(cardPngPath);

      await page.setContent(`<html><head><style>@page{size:4in 6in;margin:0}html,body{margin:0}svg{display:block;width:4in;height:6in}</style></head><body>${card.replace(/^<\?xml[^>]*>\s*/, '')}</body></html>`);
      await page.evaluate(() => document.fonts.ready);
      const pdfPath = path.join(outDir, 'cessy-qr-card.pdf');
      await page.pdf({ path: pdfPath, width: '4in', height: '6in', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
      written.push(pdfPath);
    } finally {
      await browser.close();
    }
  }

  console.log('\n  Files:');
  for (const f of written) console.log('    ' + f);
  console.log('\n  ♡ Ready. Scan the PNG with your own phone once before printing.\n');
}

main().catch((e) => {
  console.error('\n  \x1b[31m✗ ' + (e instanceof Stop ? e.message : (e && e.stack) || String(e)) + '\x1b[0m\n');
  process.exitCode = 1;
});
