/*!
 * For Cessy ♡ — the little love letter experience.
 * Plain JavaScript, no dependencies. Animations use the Web Animations API,
 * particles use two <canvas> layers and the music is an original melody
 * played by a tiny Web Audio piano.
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

  /* Every animation a run creates is tracked, so "Read again" can rewind cleanly. */
  var tracked = [];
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

  /** Soft fade + rise used for most text reveals. */
  function rise(el, opts) {
    opts = opts || {};
    var y = reduced ? 0 : (opts.y == null ? 14 : opts.y);
    return animate(el, [
      { opacity: 0, transform: 'translateY(' + y + 'px)' },
      { opacity: 1, transform: 'none' }
    ], { duration: reduced ? 500 : (opts.duration || 1000), delay: opts.delay || 0, easing: EASE_OUT });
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
  function bindPress(el) {
    var down = null;
    function press() {
      if (reduced || !el.animate) return;
      if (down) down.cancel();
      down = el.animate([{ transform: 'scale(1)' }, { transform: 'scale(.93)' }], { duration: 140, easing: EASE_OUT, fill: 'forwards' });
    }
    function release() {
      if (!down) return;
      var d = down; down = null;
      el.animate([{ transform: 'scale(.93)' }, { transform: 'scale(1)' }], { duration: SPRING_BOUNCY.duration, easing: SPRING_BOUNCY.easing });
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
   * Sky: soft hearts, sparkles, glows and petals on two canvases
   * ------------------------------------------------------------------ */
  var sky = (function () {
    var back = $('#sky-back'), front = $('#sky-front');
    var bctx = back.getContext('2d'), fctx = front.getContext('2d');
    var W = 0, H = 0, DPR = 1, area = 1;
    var ambient = [], effects = [];
    var target = { glow: 0, sparkle: 0, heart: 0, petal: 0 };
    var lastSpawn = { glow: 0, sparkle: 0, heart: 0, petal: 0 };
    var running = false, last = 0, frontDirty = false, clock = 0;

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

    var S = {
      heart: HEART_COLORS.map(heartSprite),
      petal: PETAL_COLORS.map(petalSprite),
      sparkle: [sparkleSprite('#ffffff'), sparkleSprite('#ffe7a8'), sparkleSprite('#ffd0de')],
      glow: [glowSprite('rgba(255,182,204,.9)'), glowSprite('rgba(255,214,190,.9)'), glowSprite('rgba(255,255,255,.95)')]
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
      } else {
        p.sprite = pick(S.petal); p.size = rand(11, 18); p.x = rand(0, W); p.y = rand(-20, H * 0.6);
        p.vx = rand(4, 14) * slow; p.vy = rand(12, 26) * slow; p.max = rand(0.5, 0.8);
        p.life = rand(10, 16); p.fade = 1.8; p.amp = rand(14, 32) * slow; p.freq = rand(0.2, 0.45);
        p.rot = rand(0, Math.PI * 2); p.vr = rand(-0.8, 0.8) * slow;
      }
      ambient.push(p);
    }

    function setMood(name) {
      var moods = {
        intro:    { glow: 5, sparkle: 11, heart: 8, petal: 0 },
        envelope: { glow: 5, sparkle: 11, heart: 9, petal: 3 },
        letter:   { glow: 4, sparkle: 7,  heart: 4, petal: 4 },
        finale:   { glow: 5, sparkle: 12, heart: 10, petal: 4 }
      };
      var m = moods[name] || moods.intro;
      var f = reduced ? 0.4 : area;
      for (var k in m) target[k] = Math.round(m[k] * f);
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

    function frame(now) {
      if (!running) return;
      var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      clock += dt;

      // spawn ambient gradually
      var counts = { glow: 0, sparkle: 0, heart: 0, petal: 0 };
      for (var i = 0; i < ambient.length; i++) counts[ambient[i].type]++;
      for (var t in target) {
        if (counts[t] < target[t] && clock - lastSpawn[t] > (t === 'sparkle' ? 0.28 : 0.55)) {
          spawnAmbient(t);
          lastSpawn[t] = clock;
        }
      }

      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.clearRect(0, 0, back.width, back.height);
      for (var j = ambient.length - 1; j >= 0; j--) {
        var p = ambient[j];
        p.age += dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        var a = p.max * Math.min(1, p.age / p.fade, (p.life - p.age) / p.fade);
        if (p.type === 'sparkle') a *= 0.55 + 0.45 * Math.sin(p.phase + p.age * p.twinkle * 2);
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

    return { start: start, setMood: setMood, burst: burst, confetti: confetti, scatter: scatter, clearEffects: clearEffects };
  })();

  /* ------------------------------------------------------------------ *
   * Music: an original, gentle piano melody played with Web Audio
   * ------------------------------------------------------------------ */
  var music = (function () {
    var ctx = null, master = null, dry = null, verbIn = null;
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
      isPlaying: function () { return playing; }
    };
  })();

  /* ------------------------------------------------------------------ *
   * Elements
   * ------------------------------------------------------------------ */
  var scenes = {
    intro: $('#scene-intro'),
    envelope: $('#scene-envelope'),
    letter: $('#scene-letter'),
    finale: $('#scene-finale')
  };
  var el = {
    introBear: $('#intro-bear'),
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
    card: $('#card'),
    greeting: $('#greeting'),
    body: $('#letter-body'),
    cardBears: $('.card-bears'),
    washi: $('.washi'),
    flowers: $$('.card-flowers'),
    doodles: $$('.doodle'),
    oneMore: $('#one-more'),
    finaleHeart: $('#finale-heart'),
    stage: $('#bears-stage'),
    runHim: $('#runner-him'),
    runHer: $('#runner-her'),
    hugging: $('#hugging'),
    finaleLine: $('#finale-line'),
    finaleLove: $('#finale-love'),
    readAgain: $('#read-again')
  };

  // Everything revealed by script starts hidden.
  [el.introBear, el.introTitle, el.introSub, el.openBtn, el.envCaption, el.envelope, el.envHint,
    el.cardBears, el.washi, el.finaleHeart, el.runHim, el.runHer, el.finaleLine, el.finaleLove, el.readAgain]
    .concat(el.flowers, el.doodles)
    .forEach(function (node) { node.setAttribute('data-reveal', ''); });

  /* ------------------------------------------------------------------ *
   * Illustrations
   * ------------------------------------------------------------------ */
  function injectArt() {
    var doodleColors = ['#f48fb1', '#f7a8b8', '#ec7fa0', '#f6b0a0'];
    $$('[data-art]').forEach(function (node, i) {
      var kind = node.getAttribute('data-art');
      if (kind === 'bear-heart') node.innerHTML = Art.bear({ variant: 'him', pose: 'holdHeart' });
      else if (kind === 'bear-him') node.innerHTML = Art.bear({ variant: 'him', pose: 'stand' });
      else if (kind === 'bear-her') node.innerHTML = Art.bear({ variant: 'her', pose: 'stand' });
      else if (kind === 'hug-small') node.innerHTML = Art.hugBears({ heart: true });
      else if (kind === 'hug-big') node.innerHTML = Art.hugBears({ heart: false });
      else if (kind === 'big-heart') node.innerHTML = Art.bigHeart();
      else if (kind === 'flowers') node.innerHTML = Art.flowerCluster();
      else if (kind === 'doodle') node.innerHTML = Art.doodleHeart({ color: doodleColors[i % doodleColors.length] });
    });
    // Place the running bears exactly where the hugging pair will be.
    var L = Art.HUG_LAYOUT;
    [[el.runHim, L.him], [el.runHer, L.her]].forEach(function (pair) {
      pair[0].style.left = (pair[1].x / L.width * 100) + '%';
      pair[0].style.top = (pair[1].y / L.height * 100) + '%';
      pair[0].style.width = (200 / L.width * 100) + '%';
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
   * Scene flow
   * ------------------------------------------------------------------ */
  var run = 0;          // bumps on replay, so stale sequences stop quietly
  var busy = false;
  var state = { envReady: false, opening: false, writing: null };
  var fontsReady = document.fonts && document.fonts.ready
    ? Promise.race([document.fonts.ready, sleep(1800)]) : Promise.resolve();

  function activate(name) {
    scenes[name].classList.add('is-active');
    scenes[name].scrollTop = 0;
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
    await sleep(outDur * 0.55);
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

  /* ---------- Scene 1 ---------- */
  async function playIntro() {
    var my = run;
    activate('intro');
    sky.setMood('intro');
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
  }

  async function onOpenSurprise() {
    if (busy) return;
    busy = true;
    var my = run;
    music.autoStart();
    var c = centerOf(el.openBtn);
    sky.burst(c.x, c.y, { count: 20 });
    el.openBtn.classList.remove('is-beating');
    await sleep(reduced ? 100 : 380);
    if (my !== run) return;
    await crossTo('intro', 'envelope', { outY: -24, onEnter: playEnvelope });
    if (my !== run) return;
    busy = false;
  }

  /* ---------- Scene 2 ---------- */
  async function playEnvelope() {
    var my = run;
    sky.setMood('envelope');
    state.envReady = false;
    if (reduced) animate(el.envelope, [{ opacity: 0 }, { opacity: 1 }], { duration: 700 });
    else animate(el.envelope, [
      { opacity: 0, transform: 'translateY(42vh) rotate(-9deg) scale(.78)' },
      { opacity: 1, offset: 0.25 },
      { opacity: 1, transform: 'none' }
    ], { duration: SPRING_FLOAT.duration + 400, easing: SPRING_FLOAT.easing });
    rise(el.envCaption, { delay: reduced ? 200 : 650, duration: 1100 });
    await sleep(reduced ? 600 : 1500);
    if (my !== run) return;
    state.envReady = true;
    await done(rise(el.envHint, { y: 8, duration: 900 }));
    if (my !== run) return;
    el.envHint.classList.add('is-pulsing');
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
    if (R) {
      el.envFlap.style.zIndex = '1';
    } else {
      setTimeout(function () { if (my === run) el.envFlap.style.zIndex = '1'; }, flapDur * 0.47);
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

  /* ---------- Scene 3 ---------- */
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

    setTimeout(function () {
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

  function onCardTap() {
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

    await sleep(R ? 200 : 700);
    if (my !== run) return;
    el.oneMore.classList.add('is-shown');
    pop(el.oneMore, { spring: SPRING_POP, from: 'translateY(14px) scale(.88)' });
    if (writing.follow && !writing.skipped) {
      var scroller = scenes.letter;
      var r = el.oneMore.getBoundingClientRect();
      if (r.bottom > scroller.clientHeight - 20) {
        scroller.scrollBy({ top: r.bottom - scroller.clientHeight + 48, behavior: R ? 'auto' : 'smooth' });
      }
    }
    await sleep(R ? 0 : 1000);
    if (my !== run) return;
    el.oneMore.classList.add('is-beating');
  }

  /* ---------- Scene 4 ---------- */
  async function onOneMore() {
    if (busy) return;
    busy = true;
    var my = run;
    music.autoStart();
    var c = centerOf(el.oneMore);
    sky.burst(c.x, c.y, { count: 18 });
    el.oneMore.classList.remove('is-beating');
    await sleep(reduced ? 100 : 350);
    if (my !== run) return;
    sky.setMood('finale');
    crossTo('letter', 'finale', { outY: -20 });
    await sleep(reduced ? 200 : 450);
    if (my !== run) return;
    busy = false;
    playFinale(my);
  }

  async function playFinale(my) {
    var R = reduced;
    sky.confetti({ count: 64 });

    if (R) {
      animate(el.hugging, [{ opacity: 0 }, { opacity: 1 }], { duration: 700 });
      await sleep(600);
    } else {
      // Two little bears hop toward each other…
      var vw = window.innerWidth;
      var rh = el.runHim.getBoundingClientRect(), rr = el.runHer.getBoundingClientRect();
      var fromHim = -(rh.right + 24), fromHer = vw - rr.left + 24;
      var RUN = 1900, HOP = 320;
      var hops = Math.round(RUN / HOP);
      var runOpts = { duration: RUN, easing: 'cubic-bezier(.25, .55, .3, 1)' };
      var runA = animate(el.runHim, [
        { opacity: 1, transform: 'translateX(' + fromHim + 'px)' },
        { opacity: 1, transform: 'translateX(0px)' }
      ], runOpts);
      animate(el.runHer, [
        { opacity: 1, transform: 'translateX(' + fromHer + 'px)' },
        { opacity: 1, transform: 'translateX(0px)' }
      ], runOpts);
      [[el.runHim, 1], [el.runHer, -1]].forEach(function (pair) {
        animate($('.hop', pair[0]), [
          { transform: 'translateY(0) rotate(0deg)', easing: 'cubic-bezier(.25, .7, .45, 1)' },
          { transform: 'translateY(-16px) rotate(' + (5 * pair[1]) + 'deg)', easing: 'cubic-bezier(.55, 0, .75, .3)' },
          { transform: 'translateY(0) rotate(0deg)' }
        ], { duration: HOP, iterations: hops, easing: 'linear', fill: 'none' });
      });
      await done(runA);
      if (my !== run) return;

      // …lean in…
      var lean = { duration: 260, easing: EASE_OUT };
      animate(el.runHim, [{ transform: 'translateX(0px) rotate(0deg)', opacity: 1 }, { transform: 'translateX(0px) rotate(' + Art.HUG_LAYOUT.him.rotate + 'deg)', opacity: 1 }], lean);
      await done(animate(el.runHer, [{ transform: 'translateX(0px) rotate(0deg)', opacity: 1 }, { transform: 'translateX(0px) rotate(' + Art.HUG_LAYOUT.her.rotate + 'deg)', opacity: 1 }], lean));
      if (my !== run) return;

      // …and hug.
      animate(el.hugging, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'linear' });
      animate(el.runHim, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'linear', composite: 'replace' });
      animate(el.runHer, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'linear' });
      animate($('svg', el.hugging), [
        { transform: 'scale(1.045, .95)' },
        { transform: 'none' }
      ], { duration: SPRING_BOUNCY.duration, easing: SPRING_BOUNCY.easing, fill: 'none' });
    }
    music.chime();
    var sr = el.stage.getBoundingClientRect();
    sky.burst(sr.left + sr.width * 0.5, sr.top + sr.height * 0.32, { count: 14, speed: 180, minSize: 9, maxSize: 18 });
    setTimeout(function () { if (my === run) el.hugging.classList.add('is-swaying'); }, 700);

    // A big heart appears above them.
    await sleep(R ? 200 : 450);
    if (my !== run) return;
    var heartIn = R ? animate(el.finaleHeart, [{ opacity: 0 }, { opacity: 1 }], { duration: 700 })
      : animate(el.finaleHeart, [
        { opacity: 0, transform: 'translateY(26px) scale(.3)' },
        { opacity: 1, offset: 0.3 },
        { opacity: 1, transform: 'none' }
      ], { duration: SPRING_BOUNCY.duration + 300, easing: SPRING_BOUNCY.easing });
    done(heartIn).then(function () {
      if (my !== run) return;
      el.finaleHeart.classList.add('is-beating');
      var hc = centerOf(el.finaleHeart);
      sky.burst(hc.x, hc.y, { count: 10, speed: 150, sparkles: 0.7, minSize: 8, maxSize: 14 });
    });

    // Words, slowly.
    await sleep(R ? 400 : 1100);
    if (my !== run) return;
    await done(rise(el.finaleLine, { duration: 1500, y: 12 }));
    if (my !== run) return;
    await sleep(R ? 100 : 300);
    if (my !== run) return;
    await done(write(el.finaleLove, { duration: 1800 }));
    if (my !== run) return;
    var lc = centerOf(el.finaleLove);
    sky.burst(lc.x, lc.y, { count: 8, speed: 140, sparkles: 0.8, minSize: 8, maxSize: 12, gravity: -20 });
    await sleep(R ? 100 : 900);
    if (my !== run) return;
    rise(el.readAgain, { duration: 900, y: 8 });
  }

  /* ---------- Replay ---------- */
  async function onReadAgain() {
    if (busy) return;
    busy = true;
    var a = scenes.finale.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced ? 400 : 800, easing: EASE_IN_OUT, fill: 'forwards' });
    await done(a);
    resetAll();
    a.cancel();
    busy = false;
    playIntro();
  }

  function resetAll() {
    run++;
    tracked.forEach(function (a) { try { a.cancel(); } catch (e) {} });
    tracked = [];
    sky.clearEffects();
    if (state.writing) state.writing = null;
    state.envReady = false;
    state.opening = false;
    $$('.morph-paper').forEach(function (n) { n.remove(); });
    Object.keys(scenes).forEach(function (k) {
      scenes[k].classList.remove('is-active');
      scenes[k].style.pointerEvents = '';
      scenes[k].scrollTop = 0;
    });
    el.openBtn.classList.remove('is-beating');
    el.envHint.classList.remove('is-pulsing');
    el.envFlap.style.zIndex = '';
    el.envLetter.style.visibility = '';
    el.envFloat.style.animationPlayState = '';
    el.envShadow.style.animationPlayState = '';
    el.card.classList.remove('is-hidden', 'is-done');
    el.greeting.classList.remove('is-prepared', 'is-written');
    el.body.classList.remove('is-prepared', 'is-written');
    el.skipHint.classList.remove('is-visible');
    el.oneMore.classList.remove('is-shown', 'is-beating');
    el.finaleHeart.classList.remove('is-beating');
    el.hugging.classList.remove('is-swaying');
    document.body.classList.remove('is-scrolled');
  }

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */
  function boot() {
    injectArt();
    prepareWords();

    [el.openBtn, el.oneMore, el.readAgain, el.envelope].forEach(bindPress);
    el.openBtn.addEventListener('click', function () {
      onOpenSurprise();
    });
    el.envelope.addEventListener('click', onOpenEnvelope);
    el.card.addEventListener('click', onCardTap);
    el.oneMore.addEventListener('click', onOneMore);
    el.readAgain.addEventListener('click', onReadAgain);

    // While she scrolls through the letter, the music button steps back a little.
    scenes.letter.addEventListener('scroll', function () {
      document.body.classList.toggle('is-scrolled', scenes.letter.scrollTop > 24);
    }, { passive: true });

    requestAnimationFrame(function () {
      document.body.classList.add('is-ready');
      sky.start();
      playIntro();
    });
  }

  if (!Art) {
    // Illustrations failed to load: show the letter plainly rather than nothing.
    document.documentElement.className = 'no-js';
    return;
  }
  boot();
})();
