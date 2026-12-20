// End-to-end check of the whole experience in a real browser (Edge or Chrome),
// at several phone sizes, with and without reduced motion.
// Usage: npm test            (screenshots go to ./test-screenshots)
//        BASE_URL=https://3stann-gg.github.io/qr-love/ npm test   (test the live site)
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(process.argv[2] || path.join(root, 'test-screenshots'));
const PORT = 8765;
const BASE = process.env.BASE_URL || `http://localhost:${PORT}/`;
const LIVE = !!process.env.BASE_URL;

const EXPECTED_GREETING = 'Dear: cessy';
const EXPECTED_BODY = "I will always be your biggest supporter and will be there for you anytime. You can lean on me every time you feel tired. I will always be your safe space when you feel like the world is against and weighs you down, I will always stay even if you feel like everyone is leaving you. whatever happens just remember that im always here and i will always be here, cause no matter how cruel the world is, you'll always have me, we'll always find a way to conquer the challenges that life throws.";

const devices = [
  { name: 'iphone-se', viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'small-320', viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'iphone-15', viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { name: 'pixel-7', viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
  { name: 'desktop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false }
];

const failures = [];
function check(cond, msg) {
  if (!cond) { failures.push(msg); console.log('   ✗ ' + msg); }
  else console.log('   ✓ ' + msg);
}

async function launch() {
  for (const channel of ['msedge', 'chrome']) {
    try { return await chromium.launch({ channel }); } catch { /* try next */ }
  }
  throw new Error('Could not find Microsoft Edge or Google Chrome to run the test.');
}

async function noHorizontalOverflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const bad = [];
    if (doc.scrollWidth > window.innerWidth + 1) bad.push('document ' + doc.scrollWidth);
    document.querySelectorAll('.scene.is-active').forEach((s) => {
      if (s.scrollWidth > s.clientWidth + 1) bad.push(s.id + ' ' + s.scrollWidth + '>' + s.clientWidth);
    });
    return bad;
  });
}

