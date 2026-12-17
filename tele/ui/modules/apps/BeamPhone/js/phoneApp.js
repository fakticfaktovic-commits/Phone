// BeamPhone :: js/phoneApp.js -- the Phone app: Recents, Contacts, Keypad (iOS 27 look).
// Only one number exists in the game: 911. Calls use the same call screen as the crash alert, with the same
// dispatcher. Every call (also a failed one) is written to the history, which is kept for good (userdata.js).
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var core = null, view = null;
  var st = { tab: 'recents', edit: false, missedOnly: false, search: false, q: '', number: '' };

  var I18N = {
    phTabRecents: { ru: 'Вызовы', en: 'Recents' },
    phTabContacts: { ru: 'Контакты', en: 'Contacts' },
    phTabKeypad: { ru: 'Клавиатура', en: 'Keypad' },
    phEdit: { ru: 'Изменить', en: 'Edit' },
    phDone: { ru: 'Готово', en: 'Done' },
    phContacts: { ru: 'Контакты', en: 'Contacts' },
    phCellular: { ru: 'сотовый', en: 'cellular' },
    phEmergency: { ru: 'Экстренные службы', en: 'Emergency Services' },
    phMyCard: { ru: 'Моя карточка', en: 'My Card' },
    phDriver: { ru: 'Водитель', en: 'Driver' },
    phSearch: { ru: 'Поиск', en: 'Search' },
    phNoRecents: { ru: 'Нет недавних вызовов', en: 'No Recent Calls' },
    phNoRecentsSub: { ru: 'Набрать 911 можно на клавиатуре', en: 'You can dial 911 on the keypad' },
    phNoResults: { ru: 'Ничего не найдено', en: 'No Results' },
    phCall: { ru: 'позвонить', en: 'call' },
    phYesterday: { ru: 'Вчера', en: 'Yesterday' },
    phFailedTitle: { ru: 'Вызов не удался', en: 'Call Failed' },
    phFailedText: { ru: 'Позвонить можно только на 911.', en: 'Only 911 can be called.' },
    phOk: { ru: 'OK', en: 'OK' },
    phMissedOnly: { ru: 'Только пропущенные', en: 'Missed only' },
    phDelete: { ru: 'Удалить', en: 'Delete' },
    phClear: { ru: 'Очистить', en: 'Clear' }
  };

  var LETTERS = {
    '1': ['', ''], '2': ['АБВГ', 'ABC'], '3': ['ДЕЖЗ', 'DEF'], '4': ['ИЙКЛ', 'GHI'], '5': ['МНОП', 'JKL'],
    '6': ['РСТУ', 'MNO'], '7': ['ФХЦЧ', 'PQRS'], '8': ['ШЩЪЫ', 'TUV'], '9': ['ЬЭЮЯ', 'WXYZ'],
    '*': ['', ''], '0': ['', '+'], '#': ['', '']
  };

  var ICON = {
    clock: '<svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="11" fill="currentColor"/><path d="M14 8v6.5h5" fill="none" stroke="var(--pa-ico-cut,#000)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    person: '<svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="11" fill="currentColor"/><circle cx="14" cy="11.2" r="3.7" fill="var(--pa-ico-cut,#000)"/><path d="M6.6 21.2c1.1-3.3 4.1-4.9 7.4-4.9s6.3 1.6 7.4 4.9a10.7 10.7 0 0 1-14.8 0z" fill="var(--pa-ico-cut,#000)"/></svg>',
    keypad: '<svg viewBox="0 0 28 28" fill="currentColor"><circle cx="6" cy="6" r="2.4"/><circle cx="14" cy="6" r="2.4"/><circle cx="22" cy="6" r="2.4"/><circle cx="6" cy="14" r="2.4"/><circle cx="14" cy="14" r="2.4"/><circle cx="22" cy="14" r="2.4"/><circle cx="6" cy="22" r="2.4"/><circle cx="14" cy="22" r="2.4"/><circle cx="22" cy="22" r="2.4"/></svg>',
    search: '<svg viewBox="0 0 28 28"><circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M17.5 17.5L24 24" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
    handset: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6.6 10.8c1.4 2.8 3.8 5.2 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.5.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.5.1.3 0 .7-.2 1l-2.3 2.3z"/></svg>',
    menu: '<svg viewBox="0 0 28 28"><path d="M6 9h16M9 14h10M12 19h4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    back: '<svg viewBox="0 0 28 28"><path d="M17 6l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plus: '<svg viewBox="0 0 28 28"><path d="M14 6v16M6 14h16" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
    del: '<svg viewBox="0 0 28 28"><path d="M10 6h13a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H10L3 14z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M14 10.5l6 7M20 10.5l-6 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    out: '<svg viewBox="0 0 16 16"><path d="M4.5 11.5l7-7M6 4.5h5.5V10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    minus: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#ff453a"/><path d="M6.5 12h11" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>'
  };

  function t(k) { return core ? core.t(k) : k; }
  function ud() { return window.BeamPhone.userData; }
  function calls() { return ud().get('calls', []); }
  function lang() { return (core && core.lang && core.lang()) || 'en'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(sel) { return view ? view.querySelector(sel) : null; }

  // ---------------------------------------------------------------- history
  function logCall(c) {
    var list = calls();
    list.unshift({ id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1000), number: c.number || '911', ts: c.ts || Date.now(), dur: c.dur || 0, connected: !!c.connected, dir: 'out', failed: !!c.failed });
    if (list.length > 200) list.length = 200;
    ud().set('calls', list);
    if (view) renderRecents();
  }

  function dayLabel(ts) {
    var d = new Date(ts), now = new Date();
    var start = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
    var diff = Math.round((start(now) - start(d)) / 86400000);
    var loc = lang();
    if (diff <= 0) return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (diff === 1) return t('phYesterday');
    if (diff < 7) { try { return d.toLocaleDateString(loc, { weekday: 'long' }); } catch (e) { return ''; } }
    try { return d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: '2-digit' }); } catch (e) { return ''; }
  }

  function nameFor(number) { return number === '911' ? t('phEmergency') : number; }

  // ---------------------------------------------------------------- markup
  function keypadHtml() {
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
    var ru = lang() === 'ru';
    return keys.map(function (k) {
      var l = LETTERS[k];
      var letters = ru ? (l[0] ? '<span class="bp-pa-lt bp-pa-ltru">' + l[0] + '</span>' : '') + (l[1] ? '<span class="bp-pa-lt">' + l[1].split('').join(' ') + '</span>' : '')
                       : (l[1] ? '<span class="bp-pa-lt">' + l[1].split('').join(' ') + '</span>' : '');
      var digit = k === '*' ? '<span class="bp-pa-star">✱</span>' : esc(k);
      return '<button class="bp-pa-key" data-key="' + esc(k) + '" type="button"><span class="bp-pa-dg">' + digit + '</span>' + letters + '</button>';
    }).join('');
  }

  function html() {
    return '' +
      '<div class="bp-pa-panel" data-panel="recents">' +
      '  <div class="bp-pa-head">' +
      '    <button class="bp-pa-pill" data-bp="pa-edit" type="button" data-i18n="phEdit">Изменить</button>' +
      '    <div class="bp-pa-title" data-i18n="phTabRecents">Вызовы</div>' +
      '    <button class="bp-pa-circle" data-bp="pa-filter" type="button">' + ICON.menu + '</button>' +
      '  </div>' +
      '  <div class="bp-pa-searchbar" data-bp="pa-searchbar"><input type="text" data-bp="pa-q" data-i18n-ph="phSearch" spellcheck="false" autocomplete="off" /></div>' +
      '  <div class="bp-pa-list" data-bp="pa-recents"></div>' +
      '</div>' +
      '<div class="bp-pa-panel" data-panel="contacts">' +
      '  <div class="bp-pa-head">' +
      '    <button class="bp-pa-circle" data-bp="pa-back" type="button">' + ICON.back + '</button>' +
      '    <div class="bp-pa-title" data-i18n="phContacts">Контакты</div>' +
      '    <button class="bp-pa-circle" data-bp="pa-add" type="button">' + ICON.plus + '</button>' +
      '  </div>' +
      '  <div class="bp-pa-list" data-bp="pa-contacts"></div>' +
      '  <div class="bp-pa-index" aria-hidden="true">' + 'АВДЗЙМОСУЦШЫЮ'.split('').map(function (c) { return '<span>' + c + '</span><i></i>'; }).join('') + '</div>' +
      '</div>' +
      '<div class="bp-pa-panel" data-panel="keypad">' +
      '  <div class="bp-pa-dialwrap">' +
      '    <div class="bp-pa-display"><span data-bp="pa-number"></span></div>' +
      '    <button class="bp-pa-del" data-bp="pa-del" type="button">' + ICON.del + '</button>' +
      '  </div>' +
      '  <div class="bp-pa-keys" data-bp="pa-keys">' + keypadHtml() + '</div>' +
      '  <div class="bp-pa-callrow"><button class="bp-pa-callbtn" data-bp="pa-dial" type="button">' + ICON.handset + '</button></div>' +
      '</div>' +
      '<div class="bp-pa-contact" data-bp="pa-card">' +
      '  <div class="bp-pa-cardhead"><button class="bp-pa-circle" data-bp="pa-card-back" type="button">' + ICON.back + '</button></div>' +
      '  <div class="bp-pa-bigavatar bp-pa-red"><svg viewBox="0 0 24 24"><path fill="#fff" d="M12 3l9.5 17h-19z" opacity=".0"/><text x="12" y="16.5" text-anchor="middle" font-size="11" font-weight="800" fill="#fff" font-family="Inter,sans-serif">911</text></svg></div>' +
      '  <div class="bp-pa-cardname" data-i18n="phEmergency">Экстренные службы</div>' +
      '  <div class="bp-pa-cardrow"><button class="bp-pa-cardbtn" data-bp="pa-card-call" type="button">' + ICON.handset + '<span data-i18n="phCall">позвонить</span></button></div>' +
      '  <div class="bp-pa-cardnum"><span class="bp-pa-cardlabel" data-i18n="phCellular">сотовый</span><span class="bp-pa-cardval">911</span></div>' +
      '</div>' +
      '<div class="bp-pa-alert" data-bp="pa-alert"><div class="bp-pa-alertbox"><div class="bp-pa-alerttitle" data-i18n="phFailedTitle">Call Failed</div><div class="bp-pa-alerttext" data-i18n="phFailedText"></div><button class="bp-pa-alertbtn" data-bp="pa-alert-ok" type="button" data-i18n="phOk">OK</button></div></div>' +
      '<div class="bp-pa-tabs" data-bp="pa-tabs">' +
      '  <div class="bp-pa-tabbar" data-sel="0">' +
      '    <i class="bp-pa-sel"></i>' +
      '    <button data-tab="recents" type="button">' + ICON.clock + '<span data-i18n="phTabRecents">Вызовы</span></button>' +
      '    <button data-tab="contacts" type="button">' + ICON.person + '<span data-i18n="phTabContacts">Контакты</span></button>' +
      '    <button data-tab="keypad" type="button">' + ICON.keypad + '<span data-i18n="phTabKeypad">Клавиатура</span></button>' +
      '  </div>' +
      '  <button class="bp-pa-searchbtn" data-bp="pa-search" type="button">' + ICON.search + '</button>' +
      '</div>';
  }

  // ---------------------------------------------------------------- rendering
  function avatar(label, red) {
    return '<span class="bp-pa-avatar' + (red ? ' bp-pa-red' : '') + '">' + esc(label) + '</span>';
  }

  function renderRecents() {
    var host = $('[data-bp="pa-recents"]');
    if (!host) return;
    var q = st.q.trim().toLowerCase();
    var list = calls().filter(function (c) {
      if (st.missedOnly && !c.failed) return false;
      if (!q) return true;
      return (nameFor(c.number) + ' ' + c.number).toLowerCase().indexOf(q) !== -1;
    });
    if (!list.length) {
      host.innerHTML = '<div class="bp-pa-empty"><div class="bp-pa-emptyico">' + ICON.clock + '</div><div class="bp-pa-emptyt">' + esc(q ? t('phNoResults') : t('phNoRecents')) + '</div>' +
        (q ? '' : '<div class="bp-pa-emptys">' + esc(t('phNoRecentsSub')) + '</div>') + '</div>';
      return;
    }
    host.innerHTML = list.map(function (c) {
      var failed = c.failed;
      return '<div class="bp-pa-row' + (st.edit ? ' bp-pa-editing' : '') + '" data-id="' + esc(c.id) + '" data-number="' + esc(c.number) + '">' +
        '<button class="bp-pa-rm" data-rm="' + esc(c.id) + '" type="button">' + ICON.minus + '</button>' +
        avatar(c.number === '911' ? '911' : c.number.charAt(0), c.number === '911') +
        '<span class="bp-pa-meta"><span class="bp-pa-name' + (failed ? ' bp-pa-missed' : '') + '">' + esc(nameFor(c.number)) + '</span>' +
        '<span class="bp-pa-sub"><span class="bp-pa-arrow">' + ICON.out + '</span>' + esc(t('phCellular')) + '</span></span>' +
        '<span class="bp-pa-when">' + esc(dayLabel(c.ts)) + '</span>' +
        '<button class="bp-pa-redial" data-call="' + esc(c.number) + '" type="button">' + ICON.handset + '</button>' +
        '</div>';
    }).join('');
  }

  function renderContacts() {
    var host = $('[data-bp="pa-contacts"]');
    if (!host) return;
    host.innerHTML =
      '<div class="bp-pa-myrow">' + avatar('Я', false) + '<span class="bp-pa-meta"><span class="bp-pa-name">' + esc(t('phDriver')) + '</span><span class="bp-pa-sub bp-pa-subplain">' + esc(t('phMyCard')) + '</span></span></div>' +
      '<div class="bp-pa-section">' + (lang() === 'ru' ? 'Э' : 'E') + '</div>' +
      '<div class="bp-pa-row" data-open-card="1">' + avatar('911', true) +
      '<span class="bp-pa-meta"><span class="bp-pa-name">' + esc(t('phEmergency')) + '</span></span></div>';
  }

  function renderNumber() {
    var n = $('[data-bp="pa-number"]'), del = $('[data-bp="pa-del"]');
    if (n) n.textContent = st.number;
    if (del) del.classList.toggle('bp-on', st.number.length > 0);
    var d = $('.bp-pa-display');
    if (d) d.style.fontSize = st.number.length > 10 ? '28px' : (st.number.length > 7 ? '34px' : '40px');
  }

  function setTab(tab) {
    st.tab = tab;
    var idx = { recents: 0, contacts: 1, keypad: 2 }[tab];
    var bar = $('.bp-pa-tabbar');
    if (bar) bar.setAttribute('data-sel', String(idx));
    Array.prototype.forEach.call(view.querySelectorAll('.bp-pa-tabbar button'), function (b) { b.classList.toggle('bp-sel', b.getAttribute('data-tab') === tab); });
    Array.prototype.forEach.call(view.querySelectorAll('.bp-pa-panel'), function (p) { p.classList.toggle('bp-active', p.getAttribute('data-panel') === tab); });
    closeCard();
    if (tab !== 'recents') { st.edit = false; applyEdit(); }
    view.setAttribute('data-tab', tab);
  }

  function applyEdit() {
    var b = $('[data-bp="pa-edit"]');
    if (b) b.textContent = st.edit ? t('phDone') : t('phEdit');
    Array.prototype.forEach.call(view.querySelectorAll('.bp-pa-row'), function (r) { r.classList.toggle('bp-pa-editing', st.edit); });
  }

  function openCard() { var c = $('[data-bp="pa-card"]'); if (c) c.classList.add('bp-show'); }
  function closeCard() { var c = $('[data-bp="pa-card"]'); if (c) c.classList.remove('bp-show'); }

  function dial(number) {
    if (number === '911') {
      if (!core.startCall('911')) return;
      return;
    }
    // any other number: the call fails, and the failed attempt stays in the history
    logCall({ number: number, ts: Date.now(), dur: 0, connected: false, failed: true });
    var a = $('[data-bp="pa-alert"]');
    if (a) a.classList.add('bp-show');
  }

  // ---------------------------------------------------------------- wiring
  function wire() {
    Array.prototype.forEach.call(view.querySelectorAll('[data-i18n-ph]'), function (n) { n.setAttribute('placeholder', t(n.getAttribute('data-i18n-ph'))); });

    view.querySelector('.bp-pa-tabbar').addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-tab]');
      if (b) setTab(b.getAttribute('data-tab'));
    });

    $('[data-bp="pa-edit"]').addEventListener('click', function () { st.edit = !st.edit; applyEdit(); });
    $('[data-bp="pa-filter"]').addEventListener('click', function (ev) {
      st.missedOnly = !st.missedOnly;
      ev.currentTarget.classList.toggle('bp-on', st.missedOnly);
      renderRecents();
    });
    $('[data-bp="pa-back"]').addEventListener('click', function () { setTab('recents'); });
    $('[data-bp="pa-add"]').addEventListener('click', function () { setTab('keypad'); });

    $('[data-bp="pa-search"]').addEventListener('click', function (ev) {
      st.search = !st.search;
      ev.currentTarget.classList.toggle('bp-on', st.search);
      view.classList.toggle('bp-pa-searching', st.search);
      if (!st.search) { st.q = ''; $('[data-bp="pa-q"]').value = ''; renderRecents(); }
      else { if (st.tab === 'keypad') setTab('recents'); setTimeout(function () { $('[data-bp="pa-q"]').focus(); }, 60); }
    });
    $('[data-bp="pa-q"]').addEventListener('input', function (ev) { st.q = ev.target.value; renderRecents(); });

    $('[data-bp="pa-recents"]').addEventListener('click', function (ev) {
      var rm = ev.target.closest('[data-rm]');
      if (rm) {
        var id = rm.getAttribute('data-rm');
        var list = calls().filter(function (c) { return c.id !== id; });
        ud().set('calls', list);
        renderRecents();
        return;
      }
      var call = ev.target.closest('[data-call]');
      if (call) { dial(call.getAttribute('data-call')); return; }
    });
    $('[data-bp="pa-contacts"]').addEventListener('click', function (ev) { if (ev.target.closest('[data-open-card]')) openCard(); });
    $('[data-bp="pa-card-back"]').addEventListener('click', closeCard);
    $('[data-bp="pa-card-call"]').addEventListener('click', function () { dial('911'); });

    $('[data-bp="pa-keys"]').addEventListener('click', function (ev) {
      var k = ev.target.closest('.bp-pa-key');
      if (!k || st.number.length >= 15) return;
      st.number += k.getAttribute('data-key');
      renderNumber();
    });
    $('[data-bp="pa-del"]').addEventListener('click', function () { st.number = st.number.slice(0, -1); renderNumber(); });
    $('[data-bp="pa-dial"]').addEventListener('click', function () {
      if (!st.number) return;
      var n = st.number; st.number = ''; renderNumber();
      dial(n);
    });
    $('[data-bp="pa-alert-ok"]').addEventListener('click', function () { $('[data-bp="pa-alert"]').classList.remove('bp-show'); });
  }

  function mount(c) {
    core = c;
    core.addI18n(I18N);
    view = core.addView('phone', html(), 'open-phone');
    if (!view) return;
    wire();
    renderRecents();
    renderContacts();
    renderNumber();
    setTab('recents');
    ud().onChange(function (key) { if (key === 'calls' || key === '*') renderRecents(); });
  }

  window.BeamPhone.phoneApp = { logCall: logCall };
  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: mount,
    onShow: function (name) {
      if (name === 'phone' && view) { renderRecents(); renderContacts(); applyEdit(); }
    }
  });
})();
