// BeamPhone :: js/controlCenter.js -- the Control Center (swipe down from the top-right corner, like on an iPhone;
// a plain tap there does nothing, and while the music island is expanded the corner is the island's, not ours).
// Tiles: Airplane / Cellular / Wi-Fi / Bluetooth (they change the status bar), Focus ("Do Not Disturb" really mutes
// notifications), the media player, brightness (dims the phone screen), volume, dark mode, a flashlight that lights
// the game world (Lua), and shortcuts. Switch states are kept for good (userdata.js).
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var core = null, layer = null, hot = null, dim = null, phone = null;
  var st = { open: false, drag: null, flashOk: true, flash: false, wired: false, p: 0, anim: 0 };
  var DEF = { air: false, cell: true, wifi: true, bt: true, dnd: false, bright: 1 };

  var I18N = {
    ccAir: { ru: 'Авиарежим', en: 'Airplane Mode' },
    ccCell: { ru: 'Сотовые данные', en: 'Cellular Data' },
    ccWifi: { ru: 'Wi-Fi', en: 'Wi-Fi' },
    ccBt: { ru: 'Bluetooth', en: 'Bluetooth' },
    ccFocus: { ru: 'Не беспо\u00ADкоить', en: 'Do Not Disturb' },
    ccDark: { ru: 'Тёмная тема', en: 'Dark Mode' },
    ccFlash: { ru: 'Фонарик', en: 'Flashlight' },
    ccFlashNo: { ru: 'Фонарик недоступен в этой версии игры', en: 'The flashlight is not available in this game version' },
    ccNotPlaying: { ru: 'Не играет', en: 'Not Playing' },
    ccBright: { ru: 'Яркость', en: 'Brightness' },
    ccVol: { ru: 'Громкость', en: 'Volume' },
    ccTimer: { ru: 'Таймер', en: 'Timer' },
    ccCalc: { ru: 'Калькулятор', en: 'Calculator' },
    ccNotes: { ru: 'Заметки', en: 'Notes' },
    ccMaps: { ru: 'Карты', en: 'Maps' }
  };

  var I = {
    air: '<svg viewBox="0 0 24 24"><path d="M21 15.5v-1.7l-7.8-4.9V4.2a1.2 1.2 0 0 0-2.4 0v4.7L3 13.8v1.7l7.8-2.3v4.4l-2 1.5V21l3.2-.9 3.2.9v-1.7l-2-1.5v-4.4z" fill="currentColor"/></svg>',
    cell: '<svg viewBox="0 0 24 24"><path d="M12 2.5a1.4 1.4 0 0 1 1.4 1.4v7.9a2.4 2.4 0 1 1-2.8 0V3.9A1.4 1.4 0 0 1 12 2.5zM6.2 8.3a8.4 8.4 0 0 0 0 7.4M17.8 8.3a8.4 8.4 0 0 1 0 7.4M3.2 5.5a12.6 12.6 0 0 0 0 13M20.8 5.5a12.6 12.6 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    wifi: '<svg viewBox="0 0 512 512"><path d="M256 96c-81.5 0-163 33.6-221.5 88.3-3.3 3-3.4 8.1-.3 11.4l26.7 27.9c3.1 3.3 8.3 3.4 11.6.3 23.3-21.6 49.9-38.8 79.3-51 33-13.8 68.1-20.7 104.3-20.7s71.3 7 104.3 20.7c29.4 12.3 56 29.4 79.3 51 3.3 3.1 8.5 3 11.6-.3l26.7-27.9c3.1-3.2 3-8.3-.3-11.4C419 129.6 337.5 96 256 96z" fill="currentColor"/><path d="M113.2 277.5l28.6 28.3c3.1 3 8 3.2 11.2.3 28.3-25.1 64.6-38.9 102.9-38.9s74.6 13.7 102.9 38.9c3.2 2.9 8.1 2.7 11.2-.3l28.6-28.3c3.3-3.3 3.2-8.6-.3-11.7-37.5-33.9-87.6-54.6-142.5-54.6s-105 20.7-142.5 54.6c-3.3 3.1-3.4 8.4-.1 11.7z" fill="currentColor"/><path d="M256 324.2c-23.4 0-44.6 9.8-59.4 25.5-3 3.2-2.9 8.1.2 11.2l53.4 52.7c3.2 3.2 8.4 3.2 11.6 0l53.4-52.7c3.1-3.1 3.2-8 .2-11.2-14.8-15.6-36-25.5-59.4-25.5z" fill="currentColor"/></svg>',
    bt: '<svg viewBox="0 0 24 24"><path d="M6.5 7.5l11 9-5.5 4.5V3l5.5 4.5-11 9" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M20.5 14.6A8.8 8.8 0 0 1 9.4 3.5 9 9 0 1 0 20.5 14.6z" fill="currentColor"/></svg>',
    dark: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg>',
    flash: '<svg viewBox="0 0 24 24" fill="none"><path d="M14.5 8.25H9.5L8.74 5.37C8.58 4.77 9.04 4.25 9.66 4.25H14.34C14.96 4.25 15.42 4.77 15.26 5.37L14.5 8.25Z" fill="currentColor"/><path fill-rule="evenodd" clip-rule="evenodd" d="M9.75 9.75H14.25V16.5C14.25 17.74 13.24 18.75 12 18.75C10.76 18.75 9.75 17.74 9.75 16.5V9.75ZM12 11.5C12.55 11.5 13 11.95 13 12.5V13.5C13 14.05 12.55 14.5 12 14.5C11.45 14.5 11 14.05 11 13.5V12.5C11 11.95 11.45 11.5 12 11.5Z" fill="currentColor"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.6" fill="currentColor"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    spk: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    timer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13.5" r="7.8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 13.5V9M9.5 2.8h5M12 2.8V5.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    calc: '<svg viewBox="0 0 24 24"><rect x="4.5" y="2.5" width="15" height="19" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 6.5h8M8.5 11h1.5M14 11h1.5M8.5 15h1.5M14 15h1.5M8.5 18.2h1.5M14 18.2h1.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    notes: '<svg viewBox="0 0 24 24"><path d="M6 3.5h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 9h8M8 13h8M8 17h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    maps: '<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-6.2-6.5-11A6.5 6.5 0 0 1 18.5 10c0 4.800-6.500 11-6.500 11z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="10" r="2.4" fill="currentColor"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 4.500v15M4.500 12h15" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>',
    power: '<svg viewBox="0 0 24 24"><path d="M12 3.500v8M7.200 6.600a7.500 7.500 0 1 0 9.600 0" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>',
    sbSignal: '<svg viewBox="0 0 17 12"><rect x="0" y="8" width="3" height="4" rx="0.8" fill="currentColor"/><rect x="4.700" y="5.500" width="3" height="6.500" rx="0.8" fill="currentColor"/><rect x="9.400" y="3" width="3" height="9" rx="0.8" fill="currentColor"/><rect x="14" y="0" width="3" height="12" rx="0.8" fill="currentColor"/></svg>',
    sbWifi: '<svg viewBox="0 0 17 12"><path d="M8.500 11.200l2.200-2.300a3.200 3.200 0 0 0-4.400 0zM3.800 6.400a6.600 6.600 0 0 1 9.400 0l-1.400 1.500a4.600 4.600 0 0 0-6.600 0zM1 3.600a10.500 10.500 0 0 1 15 0l-1.400 1.500a8.500 8.500 0 0 0-12.200 0z" fill="currentColor"/></svg>',
    sbBatt: '<svg viewBox="0 0 26 13"><rect x="0.500" y="0.500" width="22.500" height="12" rx="4.200" fill="none" stroke="currentColor" stroke-opacity="0.45"/><rect x="2" y="2" width="19.500" height="9" rx="3" fill="currentColor"/><path d="M24.200 4.300v4.400c1-.4 1.600-1.200 1.600-2.200s-.6-1.800-1.600-2.200z" fill="currentColor" fill-opacity="0.5"/></svg>',
    airplay: '<svg viewBox="0 0 24 24"><path d="M8 16.400a6.500 6.500 0 1 1 8 0M5 19a10.500 10.500 0 1 1 14 0" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/><path d="M12 15l4.600 5.800H7.400z" fill="currentColor"/></svg>',
    note: '<svg viewBox="0 0 24 24"><path d="M9 17.500V6.800l9-1.800v10.200" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.800" cy="17.600" r="2.600" fill="currentColor"/><circle cx="15.800" cy="15.600" r="2.600" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M20 6v12l-9-6zM10 6v12l-9-6z" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M4 6v12l9-6zM14 6v12l9-6z" fill="currentColor"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="5.5" y="4" width="4.6" height="16" rx="1.4" fill="currentColor"/><rect x="13.9" y="4" width="4.6" height="16" rx="1.4" fill="currentColor"/></svg>'
  };
  // (no Wi-Fi glyph in the status bar: there is no Wi-Fi out on the road)
  var WIFI_SB_UNUSED = '<svg class="bp-sb-wifi" viewBox="0 0 24 18" width="17" height="13"><path d="M12 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6.6 10.8a7.8 7.8 0 0 1 10.800 0M2.800 7.100a13 13 0 0 1 18.400 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  var PLANE_SB = '<svg class="bp-sb-air" viewBox="0 0 24 24" width="14" height="14"><path d="M21 15.5v-1.7l-7.8-4.9V4.2a1.2 1.2 0 0 0-2.4 0v4.7L3 13.8v1.7l7.8-2.3v4.4l-2 1.5V21l3.2-.9 3.2.9v-1.7l-2-1.5v-4.4z" fill="currentColor"/></svg>';

  function t(k) { return core ? core.t(k) : k; }
  function ud() { return window.BeamPhone.userData; }
  function $(sel) { return layer ? layer.querySelector(sel) : null; }
  function cc() { var o = ud().get('cc', null); if (!o) { o = JSON.parse(JSON.stringify(DEF)); ud().set('cc', o); } for (var k in DEF) if (o[k] === undefined) o[k] = DEF[k]; return o; }
  function save() { ud().touch('cc'); }

  function html() {
    return '' +
      '<div class="bp-cc-blur" data-bp="cc-blur"></div>' +
      '<div class="bp-cc-scrim" data-bp="cc-scrim"></div>' +
      '<div class="bp-cc-top"><button class="bp-cc-topbtn bp-cc-plus" type="button" tabindex="-1">' + I.plus + '</button>' +
      '  <button class="bp-cc-topbtn bp-cc-pwr" data-bp="cc-power" type="button" tabindex="-1">' + I.power + '</button></div>' +
      '<div class="bp-cc-stat"><span class="bp-cc-statl"><i>' + I.sbSignal + '</i><b data-bp="cc-carrier">MTS</b><i>' + I.sbWifi + '</i></span>' +
      '  <span class="bp-cc-statr"><b>100 %</b><i>' + I.sbBatt + '</i></span></div>' +
      '<div class="bp-cc-body" data-bp="cc-body"><div class="bp-cc-grid">' +
      '  <div class="bp-cc-tile bp-cc-net">' +
      '    <button class="bp-cc-ball" data-tg="air" type="button" title="' + I18N.ccAir.en + '">' + I.air + '</button>' +
      '    <button class="bp-cc-ball" data-tg="cell" type="button">' + I.cell + '</button>' +
      '    <button class="bp-cc-ball" data-tg="wifi" type="button">' + I.wifi + '</button>' +
      '    <button class="bp-cc-ball" data-tg="bt" type="button">' + I.bt + '</button>' +
      '  </div>' +
      '  <div class="bp-cc-tile bp-cc-media" data-bp="cc-media">' +
      '    <div class="bp-cc-mtop"><div class="bp-cc-mcover" data-bp="cc-mcover">' + I.note + '</div><span class="bp-cc-air">' + I.airplay + '</span></div>' +
      '    <div class="bp-cc-mtext"><div class="bp-cc-mtitle" data-bp="cc-mtitle"></div><div class="bp-cc-martist" data-bp="cc-martist"></div></div>' +
      '    <div class="bp-cc-mctrl"><button data-bp="cc-mprev" type="button">' + I.prev + '</button><button data-bp="cc-mplay" type="button"></button><button data-bp="cc-mnext" type="button">' + I.next + '</button></div>' +
      '  </div>' +
      '  <button class="bp-cc-tile bp-cc-round bp-cc-r3a" data-tg="dark" type="button"><span class="bp-cc-ico">' + I.dark + '</span></button>' +
      '  <button class="bp-cc-tile bp-cc-round bp-cc-r3b" data-tg="flash" type="button"><span class="bp-cc-ico">' + I.flash + '</span></button>' +
      '  <div class="bp-cc-tile bp-cc-slider" data-bp="cc-bright"><span class="bp-cc-sico">' + I.sun + '</span><div class="bp-cc-fill" data-bp="cc-bright-fill"><span class="bp-cc-sico bp-cc-sico-in">' + I.sun + '</span></div></div>' +
      '  <div class="bp-cc-tile bp-cc-slider" data-bp="cc-vol"><span class="bp-cc-sico">' + I.spk + '</span><div class="bp-cc-fill" data-bp="cc-vol-fill"><span class="bp-cc-sico bp-cc-sico-in">' + I.spk + '</span></div></div>' +
      '  <button class="bp-cc-tile bp-cc-focus" data-tg="dnd" type="button"><span class="bp-cc-ico">' + I.moon + '</span><span class="bp-cc-ftext" data-i18n="ccFocus">Do Not Disturb</span></button>' +
      '  <button class="bp-cc-tile bp-cc-round" data-ccapp="clock" type="button">' + I.timer + '</button>' +
      '  <button class="bp-cc-tile bp-cc-round" data-ccapp="calculator" type="button">' + I.calc + '</button>' +
      '  <button class="bp-cc-tile bp-cc-round" data-ccapp="notes" type="button">' + I.notes + '</button>' +
      '  <button class="bp-cc-tile bp-cc-round" data-ccapp="maps" type="button">' + I.maps + '</button>' +
      '</div></div>' +
      '<div class="bp-cc-toast" data-bp="cc-toast"></div>' +
      '<div class="bp-cc-grab" data-bp="cc-grab"></div>';
  }

  // ------------------------------------------------------------------ effects
  function applyState() {
    var s = cc();
    phone.setAttribute('data-cc-air', s.air ? '1' : '0');
    phone.setAttribute('data-cc-cell', s.cell && !s.air ? '1' : '0');
    phone.setAttribute('data-cc-wifi', s.wifi ? '1' : '0');
    phone.setAttribute('data-cc-bt', s.bt ? '1' : '0');
    var on = function (n, v) { var b = layer.querySelector('[data-tg="' + n + '"]'); if (b) b.classList.toggle('bp-on', !!v); };
    on('air', s.air); on('cell', s.cell && !s.air); on('wifi', s.wifi); on('bt', s.bt); on('dnd', s.dnd);
    on('dark', !phone.classList.contains('bp-theme-light'));
    on('flash', st.flash);
    $('[data-bp="cc-bright-fill"]').style.height = Math.round(s.bright * 100) + '%';
    dim.style.opacity = String(((1 - s.bright) * 0.9).toFixed(3));   // 0 = the slider's very bottom: nearly black, like a real phone
  }

  function setToggle(name) {
    var s = cc();
    if (name === 'air') { s.air = !s.air; }
    else if (name === 'cell') { if (s.air) { s.air = false; s.cell = true; } else s.cell = !s.cell; }
    else if (name === 'wifi') s.wifi = !s.wifi;
    else if (name === 'bt') s.bt = !s.bt;
    else if (name === 'dnd') s.dnd = !s.dnd;
    else if (name === 'dark') { var b = core.el('[data-bp="theme-toggle"]'); if (b) b.click(); }
    else if (name === 'flash') { toggleFlash(); }
    save(); applyState();
  }

  function toast(text) {
    var tt = $('[data-bp="cc-toast"]'); tt.textContent = text; tt.classList.add('bp-show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { tt.classList.remove('bp-show'); }, 3200);
  }

  // the flashlight is a real light in the game world (Lua); this only asks for it
  function toggleFlash() {
    st.flash = !st.flash;
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.setFlashlight) window.BeamPhone.bridge.setFlashlight(st.flash);
    var b = layer.querySelector('[data-tg="flash"]'); if (b) b.classList.toggle('bp-on', st.flash);
  }
  function flashResult(ok, on) {
    if (ok && on === false) {                         // the level ended: the light went with it
      st.flash = false;
      var fb = layer && layer.querySelector('[data-tg="flash"]'); if (fb) fb.classList.remove('bp-on');
      return;
    }
    if (ok) return;
    st.flash = false; st.flashOk = false;
    var b = layer.querySelector('[data-tg="flash"]'); if (b) b.classList.remove('bp-on');
    toast(t('ccFlashNo'));
  }

  // ------------------------------------------------------------------ media tile
  function renderMedia() {
    if (!layer) return;
    var s = core.mediaState(), tr = s && s.currentTrack, tile = $('[data-bp="cc-media"]');
    tile.classList.toggle('bp-has', !!tr);
    core.setText($('[data-bp="cc-mtitle"]'), tr ? (tr.title || '') : t('ccNotPlaying'));
    core.setText($('[data-bp="cc-martist"]'), tr ? (tr.artist || '') : '');
    var pb = $('[data-bp="cc-mplay"]'), k = s && s.isPlaying ? 'p' : 's';
    if (pb.getAttribute('data-ik') !== k) { pb.innerHTML = k === 'p' ? I.pause : I.play; pb.setAttribute('data-ik', k); }
    var cover = tr && tr.coverUrl ? 'url("' + tr.coverUrl + '")' : '';
    var cv = $('[data-bp="cc-mcover"]');
    if (cv.getAttribute('data-cv') !== cover) { cv.style.backgroundImage = cover; cv.setAttribute('data-cv', cover); cv.classList.toggle('bp-img', !!cover); }
    var vf = $('[data-bp="cc-vol-fill"]');
    if (vf && !st.vdrag) vf.style.height = Math.round(((s && s.volume != null) ? s.volume : 1) * 100) + '%';
  }

  // ------------------------------------------------------------------ opening, closing, dragging
  // One number, --cc-p (0 closed .. 1 open), on the phone drives everything: the blur, the tiles (each one a little
  // later than the one before, so the grid unfolds from the top), the carrier/battery row that the real status bar
  // slides down into, and the status bar itself fading out. Dragging sets it directly; opening/closing animate it.
  var easeOut = function (k) { return 1 - Math.pow(1 - k, 4); };
  function setP(p) {
    st.p = Math.max(0, Math.min(1, p));
    phone.style.setProperty('--cc-p', st.p.toFixed(4));
    if (st.p > 0) { phone.setAttribute('data-cc', '1'); layer.classList.add('bp-on'); }
    else if (!st.drag) { phone.removeAttribute('data-cc'); layer.classList.remove('bp-on'); }
  }
  function animateTo(target, ms, done) {
    if (st.anim) cancelAnimationFrame(st.anim);
    var from = st.p || 0, t0 = performance.now();
    if (Math.abs(target - from) < 0.002 || !ms) { setP(target); if (done) done(); return; }
    function step(now) {
      var k = Math.min(1, (now - t0) / ms);
      setP(from + (target - from) * easeOut(k));
      if (k < 1) st.anim = requestAnimationFrame(step); else { st.anim = 0; if (done) done(); }
    }
    st.anim = requestAnimationFrame(step);
  }

  function setOpen(on, instant) {
    if (!layer) return;
    var was = st.open;
    st.open = on;
    layer.classList.remove('bp-dragging');
    layer.classList.toggle('bp-open', on);
    hot.style.pointerEvents = on ? 'none' : '';
    if (on) {
      var cn = $('[data-bp="cc-carrier"]'), real = core.el('[data-bp="carrier"]');
      if (cn && real && real.textContent) cn.textContent = real.textContent;
      applyState(); renderMedia();
    }
    animateTo(on ? 1 : 0, instant ? 0 : (on ? 520 : 300));
  }

  function wireGestures() {
    var ratio = function () { return layer.getBoundingClientRect().height / (layer.offsetHeight || 1) || 1; };
    // Opening is a swipe DOWN from the top-right corner. A tap does nothing, so it never fights the island.
    core.drag(hot, {
      down: function (ev) {
        if (st.open) return false;
        var ph = phone && phone.getAttribute('data-isl-mode');
        if (ph === 'expanded') return false;                  // the expanded island owns that corner
        st.drag = { ratio: ratio(), dy: 0 };
        if (st.anim) { cancelAnimationFrame(st.anim); st.anim = 0; }
        layer.classList.add('bp-dragging');
      },
      move: function (ev, dx, dy) {
        var d = st.drag; if (!d) return;
        d.dy = dy / d.ratio;
        setP(d.dy < 6 ? 0 : (d.dy - 6) / (layer.offsetHeight * 0.34));
      },
      up: function () {
        var d = st.drag; if (!d) return; st.drag = null;
        var go = d.dy > Math.min(80, layer.offsetHeight * 0.14);
        layer.classList.remove('bp-dragging');
        if (!go) { animateTo(0, 200); return; }
        setOpen(true);
      }
    });
    // Closing: pull up anywhere that is not a control (or tap the empty area / the bottom grabber)
    function closer(ev) {
      if (!st.open) return false;
      if (ev.target.closest('.bp-cc-tile')) return false;
      st.drag = { ratio: ratio(), dy: 0 };
      if (st.anim) { cancelAnimationFrame(st.anim); st.anim = 0; }
      layer.classList.add('bp-dragging');
    }
    function closerMove(ev, dx, dy) {
      var d = st.drag; if (!d) return;
      d.dy = dy / d.ratio;
      setP(1 - Math.max(0, Math.min(1, -d.dy / (layer.offsetHeight * 0.34))));
    }
    function closerUp() {
      var d = st.drag; if (!d) return; st.drag = null;
      layer.classList.remove('bp-dragging');
      if (Math.abs(d.dy) < 4 || d.dy < -50) setOpen(false); else setOpen(true);
    }
    core.drag($('[data-bp="cc-scrim"]'), { down: closer, move: closerMove, up: closerUp });
    core.drag($('[data-bp="cc-grab"]'), { down: closer, move: closerMove, up: closerUp });
  }

  function vslider(sel, getFrac, onFrac) {
    var el = $(sel), rect = null;
    function frac(ev) { return Math.max(0, Math.min(1, 1 - (ev.clientY - rect.top) / (rect.height || 1))); }
    core.drag(el, {
      down: function (ev) { rect = el.getBoundingClientRect(); el.classList.add('bp-drag'); onFrac(frac(ev), true); },
      move: function (ev) { onFrac(frac(ev), true); },
      up: function (ev) { el.classList.remove('bp-drag'); onFrac(frac(ev), false); }
    });
  }

  function wire() {
    layer.addEventListener('click', function (ev) {
      var tg = ev.target.closest('[data-tg]');
      if (tg) { setToggle(tg.getAttribute('data-tg')); return; }
      var app = ev.target.closest("[data-ccapp]");
      if (app) { setOpen(false); core.openApp(app.getAttribute("data-ccapp")); }
    });
    vslider('[data-bp="cc-bright"]', null, function (f, drag) {
      var s = cc(); s.bright = f; if (!drag) save(); applyState();
    });
    vslider('[data-bp="cc-vol"]', null, function (f, drag) {
      st.vdrag = drag;
      $('[data-bp="cc-vol-fill"]').style.height = Math.round(f * 100) + '%';
      if (window.BeamPhone.hardware) window.BeamPhone.hardware.setVolume(f, true);
    });
    $('[data-bp="cc-power"]').addEventListener('click', function () {
      if (window.BeamPhone.hardware) { setOpen(false, true); window.BeamPhone.hardware.sleep(); }
    });
    $('[data-bp="cc-mprev"]').addEventListener('click', function () { var c = core.mediaControls(); if (c) c.previous(); });
    $('[data-bp="cc-mplay"]').addEventListener('click', function () { var c = core.mediaControls(); if (c) c.togglePlayPause(); });
    $('[data-bp="cc-mnext"]').addEventListener('click', function () { var c = core.mediaControls(); if (c) c.next(); });
    wireGestures();
  }

  function mount(c) {
    core = c;
    core.addI18n(I18N);
    phone = core.el('[data-bp="phone"]');
    layer = core.addLayer('cc', html());
    var screen = core.el('.bp-screen');
    hot = document.createElement('div'); hot.className = 'bp-cc-hot'; hot.setAttribute('data-bp', 'cc-hot'); screen.appendChild(hot);
    dim = document.createElement('div'); dim.className = 'bp-bright-veil'; dim.setAttribute('aria-hidden', 'true'); screen.appendChild(dim);
    // status-bar icons that follow the switches
    var icons = core.el('.bp-status-icons');
    if (icons) {
      var plane = document.createElement('span'); plane.className = 'bp-sb-plane'; plane.innerHTML = PLANE_SB;
      var g5 = icons.querySelector('.bp-status-5g');
      icons.insertBefore(plane, icons.firstChild);
    }
    wire();
    applyState();
    if (!st.wired) {                                  // these live as long as the page: add them once, not per rebuild
      st.wired = true;
      core.onMediaChange(function () { if (layer && st.open) renderMedia(); });
      ud().onChange(function (k) { if (layer && (k === '*' || k === 'cc')) applyState(); });
      document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && st.open && layer) setOpen(false); });
    }
    st.open = false; st.p = 0; st.drag = null;
  }

  window.BeamPhone.controlCenter = {
    dnd: function () { try { return !!(ud().get('cc', {}) || {}).dnd; } catch (e) { return false; } },
    onFlashlight: flashResult, close: function () { if (layer) setOpen(false); }
  };
  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: mount,
    onShow: function () { if (layer && st.open) setOpen(false, true); }
  });
})();