async function tap(page, selector, useTouch) {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error('No box for ' + selector);
  // Tap where a person would: the middle of the part that is on screen.
  const vh = page.viewportSize().height;
  const top = Math.max(box.y, 0), bottom = Math.min(box.y + box.height, vh);
  const x = box.x + box.width / 2, y = (top + bottom) / 2;
  if (useTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

async function runFlow(browser, device, reducedMotion) {
  const label = device.name + (reducedMotion ? '-reduced' : '');
  console.log(`\n▶ ${label}`);
  const context = await browser.newContext({ ...device, reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', (r) => errors.push('failed to load ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  const shot = (name) => page.screenshot({ path: path.join(outDir, `${label}-${name}.png`) });

  await page.goto(BASE, { waitUntil: 'load' });

  // Scene 1
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#open-surprise')).opacity === '1', null, { timeout: 12000 });
  await page.waitForTimeout(700);
  check((await page.textContent('#intro-title')).trim() === 'Hi, pretty girl! ♡', 'intro title text');
  check((await page.textContent('#intro-sub')).trim() === 'I made something special for you...', 'intro subtitle text');
  check((await page.textContent('#open-surprise')).trim() === 'Open my surprise 💌', 'open button text');
  check((await noHorizontalOverflow(page)).length === 0, 'no horizontal overflow (intro)');
  await shot('1-intro');

  // Scene 2
  await tap(page, '#open-surprise', device.hasTouch);
  await page.waitForFunction(() => document.querySelector('#scene-envelope').classList.contains('is-active'), null, { timeout: 5000 });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#envelope-hint')).opacity === '1', null, { timeout: 8000 });
  await page.waitForTimeout(400);
  check((await page.textContent('#envelope-caption')).trim() === 'A little letter for my favorite person.', 'envelope caption text');
  check((await page.textContent('#envelope-hint')).trim() === 'Tap to open ♡', 'envelope hint text');
  check(await page.evaluate(() => document.querySelector('#music-toggle').getAttribute('aria-pressed') === 'true'), 'music started after first tap');
  check((await noHorizontalOverflow(page)).length === 0, 'no horizontal overflow (envelope)');
  await shot('2-envelope');

  // Opening sequence
  await tap(page, '#envelope', device.hasTouch);
  if (!reducedMotion) {
    await page.waitForTimeout(1250);
    await shot('2b-flap-open');
    await page.waitForTimeout(1100);
    await shot('2c-letter-rising');
  }
  await page.waitForFunction(() => {
    const c = document.querySelector('#card');
    return document.querySelector('#scene-letter').classList.contains('is-active') && !c.classList.contains('is-hidden') && !document.querySelector('.morph-paper');
  }, null, { timeout: 9000 });
  await page.waitForTimeout(reducedMotion ? 1200 : 3500);
  await shot('3a-writing');

  // Exact text
  const greeting = await page.textContent('#greeting');
  const body = await page.textContent('#letter-body');
  check(greeting === EXPECTED_GREETING, 'greeting is exactly "Dear: cessy"');
  check(body === EXPECTED_BODY, 'letter body matches the message exactly');

  // Tap to reveal everything
  await tap(page, '#card', device.hasTouch);
  await page.waitForFunction(() => document.querySelector('#letter-body').classList.contains('is-written'), null, { timeout: 3000 });
  const allVisible = await page.evaluate(() => [...document.querySelectorAll('#letter-body .w')].every((w) => getComputedStyle(w).opacity === '1'));
  check(allVisible, 'tapping the letter reveals every word');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#one-more')).opacity === '1', null, { timeout: 6000 });
  check((await page.textContent('#one-more')).trim() === 'One more thing... ♡', '"One more thing" button text');
  const scrollInfo = await page.evaluate(() => {
    const s = document.querySelector('#scene-letter');
    const card = document.querySelector('#card').getBoundingClientRect();
    return { scrollable: s.scrollHeight > s.clientHeight, cardH: Math.round(card.height), viewH: s.clientHeight };
  });
  console.log(`   · card ${scrollInfo.cardH}px tall in a ${scrollInfo.viewH}px viewport (scrolls: ${scrollInfo.scrollable})`);
  check((await noHorizontalOverflow(page)).length === 0, 'no horizontal overflow (letter)');
  await shot('3b-letter-top');
  await page.evaluate(() => { const s = document.querySelector('#scene-letter'); s.scrollTop = s.scrollHeight; });
  await page.waitForTimeout(400);
  await shot('3c-letter-bottom');

  // Scene 4
  await page.locator('#one-more').scrollIntoViewIfNeeded();
  await tap(page, '#one-more', device.hasTouch);
  if (!reducedMotion) {
    await page.waitForTimeout(1500);
    await shot('4a-running');
  }
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#read-again')).opacity === '1', null, { timeout: 15000 });
  await page.waitForTimeout(500);
  const line = await page.evaluate(() => document.querySelector('#finale-line').innerText.trim());
  check(line === "No matter what happens,\nyou'll always have me.", 'finale message text (with line break)');
  check((await page.textContent('#finale-love')).trim() === 'I love you, Cessy. ♡', '"I love you, Cessy. ♡" text');
  check((await page.textContent('#read-again')).trim() === 'Read again 💌', 'read again button text');
  const finaleFits = await page.evaluate(() => {
    const b = document.querySelector('#read-again').getBoundingClientRect();
    const s = document.querySelector('#scene-finale');
    return b.bottom <= s.clientHeight || s.scrollHeight > s.clientHeight;
  });
  check(finaleFits, 'finale content is reachable');
  check((await noHorizontalOverflow(page)).length === 0, 'no horizontal overflow (finale)');
  await shot('4b-finale');

  // Replay
  await tap(page, '#read-again', device.hasTouch);
  await page.waitForFunction(() => document.querySelector('#scene-intro').classList.contains('is-active') && !document.querySelector('#scene-finale').classList.contains('is-active'), null, { timeout: 6000 });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#open-surprise')).opacity === '1', null, { timeout: 12000 });
  check(true, 'read again replays from the beginning');
  await tap(page, '#open-surprise', device.hasTouch);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#envelope-hint')).opacity === '1', null, { timeout: 8000 });
  const envReset = await page.evaluate(() => {
    const seal = getComputedStyle(document.querySelector('#env-seal')).opacity;
    const flapZ = document.querySelector('#env-flap').style.zIndex;
    return seal === '1' && flapZ === '';
  });
  check(envReset, 'envelope is sealed again on replay');

  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await context.close();
}

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE); if (r.ok) return; } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Local server did not start');
}

const server = LIVE ? { kill() {} } : spawn(process.execPath, [path.join(root, 'scripts', 'serve.mjs'), String(PORT)], { stdio: 'ignore' });
try {
  await mkdir(outDir, { recursive: true });
  if (!LIVE) await waitForServer();
  console.log('Testing ' + BASE);
  const browser = await launch();
  const only = process.env.DEVICE;
  for (const d of devices) {
    if (only && d.name !== only) continue;
    await runFlow(browser, d, false);
  }
  if (!only) await runFlow(browser, devices[0], true);
  await browser.close();
} catch (e) {
  failures.push(String(e && e.stack || e));
  console.error(e);
} finally {
  server.kill();
}

console.log(failures.length ? `\n✗ ${failures.length} problem(s):\n - ${failures.join('\n - ')}` : `\n♡ Everything works. Screenshots: ${outDir}`);
process.exit(failures.length ? 1 : 0);
