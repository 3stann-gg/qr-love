/*!
 * Original SVG illustrations for Cessy's love letter.
 * Two little bears (a caramel one and a cream one with a pink bow),
 * hearts, flowers and doodles. Shared by the website and the QR card.
 * Works in the browser (window.LoveArt) and in Node (require()).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LoveArt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PALETTE = {
    rose: '#c9466c',
    roseDeep: '#a8324f',
    pink: '#f48fb1',
    blush: '#f7b6c8',
    petal: '#fbd3de',
    cream: '#fff8f1',
    gold: '#f6cf8a',
    leaf: '#b5cfa9',
    leafDark: '#93b68a'
  };

  var BEARS = {
    him: {
      fur: '#cd9c7e', shade: '#b88468', light: '#e3bda2', muzzle: '#f7e6d4',
      ear: '#f2b2ba', line: '#5b3a31', cheek: '#f4899f', pad: '#eaa1a9'
    },
    her: {
      fur: '#f8e7da', shade: '#ebcfbd', light: '#fffaf4', muzzle: '#fffdf9',
      ear: '#f7bccb', line: '#6a463b', cheek: '#f5869f', pad: '#f4b3c3',
      bow: '#f27ea0', bowDark: '#d65d83'
    }
  };

  var uidCounter = 0;
  function uid(prefix) {
    uidCounter += 1;
    return (prefix || 'la') + uidCounter + Math.random().toString(36).slice(2, 6);
  }

  function r(n) { return Math.round(n * 100) / 100; }

  /* ---------- Heart geometry (shared with the canvas particles) ---------- */
  // Unit heart, roughly x in [-0.92, 0.92], y in [-0.82, 0.92].
  var HEART_UNIT = [
    ['M', 0, -0.42],
    ['C', -0.08, -0.8, -0.64, -0.92, -0.88, -0.52],
    ['C', -1.08, -0.18, -0.86, 0.22, -0.48, 0.52],
    ['C', -0.28, 0.68, -0.1, 0.8, 0, 0.92],
    ['C', 0.1, 0.8, 0.28, 0.68, 0.48, 0.52],
    ['C', 0.86, 0.22, 1.08, -0.18, 0.88, -0.52],
    ['C', 0.64, -0.92, 0.08, -0.8, 0, -0.42],
    ['Z']
  ];

  /** Heart path centred on (cx, cy), w = total width. */
  function heartPath(cx, cy, w) {
    var s = w / 1.84;
    var oy = -0.05; // optical centring
    return HEART_UNIT.map(function (seg) {
      if (seg[0] === 'Z') return 'Z';
      var out = seg[0];
      for (var i = 1; i < seg.length; i += 2) {
        out += (i > 1 ? ' ' : '') + r(cx + seg[i] * s) + ' ' + r(cy + (seg[i + 1] + oy) * s);
      }
      return out;
    }).join(' ');
  }

  function sparklePath(cx, cy, size) {
    var s = size / 2, k = s * 0.16;
    return 'M' + r(cx) + ' ' + r(cy - s) +
      ' C' + r(cx + k) + ' ' + r(cy - k) + ' ' + r(cx + k) + ' ' + r(cy - k) + ' ' + r(cx + s) + ' ' + r(cy) +
      ' C' + r(cx + k) + ' ' + r(cy + k) + ' ' + r(cx + k) + ' ' + r(cy + k) + ' ' + r(cx) + ' ' + r(cy + s) +
      ' C' + r(cx - k) + ' ' + r(cy + k) + ' ' + r(cx - k) + ' ' + r(cy + k) + ' ' + r(cx - s) + ' ' + r(cy) +
      ' C' + r(cx - k) + ' ' + r(cy - k) + ' ' + r(cx - k) + ' ' + r(cy - k) + ' ' + r(cx) + ' ' + r(cy - s) + 'Z';
  }

  function heartGradient(id) {
    return '<radialGradient id="' + id + '" cx="38%" cy="30%" r="80%">' +
      '<stop offset="0" stop-color="#ffc4d6"/>' +
      '<stop offset=".45" stop-color="#f58bab"/>' +
      '<stop offset="1" stop-color="#d9557c"/>' +
      '</radialGradient>';
  }

  /** A glossy filled heart, as an SVG fragment. */
  function heartShape(cx, cy, w, gradId, opts) {
    opts = opts || {};
    var stroke = opts.stroke === false ? '' :
      ' stroke="' + (opts.stroke || PALETTE.roseDeep) + '" stroke-width="' + (opts.strokeWidth || r(w * 0.05)) + '" stroke-linejoin="round"';
    return '<path class="' + (opts.className || '') + '" d="' + heartPath(cx, cy, w) + '" fill="url(#' + gradId + ')"' + stroke + '/>' +
      '<ellipse cx="' + r(cx - w * 0.22) + '" cy="' + r(cy - w * 0.2) + '" rx="' + r(w * 0.1) + '" ry="' + r(w * 0.065) + '" fill="#fff" opacity=".75" transform="rotate(-30 ' + r(cx - w * 0.22) + ' ' + r(cy - w * 0.2) + ')"/>';
  }

  /* ------------------------------ Bears ------------------------------- */
  // Every bear is drawn in a 200 x 230 local space, centre x = 100, feet at ~y 222.

  function bearDefs(c, id) {
    return '<radialGradient id="' + id + '-head" cx="42%" cy="36%" r="70%">' +
        '<stop offset="0" stop-color="' + c.light + '"/>' +
        '<stop offset=".55" stop-color="' + c.fur + '"/>' +
        '<stop offset="1" stop-color="' + c.shade + '"/>' +
      '</radialGradient>' +
      '<radialGradient id="' + id + '-body" cx="45%" cy="30%" r="80%">' +
        '<stop offset="0" stop-color="' + c.light + '"/>' +
        '<stop offset=".5" stop-color="' + c.fur + '"/>' +
        '<stop offset="1" stop-color="' + c.shade + '"/>' +
      '</radialGradient>';
  }

  function stroke(c, w) {
    return ' stroke="' + c.line + '" stroke-width="' + (w || 3) + '" stroke-linejoin="round" stroke-linecap="round"';
  }

  function bearBody(c, id) {
    return '<path d="M100 124 C139 124 157 153 155 185 C153 209 133 219 100 219 C67 219 47 209 45 185 C43 153 61 124 100 124Z" fill="url(#' + id + '-body)"' + stroke(c) + '/>' +
      '<ellipse cx="100" cy="185" rx="30" ry="25" fill="' + c.muzzle + '" opacity=".92"/>' +
      '<ellipse cx="73" cy="211" rx="21" ry="13" fill="' + c.fur + '"' + stroke(c) + '/>' +
      '<ellipse cx="127" cy="211" rx="21" ry="13" fill="' + c.fur + '"' + stroke(c) + '/>' +
      '<ellipse cx="73" cy="213" rx="9" ry="5.5" fill="' + c.pad + '"/>' +
      '<ellipse cx="127" cy="213" rx="9" ry="5.5" fill="' + c.pad + '"/>';
  }

  function bearHead(c, id, opts) {
    opts = opts || {};
    var eyes;
    if (opts.eyes === 'happy') {
      eyes = '<path d="M67 93 Q76 82 85 93" fill="none"' + stroke(c, 3.8) + '/>' +
        '<path d="M115 93 Q124 82 133 93" fill="none"' + stroke(c, 3.8) + '/>';
    } else {
      eyes = '<g class="bear-eyes">' +
        '<ellipse cx="76" cy="90" rx="6.6" ry="8.3" fill="' + c.line + '"/>' +
        '<ellipse cx="124" cy="90" rx="6.6" ry="8.3" fill="' + c.line + '"/>' +
        '<circle cx="78.5" cy="86.4" r="2.5" fill="#fff"/>' +
        '<circle cx="126.5" cy="86.4" r="2.5" fill="#fff"/>' +
        '<circle cx="74.2" cy="93.2" r="1.1" fill="#fff" opacity=".8"/>' +
        '<circle cx="122.2" cy="93.2" r="1.1" fill="#fff" opacity=".8"/>' +
        '</g>';
    }
    var bow = '';
    if (opts.bow && c.bow) {
      bow = '<g transform="translate(150 30) rotate(16)">' +
        '<path d="M0 0 C-5 -13 -25 -15 -25 -2 C-25 11 -5 8 0 0Z" fill="' + c.bow + '" stroke="' + c.bowDark + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M0 0 C5 -13 25 -15 25 -2 C25 11 5 8 0 0Z" fill="' + c.bow + '" stroke="' + c.bowDark + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M-18 -4 Q-12 -6 -7 -2 M18 -4 Q12 -6 7 -2" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".55" fill="none"/>' +
        '<circle r="5.4" fill="' + c.bowDark + '"/>' +
        '<circle cx="-1.4" cy="-1.6" r="1.6" fill="#fff" opacity=".5"/>' +
        '</g>';
    }
    var tuft = opts.tuft ? '<path d="M93 37 Q97 29 101 36 Q104 30 108 36" fill="none"' + stroke(c, 2.6) + '/>' : '';
    var blush = opts.eyes === 'happy' ? '.75' : '.55';
    return '<g class="bear-head">' +
      '<circle cx="50" cy="50" r="24" fill="' + c.fur + '"' + stroke(c) + '/>' +
      '<circle cx="150" cy="50" r="24" fill="' + c.fur + '"' + stroke(c) + '/>' +
      '<circle cx="51" cy="51" r="13" fill="' + c.ear + '"/>' +
      '<circle cx="149" cy="51" r="13" fill="' + c.ear + '"/>' +
      '<ellipse cx="100" cy="92" rx="66" ry="57" fill="url(#' + id + '-head)"' + stroke(c) + '/>' +
      tuft +
      eyes +
      '<ellipse cx="58" cy="110" rx="12.5" ry="7.5" fill="' + c.cheek + '" opacity="' + blush + '"/>' +
      '<ellipse cx="142" cy="110" rx="12.5" ry="7.5" fill="' + c.cheek + '" opacity="' + blush + '"/>' +
      '<ellipse cx="100" cy="112" rx="25" ry="19" fill="' + c.muzzle + '"/>' +
      '<path d="M91.5 104 Q100 99.5 108.5 104 Q108.5 110.5 100 113.5 Q91.5 110.5 91.5 104Z" fill="' + c.line + '"/>' +
      '<ellipse cx="97" cy="104" rx="2.6" ry="1.4" fill="#fff" opacity=".7"/>' +
      '<path d="M100 113.5 V117.5 M91.5 117 Q95.75 122.5 100 117.5 Q104.25 122.5 108.5 117" fill="none"' + stroke(c, 2.6) + '/>' +
      bow +
      '</g>';
  }

  function arm(c, cx, cy, rot) {
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="13" ry="21" transform="rotate(' + rot + ' ' + cx + ' ' + cy + ')" fill="' + c.fur + '"' + stroke(c) + '/>';
  }

  /**
   * A single bear.
   * opts.variant: 'him' | 'her'
   * opts.pose: 'holdHeart' | 'stand'
   */
  function bear(opts) {
    opts = opts || {};
    var variant = opts.variant || 'him';
    var c = BEARS[variant];
    var id = uid('bear');
    var defs = bearDefs(c, id);
    var arms = '';
    if (opts.pose === 'holdHeart') {
      defs += heartGradient(id + '-heart');
      arms = '<g class="bear-heart">' + heartShape(100, 170, 54, id + '-heart') + '</g>' +
        arm(c, 70, 160, -42) + arm(c, 130, 160, 42) +
        '<ellipse cx="80" cy="171" rx="5" ry="3.4" fill="' + c.pad + '" opacity=".9"/>' +
        '<ellipse cx="120" cy="171" rx="5" ry="3.4" fill="' + c.pad + '" opacity=".9"/>';
    } else {
      arms = arm(c, 54, 167, 24) + arm(c, 146, 167, -24);
    }
    return '<svg class="' + (opts.className || 'bear') + '" viewBox="0 0 200 230" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' + defs + '</defs>' +
      '<g class="bear-body">' + bearBody(c, id) + '</g>' +
      bearHead(c, id, { eyes: opts.eyes, bow: variant === 'her', tuft: variant === 'him' }) +
      '<g class="bear-arms">' + arms + '</g>' +
      '</svg>';
  }

  /* Layout of the hugging pair inside a 340 x 250 viewBox. Exported so the
     running bears in the finale can land on exactly the same spots. */
  var HUG_LAYOUT = {
    width: 340, height: 250,
    him: { x: 4, y: 14, rotate: 6 },
    her: { x: 140, y: 14, rotate: -6 },
    pivot: { x: 100, y: 214 }
  };

  /** Two bears hugging, cheek to cheek. opts.heart adds a little heart above. */
  function hugBears(opts) {
    opts = opts || {};
    var him = BEARS.him, her = BEARS.her;
    var idA = uid('hug'), idB = uid('hug');
    var L = HUG_LAYOUT, P = L.pivot;
    var heartId = idA + '-heart';

    function hugArm(c, d) {
      return '<path d="' + d + '" fill="none" stroke="' + c.line + '" stroke-width="29" stroke-linecap="round"/>' +
        '<path d="' + d + '" fill="none" stroke="' + c.fur + '" stroke-width="23" stroke-linecap="round"/>';
    }

    var herGroup = '<g transform="translate(' + L.her.x + ' ' + L.her.y + ') rotate(' + L.her.rotate + ' ' + P.x + ' ' + P.y + ')">' +
      bearBody(her, idB) + arm(her, 148, 167, -22) +
      bearHead(her, idB, { eyes: 'happy', bow: true }) + '</g>';
    var himGroup = '<g transform="translate(' + L.him.x + ' ' + L.him.y + ') rotate(' + L.him.rotate + ' ' + P.x + ' ' + P.y + ')">' +
      bearBody(him, idA) + arm(him, 52, 167, 22) +
      bearHead(him, idA, { eyes: 'happy', tuft: true }) + '</g>';

    var arms = hugArm(her, 'M196 176 Q166 198 132 196') +
      '<ellipse cx="133" cy="196" rx="5.2" ry="3.6" fill="' + her.pad + '"/>' +
      hugArm(him, 'M150 160 Q186 156 214 182') +
      '<ellipse cx="214" cy="182" rx="5.2" ry="3.6" fill="' + him.pad + '" transform="rotate(40 214 182)"/>';

    var extra = '';
    if (opts.heart) {
      extra = '<g class="hug-heart">' + heartShape(170, 20, 26, heartId, { strokeWidth: 1.6 }) + '</g>' +
        '<path d="' + sparklePath(132, 14, 10) + '" fill="#f7b6c8"/>' +
        '<path d="' + sparklePath(210, 28, 8) + '" fill="#f6cf8a"/>';
    }

    return '<svg class="' + (opts.className || 'hug-bears') + '" viewBox="0 0 ' + L.width + ' ' + L.height + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' + bearDefs(him, idA) + bearDefs(her, idB) + heartGradient(heartId) + '</defs>' +
      '<ellipse cx="170" cy="240" rx="120" ry="7" fill="#e8a3b4" opacity=".22"/>' +
      herGroup + himGroup + arms + extra +
      '</svg>';
  }

  /* ----------------------------- Hearts ------------------------------ */

  function bigHeart(opts) {
    opts = opts || {};
    var id = uid('bh');
    return '<svg class="' + (opts.className || 'big-heart') + '" viewBox="-60 -60 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' + heartGradient(id) +
      '<radialGradient id="' + id + '-glow"><stop offset="0" stop-color="#ffb3c8" stop-opacity=".75"/><stop offset="1" stop-color="#ffb3c8" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<circle r="58" fill="url(#' + id + '-glow)"/>' +
      '<path d="' + heartPath(0, 2, 84) + '" fill="url(#' + id + ')" stroke="#b83c62" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="' + heartPath(0, 2, 70) + '" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="1 5" stroke-linecap="round" opacity=".55"/>' +
      '<ellipse cx="-19" cy="-18" rx="9" ry="5.5" fill="#fff" opacity=".8" transform="rotate(-32 -19 -18)"/>' +
      '<circle cx="-7" cy="-26" r="2.2" fill="#fff" opacity=".8"/>' +
      '<path d="' + sparklePath(36, -34, 14) + '" fill="#fff" opacity=".9"/>' +
      '</svg>';
  }

  function doodleHeart(opts) {
    opts = opts || {};
    var color = opts.color || PALETTE.pink;
    return '<svg class="' + (opts.className || 'doodle-heart') + '" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<path d="M12.4 19.8 C5.5 15.2 2.4 11.3 3.6 7.6 C4.8 4.4 9.4 4.2 11.9 8.3 C14.3 4.2 19.2 4.5 20.4 7.9 C21.8 11.6 18.3 15.6 11.7 20.3" fill="' + color + '" fill-opacity=".18" stroke="' + color + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';
  }

  /* ----------------------------- Flowers ----------------------------- */

  function blossom(cx, cy, size, rot, gradId, center) {
    var out = '';
    for (var i = 0; i < 5; i++) {
      out += '<ellipse cx="' + r(cx) + '" cy="' + r(cy - size * 0.52) + '" rx="' + r(size * 0.4) + '" ry="' + r(size * 0.56) + '" transform="rotate(' + (rot + i * 72) + ' ' + r(cx) + ' ' + r(cy) + ')" fill="url(#' + gradId + ')" stroke="#eb8fa9" stroke-width="1" stroke-opacity=".55"/>';
    }
    out += '<circle cx="' + r(cx) + '" cy="' + r(cy) + '" r="' + r(size * 0.24) + '" fill="' + (center || PALETTE.gold) + '"/>';
    for (var j = 0; j < 5; j++) {
      var a = (rot + j * 72 + 36) * Math.PI / 180;
      out += '<circle cx="' + r(cx + Math.sin(a) * size * 0.34) + '" cy="' + r(cy - Math.cos(a) * size * 0.34) + '" r="' + r(size * 0.045) + '" fill="#e9a76b" opacity=".8"/>';
    }
    return out;
  }

  function leaf(x, y, len, rot, color) {
    var w = len * 0.36;
    return '<path d="M0 0 C' + r(len * 0.3) + ' ' + r(-w) + ' ' + r(len * 0.8) + ' ' + r(-w) + ' ' + len + ' 0 C' + r(len * 0.8) + ' ' + r(w) + ' ' + r(len * 0.3) + ' ' + r(w) + ' 0 0Z" transform="translate(' + x + ' ' + y + ') rotate(' + rot + ')" fill="' + color + '"/>' +
      '<path d="M2 0 L' + r(len * 0.8) + ' 0" transform="translate(' + x + ' ' + y + ') rotate(' + rot + ')" stroke="#fff" stroke-opacity=".45" stroke-width="1" fill="none" stroke-linecap="round"/>';
  }

  /** A small corner bouquet, drawn for the top-right corner (mirror with CSS). */
  function flowerCluster(opts) {
    opts = opts || {};
    var id = uid('fl');
    var g1 = id + '-a', g2 = id + '-b';
    return '<svg class="' + (opts.className || 'flowers') + '" viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<radialGradient id="' + g1 + '" cx="50%" cy="85%" r="90%"><stop offset="0" stop-color="#f58eac"/><stop offset=".55" stop-color="#f9b9ca"/><stop offset="1" stop-color="#fde3ea"/></radialGradient>' +
      '<radialGradient id="' + g2 + '" cx="50%" cy="85%" r="90%"><stop offset="0" stop-color="#f7a9a0"/><stop offset=".6" stop-color="#fcd0c4"/><stop offset="1" stop-color="#fff0e8"/></radialGradient>' +
      '</defs>' +
      leaf(70, 62, 46, -150, PALETTE.leaf) +
      leaf(78, 70, 40, 120, PALETTE.leafDark) +
      leaf(86, 54, 36, -70, PALETTE.leaf) +
      leaf(60, 80, 30, 160, PALETTE.leafDark) +
      '<g class="bloom bloom-1">' + blossom(88, 50, 36, 8, g1) + '</g>' +
      '<g class="bloom bloom-2">' + blossom(52, 82, 26, 30, g2) + '</g>' +
      '<g class="bloom bloom-3">' + blossom(112, 92, 20, -12, g1) + '</g>' +
      '<ellipse cx="40" cy="44" rx="6" ry="8.5" transform="rotate(-35 40 44)" fill="#f9b9ca" stroke="#eb8fa9" stroke-width="1"/>' +
      '<path d="M44 50 Q50 58 56 60" stroke="' + PALETTE.leafDark + '" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
      '<circle cx="118" cy="56" r="3.2" fill="#f7b6c8"/>' +
      '<circle cx="28" cy="98" r="2.6" fill="#f6cf8a"/>' +
      '<circle cx="96" cy="122" r="2.2" fill="#f7b6c8"/>' +
      '</svg>';
  }

  function sparkle(opts) {
    opts = opts || {};
    return '<svg class="' + (opts.className || 'sparkle') + '" viewBox="-12 -12 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<path d="' + sparklePath(0, 0, 22) + '" fill="' + (opts.color || '#fff') + '"/></svg>';
  }

  /* ================================================================== *
   * Version 2 — rigged characters and new storybook props.
   * Everything below is built from the same shapes and colours as the
   * bears above, split into named parts so each one can move on its own.
   * (The functions above are unchanged; the QR card still uses them.)
   * ================================================================== */

  function o(x, y) { return 'transform-origin:' + x + 'px ' + y + 'px'; }

  /**
   * A bear head with every expression part included (only the default
   * ones are visible). opts: { bow, tuft, lookX, lookY, prefix }
   */
  function rigHead(c, id, opts) {
    opts = opts || {};
    var lx = opts.lookX || 0, ly = opts.lookY || 0;
    var p = opts.prefix || 'b';
    var bow = '';
    if (opts.bow && c.bow) {
      bow = '<g transform="translate(150 30) rotate(16)"><g class="' + p + '-bow" style="' + o(0, 0) + '">' +
        '<path d="M0 0 C-5 -13 -25 -15 -25 -2 C-25 11 -5 8 0 0Z" fill="' + c.bow + '" stroke="' + c.bowDark + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M0 0 C5 -13 25 -15 25 -2 C25 11 5 8 0 0Z" fill="' + c.bow + '" stroke="' + c.bowDark + '" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M-18 -4 Q-12 -6 -7 -2 M18 -4 Q12 -6 7 -2" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".55" fill="none"/>' +
        '<circle r="5.4" fill="' + c.bowDark + '"/><circle cx="-1.4" cy="-1.6" r="1.6" fill="#fff" opacity=".5"/>' +
        '</g></g>';
    }
    var ear = function (side, cx) {
      var pivotX = side === 'l' ? 64 : 136;
      return '<g class="' + p + '-ear ' + p + '-ear-' + side + '" style="' + o(pivotX, 70) + '">' +
        '<circle cx="' + cx + '" cy="50" r="24" fill="' + c.fur + '"' + stroke(c) + '/>' +
        '<circle cx="' + (cx + (side === 'l' ? 1 : -1)) + '" cy="51" r="13" fill="' + c.ear + '"/>' +
        '<path d="M' + (cx - 9) + ' 44 Q' + cx + ' 38 ' + (cx + 9) + ' 44" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>' +
        '</g>';
    };
    var ex = 76 + lx, ex2 = 124 + lx, ey = 90 + ly;
    return '<g class="' + p + '-head" style="' + o(100, 142) + '">' +
      ear('l', 50) + ear('r', 150) +
      '<ellipse cx="100" cy="92" rx="66" ry="57" fill="url(#' + id + '-head)"' + stroke(c) + '/>' +
      '<path d="M62 62 Q78 46 100 44" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="5" stroke-linecap="round"/>' +
      (opts.tuft ? '<path d="M93 37 Q97 29 101 36 Q104 30 108 36" fill="none"' + stroke(c, 2.6) + '/>' : '') +
      // open eyes (blink by squashing this group)
      '<g class="' + p + '-eyes" style="' + o(100, ey) + '">' +
        '<ellipse cx="' + ex + '" cy="' + ey + '" rx="6.6" ry="8.3" fill="' + c.line + '"/>' +
        '<ellipse cx="' + ex2 + '" cy="' + ey + '" rx="6.6" ry="8.3" fill="' + c.line + '"/>' +
        '<circle cx="' + (ex + 2.5) + '" cy="' + (ey - 3.6) + '" r="2.5" fill="#fff"/>' +
        '<circle cx="' + (ex2 + 2.5) + '" cy="' + (ey - 3.6) + '" r="2.5" fill="#fff"/>' +
        '<circle cx="' + (ex - 1.8) + '" cy="' + (ey + 3.2) + '" r="1.1" fill="#fff" opacity=".8"/>' +
        '<circle cx="' + (ex2 - 1.8) + '" cy="' + (ey + 3.2) + '" r="1.1" fill="#fff" opacity=".8"/>' +
        '<g class="' + p + '-sparkle-eyes" opacity="0">' +
          '<path d="' + sparklePath(ex + 1.5, ey - 1, 7) + '" fill="#fff"/>' +
          '<path d="' + sparklePath(ex2 + 1.5, ey - 1, 7) + '" fill="#fff"/>' +
        '</g>' +
      '</g>' +
      // happy, closed eyes  ^  ^
      '<g class="' + p + '-eyes-happy" opacity="0">' +
        '<path d="M67 93 Q76 82 85 93" fill="none"' + stroke(c, 3.8) + '/>' +
        '<path d="M115 93 Q124 82 133 93" fill="none"' + stroke(c, 3.8) + '/>' +
      '</g>' +
      // soft everyday blush
      '<g class="' + p + '-cheeks" style="' + o(100, 110) + '">' +
        '<ellipse cx="58" cy="110" rx="12.5" ry="7.5" fill="' + c.cheek + '" opacity=".55"/>' +
        '<ellipse cx="142" cy="110" rx="12.5" ry="7.5" fill="' + c.cheek + '" opacity=".55"/>' +
      '</g>' +
      // the big shy blush with little lines
      '<g class="' + p + '-blush" opacity="0">' +
        '<ellipse cx="57" cy="111" rx="16" ry="9.5" fill="#f2557f" opacity=".55"/>' +
        '<ellipse cx="143" cy="111" rx="16" ry="9.5" fill="#f2557f" opacity=".55"/>' +
        '<path d="M50 106 l-3 8 M57 106 l-3 8 M64 106 l-3 8 M143 106 l-3 8 M150 106 l-3 8 M136 106 l-3 8" stroke="#e0456f" stroke-width="1.8" stroke-linecap="round" opacity=".75"/>' +
      '</g>' +
      '<ellipse cx="100" cy="112" rx="25" ry="19" fill="' + c.muzzle + '"/>' +
      '<path d="M91.5 104 Q100 99.5 108.5 104 Q108.5 110.5 100 113.5 Q91.5 110.5 91.5 104Z" fill="' + c.line + '"/>' +
      '<ellipse cx="97" cy="104" rx="2.6" ry="1.4" fill="#fff" opacity=".7"/>' +
      '<g class="' + p + '-mouth">' +
        '<path d="M100 113.5 V117.5 M91.5 117 Q95.75 122.5 100 117.5 Q104.25 122.5 108.5 117" fill="none"' + stroke(c, 2.6) + '/>' +
      '</g>' +
      '<g class="' + p + '-mouth-open" opacity="0">' +
        '<path d="M100 113.5 V116 M92 117 Q100 131 108 117 Q100 120.5 92 117Z" fill="' + c.line + '"' + stroke(c, 2.2) + '/>' +
        '<path d="M95.5 123.5 Q100 120.5 104.5 123.5 Q100 127.5 95.5 123.5Z" fill="#f28da5"/>' +
      '</g>' +
      '<g class="' + p + '-mouth-kiss" opacity="0">' +
        '<path d="M100 113.5 V115.5" fill="none"' + stroke(c, 2.4) + '/>' +
        '<path d="M97.5 116.5 Q103.5 116 103.2 119.2 Q103 121.2 99.6 121.3 Q104 121.6 103.6 124.4 Q103 127.2 97.8 126.6" fill="none"' + stroke(c, 2.6) + '/>' +
      '</g>' +
      bow +
      '</g>';
  }

  /**
   * The intro bear, in parts: ears, eyes, cheeks, mouths, arms and the heart
   * can all be animated separately. Same look as bear({pose:'holdHeart'}).
   */
  function rigBear(opts) {
    opts = opts || {};
    var variant = opts.variant || 'him';
    var c = BEARS[variant];
    var id = uid('rig');
    var defs = bearDefs(c, id) + heartGradient(id + '-heart');
    var armL = '<g class="b-arm b-arm-l" style="' + o(58, 146) + '">' + arm(c, 70, 160, -42) +
      '<ellipse cx="80" cy="171" rx="5" ry="3.4" fill="' + c.pad + '" opacity=".9"/></g>';
    var armR = '<g class="b-arm b-arm-r" style="' + o(142, 146) + '">' + arm(c, 130, 160, 42) +
      '<ellipse cx="120" cy="171" rx="5" ry="3.4" fill="' + c.pad + '" opacity=".9"/></g>';
    return '<svg class="' + (opts.className || 'bear bear-rig') + '" viewBox="0 0 200 230" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' + defs + '</defs>' +
      '<g class="b-root" style="' + o(100, 222) + '">' +
        '<g class="b-body" style="' + o(100, 219) + '">' + bearBody(c, id) + '</g>' +
        rigHead(c, id, { bow: variant === 'her', tuft: variant === 'him' }) +
        '<g class="b-heart" style="' + o(100, 170) + '">' + heartShape(100, 170, 54, id + '-heart') + '</g>' +
        armL + armR +
      '</g>' +
      '</svg>';
  }

  /**
   * The two bears for "Hold to hug": they start a little apart and the page
   * moves them together. Same final pose as hugBears().
   */
  function hugRig() {
    var him = BEARS.him, her = BEARS.her;
    var idA = uid('hr'), idB = uid('hr');
    var L = HUG_LAYOUT, P = L.pivot;
    function hugArm(c, d, cls) {
      return '<g class="' + cls + '">' +
        '<path class="hr-arm-line" d="' + d + '" fill="none" stroke="' + c.line + '" stroke-width="29" stroke-linecap="round"/>' +
        '<path class="hr-arm-fur" d="' + d + '" fill="none" stroke="' + c.fur + '" stroke-width="23" stroke-linecap="round"/>' +
        '</g>';
    }
    function bearGroup(name, c, id, layout, outer, inner, headOpts) {
      var px = layout.x + P.x, py = layout.y + P.y;
      return '<g class="hr-run hr-run-' + name + '"><g class="hr-hop" style="' + o(px, py) + '">' +
        '<g class="hr-bear hr-' + name + '" style="' + o(px, py) + '">' +
          '<g transform="translate(' + layout.x + ' ' + layout.y + ')">' +
            bearBody(c, id) + arm(c, outer[0], outer[1], outer[2]) +
            '<g class="hr-inner" style="' + o(inner[3], inner[4]) + '">' + arm(c, inner[0], inner[1], inner[2]) +
              '<ellipse cx="' + (inner[0] + (inner[2] < 0 ? 8 : -8)) + '" cy="' + (inner[1] + 17) + '" rx="5" ry="3.4" fill="' + c.pad + '" opacity=".9"/></g>' +
            rigHead(c, id, headOpts) +
          '</g>' +
        '</g></g></g>';
    }
    return '<svg class="hug-rig" viewBox="0 0 ' + L.width + ' ' + L.height + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' + bearDefs(him, idA) + bearDefs(her, idB) + '</defs>' +
      '<ellipse class="hr-shadow" cx="170" cy="240" rx="120" ry="7" fill="#e8a3b4" opacity=".22"/>' +
      bearGroup('her', her, idB, L.her, [148, 167, -22], [52, 167, 24, 60, 146], { bow: true, prefix: 'h' }) +
      bearGroup('him', him, idA, L.him, [52, 167, 22], [146, 167, -24, 140, 146], { tuft: true, prefix: 'h' }) +
      '<g class="hr-arms hr-arms-her" style="' + o(L.her.x + P.x, L.her.y + P.y) + '">' +
        hugArm(her, 'M196 176 Q166 198 132 196', 'hr-wrap') +
        '<ellipse class="hr-pad" cx="133" cy="196" rx="5.2" ry="3.6" fill="' + her.pad + '" opacity="0"/></g>' +
      '<g class="hr-arms hr-arms-him" style="' + o(L.him.x + P.x, L.him.y + P.y) + '">' +
        hugArm(him, 'M150 160 Q186 156 214 182', 'hr-wrap') +
        '<ellipse class="hr-pad" cx="214" cy="182" rx="5.2" ry="3.6" fill="' + him.pad + '" transform="rotate(40 214 182)" opacity="0"/></g>' +
      '</svg>';
  }

  /** The two bears sitting on a little hill, looking up at the night sky. */
  function skyBears() {
    var him = BEARS.him, her = BEARS.her;
    var idA = uid('sb'), idB = uid('sb'), hill = uid('hill');
    function sitting(name, c, id, tx, ty, s, headOpts) {
      var px = tx + 100 * s, py = ty + 219 * s;
      return '<g class="sb-bear sb-' + name + '" style="' + o(px, py) + '">' +
        '<g transform="translate(' + tx + ' ' + ty + ') scale(' + s + ')">' +
          bearBody(c, id) +
          arm(c, 66, 172, -30) + arm(c, 134, 172, 30) +
          rigHead(c, id, headOpts) +
        '</g></g>';
    }
    var tufts = '';
    [[34, 171], [70, 169], [318, 170], [284, 168], [176, 170]].forEach(function (t) {
      tufts += '<path d="M' + t[0] + ' ' + t[1] + ' q-2 -9 -6 -12 M' + t[0] + ' ' + t[1] + ' q1 -10 4 -14 M' + t[0] + ' ' + t[1] + ' q4 -7 9 -9" fill="none" stroke="#3f2f6a" stroke-width="2.2" stroke-linecap="round"/>';
    });
    // The hill itself is drawn by the page, full width, under this picture.
    return '<svg class="sky-bears" viewBox="0 0 360 230" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' + bearDefs(him, idA) + bearDefs(her, idB) +
        '<radialGradient id="' + hill + '-glow"><stop offset="0" stop-color="#f6d9ff" stop-opacity=".34"/><stop offset="1" stop-color="#f6d9ff" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<ellipse cx="180" cy="110" rx="160" ry="105" fill="url(#' + hill + '-glow)"/>' +
      tufts +
      '<ellipse cx="180" cy="168" rx="120" ry="5" fill="#160f30" opacity=".35"/>' +
      sitting('him', him, idA, 52, 4, 0.74, { tuft: true, lookY: -7, lookX: 1, prefix: 's' }) +
      sitting('her', her, idB, 160, 13, 0.7, { bow: true, lookY: -7, lookX: -1, prefix: 's' }) +
      '</svg>';
  }

  /* ------------------------- Love meter heart ------------------------- */

  /** A glass heart that fills with pink. The page moves .fh-liquid up. */
  function fillHeart(opts) {
    opts = opts || {};
    var id = uid('fh');
    var wave = function (amp, len) {
      var d = 'M-200 0';
      for (var x = -200; x < 200; x += len) d += ' Q' + (x + len / 4) + ' ' + (-amp) + ' ' + (x + len / 2) + ' 0 T' + (x + len) + ' 0';
      return d + ' V90 H-200Z';
    };
    return '<svg class="' + (opts.className || 'fill-heart') + '" viewBox="-60 -60 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' +
        '<clipPath id="' + id + '-clip"><path d="' + heartPath(0, 2, 84) + '"/></clipPath>' +
        '<linearGradient id="' + id + '-liq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9cbb"/><stop offset="1" stop-color="#e0507b"/></linearGradient>' +
        '<radialGradient id="' + id + '-glow"><stop offset="0" stop-color="#ffb3c8" stop-opacity=".9"/><stop offset="1" stop-color="#ffb3c8" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="' + id + '-glass" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#fffafb"/><stop offset="1" stop-color="#fde3ea"/></radialGradient>' +
      '</defs>' +
      '<circle class="fh-glow" r="60" fill="url(#' + id + '-glow)" opacity=".55"/>' +
      '<path d="' + heartPath(0, 2, 84) + '" fill="url(#' + id + '-glass)"/>' +
      '<g clip-path="url(#' + id + '-clip)">' +
        '<g class="fh-liquid" style="transform:translateY(46px)">' +
          '<path class="fh-wave fh-wave-back" d="' + wave(3.5, 36) + '" fill="#ffc2d4"/>' +
          '<path class="fh-wave fh-wave-front" d="' + wave(4, 44) + '" fill="url(#' + id + '-liq)" transform="translate(0 3)"/>' +
        '</g>' +
      '</g>' +
      '<path d="' + heartPath(0, 2, 84) + '" fill="none" stroke="#c9466c" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="' + heartPath(0, 2, 72) + '" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="1 5" stroke-linecap="round" opacity=".7"/>' +
      '<ellipse cx="-19" cy="-18" rx="9" ry="5.5" fill="#fff" opacity=".85" transform="rotate(-32 -19 -18)"/>' +
      '<circle cx="-7" cy="-26" r="2.2" fill="#fff" opacity=".85"/>' +
      '</svg>';
  }

  /* ---------------------------- Gift box ------------------------------ */

  function giftBox() {
    var id = uid('gb');
    var dots = '';
    [[50, 118], [76, 150], [52, 178], [150, 116], [170, 148], [146, 180], [84, 112], [136, 168]].forEach(function (d, i) {
      dots += i % 2 ? '<circle cx="' + d[0] + '" cy="' + d[1] + '" r="3.2" fill="#fff" opacity=".55"/>'
        : '<path d="' + heartPath(d[0], d[1], 10) + '" fill="#fff" opacity=".6"/>';
    });
    var rays = '';
    for (var i = 0; i < 9; i++) {
      var a = -90 + (i - 4) * 17;
      rays += '<path d="M110 92 L' + r(110 + Math.cos((a - 4) * Math.PI / 180) * 150) + ' ' + r(92 + Math.sin((a - 4) * Math.PI / 180) * 150) +
        ' L' + r(110 + Math.cos((a + 4) * Math.PI / 180) * 150) + ' ' + r(92 + Math.sin((a + 4) * Math.PI / 180) * 150) + 'Z" fill="url(#' + id + '-ray)"/>';
    }
    return '<svg class="gift-box" viewBox="0 0 220 210" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' +
        '<linearGradient id="' + id + '-body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbbccd"/><stop offset=".55" stop-color="#f6a1b9"/><stop offset="1" stop-color="#ec86a4"/></linearGradient>' +
        '<linearGradient id="' + id + '-lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdc9d7"/><stop offset="1" stop-color="#f4a0b8"/></linearGradient>' +
        '<linearGradient id="' + id + '-rib" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c93d66"/><stop offset=".45" stop-color="#e8628b"/><stop offset="1" stop-color="#c93d66"/></linearGradient>' +
        '<linearGradient id="' + id + '-ray" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff4c7" stop-opacity=".9"/><stop offset="1" stop-color="#fff4c7" stop-opacity="0"/></linearGradient>' +
        '<radialGradient id="' + id + '-in" cx="50%" cy="0%" r="100%"><stop offset="0" stop-color="#fff2c4"/><stop offset=".5" stop-color="#ffd2dd"/><stop offset="1" stop-color="#c55a7c"/></radialGradient>' +
      '</defs>' +
      '<ellipse class="gb-shadow" cx="110" cy="200" rx="84" ry="8" fill="#d97595" opacity=".25"/>' +
      '<g class="gb-glow" opacity="0" style="' + o(110, 92) + '">' + rays + '</g>' +
      '<g class="gb-body">' +
        '<rect x="30" y="92" width="160" height="104" rx="10" fill="url(#' + id + '-body)" stroke="#d9668a" stroke-width="2.4"/>' +
        dots +
        '<rect x="30" y="92" width="160" height="14" fill="#d9668a" opacity=".18"/>' +
        '<path d="M40 188 H180" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>' +
      '</g>' +
      '<g class="gb-inside" opacity="0"><rect x="34" y="86" width="152" height="14" rx="6" fill="url(#' + id + '-in)"/></g>' +
      '<g class="gb-strap" style="' + o(110, 196) + '">' +
        '<rect x="97" y="92" width="26" height="104" fill="url(#' + id + '-rib)"/>' +
        '<path d="M101 96 V192" stroke="#fff" stroke-opacity=".4" stroke-width="2"/>' +
      '</g>' +
      '<g class="gb-lid" style="' + o(110, 96) + '">' +
        '<rect x="22" y="66" width="176" height="30" rx="8" fill="url(#' + id + '-lid)" stroke="#d9668a" stroke-width="2.4"/>' +
        '<path d="M30 72 H190" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" stroke-linecap="round"/>' +
        '<rect x="22" y="88" width="176" height="8" rx="3" fill="#d9668a" opacity=".2"/>' +
        '<g class="gb-strap-lid"><rect x="96" y="66" width="28" height="30" fill="url(#' + id + '-rib)"/></g>' +
      '</g>' +
      '<g class="gb-bow" style="' + o(110, 66) + '">' +
        '<g class="gb-tail gb-tail-l" style="' + o(106, 66) + '"><path d="M106 64 C98 78 88 86 80 92 L90 96 L94 88 C100 82 106 76 110 66Z" fill="#c93d66"/></g>' +
        '<g class="gb-tail gb-tail-r" style="' + o(114, 66) + '"><path d="M114 64 C122 78 132 86 140 92 L130 96 L126 88 C120 82 114 76 110 66Z" fill="#c93d66"/></g>' +
        '<g class="gb-loop gb-loop-l" style="' + o(108, 62) + '">' +
          '<path d="M108 62 C92 34 58 36 64 56 C68 72 96 70 108 62Z" fill="url(#' + id + '-rib)" stroke="#b23259" stroke-width="2" stroke-linejoin="round"/>' +
          '<path d="M100 58 C88 46 74 46 72 54" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/></g>' +
        '<g class="gb-loop gb-loop-r" style="' + o(112, 62) + '">' +
          '<path d="M112 62 C128 34 162 36 156 56 C152 72 124 70 112 62Z" fill="url(#' + id + '-rib)" stroke="#b23259" stroke-width="2" stroke-linejoin="round"/>' +
          '<path d="M120 58 C132 46 146 46 148 54" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/></g>' +
        '<ellipse class="gb-knot" cx="110" cy="63" rx="10" ry="9" fill="#d9507a" stroke="#b23259" stroke-width="2"/>' +
        '<ellipse cx="107" cy="60" rx="3.5" ry="2.2" fill="#fff" opacity=".5"/>' +
      '</g>' +
      '</svg>';
  }

  /* --------------------- Coupon icons & stamp ------------------------ */

  function couponIcon(kind) {
    var id = uid('ci');
    if (kind === 'kiss') {
      return '<svg class="coupon-icon" viewBox="0 0 80 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
        '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f27aa0"/><stop offset="1" stop-color="#d24070"/></linearGradient></defs>' +
        '<path d="M10 34 C18 22 28 18 34 22 C37 24 39 25 40 25 C41 25 43 24 46 22 C52 18 62 22 70 34 C60 36 52 38 40 38 C28 38 20 36 10 34Z" fill="url(#' + id + ')"/>' +
        '<path d="M10 34 C20 36 28 38 40 38 C52 38 60 36 70 34 C62 48 52 54 40 54 C28 54 18 48 10 34Z" fill="url(#' + id + ')"/>' +
        '<path d="M12 34.5 C24 37 32 38.5 40 38.5 C48 38.5 56 37 68 34.5" fill="none" stroke="#a52a55" stroke-width="1.6" stroke-linecap="round"/>' +
        '<ellipse cx="30" cy="45" rx="6" ry="2.2" fill="#fff" opacity=".45"/>' +
        '<path d="' + heartPath(66, 14, 11) + '" fill="#f7a8bf"/><path d="' + heartPath(14, 12, 8) + '" fill="#f6cf8a"/>' +
        '</svg>';
    }
    if (kind === 'hug') {
      return '<div class="coupon-icon">' + hugBears({ heart: false, className: 'coupon-hug-art' }) + '</div>';
    }
    return '<svg class="coupon-icon" viewBox="0 0 80 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<path d="M16 14 H56 L66 24 V54 H16Z" fill="#fffaf2" stroke="#d9a07a" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M56 14 V24 H66" fill="#f3e2cf" stroke="#d9a07a" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M24 30 H50 M24 37 H56 M24 44 H44" stroke="#e7c3a8" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="' + heartPath(56, 46, 16) + '" fill="#e8628b" stroke="#b83c62" stroke-width="1.4"/>' +
      '<text x="40" y="12" text-anchor="middle" font-family="Caveat, cursive" font-size="12" fill="#c9466c">shh...</text>' +
      '</svg>';
  }

  function stamp(label) {
    return '<svg class="stamp" viewBox="-30 -30 60 60" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<circle r="26" fill="none" stroke="#d24f78" stroke-width="2.2" opacity=".8"/>' +
      '<circle r="20.5" fill="none" stroke="#d24f78" stroke-width="1.2" stroke-dasharray="2 2.6" opacity=".8"/>' +
      '<path d="' + heartPath(0, -4, 14) + '" fill="#d24f78" opacity=".8"/>' +
      '<text y="15" text-anchor="middle" font-family="Lora, Georgia, serif" font-size="7.5" font-weight="600" letter-spacing="1.4" fill="#d24f78" opacity=".85">' + (label || 'LOVE') + '</text>' +
      '</svg>';
  }

  function tinyBow() {
    return '<svg class="tiny-bow" viewBox="-20 -12 40 26" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<path d="M0 0 C-4 -10 -18 -11 -18 -1 C-18 9 -4 6 0 0Z" fill="#f27ea0" stroke="#d65d83" stroke-width="1.8"/>' +
      '<path d="M0 0 C4 -10 18 -11 18 -1 C18 9 4 6 0 0Z" fill="#f27ea0" stroke="#d65d83" stroke-width="1.8"/>' +
      '<path d="M-2 2 L-7 12 M2 2 L7 12" stroke="#d65d83" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle r="3.6" fill="#d65d83"/></svg>';
  }

  /* --------------------------- Night sky ----------------------------- */

  function moon() {
    var id = uid('moon');
    return '<svg class="moon" viewBox="-60 -60 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' +
        '<radialGradient id="' + id + '-glow"><stop offset=".3" stop-color="#fff3d6" stop-opacity=".32"/><stop offset="1" stop-color="#fff3d6" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="' + id + '-face" cx="35%" cy="35%" r="80%"><stop offset="0" stop-color="#fffbef"/><stop offset="1" stop-color="#f6dfb4"/></radialGradient>' +
        '<mask id="' + id + '-cut"><rect x="-60" y="-60" width="120" height="120" fill="#fff"/><circle cx="15" cy="-11" r="25" fill="#000"/></mask>' +
      '</defs>' +
      '<circle class="moon-glow" r="58" fill="url(#' + id + '-glow)"/>' +
      '<g mask="url(#' + id + '-cut)">' +
        '<circle r="29" fill="url(#' + id + '-face)"/>' +
        '<circle cx="-14" cy="8" r="4" fill="#ecd09d" opacity=".55"/>' +
        '<circle cx="-6" cy="19" r="2.6" fill="#ecd09d" opacity=".5"/>' +
        '<circle cx="-19" cy="-6" r="2.2" fill="#ecd09d" opacity=".45"/>' +
      '</g>' +
      '</svg>';
  }

  function cloud(opts) {
    opts = opts || {};
    var id = uid('cl');
    return '<svg class="' + (opts.className || 'cloud') + '" viewBox="0 0 200 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3e6ff" stop-opacity=".9"/><stop offset="1" stop-color="#b9a3df" stop-opacity=".55"/></linearGradient></defs>' +
      '<path d="M22 66 C4 66 4 44 22 42 C22 24 46 18 58 30 C66 10 102 6 112 28 C122 16 150 18 152 38 C172 34 190 48 180 66 Z" fill="url(#' + id + ')"/>' +
      '</svg>';
  }

  /** Points around the heart outline, for the constellation. */
  function heartPoints(cx, cy, w) {
    var s = w / 1.84, pts = [];
    var segs = HEART_UNIT.slice(1, 7);
    var px = HEART_UNIT[0][1], py = HEART_UNIT[0][2];
    function bez(p0, p1, p2, p3, t) { var u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3; }
    segs.forEach(function (sg) {
      [0, 0.5].forEach(function (t) {
        pts.push([r(cx + bez(px, sg[1], sg[3], sg[5], t) * s), r(cy + (bez(py, sg[2], sg[4], sg[6], t) - 0.05) * s)]);
      });
      px = sg[5]; py = sg[6];
    });
    return pts;
  }

  /** A constellation that draws itself into a heart. */
  function constellationHeart() {
    var id = uid('ch');
    var pts = heartPoints(100, 92, 168);
    // Start at the bottom tip and go round, so the heart closes nicely.
    var start = 6; // index of the bottom tip
    var order = pts.slice(start).concat(pts.slice(0, start));
    var jitter = [[0, 0], [-2, 1], [1, -2], [2, 1], [-1, 2], [1, 1], [0, -1], [-2, -1], [1, 2], [2, -1], [-1, 1], [1, -2]];
    order = order.map(function (p, i) { return [r(p[0] + jitter[i % jitter.length][0]), r(p[1] + jitter[i % jitter.length][1])]; });
    var d = 'M' + order.map(function (p) { return p[0] + ' ' + p[1]; }).join(' L') + ' Z';
    var stars = order.map(function (p, i) {
      var big = i % 3 === 0;
      return '<g class="c-star" style="' + o(p[0], p[1]) + '">' +
        '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (big ? 9 : 7) + '" fill="url(#' + id + '-sg)"/>' +
        '<path d="' + sparklePath(p[0], p[1], big ? 11 : 8) + '" fill="#fff"/></g>';
    }).join('');
    return '<svg class="constellation" viewBox="0 0 200 184" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' +
        '<radialGradient id="' + id + '-sg"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".35" stop-color="#ffd6f0" stop-opacity=".5"/><stop offset="1" stop-color="#ffd6f0" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="' + id + '-fill" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#ffc7de" stop-opacity=".75"/><stop offset="1" stop-color="#ff8fbf" stop-opacity=".12"/></radialGradient>' +
      '</defs>' +
      '<path class="c-fill" d="' + heartPath(100, 92, 168) + '" fill="url(#' + id + '-fill)" opacity="0"/>' +
      '<path class="c-line" d="' + d + '" fill="none" stroke="#fde7ff" stroke-opacity=".7" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/>' +
      stars +
      '</svg>';
  }

  return {
    PALETTE: PALETTE,
    BEARS: BEARS,
    HUG_LAYOUT: HUG_LAYOUT,
    HEART_UNIT: HEART_UNIT,
    heartPath: heartPath,
    sparklePath: sparklePath,
    bear: bear,
    hugBears: hugBears,
    bigHeart: bigHeart,
    doodleHeart: doodleHeart,
    flowerCluster: flowerCluster,
    sparkle: sparkle,
    uid: uid,
    // Version 2
    rigBear: rigBear,
    hugRig: hugRig,
    skyBears: skyBears,
    fillHeart: fillHeart,
    giftBox: giftBox,
    couponIcon: couponIcon,
    stamp: stamp,
    tinyBow: tinyBow,
    moon: moon,
    cloud: cloud,
    constellationHeart: constellationHeart
  };
});
