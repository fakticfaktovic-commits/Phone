// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/faceId.js -- the Face ID confirmation shown in the Dynamic Island (the one iOS shows for Apple Pay, not the
// unlock one): the island swells into a rounded square, the Face ID frame and face are drawn, the frame closes into a green
// ring around a smiling face, the smile turns into a check mark, the square shrinks back to the island.
// run(done) calls done() the moment the check mark is complete, so the app opens while the island is still shrinking.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};
  var core = null, box = null, busy = false, timers = [];

  var SVG = '<svg viewBox="0 0 64 64" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="3">' +
    '<g class="fr"><path pathLength="1" d="M10 22v-6a6 6 0 0 1 6-6h6"/><path pathLength="1" d="M42 10h6a6 6 0 0 1 6 6v6"/><path pathLength="1" d="M54 42v6a6 6 0 0 1-6 6h-6"/><path pathLength="1" d="M22 54h-6a6 6 0 0 1-6-6v-6"/></g>' +
    '<circle class="ring" pathLength="1" cx="32" cy="32" r="22"/>' +
    '<g class="face"><path class="eye" pathLength="1" d="M24 25v5"/><path class="eye" pathLength="1" d="M40 25v5"/><path class="nose" pathLength="1" d="M32 25v9a2.2 2.2 0 0 1-2.2 2.2"/><path class="mouth" pathLength="1" d="M23.5 41c2.4 3.6 5.3 5.3 8.5 5.3s6.1-1.7 8.5-5.3"/></g>' +
    '<path class="chk" pathLength="1" d="M22 33.5l7.2 7.2L43 25.5"/></svg>';

  function at(ms, fn) { timers.push(setTimeout(fn, ms)); }

  function run(done) {
    if (!box || busy) { if (done) done(); return; }
    var phone = core.el('[data-bp="phone"]'), isl = core.el('[data-bp="island"]');
    if (!phone || !isl || phone.getAttribute('data-dark') === '1') { if (done) done(); return; }
    busy = true;
    // It keeps the island's width and only grows taller until it is a square: no swelling, one transform on the GPU.
    var w = isl.offsetWidth, h = isl.offsetHeight, top = isl.offsetTop, k = h / w;
    box.style.cssText = 'top:' + top + 'px;width:' + w + 'px;height:' + w + 'px;border-radius:' + Math.round(h / 2 / k) + 'px;transform:translateX(-50%) scaleY(' + k + ');';
    isl.style.visibility = 'hidden';   // the real island hides behind the square
    box.__isl = isl;
    box.className = 'bp-pfid bp-show';
    void box.offsetWidth;
    requestAnimationFrame(function () {
      box.classList.add('bp-on');
      box.style.transform = 'translateX(-50%) scaleY(1)';
      box.style.borderRadius = Math.round(w * 0.3) + 'px';
    });
    at(100, function () { box.classList.add('s1'); });
    at(420, function () { box.classList.add('s2'); });
    at(670, function () { box.classList.add('s3'); });
    at(910, function () { box.classList.add('s4'); if (done) done(); });
    at(1150, function () {
      box.classList.remove('bp-on');
      box.style.transform = 'translateX(-50%) scaleY(' + k + ')';
      box.style.borderRadius = Math.round(h / 2 / k) + 'px';
    });
    at(1500, function () { box.className = 'bp-pfid'; isl.style.visibility = ''; busy = false; });
  }

  function cancel() { timers.forEach(clearTimeout); timers = []; if (box) { box.className = 'bp-pfid'; if (box.__isl) box.__isl.style.visibility = ''; } busy = false; }

  window.BeamPhone.faceId = { run: run, cancel: cancel };

  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: function (c) {
      core = c;
      var phone = core.el('[data-bp="phone"]');
      if (!phone) return;
      box = document.createElement('div');
      box.className = 'bp-pfid';
      box.innerHTML = SVG;
      phone.appendChild(box);
    }
  });
})();
