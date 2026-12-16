// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/bankExtra.js -- the bigger screens of the Bank: card designs (premium ones are bought), taxes, speed-camera
// fines and the fuel / charging flow (find the nearest station, drive there by the phone's route, pay by the litre or kWh).
// bankApp.js owns the shell (PIN, tabs, payments); this file plugs pages into it through BeamPhone.bankX.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var I18N = {
    bxDesign: { ru: 'Дизайн карты', en: 'Card design' },
    bxBack: { ru: 'Назад', en: 'Back' },
    bxFree: { ru: 'Бесплатно', en: 'Free' },
    bxPremium: { ru: 'Премиум', en: 'Premium' },
    bxUse: { ru: 'Выбрать', en: 'Use' },
    bxUsed: { ru: 'Выбрано', en: 'In use' },
    bxBuy: { ru: 'Купить за {p}', en: 'Buy for {p}' },
    bxBought: { ru: 'Дизайн куплен', en: 'Design purchased' },
    bxDesignPay: { ru: 'Дизайн карты «{n}»', en: 'Card design “{n}”' },
    bxTaxT: { ru: 'Налоги', en: 'Taxes' },
    bxTaxDue: { ru: 'К оплате', en: 'Due' },
    bxTaxNone: { ru: 'Долгов нет', en: 'Nothing due' },
    bxTaxRate: { ru: 'Налог {r}% с заработка в Uber', en: '{r}% tax on your Uber earnings' },
    bxTaxDeadline: { ru: 'Оплатить до {d}', en: 'Pay by {d}' },
    bxTaxLate: { ru: 'Срок прошёл, начислена пеня 10%', en: 'Overdue: a 10% penalty was added' },
    bxTaxPay: { ru: 'Оплатить налог', en: 'Pay tax' },
    bxTaxPayTitle: { ru: 'Налог с заработка', en: 'Income tax' },
    bxTaxAccrued: { ru: 'Начислено всего', en: 'Accrued in total' },
    bxTaxPaid: { ru: 'Уплачено всего', en: 'Paid in total' },
    bxFinesT: { ru: 'Штрафы', en: 'Fines' },
    bxFinesNone: { ru: 'Штрафов нет', en: 'No fines' },
    bxFinesNoneS: { ru: 'Камеры фиксируют превышение скорости на дорогах карты.', en: 'Cameras on the map’s roads catch speeding.' },
    bxFineSpeed: { ru: 'Превышение: {s} км/ч (лимит {l})', en: 'Speeding: {s} km/h (limit {l})' },
    bxFineHalf: { ru: 'Скидка 50% ещё {h} ч', en: '50% off for {h} more h' },
    bxFineFull: { ru: 'Полная сумма', en: 'Full amount' },
    bxFineDouble: { ru: 'Просрочен: сумма удвоена', en: 'Overdue: doubled' },
    bxFinePay: { ru: 'Оплатить', en: 'Pay' },
    bxFinePaid: { ru: 'Оплаченные', en: 'Paid' },
    bxFuelT: { ru: 'Заправка', en: 'Fuel' },
    bxChargeT: { ru: 'Зарядка', en: 'Charging' },
    bxNoCar: { ru: 'Сядьте в машину, чтобы заправиться.', en: 'Get in a car to refuel.' },
    bxLooking: { ru: 'Ищем станции на карте…', en: 'Looking for stations on the map…' },
    bxNearest: { ru: 'Ближайшая заправка', en: 'Nearest fuel station' },
    bxNearestEv: { ru: 'Ближайшая станция зарядки', en: 'Nearest charging station' },
    bxAway: { ru: '{d} от вас', en: '{d} away' },
    bxRoute: { ru: 'Проложить маршрут', en: 'Route there' },
    bxOpenMap: { ru: 'Открыть карту', en: 'Open map' },
    bxDriving: { ru: 'Едем к станции', en: 'Heading to the station' },
    bxLeft: { ru: 'осталось {d}', en: '{d} left' },
    bxHere: { ru: 'Заправиться здесь', en: 'Refuel here' },
    bxHereEv: { ru: 'Зарядиться здесь', en: 'Charge here' },
    bxHereS: { ru: 'Выездная служба: цена ×1,5 и вызов {f}', en: 'Mobile service: price ×1.5 plus a {f} call-out fee' },
    bxNoStations: { ru: 'На этой карте нет оборудованных заправок.', en: 'This map has no equipped fuel stations.' },
    bxNoStationsEv: { ru: 'На этой карте нет станций зарядки.', en: 'This map has no charging stations.' },
    bxNoStationsS: { ru: 'Можно заправиться прямо здесь: приедет выездная служба.', en: 'You can refuel right here: a mobile service comes to you.' },
    bxAtStation: { ru: 'Вы на заправке', en: 'You’re at the station' },
    bxAtStationEv: { ru: 'Вы на станции зарядки', en: 'You’re at the charging station' },
    bxHereMode: { ru: 'Выездная служба', en: 'Mobile service' },
    bxTank: { ru: 'В баке', en: 'In the tank' },
    bxBattery: { ru: 'Заряд', en: 'Battery' },
    bxLitres: { ru: 'Сколько литров', en: 'How many litres' },
    bxKwh: { ru: 'Сколько кВт·ч', en: 'How many kWh' },
    bxL: { ru: 'л', en: 'L' },
    bxKwhU: { ru: 'кВт·ч', en: 'kWh' },
    bxPerL: { ru: 'за литр', en: 'per litre' },
    bxPerKwh: { ru: 'за кВт·ч', en: 'per kWh' },
    bxFull: { ru: 'Полный', en: 'Fill up' },
    bxFullTank: { ru: 'Бак уже полный', en: 'The tank is already full' },
    bxFullBat: { ru: 'Батарея уже заряжена', en: 'The battery is already full' },
    bxFuelType: { ru: 'Топливо', en: 'Fuel' },
    bxDiesel: { ru: 'Дизель', en: 'Diesel' },
    bxGasOnly: { ru: 'Для вашей машины подходит только дизельное топливо.', en: 'Your car runs on diesel only.' },
    bxTotal: { ru: 'К оплате', en: 'Total' },
    bxPayFuel: { ru: 'Оплатить и заправить', en: 'Pay and refuel' },
    bxPayCharge: { ru: 'Оплатить и зарядить', en: 'Pay and charge' },
    bxFilling: { ru: 'Заправляем…', en: 'Refuelling…' },
    bxFilled: { ru: 'Заправлено', en: 'Refuelled' },
    bxCharged: { ru: 'Заряжено', en: 'Charged' },
    bxFillFail: { ru: 'Не удалось изменить уровень топлива в машине. Деньги возвращены.', en: 'Could not change the car’s fuel level. Your money was returned.' },
    bxFuelPay: { ru: 'Топливо {t}, {a} {u}', en: 'Fuel {t}, {a} {u}' },
    bxChargePay: { ru: 'Зарядка {a} кВт·ч', en: 'Charging {a} kWh' },
    bxCallOut: { ru: 'выезд', en: 'call-out' },
    bxNewCard: { ru: 'Новая карта', en: 'New card' },
    bxTopUp: { ru: 'Пополнить', en: 'Top up' },
    bxPayWith: { ru: 'Оплатить картой', en: 'Pay with' },
    bxNewCardT: { ru: 'Новая карта', en: 'New card' },
    bxNewCardS: { ru: 'Выберите валюту карты. Её можно пополнять с других карт, курс считается автоматически.', en: 'Pick the card’s currency. Top it up from your other cards; the rate is applied automatically.' },
    bxIssue: { ru: 'Выпустить карту', en: 'Issue card' },
    bxIssued: { ru: 'Карта выпущена', en: 'Card issued' },
    bxTopUpT: { ru: 'Пополнение карты', en: 'Top up the card' },
    bxFromCard: { ru: 'Списать с карты', en: 'Take it from' },
    bxAmountFrom: { ru: 'Сумма списания', en: 'Amount to take' },
    bxWillGet: { ru: 'На карту придёт: {a}', en: 'The card gets: {a}' },
    bxDoTopUp: { ru: 'Перевести', en: 'Transfer' },
    bxTopUpDone: { ru: 'Карта пополнена', en: 'Card topped up' },
    bxBadAmt: { ru: 'Введите сумму, которая есть на карте', en: 'Enter an amount the card has' },
    bxNoOther: { ru: 'Сначала нужна ещё одна карта с деньгами.', en: 'You need another card with money first.' },
    bxTransferTo: { ru: 'Перевод на карту •••• {n}', en: 'Transfer to card •••• {n}' },
    bxTransferFrom: { ru: 'Перевод с карты •••• {n}', en: 'Transfer from card •••• {n}' },
    bxRepair: { ru: 'Ремонт автомобиля', en: 'Car repair' },
    bxRepairing: { ru: 'Чиним машину…', en: 'Repairing the car…' },
    bxRepaired: { ru: 'Автомобиль отремонтирован', en: 'The car is repaired' },
    bxRepairFail: { ru: 'Не удалось отремонтировать машину. Деньги возвращены.', en: 'Could not repair the car. Your money was returned.' },
    bxCamsShow: { ru: 'Камеры на дорогах', en: 'Speed cameras on the roads' },
    bxScanning: { ru: 'Сканируем карту…', en: 'Scanning the map…' }
  };

  var DESIGNS = [
    { k: 'indigo', ru: 'Индиго', en: 'Indigo', prem: false },
    { k: 'graphite', ru: 'Графит', en: 'Graphite', prem: false },
    { k: 'ocean', ru: 'Океан', en: 'Ocean', prem: false },
    { k: 'aurora', ru: 'Аврора', en: 'Aurora', prem: true },
    { k: 'sunset', ru: 'Закат', en: 'Sunset', prem: true },
    { k: 'gold', ru: 'Золото', en: 'Gold', prem: true },
    { k: 'obsidian', ru: 'Обсидиан', en: 'Obsidian', prem: true },
    { k: 'rose', ru: 'Розовое золото', en: 'Rose Gold', prem: true },
    { k: 'holo', ru: 'Голограмма', en: 'Holo', prem: true },
    { k: 'photo', ru: 'Своё фото', en: 'Your photo', prem: true }
  ];

  // ~ average pump prices. RU in roubles per litre; elsewhere the price of 95 in USD per litre, the other grades scale from it.
  var RU_FUEL = { '92': 58, '95': 63, '98': 76, '100': 82, 'dt': 69 }, RU_KWH = 18;
  var P95 = { US: 0.9, CA: 1.0, GB: 1.85, DE: 1.95, FR: 1.9, IT: 1.95, ES: 1.65, PL: 1.4, CZ: 1.55, TR: 1.0, UA: 1.3, KZ: 0.5, BR: 1.1, MX: 1.2, JP: 1.15, KR: 1.35, CN: 1.1, IN: 1.25, AU: 1.2 };
  var GRADE = { '92': 0.94, '95': 1, '98': 1.14, '100': 1.26, 'dt': 0.98 };
  var KWH = { US: 0.45, CA: 0.4, GB: 0.6, DE: 0.55, FR: 0.5, IT: 0.6, ES: 0.5, PL: 0.45, CZ: 0.5, TR: 0.3, UA: 0.35, KZ: 0.15, BR: 0.4, MX: 0.35, JP: 0.4, KR: 0.3, CN: 0.2, IN: 0.2, AU: 0.5 };

  var core = null, ui = null;
  var bx = { idx: 0, fx: null };

  function t(k) { return core ? core.t(k) : k; }
  function P() { return window.BeamPhone.profile; }
  function ud() { return window.BeamPhone.userData; }
  function W() { return window.BeamPhone.world; }
  function br() { return window.BeamPhone.bridge; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function lang() { return (core && core.lang && core.lang()) || 'en'; }
  function ru() { return lang() === 'ru'; }
  function fmt(m, o) { return P().fmt(m, o); }
  function dName(d) { return ru() ? d.ru : d.en; }
  function dist(m) { return m >= 1000 ? (m / 1000).toFixed(1) + (ru() ? ' км' : ' km') : Math.max(10, Math.round(m / 10) * 10) + (ru() ? ' м' : ' m'); }
  function bank() { return ud().get('bank', null); }
  function back() { return '<button type="button" class="bp-bk-bk" data-bx="page-back">' + ui.ICON.back + '<span>' + esc(t('bxBack')) + '</span></button>'; }

  // ---------------------------------------------------------------- card designs
  function designPrice() { return P().get() && P().get().region === 'RU' ? 30000 : P().fromUsd(5); }
  function owned(b) { return ((b.owned && b.owned.length) ? b.owned : ['indigo', 'graphite', 'ocean']).map(function (k) { return k === 'leopard' ? 'photo' : k; }); }
  function sel() { return ui.selCard(); }
  function isOwned(b, k) { return owned(b).indexOf(k) >= 0; }

  function miniCard(c, d) {
    var b = c;
    return '<div class="bp-bk-card bp-bk-mini" data-design="' + d.k + '"><div class="bp-bk-shine"></div>' +
      '<div class="bp-bk-cardtop"><span class="bp-bk-cardlogo">BeamBank</span><span class="bp-bk-visa">VISA</span></div>' +
      '<div class="bp-bk-chip"></div>' +
      '<div class="bp-bk-cardnum">•••• •••• •••• ' + esc(b.card.num.slice(-4)) + '</div>' +
      '<div class="bp-bk-cardbot"><span>' + esc(b.card.holder) + '</span><span>' + esc(b.card.exp) + '</span></div></div>';
  }

  function renderDesign() {
    var b = sel(), cur = (b.design === 'leopard' ? 'photo' : b.design) || 'indigo';
    if (bx.idxInit !== true) { bx.idx = Math.max(0, DESIGNS.map(function (d) { return d.k; }).indexOf(cur)); bx.idxInit = true; }
    var h = back() + '<div class="bp-bk-h2 bp-left">' + esc(t('bxDesign')) + '</div><div class="bp-bk-carousel" data-bp="bx-car">';
    DESIGNS.forEach(function (d, i) { h += '<div class="bp-bk-slide" data-i="' + i + '">' + miniCard(b, d) + '</div>'; });
    h += '</div><div class="bp-bk-dotsrow" data-bp="bx-dots">' + DESIGNS.map(function (d, n) { return '<button type="button" data-bx="design-go" data-i="' + n + '"></button>'; }).join('') + '</div>' +
      '<div class="bp-bk-dname" data-bp="bx-dname"></div><button class="bp-bk-btn" type="button" data-bx="design-act" data-bp="bx-dbtn"></button>';
    ui.setBody(h);
    var car = ui.view().querySelector('[data-bp="bx-car"]');
    var w = function () { var s = car.querySelector('.bp-bk-slide'); return s ? s.offsetWidth + 12 : 1; };
    requestAnimationFrame(function () { car.scrollLeft = bx.idx * w(); paintDesignInfo(); });
    P().dragScroll(car, { snap: w });
    var tm = 0;
    car.addEventListener('scroll', function () {
      clearTimeout(tm);
      tm = setTimeout(function () { var i = Math.max(0, Math.min(DESIGNS.length - 1, Math.round(car.scrollLeft / w()))); if (i !== bx.idx) { bx.idx = i; paintDesignInfo(); } }, 70);
    });
  }

  function paintDesignInfo() {
    var b = bank(), c = sel(), d = DESIGNS[bx.idx], v = ui.view();
    if (!b || !d || !v) return;
    var nm = v.querySelector('[data-bp="bx-dname"]'), btn = v.querySelector('[data-bp="bx-dbtn"]'), dots = v.querySelector('[data-bp="bx-dots"]');
    if (!nm) return;
    nm.innerHTML = esc(dName(d)) + ' <em class="' + (d.prem ? 'bp-prem' : '') + '">' + esc(t(d.prem ? 'bxPremium' : 'bxFree')) + '</em>';
    Array.prototype.forEach.call(dots.children, function (i, n) { i.classList.toggle('bp-on', n === bx.idx); });
    var cur = (c.design === 'leopard' ? 'photo' : c.design) || 'indigo', has = isOwned(b, d.k);
    btn.disabled = false;
    btn.classList.toggle('bp-sec', has && cur === d.k);
    if (has) { btn.textContent = t(cur === d.k ? 'bxUsed' : 'bxUse'); btn.disabled = cur === d.k; }
    else btn.textContent = t('bxBuy').replace('{p}', fmt(designPrice()));
  }

  function designAct() {
    var b = bank(), c = sel(), d = DESIGNS[bx.idx];
    if (!b || !d) return;
    if (isOwned(b, d.k)) { c.design = d.k; ud().touch('bank'); ud().flush(); paintDesignInfo(); return; }
    var target = ui.cidOf(c);
    ui.startPay('card', t('bxDesignPay').replace('{n}', dName(d)), designPrice(), function () {
      var bb = bank(); bb.owned = owned(bb).concat([d.k]); ui.cardById(target).design = d.k; ud().touch('bank'); ud().flush();
      ui.setSt({ page: 'design' }); ui.render(); ui.toast(t('bxBought'));
    });
  }

  // ---------------------------------------------------------------- more cards
  function renderNewCard() {
    var b = bank(), seen = {}, rows = '';
    P().regions.forEach(function (r) {
      if (seen[r.cur]) return; seen[r.cur] = 1;
      rows += '<button type="button" class="bp-bk-svc' + (bx.newIso === r.iso ? ' bp-on' : '') + '" data-bx="newcard-pick" data-iso="' + r.iso + '"><span class="bp-bk-svn">' + esc(r.cur) + ' · ' + esc(lang() === 'ru' ? r.ru : r.en) + '</span><span class="bp-bk-svp">' + esc(r.sym) + '</span></button>';
    });
    ui.setBody(back() + '<div class="bp-bk-h2 bp-left">' + esc(t('bxNewCardT')) + '</div><div class="bp-bk-s2">' + esc(t('bxNewCardS')) + '</div><div class="bp-bk-card2">' + rows + '</div>' +
      '<div class="bp-bk-foot"><button class="bp-bk-btn" type="button" data-bx="newcard-go"' + (bx.newIso ? '' : ' disabled') + '>' + esc(t('bxIssue')) + '</button></div>', '', true);
  }
  function issueCard() {
    var b = bank(); if (!b || !bx.newIso) return;
    if ((b.extra || []).length >= 4) return;
    var d = new Date(); d.setFullYear(d.getFullYear() + 4);
    var c = { id: P().uid('c'), card: { num: P().genCardNumber(), exp: String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getFullYear()).slice(-2), cvv: String(100 + Math.floor(Math.random() * 900)), holder: b.card.holder }, design: 'indigo', cur: bx.newIso, bal: 0, tx: [] };
    b.extra = (b.extra || []).concat([c]);
    ui.setSt({ sel: c.id, page: null, tab: 'home' });
    ud().touch('bank'); ud().flush();
    bx.newIso = null;
    ui.render(); ui.toast(t('bxIssued'));
  }

  function renderTopUp() {
    var b = bank(), to = sel(), others = ui.cardsOf(b).filter(function (c) { return c !== to; });
    if (!others.length) { ui.setBody(back() + '<div class="bp-bk-empty"><b>' + esc(t('bxNoOther')) + '</b></div>', '', true); return; }
    if (!bx.from || !others.some(function (c) { return ui.cidOf(c) === bx.from; })) bx.from = ui.cidOf(others[0]);
    var from = ui.cardById(bx.from);
    var h = back() + '<div class="bp-bk-h2 bp-left">' + esc(t('bxTopUpT')) + '</div><div class="bp-bk-lab">' + esc(t('bxFromCard')) + '</div><div class="bp-bk-paycards">';
    others.forEach(function (c) {
      h += '<button type="button" class="bp-bk-paycard' + (ui.cidOf(c) === bx.from ? ' bp-on' : '') + '" data-bx="topup-from" data-id="' + esc(ui.cidOf(c)) + '"><span class="bp-bk-pcd" data-design="' + esc(c.design || 'indigo') + '"></span><span class="bp-bk-pcm"><b>•••• ' + esc(c.card.num.slice(-4)) + ' · ' + esc(P().regionByIso(ui.curOf(c)).cur) + '</b><small>' + ui.fmtC(c.bal, c) + '</small></span></button>';
    });
    h += '</div><div class="bp-bk-lab">' + esc(t('bxAmountFrom')) + ' (' + esc(P().regionByIso(ui.curOf(from)).sym) + ')</div><input class="bp-bk-input" data-bp="bx-tamt" type="text" maxlength="12" spellcheck="false" autocomplete="off" />' +
      '<div class="bp-bk-hint" data-bp="bx-tget"> </div><div class="bp-bk-err" data-bp="bx-terr"></div><button class="bp-bk-btn" type="button" data-bx="topup-go">' + esc(t('bxDoTopUp')) + '</button>';
    ui.setBody(h, '', true);
    var inp = ui.view().querySelector('[data-bp="bx-tamt"]');
    inp.addEventListener('input', function () {
      var a = P().parseUnits(inp.value), g = ui.view().querySelector('[data-bp="bx-tget"]');
      g.textContent = a ? t('bxWillGet').replace('{a}', ui.fmtC(ui.conv(a, ui.curOf(from), ui.curOf(to)), to)) : ' ';
    });
  }
  function doTopUp() {
    var to = sel(), from = ui.cardById(bx.from), v = ui.view(), err = v.querySelector('[data-bp="bx-terr"]');
    var a = P().parseUnits(v.querySelector('[data-bp="bx-tamt"]').value);
    if (!a || a > from.bal || from === to) { err.textContent = t('bxBadAmt'); return; }
    var got = ui.conv(a, ui.curOf(from), ui.curOf(to));
    from.bal -= a; ui.pushTx(from, { type: 'out', cat: 'card', title: t('bxTransferTo').replace('{n}', to.card.num.slice(-4)), amt: a });
    to.bal += got; ui.pushTx(to, { type: 'in', cat: 'card', title: t('bxTransferFrom').replace('{n}', from.card.num.slice(-4)), amt: got });
    ud().touch('bank'); ud().flush();
    ui.setSt({ page: null }); ui.render(); ui.toast(t('bxTopUpDone'));
  }

  // ---------------------------------------------------------------- the hidden developer panel (ten quick taps on the Payments tab)
  var tapN = 0, tapAt = 0;
  function tabTap() {
    var n = Date.now();
    if (n - tapAt > 1500) tapN = 0;
    tapAt = n; tapN++;
    if (tapN >= 10) { tapN = 0; ui.setSt({ tab: 'pay', cat: null }); openPage('dev'); }
  }
  function renderDev() {
    var b = bank(), list = ui.cardsOf(b);
    if (!bx.dcid || !list.some(function (c) { return ui.cidOf(c) === bx.dcid; })) bx.dcid = 'main';
    var u = ud().get('uber', null) || {};
    var h = back() + '<div class="bp-bk-h2 bp-left">Dev</div><div class="bp-bk-paycards">';
    list.forEach(function (c) {
      h += '<button type="button" class="bp-bk-paycard' + (ui.cidOf(c) === bx.dcid ? ' bp-on' : '') + '" data-bx="dev-card" data-id="' + esc(ui.cidOf(c)) + '"><span class="bp-bk-pcd" data-design="' + esc(c.design || 'indigo') + '"></span><span class="bp-bk-pcm"><b>•••• ' + esc(c.card.num.slice(-4)) + ' · ' + esc(P().regionByIso(ui.curOf(c)).cur) + '</b><small>' + ui.fmtC(c.bal, c) + '</small></span></button>';
    });
    h += '</div><div class="bp-bk-lab">Amount</div><input class="bp-bk-input" data-bp="dv-amt" type="text" maxlength="14" spellcheck="false" autocomplete="off" />' +
      '<div class="bp-bk-pills"><button type="button" class="bp-bk-pill" data-bx="dev-add">+ Add</button><button type="button" class="bp-bk-pill" data-bx="dev-set">= Set</button><button type="button" class="bp-bk-pill" data-bx="dev-sub">− Take</button></div>' +
      '<div class="bp-bk-lab">Uber</div><div class="bp-bk-pills"><button type="button" class="bp-bk-pill" data-bx="dev-uw">+ Wallet</button><button type="button" class="bp-bk-pill" data-bx="dev-trips">Set trips</button></div>' +
      '<div class="bp-bk-lab">Other</div><div class="bp-bk-pills bp-wrap"><button type="button" class="bp-bk-pill" data-bx="dev-designs">All designs</button><button type="button" class="bp-bk-pill" data-bx="dev-debts">Clear tax + fines</button><button type="button" class="bp-bk-pill" data-bx="dev-hist">Clear history</button><button type="button" class="bp-bk-pill" data-bx="dev-cams">' + (W().camsOn() ? 'Cameras: on' : 'Cameras: off') + '</button></div>';
    ui.setBody(h, '', true);
  }
  function devAmount() { var v = ui.view().querySelector('[data-bp="dv-amt"]'); return P().parseUnits(v ? v.value : ''); }
  function devAct(act, el) {
    var c = ui.cardById(bx.dcid), a = devAmount();
    if (act === 'dev-card') { bx.dcid = el.getAttribute('data-id'); renderDev(); return; }
    if (act === 'dev-add' && a) { c.bal += a; ui.pushTx(c, { type: 'in', cat: 'other', title: 'Dev', amt: a }); }
    else if (act === 'dev-set' && a) { c.bal = a; }
    else if (act === 'dev-sub' && a) { c.bal = Math.max(0, c.bal - a); }
    else if (act === 'dev-uw' && a) { var u = ud().get('uber', null); if (u) { u.wallet += ui.conv(a, ui.curOf(c), ui.mainIso()); ud().touch('uber'); } }
    else if (act === 'dev-trips') { var u2 = ud().get('uber', null); var n = parseInt((ui.view().querySelector('[data-bp="dv-amt"]') || {}).value, 10); if (u2 && n >= 0) { u2.trips = n; ud().touch('uber'); } }
    else if (act === 'dev-designs') { bank().owned = DESIGNS.map(function (d) { return d.k; }); }
    else if (act === 'dev-debts') { var tx = W().tax(); tx.due = 0; tx.since = 0; tx.penalized = false; ud().touch('tax'); W().fines().forEach(function (f) { if (!f.paidAt) f.paidAt = Date.now(); }); ud().touch('fines'); }
    else if (act === 'dev-hist') { c.tx = []; }
    else if (act === 'dev-cams') { W().setCams(!W().camsOn()); }
    ud().touch('bank'); ud().flush(); renderDev();
  }

  // ---------------------------------------------------------------- car repair
  function carValue() { var v = W().vehicle(); return v && v.value ? +v.value : 0; }
  // a flat price: 100 roubles, the same amount converted into the other currencies
  function repairPrice() { return P().fromUsd(100 / 90); }
  function startRepair() {
    br().world('vehicleInfo');                // keep the price in step with the car
    ui.startPay('auto', t('bxRepair'), repairPrice(), function (took) {
      bx.repair = { paid: took, card: ui.st.lastCard };
      ui.setBody('<div class="bp-bk-center"><div class="bp-bk-s">' + esc(t('bxRepairing')) + '</div></div>');
      br().world('repair');
      bx.repairTm = setTimeout(function () { if (bx.repair) { repairResult(false); } }, 5000);
    });
  }
  function repairResult(ok) {
    var r = bx.repair; if (!r) return; bx.repair = null; clearTimeout(bx.repairTm);
    if (!ok) { ui.credit(r.paid, 'auto', t('bxRepairFail').split('.')[0], r.card); ui.toast(t('bxRepairFail')); ui.setSt({ page: null, cat: null }); ui.render(); return; }
    var c = ui.cardById(r.card), b = bank();
    ui.setBody('<div class="bp-bk-center"><div class="bp-bk-okc">' + ui.ICON.check + '</div><div class="bp-bk-h">' + esc(t('bxRepaired')) + '</div><div class="bp-bk-bigamt">' + fmt(r.paid) + '</div></div>' +
      '<div class="bp-bk-foot"><button class="bp-bk-btn" type="button" data-bx="fuel-done">' + esc(core.t('bkDone')) + '</button></div>', 'bp-bk-receipt');
  }

  // ---------------------------------------------------------------- taxes
  function renderTax() {
    var tx = W().tax(), rate = W().taxRate(), due = tx.due;
    var sub;
    if (due <= 0) sub = t('bxTaxNone');
    else {
      var dl = W().taxDueAt(tx), late = Date.now() > dl;
      var ds; try { ds = new Date(dl).toLocaleDateString(lang(), { day: 'numeric', month: 'long' }); } catch (e) { ds = ''; }
      sub = late ? t('bxTaxLate') : t('bxTaxDeadline').replace('{d}', ds);
    }
    var h = back() + '<div class="bp-bk-h2 bp-left">' + esc(t('bxTaxT')) + '</div>' +
      '<div class="bp-bk-statbox"><span>' + esc(t('bxTaxDue')) + '</span><b>' + fmt(due) + '</b><em>' + esc(sub) + '</em></div>' +
      '<button class="bp-bk-btn" type="button" data-bx="tax-pay"' + (due <= 0 ? ' disabled' : '') + '>' + esc(t('bxTaxPay')) + '</button>' +
      '<div class="bp-bk-hint">' + esc(t('bxTaxRate').replace('{r}', rate)) + '</div>' +
      '<div class="bp-bk-card2 bp-bk-rc"><div class="bp-bk-rrow"><span>' + esc(t('bxTaxAccrued')) + '</span><b>' + fmt(tx.accrued) + '</b></div><div class="bp-bk-rrow"><span>' + esc(t('bxTaxPaid')) + '</span><b>' + fmt(tx.paid) + '</b></div></div>';
    ui.setBody(h);
  }

  // ---------------------------------------------------------------- fines
  function renderFines() {
    var all = W().fines(), un = all.filter(function (f) { return !f.paidAt; }), pd = all.filter(function (f) { return f.paidAt; }).slice(0, 5);
    var h = back() + '<div class="bp-bk-h2 bp-left">' + esc(t('bxFinesT')) + '</div>' +
      '<div class="bp-bk-card2 bp-bk-camrow"><span>' + esc(t('bxCamsShow')) + '</span><button class="bp-theme-toggle" type="button" data-bx="cams-toggle" data-on="' + (W().camsOn() ? 1 : 0) + '"><span class="bp-theme-toggle-knob"></span></button></div>';
    if (!un.length) h += '<div class="bp-bk-empty"><b>' + esc(t('bxFinesNone')) + '</b><span>' + esc(t('bxFinesNoneS')) + '</span></div>';
    else {
      h += '<div class="bp-bk-card2">';
      un.forEach(function (f) {
        var age = Date.now() - f.ts, note;
        if (age < 2 * 86400000) note = t('bxFineHalf').replace('{h}', Math.max(1, Math.ceil((2 * 86400000 - age) / 3600000)));
        else if (age < 5 * 86400000) note = t('bxFineFull'); else note = t('bxFineDouble');
        h += '<div class="bp-bk-fine"><div class="bp-bk-txm"><div class="bp-bk-txt">' + esc(t('bxFineSpeed').replace('{s}', f.speed).replace('{l}', f.limit)) + '</div><div class="bp-bk-txs">' + esc(note) + '</div></div>' +
          '<button type="button" class="bp-bk-fpay" data-bx="fine-pay" data-id="' + esc(f.id) + '">' + esc(t('bxFinePay')) + ' ' + fmt(W().fineNow(f)) + '</button></div>';
      });
      h += '</div>';
    }
    if (pd.length) {
      h += '<div class="bp-bk-sec">' + esc(t('bxFinePaid')) + '</div><div class="bp-bk-card2">';
      pd.forEach(function (f) { h += '<div class="bp-bk-fine"><div class="bp-bk-txm"><div class="bp-bk-txt">' + esc(t('bxFineSpeed').replace('{s}', f.speed).replace('{l}', f.limit)) + '</div></div><div class="bp-bk-txa">' + fmt(f.paid || 0) + '</div></div>'; });
      h += '</div>';
    }
    ui.setBody(h);
  }

  // ---------------------------------------------------------------- fuel / charging
  function newFx() { return { stage: 'init', ev: false, tank: null, kindCode: 1, stations: null, scanning: true, routed: false, d: null, at: false, here: false, grade: '95', amount: 0, max: 0, timer: 0, filling: false, askedInfo: false }; }

  function openFuel() {
    var fx = bx.fx = newFx();
    ui.setSt({ page: 'fuel' });
    ui.render();
    br() && br().world && br().world('fuelInfo');
    startPoll();
  }

  function startPoll() {
    var fx = bx.fx; if (!fx) return;
    stopPoll();
    fx.timer = setInterval(function () {
      if (!bx.fx || ui.st.page !== 'fuel') { stopPoll(); return; }
      if (bx.fx.info && bx.fx.info.ok) br().world('fuelScan', bx.fx.ev ? 2 : 1);
      else br().world('fuelInfo');
    }, 2500);
  }
  function stopPoll() { if (bx.fx && bx.fx.timer) { clearInterval(bx.fx.timer); bx.fx.timer = 0; } }

  function priceUnit(grade) {
    var p = P().get(), iso = (p && p.region) || 'US';
    if (grade === 'kwh') return iso === 'RU' ? Math.round(RU_KWH * 100) : P().fromUsd(KWH[iso] || 0.4);
    if (iso === 'RU') return Math.round(RU_FUEL[grade] * 100);
    return P().fromUsd((P95[iso] || 1.1) * GRADE[grade]);
  }

  function readInfo(d) {
    var fx = bx.fx; if (!fx) return;
    fx.info = d;
    if (!d.ok) { fx.tank = null; return; }
    var tanks = d.tanks || [], fuelT = null, evT = null, el = d.el || {};
    tanks.forEach(function (k) {
      var kind = String(k.kind || '').toLowerCase();
      if (kind.indexOf('electric') >= 0) { if (!evT) evT = k; } else if (!fuelT) fuelT = k;
    });
    var tk = fuelT || evT;
    fx.ev = !fuelT && !!evT;
    var kindStr = tk ? String(tk.kind || 'gasoline').toLowerCase() : 'gasoline';
    // the level: what the car's own fuel gauge shows comes first, the storage fields are only a fallback
    var gauge = (typeof el.fuel === 'number' && el.fuel >= 0 && el.fuel <= 1.0001) ? el.fuel : -1;
    var raw = tk && tk.raw >= 0 ? Math.min(1, tk.raw) : -1, alt = tk && tk.alt >= 0 ? Math.min(1, tk.alt) : -1;
    // a battery is read from its stored energy first, a tank from the car's fuel gauge
    var ratio = fx.ev ? (raw >= 0 ? raw : (gauge >= 0 ? gauge : (alt >= 0 ? alt : 0.3))) : (gauge >= 0 ? gauge : (raw >= 0 ? raw : (alt >= 0 ? alt : 0.3)));
    var cap;
    if (fx.ev) cap = (tk && tk.capJ > 1e6) ? tk.capJ / 3.6e6 : (tk && tk.cap > 0 ? tk.cap : 60);
    else cap = (typeof el.cap === 'number' && el.cap > 0) ? el.cap : (tk && tk.cap > 0 ? tk.cap : 50);
    fx.tank = { ratio: ratio, cap: cap, kind: kindStr };
    fx.kindCode = fx.ev ? 3 : (kindStr.indexOf('diesel') >= 0 ? 2 : 1);
    fx.grade = fx.ev ? 'kwh' : (fx.kindCode === 2 ? 'dt' : (fx.grade === 'dt' || fx.grade === 'kwh' ? '95' : fx.grade));
    var free = fx.tank.cap * (1 - fx.tank.ratio);
    fx.max = Math.floor(free);
    if (!fx.amount || fx.amount > fx.max) fx.amount = fx.max;
    if (fx.stage === 'init') { fx.stage = 'find'; br().world('fuelScan', fx.ev ? 2 : 1); }
  }

  function onWorld(d) {
    var fx = bx.fx;
    if (d.type === 'finfo' && fx) {
      readInfo(d);
      if (fx.verify) {
        // the write went through only if the level read back is where we put it
        var vf = fx.verify, now = fx.tank ? fx.tank.ratio : -1, gain = now - (fx.before || 0), want = vf.expected - (fx.before || 0);
        var good = !d.ok || !fx.tank || now >= vf.expected - 0.06 || (want > 0 && gain >= 0.4 * want);
        if (good) { fx.verify = null; fillDone(); }
        else if (vf.tries < 1) { vf.tries++; setTimeout(function () { if (fx.verify) br().world('fuelInfo'); }, 1600); }
        else { fx.verify = null; fillFailed(); }
        return;
      }
      refreshFuel();
    }
    else if (d.type === 'stations' && fx) {
      fx.scanning = !!d.scanning; fx.stations = d.list || []; fx.total = d.total || 0; fx.at = !!d.at;
      if (fx.stage === 'pump' && !fx.here && !fx.at) fx.stage = 'find';
      if (fx.stage !== 'pump') refreshFuel();
    } else if (d.type === 'ftick' && fx) {
      fx.d = d.d; fx.route = d.route; var was = fx.at; fx.at = !!d.at;
      if (ui.st.page === 'fuel') {
        var el = ui.view().querySelector('[data-bp="bx-left"]');
        if (el && !fx.at) el.textContent = t('bxLeft').replace('{d}', dist(fx.route > 0 ? fx.route : fx.d));
        if (fx.at && !was && fx.stage === 'find') renderFuel();
      }
    } else if (d.type === 'ffill' && fx && fx.filling) {
      fx.filling = false; clearTimeout(fx.fillTm);
      if (d.ok) { fx.verify = { expected: fx.expected, tries: 0 }; setTimeout(function () { if (fx.verify) br().world('fuelInfo'); }, 900); fx.verifyTm = setTimeout(function () { if (fx.verify) { fx.verify = null; fillFailed(); } }, 7000); }
      else fillFailed();
    } else if (d.type === 'repaired') { repairResult(!!d.ok); }
    else if (d.type === 'reset') { if (bx.fx) { stopPoll(); } }
  }

  function fuelSig() {
    var fx = bx.fx; if (!fx) return '';
    var near = fx.stations && fx.stations[0];
    return JSON.stringify([fx.stage, fx.at, fx.scanning, fx.total, near && near.id, fx.routed, fx.tank && Math.round(fx.tank.ratio * 100), fx.here, fx.max, fx.ev, !!fx.info, fx.info && fx.info.ok, near && Math.round(near.d / 25)]);
  }
  function refreshFuel() {
    var fx = bx.fx; if (!fx || ui.st.page !== 'fuel' || fx.filling) return;
    var sg = fuelSig();
    if (sg === fx.sig) return;
    renderFuel();
  }
  function renderFuel() {
    var fx = bx.fx; if (!fx) return;
    fx.sig = fuelSig();
    var ev = fx.ev, T = ev ? 'bxChargeT' : 'bxFuelT';
    var h = back() + '<div class="bp-bk-h2 bp-left">' + esc(t(T)) + '</div>';
    if (!fx.info) { ui.setBody(h + '<div class="bp-bk-center bp-bk-top0"><div class="bp-bk-s">' + esc(t('bxLooking')) + '</div></div>'); return; }
    if (!fx.info.ok || !fx.tank) { ui.setBody(h + '<div class="bp-bk-empty"><b>' + esc(t('bxNoCar')) + '</b></div>'); return; }
    var pct = Math.round(fx.tank.ratio * 100);
    h += '<div class="bp-bk-statbox bp-sm"><span>' + esc(t(ev ? 'bxBattery' : 'bxTank')) + '</span><b>' + pct + '%</b><em>' + Math.round(fx.tank.ratio * fx.tank.cap) + ' / ' + Math.round(fx.tank.cap) + ' ' + esc(t(ev ? 'bxKwhU' : 'bxL')) + '</em><div class="bp-bk-track"><i style="width:' + pct + '%;background:' + (ev ? '#30d158' : '#ff9f0a') + '"></i></div></div>';
    var atSt = fx.at, pump = (fx.stage === 'pump') || atSt || fx.here;
    if (pump) { ui.setBody(h + pumpHtml(), '', true); bindPump(); return; }

    // not at a station: the nearest one, a route to it, or "no stations on this map"
    if (fx.scanning && !fx.stations) { ui.setBody(h + '<div class="bp-bk-s2">' + esc(t('bxScanning')) + '</div>'); return; }
    var near = fx.stations && fx.stations[0];
    if (!near) {
      h += '<div class="bp-bk-empty"><b>' + esc(t(ev ? 'bxNoStationsEv' : 'bxNoStations')) + '</b><span>' + esc(t('bxNoStationsS')) + '</span></div>';
    } else {
      h += '<div class="bp-bk-card2 bp-bk-stn"><div class="bp-bk-txm"><div class="bp-bk-txt">' + esc(t(ev ? 'bxNearestEv' : 'bxNearest')) + '</div>' +
        '<div class="bp-bk-txs" data-bp="bx-left">' + esc(fx.routed ? t('bxLeft').replace('{d}', dist(fx.route > 0 ? fx.route : (fx.d || near.d))) : t('bxAway').replace('{d}', dist(near.d))) + '</div></div></div>' +
        '<button class="bp-bk-btn" type="button" data-bx="route" data-id="' + near.id + '">' + esc(t(fx.routed ? 'bxOpenMap' : 'bxRoute')) + '</button>';
    }
    h += '<button class="bp-bk-btn bp-sec" type="button" data-bx="here">' + esc(t(ev ? 'bxHereEv' : 'bxHere')) + '</button><div class="bp-bk-hint">' + esc(t('bxHereS').replace('{f}', fmt(callOutFee()))) + '</div>';
    ui.setBody(h, '', true);
  }

  function callOutFee() { return P().fromUsd(6); }
  function unitPrice() { var fx = bx.fx; var p = priceUnit(fx.grade); return fx.here ? Math.round(p * 1.5) : p; }
  function total() { var fx = bx.fx; return Math.round(fx.amount * unitPrice()) + (fx.here ? callOutFee() : 0); }

  function pumpHtml() {
    var fx = bx.fx, ev = fx.ev, u = t(ev ? 'bxKwhU' : 'bxL');
    var h = '<div class="bp-bk-pumphead">' + esc(fx.here ? t('bxHereMode') : t(ev ? 'bxAtStationEv' : 'bxAtStation')) + '</div>';
    if (fx.max < 1) return h + '<div class="bp-bk-empty"><b>' + esc(t(ev ? 'bxFullBat' : 'bxFullTank')) + '</b></div>';
    if (!ev) {
      h += '<div class="bp-bk-lab">' + esc(t('bxFuelType')) + '</div><div class="bp-bk-chips">';
      var grades = fx.kindCode === 2 ? ['dt'] : ['92', '95', '98', '100'];
      grades.forEach(function (g) {
        h += '<button type="button" class="bp-bk-chip2' + (fx.grade === g ? ' bp-on' : '') + '" data-bx="grade" data-g="' + g + '"><b>' + (g === 'dt' ? esc(t('bxDiesel')) : g) + '</b><span>' + fmt(fx.here ? Math.round(priceUnit(g) * 1.5) : priceUnit(g)) + '</span></button>';
      });
      h += '</div>' + (fx.kindCode === 2 ? '<div class="bp-bk-hint">' + esc(t('bxGasOnly')) + '</div>' : '');
    }
    h += '<div class="bp-bk-lab">' + esc(t(ev ? 'bxKwh' : 'bxLitres')) + '</div>' +
      '<div class="bp-bk-slr"><b data-bp="bx-amt">' + fx.amount + '</b><span>' + esc(u) + '</span><button type="button" class="bp-bk-allbtn" data-bx="fillall">' + esc(t('bxFull')) + '</button></div>' +
      '<div class="bp-bk-slrow"><button type="button" class="bp-bk-step" data-bx="amt-minus">−</button><div class="bp-bk-slider" data-bp="bx-range"><i class="bp-bk-sfill"></i><b class="bp-bk-sthumb"></b></div><button type="button" class="bp-bk-step" data-bx="amt-plus">+</button></div>' +
      '<div class="bp-bk-card2 bp-bk-rc"><div class="bp-bk-rrow"><span data-bp="bx-unitp"></span><b data-bp="bx-pp"></b></div>' +
      (fx.here ? '<div class="bp-bk-rrow"><span>' + esc(t('bxCallOut')) + '</span><b>' + fmt(callOutFee()) + '</b></div>' : '') +
      '<div class="bp-bk-rrow bp-tot"><span>' + esc(t('bxTotal')) + '</span><b data-bp="bx-total"></b></div></div>' +
      '<button class="bp-bk-btn" type="button" data-bx="fuel-pay">' + esc(t(ev ? 'bxPayCharge' : 'bxPayFuel')) + '</button>';
    return h;
  }

  function paintTotals() {
    var fx = bx.fx, v = ui.view(); if (!fx || !v) return;
    var a = v.querySelector('[data-bp="bx-amt"]'), pp = v.querySelector('[data-bp="bx-pp"]'), tt = v.querySelector('[data-bp="bx-total"]'), up = v.querySelector('[data-bp="bx-unitp"]');
    if (a) a.textContent = fx.amount;
    if (pp) pp.textContent = fmt(unitPrice());
    if (up) up.textContent = t(fx.ev ? 'bxPerKwh' : 'bxPerL');
    if (tt) tt.textContent = fmt(total());
  }
  // A slider made of plain elements: the game's browser often ignores the mouse on a native range input inside the scaled phone.
  function setAmount(v) {
    var fx = bx.fx; if (!fx) return;
    fx.amount = Math.max(1, Math.min(fx.max, Math.round(v)));
    paintSlider(); paintTotals();
  }
  function paintSlider() {
    var fx = bx.fx, sl = ui.view().querySelector('[data-bp="bx-range"]'); if (!fx || !sl) return;
    var f = fx.max > 1 ? (fx.amount - 1) / (fx.max - 1) : 1;
    sl.querySelector('.bp-bk-sfill').style.width = (f * 100) + '%';
    sl.querySelector('.bp-bk-sthumb').style.left = (f * 100) + '%';
  }
  var sliding = null;
  function slideTo(e) {
    var fx = bx.fx; if (!fx || !sliding) return;
    var r = sliding.getBoundingClientRect();
    var f = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    setAmount(1 + f * (fx.max - 1));
  }
  var sliderWired = false;
  function bindPump() {
    var v = ui.view(), sl = v.querySelector('[data-bp="bx-range"]');
    paintTotals(); paintSlider();
    if (!sliderWired) {
      sliderWired = true;
      window.addEventListener('mousemove', function (e) { if (sliding) { slideTo(e); e.preventDefault(); } }, true);
      window.addEventListener('mouseup', function () { sliding = null; }, true);
    }
    if (sl) sl.addEventListener('mousedown', function (e) { sliding = sl; slideTo(e); e.preventDefault(); });
  }

  function payFuel() {
    var fx = bx.fx; if (!fx || fx.amount < 1 || fx.filling) return;
    var title = fx.ev ? t('bxChargePay').replace('{a}', fx.amount) : t('bxFuelPay').replace('{t}', fx.grade === 'dt' ? t('bxDiesel') : fx.grade).replace('{a}', fx.amount).replace('{u}', t('bxL'));
    var sum = total();
    ui.startPay('fuel', title, sum, function (took) {
      fx.filling = true; fx.paid = took; fx.paidTitle = title; fx.card = ui.st.lastCard; fx.before = fx.tank.ratio;
      var ratio = Math.min(1, fx.tank.ratio + fx.amount / fx.tank.cap);
      fx.expected = ratio;
      ui.setBody(back().replace('data-bx="page-back"', 'data-bx="noop"') + '<div class="bp-bk-center"><div class="bp-bk-s">' + esc(t('bxFilling')) + '</div></div>');
      br().world('fuelFill', fx.kindCode, ratio);
      fx.fillTm = setTimeout(function () { if (fx.filling) { fx.filling = false; fillFailed(); } }, 4500);
    });
  }

  function fillDone() {
    var fx = bx.fx, b = ui.cardById(fx.card); clearTimeout(fx.verifyTm);
    var h = '<div class="bp-bk-center"><div class="bp-bk-okc">' + ui.ICON.check + '</div><div class="bp-bk-h">' + esc(t(fx.ev ? 'bxCharged' : 'bxFilled')) + '</div><div class="bp-bk-bigamt">' + fmt(fx.paid) + '</div>' +
      '<div class="bp-bk-card2 bp-bk-rc"><div class="bp-bk-rrow"><span>' + esc(fx.paidTitle) + '</span><b>' + fmt(-fx.paid) + '</b></div><div class="bp-bk-rrow"><span>' + esc(core.t('bkNewBal')) + '</span><b>' + ui.fmtC(b.bal, b) + '</b></div></div></div>' +
      '<div class="bp-bk-foot"><button class="bp-bk-btn" type="button" data-bx="fuel-done">' + esc(core.t('bkDone')) + '</button></div>';
    ui.setBody(h, 'bp-bk-receipt');
    br().world('fuelClear');
  }
  function fillFailed() {
    var fx = bx.fx;
    if (fx && fx.paid) ui.credit(fx.paid, 'fuel', t('bxFillFail').split('.')[0], fx.card);
    ui.toast(t('bxFillFail'));
    if (fx) { fx.stage = 'find'; br().world('fuelInfo'); }
    renderFuel();
  }

  // ---------------------------------------------------------------- shell hooks
  function openPage(k) {
    if (k === 'fuel') { openFuel(); return; }
    ui.setSt({ page: k }); ui.render();
  }
  function renderPage(k) {
    if (k === 'design') renderDesign();
    else if (k === 'tax') renderTax();
    else if (k === 'fine') renderFines();
    else if (k === 'fuel') renderFuel();
    else if (k === 'newcard') renderNewCard();
    else if (k === 'topup') renderTopUp();
    else if (k === 'dev') renderDev();
  }
  function leavePage() { stopPoll(); if (bx.fx) { try { br().world('fuelClear'); } catch (e) {} } bx.fx = null; bx.idxInit = false; }

  function onClick(act, el) {
    if (act === 'design-open') { bx.idxInit = false; openPage('design'); }
    else if (act === 'newcard-open') { bx.newIso = null; openPage('newcard'); }
    else if (act === 'newcard-pick') { bx.newIso = el.getAttribute('data-iso'); renderNewCard(); }
    else if (act === 'newcard-go') issueCard();
    else if (act === 'topup-open') { bx.from = null; openPage('topup'); }
    else if (act === 'topup-from') { bx.from = el.getAttribute('data-id'); renderTopUp(); }
    else if (act === 'topup-go') doTopUp();
    else if (act.indexOf('dev-') === 0) devAct(act, el);
    else if (act === 'cams-toggle') { W().setCams(!W().camsOn()); ui.setSt({ page: 'fine' }); ui.render(); }
    else if (act === 'page-back') { leavePage(); ui.setSt({ page: null }); ui.render(); }
    else if (act === 'design-act') designAct();
    else if (act === 'design-go') { var car = ui.view().querySelector('[data-bp="bx-car"]'), sl = car && car.querySelector('.bp-bk-slide'); if (car && sl) { bx.idx = +el.getAttribute('data-i'); try { car.scrollTo({ left: bx.idx * (sl.offsetWidth + 12), behavior: 'smooth' }); } catch (e) { car.scrollLeft = bx.idx * (sl.offsetWidth + 12); } paintDesignInfo(); } }
    else if (act === 'tax-pay') {
      var tx = W().tax();
      if (tx.due <= 0) return;
      ui.startPay('tax', t('bxTaxPayTitle'), tx.due, function () {
        // the amount is taken by startPay; the tax record is cleared here
        var tt = W().tax(); tt.paid += tx.due; tt.hist.unshift({ ts: Date.now(), amt: tx.due }); tt.due = 0; tt.since = 0; tt.penalized = false; tt.notifiedAt = 0;
        ud().touch('tax'); ud().flush(); ui.setSt({ page: 'tax' }); ui.render(); ui.toast(core.t('bkPaid'));
      });
    } else if (act === 'fine-pay') {
      var id = el.getAttribute('data-id'), f = W().fines().filter(function (x) { return x.id === id; })[0];
      if (!f) return;
      var due = W().fineNow(f);
      ui.startPay('fine', ru() ? 'Штраф за превышение скорости' : 'Speeding fine', due, function (took) {
        f.paidAt = Date.now(); f.paid = took; ud().touch('fines'); ud().flush(); ui.setSt({ page: 'fine' }); ui.render(); ui.toast(core.t('bkPaid'));
      });
    } else if (act === 'route') {
      var fx = bx.fx; if (!fx) return;
      if (fx.routed) { core.showView('maps'); return; }
      fx.routed = true; br().world('fuelRoute', fx.ev ? 2 : 1, +el.getAttribute('data-id')); renderFuel(); core.showView('maps');
    } else if (act === 'here') { var f2 = bx.fx; if (f2) { f2.here = true; f2.stage = 'pump'; renderFuel(); } }
    else if (act === 'grade') { bx.fx.grade = el.getAttribute('data-g'); renderFuel(); }
    else if (act === 'fillall') setAmount(bx.fx.max);
    else if (act === 'amt-minus') setAmount(bx.fx.amount - 1);
    else if (act === 'amt-plus') setAmount(bx.fx.amount + 1);
    else if (act === 'fuel-pay') payFuel();
    else if (act === 'fuel-done') { leavePage(); ui.setSt({ page: null, tab: 'home' }); ui.render(); }
  }

  function badge(k) {
    if (k === 'tax') { var d = W().tax().due; return d > 0 ? fmt(d) : ''; }
    if (k === 'fine') { var n = W().unpaidFines().length; return n ? String(n) : ''; }
    return '';
  }

  // the player's own card picture: put it in the mod's cards folder as photo.png / photo.jpg
  function probePhoto() {
    var base = '/ui/modules/apps/BeamPhone/cards/photo.', exts = ['png', 'jpg', 'jpeg', 'webp'], i = 0;
    (function next() {
      if (i >= exts.length) return;
      var url = base + exts[i++], img = new Image();
      img.onload = function () { document.documentElement.style.setProperty('--bp-card-photo', 'url("' + url + '")'); };
      img.onerror = next;
      img.src = url;
    })();
  }

  function mount(c) {
    core = c; core.addI18n(I18N);
    probePhoto();
    ui = window.BeamPhone.bankUi;
    W().subscribe(onWorld);
    P().onReset(function () { leavePage(); });
    ud().onChange(function (key) { if ((key === 'tax' || key === 'fines') && ui.st.page && ui.st.page !== 'fuel' && ui.st.page !== 'design' && c.currentView() === 'bank') ui.render(); });
  }

  window.BeamPhone.bankX = {
    t: function (k) { return core ? core.t(k) : k; },
    tabTap: tabTap, repairPrice: repairPrice, startRepair: startRepair,
    openPage: openPage, renderPage: renderPage, leavePage: leavePage, onClick: onClick, badge: badge,
    pause: stopPoll, resume: function () { if (ui && ui.st.page === 'fuel' && bx.fx) startPoll(); }
  };

  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({ mount: mount });
})();
