// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/profile.js -- who the phone belongs to: name, region, phone number; and the money helpers every
// money app (Bank, Uber) shares. All of it lives in userdata.js, so it is the same on every map and survives restarts.
//
// Money is always kept as an integer count of 1/100 of the currency's main unit (cents), so sums never drift.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  // iso, names, dial code, currency, symbol, decimals shown, rate (1 USD in that currency, rough), symbol after the number,
  // phone mask: # = any digit, N = 2-9, anything else is copied.
  var REGIONS = [
    { iso: 'US', ru: 'США', en: 'United States', dial: '+1', cur: 'USD', sym: '$', dec: 2, rate: 1, mask: '(NNN) NNN-####' },
    { iso: 'CA', ru: 'Канада', en: 'Canada', dial: '+1', cur: 'CAD', sym: 'C$', dec: 2, rate: 1.36, mask: '(NNN) NNN-####' },
    { iso: 'GB', ru: 'Великобритания', en: 'United Kingdom', dial: '+44', cur: 'GBP', sym: '£', dec: 2, rate: 0.79, mask: '7### ######' },
    { iso: 'DE', ru: 'Германия', en: 'Germany', dial: '+49', cur: 'EUR', sym: '€', dec: 2, rate: 0.92, mask: '15## #######', after: true },
    { iso: 'FR', ru: 'Франция', en: 'France', dial: '+33', cur: 'EUR', sym: '€', dec: 2, rate: 0.92, mask: '6 ## ## ## ##', after: true },
    { iso: 'IT', ru: 'Италия', en: 'Italy', dial: '+39', cur: 'EUR', sym: '€', dec: 2, rate: 0.92, mask: '3## ### ####', after: true },
    { iso: 'ES', ru: 'Испания', en: 'Spain', dial: '+34', cur: 'EUR', sym: '€', dec: 2, rate: 0.92, mask: '6## ### ###', after: true },
    { iso: 'PL', ru: 'Польша', en: 'Poland', dial: '+48', cur: 'PLN', sym: 'zł', dec: 2, rate: 4.0, mask: 'N## ### ###', after: true },
    { iso: 'CZ', ru: 'Чехия', en: 'Czechia', dial: '+420', cur: 'CZK', sym: 'Kč', dec: 0, rate: 23, mask: 'N## ### ###', after: true },
    { iso: 'TR', ru: 'Турция', en: 'Türkiye', dial: '+90', cur: 'TRY', sym: '₺', dec: 0, rate: 33, mask: '(5##) ### ## ##', after: true },
    { iso: 'RU', ru: 'Россия', en: 'Russia', dial: '+7', cur: 'RUB', sym: '₽', dec: 0, rate: 90, mask: '(9##) ###-##-##', after: true },
    { iso: 'UA', ru: 'Украина', en: 'Ukraine', dial: '+380', cur: 'UAH', sym: '₴', dec: 0, rate: 40, mask: '(67) ###-##-##', after: true },
    { iso: 'KZ', ru: 'Казахстан', en: 'Kazakhstan', dial: '+7', cur: 'KZT', sym: '₸', dec: 0, rate: 470, mask: '(7##) ###-##-##', after: true },
    { iso: 'BR', ru: 'Бразилия', en: 'Brazil', dial: '+55', cur: 'BRL', sym: 'R$', dec: 2, rate: 5.2, mask: '(##) 9####-####' },
    { iso: 'MX', ru: 'Мексика', en: 'Mexico', dial: '+52', cur: 'MXN', sym: '$', dec: 2, rate: 18, mask: '## #### ####' },
    { iso: 'JP', ru: 'Япония', en: 'Japan', dial: '+81', cur: 'JPY', sym: '¥', dec: 0, rate: 150, mask: '90-####-####' },
    { iso: 'KR', ru: 'Южная Корея', en: 'South Korea', dial: '+82', cur: 'KRW', sym: '₩', dec: 0, rate: 1350, mask: '10-####-####' },
    { iso: 'CN', ru: 'Китай', en: 'China', dial: '+86', cur: 'CNY', sym: '¥', dec: 2, rate: 7.2, mask: '1## #### ####' },
    { iso: 'IN', ru: 'Индия', en: 'India', dial: '+91', cur: 'INR', sym: '₹', dec: 0, rate: 83, mask: '9#### #####' },
    { iso: 'AU', ru: 'Австралия', en: 'Australia', dial: '+61', cur: 'AUD', sym: 'A$', dec: 2, rate: 1.5, mask: '4## ### ###' }
  ];

  function ud() { return window.BeamPhone.userData; }
  var langFn = function () { return 'en'; };   // onboarding.js hands over the phone's own language
  var listeners = [], resetListeners = [];

  function regionByIso(iso) {
    for (var i = 0; i < REGIONS.length; i++) if (REGIONS[i].iso === iso) return REGIONS[i];
    return REGIONS[0];
  }

  function rnd(n) { return Math.floor(Math.random() * n); }

  // a phone number that follows the region's mask; the first digit of N positions is never 0 or 1
  function genNumber(iso) {
    var r = regionByIso(iso), out = '';
    for (var i = 0; i < r.mask.length; i++) {
      var ch = r.mask.charAt(i);
      if (ch === '#') out += String(rnd(10));
      else if (ch === 'N') out += String(2 + rnd(8));
      else out += ch;
    }
    return r.dial + ' ' + out;
  }

  function get() { return ud() ? ud().get('profile', null) : null; }
  function isDone() { var p = get(); return !!(p && p.done); }
  function region() { var p = get(); return regionByIso(p && p.region); }

  function save(p) {
    ud().set('profile', p);
    ud().flush();
    for (var i = 0; i < listeners.length; i++) { try { listeners[i](p); } catch (e) {} }
  }

  // ---------------------------------------------------------------- money
  function groupDigits(n) {
    var s = String(Math.abs(Math.round(n)));
    var out = '';
    for (var i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) out += '\u202f';
      out += s.charAt(i);
    }
    return out;
  }

  // minor units -> "$12.40" / "1 250 ₽"
  function fmt(minor, opts) {
    var r = (opts && opts.region) || region();
    var neg = minor < 0, v = Math.abs(minor) / 100, body;
    if (r.dec === 0) body = groupDigits(v);
    else {
      var whole = Math.floor(v + 1e-9), frac = Math.round((v - whole) * 100);
      if (frac >= 100) { whole += 1; frac = 0; }
      body = groupDigits(whole) + (langFn() === 'ru' ? ',' : '.') + (frac < 10 ? '0' : '') + frac;
    }
    var s = r.after ? body + '\u00a0' + r.sym : r.sym + body;
    if (opts && opts.sign) return (neg ? '\u2212' : '+') + s;
    return neg ? '\u2212' + s : s;
  }

  // a number the player typed in main units -> minor units (null when it is not a positive number)
  function parseUnits(str) {
    var s = String(str == null ? '' : str).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    var v = Math.round(parseFloat(s) * 100);
    return v > 0 && v < 1e12 ? v : null;
  }

  // round a price to something a real tariff would show: whole units for 0-decimal currencies, cents otherwise
  function roundPrice(minor) {
    var r = region();
    if (r.dec === 0) return Math.max(100, Math.round(minor / 100) * 100);
    return Math.max(1, Math.round(minor));
  }

  // USD-based amount -> this region's money (minor units)
  function fromUsd(usd) { return roundPrice(usd * region().rate * 100); }

  // ---------------------------------------------------------------- misc helpers shared by the money apps
  function fnv(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return ('00000000' + h.toString(16)).slice(-8);
  }
  function hashPin(pin, salt) { return fnv('bp1|' + salt + '|' + pin) + fnv(pin + '|' + salt + '|bp2'); }

  var TRANSLIT = { 'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'e', 'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sch', 'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya', 'і': 'i', 'ї': 'yi', 'є': 'ye', 'ґ': 'g' };
  function latin(name) {
    var out = '';
    String(name || '').toLowerCase().split('').forEach(function (ch) {
      if (TRANSLIT.hasOwnProperty(ch)) out += TRANSLIT[ch]; else if (/[a-z \-]/.test(ch)) out += ch;
    });
    out = out.replace(/\s+/g, ' ').trim();
    return (out || 'beam user').toUpperCase();
  }

  function luhnDigit(partial) {
    var sum = 0, alt = true;
    for (var i = partial.length - 1; i >= 0; i--) {
      var d = +partial.charAt(i);
      if (alt) { d *= 2; if (d > 9) d -= 9; }
      sum += d; alt = !alt;
    }
    return String((10 - (sum % 10)) % 10);
  }
  function genCardNumber() {
    var s = '4';
    for (var i = 0; i < 14; i++) s += String(rnd(10));
    return s + luhnDigit(s);
  }
  function fmtCard(n) { return String(n).replace(/(\d{4})(?=\d)/g, '$1 '); }


  // A horizontal list the player can drag with the mouse (the game's browser does not scroll sideways on drag by itself),
  // also with the wheel. opts.snap() returns the width of one page; the list settles on a whole page after the drag.
  var drag = null, dragReady = false;
  function dragScroll(el, opts) {
    if (!el || el.__bpDrag) return;
    el.__bpDrag = true;
    if (!dragReady) {
      dragReady = true;
      window.addEventListener('mousemove', function (e) {
        if (!drag) return;
        var dx = (e.clientX - drag.x) / drag.scale;
        if (Math.abs(dx) > 4) drag.moved = true;
        if (drag.moved) { drag.el.scrollLeft = drag.left - dx; e.preventDefault(); }
      }, true);
      window.addEventListener('mouseup', function () {
        if (!drag) return;
        var d = drag; drag = null;
        d.el.classList.remove('bp-dragging');
        if (d.moved && d.snap) {
          var w = d.snap(), i = Math.round(d.el.scrollLeft / w);
          try { d.el.scrollTo({ left: i * w, behavior: 'smooth' }); } catch (err) { d.el.scrollLeft = i * w; }
        }
        setTimeout(function () { d.el.style.scrollSnapType = ''; }, d.snap ? 360 : 0);
        d.el.__bpMoved = d.moved;
        setTimeout(function () { d.el.__bpMoved = false; }, 0);
      }, true);
    }
    el.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      var r = el.getBoundingClientRect();
      drag = { el: el, x: e.clientX, left: el.scrollLeft, moved: false, scale: (r.width / el.offsetWidth) || 1, snap: opts && opts.snap };
      el.style.scrollSnapType = 'none';
      el.classList.add('bp-dragging');
    });
    el.addEventListener('click', function (e) { if (el.__bpMoved) { e.stopPropagation(); e.preventDefault(); } }, true);
    el.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { el.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
  }

  function uid(p) { return (p || 'x') + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); }

  // wipe everything the player created through the setup: name, number, bank, taxi. Apps listen with onReset.
  function reset() {
    var keys = ['profile', 'bank', 'uber', 'tax', 'fines', 'garage'];
    for (var i = 0; i < resetListeners.length; i++) { try { resetListeners[i](); } catch (e) {} }
    keys.forEach(function (k) { ud().set(k, undefined); });
    ud().flush();
    for (var j = 0; j < listeners.length; j++) { try { listeners[j](null); } catch (e) {} }
  }

  window.BeamPhone.profile = {
    regions: REGIONS,
    regionByIso: regionByIso,
    genNumber: genNumber,
    get: get, isDone: isDone, region: region, save: save,
    fmt: fmt, parseUnits: parseUnits, roundPrice: roundPrice, fromUsd: fromUsd,
    hashPin: hashPin, latin: latin, genCardNumber: genCardNumber, fmtCard: fmtCard, uid: uid,
    onChange: function (fn) { listeners.push(fn); },
    onReset: function (fn) { resetListeners.push(fn); },
    reset: reset,
    dragScroll: dragScroll,
    setLangFn: function (fn) { langFn = fn; },
    lang: function () { return langFn(); }
  };
})();
