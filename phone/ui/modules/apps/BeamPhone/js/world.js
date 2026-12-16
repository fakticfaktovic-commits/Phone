// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/world.js -- what the money apps share about the world around the car:
//   * notify(): a banner from an app, built exactly like the ones the car app sends when the engine starts
//   * the car the player drives, and the taxi class that follows from it
//   * taxes on taxi income and speed-camera fines (both are paid in the Bank)
//   * a small hub that hands the events of lua/ge/extensions/beamphone/world.lua to whoever listens
// Saved through userdata.js, so everything is the same on every map.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var DAY = 86400000;
  var subs = [];
  var state = { veh: null, vehAt: 0 };

  function ud() { return window.BeamPhone.userData; }
  function P() { return window.BeamPhone.profile; }
  function B() { return window.BeamPhone.bank; }
  function ru() { return P().lang() === 'ru'; }

  // ---------------------------------------------------------------- notifications
  var GRAD = { uber: 'bp-grad-uber', bank: 'bp-grad-bank' };
  function notify(app, title, body) {
    var n = window.BeamPhone.notifications;
    if (!n || !n.push) return;
    var ic = document.querySelector('[data-bp="view-home"] [data-icon-key="' + app + '"]');
    var icon = ic ? ic.outerHTML : '<span class="bp-icon ' + (GRAD[app] || 'bp-grad-red') + '"></span>';
    n.push({ app: app, iconHtml: icon, title: title, body: body });
  }

  // ---------------------------------------------------------------- the car and its taxi class
  var CLASSES = [
    { k: 'economy', n: 1, ru: 'Эконом', en: 'Economy', mult: 1.0, c: '#8e8e93' },
    { k: 'comfort', n: 2, ru: 'Комфорт', en: 'Comfort', mult: 1.4, c: '#30d158' },
    { k: 'business', n: 3, ru: 'Бизнес', en: 'Business', mult: 2.2, c: '#0a84ff' },
    { k: 'premium', n: 4, ru: 'Премиум', en: 'Premium', mult: 3.2, c: '#bf5af2' },
    { k: 'xl', n: 5, ru: 'Минивэн XL', en: 'XL', mult: 1.9, c: '#ff9f0a' }
  ];
  function classByKey(k) { for (var i = 0; i < CLASSES.length; i++) if (CLASSES[i].k === k) return CLASSES[i]; return CLASSES[1]; }

  var NOT_TAXI = /\b(trailer|prop|traffic|tractor|dump\w*|semi|lawn\w*|mower|forklift|plane|boat|rail|cart|buggy|atv|moped|bike|quad|unicycle|crawler|loader|excavator|jet|heli\w*|aircraft|airplane)\b/i;

  // d: the 'veh' answer of the world extension. Returns { ok, cls, ev, name, unknown } or { ok:false, reason }
  function classify(d) {
    if (!d || !d.ok) return { ok: false, reason: 'novehicle' };
    var text = [d.vtype, d.body, d.model, d.name].join(' ');
    // aircraft carry their own type and a jet fuel (JP-8); a road car runs on petrol, diesel or electricity
    var air = /летательн|aircraft|\bjp-?\d|kerosene|avgas|\bjet\b/i.test([d.vtype, d.fuel, d.name].join(' '));
    var fuelBad = d.fuel && !/gas|petrol|diesel|electric|hybrid|lpg|cng|бенз|дизел|электр/i.test(d.fuel);
    if (air || fuelBad || NOT_TAXI.test(text)) return { ok: false, reason: 'unfit', name: ((d.brand || '') + ' ' + (d.name || '')).trim() };
    var val = +d.value || 0, key;
    var big = /\b(van|minivan|bus|mpv|people)\b/i.test(text) || ((+d.weight || 0) > 2400 && /\bsuv\b/i.test(text));
    if (big) key = 'xl';
    else if (!val) key = 'comfort';
    else if (val < 16000) key = 'economy';
    else if (val < 36000) key = 'comfort';
    else if (val < 75000) key = 'business';
    else key = 'premium';
    var ev = /electric|ev\b/i.test(d.fuel || '') || /electric/i.test(d.name || '');
    return { ok: true, cls: classByKey(key), ev: ev, unknown: !val && !big, name: ((d.brand || '') + ' ' + (d.name || '')).trim(), value: val, preview: d.preview || '', model: d.model || '', config: d.config || '' };
  }

  function requestVehicle() {
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.world) window.BeamPhone.bridge.world('vehicleInfo');
  }

  // ---------------------------------------------------------------- taxes (a share of every taxi payout, paid in the Bank)
  var TAX = { RU: 6, US: 15, CA: 15, GB: 20, DE: 19, FR: 22, IT: 23, ES: 21, PL: 12, CZ: 15, TR: 20, UA: 5, KZ: 4, BR: 6, MX: 10, JP: 10, KR: 10, CN: 3, IN: 10, AU: 15 };
  function taxRate() { var p = P().get(); return TAX[(p && p.region) || 'US'] || 15; }
  function tax() {
    var t = ud().get('tax', null);
    if (!t) { t = { due: 0, accrued: 0, paid: 0, since: 0, notifiedAt: 0, penalized: false, hist: [] }; ud().set('tax', t); }
    return t;
  }
  function taxDueAt(t) { return t.since ? t.since + 5 * DAY : 0; }

  function accrueTax(income) {
    if (!(income > 0) || !P().isDone()) return;
    var t = tax(), add = Math.round(income * taxRate() / 100);
    if (add <= 0) return;
    t.due += add; t.accrued += add;
    if (!t.since) t.since = Date.now();
    ud().touch('tax'); ud().flush();
    checkTax();
  }

  function checkTax() {
    if (!P().isDone()) return;
    var t = tax(), now = Date.now();
    if (t.due <= 0) return;
    if (!t.penalized && now > taxDueAt(t)) {
      t.penalized = true;
      var pen = Math.round(t.due * 0.1);
      t.due += pen;
      ud().touch('tax'); ud().flush();
      notify('bank', ru() ? 'Налоговая' : 'Tax Office', (ru() ? 'Налог просрочен, добавлена пеня ' : 'Tax is overdue, a penalty was added: ') + P().fmt(pen) + (ru() ? '. К оплате: ' : '. Due: ') + P().fmt(t.due));
      return;
    }
    if (t.due >= P().fromUsd(10) && now - t.notifiedAt > 6 * 3600000) {
      t.notifiedAt = now; ud().touch('tax'); ud().flush();
      notify('bank', ru() ? 'Налоговая' : 'Tax Office', (ru() ? 'Налог с заработка к оплате: ' : 'Tax on your earnings is due: ') + P().fmt(t.due) + (ru() ? '. Оплатите в приложении «Банк».' : '. Pay it in the Bank app.'));
    }
  }

  // pays everything due; returns true when paid
  function payTax() {
    var t = tax(), b = B();
    if (!b || !b.isRegistered() || t.due <= 0) return false;
    var took = b.debit(t.due, 'tax', ru() ? 'Налог с заработка' : 'Income tax', false);
    if (!took) return false;
    t.paid += took; t.hist.unshift({ ts: Date.now(), amt: took }); if (t.hist.length > 30) t.hist.length = 30;
    t.due = 0; t.since = 0; t.penalized = false; t.notifiedAt = 0;
    ud().touch('tax'); ud().flush();
    return true;
  }

  // ---------------------------------------------------------------- fines from speed cameras
  function fines() {
    var f = ud().get('fines', null);
    if (!f) { f = []; ud().set('fines', f); }
    return f;
  }
  // Russian speeding fines (KoAP 12.9) are the scale; every other currency gets the same amounts converted at its rate,
  // so a fine is never "a lot of dollars". Up to 20 km/h over the limit nothing is fined.
  function fineBase(over) {
    var rub = over < 20 ? 0 : (over < 40 ? 750 : (over < 50 ? 1500 : (over < 60 ? 2250 : (over < 70 ? 3000 : (over < 80 ? 3750 : 7500)))));
    return rub ? P().fromUsd(rub / 90) : 0;
  }
  // what the fine costs right now: half price in the first 48 hours, double after 5 days
  function fineNow(f) {
    if (f.paidAt) return 0;
    var age = Date.now() - f.ts;
    if (age < 2 * DAY) return Math.round(f.amount / 2);
    if (age < 5 * DAY) return f.amount;
    return f.amount * 2;
  }
  function unpaidFines() { return fines().filter(function (f) { return !f.paidAt; }); }

  // the cameras can be switched off: no fines come, and the camera signs disappear from the roads
  function camsOn() { return !ud().get('camsOff', false); }
  function applyCams() {
    var br = window.BeamPhone.bridge;
    if (!br || !br.world) return;
    br.world('setFines', camsOn() ? 1 : 0);
    br.world('setCamDraw', camsOn() ? 1 : 0);
  }
  function setCams(on) { ud().set('camsOff', !on); ud().flush(); applyCams(); }

  function addFine(d) {
    if (!P().isDone() || !camsOn()) return;
    var over = (+d.speed || 0) - (+d.limit || 0);
    if (!fineBase(over)) return;
    var f = { id: P().uid('f'), ts: Date.now(), kind: 'speed', speed: +d.speed || 0, limit: +d.limit || 0, amount: fineBase(over), paidAt: 0, place: String(Math.round(d.x || 0)) + ':' + String(Math.round(d.y || 0)) };
    var list = fines(); list.unshift(f); if (list.length > 80) list.length = 80;
    ud().touch('fines'); ud().flush();
    var half = P().fmt(Math.round(f.amount / 2));
    notify('bank', ru() ? 'Штраф ГИБДД' : 'Traffic Fine',
      ru() ? ('Камера зафиксировала ' + f.speed + ' км/ч при ограничении ' + f.limit + '. Штраф ' + P().fmt(f.amount) + ', со скидкой 50% (' + half + ') при оплате в течение 48 ч.')
           : ('A camera caught you at ' + f.speed + ' km/h in a ' + f.limit + ' zone. Fine ' + P().fmt(f.amount) + ', or ' + half + ' if paid within 48 h.'));
  }

  function payFine(id) {
    var b = B(), list = fines();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id && !list[i].paidAt) {
        var due = fineNow(list[i]);
        if (!b || !b.isRegistered()) return false;
        var took = b.debit(due, 'fine', ru() ? 'Штраф за превышение скорости' : 'Speeding fine', false);
        if (!took) return false;
        list[i].paidAt = Date.now(); list[i].paid = took;
        ud().touch('fines'); ud().flush();
        return true;
      }
    }
    return false;
  }

  // ---------------------------------------------------------------- events from the Lua side
  function onEvent(d) {
    if (!d) return;
    if (d.type === 'fine') addFine(d);
    else if (d.type === 'veh') { state.veh = d; state.vehAt = Date.now(); }
    for (var i = 0; i < subs.length; i++) { try { subs[i](d); } catch (e) { console.error('[BeamPhone] world listener', e); } }
  }

  window.BeamPhone.world = {
    onEvent: onEvent,
    subscribe: function (fn) { subs.push(fn); },
    notify: notify,
    classes: CLASSES, classByKey: classByKey, classify: classify,
    requestVehicle: requestVehicle,
    vehicle: function () { return state.veh; },
    taxRate: taxRate, tax: tax, taxDueAt: taxDueAt, accrueTax: accrueTax, checkTax: checkTax, payTax: payTax,
    camsOn: camsOn, setCams: setCams, restoreFines: applyCams,
    fines: fines, fineNow: fineNow, unpaidFines: unpaidFines, payFine: payFine
  };

  // overdue checks run quietly in the background
  setInterval(function () { try { checkTax(); } catch (e) {} }, 60000);
  P().onReset(function () { state.veh = null; });
  // push the saved choice to the game once the saved data is there
  var camTries = 0, camTimer = setInterval(function () {
    camTries++;
    if (window.BeamPhone.userDataLoaded || camTries > 12) { clearInterval(camTimer); try { applyCams(); } catch (e) {} }
  }, 500);
})();
