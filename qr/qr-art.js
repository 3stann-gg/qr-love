/*!
 * QR art for Cessy's letter: a dark rose QR code with a little pink heart in
 * the middle, plus a printable card. One geometry feeds the SVG and the PNG,
 * so both files look identical. Works in the browser (window.QRArt) and Node.
 *
 * Scannability choices:
 *  - Error correction level H (about 30% of the code can be damaged).
 *  - The heart covers only a small centre square, well inside that budget,
 *    and never touches the three finder patterns or timing lines.
 *  - 4-module quiet zone, dark-on-white, square data modules.
 *  - Every output is decoded again before it is offered (see verify()).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../assets/illustrations.js'));
  else root.QRArt = factory(root.LoveArt);
})(typeof self !== 'undefined' ? self : this, function (LoveArt) {
  'use strict';

  var COLORS = {
    fg: '#5e1a2e',        // dark rose / maroon
    bg: '#ffffff',
    ring: '#f7b6c8',
    heartStroke: '#b83c62',
    heartStops: [[0, '#ffc4d6'], [0.45, '#f58bab'], [1, '#d9557c']]
  };
  var QUIET = 4;

  /* ---------------------------- URL checks ---------------------------- */
  function validateUrl(input) {
    var text = String(input || '').trim();
    if (!text) return { ok: false, error: 'Please enter the address of your deployed website.' };
    if (/\s/.test(text)) return { ok: false, error: 'The address cannot contain spaces.' };
    var u;
    try { u = new URL(text); } catch (e) {
      return { ok: false, error: 'That does not look like a full web address. It should start with https://' };
    }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, error: 'The address must start with https://' };
    var host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    var local = host === 'localhost' || /\.localhost$/.test(host) || host === '0.0.0.0' || host === '::1' ||
      /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) || /\.(local|lan|internal|home|test|invalid|example)$/.test(host);
    if (local) return { ok: false, error: 'That address only works on your own computer or Wi-Fi (' + host + '). Deploy the site first and use its public address.' };
    if (/(^|\.)example\.(com|net|org)$/.test(host)) return { ok: false, error: 'example.com is a placeholder. Use your real deployed address.' };
    if (/your[-_]?(site|name|user(name)?|url|domain|project|app)|username|placeholder|changeme|xxxx|<|>|%3c|%3e|\{|\}/i.test(text)) {
      return { ok: false, error: 'This looks like a placeholder address. Replace it with your real deployed address.' };
    }
    if (host.indexOf('.') === -1) return { ok: false, error: 'That address has no domain (like .github.io, .netlify.app or .vercel.app).' };
    var warning = null;
    if (u.protocol === 'http:') warning = 'This address uses http://. Free hosts give you https:// — prefer that, some phones warn about http.';
    return { ok: true, url: u.href, warning: warning };
  }

  /* ------------------------------ Model ------------------------------- */
  /**
   * qrcodeFactory: the qrcode-generator function.
   * opts.heart: fraction of the code width used by the heart pad (default .24).
   */
  function create(qrcodeFactory, text, opts) {
    opts = opts || {};
    if (qrcodeFactory.stringToBytesFuncs && qrcodeFactory.stringToBytesFuncs['UTF-8']) {
      qrcodeFactory.stringToBytes = qrcodeFactory.stringToBytesFuncs['UTF-8'];
    }
    var qr = qrcodeFactory(0, 'H');
    qr.addData(text, 'Byte');
    qr.make();
    var n = qr.getModuleCount();
    var version = (n - 17) / 4;

    var frac = opts.heart == null ? 0.24 : opts.heart;
    var p = Math.max(0, Math.round(n * frac));
    if (p % 2 === 0) p += 1;                       // odd → centred on the grid
    if (frac <= 0) p = 0;
    var p0 = (n - p) / 2;

    var dark = [];
    for (var r = 0; r < n; r++) {
      var row = [];
      for (var c = 0; c < n; c++) row.push(qr.isDark(r, c));
      dark.push(row);
    }
    return { text: text, n: n, version: version, quiet: QUIET, dark: dark, pad: p ? { x: p0, y: p0, size: p } : null };
  }

  function isFinder(m, r, c) {
    var n = m.n;
    return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  }
  function inPad(m, r, c) {
    var p = m.pad;
    return p && r >= p.y && r < p.y + p.size && c >= p.x && c < p.x + p.size;
  }

  /* ------------------------- Shared geometry -------------------------- */
  // All in module units, with the quiet zone included (origin = image corner).
  function shapes(m) {
    var q = m.quiet, n = m.n;
    var finders = [[0, 0], [0, n - 7], [n - 7, 0]].map(function (rc) {
      return { x: q + rc[1], y: q + rc[0] };
    });
    var heart = null;
    if (m.pad) {
      var cx = q + m.pad.x + m.pad.size / 2, cy = q + m.pad.y + m.pad.size / 2;
      var w = m.pad.size * 0.74;
      heart = { cx: cx, cy: cy + m.pad.size * 0.02, w: w, stroke: Math.max(0.22, w * 0.045) };
    }
    return { finders: finders, heart: heart };
  }

  function heartPolygon(cx, cy, w) {
    var unit = LoveArt.HEART_UNIT, s = w / 1.84, oy = -0.05;
    var pts = [], cur = null;
    function P(x, y) { return [cx + x * s, cy + (y + oy) * s]; }
    unit.forEach(function (seg) {
      if (seg[0] === 'M') { cur = P(seg[1], seg[2]); pts.push(cur); }
      else if (seg[0] === 'C') {
        var p1 = P(seg[1], seg[2]), p2 = P(seg[3], seg[4]), p3 = P(seg[5], seg[6]);
        for (var i = 1; i <= 28; i++) {
          var t = i / 28, mt = 1 - t;
          pts.push([
            mt * mt * mt * cur[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
            mt * mt * mt * cur[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1]
          ]);
        }
        cur = p3;
      }
    });
    return pts;
  }

  function roundRect(x, y, w, h, r, steps) {
    steps = steps || 10;
    r = Math.min(r, w / 2, h / 2);
    var pts = [];
    var corners = [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]];
    corners.forEach(function (c) {
      for (var i = 0; i <= steps; i++) {
        var a = c[2] + (i / steps) * Math.PI / 2;
        pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]);
      }
    });
    return pts;
  }

  function ellipse(cx, cy, rx, ry, rot, steps) {
    steps = steps || 40;
    var pts = [], cr = Math.cos(rot), sr = Math.sin(rot);
    for (var i = 0; i < steps; i++) {
      var a = i / steps * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
      pts.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
    }
    return pts;
  }

  function r3(v) { return Math.round(v * 1000) / 1000; }
  function polyPath(pts) {
    return 'M' + pts.map(function (p) { return r3(p[0]) + ' ' + r3(p[1]); }).join('L') + 'Z';
  }
  function rrPath(x, y, w, h, r) {
    return 'M' + r3(x + r) + ' ' + r3(y) + 'H' + r3(x + w - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + r3(x + w) + ' ' + r3(y + r) +
      'V' + r3(y + h - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + r3(x + w - r) + ' ' + r3(y + h) +
      'H' + r3(x + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + r3(x) + ' ' + r3(y + h - r) +
      'V' + r3(y + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + r3(x + r) + ' ' + r3(y) + 'Z';
  }

  /* ------------------------------- SVG -------------------------------- */
  /** The QR code as SVG markup. opts.inner = true returns a <g> for embedding. */
  function toSVG(m, opts) {
    opts = opts || {};
    var q = m.quiet, n = m.n, size = n + 2 * q;
    var S = shapes(m);
    var id = 'qh' + Math.random().toString(36).slice(2, 7);

    // Data modules merged into horizontal runs → one crisp path.
    var d = '';
    for (var r = 0; r < n; r++) {
      var c = 0;
      while (c < n) {
        if (m.dark[r][c] && !isFinder(m, r, c) && !inPad(m, r, c)) {
          var start = c;
          while (c < n && m.dark[r][c] && !isFinder(m, r, c) && !inPad(m, r, c)) c++;
          d += 'M' + (q + start) + ' ' + (q + r) + 'h' + (c - start) + 'v1h-' + (c - start) + 'z';
        } else c++;
      }
    }
    var eyes = S.finders.map(function (f) {
      return '<path fill-rule="evenodd" d="' + rrPath(f.x, f.y, 7, 7, 1.7) + rrPath(f.x + 1, f.y + 1, 5, 5, 1.05) + '"/>' +
        '<path d="' + rrPath(f.x + 2, f.y + 2, 3, 3, 0.85) + '"/>';
    }).join('');

    var center = '';
    if (m.pad && S.heart) {
      var P = m.pad, h = S.heart;
      var px = q + P.x, py = q + P.y;
      center =
        '<path d="' + rrPath(px + 0.15, py + 0.15, P.size - 0.3, P.size - 0.3, 1.4) + '" fill="' + COLORS.bg + '"/>' +
        '<path d="' + rrPath(px + 0.45, py + 0.45, P.size - 0.9, P.size - 0.9, 1.15) + '" fill="none" stroke="' + COLORS.ring + '" stroke-width="0.22"/>' +
        '<path d="' + polyPath(heartPolygon(h.cx, h.cy, h.w)) + '" fill="' + COLORS.heartStroke + '"/>' +
        '<path d="' + polyPath(heartPolygon(h.cx, h.cy, h.w - h.stroke * 2)) + '" fill="url(#' + id + ')"/>' +
        '<path d="' + polyPath(ellipse(h.cx - h.w * 0.22, h.cy - h.w * 0.2, h.w * 0.1, h.w * 0.062, -0.52)) + '" fill="#fff" fill-opacity=".75"/>';
    }

    var defs = '<defs><radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + r3(S.heart ? S.heart.cx - S.heart.w * 0.22 : 0) + '" cy="' + r3(S.heart ? S.heart.cy - S.heart.w * 0.42 : 0) + '" r="' + r3(S.heart ? S.heart.w * 1.15 : 1) + '">' +
      COLORS.heartStops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join('') +
      '</radialGradient></defs>';

    var body = defs +
      '<rect width="' + size + '" height="' + size + '" fill="' + COLORS.bg + '"/>' +
      '<g fill="' + COLORS.fg + '"><path d="' + d + '" shape-rendering="crispEdges"/>' + eyes + '</g>' + center;

    if (opts.inner) return { size: size, markup: body };
    var px = opts.px || 1024;
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + px + '" height="' + px + '" viewBox="0 0 ' + size + ' ' + size + '">' +
      '<title>QR code: ' + escapeXml(m.text) + '</title>' + body + '</svg>\n';
  }

  /* ------------------------------ Raster ------------------------------ */
  function hex(c) {
    var v = parseInt(c.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  /** Coverage-based polygon fill (exact horizontally, 4x vertically). */
  function fillPolys(img, W, H, polys, color, alpha) {
    alpha = alpha == null ? 1 : alpha;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    polys.forEach(function (pts) {
      pts.forEach(function (p) {
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      });
    });
    var x0 = Math.max(0, Math.floor(minX)), x1 = Math.min(W, Math.ceil(maxX) + 1);
    var y0 = Math.max(0, Math.floor(minY)), y1 = Math.min(H, Math.ceil(maxY) + 1);
    var span = x1 - x0, cover = new Float32Array(span), SS = 4;
    var flat = typeof color === 'string' ? hex(color) : null;
    for (var py = y0; py < y1; py++) {
      cover.fill(0);
      for (var s = 0; s < SS; s++) {
        var y = py + (s + 0.5) / SS, xs = [];
        polys.forEach(function (pts) {
          for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            var a = pts[j], b = pts[i];
            if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
          }
        });
        xs.sort(function (u, v) { return u - v; });
        for (var k = 0; k + 1 < xs.length; k += 2) {
          var L = Math.max(xs[k], x0), R = Math.min(xs[k + 1], x1);
          for (var px = Math.floor(L); px < R && px < x1; px++) {
            var cov = Math.min(R, px + 1) - Math.max(L, px);
            if (cov > 0) cover[px - x0] += cov / SS;
          }
        }
      }
      for (var cx = 0; cx < span; cx++) {
        var cv = cover[cx];
        if (cv <= 0) continue;
        var a2 = Math.min(1, cv) * alpha, idx = (py * W + cx + x0) * 4;
        var col = flat || color(cx + x0 + 0.5, py + 0.5);
        img[idx] = img[idx] + (col[0] - img[idx]) * a2;
        img[idx + 1] = img[idx + 1] + (col[1] - img[idx + 1]) * a2;
        img[idx + 2] = img[idx + 2] + (col[2] - img[idx + 2]) * a2;
        img[idx + 3] = 255;
      }
    }
  }

  function scalePoly(pts, k) { return pts.map(function (p) { return [p[0] * k, p[1] * k]; }); }

  /**
   * Render to RGBA pixels. opts.size = target pixel size (default 2048).
   * Returns { width, height, data: Uint8ClampedArray, scale }.
   */
  function rasterize(m, opts) {
    opts = opts || {};
    var q = m.quiet, n = m.n, total = n + 2 * q;
    var k = Math.max(1, Math.floor((opts.size || 2048) / total));
    var W = total * k, H = W;
    var img = new Uint8ClampedArray(W * H * 4);
    var bg = hex(COLORS.bg), fg = hex(COLORS.fg);
    for (var i = 0; i < W * H; i++) { img[i * 4] = bg[0]; img[i * 4 + 1] = bg[1]; img[i * 4 + 2] = bg[2]; img[i * 4 + 3] = 255; }

    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (!m.dark[r][c] || isFinder(m, r, c) || inPad(m, r, c)) continue;
        var X = (q + c) * k, Y = (q + r) * k;
        for (var yy = Y; yy < Y + k; yy++) {
          var base = (yy * W + X) * 4;
          for (var xx = 0; xx < k; xx++) {
            img[base + xx * 4] = fg[0]; img[base + xx * 4 + 1] = fg[1]; img[base + xx * 4 + 2] = fg[2];
          }
        }
      }
    }
    var S = shapes(m);
    S.finders.forEach(function (f) {
      fillPolys(img, W, H, [scalePoly(roundRect(f.x, f.y, 7, 7, 1.7, 14), k), scalePoly(roundRect(f.x + 1, f.y + 1, 5, 5, 1.05, 14), k)], COLORS.fg);
      fillPolys(img, W, H, [scalePoly(roundRect(f.x + 2, f.y + 2, 3, 3, 0.85, 12), k)], COLORS.fg);
    });
    if (m.pad && S.heart) {
      var P = m.pad, h = S.heart, px0 = q + P.x, py0 = q + P.y;
      fillPolys(img, W, H, [scalePoly(roundRect(px0 + 0.15, py0 + 0.15, P.size - 0.3, P.size - 0.3, 1.4, 16), k)], COLORS.bg);
      var ringOut = roundRect(px0 + 0.34, py0 + 0.34, P.size - 0.68, P.size - 0.68, 1.26, 16);
      var ringIn = roundRect(px0 + 0.56, py0 + 0.56, P.size - 1.12, P.size - 1.12, 1.04, 16);
      fillPolys(img, W, H, [scalePoly(ringOut, k), scalePoly(ringIn, k)], COLORS.ring);
      fillPolys(img, W, H, [scalePoly(heartPolygon(h.cx, h.cy, h.w), k)], COLORS.heartStroke);
      var gx = (h.cx - h.w * 0.22) * k, gy = (h.cy - h.w * 0.42) * k, gr = h.w * 1.15 * k;
      var stops = COLORS.heartStops.map(function (s) { return [s[0], hex(s[1])]; });
      fillPolys(img, W, H, [scalePoly(heartPolygon(h.cx, h.cy, h.w - h.stroke * 2), k)], function (x, y) {
        var t = Math.min(1, Math.sqrt((x - gx) * (x - gx) + (y - gy) * (y - gy)) / gr);
        for (var i2 = 1; i2 < stops.length; i2++) {
          if (t <= stops[i2][0]) {
            var a = stops[i2 - 1], b = stops[i2], u = (t - a[0]) / (b[0] - a[0]);
            return [a[1][0] + (b[1][0] - a[1][0]) * u, a[1][1] + (b[1][1] - a[1][1]) * u, a[1][2] + (b[1][2] - a[1][2]) * u];
          }
        }
        return stops[stops.length - 1][1];
      });
      fillPolys(img, W, H, [scalePoly(ellipse(h.cx - h.w * 0.22, h.cy - h.w * 0.2, h.w * 0.1, h.w * 0.062, -0.52), k)], '#ffffff', 0.75);
    }
    return { width: W, height: H, data: img, scale: k };
  }

  /** Box-filter downscale, to check the code still reads when small / far away. */
  function downscale(raster, target) {
    var W = raster.width, f = W / target, out = new Uint8ClampedArray(target * target * 4);
    for (var y = 0; y < target; y++) {
      for (var x = 0; x < target; x++) {
        var sx0 = Math.floor(x * f), sx1 = Math.max(sx0 + 1, Math.floor((x + 1) * f));
        var sy0 = Math.floor(y * f), sy1 = Math.max(sy0 + 1, Math.floor((y + 1) * f));
        var acc = [0, 0, 0], cnt = 0;
        for (var yy = sy0; yy < sy1; yy++) for (var xx = sx0; xx < sx1; xx++) {
          var i = (yy * W + xx) * 4; acc[0] += raster.data[i]; acc[1] += raster.data[i + 1]; acc[2] += raster.data[i + 2]; cnt++;
        }
        var o = (y * target + x) * 4;
        out[o] = acc[0] / cnt; out[o + 1] = acc[1] / cnt; out[o + 2] = acc[2] / cnt; out[o + 3] = 255;
      }
    }
    return { width: target, height: target, data: out };
  }

  /**
   * Decode the rendered code at several sizes with jsQR and confirm it reads
   * back as exactly the URL. Returns { ok, results: [{size, text, ok}] }.
   */
  function verify(jsQR, raster, expected) {
    var sizes = [raster.width, 720, 360, 220];
    var results = sizes.map(function (s) {
      var img = s === raster.width ? raster : downscale(raster, s);
      var res = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      var text = res ? res.data : null;
      return { size: s, text: text, ok: text === expected };
    });
    return { ok: results.every(function (r) { return r.ok; }), results: results };
  }

  /**
   * Build the model, shrinking the heart if (rarely) the code would not read.
   */
  function build(qrcodeFactory, jsQR, url) {
    var tries = [0.24, 0.2, 0.16, 0];
    for (var i = 0; i < tries.length; i++) {
      var m = create(qrcodeFactory, url, { heart: tries[i] });
      var raster = rasterize(m, { size: 1100 });
      var v = verify(jsQR, raster, url);
      if (v.ok) return { model: m, check: v, heart: tries[i] };
    }
    return { model: null, check: v, heart: 0 };
  }

  /* ------------------------------- Card ------------------------------- */
  function escapeXml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function place(svg, x, y, w, h) {
    return svg.replace('<svg ', '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" ');
  }

  /**
   * A 4 x 6 inch printable card (1200 x 1800 at 300 dpi).
   * fonts: { script: dataURL, hand: dataURL } woff2 data URLs to embed.
   */
  function cardSVG(m, fonts) {
    fonts = fonts || {};
    var W = 1200, H = 1800;
    var qrInner = toSVG(m, { inner: true });
    var qrPx = 640, qrX = (W - qrPx) / 2, qrY = 560;
    var scale = qrPx / qrInner.size;
    var id = 'c' + Math.random().toString(36).slice(2, 7);

    var fontCss = '';
    if (fonts.script) fontCss += "@font-face{font-family:'Dancing Script';src:url(" + fonts.script + ") format('woff2');font-weight:400 700;}";
    if (fonts.hand) fontCss += "@font-face{font-family:'Caveat';src:url(" + fonts.hand + ") format('woff2');font-weight:400 700;}";
    fontCss += ".t{font-family:'Dancing Script','Segoe Script',cursive;font-weight:700;fill:#c9466c}" +
      ".h{font-family:'Caveat','Dancing Script',cursive;font-weight:700;fill:#a8324f}" +
      ".s{font-family:'Segoe UI Symbol','Apple Symbols','Noto Sans Symbols 2','DejaVu Sans',sans-serif;font-weight:400}" +
      ".e{font-family:'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif;font-weight:400}";

    var hearts = [[150, 470, 34, '#f7b6c8'], [1060, 520, 26, '#f48fb1'], [118, 1330, 24, '#f6b0a0'], [1080, 1290, 32, '#f7b6c8'], [990, 250, 22, '#f6b0a0'], [196, 610, 18, '#f48fb1']]
      .map(function (h) { return '<path d="' + LoveArt.heartPath(h[0], h[1], h[2]) + '" fill="' + h[3] + '" opacity=".75"/>'; }).join('');
    var sparkles = [[300, 520, 22, '#f6cf8a'], [905, 470, 26, '#f7b6c8'], [960, 1340, 20, '#f6cf8a'], [250, 1250, 18, '#f7b6c8']]
      .map(function (s) { return '<path d="' + LoveArt.sparklePath(s[0], s[1], s[2]) + '" fill="' + s[3] + '"/>'; }).join('');

    var tape = '<g transform="translate(600 86) rotate(-3)">' +
      '<rect x="-150" y="-30" width="300" height="60" fill="url(#' + id + '-tape)" opacity=".92"/>' +
      '</g>';

    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<title>Something special for you, Cessy ♡ — Scan me 💌</title>' +
      '<defs><style>' + fontCss + '</style>' +
      '<linearGradient id="' + id + '-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf5"/><stop offset="1" stop-color="#fff1f0"/></linearGradient>' +
      '<pattern id="' + id + '-tape" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="28" height="28" fill="#fbcedb"/><rect width="14" height="28" fill="#f6a6bd"/><circle cx="7" cy="7" r="3" fill="#fff" opacity=".7"/></pattern>' +
      '<filter id="' + id + '-sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="#c45a7c" flood-opacity=".22"/></filter>' +
      '</defs>' +
      '<rect width="' + W + '" height="' + H + '" fill="url(#' + id + '-bg)"/>' +
      '<rect x="40" y="40" width="' + (W - 80) + '" height="' + (H - 80) + '" rx="46" fill="none" stroke="#f7c5d2" stroke-width="6"/>' +
      '<rect x="68" y="68" width="' + (W - 136) + '" height="' + (H - 136) + '" rx="30" fill="none" stroke="#ef9fb6" stroke-width="3" stroke-dasharray="12 12" opacity=".7"/>' +
      tape +
      place(LoveArt.flowerCluster(), 900, 40, 260, 260) +
      '<g transform="rotate(180 170 1630)">' + place(LoveArt.flowerCluster(), 40, 1500, 260, 260) + '</g>' +
      hearts + sparkles +
      '<text class="t" x="590" y="318" text-anchor="middle" font-size="102">Something special</text>' +
      '<text class="t" x="600" y="444" text-anchor="middle" font-size="102">for you, Cessy <tspan class="s" font-size="74">♡</tspan></text>' +
      '<rect x="' + (qrX - 34) + '" y="' + (qrY - 34) + '" width="' + (qrPx + 68) + '" height="' + (qrPx + 68) + '" rx="44" fill="#fff" filter="url(#' + id + '-sh)"/>' +
      '<rect x="' + (qrX - 34) + '" y="' + (qrY - 34) + '" width="' + (qrPx + 68) + '" height="' + (qrPx + 68) + '" rx="44" fill="none" stroke="#f9d3dd" stroke-width="3"/>' +
      '<g transform="translate(' + qrX + ' ' + qrY + ') scale(' + scale + ')">' + qrInner.markup + '</g>' +
      '<text class="h" x="600" y="1372" text-anchor="middle" font-size="104">Scan me <tspan class="e" font-size="78">💌</tspan></text>' +
      place(LoveArt.hugBears({ heart: true }), 425, 1420, 350, 257) +
      '</svg>\n';
  }

  return {
    COLORS: COLORS,
    validateUrl: validateUrl,
    create: create,
    build: build,
    toSVG: toSVG,
    rasterize: rasterize,
    downscale: downscale,
    verify: verify,
    cardSVG: cardSVG
  };
});
