// BeamPhone :: js/musicApp.js -- the Music app for the player's own files (iOS 27 look): a library with a cover for
// every track, search, a mini player and a full Now Playing screen with a blurred-cover backdrop.
// It drives the same audio player as before (audioPlayer.js); only the interface is new.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var core = null, view = null;
  var st = { q: '', npOpen: false, seeking: false, lastKey: '', lastList: '' };
  var coverCache = {};

  var I18N = {
    mTitle: { ru: 'Музыка', en: 'Music' },
    mSearch: { ru: 'Артисты, песни', en: 'Artists, Songs' },
    mRefresh: { ru: 'Обновить', en: 'Refresh' },
    mFolder: { ru: 'Папка', en: 'Folder' },
    mNoMusic: { ru: 'Нет музыки', en: 'No Music' },
    mNoMusicSub: { ru: 'Положите файлы .mp3, .ogg или .wav в папку и нажмите «Обновить»', en: 'Put .mp3, .ogg or .wav files in the folder and tap Refresh' },
    mNoResults: { ru: 'Ничего не найдено', en: 'No Results' },
    mSongs: { ru: 'Песни', en: 'Songs' },
    mNotPlaying: { ru: 'Не воспроизводится', en: 'Not Playing' },
    mUnknown: { ru: 'Неизвестный исполнитель', en: 'Unknown Artist' },
    mPath: { ru: 'Папка скопирована в буфер обмена', en: 'Folder path copied to the clipboard' }
  };

  var ICON = {
    back: '<svg viewBox="0 0 28 28"><path d="M17 6l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    refresh: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v4.5h-4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    folder: '<svg viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6c.6 0 1.1.2 1.5.6L12 7h6.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" fill="currentColor"/></svg>',
    search: '<svg viewBox="0 0 28 28"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M17.3 17.3L23.5 23.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="5.5" y="4" width="4.6" height="16" rx="1.4" fill="currentColor"/><rect x="13.9" y="4" width="4.6" height="16" rx="1.4" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M3 5.5v13a1 1 0 0 0 1.6.8l8-6.5a1 1 0 0 0 0-1.6l-8-6.5A1 1 0 0 0 3 5.5zM13 5.5v13a1 1 0 0 0 1.6.8l8-6.5a1 1 0 0 0 0-1.6l-8-6.5A1 1 0 0 0 13 5.5z" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M21 5.5v13a1 1 0 0 1-1.6.8l-8-6.5a1 1 0 0 1 0-1.6l8-6.5A1 1 0 0 1 21 5.5zM11 5.5v13a1 1 0 0 1-1.6.8l-8-6.5a1 1 0 0 1 0-1.6l8-6.5A1 1 0 0 1 11 5.5z" fill="currentColor"/></svg>',
    down: '<svg viewBox="0 0 28 28"><path d="M7 11l7 7 7-7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    spkLow: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z" fill="currentColor"/></svg>',
    spkHigh: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    starOn: '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.500 9.500l6.600-.9z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
    starOff: '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.500 9.500l6.600-.9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    dots: '<svg viewBox="0 0 24 24"><circle cx="4.500" cy="12" r="2.200" fill="currentColor"/><circle cx="12" cy="12" r="2.200" fill="currentColor"/><circle cx="19.500" cy="12" r="2.200" fill="currentColor"/></svg>',
    lyrics: '<svg viewBox="0 0 28 28"><path d="M6 4.500h16a3.500 3.500 0 0 1 3.500 3.500v8.500a3.500 3.500 0 0 1-3.500 3.500h-8l-5.200 4.300c-.6.500-1.500.1-1.500-.7V20A3.500 3.500 0 0 1 2.500 16.500V8A3.500 3.500 0 0 1 6 4.500z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round" transform="translate(.5 0)"/><path d="M10 9.200c-1.400.3-2 1.300-2 2.500h2v2.200H7.600v-2.200M17.200 9.200c-1.400.3-2 1.300-2 2.500h2v2.200h-2.400v-2.200" fill="currentColor" stroke="currentColor" stroke-width="1.100" stroke-linejoin="round" transform="translate(1 0)"/></svg>',
    airplay: '<svg viewBox="0 0 28 28"><path d="M9.300 18.700a7.500 7.500 0 1 1 9.400 0M5.800 21.800a12 12 0 1 1 16.400 0" fill="none" stroke="currentColor" stroke-width="2.100" stroke-linecap="round"/><path d="M14 17.400l5.300 6.700H8.700z" fill="currentColor" stroke="currentColor" stroke-width="1.400" stroke-linejoin="round"/></svg>',
    shuffle: '<svg viewBox="0 0 28 28"><path d="M3.500 8.500h3.800c2.200 0 3.700 1 5.200 3.100l3 4.800c1.500 2.100 3 3.100 5.200 3.100h3.300M3.500 19.500h3.800c1.700 0 3-.6 4.100-1.800M15 10.700c1.100-1.200 2.400-1.800 4-1.800h3.800" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 5.300l4 3.600-4 3.600zM21 15.500l4 3.600-4 3.600z" fill="currentColor"/></svg>',
    queue: '<svg viewBox="0 0 28 28"><circle cx="4.500" cy="7" r="1.800" fill="currentColor"/><circle cx="4.500" cy="14" r="1.800" fill="currentColor"/><circle cx="4.500" cy="21" r="1.800" fill="currentColor"/><path d="M10 7h14.500M10 14h14.500M10 21h14.500" stroke="currentColor" stroke-width="2.300" stroke-linecap="round"/></svg>'
  };

  function t(k) { return core ? core.t(k) : k; }
  function P() { return window.BeamPhone.audioPlayer; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(sel) { return view ? view.querySelector(sel) : null; }
  function fmt(sec) { sec = Math.max(0, Math.floor(sec || 0)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }

  // a unique cover for every track that has none: a gradient from the title, with a soft glyph
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function genCover(track) {
    var key = (track.title || '') + '|' + (track.artist || '');
    if (coverCache[key]) return coverCache[key];
    var h = hash(key), hue = h % 360, hue2 = (hue + 35 + (h >> 9) % 40) % 360, ang = 25 + (h >> 4) % 130;
    var cx = 30 + (h >> 3) % 40, cy = 25 + (h >> 7) % 40;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g" gradientTransform="rotate(' + ang + ' .5 .5)"><stop offset="0" stop-color="hsl(' + hue + ',72%,58%)"/><stop offset="1" stop-color="hsl(' + hue2 + ',78%,30%)"/></linearGradient>' +
      '<radialGradient id="r" cx="' + cx + '%" cy="' + cy + '%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="200" height="200" fill="url(#g)"/><rect width="200" height="200" fill="url(#r)"/>' +
      '<g fill="#fff" fill-opacity=".9"><path d="M120 54v70.5a22 22 0 1 1-10-18.4V70l-30 6v62.5a22 22 0 1 1-10-18.4V66c0-3 2-5.500 5-6l40-8c3-.6 5 1.500 5 4z" transform="translate(12 10) scale(.88)"/></g></svg>';
    return (coverCache[key] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
  }
  function coverOf(track) { return (track && track.coverUrl) ? track.coverUrl : genCover(track || {}); }

  // ------------------------------------------------------------------ markup
  function html() {
    return '' +
      '<div class="bp-mu-lib" data-bp="mu-lib">' +
      '  <div class="bp-mu-top">' +
      '    <div class="bp-mu-topr"><button class="bp-mu-circle" data-bp="mu-refresh" type="button">' + ICON.refresh + '</button><button class="bp-mu-circle" data-bp="mu-folder" type="button">' + ICON.folder + '</button></div></div>' +
      '  <div class="bp-mu-scroll">' +
      '    <div class="bp-mu-big" data-i18n="mTitle">Музыка</div>' +
      '    <div class="bp-mu-search">' + ICON.search + '<input type="text" data-bp="mu-q" spellcheck="false" autocomplete="off" /></div>' +
      '    <div class="bp-mu-sec" data-i18n="mSongs">Песни</div>' +
      '    <div class="bp-mu-list" data-bp="mu-list"></div>' +
      '    <div class="bp-mu-path" data-bp="mu-path"></div>' +
      '    <div class="bp-mu-space"></div>' +
      '  </div>' +
      '  <div class="bp-mu-mini" data-bp="mu-mini"><img class="bp-mu-mcover" data-bp="mu-mcover" alt="" />' +
      '    <div class="bp-mu-mmeta"><div class="bp-mu-mtitle" data-bp="mu-mtitle"></div><div class="bp-mu-martist" data-bp="mu-martist"></div></div>' +
      '    <button class="bp-mu-mbtn" data-bp="mu-mplay" type="button"></button><button class="bp-mu-mbtn" data-bp="mu-mnext" type="button">' + ICON.next + '</button></div>' +
      '  <div class="bp-mu-toast" data-bp="mu-toast"></div>' +
      '</div>' +
      '<div class="bp-mu-np" data-bp="mu-np">' +
      '  <div class="bp-mu-npbg" data-bp="mu-npbg"></div>' +
      '  <div class="bp-mu-grab" data-bp="mu-npclose"><i></i></div>' +
      '  <div class="bp-mu-npcoverbox"><img class="bp-mu-npcover" data-bp="mu-npcover" alt="" /></div>' +
      '  <div class="bp-mu-npinfo">' +
      '    <div class="bp-mu-nptext"><div class="bp-mu-nptitle" data-bp="mu-nptitle"></div><div class="bp-mu-npartist" data-bp="mu-npartist"></div></div>' +
      '    <button class="bp-mu-npico bp-mu-star" data-bp="mu-star" type="button"></button>' +
      '    <span class="bp-mu-npico bp-mu-dots">' + ICON.dots + '</span>' +
      '  </div>' +
      '  <div class="bp-mu-scrub" data-bp="mu-scrub"><div class="bp-mu-sbar"><i data-bp="mu-sfill"></i><b data-bp="mu-sknob"></b></div>' +
      '    <div class="bp-mu-times"><span data-bp="mu-tcur">0:00</span><span data-bp="mu-trem">\u22120:00</span></div></div>' +
      '  <div class="bp-mu-ctrl"><button class="bp-mu-cbtn bp-mu-skip" data-bp="mu-prev" type="button">' + ICON.prev + '</button><button class="bp-mu-cbtn bp-mu-bigbtn" data-bp="mu-play" type="button"></button><button class="bp-mu-cbtn bp-mu-skip" data-bp="mu-next" type="button">' + ICON.next + '</button></div>' +
      '  <div class="bp-mu-vol"><span class="bp-mu-vlo">' + ICON.spkLow + '</span><div class="bp-mu-vbar" data-bp="mu-vbar"><i data-bp="mu-vfill"></i></div><span class="bp-mu-vhi">' + ICON.spkHigh + '</span></div>' +
      '  <div class="bp-mu-foot"><button class="bp-mu-fi bp-mu-shuf" data-bp="mu-shuffle" type="button">' + ICON.shuffle + '</button><span class="bp-mu-fi">' + ICON.airplay + '</span><button class="bp-mu-fi" data-bp="mu-queue" type="button">' + ICON.queue + '</button></div>' +
      '</div>';
  }

  // ------------------------------------------------------------------ library
  function currentFile(state) { return state && state.currentTrack ? state.currentTrack.file : null; }

  function renderList(state) {
    var host = $('[data-bp="mu-list"]');
    if (!host) return;
    var q = st.q.trim().toLowerCase(), list = state.playlist || [];
    var cur = currentFile(state);
    var rows = [];
    list.forEach(function (tr, i) {
      if (q && ((tr.title || '') + ' ' + (tr.artist || '')).toLowerCase().indexOf(q) === -1) return;
      rows.push({ tr: tr, i: i });
    });
    var sig = rows.map(function (r) { return r.i + ':' + (r.tr.file || '') + ':' + (r.tr.coverUrl ? r.tr.coverUrl.length : 0) + ':' + (r.tr.title || ''); }).join('|') + '#' + q;
    var path = window.BeamPhone.musicLibrary && window.BeamPhone.musicLibrary.getMusicDir ? window.BeamPhone.musicLibrary.getMusicDir() : '';
    $('[data-bp="mu-path"]').textContent = list.length ? '' : (path || '');
    var secEl = $('.bp-mu-sec'); if (secEl) secEl.style.display = list.length ? '' : 'none';
    if (sig !== st.lastList) {
      st.lastList = sig;
      if (!rows.length) {
        host.innerHTML = '<div class="bp-mu-empty"><div class="bp-mu-emptyico">' + ICON.folder + '</div><div class="bp-mu-emptyt">' + esc(list.length ? t('mNoResults') : t('mNoMusic')) + '</div>' +
          (list.length ? '' : '<div class="bp-mu-emptys">' + esc(t('mNoMusicSub')) + '</div>') + '</div>';
      } else {
        host.innerHTML = rows.map(function (r) {
          var tr = r.tr;
          return '<div class="bp-mu-row" data-idx="' + r.i + '" data-file="' + esc(tr.file || '') + '">' +
            '<span class="bp-mu-cwrap"><img class="bp-mu-cover" loading="lazy" decoding="async" src="' + esc(coverOf(tr)) + '" data-gen="' + esc(genCover(tr)) + '" alt="" />' +
            '<span class="bp-mu-eq"><i></i><i></i><i></i></span></span>' +
            '<span class="bp-mu-meta"><span class="bp-mu-name">' + esc(tr.title || '') + '</span><span class="bp-mu-by">' + esc(tr.artist || t('mUnknown')) + '</span></span></div>';
        }).join('');
        Array.prototype.forEach.call(host.querySelectorAll('img.bp-mu-cover'), function (im) {
          im.onerror = function () { im.onerror = null; im.src = im.getAttribute('data-gen'); };
        });
      }
    }
    markCurrent(state);
  }

  function markCurrent(state) {
    var cur = currentFile(state);
    Array.prototype.forEach.call(view.querySelectorAll('.bp-mu-row'), function (r) {
      var on = !!cur && r.getAttribute('data-file') === cur;
      r.classList.toggle('bp-cur', on);
      r.classList.toggle('bp-playing', on && state.isPlaying);
    });
  }

  // ------------------------------------------------------------------ mini player + Now Playing
  // ------------------------------------------------------------------ Now Playing: tint + favourites
  // The backdrop is a soft dark gradient taken from the cover's own colour (like Apple Music), never a blurred photo.
  var tintJob = 0;
  function tintFor(url) {
    var job = ++tintJob, npEl = $('[data-bp="mu-np"]');
    function apply(h, s) {
      if (job !== tintJob || !npEl) return;
      npEl.style.setProperty('--mu-h', String(Math.round(h)));
      npEl.style.setProperty('--mu-s', s.toFixed(3));
    }
    apply(256, 0.22);                                   // until the cover has been read
    var im = new Image();
    im.onload = function () {
      try {
        var c = document.createElement('canvas'); c.width = c.height = 12;
        var g = c.getContext('2d'); g.drawImage(im, 0, 0, 12, 12);
        var d = g.getImageData(0, 0, 12, 12).data, R = 0, G = 0, B = 0, W = 0;
        for (var i = 0; i < d.length; i += 4) {
          var mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
          var w = (mx - mn) / 255 * (0.25 + mx / 255) + 0.02;      // vivid, not-too-dark pixels count most
          R += d[i] * w; G += d[i + 1] * w; B += d[i + 2] * w; W += w;
        }
        R /= W; G /= W; B /= W;
        var mx2 = Math.max(R, G, B) / 255, mn2 = Math.min(R, G, B) / 255, dl = mx2 - mn2, h = 0;
        if (dl > 0.004) {
          if (mx2 === R / 255) h = ((G - B) / 255 / dl) % 6; else if (mx2 === G / 255) h = (B - R) / 255 / dl + 2; else h = (R - G) / 255 / dl + 4;
          h *= 60; if (h < 0) h += 360;
        }
        var sat = dl < 0.05 ? 0.05 : Math.max(0.16, Math.min(0.34, dl / (mx2 || 1) * 0.5));
        apply(h, sat);
      } catch (e) { /* a cover the page may not read keeps the default tint */ }
    };
    im.src = url;
  }

  function shuffleOn() { var ud = window.BeamPhone.userData; return !!(ud && ud.get('muShuffle', false)); }
  function setShuffleUi(on) {
    var ud = window.BeamPhone.userData; if (ud) ud.set('muShuffle', !!on);
    P().setShuffle(!!on);
    var b = $('[data-bp="mu-shuffle"]'); if (b) b.classList.toggle('bp-on', !!on);
  }

  function favKey() { var s = P().getState(), tr = s && s.currentTrack; return tr ? (tr.file || ((tr.artist || '') + '|' + (tr.title || ''))) : ''; }
  function favs() { var ud = window.BeamPhone.userData; return (ud && ud.get('muFav', null)) || {}; }
  function renderStar() {
    var b = $('[data-bp="mu-star"]'); if (!b) return;
    var on = !!favs()[favKey()];
    b.innerHTML = on ? ICON.starOn : ICON.starOff;
    b.classList.toggle('bp-on', on);
  }
  function toggleStar() {
    var ud = window.BeamPhone.userData, k = favKey(); if (!ud || !k) return;
    var f = ud.get('muFav', null); if (!f) { f = {}; ud.set('muFav', f); }
    if (f[k]) delete f[k]; else f[k] = 1;
    ud.touch('muFav'); renderStar();
  }

  function renderPlayer(state) {
    var tr = state.currentTrack, mini = $('[data-bp="mu-mini"]');
    var key = tr ? (tr.file || '') + '|' + (tr.title || '') + '|' + (tr.coverUrl ? tr.coverUrl.length : 0) : '';
    mini.classList.toggle('bp-show', !!tr);
    var playIcon = state.isPlaying ? ICON.pause : ICON.play;
    var mp = $('[data-bp="mu-mplay"]'), bp = $('[data-bp="mu-play"]');
    var iconKey = state.isPlaying ? 'p' : 's';
    if (mp.getAttribute('data-ik') !== iconKey) { mp.innerHTML = playIcon; bp.innerHTML = playIcon; mp.setAttribute('data-ik', iconKey); }
    view.classList.toggle('bp-mu-isplaying', !!state.isPlaying);
    if (tr && key !== st.lastKey) {
      st.lastKey = key;
      var cover = coverOf(tr);
      $('[data-bp="mu-mcover"]').src = cover;
      $('[data-bp="mu-npcover"]').src = cover;
      tintFor(cover);
      core.setText($('[data-bp="mu-mtitle"]'), tr.title || '');
      core.setText($('[data-bp="mu-martist"]'), tr.artist || t('mUnknown'));
      core.setText($('[data-bp="mu-nptitle"]'), tr.title || '');
      core.setText($('[data-bp="mu-npartist"]'), tr.artist || t('mUnknown'));
      renderStar();
    }
    if (st.npOpen && !st.seeking) renderProgress(state);
    var vf = $('[data-bp="mu-vfill"]');
    if (vf && !st.vdrag) vf.style.width = Math.round((state.volume == null ? 1 : state.volume) * 100) + '%';
  }
  function renderProgress(state) {
    var d = state.duration || 0, c = state.currentTime || 0, f = d ? Math.min(1, c / d) : 0;
    $('[data-bp="mu-sfill"]').style.width = (f * 100).toFixed(2) + '%';
    $('[data-bp="mu-sknob"]').style.left = (f * 100).toFixed(2) + '%';
    core.setText($('[data-bp="mu-tcur"]'), fmt(c));
    core.setText($('[data-bp="mu-trem"]'), '\u2212' + fmt(Math.max(0, d - c)));
  }

  function onState(state) {
    if (!view || !state) return;
    renderList(state);
    renderPlayer(state);
  }

  function openNP(on) {
    st.npOpen = on;
    view.classList.toggle('bp-mu-npopen', on);
    if (on) renderProgress(P().getState());
  }

  // ------------------------------------------------------------------ wiring
  function dragBar(bar, onFrac, onEnd) {
    var rect = null;
    function frac(ev) { return Math.max(0, Math.min(1, (ev.clientX - rect.left) / (rect.width || 1))); }
    core.drag(bar, {
      down: function (ev) { rect = bar.getBoundingClientRect(); bar.classList.add('bp-drag'); onFrac(frac(ev), true); },
      move: function (ev) { onFrac(frac(ev), true); },
      up: function (ev) { bar.classList.remove('bp-drag'); onEnd(frac(ev)); }
    });
  }

  function toast(text) {
    var tt = $('[data-bp="mu-toast"]'); tt.textContent = text; tt.classList.add('bp-show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { tt.classList.remove('bp-show'); }, 2600);
  }

  function wire() {
    $('[data-bp="mu-q"]').setAttribute('placeholder', t('mSearch'));
    $('[data-bp="mu-q"]').addEventListener('keydown', function (ev) { ev.stopPropagation(); });
    $('[data-bp="mu-q"]').addEventListener('input', function (ev) { st.q = ev.target.value; st.lastList = ''; onState(P().getState()); });
    $('[data-bp="mu-refresh"]').addEventListener('click', function () { if (window.BeamPhone.bridge && window.BeamPhone.bridge.requestMusicScan) window.BeamPhone.bridge.requestMusicScan(); });
    $('[data-bp="mu-folder"]').addEventListener('click', function () {
      var p = window.BeamPhone.musicLibrary && window.BeamPhone.musicLibrary.getMusicDir ? window.BeamPhone.musicLibrary.getMusicDir() : '';
      if (p) core.copyText(p);
      toast(t('mPath'));
      if (window.BeamPhone.bridge && window.BeamPhone.bridge.openMusicFolder) window.BeamPhone.bridge.openMusicFolder();
    });
    $('[data-bp="mu-list"]').addEventListener('click', function (ev) {
      var r = ev.target.closest('.bp-mu-row'); if (!r) return;
      var idx = parseInt(r.getAttribute('data-idx'), 10), s = P().getState();
      if (s.currentIndex === idx) P().togglePlayPause(); else P().play(idx);
    });
    $('[data-bp="mu-mini"]').addEventListener('click', function (ev) {
      if (ev.target.closest('.bp-mu-mbtn')) return;
      openNP(true);
    });
    $('[data-bp="mu-mplay"]').addEventListener('click', function () { P().togglePlayPause(); });
    $('[data-bp="mu-mnext"]').addEventListener('click', function () { P().next(); });
    $('[data-bp="mu-star"]').addEventListener('click', toggleStar);
    $('[data-bp="mu-shuffle"]').addEventListener('click', function () { setShuffleUi(!shuffleOn()); });
    setShuffleUi(shuffleOn());
    $('[data-bp="mu-queue"]').addEventListener('click', function () { openNP(false); });      // the queue is the song list
    var grab = $('[data-bp="mu-npclose"]'), npEl = $('[data-bp="mu-np"]');
    core.drag(grab, {                                   // tap the grabber or pull the sheet down to close it
      down: function () { npEl.style.transition = 'none'; },
      move: function (ev, dx, dy) { npEl.style.transform = 'translateY(' + Math.max(0, dy) + 'px)'; },
      up: function (ev, dx, dy) {
        npEl.style.transition = ''; npEl.style.transform = '';
        if (Math.abs(dy) < 4 || dy > 90) openNP(false);
      }
    });
    $('[data-bp="mu-play"]').addEventListener('click', function () { P().togglePlayPause(); });
    $('[data-bp="mu-prev"]').addEventListener('click', function () { P().previous(); });
    $('[data-bp="mu-next"]').addEventListener('click', function () { P().next(); });
    var sbar = $('.bp-mu-sbar');
    dragBar(sbar, function (f) {
      st.seeking = true;
      $('[data-bp="mu-sfill"]').style.width = (f * 100) + '%';
      $('[data-bp="mu-sknob"]').style.left = (f * 100) + '%';
      var d = P().getState().duration || 0;
      core.setText($('[data-bp="mu-tcur"]'), fmt(f * d)); core.setText($('[data-bp="mu-trem"]'), '\u2212' + fmt(d - f * d));
    }, function (f) { P().seekToFraction(f); st.seeking = false; });
    var vbar = $('[data-bp="mu-vbar"]');
    dragBar(vbar, function (f) { st.vdrag = true; $('[data-bp="mu-vfill"]').style.width = (f * 100) + '%'; P().setVolume(f); }, function () { st.vdrag = false; });
  }

  function mount(c) {
    core = c;
    core.addI18n(I18N);
    view = core.addView('musicx', html(), 'open-music');
    if (!view) return;
    wire();
    if (!st.wired) { st.wired = true; P().onStateChange(function (state) { onState(state); }); }
    onState(P().getState());
  }

  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: mount,
    onShow: function (name, prev) {
      if (!view) return;
      if (name === 'musicx') { st.lastList = ''; onState(P().getState()); }
    }
  });
})();
