// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/lockClock.js -- the big lock-screen clock with 1:1 iOS Rail vector contours
// matched to the 11:26 reference photo and pure colorless translucent frosted glass (zero 3D rim).
(function () {
  window.BeamPhone = window.BeamPhone || {};

  var SCALE = 1.28;        // CSS px per reference-photo pixel (105 refPx cap height -> 134.4 CSS px)
  var R = 2.5;             // canvas pixels per CSS px (high-DPI sharpness)
  var SLOT_H = 160;        // CSS px height of .bp-lock-time
  var TOP_REF_Y = 10.0;    // top margin in refPx (centers 105 refPx height inside 125 refPx slot)
  var ENV_DIV = 8;         // smooth frosted wallpaper blur scale

  var WEIGHTS = [
    { weight: 200, name: 'Thin', file: 'SFProDisplay-Thin.woff' },
    { weight: 300, name: 'Light', file: 'SFProDisplay-Light.woff' },
    { weight: 400, name: 'Regular', file: 'SFProDisplay-Regular.woff' },
    { weight: 500, name: 'Medium', file: 'SFProDisplay-Medium.woff' },
    { weight: 600, name: 'Semibold', file: 'SFProDisplay-Semibold.woff' },
    { weight: 700, name: 'Bold', file: 'SFProDisplay-Bold.woff' }
  ];

  // Liquid Glass tuning. frostOpacity = how much of the wallpaper behind is blurred (0 = sharp, 1 = fully
  // frosted), rimStrength = brightness of the edge light, bevelDepth = how strongly the edges bend the
  // wallpaper (the lens effect). All three can be changed live with setConfig().
  var cfg = {
    weight: 400,
    frostOpacity: 0.62,
    rimStrength: 1.0,
    bevelDepth: 1.0
  };

  var geoCache = {};

  function traceRoundedPoly(c, pts) {
    var n = pts.length;
    if (n < 3) return;
    var pPrev = pts[n - 1], p0 = pts[0];
    c.moveTo((pPrev[0] + p0[0]) * 0.5, (pPrev[1] + p0[1]) * 0.5);
    for (var i = 0; i < n; i++) {
      var p1 = pts[i];
      var p2 = pts[(i + 1) % n];
      var r = p1[2] || 0;
      if (r > 0) {
        c.arcTo(p1[0], p1[1], p2[0], p2[1], r);
      } else {
        c.lineTo(p1[0], p1[1]);
      }
    }
    c.closePath();
  }

  function fillStadium(c, cx, cy1, cy2, r) {
    c.beginPath();
    c.moveTo(cx - r, cy1);
    c.arc(cx, cy1, r, Math.PI, 0, false);
    c.lineTo(cx + r, cy2);
    c.arc(cx, cy2, r, 0, Math.PI, false);
    c.closePath();
    c.fill();
  }

  function punchStadium(c, cx, cy1, cy2, r) {
    c.save();
    c.globalCompositeOperation = 'destination-out';
    fillStadium(c, cx, cy1, cy2, r);
    c.restore();
  }

  function fillHorseshoeArch(c, cx, cy, rOut, rIn, yLeft, yRight, dir, rCorner) {
    var rc = rCorner || 1.5;
    c.beginPath();
    if (dir === 1) {
      c.moveTo(cx - rOut, (cy + yLeft) * 0.5);
      c.lineTo(cx - rOut, cy);
      c.arc(cx, cy, rOut, Math.PI, 0, false);
      c.arcTo(cx + rOut, yRight, cx + rIn, yRight, rc);
      c.arcTo(cx + rIn, yRight, cx + rIn, cy, rc);
      c.lineTo(cx + rIn, cy);
      c.arc(cx, cy, rIn, 0, Math.PI, true);
      c.arcTo(cx - rIn, yLeft, cx - rOut, yLeft, rc);
      c.arcTo(cx - rOut, yLeft, cx - rOut, cy, rc);
      c.closePath();
    } else {
      c.moveTo(cx - rOut, (cy + yLeft) * 0.5);
      c.lineTo(cx - rOut, cy);
      c.arc(cx, cy, rOut, Math.PI, 0, true);
      c.arcTo(cx + rOut, yRight, cx + rIn, yRight, rc);
      c.arcTo(cx + rIn, yRight, cx + rIn, cy, rc);
      c.lineTo(cx + rIn, cy);
      c.arc(cx, cy, rIn, 0, Math.PI, false);
      c.arcTo(cx - rIn, yLeft, cx - rOut, yLeft, rc);
      c.arcTo(cx - rOut, yLeft, cx - rOut, cy, rc);
      c.closePath();
    }
    c.fill();
  }

  // Exact 1:1 iOS Lock Screen Rail vector glyphs in the 105-refPx coordinate grid of the 11:26 photo
  // Uniform stroke thickness T = 10.8 refPx across all vertical stems, horizontal bars, diagonals, and arches.
  function renderRailGlyphMask(c, ch) {
    var S = SCALE * R; // canvas pixels per reference photo pixel (3.2)
    c.save();
    c.scale(S, S);
    c.fillStyle = '#fff';

    if (ch === ':') {
      c.beginPath();
      c.arc(9.76, TOP_REF_Y + 30.0, 5.9, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(9.76, TOP_REF_Y + 76.0, 5.9, 0, Math.PI * 2);
      c.fill();
      c.restore();
      return;
    }

    if (ch === '1') {
      c.translate(3.0, TOP_REF_Y);
      c.beginPath();
      traceRoundedPoly(c, [
        [12.8,   0.0, 1.3],
        [23.4,   0.0, 1.5],
        [23.4, 105.0, 1.5],
        [12.6, 105.0, 1.5],
        [12.6,  11.8, 0.2],
        [ 0.0,  21.4, 1.4],
        [ 0.0,  10.2, 1.4]
      ]);
      c.fill();
      c.restore();
      return;
    }

    if (ch === '2') {
      c.translate(3.25, TOP_REF_Y);
      c.beginPath();
      c.moveTo(0.0, 24.0);
      c.lineTo(0.0, 18.5);
      c.arc(19.0, 18.5, 19.0, Math.PI, 0, false);
      c.arcTo(38.0, 29.5, 11.4, 94.2, 22.0);
      c.lineTo(11.4, 94.2);
      c.arcTo(38.0, 94.2, 38.0, 105.0, 1.5);
      c.arcTo(38.0, 105.0, 0.4, 105.0, 1.5);
      c.arcTo(0.4, 105.0, 0.4, 94.2, 1.5);
      c.arcTo(0.4, 94.2, 27.2, 28.5, 1.2);
      c.arcTo(27.2, 28.5, 27.2, 18.5, 11.2);
      c.lineTo(27.2, 18.5);
      c.arc(19.0, 18.5, 8.2, 0, Math.PI, true);
      c.arcTo(10.8, 29.5, 0.0, 29.5, 1.5);
      c.arcTo(0.0, 29.5, 0.0, 18.5, 1.5);
      c.closePath();
      c.fill();
      c.restore();
      return;
    }

    if (ch === '6') {
      c.translate(2.5, TOP_REF_Y);
      fillHorseshoeArch(c, 19.75, 19.75, 19.75, 8.95, 72.0, 29.5, 1, 1.5);
      fillStadium(c, 19.75, 59.25, 85.25, 19.75);
      punchStadium(c, 19.75, 59.25, 85.25, 8.95);
      c.restore();
      return;
    }

    if (ch === '9') {
      c.translate(2.5, TOP_REF_Y);
      fillHorseshoeArch(c, 19.75, 85.25, 19.75, 8.95, 75.5, 33.0, -1, 1.5);
      fillStadium(c, 19.75, 19.75, 45.75, 19.75);
      punchStadium(c, 19.75, 19.75, 45.75, 8.95);
      c.restore();
      return;
    }

    if (ch === '0') {
      c.translate(2.5, TOP_REF_Y);
      fillStadium(c, 19.75, 19.75, 85.25, 19.75);
      punchStadium(c, 19.75, 19.75, 85.25, 8.95);
      c.restore();
      return;
    }

    if (ch === '8') {
      c.translate(2.5, TOP_REF_Y);
      fillStadium(c, 19.75, 19.0, 38.3, 19.0);
      fillStadium(c, 19.75, 66.25, 85.25, 19.75);
      punchStadium(c, 19.75, 19.0, 38.3, 8.2);
      punchStadium(c, 19.75, 66.25, 85.25, 8.95);
      c.restore();
      return;
    }

    if (ch === '3') {
      c.translate(2.5, TOP_REF_Y);
      fillStadium(c, 19.75, 19.0, 38.3, 19.0);
      fillStadium(c, 19.75, 66.25, 85.25, 19.75);
      punchStadium(c, 19.75, 19.0, 38.3, 8.2);
      punchStadium(c, 19.75, 66.25, 85.25, 8.95);

      c.save();
      c.globalCompositeOperation = 'destination-out';
      c.fillRect(-1.0, 28.0, 14.5, 47.5);
      c.restore();

      c.beginPath();
      traceRoundedPoly(c, [
        [ 0.75, 19.0, 0.1],
        [11.55, 19.0, 0.1],
        [11.55, 28.5, 1.5],
        [ 0.75, 28.5, 1.5]
      ]);
      c.fill();

      c.beginPath();
      traceRoundedPoly(c, [
        [ 0.0, 75.0,  1.5],
        [10.8, 75.0,  1.5],
        [10.8, 85.25, 0.1],
        [ 0.0, 85.25, 0.1]
      ]);
      c.fill();

      c.beginPath();
      traceRoundedPoly(c, [
        [13.0, 46.5, 1.5],
        [22.5, 46.5, 0.1],
        [22.5, 57.3, 0.1],
        [13.0, 57.3, 1.5]
      ]);
      c.fill();
      c.restore();
      return;
    }

    if (ch === '5') {
      c.translate(2.5, TOP_REF_Y);
      fillStadium(c, 19.75, 58.25, 85.25, 19.75);

      c.save();
      c.globalCompositeOperation = 'destination-out';
      c.fillRect(-1.0, 51.0, 13.0, 25.0);
      c.restore();

      c.beginPath();
      traceRoundedPoly(c, [
        [ 0.0, 75.0,  1.5],
        [10.8, 75.0,  1.5],
        [10.8, 85.25, 0.1],
        [ 0.0, 85.25, 0.1]
      ]);
      c.fill();

      c.beginPath();
      traceRoundedPoly(c, [
        [ 0.8,  0.0, 1.5],
        [37.5,  0.0, 1.5],
        [37.5, 10.8, 1.5],
        [11.6, 10.8, 0.4],
        [11.6, 52.5, 1.2],
        [ 0.8, 52.5, 1.5]
      ]);
      c.fill();

      punchStadium(c, 19.75, 58.25, 85.25, 8.95);
      c.restore();
      return;
    }

    if (ch === '4') {
      c.translate(2.5, TOP_REF_Y);
      c.beginPath();
      traceRoundedPoly(c, [
        [24.2,   0.0, 1.5],
        [35.0,   0.0, 1.5],
        [35.0, 105.0, 1.5],
        [24.2, 105.0, 1.5]
      ]);
      c.fill();
      c.beginPath();
      traceRoundedPoly(c, [
        [19.2,  0.0, 1.4],
        [30.2,  0.0, 1.0],
        [11.0, 65.0, 0.2],
        [39.5, 65.0, 1.5],
        [39.5, 75.8, 1.5],
        [ 0.0, 75.8, 1.5],
        [ 0.0, 64.2, 1.4]
      ]);
      c.fill();
      c.restore();
      return;
    }

    if (ch === '7') {
      c.translate(3.25, TOP_REF_Y);
      c.beginPath();
      traceRoundedPoly(c, [
        [ 0.0,   0.0, 1.5],
        [38.0,   0.0, 1.5],
        [38.0,  10.8, 1.2],
        [19.6, 105.0, 1.5],
        [ 8.6, 105.0, 1.5],
        [26.8,  10.8, 0.3],
        [ 0.0,  10.8, 1.5]
      ]);
      c.fill();
      c.restore();
      return;
    }

    c.restore();
  }

  function edt(inside, w, h) {
    // squared distance of every inside pixel to the nearest outside pixel (Felzenszwalb)
    var INF = 1e20, f = new Float32Array(Math.max(w, h)), d = new Float32Array(Math.max(w, h));
    var v = new Int32Array(Math.max(w, h)), z = new Float32Array(Math.max(w, h) + 1);
    var out = new Float32Array(w * h), x, y, q, k, s;
    for (x = 0; x < w * h; x++) out[x] = inside[x] ? INF : 0;
    function run(n) {
      k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (q = 1; q < n; q++) {
        do {
          s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
          if (s <= z[k]) k--; else break;
        } while (k >= 0);
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (q = 0; q < n; q++) {
        while (z[k + 1] < q) k++;
        d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
      }
    }
    for (x = 0; x < w; x++) { for (y = 0; y < h; y++) f[y] = out[y * w + x]; run(h); for (y = 0; y < h; y++) out[y * w + x] = d[y]; }
    for (y = 0; y < h; y++) { for (x = 0; x < w; x++) f[x] = out[y * w + x]; run(w); for (x = 0; x < w; x++) out[y * w + x] = d[x]; }
    return out;
  }

  function geoKey(ch) {
    return ch;
  }

  function slotWidthCss(ch) {
    if (ch === ':') return 25.0;
    if (ch === '1') return 37.8;
    return 57.0;
  }

  function geo(ch) {
    var key = geoKey(ch);
    if (geoCache[key]) return geoCache[key];

    var pw = Math.round(slotWidthCss(ch) * R), ph = Math.round(SLOT_H * R);
    var cv = document.createElement('canvas');
    cv.width = pw; cv.height = ph;
    var c = cv.getContext('2d');

    renderRailGlyphMask(c, ch);

    var px = c.getImageData(0, 0, pw, ph).data, n = pw * ph, i;
    var a = new Uint8Array(n);
    for (i = 0; i < n; i++) {
      a[i] = px[i * 4 + 3];
    }

    // distance (canvas px) from every inside pixel to the contour, lightly smoothed, and the unit vector
    // that points from the contour into the glyph; this is all the lens and the edge light need
    var inside = new Uint8Array(n), x, y;
    for (i = 0; i < n; i++) inside[i] = a[i] >= 128 ? 1 : 0;
    var sq = edt(inside, pw, ph), dist = new Float32Array(n), tmp = new Float32Array(n);
    for (i = 0; i < n; i++) dist[i] = inside[i] ? Math.max(0.5, Math.sqrt(sq[i]) - 0.5) : 0;
    for (y = 0; y < ph; y++) for (x = 0; x < pw; x++) {
      var xm = x > 0 ? x - 1 : x, xp = x < pw - 1 ? x + 1 : x;
      tmp[y * pw + x] = (dist[y * pw + xm] + 2 * dist[y * pw + x] + dist[y * pw + xp]) / 4;
    }
    for (y = 0; y < ph; y++) for (x = 0; x < pw; x++) {
      var ym = y > 0 ? y - 1 : y, yp = y < ph - 1 ? y + 1 : y;
      dist[y * pw + x] = (tmp[ym * pw + x] + 2 * tmp[y * pw + x] + tmp[yp * pw + x]) / 4;
    }
    var g = {
      pw: pw, ph: ph, a: a, d: dist,
      nx: new Float32Array(n), ny: new Float32Array(n)
    };
    for (y = 0; y < ph; y++) for (x = 0; x < pw; x++) {
      i = y * pw + x;
      if (!a[i]) continue;
      var xm2 = x > 0 ? x - 1 : x, xp2 = x < pw - 1 ? x + 1 : x, ym2 = y > 0 ? y - 1 : y, yp2 = y < ph - 1 ? y + 1 : y;
      var gx = (dist[y * pw + xp2] - dist[y * pw + xm2]) / (xp2 - xm2 || 1);
      var gy = (dist[yp2 * pw + x] - dist[ym2 * pw + x]) / (yp2 - ym2 || 1);
      var gl = Math.sqrt(gx * gx + gy * gy);
      if (gl > 1e-4) { g.nx[i] = gx / gl; g.ny[i] = gy / gl; }
    }

    geoCache[key] = g;
    return g;
  }

  var imgCache = {};
  var wp = null;

  function loadImage(url, cb) {
    var c = imgCache[url];
    if (c && c.done) { cb(c.img); return; }
    if (c) { c.cbs.push(cb); return; }
    c = imgCache[url] = { cbs: [cb], done: false, img: new Image() };
    c.img.onload = function () { c.done = true; c.cbs.forEach(function (f) { f(c.img); }); c.cbs = []; };
    c.img.onerror = function () { c.done = true; c.img = null; c.cbs.forEach(function (f) { f(null); }); c.cbs = []; };
    c.img.src = url;
  }

  function radial(c, W, H, rx, ry, cx, cy, stops) {
    c.save();
    c.translate(cx * W, cy * H);
    c.scale(rx * W, ry * H);
    var g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    c.fillStyle = g;
    c.fillRect(-cx * W / (rx * W) - 1, -cy * H / (ry * H) - 1, W / (rx * W) + 2, H / (ry * H) + 2);
    c.restore();
  }

  function drawPreset(c, key, W, H) {
    if (key === 'orbs') {
      radial(c, W, H, 0.9, 0.7, 0.5, 0.45, [[0, '#2a2c38'], [0.6, '#14141b'], [1, '#06060a']]);
      radial(c, W, H, 0.65, 0.45, 0.15, 0.75, [[0, 'rgba(90,110,220,0.5)'], [0.6, 'rgba(90,110,220,0)']]);
      radial(c, W, H, 0.6, 0.4, 0.75, 0.08, [[0, 'rgba(120,140,255,0.55)'], [0.6, 'rgba(120,140,255,0)']]);
    } else if (key === 'ocean') {
      radial(c, W, H, 1.2, 0.9, 0.7, 0, [[0, '#baf3ff'], [0.3, '#4fd0e9'], [0.58, '#1a8fc7'], [0.8, '#0d4f8b'], [1, '#0a1f3d']]);
    } else if (key === 'forest') {
      radial(c, W, H, 1.2, 0.9, 0.25, 0, [[0, '#d9f99d'], [0.28, '#7bc96f'], [0.55, '#2f8f5b'], [0.78, '#205a45'], [1, '#0d2b24']]);
    } else {
      radial(c, W, H, 1.2, 0.9, 0.3, 0, [[0, '#ffd66b'], [0.28, '#ff8a3d'], [0.52, '#ff4d6d'], [0.74, '#b23a6b'], [1, '#241a3d']]);
    }
  }

  var replicaListeners = [];
  function buildReplica(wpEl, phoneEl, done) {
    var W = wpEl.offsetWidth, H = wpEl.offsetHeight;
    if (!W || !H) { done(null); return; }
    var key = phoneEl ? phoneEl.getAttribute('data-wallpaper') : 'sunset';
    var bg = getComputedStyle(wpEl).backgroundImage || '';
    var m = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(bg);
    var sig = (m ? m[1] : 'preset:' + key) + '|' + W + 'x' + H;
    if (wp && wp.sig === sig && wp.env) { done(wp); return; }

    function finish(img) {
      try {
        var cw = Math.round(W * R), ch = Math.round(H * R);
        var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
        var c = cv.getContext('2d');
        c.scale(R, R);
        if (img) {
          var s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
          var iw = img.naturalWidth * s, ih = img.naturalHeight * s;
          c.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
        } else {
          drawPreset(c, key, W, H);
        }
        var og = c.createLinearGradient(0, 0, 0, H);
        og.addColorStop(0, 'rgba(0,0,0,0.18)'); og.addColorStop(0.3, 'rgba(0,0,0,0)');
        og.addColorStop(0.6, 'rgba(0,0,0,0)'); og.addColorStop(1, 'rgba(0,0,0,0.3)');
        c.fillStyle = og; c.fillRect(0, 0, W, H);

        var ew = Math.max(4, Math.round(cw / ENV_DIV)), eh = Math.max(4, Math.round(ch / ENV_DIV));
        var ev = document.createElement('canvas'); ev.width = ew; ev.height = eh;
        var ec = ev.getContext('2d');
        ec.imageSmoothingEnabled = true;
        ec.imageSmoothingQuality = 'high';
        ec.drawImage(cv, 0, 0, ew, eh);
        var env = ec.getImageData(0, 0, ew, eh);
        wp = { sig: sig, w: W, h: H, pw: cw, ph: ch, data: c.getImageData(0, 0, cw, ch).data, env: env.data, ew: ew, eh: eh };
        done(wp);
        for (var li = 0; li < replicaListeners.length; li++) { try { replicaListeners[li](wp); } catch (e2) {} }
      } catch (e) { wp = null; done(null); }
    }
    if (m) loadImage(m[1], function (img) { finish(img); });
    else finish(null);
  }

  function sample(buf, w, h, x, y, out) {
    if (x < 0) x = 0; else if (x > w - 1.001) x = w - 1.001;
    if (y < 0) y = 0; else if (y > h - 1.001) y = h - 1.001;
    var x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * w + x0) * 4, j = i + w * 4;
    for (var k = 0; k < 3; k++) {
      var top = buf[i + k] * (1 - fx) + buf[i + 4 + k] * fx;
      var bot = buf[j + k] * (1 - fx) + buf[j + 4 + k] * fx;
      out[k] = top * (1 - fy) + bot * fy;
    }
  }

  function paint(cv, ch, slotX, slotY) {
    var g = geo(ch), c = cv.getContext('2d');
    cv.width = g.pw; cv.height = g.ph;
    var out = c.createImageData(g.pw, g.ph), o = out.data, n = g.pw * g.ph;
    var bx = slotX * R, by = slotY * R;
    var sharp = [0, 0, 0], soft = [0, 0, 0];
    var frost = 0.60;                // same as the widget glass (PANEL.frost); the rim stays clearer, see below
    var rimK = Math.max(0, cfg.rimStrength), lensK = Math.max(0, cfg.bevelDepth);

    var LENS = 6.5 * R;            // width of the band along the contour that bends the wallpaper (canvas px)
    var RIM = 1.5 * R;             // hairline specular edge
    var GLOW = 7 * R;              // soft inner light that follows the contour
    var LX = -0.60, LY = -0.80;    // toward the light: up-left

    for (var i = 0; i < n; i++) {
      var a = g.a[i];
      if (!a) continue;
      var x = i % g.pw, y = (i / g.pw) | 0;
      var d = g.d[i], nx = g.nx[i], ny = g.ny[i];
      var r, gr, b;
      if (wp && wp.data) {
        // lens: near the edge the glass shows wallpaper from further inside the shape, compressed, which is
        // what makes the contour read as a thick transparent edge. In the middle of a stroke nothing is bent.
        var u = Math.max(0, 1 - d / LENS);
        var bend = lensK * 7.5 * R * u * u;
        var wx = bx + x + nx * bend, wy = by + y + ny * bend;
        sample(wp.data, wp.pw, wp.ph, wx, wy, sharp);
        sample(wp.env, wp.ew, wp.eh, (bx + x) / ENV_DIV, (by + y) / ENV_DIV, soft);
        var tf = Math.min(1, d / LENS), fe = frost * (0.35 + 0.65 * tf * tf * (3 - 2 * tf));
        r = sharp[0] * (1 - fe) + soft[0] * fe;
        gr = sharp[1] * (1 - fe) + soft[1] * fe;
        b = sharp[2] * (1 - fe) + soft[2] * fe;
      } else {
        r = 150; gr = 160; b = 175;
      }
      var lum = (0.2126 * r + 0.7152 * gr + 0.0722 * b) / 255;

      // body: same glass as the music widget / dock (the reference look): frosted wallpaper, a little more
      // vivid, with the shared cool-grey tint and slight absorption (keep in sync with PANEL in js/glass.js)
      var grey = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
      var sat = 1.22;
      r = grey + (r - grey) * sat; gr = grey + (gr - grey) * sat; b = grey + (b - grey) * sat;
      // digits are large and often sit over the dark middle of the wallpaper, where the widget's dark tint would
      // turn them muddy; a lighter tint of the same strength keeps the same frosted, see-through feel
      var dk = 1 - 0.08 * lum;
      r = r * dk * 0.62 + 190 * 0.38; gr = gr * dk * 0.62 + 196 * 0.38; b = b * dk * 0.62 + 208 * 0.38;

      // the surface faces the light when the outward edge normal points up-left
      var face = -(nx * LX + ny * LY);                    // +1 = lit edge, -1 = far edge

      // soft inner glow along the contour (volume), brighter on the lit side
      var gw = Math.max(0, 1 - d / GLOW);
      gw = gw * gw;
      var glow = gw * (0.07 + 0.16 * Math.max(0, face)) * (1 - 0.45 * lum) * rimK;
      // a hint of shade just inside the far edge
      var shade = gw * 0.10 * Math.max(0, -face) * (0.5 + lum);

      // hairline specular edge: strong on the lit side, a weaker echo on the opposite side
      var t = Math.max(0, 1 - d / RIM);
      t = t * t;
      var spec = t * (0.20 + 0.60 * Math.max(0, face) + 0.20 * Math.max(0, -face)) * (1 - 0.30 * lum) * rimK;
      // on bright wallpapers a white rim is invisible, so a faint dark hairline carries the edge instead
      var hair = t * 0.16 * Math.max(0, lum - 0.5) * (1 - Math.max(0, face));

      var k = 1 - shade - hair;
      var lightAdd = 255 * (glow + spec);
      r = r * k + lightAdd; gr = gr * k + lightAdd; b = b * k + lightAdd;

      o[i * 4]     = r < 0 ? 0 : r > 255 ? 255 : r;
      o[i * 4 + 1] = gr < 0 ? 0 : gr > 255 ? 255 : gr;
      o[i * 4 + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      o[i * 4 + 3] = a;
    }
    c.putImageData(out, 0, 0);
    // soft contact shadow, painted once here (it used to be a CSS drop-shadow filter on every canvas)
    try {
      var tmp = document.createElement('canvas'); tmp.width = g.pw; tmp.height = g.ph;
      tmp.getContext('2d').drawImage(cv, 0, 0);
      c.save();
      c.globalCompositeOperation = 'destination-over';
      c.shadowColor = 'rgba(0,0,0,0.16)'; c.shadowBlur = 7 * R; c.shadowOffsetY = 2 * R;
      c.drawImage(tmp, 0, 0);
      c.restore();
    } catch (e) {}
  }

  var root = null;

  function slotOrigin(slot) {
    var wpEl = root && root.closest ? root.closest('.bp-lockscreen') : null;
    wpEl = wpEl && wpEl.querySelector('.bp-wallpaper-lock');
    if (!wpEl || !wp) return [0, 0];
    var wr = wpEl.getBoundingClientRect(), sr = slot.getBoundingClientRect();
    var ratio = wr.width / (wpEl.offsetWidth || 1) || 1;
    return [(sr.left - wr.left) / ratio, (sr.top - wr.top) / ratio];
  }

  function glyphEl(slot, ch) {
    var span = document.createElement('span');
    span.className = 'bp-dg-g';
    var cv = document.createElement('canvas');
    cv.className = 'bp-dg-cv';
    span.appendChild(cv);
    var o = slotOrigin(slot);
    paint(cv, ch, o[0], o[1]);
    return span;
  }

  function build(el) {
    root = el;
    var html = '';
    for (var i = 0; i < 5; i++) html += '<span class="bp-dg' + (i === 2 ? ' bp-dg-colon' : '') + '" data-v=""></span>';
    el.innerHTML = html;
    pending = null;
    var chars = '0123456789:'.split(''), k = 0;
    (function warm() {
      if (k < chars.length) {
        try { geo(chars[k++]); } catch (e) {}
        setTimeout(warm, 35);
      }
    })();
  }

  function swap(slot, ch, animate) {
    if (slot.getAttribute('data-v') === ch) return;
    var old = slot.lastElementChild;
    while (slot.firstElementChild && slot.firstElementChild !== old) slot.removeChild(slot.firstElementChild);
    slot.setAttribute('data-v', ch);
    var wrap = glyphEl(slot, ch);
    if (animate) wrap.classList.add('bp-dg-in');
    slot.appendChild(wrap);
    if (old) {
      if (animate) {
        old.className = 'bp-dg-g bp-dg-out';
        setTimeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 520);
      } else {
        old.parentNode.removeChild(old);
      }
    }
    if (animate) setTimeout(function () { wrap.classList.remove('bp-dg-in'); }, 40);
  }

  var pending = null, tries = 0;

  function apply(text, animate) {
    var slots = root.querySelectorAll('.bp-dg');
    var d = String(text).replace(':', '');
    var chars = [d.charAt(0), d.charAt(1), ':', d.charAt(2), d.charAt(3)];
    for (var i = 0; i < slots.length; i++) swap(slots[i], chars[i] || '0', animate);
    root.setAttribute('aria-label', text);
  }

  function set(text, animate) {
    if (!root) return;
    var lock = root.closest ? root.closest('.bp-lockscreen') : null;
    var wpEl = lock && lock.querySelector('.bp-wallpaper-lock');
    var phone = root.closest ? root.closest('.bp-phone') : null;
    if (!wpEl) { apply(text, animate); return; }
    buildReplica(wpEl, phone, function () {
      if (!root) return;
      if (!wp && wpEl.offsetWidth === 0 && tries < 20) {
        tries++; setTimeout(function () { set(text, false); }, 120); return;
      }
      tries = 0;
      pending = text;
      apply(text, animate);
    });
  }

  function refresh() {
    if (!root) return;
    var text = pending || root.getAttribute('aria-label');
    if (!text) return;
    wp = null;
    var slots = root.querySelectorAll('.bp-dg');
    for (var i = 0; i < slots.length; i++) slots[i].setAttribute('data-v', '');
    root.querySelectorAll('.bp-dg-g').forEach(function (n) { n.parentNode.removeChild(n); });
    set(text, false);
  }

  function getConfig() {
    return {
      weight: cfg.weight,
      frostOpacity: cfg.frostOpacity,
      rimStrength: cfg.rimStrength,
      bevelDepth: cfg.bevelDepth
    };
  }

  function setConfig(patch) {
    if (!patch) return;
    if (typeof patch.weight === 'number') cfg.weight = patch.weight;
    if (typeof patch.frostOpacity === 'number') cfg.frostOpacity = patch.frostOpacity;
    if (typeof patch.rimStrength === 'number') cfg.rimStrength = patch.rimStrength;
    if (typeof patch.bevelDepth === 'number') cfg.bevelDepth = patch.bevelDepth;
    geoCache = {};
    refresh();
  }

  // Shared with js/glass.js: the sampled wallpaper (sharp + blurred copies) so other glass surfaces can bake
  // the same refraction without decoding the image again.
  function replica(cb) {
    var lock = root && root.closest ? root.closest('.bp-lockscreen') : null;
    var wpEl = lock && lock.querySelector('.bp-wallpaper-lock');
    var phone = root && root.closest ? root.closest('.bp-phone') : null;
    if (!wpEl || !wpEl.offsetWidth) { cb(wp); return; }
    buildReplica(wpEl, phone, cb);
  }

  window.BeamPhone.lockClock = {
    replica: replica,
    peek: function () { return wp; },
    onReplica: function (fn) { replicaListeners.push(fn); },
    build: build,
    set: set,
    refresh: refresh,
    paint: paint,
    getConfig: getConfig,
    setConfig: setConfig,
    weights: WEIGHTS
  };
})();
