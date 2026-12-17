// BeamPhone :: js/hardware.js -- the phone's side buttons and everything they do.
//   * Power (right side): turns the screen off (plain black, the phone stays where it is) and on again.
//   * Volume + / - (left side): change the phone's volume in 1/16 steps with the iOS volume bar on the left edge;
//     hold a button to keep going. The Control Center slider and the music players follow.
//   * First start only: the phone shows a dark screen, an arrow to the power button and a note that F3 takes the
//     phone out of / puts it back in the pocket. It is shown once ever (userdata.js remembers it).
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var core = null, phone = null, scaler = null, offLayer = null, volLayer = null;
  var hw = { off: false, intro: false };
  var st = { wired: false, introGo: false, volTimer: 0, hold: 0, holdIv: 0, hudDrag: false, darkT: 0, bumpT: 0 };
  var STEPS = 16;

  var I18N = {
    hwPre: { ru: 'Нажмите', en: 'Press' },
    hwPost: { ru: 'чтобы достать телефон из кармана или убрать его обратно', en: 'to take your phone out of your pocket or put it away' }
  };

  var SPK = {
    off: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z" fill="currentColor"/><path d="M16 9.500l5 5M21 9.500l-5 5" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/></svg>',
    low: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/></svg>',
    high: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z" fill="currentColor"/><path d="M15.500 8.500a5 5 0 0 1 0 7M18.500 5.500a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/></svg>'
  };
  var ARROW = '<svg viewBox="0 0 28 20"><path d="M2 10h20M15 3l8 7-8 7" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function ud() { return window.BeamPhone.userData; }
  function introDone() { try { return !!ud().get('introDone', false); } catch (e) { return false; } }
  function t(k) { return core ? core.t(k) : k; }

  // ------------------------------------------------------------------ screen on / off
  function apply() {
    if (!phone) return;
    phone.setAttribute('data-screen', hw.off ? 'off' : 'on');
    clearTimeout(st.darkT);
    if (hw.off) st.darkT = setTimeout(function () { if (hw.off && phone) phone.setAttribute('data-dark', '1'); }, 320);
    else phone.removeAttribute('data-dark');
    if (offLayer) offLayer.classList.toggle('bp-intro', hw.intro);
    var pw = scaler && scaler.querySelector('.bp-hw-power');
    if (pw) pw.classList.toggle('bp-hint', hw.intro && hw.off);
  }

  function sleep() {
    if (hw.off) return;
    if (window.BeamPhone.controlCenter && window.BeamPhone.controlCenter.close) window.BeamPhone.controlCenter.close();
    if (core.relock) core.relock();                 // the phone wakes to the lock screen, like a real one
    hw.off = true;
    apply();
  }

  // silent = no Face ID scan (the phone woke up by itself: an alarm, a crash)
  function wake(silent) {
    if (!hw.off) return;
    hw.off = false;
    if (hw.intro) endIntro();
    apply();
    if (!silent && window.BeamPhone.island && window.BeamPhone.island.faceId) window.BeamPhone.island.faceId();
  }

  function power() { if (hw.off) wake(false); else sleep(); }

  // called by ui.js when F3 takes the phone out / puts it away
  function onOpen() { hw.off = false; apply(); }
  function onClose() { if (hw.intro) endIntro(); hw.off = false; apply(); }

  // ------------------------------------------------------------------ first-start hint
  function endIntro() {
    hw.intro = false;
    try { ud().set('introDone', true); } catch (e) {}
    apply();
  }
  function startIntro() {
    if (hw.intro || introDone()) return;
    core.wake();                                    // the hint needs the phone on screen
    hw.intro = true;
    hw.off = true;
    apply();
  }

  // ------------------------------------------------------------------ volume
  function curVol() { var s = core.mediaState(); return (s && typeof s.volume === 'number') ? s.volume : 1; }

  function applyVolume(f) {
    var Y = window.BeamPhone.yandexMusic, P = window.BeamPhone.audioPlayer;
    var pcActive = Y && Y.getState && Y.getState().connected && !(P && P.getState().isPlaying);
    if (pcActive && Y.setVolume) Y.setVolume(f); else if (P) P.setVolume(f);
  }

  function showHud(f) {
    if (!volLayer) return;
    var hud = volLayer.querySelector('.bp-vol-hud'), fill = volLayer.querySelector('.bp-vol-fill'), ico = volLayer.querySelector('.bp-vol-ico');
    fill.style.height = Math.round(f * 100) + '%';
    var k = f <= 0.001 ? 'off' : (f < 0.5 ? 'low' : 'high');
    if (ico.getAttribute('data-k') !== k) { ico.innerHTML = SPK[k]; ico.setAttribute('data-k', k); }
    hud.classList.add('bp-show', 'bp-bump');
    clearTimeout(st.bumpT); st.bumpT = setTimeout(function () { hud.classList.remove('bp-bump'); }, 140);
    scheduleHide();
  }
  function scheduleHide() {
    clearTimeout(st.volTimer);
    st.volTimer = setTimeout(function () {
      if (st.hudDrag) return;                           // keep it while a finger (the mouse) is on it
      var hud = volLayer && volLayer.querySelector('.bp-vol-hud'); if (hud) hud.classList.remove('bp-show');
    }, 1600);
  }

  // noHud: the caller (a slider) shows the value itself
  function setVolume(f, noHud) {
    f = Math.max(0, Math.min(1, f));
    applyVolume(f);
    if (!noHud) showHud(f);
  }

  function nudge(dir) {
    var v = Math.round(curVol() * STEPS) / STEPS;
    setVolume(v + dir / STEPS, false);
  }

  function stopHold() {
    clearTimeout(st.hold); clearInterval(st.holdIv); st.hold = 0; st.holdIv = 0;
    if (scaler) Array.prototype.forEach.call(scaler.querySelectorAll('.bp-hw-btn.bp-press'), function (b) { b.classList.remove('bp-press'); });
  }

  // ------------------------------------------------------------------ markup
  function buildButtons() {
    var old = scaler.querySelector('.bp-hw'); if (old) old.parentNode.removeChild(old);
    var hwEl = document.createElement('div');
    hwEl.className = 'bp-hw'; hwEl.setAttribute('data-bp', 'hw');
    hwEl.innerHTML =
      '<i class="bp-hw-btn bp-hw-mute"></i>' +
      '<button class="bp-hw-btn bp-hw-up" data-hw="up" type="button" tabindex="-1" aria-label="Volume up"></button>' +
      '<button class="bp-hw-btn bp-hw-down" data-hw="down" type="button" tabindex="-1" aria-label="Volume down"></button>' +
      '<button class="bp-hw-btn bp-hw-power" data-hw="power" type="button" tabindex="-1" aria-label="Power"></button>';
    scaler.insertBefore(hwEl, scaler.firstChild);

    hwEl.addEventListener('mousedown', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-hw]') : null;
      if (!b || ev.button !== 0) return;
      ev.preventDefault();
      stopHold();
      b.classList.add('bp-press');
      var kind = b.getAttribute('data-hw');
      if (kind === 'power') { power(); return; }
      var dir = kind === 'up' ? 1 : -1;
      nudge(dir);
      st.hold = setTimeout(function () { st.holdIv = setInterval(function () { nudge(dir); }, 90); }, 380);
    });
  }

  function buildLayers() {
    offLayer = core.addLayer('off',
      '<div class="bp-off-hint">' +
      '  <div class="bp-off-text"><span data-i18n="hwPre">Press</span> <b class="bp-off-key">F3</b> <span data-i18n="hwPost"></span></div>' +
      '  <div class="bp-off-arrow">' + ARROW + '</div>' +
      '</div>');
    offLayer.addEventListener('mousedown', function (ev) { ev.preventDefault(); wake(false); });   // tap the dark screen to wake it
    volLayer = core.addLayer('vol',
      '<div class="bp-vol-hud"><div class="bp-vol-track"><i class="bp-vol-fill"></i></div><span class="bp-vol-ico"></span></div>');
    // The bar can be grabbed and dragged right on the screen, like on an iPhone
    var track = volLayer.querySelector('.bp-vol-track'), hudEl = volLayer.querySelector('.bp-vol-hud');
    function fromY(ev) {
      var r = track.getBoundingClientRect();
      if (!r.height) return;
      setVolume(1 - (ev.clientY - r.top) / r.height, false);
    }
    core.drag(track, {
      down: function (ev) { st.hudDrag = true; hudEl.classList.add('bp-grab'); clearTimeout(st.volTimer); fromY(ev); },
      move: function (ev) { if (st.hudDrag) fromY(ev); },
      up: function () { st.hudDrag = false; hudEl.classList.remove('bp-grab'); scheduleHide(); }
    });
  }

  function mount(c) {
    core = c;
    core.addI18n(I18N);
    phone = core.el('[data-bp="phone"]');
    scaler = core.el('[data-bp="scaler"]');
    if (!phone || !scaler) return;
    buildButtons();
    buildLayers();
    core.translate(offLayer);
    apply();
    if (!st.wired) {
      st.wired = true;
      document.addEventListener('mouseup', stopHold, true);
      window.addEventListener('blur', stopHold);
      // The saved file may arrive a moment after the page starts: wait for it before deciding to show the hint.
      ud().onChange(function (k) {
        if (k !== '*' || !introDone()) return;
        st.introGo = true;
        if (hw.intro) { hw.intro = false; wake(true); }
      });
      if (!introDone()) setTimeout(function () { if (!st.introGo) { st.introGo = true; startIntro(); } }, 1100);
    }
  }

  window.BeamPhone.hardware = {
    setVolume: setVolume, wake: wake, sleep: sleep, onOpen: onOpen, onClose: onClose,
    isOff: function () { return hw.off; }
  };
  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({ mount: mount });
})();
