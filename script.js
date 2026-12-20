/*!
 * For Cessy ♡ — the little love letter experience, Version 2.
 * Plain JavaScript, no dependencies. Animations use the Web Animations API,
 * particles use two <canvas> layers and the music is an original melody
 * played by a tiny Web Audio piano.
 *
 * Story: hello bear → envelope → the letter (with secret notes and a love
 * meter) → hold to hug → a little box of lambing → under the stars.
 */
(function () {
  'use strict';

  var Art = window.LoveArt;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var sleep = function (ms) { return new Promise(function (res) { setTimeout(res, ms); }); };
  var rand = function (a, b) { return a + Math.random() * (b - a); };
  var pick = function (list) { return list[Math.floor(Math.random() * list.length)]; };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var easeOut = function (t) { return 1 - Math.pow(1 - t, 3); };
  var easeInOut = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  function assign(a, b) { for (var k in b) a[k] = b[k]; return a; }

  /* ------------------------------------------------------------------ *
   * Motion preferences & easing
   * ------------------------------------------------------------------ */
  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduced = !!(motionQuery && motionQuery.matches);
  if (motionQuery) {
    var onMotionChange = function (e) { reduced = e.matches; };
    if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
    else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
  }

  var EASE_OUT = 'cubic-bezier(.22, 1, .36, 1)';
  var EASE_IN_OUT = 'cubic-bezier(.65, 0, .35, 1)';
  var EASE_IN = 'cubic-bezier(.55, .05, .7, .3)';
  var EASE_SEG = 'cubic-bezier(.45, 0, .4, 1)';
  var HAS_LINEAR = !!(window.CSS && CSS.supports && CSS.supports('animation-timing-function', 'linear(0, 1)'));

  /** A real damped spring, sampled into a CSS linear() easing. */
  function spring(stiffness, damping, fallback) {
    var dt = 1 / 120, x = 0, v = 0, t = 0, samples = [0];
    while (t < 3) {
      var a = -stiffness * (x - 1) - damping * v;
      v += a * dt; x += v * dt; t += dt;
      samples.push(x);
      if (t > 0.25 && Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.02) break;
    }
    var n = 56, pts = [];
    for (var i = 0; i <= n; i++) pts.push(samples[Math.round(i / n * (samples.length - 1))]);
    pts[n] = 1;
    return {
      duration: Math.round(t * 1000),
      easing: HAS_LINEAR ? 'linear(' + pts.map(function (p) { return +p.toFixed(4); }).join(', ') + ')' : (fallback || 'cubic-bezier(.34, 1.4, .64, 1)')
    };
  }
  var SPRING_POP = spring(170, 15);
  var SPRING_SOFT = spring(110, 17, 'cubic-bezier(.25, 1.15, .5, 1)');
  var SPRING_BOUNCY = spring(210, 11, 'cubic-bezier(.34, 1.7, .64, 1)');
  var SPRING_FLOAT = spring(60, 11, 'cubic-bezier(.3, 1.25, .5, 1)');
  var SPRING_SNAP = spring(320, 18, 'cubic-bezier(.34, 1.5, .64, 1)');

  /* Every animation and timer a run creates is tracked, so replay rewinds cleanly. */
  var tracked = [];
  var timers = [];
  function animate(el, keyframes, opts) {
    if (!el || !el.animate) return { finished: Promise.resolve(), cancel: function () {}, finish: function () {} };
    var o = { duration: 600, easing: EASE_OUT, fill: 'both' };
    for (var k in opts) o[k] = opts[k];
    var a = el.animate(keyframes, o);
    tracked.push(a);
    a.finished.catch(function () {});
    return a;
  }
  function done(a) { return a && a.finished ? a.finished.catch(function () {}) : Promise.resolve(); }
  function later(fn, ms) {
    var id = setTimeout(function () {
      var i = timers.indexOf(id);
      if (i >= 0) timers.splice(i, 1);
      fn();
    }, ms);
    timers.push(id);
    return id;
  }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  /** Runs fn(dt) every frame until it returns false or the story restarts. */
  function frames(fn) {
    var my = run, last = performance.now();
    return new Promise(function (res) {
      function tick(now) {
        if (my !== run) return res(false);
        var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        if (fn(dt, now) === false) return res(true);
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  /** Soft fade + rise used for most text reveals. */
  function rise(el, opts) {
    opts = opts || {};
    var y = reduced ? 0 : (opts.y == null ? 14 : opts.y);
    return animate(el, [
      { opacity: 0, transform: 'translateY(' + y + 'px)' },
      { opacity: 1, transform: 'none' }
    ], { duration: reduced ? 500 : (opts.duration || 1000), delay: opts.delay || 0, easing: EASE_OUT });
  }
  function fadeOut(el, opts) {
    opts = opts || {};
    return animate(el, [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: reduced ? 'none' : 'translateY(' + (opts.y == null ? -8 : opts.y) + 'px)' }
    ], { duration: opts.duration || 600, delay: opts.delay || 0, easing: EASE_IN_OUT });
  }

  /** A handwriting-like wipe: the text is "written" from left to right. */
  function write(el, opts) {
    opts = opts || {};
    if (reduced) return animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: opts.delay || 0 });
    return animate(el, [
      { opacity: 0, clipPath: 'inset(-30% 100% -40% -8%)', transform: 'translateY(4px)', offset: 0 },
      { opacity: 1, offset: 0.22 },
      { opacity: 1, clipPath: 'inset(-30% -8% -40% -8%)', transform: 'none', offset: 1 }
    ], { duration: opts.duration || 1400, delay: opts.delay || 0, easing: 'cubic-bezier(.35, .1, .3, 1)' });
  }

  function pop(el, opts) {
    opts = opts || {};
    var sp = opts.spring || SPRING_POP;
    if (reduced) return animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: opts.delay || 0 });
    return animate(el, [
      { opacity: 0, transform: opts.from || 'translateY(16px) scale(.86)' },
      { opacity: 1, transform: 'none' }
    ], { duration: sp.duration, easing: sp.easing, delay: opts.delay || 0 });
  }

  /** Gentle squish on press, springy release. */
  function bindPress(el, depth) {
    var down = null, s = depth || 0.93;
    function press() {
      if (reduced || !el.animate) return;
      if (down) down.cancel();
      down = el.animate([{ transform: 'scale(1)' }, { transform: 'scale(' + s + ')' }], { duration: 140, easing: EASE_OUT, fill: 'forwards' });
    }
    function release() {
      if (!down) return;
      var d = down; down = null;
      el.animate([{ transform: 'scale(' + s + ')' }, { transform: 'scale(1)' }], { duration: SPRING_BOUNCY.duration, easing: SPRING_BOUNCY.easing });
      d.cancel();
    }
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
  }

  function centerOf(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  /* ------------------------------------------------------------------ *
   * Sky: soft hearts, sparkles, glows and petals — and stars at night
   * ------------------------------------------------------------------ */
  var sky = (function () {
    var back = $('#sky-back'), front = $('#sky-front');
    var bctx = back.getContext('2d'), fctx = front.getContext('2d');
    var W = 0, H = 0, DPR = 1, area = 1;
    var ambient = [], effects = [];
    var TYPES = ['glow', 'sparkle', 'heart', 'petal', 'star', 'firefly'];
    var SPAWN_GAP = { glow: 0.55, sparkle: 0.28, heart: 0.55, petal: 0.55, star: 0.05, firefly: 0.4 };
    var target = {}, lastSpawn = {};
    TYPES.forEach(function (t) { target[t] = 0; lastSpawn[t] = 0; });
    var running = false, last = 0, frontDirty = false, clock = 0;
    var night = false, nextMeteor = 0;

    var HEART_COLORS = ['#f48fb1', '#f7b6c8', '#ef7f9f', '#fbc8d6', '#e9668f', '#ffb7a8'];
    var PETAL_COLORS = ['#f9c6d3', '#f7b0c4', '#fde0e7', '#ffd3c2'];

    function sprite(size, draw) {
      var c = document.createElement('canvas');
      c.width = c.height = size;
      draw(c.getContext('2d'), size);
      return c;
    }
    function heartSprite(color) {
      return sprite(72, function (g, s) {
        var p = new Path2D(Art.heartPath(s / 2, s / 2 + 1, s * 0.84));
        var grad = g.createLinearGradient(0, 0, s, s);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.18, color);
        grad.addColorStop(1, color);
        g.fillStyle = grad;
        g.fill(p);
        g.fillStyle = 'rgba(255,255,255,.55)';
        g.beginPath();
        g.ellipse(s * 0.33, s * 0.32, s * 0.08, s * 0.05, -0.6, 0, Math.PI * 2);
        g.fill();
      });
    }
    function petalSprite(color) {
      return sprite(56, function (g, s) {
        g.translate(s / 2, s / 2);
        var grad = g.createLinearGradient(0, -20, 0, 22);
        grad.addColorStop(0, '#fff5f7');
        grad.addColorStop(1, color);
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(-3, -20);
        g.quadraticCurveTo(0, -15, 3, -20);
        g.bezierCurveTo(16, -15, 15, 9, 0, 22);
        g.bezierCurveTo(-15, 9, -16, -15, -3, -20);
        g.fill();
        g.strokeStyle = 'rgba(233,130,160,.35)';
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, -12); g.quadraticCurveTo(1.5, 4, 0, 16); g.stroke();
      });
    }
    function sparkleSprite(color) {
      return sprite(56, function (g, s) {
        var glow = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        glow.addColorStop(0, 'rgba(255,255,255,.9)');
        glow.addColorStop(0.35, 'rgba(255,214,226,.35)');
        glow.addColorStop(1, 'rgba(255,214,226,0)');
        g.fillStyle = glow;
        g.fillRect(0, 0, s, s);
        g.fillStyle = color;
        g.fill(new Path2D(Art.sparklePath(s / 2, s / 2, s * 0.62)));
      });
    }
    function glowSprite(color) {
      return sprite(96, function (g, s) {
        var grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, s, s);
      });
    }
    function dotSprite(core, halo) {
      return sprite(40, function (g, s) {
        var grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        grad.addColorStop(0, core);
        grad.addColorStop(0.18, core);
        grad.addColorStop(0.4, halo);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, s, s);
      });
    }

    var S = {
      heart: HEART_COLORS.map(heartSprite),
      petal: PETAL_COLORS.map(petalSprite),
      sparkle: [sparkleSprite('#ffffff'), sparkleSprite('#ffe7a8'), sparkleSprite('#ffd0de')],
      glow: [glowSprite('rgba(255,182,204,.9)'), glowSprite('rgba(255,214,190,.9)'), glowSprite('rgba(255,255,255,.95)')],
      star: [dotSprite('#ffffff', 'rgba(220,210,255,.35)'), dotSprite('#fff4dc', 'rgba(255,230,200,.3)'), dotSprite('#f3e6ff', 'rgba(230,200,255,.35)'), sparkleSprite('#ffffff')],
      firefly: [dotSprite('#fffbd0', 'rgba(255,236,140,.55)'), dotSprite('#f4ffd6', 'rgba(220,255,160,.5)')]
    };

    function resize() {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = back.clientWidth || window.innerWidth;
      H = back.clientHeight || window.innerHeight;
      area = clamp((W * H) / (390 * 844), 0.7, 1.6);
      [back, front].forEach(function (c) {
        c.width = Math.round(W * DPR);
        c.height = Math.round(H * DPR);
      });
    }

    /* ---------- ambient ---------- */
    function spawnAmbient(type) {
      var slow = reduced ? 0.3 : 1;
      var p = { type: type, age: 0, rot: 0, vr: 0, phase: rand(0, Math.PI * 2) };
      if (type === 'glow') {
        p.sprite = pick(S.glow); p.size = rand(50, 130); p.x = rand(0, W); p.y = rand(0, H);
        p.vx = rand(-6, 6) * slow; p.vy = rand(-6, 4) * slow; p.max = rand(0.18, 0.38);
        p.life = rand(9, 15); p.fade = 2.5;
      } else if (type === 'sparkle') {
        p.sprite = pick(S.sparkle); p.size = rand(9, 18); p.x = rand(0, W); p.y = rand(0, H);
        p.vx = rand(-3, 3) * slow; p.vy = rand(-4, 1) * slow; p.max = rand(0.55, 0.95);
        p.life = rand(3, 6.5); p.fade = 1.1; p.twinkle = rand(1.5, 3.2);
      } else if (type === 'heart') {
        p.sprite = pick(S.heart); p.size = rand(9, 18); p.x = rand(0, W); p.y = rand(H * 0.15, H * 1.02);
        p.vx = 0; p.vy = -rand(9, 22) * slow; p.max = rand(0.32, 0.62);
        p.life = rand(9, 15); p.fade = 1.8; p.amp = rand(8, 20) * slow; p.freq = rand(0.25, 0.55);
        p.rot = rand(-0.3, 0.3);
      } else if (type === 'star') {
        var sp = Math.random() < 0.16;
        p.sprite = sp ? S.star[3] : pick(S.star.slice(0, 3));
        p.size = sp ? rand(8, 13) : rand(4, 9); p.x = rand(0, W); p.y = rand(0, H * 0.74);
        p.vx = 0; p.vy = 0; p.max = rand(0.45, 1);
        p.life = rand(7, 16); p.fade = 1.8; p.twinkle = rand(0.5, 1.8);
      } else if (type === 'firefly') {
        p.sprite = pick(S.firefly); p.size = rand(9, 17); p.x = rand(0, W); p.y = rand(H * 0.5, H * 0.97);
        p.vx = rand(-9, 9) * slow; p.vy = rand(-7, 3) * slow; p.max = rand(0.55, 0.95);
        p.life = rand(6, 11); p.fade = 1.6; p.twinkle = rand(0.8, 1.6); p.amp = rand(8, 18) * slow; p.freq = rand(0.12, 0.3);
      } else {
        p.sprite = pick(S.petal); p.size = rand(11, 18); p.x = rand(0, W); p.y = rand(-20, H * 0.6);
        p.vx = rand(4, 14) * slow; p.vy = rand(12, 26) * slow; p.max = rand(0.5, 0.8);
        p.life = rand(10, 16); p.fade = 1.8; p.amp = rand(14, 32) * slow; p.freq = rand(0.2, 0.45);
        p.rot = rand(0, Math.PI * 2); p.vr = rand(-0.8, 0.8) * slow;
      }
      ambient.push(p);
    }

    var MOODS = {
      intro:    { glow: 5, sparkle: 11, heart: 8 },
      envelope: { glow: 5, sparkle: 11, heart: 9, petal: 3 },
      letter:   { glow: 4, sparkle: 7,  heart: 4, petal: 4 },
      hug:      { glow: 6, sparkle: 9,  heart: 9, petal: 2 },
      gift:     { glow: 5, sparkle: 12, heart: 6, petal: 3 },
      night:    { star: 46, firefly: 9 }
    };
    function setMood(name) {
      var m = MOODS[name] || MOODS.intro;
      var f = reduced ? 0.4 : area;
      TYPES.forEach(function (k) { target[k] = Math.round((m[k] || 0) * (k === 'star' ? Math.max(f, 0.8) : f)); });
      night = name === 'night';
      nextMeteor = clock + rand(2.5, 4);
      // Anything that doesn't belong to the new mood fades away gently.
      ambient.forEach(function (p) {
        if (!target[p.type]) p.life = Math.min(p.life, p.age + Math.min(p.fade, 1.6));
      });
    }

    /* ---------- effects ---------- */
    function burst(x, y, opts) {
      opts = opts || {};
      var count = Math.round((opts.count || 16) * (reduced ? 0.35 : 1));
      for (var i = 0; i < count; i++) {
        var ang = rand(0, Math.PI * 2);
        var spd = reduced ? rand(10, 30) : rand(opts.minSpeed || 90, opts.speed || 260);
        var isSparkle = Math.random() < (opts.sparkles == null ? 0.3 : opts.sparkles);
        effects.push({
          kind: 'burst',
          sprite: isSparkle ? pick(S.sparkle) : pick(S.heart),
          x: x + rand(-6, 6), y: y + rand(-6, 6),
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - (opts.lift || 60),
          drag: 3.2, gravity: opts.gravity == null ? -30 : opts.gravity,
          size: isSparkle ? rand(10, 18) : rand(opts.minSize || 10, opts.maxSize || 22),
          rot: rand(-0.4, 0.4), vr: rand(-1.5, 1.5),
          age: -rand(0, 0.08), life: rand(0.9, 1.6), max: 1
        });
      }
      wake();
    }

    function confetti(opts) {
      opts = opts || {};
      var count = Math.round((opts.count || 64) * (reduced ? 0.2 : Math.min(area, 1.3)));
      for (var i = 0; i < count; i++) {
        var petal = Math.random() < 0.3;
        effects.push({
          kind: 'fall',
          sprite: petal ? pick(S.petal) : pick(S.heart),
          x: rand(-10, W + 10), y: rand(-60, -20),
          vx: rand(-25, 25), vy: reduced ? rand(30, 50) : rand(85, 165),
          amp: rand(15, 40), freq: rand(0.8, 1.8), phase: rand(0, 6.28),
          size: petal ? rand(12, 18) : rand(11, 24),
          rot: rand(-0.6, 0.6), vr: rand(-2, 2),
          age: -rand(0, reduced ? 1.5 : 1.4), life: 9, max: 1
        });
      }
      wake();
    }

    /** Petals and hearts drifting out of a rectangle, softly. */
    function scatter(rect, opts) {
      opts = opts || {};
      var count = Math.round((opts.count || 26) * (reduced ? 0.3 : 1));
      for (var i = 0; i < count; i++) {
        var side = Math.random();
        var x, y;
        if (side < 0.5) { x = rect.left + rand(0, rect.width); y = rect.top + rand(-10, 40); }
        else { x = Math.random() < 0.5 ? rect.left + rand(-10, 20) : rect.right - rand(-10, 20); y = rect.top + rand(0, Math.min(rect.height, H * 0.7)); }
        var cx = rect.left + rect.width / 2;
        var dir = x < cx ? -1 : 1;
        var petal = Math.random() < 0.55;
        effects.push({
          kind: 'drift',
          sprite: petal ? pick(S.petal) : pick(S.heart),
          x: x, y: y,
          vx: dir * rand(30, 120) * (reduced ? 0.2 : 1), vy: rand(-90, -20) * (reduced ? 0.2 : 1),
          drag: 1.1, gravity: 26,
          amp: rand(6, 16), freq: rand(0.6, 1.2), phase: rand(0, 6.28),
          size: petal ? rand(12, 19) : rand(9, 17),
          rot: rand(0, 6.28), vr: rand(-1.4, 1.4),
          age: -rand(0, 0.5), life: rand(2.6, 4.2), max: rand(0.75, 1)
        });
      }
      wake();
    }

    /** Glowing hearts that float slowly upward from a point. */
    function floatUp(x, y, opts) {
      opts = opts || {};
      var count = Math.max(1, Math.round((opts.count || 1) * (reduced ? 0.5 : 1)));
      for (var i = 0; i < count; i++) {
        effects.push({
          kind: 'rise', glow: true,
          sprite: pick(S.heart),
          x: x + rand(-(opts.spread || 30), opts.spread || 30), y: y + rand(-8, 8),
          vx: rand(-12, 12) + (opts.vx || 0), vy: -rand(opts.minRise || 45, opts.maxRise || 85) * (reduced ? 0.4 : 1),
          drag: 0.4, gravity: -6,
          amp: rand(6, 14), freq: rand(0.4, 0.8), phase: rand(0, 6.28),
          size: rand(opts.minSize || 10, opts.maxSize || 18),
          rot: rand(-0.3, 0.3), vr: rand(-0.4, 0.4),
          age: -rand(0, opts.stagger || 0.1), life: rand(1.8, 2.8), max: rand(0.75, 1)
        });
      }
      wake();
    }

    /** Little sparkles that twinkle in place, e.g. around the envelope. */
    function twinkle(points, opts) {
      opts = opts || {};
      points.forEach(function (pt, i) {
        effects.push({
          kind: 'twinkle', sprite: pick(S.sparkle),
          x: pt.x, y: pt.y, vx: 0, vy: 0,
          size: rand(opts.minSize || 12, opts.maxSize || 22),
          rot: rand(0, 1), vr: rand(1, 2.4),
          age: -(i * (opts.stagger || 0.05)) - rand(0, 0.08), life: rand(0.8, 1.2), max: 1
        });
      });
      wake();
    }

    function clearEffects() { effects.length = 0; frontDirty = true; }

    /* ---------- loop ---------- */
    function draw(ctx, p, x, y, alpha) {
      if (alpha <= 0.003) return;
      var s = p.size / p.sprite.width;
      var c = Math.cos(p.rot) * s * DPR, sn = Math.sin(p.rot) * s * DPR;
      ctx.globalAlpha = alpha;
      ctx.setTransform(c, sn, -sn, c, x * DPR, y * DPR);
      ctx.drawImage(p.sprite, -p.sprite.width / 2, -p.sprite.height / 2);
    }

    function drawMeteor(ctx, m) {
      var t = m.age / m.life;
      var a = Math.sin(Math.PI * clamp(t, 0, 1));
      if (a <= 0.01) return;
      var tail = 0.16;
      var x2 = m.x - m.vx * tail, y2 = m.y - m.vy * tail;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = a;
      var g = ctx.createLinearGradient(m.x * DPR, m.y * DPR, x2 * DPR, y2 * DPR);
      g.addColorStop(0, 'rgba(255,255,255,.95)');
      g.addColorStop(0.3, 'rgba(255,220,250,.45)');
      g.addColorStop(1, 'rgba(255,220,250,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.8 * DPR;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(m.x * DPR, m.y * DPR);
      ctx.lineTo(x2 * DPR, y2 * DPR);
      ctx.stroke();
      draw(ctx, { sprite: S.star[0], size: 9, rot: 0 }, m.x, m.y, a);
    }

    function frame(now) {
      if (!running) return;
      var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      clock += dt;

      // spawn ambient gradually
      var counts = {};
      TYPES.forEach(function (t) { counts[t] = 0; });
      for (var i = 0; i < ambient.length; i++) if (ambient[i].type !== 'meteor') counts[ambient[i].type]++;
      for (var ti = 0; ti < TYPES.length; ti++) {
        var t = TYPES[ti];
        if (counts[t] < target[t] && clock - lastSpawn[t] > SPAWN_GAP[t]) {
          spawnAmbient(t);
          lastSpawn[t] = clock;
        }
      }
      if (night && !reduced && clock > nextMeteor && !document.hidden) {
        var spd = rand(480, 640);
        ambient.push({ type: 'meteor', age: 0, life: rand(0.8, 1.1), x: rand(W * 0.35, W * 1.05), y: rand(H * 0.02, H * 0.3), vx: -spd, vy: spd * rand(0.32, 0.5) });
        nextMeteor = clock + rand(4.5, 9);
      }

      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.clearRect(0, 0, back.width, back.height);
      for (var j = ambient.length - 1; j >= 0; j--) {
        var p = ambient[j];
        p.age += dt;
        if (p.type === 'meteor') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.age >= p.life) { ambient.splice(j, 1); continue; }
          drawMeteor(bctx, p);
          continue;
        }
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        var a = p.max * Math.min(1, p.age / p.fade, (p.life - p.age) / p.fade);
        if (p.type === 'sparkle') a *= 0.55 + 0.45 * Math.sin(p.phase + p.age * p.twinkle * 2);
        else if (p.type === 'star') a *= 0.6 + 0.4 * Math.sin(p.phase + p.age * p.twinkle * 2);
        else if (p.type === 'firefly') a *= 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(p.phase + p.age * p.twinkle * 2), 2);
        var dx = p.amp ? Math.sin(p.phase + p.age * p.freq * 6.28) * p.amp : 0;
        if (p.age >= p.life || p.y < -40 || p.y > H + 40) { ambient.splice(j, 1); continue; }
        draw(bctx, p, p.x + dx, p.y, a);
      }

      if (effects.length || frontDirty) {
        fctx.setTransform(1, 0, 0, 1, 0, 0);
        fctx.clearRect(0, 0, front.width, front.height);
        frontDirty = effects.length > 0;
        for (var k = effects.length - 1; k >= 0; k--) {
          var e = effects[k];
          e.age += dt;
          if (e.age < 0) continue;
          var ea = e.max, sc = 1, ox = 0;
          if (e.kind === 'fall') {
            e.y += e.vy * dt; e.x += e.vx * dt; e.rot += e.vr * dt;
            ox = Math.sin(e.phase + e.age * e.freq * 3) * e.amp;
            ea = Math.min(1, e.age / 0.3) * (e.y > H * 0.82 ? clamp((H + 30 - e.y) / (H * 0.18 + 30), 0, 1) : 1);
            if (e.y > H + 40) { effects.splice(k, 1); continue; }
          } else if (e.kind === 'twinkle') {
            var tt = e.age / e.life;
            if (tt >= 1) { effects.splice(k, 1); continue; }
            e.rot += e.vr * dt;
            sc = Math.sin(Math.PI * tt);
            ea = Math.min(1, sc * 1.6);
          } else {
            var damp = Math.exp(-e.drag * dt);
            e.vx *= damp; e.vy = e.vy * damp + e.gravity * dt;
            e.x += e.vx * dt; e.y += e.vy * dt; e.rot += e.vr * dt;
            if (e.amp) ox = Math.sin(e.phase + e.age * e.freq * 6.28) * e.amp;
            var lt = e.age / e.life;
            if (lt >= 1) { effects.splice(k, 1); continue; }
            ea = e.max * (lt < 0.55 ? 1 : 1 - (lt - 0.55) / 0.45);
            if (e.kind === 'burst') {
              var q = Math.min(1, e.age / 0.2);
              sc = 0.4 + 0.6 * (1 + 2.2 * Math.pow(q - 1, 3) + 1.2 * Math.pow(q - 1, 2));
            } else {
              ea *= Math.min(1, e.age / 0.35);
            }
          }
          var size = e.size;
          if (e.glow) {
            var gsz = e.size;
            e.size = gsz * 2.6; var spr = e.sprite; e.sprite = S.glow[0];
            draw(fctx, e, e.x + ox, e.y, ea * 0.45);
            e.sprite = spr; e.size = gsz;
          }
          e.size = size * sc;
          draw(fctx, e, e.x + ox, e.y, ea);
          e.size = size;
        }
      }
      requestAnimationFrame(frame);
    }

    function wake() {
      if (!running) return;
      frontDirty = true;
    }

    function start() {
      if (running) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }

    resize();
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 120);
    });

    return {
      start: start, setMood: setMood, burst: burst, confetti: confetti, scatter: scatter,
      floatUp: floatUp, twinkle: twinkle, clearEffects: clearEffects,
      _debug: function () { return { ambient: ambient.length, effects: effects.length, night: night }; }
    };
  })();

  /* ------------------------------------------------------------------ *
   * Music: an original, gentle piano melody played with Web Audio.
   * Little sound effects play only while the music is on.
   * ------------------------------------------------------------------ */
  var music = (function () {
    var ctx = null, master = null, dry = null, verbIn = null, noiseBuf = null;
    var timer = null, nextTime = 0, step = 0;
    var playing = false, userMuted = false, suspendTimer = null;
    var VOLUME = 0.6;
    var BEAT = 60 / 68;
    var CHORDS = { C: [48, 'M'], G: [43, 'M'], Am: [45, 'm'], F: [41, 'M'] };
    // [chord, [[beat, midi, beats], ...]] — 16 bars, about 56 seconds, then it loops.
    var SONG = [
      ['C',  [[0, 76, 1.5], [1.5, 74, 0.5], [2, 72, 1], [3, 67, 1]]],
      ['G',  [[0, 71, 1.5], [1.5, 72, 0.5], [2, 74, 2]]],
      ['Am', [[0, 72, 1.5], [1.5, 71, 0.5], [2, 69, 1], [3, 76, 1]]],
      ['F',  [[0, 77, 1], [1, 76, 1], [2, 72, 2]]],
      ['C',  [[0, 76, 1.5], [1.5, 79, 0.5], [2, 79, 1], [3, 76, 1]]],
      ['G',  [[0, 74, 1.5], [1.5, 71, 0.5], [2, 74, 2]]],
      ['F',  [[0, 69, 1], [1, 72, 1], [2, 77, 1], [3, 76, 1]]],
      ['G',  [[0, 74, 3], [3, 71, 1]]],
      ['Am', [[0, 72, 1], [1, 76, 1], [2, 81, 2]]],
      ['F',  [[0, 79, 1], [1, 77, 1], [2, 76, 2]]],
      ['C',  [[0, 76, 1], [1, 74, 1], [2, 72, 1], [3, 76, 1]]],
      ['G',  [[0, 74, 4]]],
      ['Am', [[0, 72, 1.5], [1.5, 74, 0.5], [2, 76, 1], [3, 72, 1]]],
      ['F',  [[0, 77, 1.5], [1.5, 76, 0.5], [2, 74, 1], [3, 72, 1]]],
      ['G',  [[0, 71, 1], [1, 72, 1], [2, 74, 2]]],
      ['C',  [[0, 72, 3], [2, 84, 1.5]]]
    ];
    var ARP = { M: [0, 7, 12, 16, 19, 16, 12, 7], m: [0, 7, 12, 15, 19, 15, 12, 7] };

    function impulse(seconds, decay) {
      var rate = ctx.sampleRate, len = Math.floor(rate * seconds);
      var buf = ctx.createBuffer(2, len, rate);
      for (var ch = 0; ch < 2; ch++) {
        var d = buf.getChannelData(ch);
        for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
      return buf;
    }

    function ensure() {
      if (ctx) return true;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { ctx = new AC(); } catch (e) { return false; }
      master = ctx.createGain();
      master.gain.value = 0;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 20; comp.ratio.value = 3;
      comp.attack.value = 0.01; comp.release.value = 0.3;
      master.connect(comp); comp.connect(ctx.destination);
      dry = ctx.createGain(); dry.gain.value = 0.78; dry.connect(master);
      var verb = ctx.createConvolver(); verb.buffer = impulse(3, 2.4);
      verbIn = ctx.createGain(); verbIn.gain.value = 0.34;
      var wet = ctx.createGain(); wet.gain.value = 0.9;
      verbIn.connect(verb); verb.connect(wet); wet.connect(master);
      // iOS: playing a tiny silent buffer inside the tap unlocks audio output.
      try {
        var s = ctx.createBufferSource();
        s.buffer = ctx.createBuffer(1, 1, 22050);
        s.connect(ctx.destination); s.start(0);
      } catch (e) { /* not needed elsewhere */ }
      return true;
    }

    function note(midi, t, beats, vel) {
      var f = 440 * Math.pow(2, (midi - 69) / 12);
      var dur = beats * BEAT;
      var end = t + dur + 1.6;
      var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), o3 = ctx.createOscillator();
      o1.type = 'triangle'; o1.frequency.value = f;
      o2.type = 'sine'; o2.frequency.value = f * 2; o2.detune.value = 4;
      o3.type = 'sine'; o3.frequency.value = f; o3.detune.value = -6;
      var g2 = ctx.createGain(); g2.gain.value = 0.16;
      var g3 = ctx.createGain(); g3.gain.value = 0.55;
      var filt = ctx.createBiquadFilter();
      filt.type = 'lowpass'; filt.Q.value = 0.5;
      filt.frequency.setValueAtTime(Math.min(f * 7, 6500), t);
      filt.frequency.exponentialRampToValueAtTime(Math.max(f * 1.5, 280), t + dur + 0.8);
      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel, t + 0.012);
      env.gain.exponentialRampToValueAtTime(vel * 0.45, t + 0.32);
      env.gain.exponentialRampToValueAtTime(vel * 0.16, t + Math.max(0.4, dur));
      env.gain.exponentialRampToValueAtTime(0.0001, end);
      o1.connect(filt); o2.connect(g2); g2.connect(filt); o3.connect(g3); g3.connect(filt);
      filt.connect(env); env.connect(dry); env.connect(verbIn);
      [o1, o2, o3].forEach(function (o) { o.start(t); o.stop(end + 0.05); });
      o1.onended = function () { try { env.disconnect(); filt.disconnect(); } catch (e) {} };
    }

    function scheduleStep(s, t) {
      var bar = Math.floor(s / 8) % SONG.length;
      var eighth = s % 8;
      var entry = SONG[bar];
      var chord = CHORDS[entry[0]];
      var last = bar === SONG.length - 1;
      if (!last || eighth % 2 === 0) {
        var vel = eighth === 0 ? 0.17 : 0.12;
        note(chord[0] + ARP[chord[1]][eighth], t, last ? 2.5 : 1.4, vel);
      }
      entry[1].forEach(function (m) {
        if (Math.round(m[0] * 2) === eighth) note(m[1], t + rand(0, 0.012), m[2], m[1] > 82 ? 0.16 : 0.3);
      });
    }

    function scheduler() {
      while (nextTime < ctx.currentTime + 0.3) {
        scheduleStep(step, nextTime);
        nextTime += BEAT / 2;
        step++;
      }
    }

    function startClock() {
      if (timer) return;
      nextTime = Math.max(nextTime, ctx.currentTime + 0.08);
      timer = setInterval(scheduler, 80);
      scheduler();
    }
    function stopClock() { clearInterval(timer); timer = null; }

    function play() {
      if (!ensure()) return;
      clearTimeout(suspendTimer);
      playing = true;
      var r = ctx.resume && ctx.resume();
      if (r && r.catch) r.catch(function () {});
      startClock();
      var now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(VOLUME, now + 2.4);
      updateButton();
    }

    function pause() {
      playing = false;
      updateButton();
      if (!ctx) return;
      var now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0, now + 0.6);
      clearTimeout(suspendTimer);
      suspendTimer = setTimeout(function () {
        if (playing) return;
        stopClock();
        if (ctx.suspend) ctx.suspend().catch(function () {});
      }, 700);
    }

    function chime() {
      if (!playing || !ctx) return;
      var t = ctx.currentTime + 0.02;
      note(88, t, 0.5, 0.09);
      note(95, t + 0.09, 0.8, 0.07);
    }

    /* ---------- tiny sound effects (only while the music is on) ---------- */
    function voice(type, f0, f1, t, dur, vel, glide, wet) {
      var o = ctx.createOscillator(), env = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + (glide || dur * 0.5));
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(env); env.connect(dry);
      if (wet !== false) env.connect(verbIn);
      o.start(t); o.stop(t + dur + 0.05);
      o.onended = function () { try { env.disconnect(); } catch (e) {} };
    }
    function noise(t, dur, vel, type, f0, f1, q) {
      if (!noiseBuf) {
        noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      var src = ctx.createBufferSource(); src.buffer = noiseBuf;
      var f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.Q.value = q || 0.8;
      f.frequency.setValueAtTime(f0, t);
      if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel, t + dur * 0.25);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(env); env.connect(dry);
      src.start(t, rand(0, 0.2)); src.stop(t + dur + 0.05);
      src.onended = function () { try { env.disconnect(); f.disconnect(); } catch (e) {} };
    }
    var sfx = {
      pop: function () {
        if (!playing || !ctx) return;
        var t = ctx.currentTime + 0.01;
        voice('sine', 640, 1020, t, 0.2, 0.08, 0.07);
        voice('triangle', 1280, 1520, t + 0.02, 0.14, 0.025, 0.05);
      },
      kiss: function () {
        if (!playing || !ctx) return;
        var t = ctx.currentTime + 0.01;
        voice('sine', 380, 1000, t, 0.24, 0.085, 0.12);
        voice('sine', 980, 620, t + 0.13, 0.22, 0.05, 0.12);
      },
      heartbeat: function () {
        if (!playing || !ctx) return;
        var t = ctx.currentTime + 0.01;
        voice('sine', 70, 46, t, 0.22, 0.32, 0.18, false);
        voice('sine', 64, 44, t + 0.2, 0.2, 0.22, 0.16, false);
      },
      rustle: function () {
        if (!playing || !ctx) return;
        noise(ctx.currentTime + 0.01, 0.22, 0.05, 'bandpass', 2600, 1800, 0.9);
      },
      whoosh: function () {
        if (!playing || !ctx) return;
        noise(ctx.currentTime + 0.01, 0.55, 0.06, 'lowpass', 400, 2600, 0.7);
      },
      tick: function (i) {
        if (!playing || !ctx) return;
        var f = 523.25 * Math.pow(2, (i || 0) / 12);
        voice('triangle', f, f, ctx.currentTime + 0.01, 0.16, 0.06);
      },
      chime: chime,
      sparkle: function () {
        if (!playing || !ctx) return;
        var t = ctx.currentTime + 0.02;
        [96, 100, 103, 108].forEach(function (m, i) { note(m, t + i * 0.07, 0.4, 0.045); });
      }
    };

    var btn = $('#music-toggle');
    function updateButton() {
      btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      btn.setAttribute('aria-label', playing ? 'Pause the music' : 'Play soft music');
    }
    btn.addEventListener('click', function () {
      if (playing) { userMuted = true; pause(); }
      else { userMuted = false; play(); }
    });
    bindPress(btn);

    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) {
        stopClock();
        if (ctx.suspend) ctx.suspend().catch(function () {});
      } else if (playing) {
        var r = ctx.resume();
        if (r && r.then) r.then(startClock, function () {}); else startClock();
      }
    });

    return {
      autoStart: function () { if (!userMuted && !playing) play(); },
      chime: chime,
      sfx: sfx,
      isPlaying: function () { return playing; },
      _state: function () { return ctx ? ctx.state : 'none'; }
    };
  })();
  var sfx = music.sfx;

  /* ------------------------------------------------------------------ *
   * Elements
   * ------------------------------------------------------------------ */
  var scenes = {
    intro: $('#scene-intro'),
    envelope: $('#scene-envelope'),
    letter: $('#scene-letter'),
    hug: $('#scene-hug'),
    gift: $('#scene-gift'),
    finale: $('#scene-finale')
  };
  var el = {
    introBear: $('#intro-bear'),
    bearBtn: $('#bear-btn'),
    bearShadow: $('.bear-shadow'),
    tapHint: $('#tap-hint'),
    bubble: $('#bubble'),
    bubbleText: $('#bubble-text'),
    introTitle: $('#intro-title'),
    introSub: $('#intro-sub'),
    openBtn: $('#open-surprise'),
    envCaption: $('#envelope-caption'),
    envelope: $('#envelope'),
    envFloat: $('#env-float'),
    envLetter: $('#env-letter'),
    envFlap: $('#env-flap'),
    envSeal: $('#env-seal'),
    envShadow: $('#env-shadow'),
    envHint: $('#envelope-hint'),
    skipHint: $('#skip-hint'),
    letterWrap: $('.letter-wrap'),
    card: $('#card'),
    greeting: $('#greeting'),
    body: $('#letter-body'),
    cardBears: $('.card-bears'),
    washi: $('.washi'),
    flowers: $$('.card-flowers'),
    doodles: $$('.doodle'),
    secrets: $$('.secret'),
    secretHint: $('#secret-hint'),
    meter: $('#love-meter'),
    lmStart: $('#lm-start'),
    lmHeart: $('#lm-heart'),
    lmArt: $('.lm-heart-art'),
    lmPct: $('#lm-pct'),
    lmLabel: $('#lm-label'),
    lmFinal1: $('#lm-final-1'),
    lmFinal2: $('#lm-final-2'),
    lmSkip: $('#lm-skip'),
    oneMore: $('#one-more'),
    hugStage: $('#hug-stage'),
    hugHeart: $('#hug-heart'),
    hugInstruction: $('#hug-instruction'),
    hugMsg1: $('#hug-msg-1'),
    hugPair: $('#hug-msg-pair'),
    hugMsg2: $('#hug-msg-2'),
    hugMsg3: $('#hug-msg-3'),
    hugTap: $('#hug-tap'),
    toGift: $('#to-gift'),
    warm: $('#warm-glow'),
    giftCaption: $('#gift-caption'),
    giftBox: $('#gift-box'),
    giftHint: $('#gift-hint'),
    coupons: $('#coupons'),
    couponBtns: $$('.coupon'),
    toFinale: $('#to-finale'),
    cv: $('#coupon-view'),
    cvCard: $('#cv-card'),
    cvKicker: $('#cv-kicker'),
    cvTitle: $('#cv-title'),
    cvArt: $('#cv-art'),
    cvText: $('#cv-text'),
    cvClose: $('#cv-close'),
    dusk: $('#dusk'),
    night: $('#night'),
    constellation: $('#constellation'),
    finaleStep1: $('#finale-step-1'),
    finaleStep2: $('#finale-step-2'),
    finaleLine: $('#finale-line'),
    finaleLove: $('#finale-love'),
    finaleAlways: $('#finale-always'),
    skyBears: $('#sky-bears'),
    finaleGround: $('.finale-ground'),
    readAgain: $('#read-again'),
    moreLambing: $('#more-lambing')
  };

  // Everything revealed by script starts hidden.
  [el.introBear, el.introTitle, el.introSub, el.openBtn, el.tapHint, el.envCaption, el.envelope, el.envHint,
    el.cardBears, el.washi, el.meter, el.lmFinal1, el.lmFinal2,
    el.hugStage, el.hugHeart, el.hugInstruction, el.hugMsg1, el.hugPair, el.hugMsg2, el.hugMsg3, el.hugTap, el.toGift,
    el.giftCaption, el.giftBox, el.giftHint, el.toFinale,
    el.constellation, el.finaleStep1, el.finaleStep2, el.finaleLine, el.finaleLove, el.finaleAlways,
    el.finaleGround, el.readAgain, el.moreLambing]
    .concat(el.flowers, el.doodles, el.couponBtns)
    .forEach(function (node) { node.setAttribute('data-reveal', ''); });

  /* ------------------------------------------------------------------ *
   * Illustrations
   * ------------------------------------------------------------------ */
  var STAMP_LABELS = { kiss: 'MWAH', hug: 'HUGS', secret: 'SHH' };
  function injectArt() {
    var doodleColors = ['#f48fb1', '#f7a8b8', '#ec7fa0', '#f6b0a0'];
    $$('[data-art]').forEach(function (node, i) {
      var kind = node.getAttribute('data-art');
      if (kind === 'bear-rig') node.innerHTML = Art.rigBear({ variant: 'him' });
      else if (kind === 'hug-small') node.innerHTML = Art.hugBears({ heart: true });
      else if (kind === 'flowers') node.innerHTML = Art.flowerCluster();
      else if (kind === 'doodle') node.innerHTML = Art.doodleHeart({ color: doodleColors[i % doodleColors.length] });
      else if (kind === 'fill-heart') node.innerHTML = Art.fillHeart();
      else if (kind === 'hug-rig') node.innerHTML = Art.hugRig();
      else if (kind === 'gift-box') node.innerHTML = Art.giftBox();
      else if (kind === 'coupon-kiss') node.innerHTML = Art.couponIcon('kiss');
      else if (kind === 'coupon-hug') node.innerHTML = Art.couponIcon('hug');
      else if (kind === 'coupon-secret') node.innerHTML = Art.couponIcon('secret');
      else if (kind === 'stamp') {
        var c = node.closest('.coupon');
        node.innerHTML = Art.stamp(c ? STAMP_LABELS[c.getAttribute('data-coupon')] : 'LOVE');
      }
      else if (kind === 'tiny-bow') node.innerHTML = Art.tinyBow();
      else if (kind === 'moon') node.innerHTML = Art.moon();
      else if (kind === 'cloud') node.innerHTML = Art.cloud();
      else if (kind === 'constellation') node.innerHTML = Art.constellationHeart();
      else if (kind === 'sky-bears') node.innerHTML = Art.skyBears();
    });
  }

  /* ------------------------------------------------------------------ *
   * Letter text: wrap each word (text itself stays exactly as written)
   * ------------------------------------------------------------------ */
  var LETTER_TEXT = el.body.textContent;
  var words = [];
  function prepareWords() {
    var parts = LETTER_TEXT.split(/(\s+)/);
    var frag = document.createDocumentFragment();
    parts.forEach(function (part) {
      if (!part) return;
      if (/^\s+$/.test(part)) frag.appendChild(document.createTextNode(part));
      else {
        var s = document.createElement('span');
        s.className = 'w';
        s.textContent = part;
        frag.appendChild(s);
      }
    });
    el.body.textContent = '';
    el.body.appendChild(frag);
    words = $$('.w', el.body);
    if (el.body.textContent !== LETTER_TEXT) {
      // Should never happen — but never risk changing her letter.
      el.body.textContent = LETTER_TEXT;
      words = [];
    }
  }

  /* ------------------------------------------------------------------ *
   * The rigged bear: each part (ears, eyes, cheeks, mouth, arms, heart)
   * moves on its own, so reactions feel alive rather than a bouncing image.
   * ------------------------------------------------------------------ */
  function makeBear(svg, opts) {
    opts = opts || {};
    var q = function (c) { return svg.querySelector('.' + c); };
    var b = {
      root: q('b-root'), body: q('b-body'), head: q('b-head'), earL: q('b-ear-l'), earR: q('b-ear-r'),
      eyes: q('b-eyes'), happy: q('b-eyes-happy'), sparkle: q('b-sparkle-eyes'), cheeks: q('b-cheeks'), blush: q('b-blush'),
      mouth: q('b-mouth'), mouthOpen: q('b-mouth-open'), mouthKiss: q('b-mouth-kiss'), heart: q('b-heart'),
      armL: q('b-arm-l'), armR: q('b-arm-r')
    };
    var live = [];
    var blinkTimer = null, fidgetTimer = null, alive = true;

    function A(node, frames, o) {
      if (!node || !node.animate) return null;
      if (reduced && frames.some(function (f) { return f.transform && f.transform !== 'none'; })) return null;
      frames.forEach(function (f) { if (!f.easing) f.easing = EASE_SEG; });
      var a = node.animate(frames, assign({ duration: 1000, easing: 'linear', fill: 'none' }, o || {}));
      live.push(a);
      a.finished.then(function () { var i = live.indexOf(a); if (i >= 0) live.splice(i, 1); }, function () {});
      return a;
    }
    function T(list) {  // [[offset, transform], ...] → keyframes
      return list.map(function (k) { return { offset: k[0], transform: k[1] }; });
    }
    /** Fade a part in between fractions a and z of duration d (or out, if invert). */
    function show(node, d, a, z, invert) {
      if (!node) return;
      var on = invert ? 0 : 1, off = invert ? 1 : 0;
      var r = Math.min(0.08, (z - a) / 3);
      A(node, [
        { offset: 0, opacity: off }, { offset: a, opacity: off }, { offset: a + r, opacity: on },
        { offset: z - r, opacity: on }, { offset: z, opacity: off }, { offset: 1, opacity: off }
      ], { duration: d });
    }
    function happyEyes(d, a, z) { show(b.happy, d, a, z); show(b.eyes, d, a, z, true); }
    function openMouth(d, a, z) { show(b.mouthOpen, d, a, z); show(b.mouth, d, a, z, true); }
    function blush(d, a, z) {
      show(b.blush, d, a, z);
      A(b.cheeks, T([[0, 'none'], [a + 0.05, 'scale(1.3)'], [z - 0.05, 'scale(1.3)'], [1, 'none']]), { duration: d });
    }
    function ears(d, list) {
      A(b.earL, T(list.map(function (k) { return [k[0], 'rotate(' + k[1] + 'deg)']; })), { duration: d });
      A(b.earR, T(list.map(function (k) { return [k[0], 'rotate(' + (-k[1]) + 'deg)']; })), { duration: d });
    }

    var R = {
      wave: function () {
        var d = 1900;
        A(b.armR, T([[0, 'rotate(0deg)'], [0.2, 'rotate(-150deg)'], [0.33, 'rotate(-122deg)'], [0.46, 'rotate(-158deg)'], [0.59, 'rotate(-124deg)'], [0.72, 'rotate(-152deg)'], [0.86, 'rotate(-140deg)'], [1, 'rotate(0deg)']]), { duration: d });
        A(b.heart, T([[0, 'none'], [0.2, 'translate(-4px, 2px) rotate(-10deg)'], [0.86, 'translate(-4px, 2px) rotate(-10deg)'], [1, 'none']]), { duration: d });
        A(b.head, T([[0, 'none'], [0.2, 'rotate(7deg)'], [0.5, 'rotate(5deg)'], [0.8, 'rotate(8deg)'], [1, 'none']]), { duration: d });
        ears(d, [[0, 0], [0.12, -9], [0.24, 5], [0.36, 0], [1, 0]]);
        happyEyes(d, 0.12, 0.88);
        openMouth(d, 0.12, 0.84);
        return d;
      },
      shy: function (startle) {
        var d = startle ? 2600 : 2300, s = startle ? 0.17 : 0;
        if (startle) {
          A(b.eyes, T([[0, 'none'], [0.04, 'scale(1.3)'], [0.14, 'scale(1.3)'], [0.19, 'none'], [1, 'none']]), { duration: d });
          show(b.sparkle, d, 0.02, 0.17);
          A(b.root, T([[0, 'none'], [0.05, 'translateY(-10px)'], [0.11, 'none'], [1, 'none']]), { duration: d });
        }
        var up = s + 0.14, down = 0.84;
        var cover = 'translate(0px, -14px) rotate(', rest = 'translate(0px, 0px) rotate(0deg)';
        A(b.armL, T([[0, rest], [s, rest], [up, cover + '-118deg)'], [down, cover + '-118deg)'], [1, rest]]), { duration: d });
        // the right paw peeks once
        A(b.armR, T([[0, rest], [s, rest], [up, cover + '118deg)'], [0.54, cover + '118deg)'], [0.6, 'translate(0px, -6px) rotate(96deg)'], [0.68, 'translate(0px, -6px) rotate(96deg)'], [0.74, cover + '118deg)'], [down, cover + '118deg)'], [1, rest]]), { duration: d });
        A(b.head, T([[0, 'none'], [s, 'none'], [up, 'translateY(5px) rotate(-6deg)'], [down, 'translateY(5px) rotate(-4deg)'], [1, 'none']]), { duration: d });
        A(b.body, T([[0, 'none'], [up, 'scale(1.02, .97)'], [down, 'scale(1.02, .97)'], [1, 'none']]), { duration: d });
        ears(d, [[0, 0], [s, 0], [up, -16], [down, -14], [1, 0]]);
        happyEyes(d, up - 0.04, down + 0.02);
        blush(d, s + 0.06, 0.94);
        return d;
      },
      jump: function () {
        var d = 1300;
        A(b.root, T([[0, 'translateY(0px) scale(1, 1)'], [0.14, 'translateY(0px) scale(1.07, .9)'], [0.36, 'translateY(-30px) scale(.95, 1.07)'], [0.56, 'translateY(0px) scale(1.06, .92)'], [0.72, 'translateY(-11px) scale(.98, 1.03)'], [0.86, 'translateY(0px) scale(1.02, .98)'], [1, 'translateY(0px) scale(1, 1)']]), { duration: d });
        ears(d, [[0, 0], [0.36, 12], [0.56, -14], [0.72, 7], [0.86, -3], [1, 0]]);
        A(b.armL, T([[0, 'none'], [0.3, 'rotate(-24deg)'], [0.6, 'rotate(-10deg)'], [0.75, 'rotate(-18deg)'], [1, 'none']]), { duration: d });
        A(b.armR, T([[0, 'none'], [0.3, 'rotate(24deg)'], [0.6, 'rotate(10deg)'], [0.75, 'rotate(18deg)'], [1, 'none']]), { duration: d });
        A(b.heart, T([[0, 'none'], [0.36, 'translateY(-6px) scale(1.12)'], [0.6, 'none'], [0.74, 'scale(1.06)'], [1, 'none']]), { duration: d });
        if (opts.shadow) A(opts.shadow, [{ offset: 0, transform: 'none', opacity: 1 }, { offset: 0.36, transform: 'scale(.66)', opacity: 0.5 }, { offset: 0.56, transform: 'none', opacity: 1 }, { offset: 0.72, transform: 'scale(.85)', opacity: 0.8 }, { offset: 1, transform: 'none', opacity: 1 }], { duration: d });
        show(b.sparkle, d, 0.08, 0.92);
        openMouth(d, 0.1, 0.9);
        return d;
      },
      giggle: function () {
        var d = 1600;
        A(b.root, T([[0, 'none'], [0.1, 'rotate(-6deg)'], [0.22, 'translateY(-6px) rotate(6deg)'], [0.34, 'rotate(-5deg)'], [0.46, 'translateY(-5px) rotate(5deg)'], [0.58, 'rotate(-4deg)'], [0.7, 'rotate(3deg)'], [0.82, 'rotate(-1deg)'], [1, 'none']]), { duration: d });
        A(b.head, T([[0, 'none'], [0.1, 'rotate(5deg)'], [0.22, 'rotate(-5deg)'], [0.34, 'rotate(4deg)'], [0.46, 'rotate(-4deg)'], [0.7, 'rotate(2deg)'], [1, 'none']]), { duration: d });
        A(b.armL, T([[0, 'none'], [0.15, 'rotate(-16deg)'], [0.85, 'rotate(-14deg)'], [1, 'none']]), { duration: d });
        A(b.armR, T([[0, 'none'], [0.15, 'rotate(16deg)'], [0.85, 'rotate(14deg)'], [1, 'none']]), { duration: d });
        ears(d, [[0, 0], [0.16, 10], [0.28, -8], [0.4, 9], [0.52, -6], [0.66, 4], [0.8, 0], [1, 0]]);
        happyEyes(d, 0.06, 0.94);
        openMouth(d, 0.06, 0.9);
        blush(d, 0.08, 0.95);
        return d;
      },
      kiss: function (onKiss) {
        var d = 1700;
        A(b.armR, T([[0, 'rotate(0deg)'], [0.28, 'rotate(88deg)'], [0.5, 'rotate(88deg)'], [0.66, 'rotate(-120deg)'], [0.78, 'rotate(-116deg)'], [1, 'rotate(0deg)']]), { duration: d });
        A(b.head, T([[0, 'none'], [0.28, 'rotate(5deg) translateY(-1px)'], [0.5, 'rotate(5deg) translateY(-1px)'], [0.66, 'rotate(-4deg)'], [1, 'none']]), { duration: d });
        A(b.heart, T([[0, 'none'], [0.3, 'translate(3px, 1px) rotate(8deg)'], [0.66, 'translate(-2px, 0px) rotate(-6deg)'], [1, 'none']]), { duration: d });
        show(b.mouthKiss, d, 0.2, 0.68);
        show(b.mouth, d, 0.2, 0.68, true);
        happyEyes(d, 0.22, 0.86);
        blush(d, 0.25, 0.9);
        if (onKiss) later(onKiss, d * 0.62);
        return d;
      },
      hug: function () {
        var d = 1900;
        A(b.armL, T([[0, 'none'], [0.18, 'rotate(-17deg)'], [0.38, 'rotate(-11deg)'], [0.58, 'rotate(-18deg)'], [0.78, 'rotate(-12deg)'], [1, 'none']]), { duration: d });
        A(b.armR, T([[0, 'none'], [0.18, 'rotate(17deg)'], [0.38, 'rotate(11deg)'], [0.58, 'rotate(18deg)'], [0.78, 'rotate(12deg)'], [1, 'none']]), { duration: d });
        A(b.heart, T([[0, 'none'], [0.18, 'scale(.9, 1.06)'], [0.38, 'scale(1.04, .96)'], [0.58, 'scale(.9, 1.06)'], [0.78, 'scale(1.03, .97)'], [1, 'none']]), { duration: d });
        A(b.root, T([[0, 'none'], [0.25, 'rotate(-4deg)'], [0.5, 'rotate(4deg)'], [0.74, 'rotate(-3deg)'], [1, 'none']]), { duration: d });
        A(b.head, T([[0, 'none'], [0.2, 'rotate(9deg) translateY(2px)'], [0.8, 'rotate(7deg) translateY(2px)'], [1, 'none']]), { duration: d });
        happyEyes(d, 0.1, 0.9);
        blush(d, 0.12, 0.92);
        return d;
      },
      offer: function () {
        var d = 2000;
        A(b.heart, T([[0, 'none'], [0.24, 'translateY(-14px) scale(1.2)'], [0.4, 'translateY(-12px) scale(1.14)'], [0.56, 'translateY(-14px) scale(1.2)'], [0.78, 'translateY(-13px) scale(1.16)'], [1, 'none']]), { duration: d });
        A(b.armL, T([[0, 'none'], [0.24, 'rotate(-26deg)'], [0.78, 'rotate(-24deg)'], [1, 'none']]), { duration: d });
        A(b.armR, T([[0, 'none'], [0.24, 'rotate(26deg)'], [0.78, 'rotate(24deg)'], [1, 'none']]), { duration: d });
        A(b.head, T([[0, 'none'], [0.24, 'rotate(-8deg) translateY(-2px)'], [0.8, 'rotate(-7deg) translateY(-2px)'], [1, 'none']]), { duration: d });
        ears(d, [[0, 0], [0.2, -6], [0.3, 3], [0.4, 0], [1, 0]]);
        show(b.sparkle, d, 0.16, 0.86);
        blush(d, 0.3, 0.92);
        return d;
      },
      stare: function () { return R.shy(true); }
    };

    function stop() { live.slice().forEach(function (a) { try { a.cancel(); } catch (e) {} }); live = []; }
    function play(name, arg) { stop(); return (R[name] || R.wave)(arg); }
    function busy() { return live.length > 0; }

    function blink() {
      if (!alive || reduced || busy() || !b.eyes.animate) return;
      b.eyes.animate([{ transform: 'none' }, { transform: 'scale(1, .08)', offset: 0.45 }, { transform: 'none' }], { duration: 170, easing: 'ease-in-out' });
    }
    function scheduleBlink() {
      clearTimeout(blinkTimer);
      if (!alive) return;
      blinkTimer = setTimeout(function () {
        blink();
        if (Math.random() < 0.28) setTimeout(blink, 260);
        scheduleBlink();
      }, rand(2200, 5200));
    }
    function fidget() {
      if (!alive || reduced || busy()) return;
      var k = Math.random();
      var d = 900;
      if (k < 0.35) {
        ears(d, [[0, 0], [0.2, -12], [0.4, 6], [0.6, -3], [1, 0]]);
      } else if (k < 0.7) {
        A(b.heart, T([[0, 'none'], [0.35, 'scale(.92, 1.05)'], [0.7, 'scale(1.04, .97)'], [1, 'none']]), { duration: d });
        A(b.armL, T([[0, 'none'], [0.35, 'rotate(-10deg)'], [1, 'none']]), { duration: d });
        A(b.armR, T([[0, 'none'], [0.35, 'rotate(10deg)'], [1, 'none']]), { duration: d });
      } else {
        A(b.armR, T([[0, 'none'], [0.3, 'rotate(-40deg)'], [0.5, 'rotate(-26deg)'], [0.7, 'rotate(-40deg)'], [1, 'none']]), { duration: 1300 });
      }
    }
    function scheduleFidget() {
      clearTimeout(fidgetTimer);
      if (!alive || !opts.fidget) return;
      fidgetTimer = setTimeout(function () { fidget(); scheduleFidget(); }, rand(6500, 10500));
    }
    function wake() { alive = true; scheduleBlink(); scheduleFidget(); }
    function sleepBear() { alive = false; clearTimeout(blinkTimer); clearTimeout(fidgetTimer); stop(); }

    /** Where her mouth is on screen (for the flying kisses). */
    function mouthPoint() {
      var r = svg.getBoundingClientRect();
      return { x: r.left + r.width * 0.52, y: r.top + r.height * (120 / 230) };
    }
    function heartRect() {
      var p = b.heart.querySelector('path');
      return (p || b.heart).getBoundingClientRect();
    }

    return { play: play, stop: stop, busy: busy, wake: wake, sleep: sleepBear, mouthPoint: mouthPoint, heartRect: heartRect, parts: b };
  }

  /* ------------------------------------------------------------------ *
   * Scene flow
   * ------------------------------------------------------------------ */
  var run = 0;          // bumps on replay, so stale sequences stop quietly
  var busy = false;
  var state = { envReady: false, opening: false, writing: null, leavingIntro: false, finaleSeen: false, scene: 'intro' };
  var fontsReady = document.fonts && document.fonts.ready
    ? Promise.race([document.fonts.ready, sleep(1800)]) : Promise.resolve();

  function activate(name) {
    scenes[name].classList.add('is-active');
    scenes[name].scrollTop = 0;
    state.scene = name;
    document.body.classList.remove('is-scrolled');
  }

  async function crossTo(from, to, opts) {
    opts = opts || {};
    var a = scenes[from], b = scenes[to];
    var outDur = reduced ? 400 : (opts.outDur || 700);
    var inDur = reduced ? 500 : (opts.inDur || 900);
    a.style.pointerEvents = 'none';
    var out = a.animate([
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: reduced ? 'none' : 'translateY(' + (opts.outY == null ? -16 : opts.outY) + 'px) scale(.985)' }
    ], { duration: outDur, easing: EASE_IN_OUT, fill: 'forwards' });
    await sleep(outDur * (opts.overlap == null ? 0.55 : opts.overlap));
    activate(to);
    if (opts.onEnter) opts.onEnter();
    var inn = b.animate([
      { opacity: 0, transform: reduced ? 'none' : 'translateY(' + (opts.inY == null ? 16 : opts.inY) + 'px)' },
      { opacity: 1, transform: 'none' }
    ], { duration: inDur, easing: EASE_OUT });
    await done(out);
    a.classList.remove('is-active');
    a.style.pointerEvents = '';
    out.cancel();
    return done(inn);
  }

  /* ================================================================== *
   * Scene 1 — the bear says hello
   * ================================================================== */
  var introBear = null;
  var BEAR_LINES = [
    'Ang pretty mo naman today! ♡',
    "May crush ako sa'yo, alam mo ba?",
    'Ay, girlfriend na pala kita hehe.',
    'Isa pa ngang tap, nakakakilig eh!',
    'MWAAAAH!',
    'Miss na kita agad.',
    "Pwede bang akin ka na lang forever?",
    "Ikaw pa rin ang favorite person ko.",
    "Grabe, kinikilig ako sa'yo!",
    'Hala, nahuli mo akong nakatitig.'
  ];
  var BEAR_MOVES = ['wave', 'shy', 'jump', 'giggle', 'kiss', 'hug', 'offer', 'jump', 'giggle', 'stare'];
  var talk = { bag: [], last: -1, count: 0, tapAt: 0, hideTimer: null, bubbleAnim: null };

  /** Next line: never the same one twice in a row; every line before repeats. */
  function nextLine() {
    if (talk.count === 0) { talk.count++; talk.last = 0; return 0; }
    if (!talk.bag.length) {
      var idx = BEAR_LINES.map(function (_, i) { return i; });
      for (var i = idx.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
      if (idx[0] === talk.last) { var s = idx[0]; idx[0] = idx[idx.length - 1]; idx[idx.length - 1] = s; }
      talk.bag = idx;
    }
    var n = talk.bag.shift();
    talk.last = n; talk.count++;
    return n;
  }

  function say(text) {
    clearTimeout(talk.hideTimer);
    if (talk.bubbleAnim) talk.bubbleAnim.cancel();
    el.bubbleText.textContent = text;
    el.bubble.setAttribute('data-line', text);
    talk.bubbleAnim = el.bubble.animate(reduced
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, transform: 'translateY(12px) scale(.55)' }, { opacity: 1, transform: 'none' }],
      { duration: reduced ? 250 : SPRING_SNAP.duration, easing: reduced ? 'ease-out' : SPRING_SNAP.easing, fill: 'both' });
    el.bubble.style.transformOrigin = '50% 100%';
    talk.hideTimer = later(function () { hideBubble(); }, 1900 + text.length * 45);
  }
  function hideBubble(fast) {
    clearTimeout(talk.hideTimer);
    if (!talk.bubbleAnim) return;
    var prev = talk.bubbleAnim;
    talk.bubbleAnim = el.bubble.animate(
      [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: reduced ? 'none' : 'translateY(-6px) scale(.9)' }],
      { duration: fast ? 160 : 380, easing: EASE_IN_OUT, fill: 'both' });
    prev.cancel();
  }

  function onBearTap() {
    if (state.leavingIntro || state.scene !== 'intro') return;
    var now = performance.now();
    if (now - talk.tapAt < 600) return;      // a quick double tap counts once
    talk.tapAt = now;
    music.autoStart();
    if (el.tapHint.classList.contains('is-wiggling')) {
      el.tapHint.classList.remove('is-wiggling');
      fadeOut(el.tapHint, { duration: 500, y: -4 });
    }
    var i = nextLine();
    var move = BEAR_MOVES[i];
    introBear.play(move, move === 'kiss' ? kissHearts : undefined);
    say(BEAR_LINES[i]);
    sfx.pop();
    var c = centerOf(el.bearBtn);
    var r = el.bearBtn.getBoundingClientRect();
    sky.burst(c.x + rand(-20, 20), r.top + r.height * 0.25, { count: 6, speed: 130, minSize: 8, maxSize: 13, sparkles: 0.6 });
  }

  function kissHearts() {
    if (!introBear) return;
    var m = introBear.mouthPoint();
    sfx.kiss();
    sky.floatUp(m.x + 26, m.y - 6, { count: 5, spread: 14, vx: 40, minRise: 60, maxRise: 110, minSize: 11, maxSize: 20, stagger: 0.35 });
  }

  async function playIntro() {
    var my = run;
    activate('intro');
    sky.setMood('intro');
    if (introBear) introBear.wake();
    await sleep(reduced ? 150 : 500);
    if (my !== run) return;
    if (reduced) animate(el.introBear, [{ opacity: 0 }, { opacity: 1 }], { duration: 700 });
    else animate(el.introBear, [
      { opacity: 0, transform: 'translateY(30px) scale(.82)' },
      { opacity: 1, transform: 'none' }
    ], { duration: SPRING_SOFT.duration + 300, easing: SPRING_SOFT.easing });

    await fontsReady;
    await sleep(reduced ? 300 : 700);
    if (my !== run) return;
    write(el.introTitle, { duration: 1500 });

    await sleep(reduced ? 700 : 1900);
    if (my !== run) return;
    rise(el.introSub, { duration: 1100 });

    await sleep(reduced ? 600 : 1300);
    if (my !== run) return;
    await done(pop(el.openBtn, { spring: SPRING_POP }));
    if (my !== run) return;
    el.openBtn.classList.add('is-beating');
    if (talk.count === 0) {
      await done(rise(el.tapHint, { y: 6, duration: 800 }));
      if (my !== run || talk.count > 0) return;
      el.tapHint.classList.add('is-wiggling');
      // a little wave to say hello, if she hasn't tapped yet
      later(function () { if (my === run && talk.count === 0 && state.scene === 'intro' && !state.leavingIntro) introBear.play('wave'); }, 900);
    }
  }

  /* ---------- Intro → envelope: a kiss, and the heart becomes the seal ---------- */
  async function onOpenSurprise() {
    if (busy) return;
    busy = true;
    state.leavingIntro = true;
    var my = run;
    music.autoStart();
    var c = centerOf(el.openBtn);
    sky.burst(c.x, c.y, { count: 20 });
    el.openBtn.classList.remove('is-beating');
    hideBubble(true);
    if (el.tapHint.classList.contains('is-wiggling')) { el.tapHint.classList.remove('is-wiggling'); fadeOut(el.tapHint, { duration: 300 }); }

    if (reduced) {
      await sleep(100);
      if (my !== run) return;
      await crossTo('intro', 'envelope', { onEnter: function () { playEnvelope(my); } });
      if (my !== run) return;
      introBear.sleep();
      busy = false;
      return;
    }

    // 1. The bear blows her a flying kiss.
    [el.introTitle, el.introSub, el.openBtn].forEach(function (n, i) { fadeOut(n, { duration: 500, delay: i * 70, y: 10 }); });
    introBear.play('kiss', kissHearts);
    await sleep(1150);
    if (my !== run) return;

    // 2. The heart it was holding floats up…
    var hr = introBear.heartRect();
    introBear.parts.heart.style.opacity = '0';
    var fly = document.createElement('div');
    fly.className = 'fly-heart';
    fly.setAttribute('aria-hidden', 'true');
    fly.innerHTML = '<svg viewBox="-30 -30 60 60">' + flyHeartSVG() + '</svg>';
    document.body.appendChild(fly);
    sfx.sparkle();

    // 3. …while the envelope arrives underneath, without a blank moment.
    el.envSeal.classList.add('is-waiting');
    state.envReady = false;
    var introOut = scenes.intro.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, delay: 350, easing: EASE_IN_OUT, fill: 'forwards' });
    tracked.push(introOut);
    await sleep(550);
    if (my !== run) { fly.remove(); return; }
    activate('envelope');
    scenes.intro.classList.add('is-active');      // still fading out on top of it
    sky.setMood('envelope');
    animate(el.envelope, [
      { opacity: 0, transform: 'translateY(46px) rotate(-9deg) scale(.84)' },
      { opacity: 1, offset: 0.3 },
      { opacity: 1, transform: 'none' }
    ], { duration: SPRING_FLOAT.duration + 300, easing: SPRING_FLOAT.easing });

    // 4. The heart flies over and becomes the wax seal.
    await flyHeartTo(fly, hr, el.envSeal, my);
    done(introOut).then(function () {
      if (my !== run) return;
      scenes.intro.classList.remove('is-active');
      introOut.cancel();
      introBear.parts.heart.style.opacity = '';
      introBear.sleep();
    });
    if (my !== run) { fly.remove(); return; }
    sealLanded(fly, my);
    busy = false;
  }

  function flyHeartSVG() {
    var id = Art.uid('fly');
    return '<defs><radialGradient id="' + id + '" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#ffc4d6"/><stop offset=".45" stop-color="#f58bab"/><stop offset="1" stop-color="#d9557c"/></radialGradient></defs>' +
      '<path d="' + Art.heartPath(0, 1, 54) + '" fill="url(#' + id + ')" stroke="#a8324f" stroke-width="2.7" stroke-linejoin="round"/>' +
      '<ellipse cx="-12" cy="-10" rx="5.4" ry="3.5" fill="#fff" opacity=".75" transform="rotate(-30 -12 -10)"/>';
  }

  /** Moves the heart along a soft arc, following the seal even while it floats. */
  function flyHeartTo(fly, fromRect, targetEl, my) {
    var start = performance.now();
    var LIFT = 700, FLIGHT = 1150;
    var sx = fromRect.left + fromRect.width / 2, sy = fromRect.top + fromRect.height / 2;
    var size = fromRect.width * 1.12;
    fly.style.width = fly.style.height = size + 'px';
    var liftEnd = null;
    function place(x, y, w, rot) {
      var s = w / size;
      fly.style.transform = 'translate(' + (x - size / 2) + 'px,' + (y - size / 2) + 'px) rotate(' + rot + 'deg) scale(' + s + ')';
    }
    place(sx, sy, size, 0);
    return frames(function (dt, now) {
      var t = now - start;
      if (t < LIFT) {
        var e = easeOut(t / LIFT);
        place(sx, sy - 54 * e, size * (1 + 0.16 * e), Math.sin(t / 140) * 6 * e);
        return;
      }
      if (!liftEnd) liftEnd = { x: sx, y: sy - 54, w: size * 1.16 };
      var u = clamp((t - LIFT) / FLIGHT, 0, 1), k = easeInOut(u);
      var tr = targetEl.getBoundingClientRect();
      var tx = tr.left + tr.width / 2, ty = tr.top + tr.height * 0.47, tw = tr.width * 0.86;
      var cx = (liftEnd.x + tx) / 2 + 30, cy = Math.min(liftEnd.y, ty) - 90;
      var x = (1 - k) * (1 - k) * liftEnd.x + 2 * (1 - k) * k * cx + k * k * tx;
      var y = (1 - k) * (1 - k) * liftEnd.y + 2 * (1 - k) * k * cy + k * k * ty;
      place(x, y, lerp(liftEnd.w, tw, k), Math.sin(t / 160) * 8 * (1 - k));
      if (u >= 1) return false;
    });
  }

  function sealLanded(fly, my) {
    var s = el.envSeal;
    s.classList.remove('is-waiting');
    animate(s, [
      { opacity: 0, transform: 'scale(.7)' },
      { opacity: 1, transform: 'scale(1.22)', offset: 0.35 },
      { opacity: 1, transform: 'none' }
    ], { duration: SPRING_BOUNCY.duration, easing: SPRING_BOUNCY.easing, fill: 'none' });
    var f = fly.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' });
    done(f).then(function () { fly.remove(); });
    music.chime();
    // sparkles all around the envelope's edges
    var r = el.envelope.getBoundingClientRect();
    var pts = [];
    for (var i = 0; i < 14; i++) {
      var t = i / 14, side = Math.floor(t * 4), f2 = (t * 4) % 1;
      var x = side === 0 ? r.left + r.width * f2 : side === 1 ? r.right : side === 2 ? r.right - r.width * f2 : r.left;
      var y = side === 0 ? r.top : side === 1 ? r.top + r.height * f2 : side === 2 ? r.bottom : r.bottom - r.height * f2;
      pts.push({ x: x + rand(-6, 6), y: y + rand(-6, 6) });
    }
    sky.twinkle(pts, { stagger: 0.045 });
    var sc = centerOf(s);
    sky.burst(sc.x, sc.y, { count: 8, speed: 140, minSize: 7, maxSize: 12, sparkles: 0.8 });
    envelopeWords(my, 250);
  }

  async function envelopeWords(my, delay) {
    rise(el.envCaption, { delay: delay, duration: 1100 });
    await sleep(reduced ? 500 : delay + 700);
    if (my !== run) return;
    state.envReady = true;
    await done(rise(el.envHint, { y: 8, duration: 900 }));
    if (my !== run) return;
    el.envHint.classList.add('is-pulsing');
  }

  /* ---------- Scene 2 (simple arrival, used with reduced motion) ---------- */
  function playEnvelope(my) {
    sky.setMood('envelope');
    state.envReady = false;
    animate(el.envelope, [{ opacity: 0 }, { opacity: 1 }], { duration: 700 });
    envelopeWords(my, 200);
  }

  async function onOpenEnvelope() {
    if (!state.envReady || state.opening) return;
    state.opening = true;
    var my = run;
    var R = reduced;

    animate(el.envCaption, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 });
    el.envHint.classList.remove('is-pulsing');
    animate(el.envHint, [{ opacity: 1 }, { opacity: 0 }], { duration: 400 });
    el.envFloat.style.animationPlayState = 'paused';
    el.envShadow.style.animationPlayState = 'paused';

    // 1. The heart seal pops and lets out tiny hearts.
    var sc = centerOf(el.envSeal);
    music.chime();
    var sealPop = animate(el.envSeal, R ? [{ opacity: 1 }, { opacity: 0 }] : [
      { transform: 'scale(1)', opacity: 1 },
      { transform: 'scale(1.25)', opacity: 1, offset: 0.4 },
      { transform: 'scale(.15)', opacity: 0 }
    ], { duration: R ? 300 : 460, easing: EASE_IN_OUT });
    await sleep(R ? 100 : 180);
    sky.burst(sc.x, sc.y, { count: 14, speed: 200, minSize: 8, maxSize: 16, sparkles: 0.35 });
    await done(sealPop);
    if (my !== run) return;

    // 2. The flap opens in 3D.
    var flapDur = R ? 10 : 900;
    var flap = animate(el.envFlap, [
      { transform: 'perspective(900px) rotateX(0deg)' },
      { transform: 'perspective(900px) rotateX(180deg)' }
    ], { duration: flapDur, easing: 'cubic-bezier(.45, .05, .25, 1)' });
    sfx.rustle();
    if (R) {
      el.envFlap.style.zIndex = '1';
    } else {
      later(function () { if (my === run) el.envFlap.style.zIndex = '1'; }, flapDur * 0.47);
    }
    await done(flap);
    if (my !== run) return;

    // 3. The letter slides up out of the envelope.
    var slideDur = R ? 500 : 1150;
    var slide = animate(el.envLetter, R ? [{ transform: 'none' }, { transform: 'none' }] : [
      { transform: 'translateY(0)' },
      { transform: 'translateY(-50%)' }
    ], { duration: slideDur, easing: 'cubic-bezier(.33, .1, .2, 1)' });
    await sleep(slideDur * 0.8);
    if (my !== run) return;

    // 4. The envelope sinks away softly.
    var away = [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: R ? 'none' : 'translateY(38vh) rotate(4deg)' }
    ];
    var sinkOpts = { duration: R ? 450 : 950, easing: EASE_IN };
    [$('.env-back', el.envelope), $('.env-front', el.envelope), el.envShadow].forEach(function (n) {
      animate(n, away, sinkOpts);
    });
    // The open flap keeps its 3D rotation while it sinks with the rest.
    animate(el.envFlap, [
      { opacity: 1, transform: 'translateY(0px) rotate(0deg) perspective(900px) rotateX(180deg)' },
      { opacity: 0, transform: 'translateY(' + (R ? '0px' : '38vh') + ') rotate(' + (R ? 0 : 4) + 'deg) perspective(900px) rotateX(180deg)' }
    ], sinkOpts);
    await done(slide);
    if (my !== run) return;
    await sleep(R ? 0 : 200);
    if (my !== run) return;

    // 5. The letter grows into the full card.
    await morphIntoCard(my);
  }

  async function morphIntoCard(my) {
    var R = reduced;
    var from = el.envLetter.getBoundingClientRect();

    // Lay out the letter scene invisibly so we can measure the card.
    el.card.classList.add('is-hidden');
    el.greeting.classList.add('is-prepared');
    el.body.classList.add('is-prepared');
    activate('letter');
    scenes.envelope.classList.add('is-active');
    var to = el.card.getBoundingClientRect();
    var visibleH = Math.max(120, Math.min(to.height, window.innerHeight - to.top - 8));

    var paper = document.createElement('div');
    paper.className = 'morph-paper';
    paper.style.left = from.left + 'px';
    paper.style.top = from.top + 'px';
    paper.style.width = from.width + 'px';
    paper.style.height = from.height + 'px';
    document.body.appendChild(paper);
    el.envLetter.style.visibility = 'hidden';

    var grow = paper.animate([
      { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px', borderRadius: '8px' },
      { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: visibleH + 'px', borderRadius: '22px' }
    ], { duration: R ? 450 : 1050, easing: 'cubic-bezier(.5, 0, .15, 1)', fill: 'forwards' });
    tracked.push(grow);
    await done(grow);
    if (my !== run) { paper.remove(); return; }

    // Swap the plain sheet for the real card.
    el.card.classList.remove('is-hidden');
    animate(el.card, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, fill: 'none' });
    var fade = paper.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, delay: 120, fill: 'forwards' });
    done(fade).then(function () { paper.remove(); });
    scenes.envelope.classList.remove('is-active');
    document.body.classList.remove('is-scrolled');

    // 6. Petals and little hearts drift out around it.
    sky.scatter({ left: to.left, top: to.top, right: to.right, width: to.width, height: visibleH }, { count: 28 });
    sky.setMood('letter');
    state.opening = false;
    playLetter(my);
  }

  /* ================================================================== *
   * Scene 3 — the letter
   * ================================================================== */
  async function playLetter(my) {
    var R = reduced;
    // Decorations settle onto the paper.
    if (R) animate(el.washi, [{ opacity: 0 }, { opacity: 0.93 }], { duration: 500 });
    else animate(el.washi, [
      { opacity: 0, transform: 'translateY(-18px) scale(1.12) rotate(4deg)' },
      { opacity: 0.93, transform: 'none' }
    ], { duration: SPRING_POP.duration, easing: SPRING_POP.easing, delay: 100 });
    el.flowers.forEach(function (f, i) {
      if (R) animate(f, [{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 150 });
      else animate(f, [
        { opacity: 0, transform: 'scale(.4) rotate(-28deg)' },
        { opacity: 1, transform: 'none' }
      ], { duration: SPRING_SOFT.duration + 200, easing: SPRING_SOFT.easing, delay: 250 + i * 200 });
    });
    el.doodles.forEach(function (d, i) {
      pop(d, { delay: 500 + i * 160, from: 'scale(.2)', spring: SPRING_BOUNCY });
    });

    await sleep(R ? 300 : 650);
    if (my !== run) return;
    writeLetter(my);
  }

  function writeLetter(my) {
    var R = reduced;
    var anims = [];
    var CHAR_MS = 34, GAP_MS = 34, LINE_PAUSE = 280;
    var greet = write(el.greeting, { duration: 1500 });
    anims.push(greet);

    var t = R ? 300 : 1350;
    var lastTop = null, line = 0;
    var schedule = [];
    words.forEach(function (w) {
      var top = w.offsetTop;
      if (lastTop !== null && top > lastTop + 4) { line++; t += R ? 140 : LINE_PAUSE; }
      lastTop = top;
      var a;
      if (R) {
        a = animate(w, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: t, easing: 'ease-out' });
      } else {
        var dur = Math.max(150, w.textContent.length * CHAR_MS);
        a = animate(w, [
          { opacity: 0, clipPath: 'inset(-40% 100% -40% -12%)', transform: 'translateY(3px)', offset: 0 },
          { opacity: 1, offset: 0.35 },
          { opacity: 1, clipPath: 'inset(-40% -12% -40% -12%)', transform: 'none', offset: 1 }
        ], { duration: dur * 1.3, delay: t, easing: 'cubic-bezier(.3, .1, .35, 1)' });
        t += dur + GAP_MS;
      }
      schedule.push({ word: w, at: t });
      anims.push(a);
    });

    var started = performance.now();
    var writing = {
      anims: anims,
      skipped: false,
      follow: true,
      finish: function () {
        writing.skipped = true;
        anims.forEach(function (a) { try { a.finish(); } catch (e) {} });
      }
    };
    state.writing = writing;

    // Gently keep the newest line in view while it is being written.
    var scroller = scenes.letter;
    var lastAuto = 0, idx = 0;
    var follower = setInterval(function () {
      if (my !== run || state.writing !== writing) { clearInterval(follower); return; }
      if (!writing.follow) return;
      var elapsed = performance.now() - started;
      while (idx < schedule.length - 1 && schedule[idx + 1].at - 600 <= elapsed) idx++;
      var rect = schedule[idx].word.getBoundingClientRect();
      var limit = scroller.clientHeight - 110;
      var now = performance.now();
      if (rect.bottom > limit && now - lastAuto > 900) {
        lastAuto = now;
        scroller.scrollBy({ top: rect.bottom - scroller.clientHeight * 0.55, behavior: R ? 'auto' : 'smooth' });
      }
    }, 250);
    var stopFollow = function () { writing.follow = false; };
    scroller.addEventListener('touchmove', stopFollow, { passive: true, once: true });
    scroller.addEventListener('wheel', stopFollow, { passive: true, once: true });

    later(function () {
      if (my === run && state.writing === writing) el.skipHint.classList.add('is-visible');
    }, R ? 800 : 2600);

    Promise.all(anims.map(function (a) { return a.finished; })).then(function () {
      if (my !== run || state.writing !== writing) return;
      clearInterval(follower);
      scroller.removeEventListener('touchmove', stopFollow);
      scroller.removeEventListener('wheel', stopFollow);
      letterWritten(my, writing);
    }, function () { clearInterval(follower); });
  }

  function onCardTap(e) {
    if (e && e.target && e.target.closest && e.target.closest('.secret, .note')) return;
    var w = state.writing;
    if (w && !w.skipped) w.finish();
  }

  async function letterWritten(my, writing) {
    var R = reduced;
    state.writing = null;
    el.body.classList.add('is-written');
    el.greeting.classList.add('is-written');
    writing.anims.forEach(function (a) { try { a.cancel(); } catch (e) {} });
    el.skipHint.classList.remove('is-visible');
    el.card.classList.add('is-done');

    await sleep(R ? 100 : 350);
    if (my !== run) return;
    await done(pop(el.cardBears, { spring: SPRING_SOFT, from: 'translateY(18px) scale(.9)' }));
    if (my !== run) return;
    var bc = centerOf(el.cardBears);
    sky.burst(bc.x, bc.y - 20, { count: 8, speed: 120, minSize: 8, maxSize: 14, gravity: -40 });

    // The little secrets start to sparkle.
    el.secrets.forEach(function (s, i) {
      s.classList.add('is-sparkling', 's' + (i + 1));
      s.setAttribute('tabindex', '0');
    });
    later(function () { if (my === run && notes.found < 4) el.secretHint.classList.add('is-visible'); }, R ? 300 : 900);

    await sleep(R ? 200 : 700);
    if (my !== run) return;
    el.meter.classList.add('is-shown');
    rise(el.meter, { y: 18, duration: 1000 });
    if (writing.follow && !writing.skipped) {
      var scroller = scenes.letter;
      var r = $('#lm-start').getBoundingClientRect();
      if (r.bottom > scroller.clientHeight - 30) {
        scroller.scrollBy({ top: r.bottom - scroller.clientHeight + 90, behavior: R ? 'auto' : 'smooth' });
      }
    }
    await sleep(R ? 150 : 600);
    if (my !== run) return;
    el.oneMore.classList.add('is-shown');
    pop(el.oneMore, { spring: SPRING_POP, from: 'translateY(14px) scale(.88)' });
    await sleep(R ? 0 : 1000);
    if (my !== run) return;
    el.oneMore.classList.add('is-beating');
  }

  /* ---------- Secret love notes ---------- */
  var SECRETS = {
    flower1: { html: "I'm so proud of you, even on the days you feel like you haven't done enough.", color: '#fff3c6', tilt: 'l' },
    flower2: { html: "Rest if you're tired, my love.<br>I'm not going anywhere.", color: '#ffe4ec', tilt: 'r' },
    heart:   { html: 'Out of everything that happened in my life,<br>meeting you is one of my favorites.', color: '#efe5ff', tilt: 'r' },
    bears:   { html: 'Kung pwede lang kitang yakapin ngayon,<br>hindi na sana kita bibitawan.', color: '#e5f4e1', tilt: 'l' }
  };
  var notes = { open: null, found: 0, seen: {}, viaKeyboard: false };

  /** Builds a folded note; content is plain HTML from SECRETS or the secret coupon. */
  function buildNote(html, color, extraClass) {
    var n = document.createElement('div');
    n.className = 'note' + (extraClass ? ' ' + extraClass : '');
    n.style.setProperty('--note', color || '#ffe8ef');
    n.innerHTML =
      '<div class="note-paper">' +
        '<div class="note-base"><div class="note-body">' + html + '</div></div>' +
        '<div class="note-tape" aria-hidden="true"></div>' +
      '</div>';
    return n;
  }

  /** The paper unfolds: its bottom half swings down from behind the top half. */
  function unfold(n, my) {
    var paper = $('.note-paper', n), base = $('.note-base', n);
    var R = reduced;
    if (R) return done(animate(paper, [{ opacity: 0 }, { opacity: 1 }], { duration: 350 }));
    var flap = document.createElement('div');
    flap.className = 'note-flap';
    flap.setAttribute('aria-hidden', 'true');
    flap.innerHTML = '<div class="note-flap-face note-flap-front"></div><div class="note-flap-face note-flap-back"></div>';
    var clone = $('.note-body', base).cloneNode(true);
    $('.note-flap-front', flap).appendChild(clone);
    paper.appendChild(flap);
    n.classList.add('is-folding');
    animate(paper, [
      { opacity: 0, transform: 'translateY(16px) scale(.5) rotate(-10deg)' },
      { opacity: 1, transform: 'none' }
    ], { duration: SPRING_SNAP.duration, easing: SPRING_SNAP.easing, fill: 'none' });
    var swing = animate(flap, [
      { transform: 'rotateX(178deg)' },
      { transform: 'rotateX(-14deg)', offset: 0.78 },
      { transform: 'rotateX(0deg)' }
    ], { duration: 760, delay: 240, easing: 'cubic-bezier(.35, .6, .3, 1)', fill: 'both' });
    return done(swing).then(function () {
      if (my !== run) return;
      n.classList.remove('is-folding');
      flap.remove();
    });
  }

  function openNote(trigger) {
    var key = trigger.getAttribute('data-secret');
    var data = SECRETS[key];
    if (!data) return;
    if (notes.open && notes.open.key === key) { closeNote(); return; }
    closeNote(true);
    var my = run;
    var n = buildNote('<p>' + data.html + '</p><span class="note-sign">— me <span class="heart-glyph">♡</span></span>', data.color, 'tilt-' + data.tilt);
    n.setAttribute('role', 'dialog');
    n.setAttribute('aria-label', 'A secret note');
    n.setAttribute('data-note', key);
    var close = document.createElement('button');
    close.className = 'note-close';
    close.type = 'button';
    close.setAttribute('aria-label', 'Close the note');
    close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
    $('.note-paper', n).appendChild(close);
    n.style.visibility = 'hidden';
    el.letterWrap.appendChild(n);

    // Place it next to what she tapped, inside the letter so it scrolls along.
    var wrap = el.letterWrap.getBoundingClientRect();
    var t = trigger.getBoundingClientRect();
    var w = n.offsetWidth, h = n.offsetHeight;
    var cardR = el.card.getBoundingClientRect();
    var prefBelow = (t.top + t.height / 2) < cardR.top + cardR.height * 0.5;
    // A few spots around what she tapped; take the first one that doesn't
    // hide another little secret (or the one that hides the least).
    // (Covering what she tapped counts too.)
    var others = el.secrets.map(function (s) {
      var r = s.getBoundingClientRect();
      return { l: r.left - wrap.left, t: r.top - wrap.top, r: r.right - wrap.left, b: r.bottom - wrap.top };
    });
    var tl = t.left - wrap.left, tr = t.right - wrap.left, tt = t.top - wrap.top, tb = t.bottom - wrap.top;
    var spots = [];
    [prefBelow, !prefBelow].forEach(function (below) {
      [tl + t.width / 2 - w / 2, tr - w, tl].forEach(function (x) {
        spots.push({ left: clamp(x, 18, wrap.width - w - 18), top: Math.max(below ? tb + 6 : tt - h - 6, 8), below: below });
      });
    });
    // Beside it, on wide screens where there is room.
    var sideTop = Math.max(tt + t.height / 2 - h / 2, 8);
    if (tr + 6 + w <= wrap.width - 8) spots.push({ left: tr + 6, top: sideTop, below: true });
    if (tl - 6 - w >= 8) spots.push({ left: tl - 6 - w, top: sideTop, below: true });
    var best = null;
    spots.forEach(function (sp) {
      var hit = 0;
      others.forEach(function (o) {
        var ix = Math.min(sp.left + w, o.r) - Math.max(sp.left, o.l);
        var iy = Math.min(sp.top + h, o.b) - Math.max(sp.top, o.t);
        if (ix > 0 && iy > 0) hit += ix * iy;
      });
      if (!best || hit < best.hit) { best = sp; best.hit = hit; }
    });
    var below = best.below;
    n.style.left = best.left + 'px';
    n.style.top = best.top + 'px';
    n.style.visibility = '';
    $('.note-paper', n).style.transformOrigin = below ? '50% 0%' : '50% 100%';

    notes.open = { key: key, node: n, trigger: trigger };
    trigger.setAttribute('aria-expanded', 'true');
    if (!notes.seen[key]) { notes.seen[key] = true; notes.found++; }
    trigger.classList.add('is-found');
    if (notes.found >= 4) el.secretHint.classList.remove('is-visible');

    var c = centerOf(trigger);
    sky.burst(c.x, c.y, { count: 7, speed: 120, minSize: 7, maxSize: 12, sparkles: 0.7 });
    sfx.rustle();
    unfold(n, my);

    // Make sure the whole note can be read.
    var scroller = scenes.letter;
    later(function () {
      if (notes.open === null || notes.open.node !== n) return;
      var r = n.getBoundingClientRect();
      if (r.bottom > scroller.clientHeight - 16) scroller.scrollBy({ top: r.bottom - scroller.clientHeight + 28, behavior: reduced ? 'auto' : 'smooth' });
      else if (r.top < 12) scroller.scrollBy({ top: r.top - 24, behavior: reduced ? 'auto' : 'smooth' });
    }, reduced ? 50 : 420);
    if (notes.viaKeyboard) { close.focus({ preventScroll: true }); }
  }

  function closeNote(fast) {
    var o = notes.open;
    if (!o) return;
    notes.open = null;
    o.trigger.setAttribute('aria-expanded', 'false');
    var n = o.node;
    var paper = $('.note-paper', n);
    var a = paper.animate([
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: reduced ? 'none' : 'translateY(8px) scale(.86) rotate(4deg)' }
    ], { duration: fast ? 140 : 280, easing: EASE_IN_OUT, fill: 'forwards' });
    done(a).then(function () { n.remove(); });
    if (notes.viaKeyboard) { o.trigger.focus({ preventScroll: true }); notes.viaKeyboard = false; }
  }

  function bindSecrets() {
    el.secrets.forEach(function (s) {
      s.setAttribute('aria-expanded', 'false');
      s.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!el.card.classList.contains('is-done')) { onCardTap(); return; }
        notes.viaKeyboard = e.detail === 0;
        openNote(s);
      });
    });
    // Tap the note (or anywhere else) to put it away. Scrolling is never blocked.
    document.addEventListener('click', function (e) {
      if (!notes.open || !e.target.closest) return;
      if (e.target.closest('.secret')) return;        // the secret's own tap handles it
      notes.viaKeyboard = e.detail === 0 && !!e.target.closest('.note');
      closeNote();
    });
  }

  /* ---------- The love meter ---------- */
  var meter = { token: 0, running: false, done: false, value: 0 };
  var METER_STEPS = [[10, 'Hmm...'], [30, 'More than that!'], [50, 'Still not enough!'], [80, 'Keep going...'], [100, "Wait... there's more!"]];
  var METER_OVER = [150, 500, 1000, 9999];

  function meterLevel(pct) {
    var liquid = $('.fh-liquid', el.lmArt);
    if (liquid) liquid.style.transform = 'translateY(' + (46 - 88 * clamp(pct, 0, 100) / 100) + 'px)';
  }
  function meterText(v) {
    el.lmPct.classList.toggle('is-infinite', v === Infinity);
    el.lmPct.textContent = v === Infinity ? '∞' : Math.round(v) + '%';
  }
  function tweenMeter(from, to, ms, tok) {
    var t0 = performance.now();
    return frames(function (dt, now) {
      if (tok !== meter.token) return false;
      var k = easeOut(clamp((now - t0) / ms, 0, 1));
      var v = lerp(from, to, k);
      meter.value = v;
      meterText(v);
      meterLevel(v);
      if (k >= 1) return false;
    });
  }
  function meterLabel(text) {
    el.lmLabel.textContent = text;
    if (!text) return;
    if (reduced) animate(el.lmLabel, [{ opacity: 0 }, { opacity: 1 }], { duration: 250, fill: 'none' });
    else animate(el.lmLabel, [{ opacity: 0, transform: 'translateY(8px) scale(.85)' }, { opacity: 1, transform: 'none' }], { duration: SPRING_SNAP.duration, easing: SPRING_SNAP.easing, fill: 'none' });
  }
  function shake(node, strength, ms) {
    if (reduced) return;
    var s = strength;
    animate(node, [
      { transform: 'rotate(0deg)' }, { transform: 'rotate(' + (-s) + 'deg) translateX(-1px)' }, { transform: 'rotate(' + s + 'deg) translateX(1px)' },
      { transform: 'rotate(' + (-s * 0.8) + 'deg)' }, { transform: 'rotate(' + (s * 0.6) + 'deg)' }, { transform: 'rotate(0deg)' }
    ], { duration: ms || 420, easing: 'linear', fill: 'none' });
  }
  function grow(scale, ms) {
    if (reduced) return;
    var cur = meter.scale || 1;
    meter.scale = scale;
    animate(el.lmArt, [{ transform: 'scale(' + cur + ')' }, { transform: 'scale(' + scale + ')' }], { duration: ms || SPRING_POP.duration, easing: SPRING_POP.easing, fill: 'forwards' });
  }

  async function startMeter() {
    if (meter.running || meter.done) return;
    meter.running = true;
    var tok = ++meter.token, my = run;
    music.autoStart();
    el.meter.classList.add('is-measuring');
    el.lmStart.blur();
    meterText(0); meterLevel(0);
    pop(el.lmHeart, { from: 'scale(.6)', spring: SPRING_SOFT });
    var R = reduced;
    var stay = function (ms) { return sleep(R ? ms * 0.6 : ms); };
    var alive = function () { return tok === meter.token && my === run; };
    // keep it in view
    later(function () { scrollIntoViewSoft(el.lmSkip, scenes.letter); }, 120);

    var cur = 0;
    for (var i = 0; i < METER_STEPS.length; i++) {
      await tweenMeter(cur, METER_STEPS[i][0], 620, tok);
      if (!alive()) return;
      cur = METER_STEPS[i][0];
      sfx.tick(i * 2);
      meterLabel(METER_STEPS[i][1]);
      if (cur === 100) { shake(el.lmHeart, 3); }
      await stay(cur === 100 ? 1100 : 720);
      if (!alive()) return;
    }
    // It goes past the limit…
    meterLabel('');
    for (var j = 0; j < METER_OVER.length; j++) {
      grow(1 + 0.07 * (j + 1), 380);
      shake(el.lmHeart, 3 + j * 2, 380);
      sfx.tick(10 + j * 2);
      var c = centerOf(el.lmHeart);
      sky.burst(c.x, c.y, { count: 4 + j * 2, speed: 150, minSize: 7, maxSize: 12, sparkles: 0.5 });
      await tweenMeter(cur, METER_OVER[j], 360, tok);
      if (!alive()) return;
      cur = METER_OVER[j];
      await stay(220);
      if (!alive()) return;
    }
    finishMeter(tok, false);
  }

  function finishMeter(tok, skipped) {
    if (meter.done) return;
    meter.done = true;
    meter.running = false;
    meter.token++;
    meterText(Infinity);
    meterLevel(100);
    var my = run;
    var c = centerOf(el.lmHeart);
    if (!reduced) {
      var cur = meter.scale || 1;
      meter.scale = 1.12;
      animate(el.lmArt, [{ transform: 'scale(' + cur + ')' }, { transform: 'scale(1.42)', offset: 0.3 }, { transform: 'scale(1.12)' }], { duration: SPRING_BOUNCY.duration + 200, easing: SPRING_BOUNCY.easing, fill: 'forwards' });
      shake(el.lmHeart, 6, 520);
    }
    sky.burst(c.x, c.y, { count: skipped ? 18 : 34, speed: 330, minSize: 9, maxSize: 22, sparkles: 0.4 });
    later(function () { sky.burst(c.x, c.y, { count: 14, speed: 200, minSize: 8, maxSize: 14, sparkles: 0.85 }); }, 160);
    music.chime();
    sfx.sparkle();
    el.meter.classList.add('is-done');
    rise(el.lmFinal1, { delay: skipped ? 150 : 650, duration: 1000, y: 10 });
    later(function () {
      if (my !== run) return;
      write(el.lmFinal2, { duration: 1500 });
      scrollIntoViewSoft(el.lmFinal2, scenes.letter);
    }, skipped ? 900 : 2100);
  }

  function skipMeter() {
    if (!meter.running) return;
    finishMeter(meter.token, true);
  }

  function scrollIntoViewSoft(node, scroller) {
    var r = node.getBoundingClientRect();
    var h = scroller.clientHeight;
    if (r.bottom > h - 24) scroller.scrollBy({ top: r.bottom - h + 60, behavior: reduced ? 'auto' : 'smooth' });
  }

  function resetMeter() {
    meter.token++;
    meter.running = false; meter.done = false; meter.value = 0; meter.scale = 1;
    el.meter.classList.remove('is-shown', 'is-measuring', 'is-done');
    el.lmLabel.textContent = '';
    meterText(0); meterLevel(0);
  }

  /* ================================================================== *
   * Scene 4 — hold to hug
   * ================================================================== */
  var hug = {
    rig: null, p: 0, holding: false, auto: false, phase: 'idle', looping: false,
    beatAt: 0, floatAt: 0, restUntil: 0, count: 0, ready: false, wordsShown: false
  };

  function makeHugRig(svg) {
    var L = Art.HUG_LAYOUT;
    var him = $('.hr-him', svg), her = $('.hr-her', svg);
    var armsHim = $('.hr-arms-him', svg), armsHer = $('.hr-arms-her', svg);
    var innerHim = $('.hr-inner', him), innerHer = $('.hr-inner', her);
    var wraps = [armsHim, armsHer].map(function (g) {
      var paths = $$('.hr-wrap path', g);
      var len = paths[0].getTotalLength ? paths[0].getTotalLength() : 90;
      paths.forEach(function (p) { p.style.strokeDasharray = (len + 2) + ' ' + (len + 40); });
      return { group: $('.hr-wrap', g), paths: paths, pad: $('.hr-pad', g), len: len + 2 };
    });
    function face(g) {
      return { open: $('.h-eyes', g), happy: $('.h-eyes-happy', g), cheeks: $('.h-cheeks', g), blush: $('.h-blush', g), mouthOpen: $('.h-mouth-open', g), mouth: $('.h-mouth', g) };
    }
    var fHim = face(him), fHer = face(her);
    function set(p) {
      var e = easeInOut(clamp(p, 0, 1));
      var gap = 28 * (1 - e);
      him.style.transform = 'translateX(' + (-gap).toFixed(2) + 'px) rotate(' + (L.him.rotate * e).toFixed(2) + 'deg)';
      her.style.transform = 'translateX(' + gap.toFixed(2) + 'px) rotate(' + (L.her.rotate * e).toFixed(2) + 'deg)';
      armsHim.style.transform = 'translateX(' + (-gap).toFixed(2) + 'px) rotate(' + (L.him.rotate * (e - 1)).toFixed(2) + 'deg)';
      armsHer.style.transform = 'translateX(' + gap.toFixed(2) + 'px) rotate(' + (L.her.rotate * (e - 1)).toFixed(2) + 'deg)';
      var reach = easeOut(clamp(p / 0.5, 0, 1));
      var innerFade = 1 - clamp((p - 0.5) / 0.12, 0, 1);
      innerHim.style.transform = 'rotate(' + (-40 * reach).toFixed(2) + 'deg)';
      innerHer.style.transform = 'rotate(' + (40 * reach).toFixed(2) + 'deg)';
      innerHim.style.opacity = innerHer.style.opacity = innerFade.toFixed(3);
      var q = easeOut(clamp((p - 0.45) / 0.5, 0, 1));
      wraps.forEach(function (w) {
        w.group.style.opacity = q > 0.001 ? '1' : '0';
        w.paths.forEach(function (path) { path.style.strokeDashoffset = (w.len * (1 - q)).toFixed(2); });
        w.pad.style.opacity = clamp((q - 0.85) / 0.15, 0, 1).toFixed(3);
      });
      var closed = clamp((p - 0.58) / 0.22, 0, 1);
      var look = clamp(p / 0.12, 0, 1) * (1 - closed);
      [[fHim, 1], [fHer, -1]].forEach(function (pair) {
        var f = pair[0];
        f.open.style.opacity = (1 - closed).toFixed(3);
        f.open.style.translate = (2.6 * pair[1] * look).toFixed(2) + 'px 0px';
        f.happy.style.opacity = closed.toFixed(3);
        f.blush.style.opacity = (clamp((p - 0.2) / 0.5, 0, 1) * 0.95).toFixed(3);
        f.cheeks.style.transform = 'scale(' + (1 + 0.25 * e).toFixed(3) + ')';
      });
    }
    return { set: set, svg: svg };
  }

  function hugApply(p) {
    hug.p = p;
    if (hug.rig) hug.rig.set(p);
    var liquid = $('.fh-liquid', el.hugHeart);
    if (liquid) liquid.style.transform = 'translateY(' + (46 - 88 * clamp(p, 0, 1)) + 'px)';
    el.warm.style.opacity = (0.9 * easeInOut(clamp(p, 0, 1))).toFixed(3);
  }

  function hugStart(auto) {
    if (state.scene !== 'hug' || busy || !hug.ready) return;
    music.autoStart();
    if (hug.phase === 'done') {
      // Still hugging: a tight little squeeze, and they keep holding on.
      hug.restUntil = performance.now() + 5000;
      sfx.heartbeat();
      if (!reduced) animate($('svg', el.hugStage), [{ transform: 'none' }, { transform: 'scale(1.04, .96)' }, { transform: 'none' }], { duration: 520, easing: EASE_IN_OUT, fill: 'none' });
      var r0 = el.hugStage.getBoundingClientRect();
      sky.floatUp(r0.left + r0.width / 2, r0.top + r0.height * 0.4, { count: 4, spread: 40, stagger: 0.3 });
      return;
    }
    if (hug.wordsShown) { hug.wordsShown = false; hideHugWords(); }
    hug.phase = 'filling';
    hug.holding = !auto;
    hug.auto = !!auto || hug.auto;
    el.hugHeart.classList.add('is-holding');
    if (!hug.looping) hugLoop();
  }
  function hugRelease() {
    hug.holding = false;
    if (!hug.auto) el.hugHeart.classList.remove('is-holding');
    if (hug.phase === 'filling' && !hug.auto && hug.p < 0.12) {
      // A quick tap: nudge her to hold it instead.
      if (!reduced) animate(el.hugInstruction, [{ transform: 'none' }, { transform: 'scale(1.06)' }, { transform: 'none' }], { duration: 420, fill: 'none' });
    }
  }

  function hugLoop() {
    hug.looping = true;
    var my = run;
    var FILL = 3.0, DRAIN = 1.1;
    frames(function (dt, now) {
      if (state.scene !== 'hug') { hug.looping = false; return false; }
      var filling = hug.phase === 'filling' && (hug.holding || hug.auto);
      if (filling) {
        hugApply(Math.min(1, hug.p + dt / FILL));
        if (now - hug.beatAt > 820) { hug.beatAt = now; sfx.heartbeat(); }
        if (now - hug.floatAt > lerp(380, 120, hug.p)) {
          hug.floatAt = now;
          var r = el.hugStage.getBoundingClientRect();
          sky.floatUp(r.left + r.width * rand(0.25, 0.75), r.top + r.height * rand(0.35, 0.7), { count: 1, spread: 10 });
        }
        if (hug.p >= 1) { hugComplete(my); }
      } else if (hug.phase === 'filling' || hug.phase === 'relaxing') {
        hugApply(Math.max(0, hug.p - dt / (hug.phase === 'relaxing' ? 2.6 : DRAIN)));
        if (hug.p <= 0) { hug.phase = hug.phase === 'relaxing' ? 'rested' : 'idle'; hug.looping = false; return false; }
      } else if (hug.phase === 'done') {
        if (now > hug.restUntil) hug.phase = 'relaxing';
      } else { hug.looping = false; return false; }
    });
  }

  async function hugComplete(my) {
    hug.phase = 'done';
    hug.holding = false; hug.auto = false;
    hug.count++;
    hug.wordsShown = true;
    hug.restUntil = performance.now() + 6500;
    el.hugHeart.classList.remove('is-holding');
    el.hugStage.setAttribute('data-hugs', String(hug.count));
    music.chime();
    var r = el.hugStage.getBoundingClientRect();
    sky.burst(r.left + r.width * 0.5, r.top + r.height * 0.3, { count: 18, speed: 210, minSize: 9, maxSize: 18 });
    sky.floatUp(r.left + r.width * 0.5, r.top + r.height * 0.45, { count: 8, spread: 60, stagger: 0.6 });
    var hc = centerOf(el.hugHeart);
    sky.burst(hc.x, hc.y, { count: 10, speed: 150, sparkles: 0.8, minSize: 7, maxSize: 12 });
    if (!reduced) {
      animate($('svg', el.hugStage), [{ transform: 'scale(1.05, .95)' }, { transform: 'none' }], { duration: SPRING_BOUNCY.duration, easing: SPRING_BOUNCY.easing, fill: 'none' });
      animate($('.hug-heart-art', el.hugHeart), [{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: SPRING_BOUNCY.duration, easing: SPRING_BOUNCY.easing, fill: 'none' });
    }
    // The words, one after another.
    fadeOut(el.hugInstruction, { duration: 400 });
    el.hugMsg1.classList.add('is-shown');
    await done(rise(el.hugMsg1, { delay: 200, duration: 900, y: 10 }));
    if (my !== run || hug.phase !== 'done' && hug.phase !== 'relaxing') return;
    await sleep(reduced ? 1600 : 2300);
    if (my !== run || hug.phase === 'filling') return;
    fadeOut(el.hugMsg1, { duration: 500 });
    el.hugPair.classList.add('is-shown');
    animate(el.hugPair, [{ opacity: 1 }, { opacity: 1 }], { duration: 10 });
    rise(el.hugMsg2, { delay: 350, duration: 1100, y: 10 });
    rise(el.hugMsg3, { delay: 1500, duration: 1000, y: 8 });
    later(function () { if (my === run) scrollIntoViewSoft(el.hugMsg3, scenes.hug); }, 1700);
  }

  function hideHugWords() {
    [el.hugMsg1, el.hugMsg2, el.hugMsg3].forEach(function (n) { fadeOut(n, { duration: 300 }); });
    later(function () { el.hugMsg1.classList.remove('is-shown'); el.hugPair.classList.remove('is-shown'); }, 320);
    rise(el.hugInstruction, { duration: 500, y: 6 });
  }

  async function playHug(my) {
    var R = reduced;
    sky.setMood('hug');
    sky.confetti({ count: 64 });
    hugApply(0);
    var svg = $('svg', el.hugStage);
    animate(el.hugStage, [{ opacity: 0 }, { opacity: 1 }], { duration: R ? 600 : 200 });
    if (!R) {
      // Two little bears hop toward each other…
      var runH = $('.hr-run-him', svg), runR = $('.hr-run-her', svg);
      var RUN = 1900, HOP = 320, hops = Math.round(RUN / HOP);
      var runOpts = { duration: RUN, easing: 'cubic-bezier(.25, .55, .3, 1)' };
      var a1 = animate(runH, [{ transform: 'translateX(-300px)' }, { transform: 'translateX(0px)' }], runOpts);
      animate(runR, [{ transform: 'translateX(300px)' }, { transform: 'translateX(0px)' }], runOpts);
      [$('.hr-run-him .hr-hop', svg), $('.hr-run-her .hr-hop', svg)].forEach(function (h, i) {
        animate(h, [
          { transform: 'translateY(0px) rotate(0deg)', easing: 'cubic-bezier(.25, .7, .45, 1)' },
          { transform: 'translateY(-16px) rotate(' + (i ? -5 : 5) + 'deg)', easing: 'cubic-bezier(.55, 0, .75, .3)' },
          { transform: 'translateY(0px) rotate(0deg)' }
        ], { duration: HOP, iterations: hops, easing: 'linear', fill: 'none' });
      });
      await done(a1);
      if (my !== run) return;
      // …and look at each other, a little shy.
      await frames(function () {
        hugApply(Math.min(0.1, hug.p + 0.01));
        if (hug.p >= 0.1) return false;
      });
      if (my !== run) return;
      later(function () { if (my === run && hug.phase === 'idle') { hugApply(0.04); } }, 900);
    }
    music.chime();
    var sr = el.hugStage.getBoundingClientRect();
    sky.burst(sr.left + sr.width * 0.5, sr.top + sr.height * 0.3, { count: 10, speed: 160, minSize: 8, maxSize: 16 });

    await done(pop(el.hugHeart, { spring: SPRING_BOUNCY, from: 'translateY(20px) scale(.5)' }));
    if (my !== run) return;
    hug.ready = true;
    await done(rise(el.hugInstruction, { duration: 900, y: 10 }));
    if (my !== run) return;
    rise(el.hugTap, { duration: 700, y: 6 });
    await sleep(R ? 600 : 2200);
    if (my !== run) return;
    el.toGift.classList.add('is-shown');
    pop(el.toGift, { spring: SPRING_POP, from: 'translateY(14px) scale(.88)' });
  }

  function bindHug() {
    var h = el.hugHeart;
    h.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      try { h.setPointerCapture(e.pointerId); } catch (err) {}
      hugStart(false);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { h.addEventListener(ev, hugRelease); });
    h.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    h.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hugStart(true); }
    });
    el.hugTap.addEventListener('click', function () { hugStart(true); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) hugRelease(); });
  }

  function resetHug() {
    hug.p = 0; hug.holding = false; hug.auto = false; hug.phase = 'idle'; hug.looping = false; hug.count = 0; hug.ready = false; hug.wordsShown = false;
    hugApply(0);
    el.hugStage.removeAttribute('data-hugs');
    el.hugHeart.classList.remove('is-holding');
    el.hugMsg1.classList.remove('is-shown');
    el.hugPair.classList.remove('is-shown');
    el.toGift.classList.remove('is-shown');
    el.warm.style.opacity = '0';
  }

  /* ================================================================== *
   * Scene 5 — the little box of lambing
   * ================================================================== */
  var gift = { open: false, opening: false, ready: false };
  var cv = { open: false, token: 0, bear: null, from: null };

  async function playGift(my) {
    sky.setMood('gift');
    write(el.giftCaption, { duration: 1500 });
    if (reduced) animate(el.giftBox, [{ opacity: 0 }, { opacity: 1 }], { duration: 600 });
    else animate(el.giftBox, [
      { opacity: 0, transform: 'translateY(60px) scale(.7) rotate(-6deg)' },
      { opacity: 1, offset: 0.3 },
      { opacity: 1, transform: 'none' }
    ], { duration: SPRING_FLOAT.duration + 200, easing: SPRING_FLOAT.easing, delay: 250 });
    await sleep(reduced ? 500 : 1500);
    if (my !== run) return;
    el.giftBox.classList.add('is-wiggling');
    gift.ready = true;
    await done(rise(el.giftHint, { y: 8, duration: 800 }));
    if (my !== run) return;
    el.giftHint.classList.add('is-pulsing');
    await sleep(reduced ? 800 : 3200);
    if (my !== run || state.scene !== 'gift') return;
    showToFinale();
  }

  function showToFinale() {
    if (el.toFinale.classList.contains('is-shown')) return;
    el.toFinale.classList.add('is-shown');
    pop(el.toFinale, { spring: SPRING_POP, from: 'translateY(14px) scale(.88)' });
  }

  async function onGiftTap() {
    if (gift.open || gift.opening || !gift.ready || state.scene !== 'gift') return;
    gift.opening = true;
    var my = run, R = reduced;
    music.autoStart();
    el.giftBox.classList.remove('is-wiggling');
    el.giftHint.classList.remove('is-pulsing');
    fadeOut(el.giftHint, { duration: 400 });
    var svg = $('svg', el.giftBox);
    var q = function (c) { return $('.' + c, svg); };

    // 1. The ribbon unties…
    sfx.whoosh();
    var d = R ? 300 : 760;
    animate(q('gb-loop-l'), [
      { transform: 'none', opacity: 1 },
      { transform: 'rotate(-30deg) translate(-4px, 2px)', opacity: 1, offset: 0.35 },
      { transform: 'translate(-34px, 46px) rotate(-80deg) scale(.7)', opacity: 0 }
    ], { duration: d, easing: EASE_IN_OUT });
    animate(q('gb-loop-r'), [
      { transform: 'none', opacity: 1 },
      { transform: 'rotate(30deg) translate(4px, 2px)', opacity: 1, offset: 0.35 },
      { transform: 'translate(34px, 46px) rotate(80deg) scale(.7)', opacity: 0 }
    ], { duration: d, easing: EASE_IN_OUT });
    animate(q('gb-tail-l'), [{ transform: 'none', opacity: 1 }, { transform: 'translate(-26px, 30px) rotate(-30deg)', opacity: 0 }], { duration: d, easing: EASE_IN });
    animate(q('gb-tail-r'), [{ transform: 'none', opacity: 1 }, { transform: 'translate(26px, 30px) rotate(30deg)', opacity: 0 }], { duration: d, easing: EASE_IN });
    animate(q('gb-knot'), [{ opacity: 1 }, { opacity: 0 }], { duration: d * 0.6, delay: d * 0.3 });
    animate($('.gb-bow > ellipse:last-child', svg), [{ opacity: 0.5 }, { opacity: 0 }], { duration: d * 0.6, delay: d * 0.3 });
    animate(q('gb-strap'), [{ transform: 'scaleY(1)', opacity: 1 }, { transform: 'scaleY(0)', opacity: 0.4 }], { duration: d * 0.8, delay: d * 0.45, easing: EASE_IN_OUT });
    animate(q('gb-strap-lid'), [{ opacity: 1 }, { opacity: 0 }], { duration: d * 0.5, delay: d * 0.4 });
    await sleep(d * 1.05);
    if (my !== run) return;

    // 2. …the lid pops open, and a warm light spills out.
    sfx.pop();
    music.chime();
    animate(q('gb-lid'), R ? [{ opacity: 1 }, { opacity: 0.0 }] : [
      { transform: 'none' },
      { transform: 'translateY(-78px) rotate(-18deg)', offset: 0.45 },
      { transform: 'translate(-6px, -58px) rotate(-12deg)' }
    ], { duration: R ? 400 : SPRING_POP.duration + 300, easing: R ? 'ease-out' : SPRING_POP.easing });
    animate(q('gb-inside'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    animate(q('gb-glow'), R ? [{ opacity: 0 }, { opacity: 0.7 }] : [
      { opacity: 0, transform: 'scale(.5)' },
      { opacity: 1, transform: 'scale(1.05)', offset: 0.5 },
      { opacity: 0.75, transform: 'scale(1)' }
    ], { duration: 900, easing: EASE_OUT });
    var br = el.giftBox.getBoundingClientRect();
    var ox = br.left + br.width / 2, oy = br.top + br.height * 0.42;
    sky.burst(ox, oy, { count: 22, speed: 260, minSize: 8, maxSize: 18, sparkles: 0.55, lift: 140 });
    sky.twinkle([{ x: ox - 60, y: oy - 30 }, { x: ox + 64, y: oy - 22 }, { x: ox - 24, y: oy - 70 }, { x: ox + 30, y: oy - 80 }, { x: ox, y: oy - 40 }], { stagger: 0.08 });

    // 3. Three little coupons fly out and land below.
    el.coupons.classList.add('is-shown');
    var rects = el.couponBtns.map(function (c) { return c.getBoundingClientRect(); });
    el.couponBtns.forEach(function (c, i) {
      var r = rects[i];
      var dx = ox - (r.left + r.width / 2), dy = oy - (r.top + r.height / 2);
      if (R) { animate(c, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: i * 120 }); return; }
      animate(c, [
        { opacity: 0, transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.2) rotate(' + (i - 1) * 30 + 'deg)' },
        { opacity: 1, transform: 'translate(' + (dx * 0.5) + 'px,' + (dy - 90) + 'px) scale(.75) rotate(' + (i - 1) * -12 + 'deg)', offset: 0.42 },
        { opacity: 1, transform: 'none' }
      ], { duration: 1150, delay: 120 + i * 170, easing: 'cubic-bezier(.3, .7, .3, 1.08)' });
    });
    later(sfx.rustle, 300);
    await sleep(R ? 500 : 1500);
    if (my !== run) return;
    gift.open = true;
    gift.opening = false;
    el.giftBox.classList.add('is-open');
    el.giftBox.setAttribute('aria-label', 'The gift box is open');
    later(function () { if (my === run) scrollIntoViewSoft(el.toFinale.classList.contains('is-shown') ? el.toFinale : el.coupons, scenes.gift); }, 200);
    await sleep(reduced ? 200 : 1200);
    if (my !== run) return;
    showToFinale();
  }

  function resetGift() {
    gift.open = false; gift.opening = false; gift.ready = false;
    closeCoupon(true);
    el.giftBox.classList.remove('is-wiggling', 'is-open');
    el.giftBox.setAttribute('aria-label', 'Open the gift box');
    el.giftHint.classList.remove('is-pulsing');
    el.coupons.classList.remove('is-shown');
    el.couponBtns.forEach(function (c) { c.classList.remove('is-redeemed'); });
    el.toFinale.classList.remove('is-shown');
  }

  /* ---------- Coupons ---------- */
  var COUPONS = {
    kiss: { no: '01', title: 'Kiss', top: '#ffd9e4' },
    hug: { no: '02', title: 'Hug', top: '#ffe2cf' },
    secret: { no: '03', title: 'Secret', top: '#ece0ff' }
  };

  async function openCoupon(btn) {
    if (cv.open || !gift.open) return;
    var kind = btn.getAttribute('data-coupon');
    var info = COUPONS[kind];
    cv.open = true;
    cv.from = btn;
    var tok = ++cv.token, my = run;
    var alive = function () { return tok === cv.token && my === run && cv.open; };
    btn.classList.add('is-redeemed');
    music.autoStart();
    sfx.rustle();

    el.cvCard.style.setProperty('--c-top', info.top);
    el.cvKicker.textContent = 'Coupon No. ' + info.no;
    el.cvTitle.textContent = info.title;
    el.cvArt.innerHTML = '';
    el.cvText.innerHTML = '';
    el.cv.setAttribute('data-kind', kind);
    el.cv.hidden = false;

    var b = btn.getBoundingClientRect(), c = el.cvCard.getBoundingClientRect();
    var dx = b.left + b.width / 2 - (c.left + c.width / 2), dy = b.top + b.height / 2 - (c.top + c.height / 2);
    var s = Math.max(0.2, b.width / c.width);
    animate($('.cv-backdrop', el.cv), [{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
    if (reduced) animate(el.cvCard, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    else animate(el.cvCard, [
      { opacity: 0, transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ') rotate(-8deg)' },
      { opacity: 1, offset: 0.25 },
      { opacity: 1, transform: 'none' }
    ], { duration: SPRING_SOFT.duration + 150, easing: SPRING_SOFT.easing });
    el.cvClose.focus({ preventScroll: true });
    await sleep(reduced ? 250 : 450);
    if (!alive()) return;

    if (kind === 'kiss') {
      var wrap = document.createElement('button');
      wrap.type = 'button';
      wrap.className = 'bear-btn';
      wrap.setAttribute('aria-label', 'Tap for another kiss');
      wrap.innerHTML = '<span class="bear-bounce">' + Art.rigBear({ variant: 'him' }) + '</span>';
      el.cvArt.appendChild(wrap);
      var bear = cv.bear = makeBear($('svg', wrap), {});
      bear.wake();
      pop(wrap, { from: 'translateY(16px) scale(.8)', spring: SPRING_SOFT });
      var blow = function () {
        if (!alive()) return;
        var m = bear.mouthPoint();
        sfx.kiss();
        sky.floatUp(m.x + 22, m.y - 4, { count: 4, spread: 12, vx: 50, minRise: 70, maxRise: 120, minSize: 12, maxSize: 21, stagger: 0.25 });
      };
      var kisses = 0;
      var kissMore = async function () {
        while (kisses < 3 && alive()) {
          kisses++;
          var d = bear.play('kiss', blow);
          await sleep(d + 120);
        }
      };
      wrap.addEventListener('click', function () { if (alive() && !bear.busy()) bear.play('kiss', blow); });
      await sleep(300);
      kissMore();
      await sleep(reduced ? 600 : 1500);
      if (!alive()) return;
      addCvLine('<p class="cv-line-big">MWAAAAH! Isa pa? Unlimited naman \'yan.</p>');
    } else if (kind === 'hug') {
      el.cvArt.innerHTML = Art.hugBears({ heart: true });
      var hs = $('svg', el.cvArt);
      pop(hs, { from: 'translateY(16px) scale(.8)', spring: SPRING_SOFT });
      if (!reduced) animate(hs, [
        { transform: 'none' }, { transform: 'scale(1.06, .94)', offset: 0.12 }, { transform: 'scale(.98, 1.02)', offset: 0.24 },
        { transform: 'none', offset: 0.36 }, { transform: 'rotate(-2deg)', offset: 0.6 }, { transform: 'rotate(2deg)', offset: 0.84 }, { transform: 'none' }
      ], { duration: 2400, delay: 500, iterations: Infinity, easing: 'ease-in-out', fill: 'none' });
      hs.style.transformOrigin = '50% 92%';
      later(function () {
        if (!alive()) return;
        var r = hs.getBoundingClientRect();
        sky.floatUp(r.left + r.width / 2, r.top + r.height * 0.3, { count: 6, spread: 50, stagger: 0.5 });
      }, 700);
      await sleep(reduced ? 400 : 900);
      if (!alive()) return;
      addCvLine('<p class="cv-line">One unlimited hug, redeemable anytime, especially kapag pagod ka na.</p>');
    } else {
      var lines =
        '<div class="secret-lines">' +
          '<p class="sl-1">May aaminin ako...</p>' +
          '<p class="sl-2">Crush pa rin kita.</p>' +
          '<p class="sl-3">Kahit girlfriend na kita,<br>kinikilig pa rin ako sa\'yo. <span class="heart-glyph">♡</span></p>' +
        '</div>';
      var n = buildNote(lines, '#fff6e6');
      el.cvArt.appendChild(n);
      await unfold(n, my);
      if (!alive()) return;
      var ls = $$('.secret-lines p', n);
      for (var i = 0; i < ls.length; i++) {
        await done(write(ls[i], { duration: i === 2 ? 1700 : 1100 }));
        if (!alive()) return;
        if (i === 1) {
          var r2 = ls[i].getBoundingClientRect();
          sky.burst(r2.left + r2.width / 2, r2.top + r2.height / 2, { count: 8, speed: 120, minSize: 8, maxSize: 13, sparkles: 0.4 });
          sfx.pop();
        }
        if (i < ls.length - 1) await sleep(reduced ? 600 : 1300);
        if (!alive()) return;
      }
      var r3 = ls[2].getBoundingClientRect();
      sky.floatUp(r3.left + r3.width / 2, r3.top, { count: 5, spread: 40, stagger: 0.4 });
      music.chime();
    }
  }

  function addCvLine(html) {
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    var p = wrap.firstChild;
    el.cvText.appendChild(p);
    rise(p, { duration: 800, y: 8 });
  }

  function closeCoupon(instant) {
    if (!cv.open) { el.cv.hidden = true; return; }
    cv.open = false;
    cv.token++;
    if (cv.bear) { cv.bear.sleep(); cv.bear = null; }
    var from = cv.from;
    var finish = function () {
      el.cv.hidden = true;
      el.cvArt.innerHTML = '';
      el.cvText.innerHTML = '';
    };
    if (instant || reduced) { finish(); }
    else {
      var a = el.cvCard.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(16px) scale(.9)' }], { duration: 240, easing: EASE_IN, fill: 'forwards' });
      $('.cv-backdrop', el.cv).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
      done(a).then(function () {
        if (cv.open) return;
        finish();
        el.cvCard.getAnimations().forEach(function (x) { x.cancel(); });
        $('.cv-backdrop', el.cv).getAnimations().forEach(function (x) { x.cancel(); });
      });
    }
    if (from && !instant) from.focus({ preventScroll: true });
  }

  function bindGift() {
    el.giftBox.addEventListener('click', onGiftTap);
    el.couponBtns.forEach(function (c) {
      c.addEventListener('click', function () { openCoupon(c); });
      bindPress(c, 0.94);
    });
    $$('[data-close]', el.cv).forEach(function (n) { n.addEventListener('click', function () { closeCoupon(); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (cv.open) closeCoupon();
      else if (notes.open) { notes.viaKeyboard = true; closeNote(); }
    });
    // keep keyboard focus inside the open coupon
    el.cv.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !cv.open) return;
      var f = $$('button', el.cvCard);
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  /* ================================================================== *
   * Scene 6 — under the stars
   * ================================================================== */
  function toNight(on, ms) {
    document.body.classList.toggle('is-night', on);
    var dur = ms || 3600;
    if (on) {
      animate(el.dusk, [{ opacity: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 1 }], { duration: dur, easing: 'ease-in-out' });
      animate(el.night, [{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1 }], { duration: dur, easing: 'ease-in-out' });
      sky.setMood('night');
    } else {
      animate(el.night, [{ opacity: 1 }, { opacity: 0 }], { duration: dur * 0.6, easing: 'ease-in-out' });
      animate(el.dusk, [{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: dur, easing: 'ease-in-out' });
    }
  }

  function constellationParts() {
    var svg = $('svg', el.constellation);
    return { svg: svg, stars: $$('.c-star', svg), line: $('.c-line', svg), fill: $('.c-fill', svg) };
  }

  function resetConstellation() {
    var c = constellationParts();
    var len = c.line.getTotalLength ? c.line.getTotalLength() : 600;
    c.line.style.strokeDasharray = len + ' ' + len;
    c.line.style.strokeDashoffset = String(len);
    c.stars.forEach(function (s) { s.style.opacity = '0'; });
    c.fill.style.opacity = '0';
    el.constellation.classList.remove('is-glowing');
    return c;
  }

  /** The stars appear one by one, joined by a line, until they make a heart. */
  function drawConstellation(totalMs, my) {
    var c = resetConstellation();
    var len = parseFloat(c.line.style.strokeDasharray) || 600;
    var n = c.stars.length;
    c.stars.forEach(function (s, i) {
      later(function () {
        if (my !== run) return;
        s.style.opacity = '';
        if (reduced) animate(s, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'none' });
        else animate(s, [{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'scale(1.5)', offset: 0.4 }, { opacity: 1, transform: 'none' }], { duration: 700, easing: EASE_OUT, fill: 'none' });
      }, (i / n) * totalMs);
    });
    var t0 = performance.now();
    return frames(function (dt, now) {
      var k = clamp((now - t0) / (totalMs + 300), 0, 1);
      c.line.style.strokeDashoffset = (len * (1 - k)).toFixed(1);
      if (k >= 1) return false;
    });
  }

  function glowConstellation() {
    var c = constellationParts();
    c.fill.style.opacity = '0.85'; // stays lit even when the glow loop is off (reduced motion)
    animate(c.fill, [{ opacity: 0 }, { opacity: 0.85 }], { duration: 1400, easing: EASE_OUT, fill: 'none' });
    later(function () { el.constellation.classList.add('is-glowing'); }, 1400);
    if (!reduced) animate(c.svg, [{ transform: 'none' }, { transform: 'scale(1.08)', offset: 0.4 }, { transform: 'none' }], { duration: 1400, easing: EASE_IN_OUT, fill: 'none' });
    var r = el.constellation.getBoundingClientRect();
    var pts = c.stars.map(function (s) { var b = s.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    sky.twinkle(pts, { stagger: 0.04, minSize: 14, maxSize: 24 });
    sky.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 12, speed: 160, minSize: 8, maxSize: 14, sparkles: 0.9 });
    sfx.sparkle();
  }

  function leanBears(instant) {
    var svg = $('svg', el.skyBears);
    var him = $('.sb-him', svg), her = $('.sb-her', svg);
    var o = { duration: instant || reduced ? 400 : 2200, easing: EASE_IN_OUT };
    if (reduced) return;
    animate(him, [{ transform: 'none' }, { transform: 'rotate(5deg) translateX(3px)' }], o);
    animate(her, [{ transform: 'none' }, { transform: 'rotate(-9deg) translateX(-7px)' }], o);
    animate($('.s-blush', her), [{ opacity: 0 }, { opacity: 0.8 }], o);
    animate($('.s-blush', him), [{ opacity: 0 }, { opacity: 0.6 }], o);
  }

  async function playFinale(my, quick) {
    var R = reduced;
    state.finaleSeen = true;
    if (quick) {
      // Back from more lambing: the stars are already a heart.
      var c = resetConstellation();
      c.line.style.strokeDashoffset = '0';
      c.stars.forEach(function (s) { s.style.opacity = ''; });
      c.fill.style.opacity = '0.85';
      el.constellation.classList.add('is-glowing');
      animate(el.constellation, [{ opacity: 0 }, { opacity: 1 }], { duration: 900 });
      animate(el.finaleGround, [{ opacity: 0 }, { opacity: 1 }], { duration: 900 });
      rise(el.finaleLine, { delay: 300, duration: 900 });
      rise(el.finaleLove, { delay: 600, duration: 900 });
      rise(el.finaleAlways, { delay: 900, duration: 900 });
      later(function () { if (my === run) leanBears(true); }, 400);
      showFinaleButtons(1300);
      return;
    }
    resetConstellation();
    animate(el.constellation, [{ opacity: 0 }, { opacity: 1 }], { duration: 10 });
    animate(el.finaleGround, [{ opacity: 0 }, { opacity: 1 }], { duration: R ? 800 : 2200, delay: R ? 200 : 900, easing: EASE_OUT });
    if (!R) animate(el.skyBears, [{ transform: 'translateY(24px)' }, { transform: 'none' }], { duration: 2400, delay: 900, easing: EASE_OUT, fill: 'none' });

    await sleep(R ? 900 : 2600);
    if (my !== run) return;
    var lineHold = R ? 1800 : 2600;
    drawConstellation(R ? 4000 : (1300 + lineHold) * 3, my);

    // The words, one at a time.
    await done(rise(el.finaleStep1, { duration: 1500, y: 10 }));
    if (my !== run) return;
    await sleep(lineHold);
    if (my !== run) return;
    await done(fadeOut(el.finaleStep1, { duration: 800 }));
    if (my !== run) return;
    await done(rise(el.finaleStep2, { duration: 1500, y: 10 }));
    if (my !== run) return;
    await sleep(lineHold);
    if (my !== run) return;
    await done(fadeOut(el.finaleStep2, { duration: 800 }));
    if (my !== run) return;
    await done(rise(el.finaleLine, { duration: 1600, y: 10 }));
    if (my !== run) return;
    await sleep(R ? 800 : 1800);
    if (my !== run) return;

    // The stars become a glowing heart.
    glowConstellation();
    music.chime();
    await sleep(R ? 500 : 1300);
    if (my !== run) return;
    await done(write(el.finaleLove, { duration: 1800 }));
    if (my !== run) return;
    var lc = centerOf(el.finaleLove);
    sky.burst(lc.x, lc.y, { count: 8, speed: 140, sparkles: 0.9, minSize: 8, maxSize: 12, gravity: -20 });
    await done(rise(el.finaleAlways, { duration: 1300, y: 8 }));
    if (my !== run) return;
    leanBears(false);
    await sleep(R ? 300 : 1600);
    if (my !== run) return;
    showFinaleButtons(0);
  }

  function showFinaleButtons(delay) {
    later(function () {
      el.readAgain.classList.add('is-shown');
      el.moreLambing.classList.add('is-shown');
    }, delay);
    rise(el.readAgain, { duration: 900, y: 8, delay: delay });
    rise(el.moreLambing, { duration: 900, y: 8, delay: delay + 150 });
  }

  function resetFinale() {
    resetConstellation();
    el.readAgain.classList.remove('is-shown');
    el.moreLambing.classList.remove('is-shown');
    document.body.classList.remove('is-night');
    state.finaleSeen = false;
  }

  /* ---------- Moving between the later scenes ---------- */
  async function onOneMore() {
    if (busy) return;
    busy = true;
    var my = run;
    music.autoStart();
    closeNote(true);
    meter.token++;
    var c = centerOf(el.oneMore);
    sky.burst(c.x, c.y, { count: 18 });
    el.oneMore.classList.remove('is-beating');
    await sleep(reduced ? 100 : 350);
    if (my !== run) return;
    await crossTo('letter', 'hug', { outY: -20, onEnter: function () { playHug(my); } });
    if (my !== run) return;
    busy = false;
  }

  async function onToGift() {
    if (busy) return;
    busy = true;
    var my = run;
    var c = centerOf(el.toGift);
    sky.burst(c.x, c.y, { count: 16 });
    hug.holding = false; hug.auto = false;
    await sleep(reduced ? 100 : 300);
    if (my !== run) return;
    el.warm.animate([{ opacity: getComputedStyle(el.warm).opacity }, { opacity: 0 }], { duration: 900, fill: 'none' });
    await crossTo('hug', 'gift', { outY: -20, onEnter: function () { hug.phase = 'idle'; el.warm.style.opacity = '0'; playGift(my); } });
    if (my !== run) return;
    busy = false;
  }

  async function onToFinale() {
    if (busy || cv.open) return;
    busy = true;
    var my = run;
    var c = centerOf(el.toFinale);
    sky.burst(c.x, c.y, { count: 14, sparkles: 0.6 });
    var quick = state.finaleSeen;
    toNight(true, quick ? 2200 : 4200);
    await sleep(reduced ? 200 : 700);
    if (my !== run) return;
    await crossTo('gift', 'finale', {
      outDur: reduced ? 400 : 1100, inDur: reduced ? 500 : 1400, outY: -10, inY: 10,
      onEnter: function () { playFinale(my, quick); }
    });
    if (my !== run) return;
    busy = false;
  }

  async function onMoreLambing() {
    if (busy) return;
    busy = true;
    var my = run;
    var c = centerOf(el.moreLambing);
    sky.burst(c.x, c.y, { count: 16 });
    toNight(false, 2600);
    await crossTo('finale', 'gift', {
      outDur: reduced ? 400 : 900, inDur: reduced ? 500 : 1000,
      onEnter: function () {
        resetGift();
        el.readAgain.classList.remove('is-shown');
        el.moreLambing.classList.remove('is-shown');
        // put the finale back to its resting state for the way back
        [el.finaleStep1, el.finaleStep2, el.finaleLine, el.finaleLove, el.finaleAlways, el.readAgain, el.moreLambing, el.finaleGround, el.constellation].forEach(function (n) {
          n.getAnimations().forEach(function (a) { a.cancel(); });
        });
        $$('.sb-bear, .s-blush', el.skyBears).forEach(function (n) { n.getAnimations().forEach(function (a) { a.cancel(); }); });
        [el.giftCaption, el.giftBox, el.giftHint].forEach(function (n) { n.getAnimations().forEach(function (a) { a.cancel(); }); });
        $$('svg *', el.giftBox).forEach(function (n) { if (n.getAnimations) n.getAnimations().forEach(function (a) { a.cancel(); }); });
        el.couponBtns.forEach(function (n) { n.getAnimations().forEach(function (a) { a.cancel(); }); });
        document.body.classList.remove('is-night');
        playGift(my);
      }
    });
    if (my !== run) return;
    busy = false;
  }

  /* ---------- Replay ---------- */
  async function onReadAgain() {
    if (busy) return;
    busy = true;
    var active = scenes[state.scene] || scenes.finale;
    var a = active.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced ? 400 : 800, easing: EASE_IN_OUT, fill: 'forwards' });
    var wasNight = document.body.classList.contains('is-night');
    if (wasNight) toNight(false, 1600);
    await done(a);
    await sleep(reduced ? 0 : (wasNight ? 900 : 300));
    resetAll();
    a.cancel();
    busy = false;
    playIntro();
  }

  function resetAll() {
    run++;
    tracked.forEach(function (a) { try { a.cancel(); } catch (e) {} });
    tracked = [];
    clearTimers();
    sky.clearEffects();
    if (state.writing) state.writing = null;
    state.envReady = false;
    state.opening = false;
    state.leavingIntro = false;
    $$('.morph-paper, .fly-heart').forEach(function (n) { n.remove(); });
    Object.keys(scenes).forEach(function (k) {
      scenes[k].classList.remove('is-active');
      scenes[k].style.pointerEvents = '';
      scenes[k].scrollTop = 0;
      if (scenes[k].getAnimations) scenes[k].getAnimations().forEach(function (x) { x.cancel(); });
    });
    // intro
    talk.bag = []; talk.last = -1; talk.count = 0; talk.tapAt = 0;
    clearTimeout(talk.hideTimer);
    if (talk.bubbleAnim) { talk.bubbleAnim.cancel(); talk.bubbleAnim = null; }
    el.bubbleText.textContent = '';
    el.bubble.removeAttribute('data-line');
    el.tapHint.classList.remove('is-wiggling');
    if (introBear) { introBear.sleep(); introBear.parts.heart.style.opacity = ''; }
    el.openBtn.classList.remove('is-beating');
    // envelope
    el.envHint.classList.remove('is-pulsing');
    el.envSeal.classList.remove('is-waiting');
    el.envFlap.style.zIndex = '';
    el.envLetter.style.visibility = '';
    el.envFloat.style.animationPlayState = '';
    el.envShadow.style.animationPlayState = '';
    // letter
    el.card.classList.remove('is-hidden', 'is-done');
    el.greeting.classList.remove('is-prepared', 'is-written');
    el.body.classList.remove('is-prepared', 'is-written');
    el.skipHint.classList.remove('is-visible');
    closeNote(true);
    $$('.note', el.letterWrap).forEach(function (n) { n.remove(); });
    notes.open = null; notes.found = 0; notes.seen = {};
    el.secrets.forEach(function (s) {
      s.classList.remove('is-sparkling', 'is-found', 's1', 's2', 's3', 's4');
      s.setAttribute('tabindex', '-1');
      s.setAttribute('aria-expanded', 'false');
    });
    el.secretHint.classList.remove('is-visible');
    resetMeter();
    el.oneMore.classList.remove('is-shown', 'is-beating');
    // hug, gift, finale
    resetHug();
    resetGift();
    resetFinale();
    document.body.classList.remove('is-scrolled');
  }

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */
  function boot() {
    injectArt();
    prepareWords();
    introBear = makeBear($('svg', el.bearBtn), { shadow: el.bearShadow, fidget: true });
    hug.rig = makeHugRig($('svg', el.hugStage));
    resetHug();
    resetConstellation();

    [el.openBtn, el.oneMore, el.readAgain, el.envelope, el.lmStart, el.toGift, el.toFinale, el.moreLambing, el.giftBox].forEach(function (b) { bindPress(b); });
    bindPress(el.bearBtn, 0.95);
    bindPress(el.hugHeart, 0.95);
    el.bearBtn.addEventListener('click', onBearTap);
    el.openBtn.addEventListener('click', function () { onOpenSurprise(); });
    el.envelope.addEventListener('click', onOpenEnvelope);
    el.card.addEventListener('click', onCardTap);
    bindSecrets();
    el.lmStart.addEventListener('click', startMeter);
    el.lmHeart.addEventListener('click', skipMeter);
    el.lmSkip.addEventListener('click', skipMeter);
    el.oneMore.addEventListener('click', onOneMore);
    bindHug();
    el.toGift.addEventListener('click', onToGift);
    bindGift();
    el.toFinale.addEventListener('click', onToFinale);
    el.readAgain.addEventListener('click', onReadAgain);
    el.moreLambing.addEventListener('click', onMoreLambing);

    // While she scrolls, the music button steps back a little.
    Object.keys(scenes).forEach(function (k) {
      scenes[k].addEventListener('scroll', function () {
        if (state.scene === k) document.body.classList.toggle('is-scrolled', scenes[k].scrollTop > 24);
      }, { passive: true });
    });

    // For the automated test only: a read-only peek at what is happening.
    window.__cessy = {
      scene: function () { return state.scene; },
      hug: function () { return { p: hug.p, phase: hug.phase, count: hug.count }; },
      meter: function () { return { running: meter.running, done: meter.done }; },
      gift: function () { return { open: gift.open, coupon: cv.open }; },
      sky: sky._debug,
      audio: music._state
    };

    requestAnimationFrame(function () {
      document.body.classList.add('is-ready');
      sky.start();
      playIntro();
    });
  }

  if (!Art || !Art.rigBear) {
    // Illustrations failed to load: show the letter plainly rather than nothing.
    document.documentElement.className = 'no-js';
    return;
  }
  boot();
})();
