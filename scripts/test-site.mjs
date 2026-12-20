// End-to-end check of the whole experience in a real browser (Edge or Chrome),
// at several phone sizes, with and without reduced motion. Every scene and
// every little surprise is exercised, and screenshots are saved for review.
// Usage: npm test            (screenshots go to ./test-screenshots)
//        BASE_URL=https://3stann-gg.github.io/qr-love/ npm test   (test the live site)
//        DEVICE=iphone-15 npm test                                 (one device only)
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

const BEAR_LINES = [
  'Ang pretty mo naman today! ♡',
  "May crush ako sa'yo, alam mo ba?",
  'Ay, girlfriend na pala kita hehe.',
  'Isa pa ngang tap, nakakakilig eh!',
  'MWAAAAH!',
  'Miss na kita agad.',
  'Pwede bang akin ka na lang forever?',
  'Ikaw pa rin ang favorite person ko.',
  "Grabe, kinikilig ako sa'yo!",
  'Hala, nahuli mo akong nakatitig.'
];
const SECRET_TEXTS = {
  flower1: "I'm so proud of you, even on the days you feel like you haven't done enough.",
  flower2: "Rest if you're tired, my love. I'm not going anywhere.",
  heart: 'Out of everything that happened in my life, meeting you is one of my favorites.',
  bears: 'Kung pwede lang kitang yakapin ngayon, hindi na sana kita bibitawan.'
};
const SECRET_IDS = { flower1: '#secret-flower-1', flower2: '#secret-flower-2', heart: '#secret-heart', bears: '#secret-bears' };
const METER_VALUES = ['10%', '30%', '50%', '80%', '100%', '150%', '500%', '1000%', '9999%', '∞'];
const METER_LABELS = ['Hmm...', 'More than that!', 'Still not enough!', 'Keep going...', "Wait... there's more!"];

const devices = [
  { name: 'iphone-se', viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'small-320', viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'iphone-15', viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, thorough: true },
  { name: 'pixel-7', viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
  { name: 'desktop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false }
];

const failures = [];
let current = '';
function check(cond, msg) {
  if (!cond) { failures.push(current + ': ' + msg); console.log('   ✗ ' + msg); }
  else console.log('   ✓ ' + msg);
}
const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();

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
      if (s.scrollWidth > s.clientWidth + 1) {
        bad.push(s.id + ' ' + s.scrollWidth + '>' + s.clientWidth);
        const w = s.clientWidth, base = s.getBoundingClientRect().left;
        [...s.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right - base > w + 1).slice(0, 4)
          .forEach((n) => bad.push((n.id || n.getAttribute('class') || n.tagName) + '@' + Math.round(n.getBoundingClientRect().right - base)));
      }
    });
    return bad;
  });
}

