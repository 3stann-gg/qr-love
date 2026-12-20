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
    uid: uid
  };
});
