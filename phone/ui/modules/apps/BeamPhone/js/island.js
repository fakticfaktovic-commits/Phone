// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/island.js -- the Dynamic Island, now playing.
//
// Behaviour copied from the real thing:
//  * Music playing and you are NOT inside the Music app (and the phone is
//    unlocked) -> the island widens into its COMPACT form: a small album-art
//    thumbnail on the left, a pulsing waveform on the right, black in between
//    (that part is the camera).  The waveform is tinted with colours taken from
//    the album art.
//  * Click it -> it springs open into the EXPANDED form: big art, title,
//    artist, waveform, scrubber with times, previous / play-pause / next.
//    Click anywhere else and it folds back.
//  * Swipe the compact island left/right -> it hides until the next song.
//  * Opening the Music app, locking the phone, or stopping the music (paused
//    for a while) sends it back to the plain black pill.
//  * Motion: real damped springs on width and height.  Opening, WIDTH leads
//    and height follows a beat later; closing, HEIGHT leads.  Contents are only
//    revealed once the shape can hold them (blur + scale cross-fade), the
//    corner radius stays constant and the shell clips everything.
//  * The indicator is a real EQUALIZER: each bar is one frequency band of the
//    audio that is actually playing (an AnalyserNode tapped in spatialAudio.js),
//    auto-scaled per band. Without Web Audio it falls back to synthetic motion.
//  * While the island is wide, the status bar makes room like on iOS: the
//    network label ("5G") fades away and the signal bars slide into its place.
(function () {
  window.BeamPhone = window.BeamPhone || {};

  var PAUSE_IDLE_MS = 12000;   // paused this long -> island goes back to idle
  var BARS = 6;
  var DEFAULT_PAL = ['#ff5f8f', '#ffa24a'];
  var palCache = {};
  var I = null; // the live instance

  // ---- Face ID glyphs (shared with the lock screen padlock) ----
  // Padlock: squircle body + thick, smooth semicircular shackle with round caps
  // (open shape taken from the supplied SVG; the closed shape has the same commands,
  // so CSS can morph one into the other).
  var PADLOCK_SVG =
    '<svg viewBox="0 0 24 24" fill="none">' +
    '<path class="shk" d="M8 10.5V7C8 4.79 9.79 3 12 3C14.21 3 16 4.79 16 7V10.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<rect class="lkb" x="5.5" y="10.5" width="13" height="11" rx="3.5" fill="currentColor"/></svg>';
  var FACE_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
    '<g class="fg">' +
    '  <g class="brk" stroke="#fff" stroke-width="1.8">' +
    '    <path d="M3 8V6a3 3 0 0 1 3-3h2"/><path d="M16 3h2a3 3 0 0 1 3 3v2"/>' +
    '    <path d="M21 16v2a3 3 0 0 1-3 3h-2"/><path d="M8 21H6a3 3 0 0 1-3-3v-2"/>' +
    '  </g>' +
    '  <g class="feat" stroke="#fff" stroke-width="1.8">' +
    '    <path d="M9 9.2v1.8"/><path d="M15 9.2v1.8"/><path d="M12 9.2v4.2a1 1 0 0 1-1 1h-.4"/><path d="M9 16.6c1.7 1.5 4.3 1.5 6 0"/>' +
    '  </g>' +
    '</g>' +
    '<circle class="ring" cx="12" cy="12" r="9" stroke="#30d158" stroke-width="1.9" stroke-dasharray="56.55" stroke-dashoffset="56.55" transform="rotate(-90 12 12)"/>' +
    '<path class="chk" d="M7.8 12.4l3 3 5.6-6.2" stroke="#30d158" stroke-width="2.1" stroke-dasharray="14" stroke-dashoffset="14"/>' +
    '</svg>';
  window.BeamPhone.glyphs = { padlock: PADLOCK_SVG };

  // ------------------------------------------------------------ helpers
  function fmt(t) {
    if (!isFinite(t) || t < 0) t = 0;
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2;
    if (mx !== mn) {
      var d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }

  // two bright, saturated colours from the cover (cached per url)
  function palette(url, cb) {
    if (palCache[url]) { cb(palCache[url]); return; }
    var img = new Image();
    img.onload = function () {
      var pal = DEFAULT_PAL;
      try {
        var c = document.createElement('canvas');
        c.width = c.height = 24;
        var g = c.getContext('2d');
        g.drawImage(img, 0, 0, 24, 24);
        var d = g.getImageData(0, 0, 24, 24).data;
        var bins = [], i;
        for (i = 0; i < 12; i++) bins.push({ w: 0, r: 0, g: 0, b: 0 });
        var avg = [0, 0, 0], n = 0;
        for (i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 128) continue;
          var hsl = rgb2hsl(d[i], d[i + 1], d[i + 2]);
          avg[0] += d[i]; avg[1] += d[i + 1]; avg[2] += d[i + 2]; n++;
          var w = hsl[1] * (1 - Math.abs(hsl[2] * 2 - 1)); // vivid, not too dark/light
          var bi = Math.min(11, Math.floor(hsl[0] / 30));
          var bn = bins[bi];
          bn.w += w; bn.r += d[i] * w; bn.g += d[i + 1] * w; bn.b += d[i + 2] * w;
        }
        var order = bins.map(function (b, idx) { return idx; }).sort(function (a, b) { return bins[b].w - bins[a].w; });
        var first = bins[order[0]];
        if (first.w > 0.6) {
          var pick = [order[0]];
          for (i = 1; i < order.length; i++) {
            var dist = Math.min(Math.abs(order[i] - order[0]), 12 - Math.abs(order[i] - order[0]));
            if (dist >= 2 && bins[order[i]].w > first.w * 0.25) { pick.push(order[i]); break; }
          }
          pal = pick.map(function (idx) {
            var b = bins[idx];
            var hs = rgb2hsl(b.r / b.w, b.g / b.w, b.b / b.w);
            return 'hsl(' + Math.round(hs[0]) + ',' + Math.round(Math.max(hs[1], 0.65) * 100) + '%,' + Math.round(Math.min(Math.max(hs[2], 0.58), 0.72) * 100) + '%)';
          });
          if (pal.length === 1) {
            var hh = rgb2hsl(first.r / first.w, first.g / first.w, first.b / first.w)[0];
            pal.push('hsl(' + Math.round((hh + 28) % 360) + ',80%,70%)');
          }
        } else if (n) {
          // grey / muted cover: soft white-ish gradient
          var l = Math.min(0.86, Math.max(0.6, rgb2hsl(avg[0] / n, avg[1] / n, avg[2] / n)[2] + 0.25));
          pal = ['hsl(0,0%,' + Math.round(l * 100) + '%)', 'hsl(0,0%,' + Math.round(Math.max(0.5, l - 0.18) * 100) + '%)'];
        }
      } catch (e) { pal = DEFAULT_PAL; }
      palCache[url] = pal;
      cb(pal);
    };
    img.onerror = function () { cb(DEFAULT_PAL); };
    img.src = url;
  }

  // The bars are drawn into ONE canvas each. (As separate elements they became
  // separate compositor layers that snap to whole pixels, which made the gaps uneven.)
  function barsHtml(cls) { return '<canvas class="bp-isl-bars ' + cls + '"></canvas>'; }

  var GEO = {
    cmp: { bw: 2, gap: 1.6, h: 13 },
    exp: { bw: 2.8, gap: 2, h: 20 }
  };
  function geoW(g) { return BARS * g.bw + (BARS - 1) * g.gap; }

  function parseColor(str) {
    var m, h, sl, l;
    if (str.charAt(0) === '#') {
      var n = parseInt(str.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    m = /hsl\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%/.exec(str);
    if (!m) return [255, 255, 255];
    h = parseFloat(m[1]) / 360; sl = parseFloat(m[2]) / 100; l = parseFloat(m[3]) / 100;
    var q = l < 0.5 ? l * (1 + sl) : l + sl - l * sl, pp = 2 * l - q;
    function hue(t) { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? pp + (q - pp) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? pp + (q - pp) * (2 / 3 - t) * 6 : pp; }
    return [Math.round(hue(h + 1 / 3) * 255), Math.round(hue(h) * 255), Math.round(hue(h - 1 / 3) * 255)];
  }

  function sizeCanvas(cv, g) {
    var w = geoW(g), R = Math.max(2, ((I.opts.getScale && I.opts.getScale()) || 1) * (window.devicePixelRatio || 1) * 2);
    cv.style.width = w + 'px';
    cv.style.height = g.h + 'px';
    if (cv.width !== Math.round(w * R)) { cv.width = Math.round(w * R); cv.height = Math.round(g.h * R); }
    cv._R = cv.width / w;
  }

  function drawBars(cv, g) {
    if (!cv || !cv.getContext) return;
    var c = cv.getContext('2d');
    if (!c) return;
    var R = cv._R || 1;
    c.setTransform(R, 0, 0, R, 0, 0);
    c.clearRect(0, 0, geoW(g), g.h);
    for (var i = 0; i < BARS; i++) {
      var sy = 0.2 + 0.8 * Math.min(1, I.levels[i]);
      var hh = g.h * sy, x = i * (g.bw + g.gap), y = (g.h - hh) / 2, r = Math.min(g.bw / 2, hh / 2);
      var grad = c.createLinearGradient(0, y + hh, 0, y);
      grad.addColorStop(0, 'rgb(' + Math.round(I.col[0][0]) + ',' + Math.round(I.col[0][1]) + ',' + Math.round(I.col[0][2]) + ')');
      grad.addColorStop(1, 'rgb(' + Math.round(I.col[1][0]) + ',' + Math.round(I.col[1][1]) + ',' + Math.round(I.col[1][2]) + ')');
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + g.bw, y, x + g.bw, y + hh, r);
      c.arcTo(x + g.bw, y + hh, x, y + hh, r);
      c.arcTo(x, y + hh, x, y, r);
      c.arcTo(x, y, x + g.bw, y, r);
      c.closePath();
      c.fill();
    }
  }

  // ------------------------------------------------------------- attach
  function attach(el, opts) {
    detach();
    if (!el) return;
    opts = opts || {};
    var icons = opts.icons || {};
    var cover0 = opts.defaultCover || '';

    el.innerHTML =
      '<div class="bp-isl-cmp">' +
      '  <img class="bp-isl-art" alt="" src="' + cover0 + '" />' +
      barsHtml('bp-isl-bars-cmp') +
      '</div>' +
      '<div class="bp-isl-fid">' +
      '  <span class="bp-isl-lock">' + PADLOCK_SVG + '</span>' +
      '  <span class="bp-isl-fidg">' + FACE_SVG + '</span>' +
      '</div>' +
      '<div class="bp-isl-exp">' +
      '  <div class="bp-isl-row">' +
      '    <img class="bp-isl-cover" alt="" src="' + cover0 + '" />' +
      '    <div class="bp-isl-meta"><div class="bp-isl-title">—</div><div class="bp-isl-artist">—</div></div>' +
      barsHtml('bp-isl-bars-exp') +
      '  </div>' +
      '  <div class="bp-isl-prog">' +
      '    <div class="bp-isl-track"><div class="bp-isl-fill"></div></div>' +
      '    <div class="bp-isl-times"><span class="bp-isl-cur">0:00</span><span class="bp-isl-rem">-0:00</span></div>' +
      '  </div>' +
      '  <div class="bp-isl-ctrls">' +
      '    <button class="bp-isl-btn bp-isl-prev">' + (icons.prev || '') + '</button>' +
      '    <button class="bp-isl-btn bp-isl-play">' + (icons.play || '') + '</button>' +
      '    <button class="bp-isl-btn bp-isl-next">' + (icons.next || '') + '</button>' +
      '  </div>' +
      '</div>';

    var idleW = el.offsetWidth || 89, idleH = el.offsetHeight || 27;
    var screenW = (el.parentNode && el.parentNode.offsetWidth) || 330;
    var T = {
      idle: { w: idleW, h: idleH },
      compact: { w: Math.round(idleW * 1.8), h: idleH },
      faceid: { w: Math.round(idleW * 1.7), h: idleH + 2 },
      expanded: { w: Math.round(screenW - 40), h: 142 }
    };

    I = {
      el: el, opts: opts, icons: icons, T: T,
      shown: 'idle',
      expanded: false, hidden: false, fidActive: false, fidTimers: [],
      track: null, playing: false, cur: 0, dur: 0, trackKey: '', pausedSince: 0,
      ctx: { locked: false, view: 'home' },
      sw: { x: idleW, v: 0, t: idleW, k: 380, c: 30, at: 0 },
      sh: { x: idleH, v: 0, t: idleH, k: 380, c: 30, at: 0 },
      levels: [0, 0, 0, 0, 0, 0], peak: [0.3, 0.3, 0.3, 0.3, 0.3, 0.3], floor: [0, 0, 0, 0, 0, 0],
      raf: 0, last: 0, idleTimer: 0,
      cvCmp: el.querySelector('.bp-isl-bars-cmp'),
      cvExp: el.querySelector('.bp-isl-bars-exp'),
      col: [parseColor(DEFAULT_PAL[0]), parseColor(DEFAULT_PAL[1])],
      tcol: [parseColor(DEFAULT_PAL[0]), parseColor(DEFAULT_PAL[1])],
      q: function (s) { return el.querySelector(s); }
    };
    el.style.width = idleW + 'px';
    el.style.height = idleH + 'px';
    el.setAttribute('data-mode', 'idle');
    el.style.setProperty('--isl-c1', DEFAULT_PAL[0]);
    el.style.setProperty('--isl-c2', DEFAULT_PAL[1]);
    el.style.setProperty('--isl-ew', T.expanded.w + 'px');
    el.style.setProperty('--isl-cw', T.compact.w + 'px');
    el.style.setProperty('--isl-fw', T.faceid.w + 'px');

    sizeCanvas(I.cvCmp, GEO.cmp);
    sizeCanvas(I.cvExp, GEO.exp);
    measureClock();
    wire();
  }

  // In idle the clock is centred between the left screen edge and the island;
  // while the island is wide it glides back to its normal (flush-left) place.
  function measureClock() {
    if (!I) return;
    var phone = I.el.parentNode;
    var sb = phone && phone.querySelector('.bp-statusbar');
    var locked = phone && phone.getAttribute('data-locked') === '1';
    var clk = sb && sb.querySelector(locked ? '.bp-carrier' : '.bp-clock'); // the visible left label
    var scr = phone && phone.querySelector('.bp-screen');
    if (!clk || !scr || !clk.offsetWidth) return;
    var islandLeft = (phone.offsetWidth - I.T.idle.w) / 2;
    var mid = (scr.offsetLeft + islandLeft) / 2;
    var dx = mid - clk.offsetWidth / 2 - clk.offsetLeft;
    var maxDx = Math.max(0, islandLeft - 12 - (clk.offsetLeft + clk.offsetWidth));
    var minDx = Math.min(0, scr.offsetLeft + 10 - clk.offsetLeft);
    dx = Math.max(minDx, Math.min(maxDx, dx));
    sb.style.setProperty('--clock-idle-dx', Math.round(dx * 10) / 10 + 'px');
  }

  function remeasure() { measureClock(); }

  function detach() {
    if (!I) return;
    if (I.raf) cancelAnimationFrame(I.raf);
    if (I.idleTimer) clearTimeout(I.idleTimer);
    document.removeEventListener('mousedown', I.onOutside, true);
    var sb0 = I.el.parentNode && I.el.parentNode.querySelector('.bp-statusbar');
    if (sb0) sb0.setAttribute('data-island', 'off');
    I = null;
  }

  // -------------------------------------------------------------- wiring
  function wire() {
    var el = I.el;
    var A = function () { return I.opts.A && I.opts.A(); };

    // press on the island: click -> expand, horizontal swipe -> hide
    el.addEventListener('mousedown', function (ev) {
      if (ev.button !== 0) return;
      if (I.shown === 'expanded') return; // controls handle themselves
      if (I.shown !== 'compact') return;
      ev.preventDefault(); ev.stopPropagation();
      var sx = ev.clientX, dx = 0, moved = false;
      var sc = (I.opts.getScale && I.opts.getScale()) || 1;
      function move(e) {
        dx = (e.clientX - sx) / sc;
        if (Math.abs(dx) > 5) moved = true;
        if (moved) el.style.transform = 'translateX(calc(-50% + ' + (dx * 0.5) + 'px))';
      }
      function up() {
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
        el.style.transform = '';
        if (Math.abs(dx) > 28) { I.hidden = true; I.expanded = false; evaluate(); }
        else if (!moved) { I.expanded = true; evaluate(); }
      }
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });

    I.onOutside = function (ev) {
      if (!I || I.shown !== 'expanded') return;
      if (I.el.contains(ev.target)) return;
      I.expanded = false;
      evaluate();
    };
    document.addEventListener('mousedown', I.onOutside, true);

    // transport buttons
    function stop(ev) { ev.stopPropagation(); }
    I.q('.bp-isl-prev').addEventListener('click', function (ev) { stop(ev); if (A()) A().previous(); });
    I.q('.bp-isl-next').addEventListener('click', function (ev) { stop(ev); if (A()) A().next(); });
    I.q('.bp-isl-play').addEventListener('click', function (ev) {
      stop(ev);
      if (window.BeamPhone.spatial && window.BeamPhone.spatial.onUserPlay) window.BeamPhone.spatial.onUserPlay();
      if (A()) A().togglePlayPause();
    });

    // scrubber (click + drag)
    var track = I.q('.bp-isl-track');
    track.addEventListener('mousedown', function (ev) {
      if (ev.button !== 0) return;
      ev.preventDefault(); ev.stopPropagation();
      function seek(e) {
        var r = track.getBoundingClientRect();
        var f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        if (A()) A().seekToFraction(f);
      }
      seek(ev);
      function up() { document.removeEventListener('mousemove', seek); document.removeEventListener('mouseup', up); }
      document.addEventListener('mousemove', seek);
      document.addEventListener('mouseup', up);
    });
  }

  // ------------------------------------------------------------ state in
  function update(state) {
    if (!I || !state) return;
    var tr = state.currentTrack || null;
    var wasPlaying = I.playing;
    I.playing = !!(tr && state.isPlaying);
    I.synthetic = !!state.synthetic;   // the PC player: its sound never passes through the game, so there are no real levels
    I.cur = state.currentTime || 0;
    I.dur = state.duration || 0;

    var key = tr ? (tr.file || '') + '|' + (tr.title || '') + '|' + (tr.coverUrl ? tr.coverUrl.length : 0) : '';
    var changed = key !== I.trackKey;
    if (changed) {
      I.trackKey = key;
      I.track = tr;
      I.hidden = false; // a new song brings the island back
      if (tr) {
        var url = tr.coverUrl || I.opts.defaultCover || '';
        I.q('.bp-isl-art').src = url;
        I.q('.bp-isl-cover').src = url;
        I.q('.bp-isl-title').textContent = tr.title || '';
        I.q('.bp-isl-artist').textContent = tr.artist || '';
        palette(url, function (pal) {
          if (!I) return;
          I.el.style.setProperty('--isl-c1', pal[0]);
          I.el.style.setProperty('--isl-c2', pal[1] || pal[0]);
          I.tcol = [parseColor(pal[0]), parseColor(pal[1] || pal[0])];
        });
        if (I.shown === 'compact') kick();
      }
    }
    if (!tr) { I.expanded = false; I.track = null; }
    if (I.playing && !wasPlaying) { I.pausedSince = 0; I.hidden = false; }
    if (!I.playing && wasPlaying) I.pausedSince = Date.now();

    // progress + play icon
    var f = I.dur > 0 ? Math.min(1, Math.max(0, I.cur / I.dur)) : 0;
    I.q('.bp-isl-fill').style.transform = 'scaleX(' + f + ')';
    I.q('.bp-isl-cur').textContent = fmt(I.cur);
    I.q('.bp-isl-rem').textContent = '-' + fmt(Math.max(0, I.dur - I.cur));
    var pb = I.q('.bp-isl-play');
    var flag = I.playing ? '1' : '0';
    if (pb.getAttribute('data-p') !== flag) {
      pb.innerHTML = I.playing ? (I.icons.pause || '') : (I.icons.play || '');
      pb.setAttribute('data-p', flag);
    }
    evaluate();
    ensureLoop();
  }

  // The island hides a track only while the app that is PLAYING it is in front: the Music app for the player's own
  // files, Streaming for the PC player. A track from the other source stays in the island.
  function ownAppOpen() {
    var v = I.ctx.view;
    if (v === 'music' || v === 'musicx') return !I.synthetic;
    if (v === 'ymusic') return !!I.synthetic;
    return false;
  }

  function setContext(c) {
    if (!I) return;
    I.ctx = { locked: !!c.locked, view: c.view || 'home' };
    if (I.ctx.locked || ownAppOpen()) I.expanded = false;
    evaluate();
  }

  // ------------------------------------------------------- mode + springs
  function wanted() {
    if (I.fidActive) return 'faceid'; // the Face ID unlock animation owns the island
    if (!I.track || I.ctx.locked || ownAppOpen() || I.hidden) return 'idle';
    if (I.expanded) return 'expanded';
    if (!I.playing && I.pausedSince && Date.now() - I.pausedSince > PAUSE_IDLE_MS) return 'idle';
    return 'compact';
  }

  function aim(s, target, k, zeta, delayMs) {
    s.t = target; s.k = k; s.c = 2 * Math.sqrt(k) * zeta;
    s.at = performance.now() + (delayMs || 0);
  }

  function evaluate() {
    if (!I) return;
    var w = wanted();
    if (I.idleTimer) { clearTimeout(I.idleTimer); I.idleTimer = 0; }
    if (!I.playing && I.pausedSince && w === 'compact') {
      var left = PAUSE_IDLE_MS - (Date.now() - I.pausedSince);
      I.idleTimer = setTimeout(evaluate, Math.max(50, left + 30));
    }
    if (w === I.shown) return;
    if (w === 'idle') measureClock();
    var prev = I.shown, T = I.T[w];
    I.shown = w;
    I.el.setAttribute('data-mode', w);
    var phoneEl = I.el.closest ? I.el.closest('.bp-phone') : null;
    if (phoneEl) phoneEl.setAttribute('data-isl-mode', w);
    var sb = I.el.parentNode && I.el.parentNode.querySelector('.bp-statusbar');
    if (sb) sb.setAttribute('data-island', (w === 'compact' || w === 'expanded') ? 'on' : (w === 'faceid' ? 'fid' : 'off'));

    if (w === 'faceid') {
      aim(I.sw, T.w, 420, 0.6, 0);      // quick, slightly bouncy pop
      aim(I.sh, T.h, 380, 0.62, 0);
    } else if (w === 'expanded') {
      aim(I.sw, T.w, 420, 0.64, 0);     // width leads ...
      aim(I.sh, T.h, 300, 0.68, 55);    // ... height follows a beat later
    } else if (prev === 'expanded') {
      aim(I.sh, T.h, 400, 0.86, 0);     // closing: height leads
      aim(I.sw, T.w, 300, 0.78, 70);
    } else if (w === 'compact') {
      aim(I.sw, T.w, 360, 0.6, 0);      // pops open with a little bounce
      aim(I.sh, T.h, 360, 0.7, 0);
    } else {
      aim(I.sw, T.w, 330, 0.8, 0);      // back to the plain pill
      aim(I.sh, T.h, 330, 0.8, 0);
    }
    ensureLoop();
  }

  function kick() { if (I) { I.sw.v += 130; ensureLoop(); } } // little bounce on a new song

  // --------------------------------------------------------------- loop
  function springStep(s, dt, now) {
    if (now < s.at) return;
    var a = -s.k * (s.x - s.t) - s.c * s.v;
    s.v += a * dt;
    s.x += s.v * dt;
  }
  function springRest(s) { return Math.abs(s.x - s.t) < 0.08 && Math.abs(s.v) < 0.4; }

  function realLevels() {
    var sp = window.BeamPhone.spatial;
    return sp && sp.getLevels ? sp.getLevels(BARS) : null;
  }

  function ensureLoop() {
    if (I && !I.raf) { I.last = 0; I.raf = requestAnimationFrame(frame); }
  }

  function frame(ts) {
    if (!I) return;
    I.raf = 0;
    var now = performance.now();
    var dt = I.last ? Math.min((ts - I.last) / 1000, 1 / 20) : 1 / 60;
    I.last = ts;

    // springs, sub-stepped for stability
    var steps = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / steps, i;
    for (i = 0; i < steps; i++) { springStep(I.sw, h, now); springStep(I.sh, h, now); }
    var minW = I.T.idle.w * 0.92, minH = I.T.idle.h * 0.92;
    I.el.style.width = Math.max(minW, I.sw.x).toFixed(2) + 'px';
    I.el.style.height = Math.max(minH, I.sh.x).toFixed(2) + 'px';
    var moving = !(springRest(I.sw) && springRest(I.sh)) || now < Math.max(I.sw.at, I.sh.at);
    if (!moving) { I.sw.x = I.sw.t; I.sh.x = I.sh.t; I.sw.v = I.sh.v = 0; }

    // equalizer: every bar is its own frequency band of the REAL audio
    // (low -> high). Each band is auto-scaled to its own recent peak, so quiet
    // and loud tracks both use the full bar height; quick attack, soft release.
    var live = I.shown !== 'idle';
    var target = [0, 0, 0, 0, 0, 0];
    if (live && I.playing) {
      var real = (!I.synthetic && window.BeamPhone.spatial && window.BeamPhone.spatial.getLevels) ? window.BeamPhone.spatial.getLevels(BARS) : null;
      if (real) {
        for (i = 0; i < BARS; i++) {
          var r = real[i] || 0;
          // per-band dynamic range: the floor follows the quiet moments between hits,
          // the ceiling follows the recent peaks; only what rises above the floor
          // lights the bar, so the bars really move with the beat
          I.peak[i] = Math.max(r, I.peak[i] - dt * 0.35);
          I.floor[i] = Math.min(r, I.floor[i] + dt * 0.12);
          var x = (r - I.floor[i]) / Math.max(0.12, I.peak[i] - I.floor[i]);
          x = Math.min(1, Math.max(0, (x - 0.1) / 0.9));
          target[i] = Math.pow(x, 1.5);
        }
      } else {
        // no Web Audio: independent lively motion per bar
        var t = ts / 1000, f = [3.1, 4.3, 2.7, 5.2, 3.8, 4.7], g = [0.7, 1.1, 0.5, 0.9, 1.3, 0.6];
        for (i = 0; i < BARS; i++) target[i] = 0.12 + 0.88 * Math.abs(Math.sin(t * f[i] + Math.sin(t * g[i]) * 2.2));
      }
    }
    var barsBusy = false;
    var ka = 1 - Math.exp(-dt * 38), kr = 1 - Math.exp(-dt * 9);
    for (i = 0; i < BARS; i++) {
      var cur = I.levels[i], tg = target[i];
      cur += (tg - cur) * (tg > cur ? ka : kr);
      if (Math.abs(cur - tg) < 0.004) cur = tg;
      if (cur > 0.004 || tg > 0) barsBusy = true;
      I.levels[i] = cur;
    }
    // colours glide to the new cover's palette
    var kc = 1 - Math.exp(-dt * 3);
    for (i = 0; i < 2; i++) for (var ci = 0; ci < 3; ci++) I.col[i][ci] += (I.tcol[i][ci] - I.col[i][ci]) * kc;
    if (live) {
      if (I.shown === 'compact' || I.shown === 'expanded') { sizeCanvas(I.cvCmp, GEO.cmp); sizeCanvas(I.cvExp, GEO.exp); }
      drawBars(I.cvCmp, GEO.cmp);
      drawBars(I.cvExp, GEO.exp);
    }

    if (moving || (live && (I.playing || barsBusy))) I.raf = requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------- Face ID unlock
  // Timeline (like the real thing): the island pops into a short pill, a padlock
  // on the left, the Face ID glyph on the right "looks around" while scanning;
  // then the glyph collapses into a green ring that draws itself, a check is
  // drawn inside, the padlock shackle springs open; finally everything fades and
  // the island settles back (or into the music indicator).
  var shackleRaf = 0;
  function setShackleMorph(t) {
    if (!I || !I.el) return;
    var shk = I.el.querySelector('.shk');
    var lkb = I.el.querySelector('.lkb');
    if (shk) {
      var dx = 5.5 * t, endY = 10.5 - 0.5 * t;
      var x1 = (8 + dx).toFixed(2), x2 = (9.79 + dx).toFixed(2), x3 = (12 + dx).toFixed(2), x4 = (14.21 + dx).toFixed(2), x5 = (16 + dx).toFixed(2);
      shk.setAttribute('d', 'M' + x1 + ' 10.5V7C' + x1 + ' 4.79 ' + x2 + ' 3 ' + x3 + ' 3C' + x4 + ' 3 ' + x5 + ' 4.79 ' + x5 + ' 7V' + endY.toFixed(2));
    }
    if (lkb) {
      lkb.setAttribute('transform', 'translate(' + (-1 * t).toFixed(2) + ' 0)');
    }
  }

  function animateShackleOpen() {
    if (shackleRaf) cancelAnimationFrame(shackleRaf);
    var t0 = performance.now(), dur = 520;
    function step(now) {
      var u = Math.min(1, Math.max(0, (now - t0) / dur));
      // spring-overshoot curve matching cubic-bezier(0.3, 1.45, 0.5, 1)
      var s = 1 - Math.pow(1 - u, 3) * Math.cos(u * Math.PI * 1.15);
      setShackleMorph(u >= 1 ? 1 : s);
      if (u < 1 && I && I.fidActive) shackleRaf = requestAnimationFrame(step);
      else shackleRaf = 0;
    }
    shackleRaf = requestAnimationFrame(step);
  }

  function cancelFaceId() {
    if (!I) return;
    if (shackleRaf) { cancelAnimationFrame(shackleRaf); shackleRaf = 0; }
    I.fidTimers.forEach(clearTimeout); I.fidTimers = [];
    I.fidActive = false;
    setShackleMorph(0);
    I.el.removeAttribute('data-fid');
    evaluate();
  }

  function faceId() {
    if (!I) return;
    if (shackleRaf) { cancelAnimationFrame(shackleRaf); shackleRaf = 0; }
    I.fidTimers.forEach(clearTimeout); I.fidTimers = [];
    I.fidActive = true;
    setShackleMorph(0);
    I.el.setAttribute('data-fid', 'scan');
    evaluate();
    ensureLoop();
    var el = I.el;
    I.fidTimers.push(setTimeout(function () {
      if (!I) return;
      el.setAttribute('data-fid', 'ok');
      animateShackleOpen();
      if (I.opts.onFaceIdOk) I.opts.onFaceIdOk();
    }, 900));
    I.fidTimers.push(setTimeout(function () {
      if (!I) return;
      I.fidActive = false;
      el.setAttribute('data-fid', 'out');
      evaluate();
      ensureLoop();
    }, 1750));
    I.fidTimers.push(setTimeout(function () {
      if (!I) return;
      setShackleMorph(0);
      el.removeAttribute('data-fid');
    }, 2300));
  }

  window.BeamPhone.island = { attach: attach, detach: detach, update: update, setContext: setContext, faceId: faceId, cancelFaceId: cancelFaceId, remeasure: remeasure };
})();