async function tap(page, selector, useTouch) {
  const loc = page.locator(selector).first();
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const box = await loc.boundingBox();
  if (!box) throw new Error('No box for ' + selector);
  // Tap where a person would: the middle of the part that is on screen.
  const vh = page.viewportSize().height;
  const top = Math.max(box.y, 0), bottom = Math.min(box.y + box.height, vh);
  const x = box.x + box.width / 2, y = (top + bottom) / 2;
  if (useTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

const opacity = (page, sel) => page.evaluate((s) => { const n = document.querySelector(s); return n ? +getComputedStyle(n).opacity : -1; }, sel);
const visible = (page, sel) => page.evaluate((s) => {
  const n = document.querySelector(s);
  if (!n) return false;
  const cs = getComputedStyle(n);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.9;
}, sel);
const waitFor = (page, fn, arg, timeout = 10000) => page.waitForFunction(fn, arg, { timeout });
const scene = (page) => page.evaluate(() => window.__cessy.scene());

async function runFlow(browser, device, reducedMotion) {
  const label = device.name + (reducedMotion ? '-reduced' : '');
  current = label;
  const thorough = device.thorough || reducedMotion;
  console.log(`\n▶ ${label}`);
  const context = await browser.newContext({ ...device, reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', (r) => errors.push('failed to load ' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  const shot = (name) => page.screenshot({ path: path.join(outDir, `${label}-${name}.png`) });
  const T = device.hasTouch;
  const overflow = async (where) => { const bad = await noHorizontalOverflow(page); check(bad.length === 0, 'no horizontal overflow (' + where + ')' + (bad.length ? ': ' + bad.join(', ') : '')); }

  await page.goto(BASE, { waitUntil: 'load' });

  /* ---------------- Scene 1: the bear ---------------- */
  await waitFor(page, () => getComputedStyle(document.querySelector('#open-surprise')).opacity === '1', null, 12000);
  check((await page.textContent('#intro-title')).trim() === 'Hi, pretty girl! ♡', 'intro title text');
  check((await page.textContent('#intro-sub')).trim() === 'I made something special for you...', 'intro subtitle text');
  check((await page.textContent('#open-surprise')).trim() === 'Open my surprise 💌', 'open button text');
  await waitFor(page, () => getComputedStyle(document.querySelector('#tap-hint')).opacity === '1', null, 6000);
  check(norm(await page.textContent('#tap-hint')) === 'Psst... tap me! ♡', '"Psst... tap me! ♡" hint is shown');
  await overflow('intro');
  await shot('01-intro');

  const taps = thorough ? 12 : 4;
  const said = [];
  let partsMoved = false;
  for (let i = 0; i < taps; i++) {
    await tap(page, '#bear-btn', T);
    await page.waitForTimeout(140);
    if (!reducedMotion && !partsMoved) {
      partsMoved = await page.evaluate(() => {
        const svg = document.querySelector('#bear-btn svg');
        const moving = ['.b-arm-l', '.b-arm-r', '.b-head', '.b-ear-l', '.b-root', '.b-heart']
          .filter((s) => svg.querySelector(s).getAnimations().some((a) => a.playState === 'running' && a.effect.getKeyframes().some((k) => k.transform && k.transform !== 'none')));
        return moving.length >= 1;
      });
    }
    said.push(await page.evaluate(() => document.querySelector('#bubble').getAttribute('data-line')));
    if (i === 0) {
      await page.waitForTimeout(450);
      check(await visible(page, '#bubble'), 'speech bubble appears when she taps the bear');
      await shot('01b-bear-talks');
    }
    await page.waitForTimeout(reducedMotion ? 650 : 700);
  }
  check(said[0] === BEAR_LINES[0], 'first tap says "' + BEAR_LINES[0] + '"');
  check(said.every((s) => BEAR_LINES.includes(s)), 'every bubble is one of the ten messages');
  check(said.every((s, i) => i === 0 || s !== said[i - 1]), 'the same message never shows twice in a row (' + said.length + ' taps)');
  if (taps >= 11) check(new Set(said).size === 10, 'all ten messages show up within eleven taps');
  if (!reducedMotion) check(partsMoved, 'the bear moves individual parts (arms, head, ears…)');
  check(await page.evaluate(() => !!document.querySelector('#tap-hint') && getComputedStyle(document.querySelector('#tap-hint')).opacity < 0.1), 'tap hint goes away after the first tap');
  check(await visible(page, '#open-surprise'), '"Open my surprise" is still there to tap');

  /* ---------------- Scene 2: heart → seal → envelope ---------------- */
  await page.waitForTimeout(500);
  await tap(page, '#open-surprise', T);
  if (!reducedMotion) {
    await waitFor(page, () => !!document.querySelector('.fly-heart'), null, 4000).then(() => check(true, 'the bear\'s heart flies off to become the seal'), () => check(false, 'the bear\'s heart flies off to become the seal'));
    await page.waitForTimeout(500);
    await shot('02a-heart-flight');
  }
  await waitFor(page, () => document.querySelector('#scene-envelope').classList.contains('is-active'), null, 6000);
  await waitFor(page, () => getComputedStyle(document.querySelector('#envelope-hint')).opacity === '1', null, 9000);
  await page.waitForTimeout(400);
  check((await page.textContent('#envelope-caption')).trim() === 'A little letter for my favorite person.', 'envelope caption text');
  check((await page.textContent('#envelope-hint')).trim() === 'Tap to open ♡', 'envelope hint text');
  check(await page.evaluate(() => !document.querySelector('.fly-heart') && getComputedStyle(document.querySelector('#env-seal')).opacity === '1'), 'the wax seal is in place');
  check(await page.evaluate(() => !document.querySelector('#scene-intro').classList.contains('is-active')), 'the intro has gone (no stacked scenes)');
  check(await page.evaluate(() => document.querySelector('#music-toggle').getAttribute('aria-pressed') === 'true'), 'music is playing after the first tap');
  await overflow('envelope');
  await shot('02-envelope');

  /* ---------------- Opening + Scene 3: the letter ---------------- */
  await tap(page, '#envelope', T);
  if (!reducedMotion) {
    await page.waitForTimeout(1250);
    await shot('02b-flap-open');
  }
  await waitFor(page, () => {
    const c = document.querySelector('#card');
    return document.querySelector('#scene-letter').classList.contains('is-active') && !c.classList.contains('is-hidden') && !document.querySelector('.morph-paper');
  }, null, 9000);
  await page.waitForTimeout(reducedMotion ? 1200 : 3000);
  await shot('03a-writing');
  check((await page.textContent('#greeting')) === EXPECTED_GREETING, 'greeting is exactly "Dear: cessy"');
  check((await page.textContent('#letter-body')) === EXPECTED_BODY, 'letter body matches the message exactly');

  // Tapping a decoration while it is being written still just reveals the letter.
  const stillWriting = await page.evaluate(() => !document.querySelector('#card').classList.contains('is-done'));
  await tap(page, stillWriting ? '#secret-flower-1' : '#letter-body', T);
  await waitFor(page, () => document.querySelector('#letter-body').classList.contains('is-written'), null, 3000)
    .then(() => check(true, 'tap-to-reveal works (even on a decoration)'), () => check(false, 'tap-to-reveal works (even on a decoration)'));
  if (stillWriting) check(await page.evaluate(() => !document.querySelector('div.note')), 'no secret note opens before the letter is finished');
  const allVisible = await page.evaluate(() => [...document.querySelectorAll('#letter-body .w')].every((w) => getComputedStyle(w).opacity === '1'));
  check(allVisible, 'every word of the letter is visible');
  await waitFor(page, () => document.querySelector('#one-more').classList.contains('is-shown') && getComputedStyle(document.querySelector('#one-more')).opacity === '1', null, 8000);
  check((await page.textContent('#one-more')).trim() === 'One more thing... ♡', '"One more thing" button text');
  check(await page.evaluate(() => [...document.querySelectorAll('.secret')].every((s) => s.classList.contains('is-sparkling'))), 'the flowers, tiny heart and bears sparkle after the letter');
  await overflow('letter');
  await page.evaluate(() => { document.querySelector('#scene-letter').scrollTop = 0; });
  await page.waitForTimeout(300);
  await shot('03b-letter-top');

  /* Secret notes */
  for (const key of ['flower1', 'heart', 'bears', 'flower2']) {
    await tap(page, SECRET_IDS[key], T);
    await waitFor(page, (k) => !!document.querySelector('.note[data-note="' + k + '"]') && !document.querySelector('.note.is-folding'), key, 4000).catch(() => {});
    await page.waitForTimeout(250);
    const txt = await page.evaluate(() => { const n = document.querySelector('.note[data-note] .note-body p'); return n ? n.innerText : ''; });
    check(norm(txt) === SECRET_TEXTS[key], 'secret note (' + key + ') has the right words');
    if (key === 'heart') await shot('03c-secret-note');
    if (key === 'bears') {
      // The note never stops her from scrolling the letter.
      const moved = await page.evaluate(async () => {
        const s = document.querySelector('#scene-letter');
        const before = s.scrollTop;
        s.scrollTop = before > 50 ? before - 50 : before + 50;
        await new Promise((r) => setTimeout(r, 50));
        const ok = s.scrollTop !== before;
        s.scrollTop = before;
        return ok;
      });
      check(moved, 'the letter still scrolls while a note is open');
    }
  }
  check(await page.evaluate(() => document.querySelectorAll('div.note').length === 1), 'only one note is open at a time');
  await tap(page, 'div.note .note-close', T);
  await waitFor(page, () => !document.querySelector('div.note'), null, 2000)
    .then(() => check(true, 'a note can be closed'), () => check(false, 'a note can be closed'));
  await tap(page, '#secret-flower-1', T);
  await page.waitForTimeout(500);
  await tap(page, '#greeting', T);
  await waitFor(page, () => !document.querySelector('div.note'), null, 2000)
    .then(() => check(true, 'tapping elsewhere puts the note away'), () => check(false, 'tapping elsewhere puts the note away'));
  check(await page.evaluate(() => [...document.querySelectorAll('.secret')].every((s) => s.classList.contains('is-found'))), 'all four secrets were found');

  /* Love meter */
  await page.locator('#love-meter').scrollIntoViewIfNeeded();
  check(norm(await page.textContent('#lm-question')) === 'Do you wanna know how much I love you?', 'love meter question text');
  check(norm(await page.textContent('#lm-start')) === 'How much? ♡', '"How much? ♡" button text');
  await page.evaluate(() => {
    window.__seen = { pct: [], label: [] };
    new MutationObserver(() => {
      const p = document.querySelector('#lm-pct').textContent, l = document.querySelector('#lm-label').textContent;
      if (window.__seen.pct[window.__seen.pct.length - 1] !== p) window.__seen.pct.push(p);
      if (l && window.__seen.label[window.__seen.label.length - 1] !== l) window.__seen.label.push(l);
    }).observe(document.querySelector('#love-meter'), { subtree: true, childList: true, characterData: true });
  });
  await tap(page, '#lm-start', T);
  if (thorough) {
    await page.waitForTimeout(2400);
    await shot('03d-love-meter');
    await waitFor(page, () => window.__cessy.meter().done, null, 25000);
    const seen = await page.evaluate(() => window.__seen);
    check(METER_VALUES.every((v) => seen.pct.includes(v)), 'meter passes 10/30/50/80/100 → 150/500/1000/9999 → ∞');
    check(METER_LABELS.every((l) => seen.label.includes(l)), 'meter shows every stage: ' + METER_LABELS.join(' / '));
  } else {
    await page.waitForTimeout(1500);
    const t0 = Date.now();
    await tap(page, '#lm-skip', T);
    await waitFor(page, () => window.__cessy.meter().done, null, 3000);
    check(Date.now() - t0 < 2500, 'the love meter can be skipped');
  }
  await waitFor(page, () => getComputedStyle(document.querySelector('#lm-final-2')).opacity === '1', null, 8000);
  check(norm(await page.textContent('#lm-final-1')) === "Oops! Even this website can't measure how much I love you.", 'meter message 1');
  check(norm(await page.textContent('#lm-final-2')) === 'Because my love for you has no limit. ♡', 'meter message 2');
  check((await page.textContent('#lm-pct')).trim() === '∞', 'the meter ends at ∞');
  await overflow('love meter');
  await shot('03e-love-meter-done');

  /* ---------------- Scene 4: hold to hug ---------------- */
  await tap(page, '#one-more', T);
  if (!reducedMotion) { await page.waitForTimeout(1500); await shot('04a-bears-run'); }
  await waitFor(page, () => document.querySelector('#scene-hug').classList.contains('is-active') && getComputedStyle(document.querySelector('#hug-instruction')).opacity === '1', null, 12000);
  check(norm(await page.textContent('#hug-instruction')) === 'Hold this heart whenever you need a hug.', 'hug instruction text');
  await overflow('hug');
  await shot('04b-hug-ready');
  const heart = await page.locator('#hug-heart').boundingBox();
  const hx = heart.x + heart.width / 2, hy = heart.y + heart.height / 2;
  // A short press fills a little, then lets go.
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  await page.waitForTimeout(1300);
  const mid = await page.evaluate(() => window.__cessy.hug());
  const warmMid = await opacity(page, '#warm-glow');
  await page.mouse.up(); // let go before the (slow) screenshot, or the hug would finish meanwhile
  await shot('04c-hug-holding');
  check(mid.p > 0.25 && mid.p < 0.75 && mid.phase === 'filling', 'holding fills the heart gradually (' + mid.p.toFixed(2) + ' after 1.3s)');
  check(warmMid > 0.05, 'the background warms up while she holds');
  await waitFor(page, () => window.__cessy.hug().p < 0.05, null, 5000)
    .then(() => check(true, 'letting go early lets the hug go'), () => check(false, 'letting go early lets the hug go'));
  await waitFor(page, () => window.__cessy.hug().phase === 'idle', null, 5000).catch(() => {});
  // A full hug, about three seconds.
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  const held = Date.now();
  await page.waitForTimeout(2800);
  const doneInTime = await waitFor(page, () => window.__cessy.hug().phase === 'done', null, 3000).then(() => true, () => false);
  const heldFor = (Date.now() - held) / 1000;
  await page.mouse.up();
  const full = await page.evaluate(() => window.__cessy.hug());
  check(doneInTime && full.count === 1 && heldFor < 4.6, 'holding for about three seconds completes the hug (' + heldFor.toFixed(1) + 's)');
  check(await page.evaluate(() => [...document.querySelectorAll('#hug-stage .hr-wrap')].every((g) => g.style.opacity === '1')
    && +document.querySelector('#hug-stage .h-eyes-happy').style.opacity > 0.9), 'the bears wrap their arms around each other and close their eyes');
  await waitFor(page, () => getComputedStyle(document.querySelector('#hug-msg-1')).opacity === '1', null, 8000);
  check(norm(await page.textContent('#hug-msg-1')) === 'Sending you the biggest hug right now...', 'hug message 1');
  await shot('04d-hug-done');
  await waitFor(page, () => getComputedStyle(document.querySelector('#hug-msg-3')).opacity === '1', null, 9000);
  check(norm(await page.textContent('#hug-msg-2')) === 'Imagine me holding you tightly and telling you that everything is going to be okay.', 'hug message 2');
  check(norm(await page.textContent('#hug-msg-3')) === 'Yakap lang, mahal. Pahinga ka muna.', 'hug message 3');
  await shot('04e-hug-words');
  if (thorough) {
    // Unlimited hugs: once they let go, she can hug again.
    await waitFor(page, () => window.__cessy.hug().phase === 'rested', null, 15000);
    await tap(page, '#hug-tap', T);
    await waitFor(page, () => window.__cessy.hug().count === 2, null, 6000)
      .then(() => check(true, 'unlimited hugs: a second hug works (single-tap alternative)'), () => check(false, 'unlimited hugs: a second hug works (single-tap alternative)'));
  } else {
    check(norm(await page.textContent('#hug-tap')) === 'or just tap here for a hug ♡', 'single-tap alternative is offered');
  }
  await waitFor(page, () => document.querySelector('#to-gift').classList.contains('is-shown'), null, 6000);

  /* ---------------- Scene 5: the little box of lambing ---------------- */
  await tap(page, '#to-gift', T);
  await waitFor(page, () => document.querySelector('#scene-gift').classList.contains('is-active') && getComputedStyle(document.querySelector('#gift-hint')).opacity === '1', null, 10000);
  check(norm(await page.textContent('#gift-caption')) === "May extra akong lambing para sa'yo hehe.", 'gift caption text');
  await shot('05a-gift-box');
  await tap(page, '#gift-box', T);
  await waitFor(page, () => window.__cessy.gift().open, null, 6000);
  check(await page.evaluate(() => [...document.querySelectorAll('.coupon')].map((c) => c.querySelector('.coupon-label').textContent).join(',')) === 'Kiss,Hug,Secret', 'three coupons appear: Kiss, Hug, Secret');
  await page.waitForTimeout(400);
  await overflow('gift');
  await shot('05b-coupons');

  // Kiss
  await tap(page, '.coupon-kiss', T);
  await waitFor(page, () => document.querySelector('#cv-text p') && getComputedStyle(document.querySelector('#cv-text p')).opacity === '1', null, 6000);
  check(norm(await page.textContent('#cv-text')) === "MWAAAAH! Isa pa? Unlimited naman 'yan.", 'kiss coupon message');
  if (!reducedMotion) check(await page.evaluate(() => document.querySelector('#cv-art svg .b-arm-r').getAnimations().length > 0), 'the bear blows kisses in the kiss coupon');
  await shot('05c-coupon-kiss');
  await tap(page, '#cv-close', T);
  await waitFor(page, () => document.querySelector('#coupon-view').hidden, null, 6000);
  // Hug
  await tap(page, '.coupon-hug', T);
  await waitFor(page, () => document.querySelector('#cv-text p') && getComputedStyle(document.querySelector('#cv-text p')).opacity === '1', null, 6000);
  check(norm(await page.textContent('#cv-text')) === 'One unlimited hug, redeemable anytime, especially kapag pagod ka na.', 'hug coupon message');
  await shot('05d-coupon-hug');
  await page.keyboard.press('Escape');
  await waitFor(page, () => document.querySelector('#coupon-view').hidden, null, 6000)
    .then(() => check(true, 'Escape closes a coupon'), () => check(false, 'Escape closes a coupon'));
  // Secret: the lines come one after another
  await tap(page, '.coupon-secret', T);
  await waitFor(page, () => document.querySelector('.sl-1') && getComputedStyle(document.querySelector('.sl-1')).opacity === '1', null, 6000);
  const staged = await page.evaluate(() => getComputedStyle(document.querySelector('.sl-3')).opacity < 0.5);
  check(staged, 'the confession is revealed a line at a time');
  await waitFor(page, () => getComputedStyle(document.querySelector('.sl-3')).opacity === '1', null, 9000);
  const secretText = await page.evaluate(() => [...document.querySelectorAll('.secret-lines p')].map((p) => p.innerText.replace(/\s+/g, ' ').trim()));
  check(JSON.stringify(secretText) === JSON.stringify(['May aaminin ako...', 'Crush pa rin kita.', "Kahit girlfriend na kita, kinikilig pa rin ako sa'yo. ♡"]), 'secret coupon confession text');
  await shot('05e-coupon-secret');
  await tap(page, '.cv-backdrop', T).catch(() => {});
  await page.mouse.click(5, page.viewportSize().height - 5);
  await waitFor(page, () => document.querySelector('#coupon-view').hidden, null, 6000)
    .then(() => check(true, 'tapping outside closes a coupon'), () => check(false, 'tapping outside closes a coupon'));
  // Coupons can be opened again
  await tap(page, '.coupon-kiss', T);
  await waitFor(page, () => !document.querySelector('#coupon-view').hidden && document.querySelector('#cv-title').textContent === 'Kiss', null, 6000)
    .then(() => check(true, 'a coupon can be opened again'), () => check(false, 'a coupon can be opened again'));
  await tap(page, '#cv-close', T);
  await waitFor(page, () => document.querySelector('#coupon-view').hidden, null, 6000);

  /* ---------------- Scene 6: under the stars ---------------- */
  await waitFor(page, () => document.querySelector('#to-finale').classList.contains('is-shown'), null, 6000);
  await tap(page, '#to-finale', T);
  if (!reducedMotion) { await page.waitForTimeout(1800); await shot('06a-dusk'); }
  await waitFor(page, () => getComputedStyle(document.querySelector('#finale-step-1')).opacity === '1', null, 12000);
  check(norm(await page.textContent('#finale-step-1')) === 'In a world full of temporary things...', 'finale line 1');
  await shot('06b-night-line1');
  await waitFor(page, () => getComputedStyle(document.querySelector('#finale-step-2')).opacity === '1', null, 12000);
  check(norm(await page.textContent('#finale-step-2')) === 'I want to be someone who stays.', 'finale line 2');
  await waitFor(page, () => getComputedStyle(document.querySelector('#finale-line')).opacity === '1', null, 12000);
  const line = await page.evaluate(() => document.querySelector('#finale-line').innerText.trim());
  check(line === "No matter what happens,\nyou'll always have me.", 'finale line 3 (with its line break)');
  await waitFor(page, () => document.querySelector('#read-again').classList.contains('is-shown') && getComputedStyle(document.querySelector('#more-lambing')).opacity === '1', null, 25000);
  check((await page.textContent('#finale-love')).trim() === 'I love you, Cessy. ♡', '"I love you, Cessy. ♡"');
  check((await page.textContent('#finale-always')).trim() === 'Always have. Always will.', '"Always have. Always will."');
  check((await page.textContent('#read-again')).trim() === 'Read again 💌', '"Read again 💌" button');
  check(norm(await page.textContent('#more-lambing')) === 'More lambing ♡', '"More lambing ♡" button');
  check(await page.evaluate(() => document.body.classList.contains('is-night') && +getComputedStyle(document.querySelector('#night')).opacity > 0.95), 'the sky has turned to night');
  check(await page.evaluate(() => [...document.querySelectorAll('#constellation .c-star')].every((s) => +getComputedStyle(s).opacity > 0.9) && +getComputedStyle(document.querySelector('#constellation .c-fill')).opacity > 0.5), 'the stars have formed a glowing heart');
  check(await page.evaluate(() => window.__cessy.sky().night), 'stars and fireflies are out');
  const finaleFits = await page.evaluate(() => {
    const b = document.querySelector('#more-lambing').getBoundingClientRect();
    const s = document.querySelector('#scene-finale');
    return b.bottom <= s.clientHeight || s.scrollHeight > s.clientHeight;
  });
  check(finaleFits, 'finale content is reachable');
  await overflow('finale');
  await shot('06c-finale');

  /* More lambing → the gift box again, then back to the stars */
  await tap(page, '#more-lambing', T);
  await waitFor(page, () => document.querySelector('#scene-gift').classList.contains('is-active') && !document.querySelector('#scene-finale').classList.contains('is-active'), null, 6000);
  check(await page.evaluate(() => !window.__cessy.gift().open && !document.body.classList.contains('is-night')), '"More lambing" reopens a fresh gift box');
  await waitFor(page, () => getComputedStyle(document.querySelector('#gift-hint')).opacity === '1', null, 8000);
  await tap(page, '#gift-box', T);
  await waitFor(page, () => window.__cessy.gift().open, null, 6000)
    .then(() => check(true, 'the gift box opens again'), () => check(false, 'the gift box opens again'));
  await waitFor(page, () => document.querySelector('#to-finale').classList.contains('is-shown'), null, 6000);
  await tap(page, '#to-finale', T);
  await waitFor(page, () => document.querySelector('#read-again').classList.contains('is-shown'), null, 8000)
    .then(() => check(true, 'back under the stars quickly'), () => check(false, 'back under the stars quickly'));
  await page.waitForTimeout(1200);

  /* Replay */
  await tap(page, '#read-again', T);
  await waitFor(page, () => document.querySelector('#scene-intro').classList.contains('is-active') && !document.querySelector('#scene-finale').classList.contains('is-active'), null, 8000);
  await waitFor(page, () => getComputedStyle(document.querySelector('#open-surprise')).opacity === '1', null, 12000);
  const reset = await page.evaluate(() => ({
    night: document.body.classList.contains('is-night') || +getComputedStyle(document.querySelector('#night')).opacity > 0.01,
    notes: document.querySelectorAll('div.note').length,
    secrets: [...document.querySelectorAll('.secret')].some((s) => s.classList.contains('is-sparkling') || s.classList.contains('is-found')),
    meter: window.__cessy.meter().done || document.querySelector('#love-meter').classList.contains('is-measuring'),
    hug: window.__cessy.hug(),
    gift: window.__cessy.gift(),
    scenes: [...document.querySelectorAll('.scene.is-active')].map((s) => s.id),
    constellation: +getComputedStyle(document.querySelector('#constellation .c-fill')).opacity
  }));
  check(!reset.night && reset.notes === 0 && !reset.secrets && !reset.meter && reset.hug.p === 0 && reset.hug.count === 0
    && !reset.gift.open && !reset.gift.coupon && reset.scenes.join() === 'scene-intro' && reset.constellation === 0,
  'read again resets every surprise (' + JSON.stringify(reset) + ')');
  await tap(page, '#bear-btn', T);
  await page.waitForTimeout(300);
  check(await page.evaluate(() => document.querySelector('#bubble').getAttribute('data-line')) === BEAR_LINES[0], 'the bear starts over with its first line');
  await page.waitForTimeout(700);
  await tap(page, '#open-surprise', T);
  await waitFor(page, () => getComputedStyle(document.querySelector('#envelope-hint')).opacity === '1', null, 9000);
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
    try { await runFlow(browser, d, false); } catch (e) { failures.push(d.name + ': ' + (e && e.message || e)); console.error('   ✗ ' + (e && e.message || e)); }
  }
  if (!only || only === 'reduced') {
    try { await runFlow(browser, devices[0], true); } catch (e) { failures.push('reduced: ' + (e && e.message || e)); console.error('   ✗ ' + (e && e.message || e)); }
  }
  await browser.close();
} catch (e) {
  failures.push(String(e && e.stack || e));
  console.error(e);
} finally {
  server.kill();
}

console.log(failures.length ? `\n✗ ${failures.length} problem(s):\n - ${failures.join('\n - ')}` : `\n♡ Everything works. Screenshots: ${outDir}`);
process.exit(failures.length ? 1 : 0);
