// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/bankApp.js -- BeamBank: open an account (PIN + virtual card), see the balance and history, pay for
// things by category, and receive the money Uber pays out. Everything is saved through userdata.js, so the balance is
// the same on every map. This is a game: nothing here touches real money, and the PIN only keeps the phone's own screen
// tidy -- it is a light hash in a local file, not real security.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var core = null, view = null;
  var st = { tab: 'home', unlocked: false, regStep: 0, regPin: '', pinBuf: '', cardShown: false, cat: null, svc: null, pay: null, lockTimer: null };

  var GLYPH_BANK = '<svg viewBox="0 0 24 24"><rect x="2.8" y="5.8" width="18.4" height="12.8" rx="3.2" fill="#fff"/><rect x="2.8" y="9.4" width="18.4" height="2.6" fill="#0b64d8" opacity=".3"/><rect x="5.6" y="14.2" width="4.4" height="2.4" rx=".9" fill="#0b64d8"/><circle cx="16.6" cy="15.4" r="1.2" fill="#0b64d8" opacity=".55"/></svg>';
  window.BeamPhone.appGlyphs = window.BeamPhone.appGlyphs || {};
  window.BeamPhone.appGlyphs.bank = GLYPH_BANK;

  var I18N = {
    appBank: { ru: 'Банк', en: 'Bank' },
    bkName: { ru: 'BeamBank', en: 'BeamBank' },
    bkWelcomeT: { ru: 'Откройте счёт за минуту', en: 'Open an account in a minute' },
    bkWelcomeS: { ru: 'Виртуальная карта, перевод заработка из Uber и оплата покупок. Это игровой банк: настоящие деньги не затрагиваются.', en: 'A virtual card, payouts from Uber and payments for purchases. It is a game bank: no real money is involved.' },
    bkOpen: { ru: 'Открыть счёт', en: 'Open Account' },
    bkNoProfile: { ru: 'Сначала завершите первоначальную настройку телефона.', en: 'Finish the phone setup first.' },
    bkPinNew: { ru: 'Придумайте PIN-код', en: 'Create a PIN' },
    bkPinNewS: { ru: '4 цифры. Он нужен, чтобы открыть банк и подтвердить крупные платежи.', en: '4 digits. It opens the Bank and confirms large payments.' },
    bkPinRepeat: { ru: 'Повторите PIN-код', en: 'Repeat your PIN' },
    bkPinMismatch: { ru: 'PIN-коды не совпали, попробуйте ещё раз', en: 'The PINs did not match, try again' },
    bkPinEnter: { ru: 'Введите PIN-код', en: 'Enter your PIN' },
    bkPinWrong: { ru: 'Неверный PIN. Осталось попыток: {n}', en: 'Wrong PIN. Attempts left: {n}' },
    bkPinLocked: { ru: 'Слишком много попыток. Подождите {s} с', en: 'Too many attempts. Wait {s} s' },
    bkCardReady: { ru: 'Ваша карта готова', en: 'Your card is ready' },
    bkCardReadyS: { ru: 'Она уже привязана к вашему счёту.', en: 'It is linked to your account.' },
    bkDone: { ru: 'Готово', en: 'Done' },
    bkHello: { ru: 'Здравствуйте, {n}', en: 'Hello, {n}' },
    bkBalance: { ru: 'Баланс', en: 'Balance' },
    bkTapCard: { ru: 'Нажмите на карту, чтобы показать данные', en: 'Tap the card to show its details' },
    bkTabHome: { ru: 'Главная', en: 'Home' },
    bkTabPay: { ru: 'Платежи', en: 'Payments' },
    bkTabStats: { ru: 'Траты', en: 'Spending' },
    bkHistory: { ru: 'История', en: 'History' },
    bkNoTx: { ru: 'Операций пока нет', en: 'No transactions yet' },
    bkNoTxS: { ru: 'Заработайте в Uber и выведите деньги сюда.', en: 'Earn in Uber and cash out here.' },
    bkToday: { ru: 'Сегодня', en: 'Today' },
    bkYesterday: { ru: 'Вчера', en: 'Yesterday' },
    bkPayT: { ru: 'Платежи', en: 'Payments' },
    bkPayS: { ru: 'Выберите категорию', en: 'Pick a category' },
    bkCatFuel: { ru: 'Топливо', en: 'Fuel' },
    bkCatFood: { ru: 'Еда', en: 'Food' },
    bkCatSubs: { ru: 'Подписки', en: 'Subscriptions' },
    bkCatMobile: { ru: 'Связь', en: 'Mobile' },
    bkCatAuto: { ru: 'Авто', en: 'Car' },
    bkCatOther: { ru: 'По реквизитам', en: 'Custom' },
    bkCatUber: { ru: 'Uber', en: 'Uber' },
    bkCatFine: { ru: 'Штрафы', en: 'Fines' },
    bkPayee: { ru: 'Получатель', en: 'Payee' },
    bkAmount: { ru: 'Сумма', en: 'Amount' },
    bkPay: { ru: 'Оплатить', en: 'Pay' },
    bkNeedPayee: { ru: 'Укажите получателя и сумму', en: 'Enter a payee and an amount' },
    bkNoFunds: { ru: 'Недостаточно средств', en: 'Not enough funds' },
    bkConfirmPin: { ru: 'Крупный платёж: введите PIN', en: 'Large payment: enter your PIN' },
    bkPaid: { ru: 'Оплачено', en: 'Paid' },
    bkReceipt: { ru: 'Чек', en: 'Receipt' },
    bkNewBal: { ru: 'Остаток', en: 'Balance' },
    bkSpentMonth: { ru: 'Потрачено за 30 дней', en: 'Spent in 30 days' },
    bkNoSpend: { ru: 'Трат пока нет', en: 'No spending yet' },
    bkIncome: { ru: 'Поступило за 30 дней', en: 'Received in 30 days' },
    bkMonth: { ru: 'в мес.', en: '/ mo' },
    bkBack: { ru: 'Назад', en: 'Back' },
    bkCancel: { ru: 'Отмена', en: 'Cancel' },
    bkCatTax: { ru: 'Налоги', en: 'Taxes' },
    bkCatCard: { ru: 'Карта', en: 'Card' },
    bkLimitNote: { ru: 'Платежи от {a} подтверждаются PIN-кодом', en: 'Payments from {a} need your PIN' }
  };

  var SVC = {
    fuel: [{ id: 'f20', ru: 'Заправка 20 л', en: 'Fuel 20 L', usd: 26 }, { id: 'f40', ru: 'Заправка 40 л', en: 'Fuel 40 L', usd: 52 }, { id: 'f60', ru: 'Полный бак 60 л', en: 'Full tank 60 L', usd: 78 }],
    food: [{ id: 'cf', ru: 'Кофе', en: 'Coffee', usd: 3.5 }, { id: 'bg', ru: 'Бургер-комбо', en: 'Burger combo', usd: 11 }, { id: 'pz', ru: 'Пицца', en: 'Pizza', usd: 16 }, { id: 'dn', ru: 'Ужин на двоих', en: 'Dinner for two', usd: 54 }],
    subs: [{ id: 'sm', ru: 'Музыка Premium', en: 'Music Premium', usd: 9.99, mo: true }, { id: 'sc', ru: 'Облако 200 ГБ', en: 'Cloud 200 GB', usd: 2.99, mo: true }, { id: 'sv', ru: 'Видеосервис', en: 'Video service', usd: 13.99, mo: true }, { id: 'sg', ru: 'Игровой пасс', en: 'Game pass', usd: 14.99, mo: true }],
    mobile: [{ id: 'm5', ru: 'Пополнить номер', en: 'Top up number', usd: 5 }, { id: 'm10', ru: 'Пополнить номер', en: 'Top up number', usd: 10 }, { id: 'm25', ru: 'Пополнить номер', en: 'Top up number', usd: 25 }],
    auto: [{ id: 'wa', ru: 'Автомойка', en: 'Car wash', usd: 12 }, { id: 'pk', ru: 'Парковка 2 часа', en: 'Parking, 2 h', usd: 6 }, { id: 'ty', ru: 'Шиномонтаж', en: 'Tyre fitting', usd: 60 }, { id: 'in', ru: 'Страховка на месяц', en: 'Insurance, monthly', usd: 85 }, { id: 'rp', ru: 'Ремонт автомобиля', en: 'Car repair', usd: 100 / 90, repair: true }]
  };
  var CATS = [
    { k: 'fuel', c: '#ff9f0a', key: 'bkCatFuel', ico: 'M7 20V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14M5 20h12M15 9h2.2a1.8 1.8 0 0 1 1.8 1.8V16a1.5 1.5 0 0 0 3 0V9.5L19.5 7M9 8h4' },
    { k: 'food', c: '#ff453a', key: 'bkCatFood', ico: 'M7 3v8M10 3v8M7 7h3M8.5 11v10M17 3c-2 2-2.5 5-2.5 8h2.5v10' },
    { k: 'subs', c: '#bf5af2', key: 'bkCatSubs', ico: 'M12 3.5l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z' },
    { k: 'mobile', c: '#0a84ff', key: 'bkCatMobile', ico: 'M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5zM11 18h2' },
    { k: 'auto', c: '#30d158', key: 'bkCatAuto', ico: 'M4 16l1.6-5.4A2 2 0 0 1 7.5 9h9a2 2 0 0 1 1.9 1.6L20 16v3h-2.5v-1.5h-11V19H4zM7 13.5h.01M17 13.5h.01' },
    { k: 'other', c: '#8e8e93', key: 'bkCatOther', ico: 'M4 12h12M12 6l6 6-6 6' },
    { k: 'uber', c: '#ffffff', key: 'bkCatUber', ico: 'M4 16l1.6-5.4A2 2 0 0 1 7.5 9h9a2 2 0 0 1 1.9 1.6L20 16v3h-2.5v-1.5h-11V19H4z' },
    { k: 'fine', c: '#ff453a', key: 'bkCatFine', ico: 'M12 4l9 15.5H3zM12 10v4.5M12 17.2h.01' },
    { k: 'tax', c: '#64d2ff', key: 'bkCatTax', ico: 'M6 4.5h12v15H6zM9 9h6M9 12.5h6M9 16h3' },
    { k: 'card', c: '#5e5ce6', key: 'bkCatCard', ico: 'M3.5 6.5h17v11h-17zM3.5 10h17' }
  ];
  function catOf(k) { for (var i = 0; i < CATS.length; i++) if (CATS[i].k === k) return CATS[i]; return CATS[5]; }
  function X() { return window.BeamPhone.bankX; }
  function catIcon(k, big) {
    var c = catOf(k);
    return '<span class="bp-bk-ci' + (big ? ' bp-big' : '') + '" style="background:' + c.c + (k === 'uber' ? ';color:#000' : '') + '"><svg viewBox="0 0 24 24"><path d="' + c.ico + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  }

  var ICON = {
    back: '<svg viewBox="0 0 28 28"><path d="M17 6l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    home: '<svg viewBox="0 0 24 24"><path d="M4 11l8-6.5 8 6.5v8.5a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" fill="currentColor"/></svg>',
    pay: '<svg viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18" stroke="currentColor" stroke-width="2"/></svg>',
    stats: '<svg viewBox="0 0 24 24"><path d="M5 20V11M12 20V4M19 20v-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  // the logo: the player's own icons/bank.png when there is one, else the built-in glyph
  function logo(sm) {
    var u = (window.BeamPhone.customIcons || {}).bank;
    return '<div class="bp-bk-logo' + (sm ? ' bp-sm' : '') + (u ? ' bp-img' : '') + '">' + (u ? '<img src="' + esc(u) + '" alt="" />' : GLYPH_BANK) + '</div>';
  }
  function t(k) { return core ? core.t(k) : k; }
  function ud() { return window.BeamPhone.userData; }
  function P() { return window.BeamPhone.profile; }
  function lang() { return (core && core.lang && core.lang()) || 'en'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(sel) { return view ? view.querySelector(sel) : null; }
  function fmt(m, o) { return P().fmt(m, o); }
  function bank() { return ud().get('bank', null); }
  function registered() { var b = bank(); return !!(b && b.reg); }
  function limitMinor() { return P().fromUsd(100); }

  // ---------------------------------------------------------------- data API (also used by Uber)
  // The account has a main card (its fields live on the bank record itself) and up to four extra cards in bank.extra, each with
  // its own balance, history and currency. Prices are always in the phone's own currency (the region); paying with a card of
  // another currency converts at the regions' rates.
  function mainIso() { var p = P().get(); return (p && p.region) || 'US'; }
  function cardsOf(b) { return [b].concat(b.extra || []); }
  function cidOf(c) { return c.id || 'main'; }
  function curOf(c) { return c.cur || mainIso(); }
  function cardById(id) {
    var b = bank(); if (!b) return null;
    var l = cardsOf(b);
    for (var i = 0; i < l.length; i++) if (cidOf(l[i]) === id) return l[i];
    return b;
  }
  function selCard() { return cardById(st.sel || 'main'); }
  function fmtC(minor, c, o) { var oo = o || {}; oo.region = P().regionByIso(curOf(c)); return P().fmt(minor, oo); }
  function conv(minor, fromIso, toIso) {
    if (fromIso === toIso) return minor;
    var rf = P().regionByIso(fromIso), rt = P().regionByIso(toIso);
    var v = minor / 100 / rf.rate * rt.rate;
    return rt.dec === 0 ? Math.round(v) * 100 : Math.round(v * 100);
  }
  function pushTx(c, tx) {
    tx.id = P().uid('t'); tx.ts = Date.now(); tx.bal = c.bal;
    if (!c.tx) c.tx = [];
    c.tx.unshift(tx);
    if (c.tx.length > 300) c.tx.length = 300;
  }
  // minor is in the phone's currency; cardId defaults to the main card
  function credit(minor, cat, title, cardId) {
    var b = bank();
    if (!b || !b.reg || !(minor > 0)) return false;
    var c = cardById(cardId || 'main'), amt = conv(minor, mainIso(), curOf(c));
    if (!(amt > 0)) return false;
    c.bal += amt;
    pushTx(c, { type: 'in', cat: cat, title: title, amt: amt });
    ud().touch('bank'); ud().flush();
    return true;
  }
  // allowPartial: take what is there (fines); otherwise all or nothing. Returns the amount charged in the phone's currency (0 = nothing).
  function debit(minor, cat, title, allowPartial, cardId) {
    var b = bank();
    if (!b || !b.reg || !(minor > 0)) return 0;
    var c = cardById(cardId || 'main'), need = conv(minor, mainIso(), curOf(c)), take = need;
    if (c.bal < need) { if (!allowPartial) return 0; take = c.bal; }
    if (take <= 0) return 0;
    c.bal -= take;
    pushTx(c, { type: 'out', cat: cat, title: title, amt: take });
    ud().touch('bank'); ud().flush();
    return take === need ? minor : conv(take, curOf(c), mainIso());
  }

  // Idempotent career grant: a persistent transaction key prevents duplicate payouts after reloads.
  function creditOnce(minor, cat, title, onceKey, cardId) {
    var b = bank();
    if (!b || !b.reg || !(minor > 0) || !onceKey) return false;
    var all = cardsOf(b);
    for (var i = 0; i < all.length; i++) {
      var tx = all[i].tx || [];
      for (var j = 0; j < tx.length; j++) if (tx[j].onceKey === onceKey) return true;
    }
    if (!credit(minor, cat, title, cardId)) return false;
    var c = cardById(cardId || 'main');
    if (!c || !c.tx || !c.tx.length) return false;
    c.tx[0].onceKey = String(onceKey);
    ud().touch('bank'); ud().flush();
    return true;
  }

  // ---------------------------------------------------------------- markup
  function html() {
    return '' +
      '<div class="bp-bk-top"><span class="bp-bk-title" data-bp="bk-title"></span></div>' +
      '<div class="bp-bk-body" data-bp="bk-body"></div>' +
      '<div class="bp-bk-tabs" data-bp="bk-tabs">' +
      '  <button type="button" data-tab="home">' + ICON.home + '<span data-i18n="bkTabHome"></span></button>' +
      '  <button type="button" data-tab="pay">' + ICON.pay + '<span data-i18n="bkTabPay"></span></button>' +
      '  <button type="button" data-tab="stats">' + ICON.stats + '<span data-i18n="bkTabStats"></span></button>' +
      '</div>' +
      '<div class="bp-bk-veil" data-bp="bk-veil"></div>' +
      '<div class="bp-bk-sheet" data-bp="bk-sheet"><div class="bp-bk-dim" data-bk="close"></div><div class="bp-bk-box" data-bp="bk-box"></div></div>';
  }

  function setBody(h, cls, keepScroll) {
    var b = $('[data-bp="bk-body"]');
    var top = b.scrollTop;
    b.className = 'bp-bk-body' + (cls ? ' ' + cls : '') + (keepScroll ? ' bp-bk-still' : '');
    b.innerHTML = h;
    b.scrollTop = keepScroll ? top : 0;
  }

  // ---------------------------------------------------------------- PIN keypad
  function keypadHtml() {
    return '<div class="bp-bk-dots" data-bp="bk-dots"><i></i><i></i><i></i><i></i></div><div class="bp-bk-err" data-bp="bk-err"></div>' +
      '<div class="bp-bk-pad">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(function (k) {
        return k === '' ? '<span></span>' : '<button type="button" data-k="' + k + '">' + k + '</button>';
      }).join('') + '</div>';
  }
  function paintDots(scope) {
    var d = (scope || view).querySelector('[data-bp="bk-dots"]');
    if (!d) return;
    Array.prototype.forEach.call(d.children, function (i, idx) { i.classList.toggle('bp-on', idx < st.pinBuf.length); });
  }
  function shake(scope) {
    var d = (scope || view).querySelector('[data-bp="bk-dots"]');
    if (!d) return;
    d.classList.remove('bp-shake'); void d.offsetWidth; d.classList.add('bp-shake');
  }
  function errText(scope, s) { var e = (scope || view).querySelector('[data-bp="bk-err"]'); if (e) e.textContent = s || ''; }

  // ---------------------------------------------------------------- screens
  function render() {
    if (!view) return;
    var prof = P().get();
    var tabs = $('[data-bp="bk-tabs"]');
    var ttl = $('[data-bp="bk-title"]');
    if (ttl) ttl.textContent = (st.tab === 'pay' && registered() && st.unlocked) ? t('bkTabPay') : ((st.tab === 'stats' && registered() && st.unlocked) ? t('bkTabStats') : t('bkName'));
    if (!prof || !prof.done) { tabs.classList.remove('bp-on'); setBody('<div class="bp-bk-center">' + logo(false) + '<div class="bp-bk-h">' + esc(t('bkName')) + '</div><div class="bp-bk-s">' + esc(t('bkNoProfile')) + '</div></div>'); return; }
    if (!registered() || st.regStep === 3) { tabs.classList.remove('bp-on'); renderRegistration(); return; }
    if (!st.unlocked) { if (st.pinDone && window.BeamPhone.faceId) { renderBehindFace(); return; } tabs.classList.remove('bp-on'); renderLock(); return; }
    tabs.classList.add('bp-on');
    var bb = bank();
    // the early test money is taken back once
    if (bb && bb.devGrant && !bb.devZeroed) { bb.devZeroed = true; bb.bal = 0; bb.tx = (bb.tx || []).filter(function (x) { return !/\(dev\)/.test(x.title || ''); }); ud().touch('bank'); ud().flush(); }
    if (st.page && X()) { Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (b) { b.classList.toggle('bp-on', b.getAttribute('data-tab') === st.tab); }); X().renderPage(st.page); return; }
    Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (b) { b.classList.toggle('bp-on', b.getAttribute('data-tab') === st.tab); });
    if (st.tab === 'home') { renderHome(); }
    else if (st.tab === 'pay') { renderPay(); }
    else { renderStats(); }
  }

  function renderRegistration() {
    var s = st.regStep;
    if (s === 0) {
      setBody('<div class="bp-bk-center">' + logo(false) + '<div class="bp-bk-h">' + esc(t('bkWelcomeT')) + '</div><div class="bp-bk-s">' + esc(t('bkWelcomeS')) + '</div></div>' +
        '<div class="bp-bk-foot"><button class="bp-bk-btn" type="button" data-bk="reg-start">' + esc(t('bkOpen')) + '</button></div>');
    } else if (s === 1 || s === 2) {
      st.pinBuf = '';
      setBody('<div class="bp-bk-pinhead"><div class="bp-bk-h2">' + esc(t(s === 1 ? 'bkPinNew' : 'bkPinRepeat')) + '</div><div class="bp-bk-s">' + esc(s === 1 ? t('bkPinNewS') : '') + '</div></div>' + keypadHtml(), 'bp-bk-pinpage');
    } else {
      var b = bank();
      setBody('<div class="bp-bk-center bp-bk-top0"><div class="bp-bk-h">' + esc(t('bkCardReady')) + '</div><div class="bp-bk-s">' + esc(t('bkCardReadyS')) + '</div>' + cardHtml(b, true) + '</div>' +
        '<div class="bp-bk-foot"><button class="bp-bk-btn" type="button" data-bk="reg-done">' + esc(t('bkDone')) + '</button></div>', 'bp-bk-newcard');
    }
  }

  function renderLock() {
    st.pinBuf = '';
    setBody('<div class="bp-bk-pinhead">' + logo(true) + '<div class="bp-bk-h2">' + esc(t('bkPinEnter')) + '</div></div>' + keypadHtml(), 'bp-bk-pinpage');
    updateLockMsg();
  }
  // After the first PIN the bank is opened by Face ID: the real screen is drawn under a blurring veil, the animation plays in the
  // island, and the veil fades away with the check mark. Nothing is redrawn at the end, so the animation never stalls.
  function renderBehindFace() {
    st.unlocked = true; render(); st.unlocked = false;       // draw the bank itself
    var veil = $('[data-bp="bk-veil"]');
    if (veil) veil.classList.add('bp-on');
    if (st.fidRun) return;
    st.fidRun = true;
    window.BeamPhone.faceId.run(function () {
      st.fidRun = false; st.unlocked = true; st.leftAt = Date.now();
      var v2 = $('[data-bp="bk-veil"]'); if (v2) v2.classList.remove('bp-on');
    });
  }
  function updateLockMsg() {
    var b = bank();
    if (!b) return;
    clearTimeout(st.lockTimer);
    var left = Math.ceil((b.lockUntil - Date.now()) / 1000);
    if (left > 0) {
      errText(null, t('bkPinLocked').replace('{s}', left));
      st.lockTimer = setTimeout(updateLockMsg, 500);
    } else if (b.lockUntil) { errText(null, ''); }
  }

  function cardHtml(c, reveal) {
    var shown = reveal || st.cardShown;
    var num = shown ? P().fmtCard(c.card.num) : '•••• •••• •••• ' + c.card.num.slice(-4);
    return '<div class="bp-bk-card' + (shown ? ' bp-shown' : '') + '" data-bk="card" data-design="' + esc((c.design === 'leopard' ? 'photo' : c.design) || 'indigo') + '"><div class="bp-bk-shine"></div>' +
      '<div class="bp-bk-cardtop"><span class="bp-bk-cardlogo">BeamBank <em class="bp-bk-ccur">' + esc(P().regionByIso(curOf(c)).cur) + '</em></span><span class="bp-bk-visa">VISA</span></div>' +
      '<div class="bp-bk-chip"></div>' +
      '<div class="bp-bk-cardnum">' + num + '</div>' +
      '<div class="bp-bk-cardbot"><span>' + esc(c.card.holder) + '</span><span>' + c.card.exp + (shown ? '  CVV ' + c.card.cvv : '') + '</span></div></div>';
  }

  function dayLabel(ts) {
    var d0 = new Date(); d0.setHours(0, 0, 0, 0);
    var d = new Date(ts); var dd = new Date(ts); dd.setHours(0, 0, 0, 0);
    var diff = Math.round((d0.getTime() - dd.getTime()) / 86400000);
    if (diff <= 0) return t('bkToday');
    if (diff === 1) return t('bkYesterday');
    try { return d.toLocaleDateString(lang(), { day: 'numeric', month: 'long' }); } catch (e) { return ''; }
  }
  function clock(ts) { var d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

  function txRow(x, c) {
    return '<div class="bp-bk-tx">' + catIcon(x.cat) + '<div class="bp-bk-txm"><div class="bp-bk-txt">' + esc(x.title) + '</div><div class="bp-bk-txs">' + clock(x.ts) + '</div></div>' +
      '<div class="bp-bk-txa' + (x.type === 'in' ? ' bp-in' : '') + '">' + fmtC(x.type === 'in' ? x.amt : -x.amt, c || bank(), { sign: true }) + '</div></div>';
  }

  function renderHome() {
    var b = bank(), list = cardsOf(b), c = selCard();
    if (list.indexOf(c) < 0) { st.sel = 'main'; c = b; }
    var idx = list.indexOf(c);
    var h = '<div class="bp-bk-carousel bp-bk-homecar" data-bp="bk-cars">';
    list.forEach(function (cc, i) { h += '<div class="bp-bk-slide" data-i="' + i + '">' + cardHtml(cc) + '</div>'; });
    if (list.length < 5) h += '<div class="bp-bk-slide"><button type="button" class="bp-bk-addcard" data-bx="newcard-open"><span>+</span>' + (X() ? esc(X().t('bxNewCard')) : '') + '</button></div>';
    h += '</div>';
    if (list.length > 1) h += '<div class="bp-bk-dotsrow bp-bk-ro">' + list.map(function (cc, i) { return '<i' + (i === idx ? ' class="bp-on"' : '') + '></i>'; }).join('') + '</div>';
    h += '<div class="bp-bk-hint">' + esc(t('bkTapCard')) + '</div>' +
      '<div class="bp-bk-pills"><button type="button" class="bp-bk-pill" data-bx="design-open">' + (X() ? esc(X().t('bxDesign')) : '') + '</button>' +
      (list.length > 1 && X() ? '<button type="button" class="bp-bk-pill" data-bx="topup-open">' + esc(X().t('bxTopUp')) + '</button>' : '') + '</div>' +
      '<div class="bp-bk-balbox"><span>' + esc(t('bkBalance')) + (idx > 0 ? ' · ' + esc(P().regionByIso(curOf(c)).cur) : '') + '</span><b>' + fmtC(c.bal, c) + '</b></div>' +
      '<div class="bp-bk-sec">' + esc(t('bkHistory')) + '</div>';
    var tx = c.tx || [];
    if (!tx.length) h += '<div class="bp-bk-empty"><b>' + esc(t('bkNoTx')) + '</b><span>' + esc(t('bkNoTxS')) + '</span></div>';
    else {
      var last = '', open = false;
      tx.slice(0, 60).forEach(function (x) {
        var lab = dayLabel(x.ts);
        if (lab !== last) { if (open) h += '</div>'; h += '<div class="bp-bk-day">' + esc(lab) + '</div><div class="bp-bk-card2">'; last = lab; open = true; }
        h += txRow(x, c);
      });
      if (open) h += '</div>';
    }
    setBody(h);
    var car = $('[data-bp="bk-cars"]');
    if (car) {
      var w = function () { var sl = car.querySelector('.bp-bk-slide'); return sl ? sl.offsetWidth + 12 : 1; };
      car.scrollLeft = idx * w();
      P().dragScroll(car, { snap: w });
      var tm = 0;
      car.addEventListener('scroll', function () {
        clearTimeout(tm);
        tm = setTimeout(function () {
          if (!car.isConnected) return;     // the list was redrawn meanwhile: this one is gone
          var i = Math.max(0, Math.min(list.length - 1, Math.round(car.scrollLeft / w())));
          if (i < list.length && i !== idx) { st.sel = cidOf(list[i]); renderHome(); }
        }, 120);
      });
    }
  }

  function renderPay() {
    var h = '<div class="bp-bk-s2">' + esc(t('bkPayS')) + '</div><div class="bp-bk-grid">';
    ['fuel', 'food', 'subs', 'mobile', 'auto', 'other', 'tax', 'fine'].forEach(function (k) {
      var badge = (X() && X().badge) ? X().badge(k) : '';
      h += '<button type="button" class="bp-bk-cat" data-cat="' + k + '">' + catIcon(k, true) + '<span>' + esc(t(catOf(k).key)) + '</span>' + (badge ? '<em class="bp-bk-badge">' + esc(badge) + '</em>' : '') + '</button>';
    });
    h += '</div><div class="bp-bk-hint">' + esc(t('bkLimitNote').replace('{a}', fmt(limitMinor()))) + '</div>';
    setBody(h);
  }

  function renderStats() {
    var b = selCard(), since = Date.now() - 30 * 86400000, out = {}, total = 0, inc = 0;
    (b.tx || []).forEach(function (x) {
      if (x.ts < since) return;
      if (x.type === 'out') { out[x.cat] = (out[x.cat] || 0) + x.amt; total += x.amt; } else inc += x.amt;
    });
    var keys = Object.keys(out).sort(function (a, c) { return out[c] - out[a]; });
    var h = '<div class="bp-bk-statbox"><span>' + esc(t('bkSpentMonth')) + '</span><b>' + fmt(total) + '</b><em>' + esc(t('bkIncome')) + ': ' + fmt(inc) + '</em></div>';
    if (!keys.length) h += '<div class="bp-bk-empty"><b>' + esc(t('bkNoSpend')) + '</b></div>';
    else {
      h += '<div class="bp-bk-card2 bp-bk-bars">';
      keys.forEach(function (k) {
        var pct = Math.max(3, Math.round(out[k] / total * 100));
        h += '<div class="bp-bk-bar">' + catIcon(k) + '<div class="bp-bk-barm"><div class="bp-bk-barl"><span>' + esc(t(catOf(k).key)) + '</span><b>' + fmtC(out[k], b) + '</b></div><div class="bp-bk-track"><i style="width:' + pct + '%;background:' + catOf(k).c + '"></i></div></div></div>';
      });
      h += '</div>';
    }
    setBody(h);
  }

  // ---------------------------------------------------------------- category -> services -> pay sheet
  function openCat(k) {
    if (k === 'fuel' || k === 'tax' || k === 'fine') { st.cat = null; if (X()) X().openPage(k); return; }
    st.cat = k;
    var h = '<button type="button" class="bp-bk-bk" data-bk="cat-back">' + ICON.back + '<span>' + esc(t('bkTabPay')) + '</span></button>' +
      '<div class="bp-bk-h2 bp-left">' + esc(t(catOf(k).key)) + '</div>';
    if (k === 'other') {
      h += '<div class="bp-bk-form"><label>' + esc(t('bkPayee')) + '</label><input class="bp-bk-input" data-bp="bk-payee" type="text" maxlength="28" spellcheck="false" autocomplete="off" />' +
        '<label>' + esc(t('bkAmount')) + ' (' + esc(P().region().sym) + ')</label><input class="bp-bk-input" data-bp="bk-amt" type="text" maxlength="10" spellcheck="false" autocomplete="off" />' +
        '<div class="bp-bk-err" data-bp="bk-ferr"></div><button class="bp-bk-btn" type="button" data-bk="custom-pay">' + esc(t('bkPay')) + '</button></div>';
    } else {
      h += '<div class="bp-bk-card2">';
      SVC[k].forEach(function (s) {
        h += '<button type="button" class="bp-bk-svc" data-svc="' + s.id + '"><span class="bp-bk-svn">' + esc(lang() === 'ru' ? s.ru : s.en) + '</span><span class="bp-bk-svp">' + fmt(P().fromUsd(s.usd)) + (s.mo ? ' ' + esc(t('bkMonth')) : '') + '</span></button>';
      });
      h += '</div>';
    }
    setBody(h);
  }

  function findSvc(id) { var out = null; Object.keys(SVC).forEach(function (k) { SVC[k].forEach(function (s) { if (s.id === id) out = { s: s, k: k }; }); }); return out; }

  function startPay(cat, title, amount, after) {
    var b = bank(), list = cardsOf(b);
    st.pend = { cat: cat, title: title, amount: amount, after: after || null };
    if (list.length > 1) { openCardSheet(); return; }
    proceedPay('main');
  }
  function proceedPay(cid) {
    var p = st.pend; st.pend = null; if (!p) return;
    var c = cardById(cid), need = conv(p.amount, mainIso(), curOf(c));
    if (need > c.bal) { toast(t('bkNoFunds')); return; }
    st.pay = { cat: p.cat, title: p.title, amount: p.amount, after: p.after, cardId: cid };
    if (p.amount >= limitMinor()) openPinSheet(); else completePay();
  }
  // which card pays: asked whenever the account has more than one
  function openCardSheet() {
    var b = bank(), p = st.pend, box = $('[data-bp="bk-box"]'), h = '<div class="bp-bk-h2">' + esc(X() ? X().t('bxPayWith') : '') + '</div><div class="bp-bk-s">' + fmt(p.amount) + ' · ' + esc(p.title) + '</div><div class="bp-bk-paycards">';
    cardsOf(b).forEach(function (c) {
      var need = conv(p.amount, mainIso(), curOf(c)), ok = need <= c.bal;
      h += '<button type="button" class="bp-bk-paycard' + (ok ? '' : ' bp-no') + '" data-pc="' + esc(cidOf(c)) + '"><span class="bp-bk-pcd" data-design="' + esc((c.design === 'leopard' ? 'photo' : c.design) || 'indigo') + '"></span><span class="bp-bk-pcm"><b>•••• ' + esc(c.card.num.slice(-4)) + ' · ' + esc(P().regionByIso(curOf(c)).cur) + '</b><small>' + fmtC(c.bal, c) + (curOf(c) !== mainIso() ? ' · ' + fmtC(need, c) : '') + '</small></span></button>';
    });
    h += '</div><button type="button" class="bp-bk-ghostbtn" data-bk="close">' + esc(t('bkCancel')) + '</button>';
    box.innerHTML = h; box.setAttribute('data-mode', 'cards');
    var sh = $('[data-bp="bk-sheet"]');
    sh.classList.add('bp-show'); requestAnimationFrame(function () { sh.classList.add('bp-in'); });
  }

  function completePay() {
    var p = st.pay; if (!p) return;
    closeSheet();
    var c = cardById(p.cardId || 'main');
    st.lastCard = p.cardId || 'main';
    var took = debit(p.amount, p.cat, p.title, false, p.cardId || 'main');
    if (!took) { toast(t('bkNoFunds')); return; }
    if (p.after) { st.pay = null; p.after(took); return; }
    var other = curOf(c) !== mainIso();
    var h = '<div class="bp-bk-center"><div class="bp-bk-okc">' + ICON.check + '</div><div class="bp-bk-h">' + esc(t('bkPaid')) + '</div><div class="bp-bk-bigamt">' + fmt(p.amount) + '</div>' +
      '<div class="bp-bk-card2 bp-bk-rc"><div class="bp-bk-rrow"><span>' + esc(t('bkReceipt')) + '</span><b>' + esc(c.tx[0].id.slice(-8).toUpperCase()) + '</b></div><div class="bp-bk-rrow"><span>' + esc(p.title) + '</span><b>' + fmt(-p.amount) + '</b></div>' +
      (other ? '<div class="bp-bk-rrow"><span>•••• ' + esc(c.card.num.slice(-4)) + '</span><b>' + fmtC(-c.tx[0].amt, c) + '</b></div>' : '') +
      '<div class="bp-bk-rrow"><span>' + esc(t('bkNewBal')) + '</span><b>' + fmtC(c.bal, c) + '</b></div></div></div>' +
      '<div class="bp-bk-foot"><button class="bp-bk-btn" type="button" data-bk="paid-done">' + esc(t('bkDone')) + '</button></div>';
    setBody(h, 'bp-bk-receipt');
    st.pay = null;
  }

  // PIN sheet for large payments
  function openPinSheet() {
    if (st.pinDone && window.BeamPhone.faceId) {
      window.BeamPhone.faceId.run(function () { if (st.pay) completePay(); });
      return;
    }
    st.pinBuf = '';
    var box = $('[data-bp="bk-box"]');
    box.innerHTML = '<div class="bp-bk-h2">' + esc(t('bkConfirmPin')) + '</div><div class="bp-bk-s">' + fmt(st.pay.amount) + ' · ' + esc(st.pay.title) + '</div>' + keypadHtml() +
      '<button type="button" class="bp-bk-ghostbtn" data-bk="close">' + esc(t('bkCancel')) + '</button>';
    box.setAttribute('data-mode', 'pin');
    var sh = $('[data-bp="bk-sheet"]');
    sh.classList.add('bp-show'); requestAnimationFrame(function () { sh.classList.add('bp-in'); });
  }
  function closeSheet() {
    var sh = $('[data-bp="bk-sheet"]');
    if (!sh) return;
    sh.classList.remove('bp-in');
    setTimeout(function () { if (!sh.classList.contains('bp-in')) sh.classList.remove('bp-show'); }, 240);
  }

  function toast(msg) {
    Array.prototype.forEach.call(view.querySelectorAll('.bp-bk-toast'), function (o) { if (o.parentNode) o.parentNode.removeChild(o); });
    var n = document.createElement('div');
    n.className = 'bp-bk-toast'; n.textContent = msg;
    view.appendChild(n);
    setTimeout(function () { n.classList.add('bp-out'); }, 1700);
    setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 2100);
  }

  // ---------------------------------------------------------------- PIN logic
  function onKey(k, scope, mode) {
    if (st.busy) return;
    if (k === '⌫') st.pinBuf = st.pinBuf.slice(0, -1);
    else if (st.pinBuf.length < 4) st.pinBuf += k;
    paintDots(scope);
    if (st.pinBuf.length < 4) return;
    var pin = st.pinBuf;
    if (mode === 'reg1') {
      st.regPin = pin; st.regStep = 2; st.busy = true; setTimeout(function () { st.busy = false; render(); }, 380);
    } else if (mode === 'reg2') {
      if (pin === st.regPin) createAccount(pin);
      else { errText(scope, t('bkPinMismatch')); shake(scope); st.pinBuf = ''; st.regStep = 1; st.regPin = ''; setTimeout(function () { render(); errText(null, t('bkPinMismatch')); }, 650); }
    } else if (mode === 'lock' || mode === 'sheet') {
      var b = bank();
      if (Date.now() < b.lockUntil) { st.pinBuf = ''; paintDots(scope); updateLockMsg(); return; }
      if (P().hashPin(pin, b.salt) === b.pin) {
        b.fails = 0; ud().touch('bank');
        if (mode === 'lock') { st.busy = true; setTimeout(function () { st.busy = false; st.unlocked = true; st.pinDone = true; render(); }, 450); } else completePay();
      } else {
        b.fails = (b.fails || 0) + 1;
        if (b.fails >= 3) { b.fails = 0; b.lockUntil = Date.now() + 60000; errText(scope, ''); updateLockMsg(); if (mode === 'sheet') { closeSheet(); st.pay = null; toast(t('bkPinLocked').replace('{s}', 60)); } }
        else errText(scope, t('bkPinWrong').replace('{n}', 3 - b.fails));
        ud().touch('bank');
        shake(scope); st.pinBuf = ''; setTimeout(function () { paintDots(scope); }, 260);
      }
    }
  }

  function createAccount(pin) {
    var prof = P().get(), salt = P().uid('s');
    var d = new Date(); d.setFullYear(d.getFullYear() + 4);
    var b = {
      reg: true, salt: salt, pin: P().hashPin(pin, salt), bal: 0, tx: [], extra: [], fails: 0, lockUntil: 0, created: Date.now(),
      card: { num: P().genCardNumber(), exp: String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getFullYear()).slice(-2), cvv: String(100 + Math.floor(Math.random() * 900)), holder: P().latin(prof.name) }
    };
    ud().set('bank', b); ud().flush();
    st.regStep = 3; st.unlocked = true; st.pinDone = true; st.busy = true;
    setTimeout(function () { st.busy = false; render(); }, 450);
  }

  // ---------------------------------------------------------------- wiring
  function wire() {
    view.addEventListener('click', function (ev) {
      var n = ev.target;
      var tab = n.closest ? n.closest('[data-tab]') : null;
      if (tab && view.contains(tab)) { st.tab = tab.getAttribute('data-tab'); st.cat = null; if (st.page && X()) X().leavePage(); st.page = null; render(); if (st.tab === 'pay' && X() && X().tabTap) X().tabTap(); return; }
      var k = n.closest ? n.closest('[data-k]') : null;
      if (k && view.contains(k)) {
        var inSheet = !!k.closest('[data-bp="bk-sheet"]');
        var mode = inSheet ? 'sheet' : (!registered() ? (st.regStep === 1 ? 'reg1' : 'reg2') : 'lock');
        onKey(k.getAttribute('data-k'), inSheet ? $('[data-bp="bk-sheet"]') : view, mode);
        return;
      }
      var cat = n.closest ? n.closest('[data-cat]') : null;
      if (cat) { openCat(cat.getAttribute('data-cat')); return; }
      var sv = n.closest ? n.closest('[data-svc]') : null;
      if (sv) { var f = findSvc(sv.getAttribute('data-svc')); if (f && f.s.repair && X()) { X().startRepair(); return; } if (f) startPay(f.k, lang() === 'ru' ? f.s.ru : f.s.en, P().fromUsd(f.s.usd)); return; }
      var bx = n.closest ? n.closest('[data-bx]') : null;
      if (bx && view.contains(bx) && X()) { X().onClick(bx.getAttribute('data-bx'), bx, ev); return; }
      var pcb = n.closest ? n.closest('[data-pc]') : null;
      if (pcb && view.contains(pcb)) { closeSheet(); proceedPay(pcb.getAttribute('data-pc')); return; }
      var a = n.closest ? n.closest('[data-bk]') : null;
      if (!a) return;
      var act = a.getAttribute('data-bk');
      if (act === 'reg-start') { st.regStep = 1; render(); }
      else if (act === 'reg-done') { st.regStep = 0; st.tab = 'home'; render(); }
      else if (act === 'card') { st.cardShown = !st.cardShown; if (st.unlocked && st.tab === 'home') renderHome(); }
      else if (act === 'cat-back') { st.cat = null; render(); }
      else if (act === 'paid-done') { st.tab = 'home'; render(); }
      else if (act === 'close') { closeSheet(); st.pay = null; st.pend = null; }
      else if (act === 'custom-pay') {
        var who = ($('[data-bp="bk-payee"]').value || '').trim(), amt = P().parseUnits($('[data-bp="bk-amt"]').value);
        var fe = $('[data-bp="bk-ferr"]');
        if (!who || !amt) { fe.textContent = t('bkNeedPayee'); return; }
        fe.textContent = '';
        startPay('other', who, amt);
      }
    });
  }

  function mount(c) {
    core = c;
    core.addI18n(I18N);
    view = core.addView('bank', html(), 'open-bank');
    if (!view) return;
    wire();
    core.translate(view);
    P().onReset(function () { st.pinDone = false; st.fidRun = false; st.unlocked = false; st.regStep = 0; st.regPin = ''; st.tab = 'home'; st.cat = null; st.page = null; st.cardShown = false; });
    P().onChange(function () { if (core.currentView() === 'bank') render(); });
    ud().onChange(function (key) { if ((key === 'bank' || key === '*') && core.currentView() === 'bank' && !st.pay && !st.cat && !st.page) render(); });
  }

  window.BeamPhone.bankUi = {
    st: st, setBody: setBody, render: render, toast: toast, catIcon: catIcon, fmt: fmt, startPay: startPay, completePay: completePay, bank: bank, credit: credit, debit: debit,
    pushTx: pushTx, cardsOf: cardsOf, selCard: selCard, cardById: cardById, cidOf: cidOf, curOf: curOf, fmtC: fmtC, conv: conv, mainIso: mainIso, proceedPay: proceedPay,
    limit: limitMinor, view: function () { return view; }, core: function () { return core; }, esc: esc, ICON: ICON, setSt: function (o) { for (var k in o) st[k] = o[k]; }
  };
  window.BeamPhone.bank = { isRegistered: registered, credit: credit, creditOnce: creditOnce, debit: debit, balance: function () { var b = bank(); return b ? b.bal : 0; }, cards: function () { var b = bank(); return b ? cardsOf(b) : []; },
    // for the taxi app: the list of cards to choose from, and whether a card can cover an amount (phone's currency)
    cardList: function () { var b = bank(); return b ? cardsOf(b).map(function (c) { return { id: cidOf(c), last4: c.card.num.slice(-4), cur: P().regionByIso(curOf(c)).cur, bal: fmtC(c.bal, c), design: c.design || 'indigo' }; }) : []; },
    // an amount in the phone's currency, shown in the currency of the given card
    fmtFor: function (minor, cid) { var b = bank(); if (!b) return fmt(minor); var c = cardById(cid || 'main'); return fmtC(conv(minor, mainIso(), curOf(c)), c); },
    canPay: function (minor, cid) { var b = bank(); if (!b) return false; var c = cardById(cid || 'main'); return conv(minor, mainIso(), curOf(c)) <= c.bal; } };

  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: mount,
    onShow: function (name, prev) {
      if (!view) return;
      if (name === 'bank') {
        if (!registered()) st.regStep = 0;
        // the bank asks for Face ID again after half a minute away; the screen you were on stays
        if (st.unlocked && Date.now() - (st.leftAt || 0) > 30000) st.unlocked = false;
        render();
        if (X()) X().resume();
      } else if (prev === 'bank') { st.leftAt = Date.now(); st.cardShown = false; if (X()) X().pause(); }
    }
  });
})();
