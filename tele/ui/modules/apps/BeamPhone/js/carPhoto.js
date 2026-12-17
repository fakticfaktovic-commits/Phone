// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/carPhoto.js -- the picture of the car the player drives: the game's own preview image of its configuration.
// The place of that image differs between cars (stock ones, mods), so a few likely paths are tried until one loads.
// Used by the taxi app (profile) and by My Car (instead of the grey silhouette).
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};
  var cache = {}, core = null;

  function abs(p) { p = String(p || ''); return p ? (p.charAt(0) === '/' ? p : '/' + p) : ''; }
  function candidates(d) {
    var m = d.model, c = d.config, out = [];
    if (d.preview) out.push(abs(d.preview));
    if (m && c) { out.push('/vehicles/' + m + '/' + c + '.jpg', '/vehicles/' + m + '/' + c + '.png', '/vehicles/' + m + '/' + c + '_preview.jpg', '/vehicles/' + m + '/default_' + c + '.jpg'); }
    if (m) out.push('/vehicles/' + m + '/default.jpg', '/vehicles/' + m + '/' + m + '.jpg', '/vehicles/' + m + '/default.png');
    return out.filter(function (u, i) { return u && out.indexOf(u) === i; });
  }
  // cb(url) with the first image that loads, or cb('') when none does
  function resolve(d, cb) {
    if (!d || !d.model) { cb(''); return; }
    var key = d.model + '|' + (d.config || ''), list = candidates(d), i = 0;
    if (cache[key] !== undefined) { cb(cache[key]); return; }
    (function next() {
      if (i >= list.length) { cache[key] = ''; cb(''); return; }
      var url = list[i++], img = new Image(), done = false;
      function fin(ok) { if (done) return; done = true; clearTimeout(tm); if (ok) { cache[key] = url; cb(url); } else next(); }
      var tm = setTimeout(function () { fin(false); }, 1800);   // an image that never answers must not stall the rest
      img.onload = function () { fin(true); };
      img.onerror = function () { fin(false); };
      img.src = url;
    })();
  }

  var imgEl = null;
  function paint(url) {
    if (!imgEl) return;
    if (url) { imgEl.src = url; imgEl.classList.add('bp-car-real'); }
    else { imgEl.src = '/ui/modules/apps/BeamPhone/car/hero.png'; imgEl.classList.remove('bp-car-real'); }
  }
  function refresh() {
    var v = window.BeamPhone.world && window.BeamPhone.world.vehicle();
    if (v && v.ok) resolve(v, paint);
  }

  window.BeamPhone.carPhoto = { resolve: resolve, candidates: candidates };

  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: function (c) {
      core = c;
      imgEl = core.el('.bp-car-photo');
      if (window.BeamPhone.world) window.BeamPhone.world.subscribe(function (d) { if (d.type === 'veh') refresh(); });
    },
    onShow: function (name) {
      if (name === 'car' && window.BeamPhone.world) { window.BeamPhone.world.requestVehicle(); refresh(); }
    }
  });
})();
