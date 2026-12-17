// BeamPhone :: js/glass.js -- "baked" Liquid Glass.
//
// The refraction model (a convex squircle bezel, Snell's law with a refractive index, a lit/unlit specular rim)
// comes from the open-source "liquid-glass" project (MIT, see js/glass-LICENSE.txt). That project runs it live as an
// SVG feDisplacementMap inside backdrop-filter, which Chromium re-renders on the CPU every time anything behind the
// element changes -- far too heavy inside the BeamNG UI. Here the same maths runs ONCE per element, on the
// wallpaper replica that lockClock.js already decodes, and the result is stored in a small <canvas> behind the
// element's content. At runtime that is just a static texture: zero per-frame cost, true refraction.
//
// Use it only for surfaces that sit directly over the wallpaper (dock, widgets, lock-screen cards and buttons).
// Surfaces over live content (maps, app screens, banners) use the cheap CSS look in styles/glass.css instead.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var RES = 2;                 // canvas pixels per CSS pixel (small surfaces, so this stays cheap)
  var LX = -0.60, LY = -0.80;  // direction towards the light: up-left
  var S = 64;                  // samples in the refraction profile

  // thickness/bezel in CSS px; shift = largest inward sampling offset at the very edge (CSS px);
  // frost = how much of the blurred wallpaper is mixed into the body; tint = rgba laid over the glass
  var PANEL = { bezel: 16, shift: 12, thick: 28, ior: 1.5, frost: 0.60, tint: [52, 58, 72, 0.26], dark: 0.12, rim: 1.0 };
  function copy(o) { var r = {}; for (var k in o) r[k] = o[k]; return r; }
  // dock and widgets share ONE recipe so they always look like the same glass
  var PRESETS = {
    dock:   copy(PANEL),
    widget: copy(PANEL),
    notif:  { bezel: 14, shift: 11, thick: 24, ior: 1.5, frost: 0.55, tint: [34, 37, 48, 0.32],    dark: 0.14, rim: 1.0 },
    button: { bezel: 10, shift: 9,  thick: 20, ior: 1.5, frost: 0.60, tint: [52, 58, 72, 0.26], dark: 0.12, rim: 1.0 }
  };


  var recs = [];
  var profCache = {};
  var enabled = true;
  var passTimer = 0, passTimer2 = 0;
  var lastSig = '';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }

  // lateral displacement along the bezel, from the convex-squircle height profile (the project's model)
  function profile(p) {
    var key = p.bezel + '|' + p.shift + '|' + p.thick + '|' + p.ior;
    if (profCache[key]) return profCache[key];
    var out = new Float32Array(S), mx = 1e-6, i;
    function h(x) { return Math.pow(1 - Math.pow(1 - x, 4), 0.25); }
    for (i = 0; i < S; i++) {
      var x = (i + 0.5) / S;
      var dx = 0.0015;
      var slope = (h(Math.min(1, x + dx)) - h(Math.max(0, x - dx))) / (Math.min(1, x + dx) - Math.max(0, x - dx));
      slope = slope * (p.thick / p.bezel);                        // height is thickness-scaled, x is bezel-scaled
      var ti = Math.atan(slope);                                   // incidence angle against the surface normal
      var tt = Math.asin(clamp(Math.sin(ti) / p.ior, -1, 1));      // Snell's law
      var d = (h(x) * p.thick + p.thick * 0.25) * Math.tan(ti - tt);
      out[i] = d; if (d > mx) mx = d;
    }
    for (i = 0; i < S; i++) out[i] = out[i] / mx * p.shift;
    profCache[key] = out;
    return out;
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

  // position of the element inside .bp-screen in LAYOUT pixels (unaffected by open/close/enter transforms)
  function originIn(el, root) {
    var x = 0, y = 0, n = el;
    for (var g = 0; n && n !== root && g < 24; g++) {
      x += n.offsetLeft; y += n.offsetTop;
      var p = n.offsetParent;
      for (var a = n.parentNode; a && a.nodeType === 1; a = a.parentNode) {
        x -= a.scrollLeft || 0; y -= a.scrollTop || 0;
        if (a === p) break;
      }
      if (p && p !== root) { x += p.clientLeft || 0; y += p.clientTop || 0; }
      n = p;
    }
    if (n !== root) {
      // the offset chain did not reach the screen (unusual layout): fall back to client rects
      var sr = root.getBoundingClientRect(), er = el.getBoundingClientRect();
      var ratio = sr.width / (root.offsetWidth || 1) || 1;
      return [(er.left - sr.left) / ratio, (er.top - sr.top) / ratio];
    }
    return [x, y];
  }

  function cornerRadius(el, w, h) {
    var cs = getComputedStyle(el), v = cs.borderTopLeftRadius || '0px';
    var r = parseFloat(v) || 0;
    if (/%/.test(v)) r = Math.min(w, h) * r / 100;
    return clamp(r, 0, Math.min(w, h) / 2);
  }

  function bake(rec, wp, screen) {
    var el = rec.el, p = rec.p;
    var w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return false;
    var o = originIn(el, screen);
    var r = cornerRadius(el, w, h);
    var key = [w, h, Math.round(o[0]), Math.round(o[1]), Math.round(r), wp.sig, p.name].join('|');
    if (rec.key === key) return false;
    rec.key = key;

    var cw = Math.max(2, Math.round(w * RES)), ch = Math.max(2, Math.round(h * RES));
    var cv = rec.cv;
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    var c = cv.getContext('2d');
    var img = c.createImageData(cw, ch), d = img.data;
    var prof = profile(p);
    var k = wp.pw / wp.w;                    // replica pixels per CSS px
    var ek = wp.ew / wp.pw;                  // blurred copy is smaller still
    var sh = [0, 0, 0], so = [0, 0, 0];
    var hx = w / 2, hy = h / 2, ix = hx - r, iy = hy - r;
    var RIM = 1.15, GLOW = 9;
    var tr = p.tint[0], tg = p.tint[1], tb = p.tint[2], ta = p.tint[3];

    for (var j = 0; j < ch; j++) {
      var y = (j + 0.5) / RES, cy = y - hy, qy = Math.abs(cy) - iy, sy = cy < 0 ? -1 : 1;
      for (var i = 0; i < cw; i++) {
        var x = (i + 0.5) / RES, cx = x - hx, qx = Math.abs(cx) - ix, sx = cx < 0 ? -1 : 1;
        var ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0;
        var out = Math.sqrt(ox * ox + oy * oy);
        var depth = -(out + Math.min(Math.max(qx, qy), 0) - r);         // CSS px inside the edge
        var a = clamp(depth * RES + 0.5, 0, 1);
        if (a <= 0) continue;
        var nx, ny;                                                       // outward normal
        if (qx > 0 && qy > 0) { nx = sx * qx / out; ny = sy * qy / out; }
        else if (qx > qy) { nx = sx; ny = 0; }
        else { nx = 0; ny = sy; }
        var t = depth / p.bezel;
        var mag = t < 1 ? prof[(clamp(t, 0, 0.999) * S) | 0] : 0;        // inward offset in CSS px
        var sxp = (o[0] + x - nx * mag) * k, syp = (o[1] + y - ny * mag) * k;
        sample(wp.data, wp.pw, wp.ph, sxp, syp, sh);
        sample(wp.env, wp.ew, wp.eh, sxp * ek, syp * ek, so);
        var frost = p.frost * (0.35 + 0.65 * smooth(0.1, 0.9, t));       // clearer lens at the rim, frosted body
        var cr = sh[0] * (1 - frost) + so[0] * frost;
        var cg = sh[1] * (1 - frost) + so[1] * frost;
        var cb = sh[2] * (1 - frost) + so[2] * frost;

        // vibrancy + tint + absorption
        var grey = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;
        cr = grey + (cr - grey) * 1.22; cg = grey + (cg - grey) * 1.22; cb = grey + (cb - grey) * 1.22;
        var lum = grey / 255;
        var dk = 1 - p.dark * (0.6 + 0.8 * lum);
        cr = (cr * dk) * (1 - ta) + tr * ta; cg = (cg * dk) * (1 - ta) + tg * ta; cb = (cb * dk) * (1 - ta) + tb * ta;

        // lighting: lit edge faces up-left; a weaker echo on the opposite edge
        var face = nx * LX + ny * LY;                                     // +1 = outward normal points to the light
        var gw = 1 - depth / GLOW; gw = gw > 0 ? gw * gw : 0;
        var glow = gw * (0.05 + 0.13 * Math.max(0, face)) * (1 - 0.4 * lum) * p.rim;
        var shade = gw * 0.09 * Math.max(0, -face) * (0.5 + lum);
        var tt = 1 - depth / RIM; tt = tt > 0 ? tt * tt : 0;
        var spec = tt * (0.30 + 0.62 * Math.max(0, face) + 0.28 * Math.max(0, -face)) * (1 - 0.25 * lum) * p.rim;
        var hair = tt * 0.12 * Math.max(0, lum - 0.5) * (1 - Math.max(0, face));
        var kk = 1 - shade - hair, add = 255 * (glow + spec);
        cr = cr * kk + add; cg = cg * kk + add; cb = cb * kk + add;

        var q = (j * cw + i) * 4;
        d[q]     = cr < 0 ? 0 : cr > 255 ? 255 : cr;
        d[q + 1] = cg < 0 ? 0 : cg > 255 ? 255 : cg;
        d[q + 2] = cb < 0 ? 0 : cb > 255 ? 255 : cb;
        d[q + 3] = a * 255;
      }
    }
    c.putImageData(img, 0, 0);
    if (!rec.ready) { rec.ready = true; el.classList.add('bp-gl-ready'); }
    return true;
  }

  function withReplica(cb) {
    var lc = window.BeamPhone.lockClock;
    if (!lc || !lc.peek) { cb(null); return; }
    var w = lc.peek();
    if (w && w.data) { cb(w); return; }
    lc.replica(function (r) { cb(r); });
  }

  function pass() {
    if (!enabled || !recs.length) return;
    withReplica(function (wp) {
      if (!wp) return;
      for (var n = recs.length - 1; n >= 0; n--) {
        var rec = recs[n];
        if (!rec.el.isConnected) { if (rec.ro) rec.ro.disconnect(); recs.splice(n, 1); continue; }
        var screen = rec.el.closest('.bp-screen');
        if (!screen) continue;
        try { bake(rec, wp, screen); } catch (e) {}
      }
    });
  }

  function schedule(ms1, ms2) {
    clearTimeout(passTimer); clearTimeout(passTimer2);
    passTimer = setTimeout(pass, ms1 == null ? 60 : ms1);
    if (ms2) passTimer2 = setTimeout(pass, ms2);          // second look once enter / reflow animations have settled
  }

  function attach(el, presetName) {
    if (!el || el.__bpGlass) return;
    var p = {}, base = PRESETS[presetName] || PRESETS.widget;
    for (var key in base) p[key] = base[key];
    p.name = presetName || 'widget';
    var cv = document.createElement('canvas');
    cv.className = 'bp-gl-cv';
    cv.setAttribute('aria-hidden', 'true');
    el.insertBefore(cv, el.firstChild);
    el.classList.add('bp-glass-baked');
    var rec = { el: el, p: p, cv: cv, key: '', ready: false, ro: null };
    el.__bpGlass = rec;
    if (window.ResizeObserver) {
      rec.ro = new ResizeObserver(function () { schedule(50, 500); });
      rec.ro.observe(el);
    }
    recs.push(rec);
    schedule(30, 600);
  }

  // Re-bake after the layout around a container moves (notification cards shuffling, widgets appearing)
  function watch(node) {
    if (!node || node.__bpGlassWatch || !window.MutationObserver) return;
    node.__bpGlassWatch = true;
    new MutationObserver(function () { schedule(120, 700); })
      .observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  function refresh() { for (var i = 0; i < recs.length; i++) recs[i].key = ''; schedule(20, 400); }

  function setEnabled(on) {
    enabled = !!on;
    for (var i = 0; i < recs.length; i++) {
      var rec = recs[i];
      rec.el.classList.toggle('bp-gl-off', !enabled);
      rec.key = '';
    }
    if (enabled) schedule(10, 300);
  }

  // new wallpaper / new screen size => the replica was rebuilt: bake everything again
  function hook() {
    var lc = window.BeamPhone.lockClock;
    if (lc && lc.onReplica) lc.onReplica(function () { refresh(); });
  }
  hook();

  window.BeamPhone.glass = { attach: attach, watch: watch, refresh: refresh, setEnabled: setEnabled, presets: PRESETS };
})();
