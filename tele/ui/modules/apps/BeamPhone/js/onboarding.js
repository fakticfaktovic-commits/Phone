// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/onboarding.js -- the first-launch setup (name, region, a generated phone number) and, in Settings,
// the "My profile" block with the full reset. The setup is a layer above the lock screen; it is shown until the
// profile is done, on every map, and again after a reset.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var core = null, layer = null;
  var st = { step: 0, name: '', iso: 'US', phone: '' };
  var waited = false;

  var I18N = {
    suWelcome: { ru: 'Добро пожаловать', en: 'Welcome' },
    suWelcomeSub: { ru: 'Давайте настроим ваш BeamPhone: имя, регион и номер телефона.', en: 'Let’s set up your BeamPhone: a name, a region and a phone number.' },
    suStart: { ru: 'Начать', en: 'Get Started' },
    suNameT: { ru: 'Как вас зовут?', en: 'What’s your name?' },
    suNameSub: { ru: 'Имя увидят в банке и в Uber.', en: 'It will show in the Bank and in Uber.' },
    suNamePh: { ru: 'Имя', en: 'Name' },
    suContinue: { ru: 'Продолжить', en: 'Continue' },
    suRegionT: { ru: 'Ваш регион', en: 'Your region' },
    suRegionSub: { ru: 'От него зависят формат номера и валюта.', en: 'It sets the number format and the currency.' },
    suPhoneT: { ru: 'Ваш номер', en: 'Your number' },
    suPhoneSub: { ru: 'Номер создан для региона «{r}». Можно выбрать другой.', en: 'A number for {r}. You can pick another one.' },
    suAnother: { ru: 'Другой номер', en: 'Another number' },
    suDoneT: { ru: 'Всё готово, {n}', en: 'All set, {n}' },
    suDoneSub: { ru: 'Теперь можно открыть Банк и выйти на линию в Uber.', en: 'Now you can open the Bank and go online in Uber.' },
    suOpen: { ru: 'Открыть телефон', en: 'Open Phone' },
    suBack: { ru: 'Назад', en: 'Back' },
    suName: { ru: 'Имя', en: 'Name' },
    suNumber: { ru: 'Номер', en: 'Number' },
    suRegion: { ru: 'Регион', en: 'Region' },
    suCurrency: { ru: 'Валюта', en: 'Currency' },
    prTitle: { ru: 'Мой профиль', en: 'My Profile' },
    prNumber: { ru: 'Номер', en: 'Number' },
    prRegion: { ru: 'Регион', en: 'Region' },
    prReset: { ru: 'Сбросить профиль', en: 'Reset Profile' },
    prResetHint: { ru: 'Стирает имя, номер, банк и Uber. Телефон снова попросит настройку.', en: 'Erases the name, number, Bank and Uber. The phone will ask for setup again.' },
    rsTitle: { ru: 'Сбросить всё до нуля?', en: 'Reset everything?' },
    rsText: { ru: 'Имя, номер, карта, баланс, история и заказы Uber будут удалены без возможности вернуть. Заметки и настройки останутся.', en: 'Name, number, card, balance, history and Uber trips will be erased for good. Notes and settings stay.' },
    rsTypeWord: { ru: 'Введите слово СБРОС для подтверждения', en: 'Type RESET to confirm' },
    rsWord: { ru: 'СБРОС', en: 'RESET' },
    rsPinText: { ru: 'Введите PIN-код банка для подтверждения', en: 'Enter your Bank PIN to confirm' },
    rsPinWrong: { ru: 'Неверный PIN', en: 'Wrong PIN' },
    rsCancel: { ru: 'Отмена', en: 'Cancel' },
    rsGo: { ru: 'Сбросить', en: 'Reset' },
    rsNext: { ru: 'Продолжить', en: 'Continue' }
  };

  var ICON = {
    back: '<svg viewBox="0 0 28 28"><path d="M17 6l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    dice: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4.5" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="9" cy="9" r="1.4" fill="currentColor"/><circle cx="15" cy="15" r="1.4" fill="currentColor"/><circle cx="15" cy="9" r="1.4" fill="currentColor"/><circle cx="9" cy="15" r="1.4" fill="currentColor"/></svg>',
    wave: '<svg viewBox="0 0 64 64"><defs><linearGradient id="bpsu" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5ac8fa"/><stop offset="1" stop-color="#af52de"/></linearGradient></defs><circle cx="32" cy="32" r="30" fill="url(#bpsu)"/><path d="M32 17v15l9 6" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity="0"/><path d="M19 33c4-9 9-9 13 0s9 9 13 0" fill="none" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/></svg>'
  };

  function t(k) { return core ? core.t(k) : k; }
  function ud() { return window.BeamPhone.userData; }
  function P() { return window.BeamPhone.profile; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(sel) { return layer ? layer.querySelector(sel) : null; }
  function lang() { return (core && core.lang && core.lang()) || 'en'; }
  function regionName(r) { return lang() === 'ru' ? r.ru : r.en; }

  // ---------------------------------------------------------------- markup
  function html() {
    var rows = P().regions.map(function (r) {
      return '<button class="bp-su-reg" type="button" data-iso="' + r.iso + '">' +
        '<span class="bp-su-badge">' + r.iso + '</span>' +
        '<span class="bp-su-regn" data-rn="' + r.iso + '"></span>' +
        '<span class="bp-su-regc">' + esc(r.dial) + ' · ' + esc(r.cur) + '</span>' +
        '<span class="bp-su-tick">' + ICON.check + '</span></button>';
    }).join('');
    return '' +
      '<div class="bp-su-steps" data-bp="su-steps">' +
      // 0 welcome
      '<section class="bp-su-step" data-step="0">' +
      '  <div class="bp-su-mid"><div class="bp-su-hero">' + ICON.wave + '</div>' +
      '  <h1 data-i18n="suWelcome"></h1><p data-i18n="suWelcomeSub"></p></div>' +
      '  <div class="bp-su-foot"><button class="bp-su-btn" type="button" data-bp="su-next" data-i18n="suStart"></button></div>' +
      '</section>' +
      // 1 name
      '<section class="bp-su-step" data-step="1">' +
      '  <button class="bp-su-back" type="button" data-bp="su-prev">' + ICON.back + '</button>' +
      '  <h2 data-i18n="suNameT"></h2><p data-i18n="suNameSub"></p>' +
      '  <input class="bp-su-input" data-bp="su-name" type="text" maxlength="24" spellcheck="false" autocomplete="off" />' +
      '  <div class="bp-su-foot"><button class="bp-su-btn" type="button" data-bp="su-next" data-i18n="suContinue"></button></div>' +
      '</section>' +
      // 2 region
      '<section class="bp-su-step" data-step="2">' +
      '  <button class="bp-su-back" type="button" data-bp="su-prev">' + ICON.back + '</button>' +
      '  <h2 data-i18n="suRegionT"></h2><p data-i18n="suRegionSub"></p>' +
      '  <div class="bp-su-list" data-bp="su-regions">' + rows + '</div>' +
      '  <div class="bp-su-foot"><button class="bp-su-btn" type="button" data-bp="su-next" data-i18n="suContinue"></button></div>' +
      '</section>' +
      // 3 phone number
      '<section class="bp-su-step" data-step="3">' +
      '  <button class="bp-su-back" type="button" data-bp="su-prev">' + ICON.back + '</button>' +
      '  <h2 data-i18n="suPhoneT"></h2><p data-bp="su-phone-sub"></p>' +
      '  <div class="bp-su-number" data-bp="su-number"></div>' +
      '  <button class="bp-su-ghost" type="button" data-bp="su-dice">' + ICON.dice + '<span data-i18n="suAnother"></span></button>' +
      '  <div class="bp-su-foot"><button class="bp-su-btn" type="button" data-bp="su-next" data-i18n="suContinue"></button></div>' +
      '</section>' +
      // 4 done
      '<section class="bp-su-step" data-step="4">' +
      '  <div class="bp-su-mid"><div class="bp-su-hero bp-su-ok">' + ICON.check + '</div>' +
      '  <h2 data-bp="su-done-t"></h2><p data-i18n="suDoneSub"></p>' +
      '  <div class="bp-su-card" data-bp="su-card"></div></div>' +
      '  <div class="bp-su-foot"><button class="bp-su-btn" type="button" data-bp="su-finish" data-i18n="suOpen"></button></div>' +
      '</section>' +
      '</div>' +
      '<div class="bp-su-dots" data-bp="su-dots"><i></i><i></i><i></i><i></i><i></i></div>';
  }

  // ---------------------------------------------------------------- flow
  function render() {
    if (!layer) return;
    var steps = layer.querySelectorAll('.bp-su-step');
    Array.prototype.forEach.call(steps, function (s) {
      var n = +s.getAttribute('data-step');
      s.classList.toggle('bp-su-cur', n === st.step);
      s.classList.toggle('bp-su-past', n < st.step);
    });
    Array.prototype.forEach.call(layer.querySelectorAll('[data-bp="su-dots"] i'), function (d, i) { d.classList.toggle('bp-on', i === st.step); });
    var rn = layer.querySelectorAll('[data-rn]');
    Array.prototype.forEach.call(rn, function (n) { n.textContent = regionName(P().regionByIso(n.getAttribute('data-rn'))); });
    Array.prototype.forEach.call(layer.querySelectorAll('.bp-su-reg'), function (b) { b.classList.toggle('bp-on', b.getAttribute('data-iso') === st.iso); });
    var nextName = $('[data-step="1"] [data-bp="su-next"]');
    if (nextName) nextName.disabled = !st.name.trim();
    var r = P().regionByIso(st.iso);
    var sub = $('[data-bp="su-phone-sub"]');
    if (sub) sub.textContent = t('suPhoneSub').replace('{r}', regionName(r));
    var num = $('[data-bp="su-number"]');
    if (num) num.textContent = st.phone;
    var dt = $('[data-bp="su-done-t"]');
    if (dt) dt.textContent = t('suDoneT').replace('{n}', st.name.trim());
    var card = $('[data-bp="su-card"]');
    if (card && st.step === 4) {
      card.innerHTML = row(t('suName'), st.name.trim()) + row(t('suNumber'), st.phone) + row(t('suRegion'), regionName(r)) + row(t('suCurrency'), r.cur + ' (' + r.sym + ')');
    }
  }
  function row(a, b) { return '<div class="bp-su-row"><span>' + esc(a) + '</span><b>' + esc(b) + '</b></div>'; }

  function go(step) {
    st.step = Math.max(0, Math.min(4, step));
    if (st.step === 3 && !st.phone) st.phone = P().genNumber(st.iso);
    render();
    if (st.step === 1) { var inp = $('[data-bp="su-name"]'); if (inp) setTimeout(function () { try { inp.focus(); } catch (e) {} }, 340); }
  }

  function show() {
    if (!layer || layer.classList.contains('bp-show')) return;
    st = { step: 0, name: '', iso: guessIso(), phone: '' };
    var inp = $('[data-bp="su-name"]'); if (inp) inp.value = '';
    layer.classList.add('bp-show');
    requestAnimationFrame(function () { layer.classList.add('bp-in'); });
    render();
  }
  function hide() {
    if (!layer) return;
    layer.classList.remove('bp-in');
    setTimeout(function () { if (layer && !layer.classList.contains('bp-in')) layer.classList.remove('bp-show'); }, 380);
  }
  function guessIso() {
    var l = lang();
    return l === 'ru' ? 'RU' : (l === 'pl' ? 'PL' : (l === 'de' ? 'DE' : (l === 'fr' ? 'FR' : (l === 'it' ? 'IT' : (l === 'cs' ? 'CZ' : (l === 'pt' ? 'BR' : 'US'))))));
  }

  function finish() {
    var p = { done: true, name: st.name.trim(), region: st.iso, phone: st.phone, created: Date.now() };
    P().save(p);
    hide();
  }

  function wire() {
    layer.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button') : null;
      if (!b) return;
      var a = b.getAttribute('data-bp');
      if (a === 'su-next') { if (!b.disabled) go(st.step + 1); }
      else if (a === 'su-prev') go(st.step - 1);
      else if (a === 'su-dice') {
        b.classList.remove('bp-spin'); void b.offsetWidth; b.classList.add('bp-spin');
        st.phone = P().genNumber(st.iso); render();
      } else if (a === 'su-finish') finish();
      else if (b.classList.contains('bp-su-reg')) {
        st.iso = b.getAttribute('data-iso'); st.phone = ''; render();
      }
    });
    var inp = $('[data-bp="su-name"]');
    inp.addEventListener('input', function () { st.name = inp.value; render(); });
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && st.name.trim()) { ev.preventDefault(); inp.blur(); go(2); } });
  }

  // when does the setup appear? only once the saved data has arrived from the game (or after a short wait),
  // so a phone that is already set up never flashes it
  function evaluate() {
    if (!layer) return;
    var ready = window.BeamPhone.userDataLoaded || waited;
    if (!ready) return;
    if (P().isDone()) { if (layer.classList.contains('bp-show')) hide(); }
    else show();
  }

  // ---------------------------------------------------------------- Settings: profile block + reset
  var sheet = null;
  function buildSettings() {
    var scroll = core.el('[data-bp="view-settings"] .bp-settings-scroll');
    if (!scroll || scroll.querySelector('[data-bp="pr-block"]')) return;
    var anchor = null;
    Array.prototype.forEach.call(scroll.querySelectorAll('.bp-settings-section-title'), function (n) { if (n.getAttribute('data-i18n') === 'settingsAbout') anchor = n; });
    var wrap = document.createElement('div');
    wrap.setAttribute('data-bp', 'pr-block');
    wrap.innerHTML =
      '<div class="bp-settings-section-title" data-i18n="prTitle"></div>' +
      '<div class="bp-about-card bp-pr-card">' +
      '  <div class="bp-about-row"><span data-bp="pr-name"></span><span data-bp="pr-num"></span></div>' +
      '  <div class="bp-about-row"><span data-i18n="prRegion"></span><span data-bp="pr-reg"></span></div>' +
      '</div>' +
      '<button class="bp-pr-reset" type="button" data-bp="pr-reset" data-i18n="prReset"></button>' +
      '<div class="bp-pr-hint" data-i18n="prResetHint"></div>';
    scroll.insertBefore(wrap, anchor);
    core.translate(wrap);
    wrap.querySelector('[data-bp="pr-reset"]').addEventListener('click', openReset);

    sheet = core.addLayer('reset', '<div class="bp-rs-dim" data-bp="rs-dim"></div><div class="bp-rs-box" data-bp="rs-box"></div>');
    sheet.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-rs]') : null;
      if (ev.target.getAttribute && ev.target.getAttribute('data-bp') === 'rs-dim') { closeReset(); return; }
      if (!b) return;
      var a = b.getAttribute('data-rs');
      if (a === 'cancel') closeReset();
      else if (a === 'go') confirmReset();
      else if (a === 'key') pinKey(b.getAttribute('data-k'));
    });
    refreshProfileBlock();
  }

  function refreshProfileBlock() {
    var p = P().get();
    var n = core.el('[data-bp="pr-name"]'), num = core.el('[data-bp="pr-num"]'), reg = core.el('[data-bp="pr-reg"]');
    if (!n) return;
    n.textContent = p ? p.name : '—';
    num.textContent = p ? p.phone : '—';
    reg.textContent = p ? regionName(P().regionByIso(p.region)) + ' · ' + P().regionByIso(p.region).cur : '—';
  }

  var pinBuf = '';
  function bankPin() { var b = ud().get('bank', null); return b && b.pin ? b : null; }

  function openReset() {
    pinBuf = '';
    var box = core.el('[data-bp="rs-box"]');
    var hasBank = !!bankPin();
    var h = '<div class="bp-rs-t">' + esc(t('rsTitle')) + '</div><div class="bp-rs-s">' + esc(t('rsText')) + '</div>';
    if (hasBank) {
      h += '<div class="bp-rs-s bp-rs-strong">' + esc(t('rsPinText')) + '</div><div class="bp-rs-dots" data-bp="rs-dots"><i></i><i></i><i></i><i></i></div><div class="bp-rs-err" data-bp="rs-err"></div>' +
        '<div class="bp-rs-pad">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(function (k) {
          return k === '' ? '<span></span>' : '<button type="button" data-rs="key" data-k="' + k + '">' + k + '</button>';
        }).join('') + '</div>' +
        '<div class="bp-rs-btns"><button type="button" class="bp-rs-cancel" data-rs="cancel">' + esc(t('rsCancel')) + '</button></div>';
    } else {
      h += '<div class="bp-rs-s bp-rs-strong">' + esc(t('rsTypeWord')) + '</div><input class="bp-rs-input" data-bp="rs-word" type="text" spellcheck="false" autocomplete="off" />' +
        '<div class="bp-rs-btns"><button type="button" class="bp-rs-cancel" data-rs="cancel">' + esc(t('rsCancel')) + '</button><button type="button" class="bp-rs-go" data-rs="go" data-bp="rs-go" disabled>' + esc(t('rsGo')) + '</button></div>';
    }
    box.innerHTML = h;
    sheet.classList.add('bp-show');
    requestAnimationFrame(function () { sheet.classList.add('bp-in'); });
    var w = core.el('[data-bp="rs-word"]');
    if (w) w.addEventListener('input', function () {
      var ok = w.value.trim().toUpperCase() === t('rsWord');
      core.el('[data-bp="rs-go"]').disabled = !ok;
    });
  }
  function closeReset() {
    if (!sheet) return;
    sheet.classList.remove('bp-in');
    setTimeout(function () { if (!sheet.classList.contains('bp-in')) sheet.classList.remove('bp-show'); }, 260);
  }
  function paintDots() {
    var d = core.el('[data-bp="rs-dots"]');
    if (!d) return;
    Array.prototype.forEach.call(d.children, function (i, idx) { i.classList.toggle('bp-on', idx < pinBuf.length); });
  }
  function pinKey(k) {
    if (k === '⌫') pinBuf = pinBuf.slice(0, -1);
    else if (pinBuf.length < 4) pinBuf += k;
    paintDots();
    if (pinBuf.length === 4) {
      var b = bankPin();
      var ok = b && P().hashPin(pinBuf, b.salt) === b.pin;
      if (ok) confirmReset();
      else {
        var e = core.el('[data-bp="rs-err"]'); if (e) e.textContent = t('rsPinWrong');
        pinBuf = ''; setTimeout(paintDots, 200);
      }
    }
  }

  function confirmReset() {
    closeReset();
    // the apps stop whatever they are doing (a trip in progress, an open order) and forget their screens
    P().reset();
    refreshProfileBlock();
    waited = true;
    if (core.currentView() !== 'home') core.closeApp();
    setTimeout(function () { evaluate(); }, 350);
  }

  // ---------------------------------------------------------------- mount
  function mount(c) {
    core = c;
    core.addI18n(I18N);
    P().setLangFn(function () { return core.lang(); });
    layer = core.addLayer('setup', html());
    if (!layer) return;
    wire();
    core.translate(layer);
    buildSettings();
    ud().onChange(function (key) {
      if (key === 'loaded' || key === '*' || key === 'profile') { evaluate(); refreshProfileBlock(); }
    });
    P().onChange(function () { refreshProfileBlock(); });
    // saved data normally arrives within a moment; do not wait for it forever
    setTimeout(function () { waited = true; evaluate(); }, 2500);
    evaluate();
  }

  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: mount,
    onShow: function (name) { if (name === 'settings') refreshProfileBlock(); }
  });
})();
