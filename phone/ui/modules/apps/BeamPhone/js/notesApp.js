// BeamPhone :: js/notesApp.js -- Notes (iOS 27 look): list grouped by date, pinned notes, search, swipe to delete,
// an editor with check lists. Notes are kept for good through userdata.js (a file in the game's settings folder).
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var core = null, view = null;
  var st = { q: '', openId: null, saveT: null };
  var swipe = null;

  var I18N = {
    nTitle: { ru: 'Заметки', en: 'Notes' },
    nSearch: { ru: 'Поиск', en: 'Search' },
    nPinned: { ru: 'Закреплённые', en: 'Pinned' },
    nToday: { ru: 'Сегодня', en: 'Today' },
    nYesterday: { ru: 'Вчера', en: 'Yesterday' },
    nPrev7: { ru: 'Предыдущие 7 дней', en: 'Previous 7 Days' },
    nPrev30: { ru: 'Предыдущие 30 дней', en: 'Previous 30 Days' },
    nCount1: { ru: 'заметка', en: 'Note' },
    nCount2: { ru: 'заметки', en: 'Notes' },
    nCount5: { ru: 'заметок', en: 'Notes' },
    nNoNotes: { ru: 'Нет заметок', en: 'No Notes' },
    nNoNotesSub: { ru: 'Нажмите кнопку внизу, чтобы создать первую', en: 'Tap the button below to write your first note' },
    nNoResults: { ru: 'Ничего не найдено', en: 'No Results' },
    nNewTitle: { ru: 'Новая заметка', en: 'New Note' },
    nEmptyBody: { ru: 'Нет дополнительного текста', en: 'No additional text' },
    nBack: { ru: 'Заметки', en: 'Notes' },
    nDone: { ru: 'Готово', en: 'Done' },
    nPin: { ru: 'Закрепить', en: 'Pin' },
    nUnpin: { ru: 'Открепить', en: 'Unpin' },
    nDelete: { ru: 'Удалить', en: 'Delete' },
    nTitlePh: { ru: 'Заголовок', en: 'Title' },
    nTextPh: { ru: 'Текст', en: 'Text' },
    nChecklist: { ru: 'Чек-лист', en: 'Checklist' }
  };

  var ICON = {
    back: '<svg viewBox="0 0 28 28"><path d="M17 6l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    compose: '<svg viewBox="0 0 28 28"><path d="M5 22.5l1-5L18.6 5a2.4 2.4 0 0 1 3.4 0l1 1a2.4 2.4 0 0 1 0 3.4L10.4 22l-5.4.5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M16.5 7.2l4.3 4.3" stroke="currentColor" stroke-width="2.2"/></svg>',
    search: '<svg viewBox="0 0 28 28"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M17.3 17.3L23.5 23.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M14.5 3l6.5 6.5-2 .8-3 3 .6 4.3-1.4 1.4-3.6-3.6-5 5-1-1 5-5-3.6-3.6 1.4-1.4 4.3.6 3-3z" fill="currentColor"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4.5 6.5h15M9.5 6.5V4.8c0-.7.5-1.3 1.2-1.3h2.6c.7 0 1.2.6 1.2 1.3v1.7M6.5 6.5l.8 12.2c.1.9.8 1.6 1.7 1.6h6c.9 0 1.6-.7 1.7-1.6l.8-12.2M10 10.5v6M14 10.5v6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    check: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8 12.4l2.7 2.7L16.2 9.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    done: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  function t(k) { return core ? core.t(k) : k; }
  function ud() { return window.BeamPhone.userData; }
  function notes() { return ud().get('notes', []); }
  function lang() { return (core && core.lang && core.lang()) || 'en'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(sel) { return view ? view.querySelector(sel) : null; }
  function uid() { return 'n' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); }

  function pluralNotes(n) {
    if (lang() !== 'ru') return n + ' ' + (n === 1 ? 'Note' : 'Notes');
    var m10 = n % 10, m100 = n % 100;
    var w = (m10 === 1 && m100 !== 11) ? t('nCount1') : ((m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? t('nCount2') : t('nCount5'));
    return n + ' ' + w;
  }

  function titleOf(n) {
    for (var i = 0; i < n.blocks.length; i++) { var x = (n.blocks[i].x || '').trim(); if (x) return x; }
    return t('nNewTitle');
  }
  function snippetOf(n) {
    var seen = false;
    for (var i = 0; i < n.blocks.length; i++) {
      var x = (n.blocks[i].x || '').trim();
      if (!x) continue;
      if (!seen) { seen = true; continue; }
      return (n.blocks[i].t === 'c' ? (n.blocks[i].d ? '☑ ' : '☐ ') : '') + x;
    }
    return t('nEmptyBody');
  }
  function isEmpty(n) { return n.blocks.every(function (b) { return !(b.x || '').trim(); }); }

  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function groupOf(ts) {
    var diff = Math.round((startOfDay(new Date()) - startOfDay(new Date(ts))) / 86400000);
    if (diff <= 0) return { k: 'a', label: t('nToday') };
    if (diff === 1) return { k: 'b', label: t('nYesterday') };
    if (diff < 7) return { k: 'c', label: t('nPrev7') };
    if (diff < 30) return { k: 'd', label: t('nPrev30') };
    var d = new Date(ts), label;
    try { label = d.toLocaleDateString(lang(), { month: 'long', year: 'numeric' }); } catch (e) { label = String(d.getFullYear()); }
    return { k: 'e' + (9999 - d.getFullYear()) + (99 - d.getMonth()), label: label.charAt(0).toUpperCase() + label.slice(1) };
  }
  function stamp(ts) {
    var d = new Date(ts), diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
    if (diff <= 0) return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (diff === 1) return t('nYesterday');
    if (diff < 7) { try { return d.toLocaleDateString(lang(), { weekday: 'long' }); } catch (e) { return ''; } }
    try { return d.toLocaleDateString(lang(), { day: '2-digit', month: '2-digit', year: '2-digit' }); } catch (e) { return ''; }
  }

  // ------------------------------------------------------------------ markup
  function html() {
    return '' +
      '<div class="bp-na-screen bp-na-listscreen" data-bp="na-list">' +
      '  <div class="bp-na-scroll" data-bp="na-scroll">' +
      '    <div class="bp-na-bigtitle" data-i18n="nTitle">Заметки</div>' +
      '    <div class="bp-na-search">' + ICON.search + '<input type="text" data-bp="na-q" spellcheck="false" autocomplete="off" /></div>' +
      '    <div data-bp="na-groups"></div>' +
      '    <div class="bp-na-bottomspace"></div>' +
      '  </div>' +
      '  <div class="bp-na-bar"><span class="bp-na-count" data-bp="na-count"></span><button class="bp-na-circle bp-na-compose" data-bp="na-new" type="button">' + ICON.compose + '</button></div>' +
      '</div>' +
      '<div class="bp-na-screen bp-na-editscreen" data-bp="na-edit">' +
      '  <div class="bp-na-top">' +
      '    <button class="bp-na-pill" data-bp="na-close" type="button">' + ICON.back + '<span data-i18n="nBack">Заметки</span></button>' +
      '    <div class="bp-na-actions">' +
      '      <button class="bp-na-circle" data-bp="na-pin" type="button" title="Pin">' + ICON.pin + '</button>' +
      '      <button class="bp-na-circle" data-bp="na-del" type="button" title="Delete">' + ICON.trash + '</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="bp-na-doc" data-bp="na-doc"></div>' +
      '  <div class="bp-na-toolbar"><button class="bp-na-tool" data-bp="na-checklist" type="button">' + ICON.check + '<span data-i18n="nChecklist">Чек-лист</span></button>' +
      '  <button class="bp-na-tool bp-na-donebtn" data-bp="na-done" type="button">' + ICON.done + '</button></div>' +
      '</div>';
  }

  // ------------------------------------------------------------------ list
  function visibleNotes() {
    var q = st.q.trim().toLowerCase();
    return notes().filter(function (n) {
      if (!q) return true;
      return n.blocks.some(function (b) { return (b.x || '').toLowerCase().indexOf(q) !== -1; });
    });
  }

  function rowHtml(n) {
    return '<div class="bp-na-rowwrap" data-id="' + esc(n.id) + '">' +
      '<button class="bp-na-swdel" data-del="' + esc(n.id) + '" type="button">' + ICON.trash + '</button>' +
      '<div class="bp-na-row" data-open="' + esc(n.id) + '">' +
      '<div class="bp-na-rtitle">' + (n.pinned ? '<span class="bp-na-pinico">' + ICON.pin + '</span>' : '') + esc(titleOf(n)) + '</div>' +
      '<div class="bp-na-rsub"><span class="bp-na-when">' + esc(stamp(n.modified)) + '</span><span class="bp-na-snip">' + esc(snippetOf(n)) + '</span></div>' +
      '</div></div>';
  }

  function renderList() {
    var host = $('[data-bp="na-groups"]');
    if (!host) return;
    var all = notes(), list = visibleNotes();
    var cnt = $('[data-bp="na-count"]');
    if (cnt) cnt.textContent = pluralNotes(all.length);
    if (!list.length) {
      host.innerHTML = '<div class="bp-na-empty"><div class="bp-na-emptyico">' + ICON.compose + '</div><div class="bp-na-emptyt">' + esc(all.length ? t('nNoResults') : t('nNoNotes')) + '</div>' +
        (all.length ? '' : '<div class="bp-na-emptys">' + esc(t('nNoNotesSub')) + '</div>') + '</div>';
      return;
    }
    var pinned = list.filter(function (n) { return n.pinned; }).sort(function (a, b) { return b.modified - a.modified; });
    var rest = list.filter(function (n) { return !n.pinned; }).sort(function (a, b) { return b.modified - a.modified; });
    var out = '';
    if (pinned.length) out += '<div class="bp-na-sec">' + esc(t('nPinned')) + '</div><div class="bp-na-card">' + pinned.map(rowHtml).join('') + '</div>';
    var groups = {}, order = [];
    rest.forEach(function (n) {
      var g = groupOf(n.modified);
      if (!groups[g.k]) { groups[g.k] = { label: g.label, items: [] }; order.push(g.k); }
      groups[g.k].items.push(n);
    });
    order.sort();
    order.forEach(function (k) {
      out += '<div class="bp-na-sec">' + esc(groups[k].label) + '</div><div class="bp-na-card">' + groups[k].items.map(rowHtml).join('') + '</div>';
    });
    host.innerHTML = out;
  }

  // swipe a row to the left: the red delete button appears behind it
  function wireSwipe() {
    var host = $('[data-bp="na-groups"]');
    host.addEventListener('mousedown', function (ev) {
      var row = ev.target.closest('.bp-na-row');
      if (!row || ev.target.closest('.bp-na-swdel') || ev.button !== 0) return;
      closeSwiped(row);
      swipe = { row: row, x0: ev.clientX, dx: 0, moved: false, ratio: row.getBoundingClientRect().width / (row.offsetWidth || 1) || 1 };
      function mv(e) {
        if (!swipe) return;
        var dx = (e.clientX - swipe.x0) / swipe.ratio;
        if (Math.abs(dx) > 6) swipe.moved = true;
        if (!swipe.moved) return;
        swipe.dx = Math.max(-96, Math.min(0, dx + (swipe.row.classList.contains('bp-na-open') ? -80 : 0)));
        swipe.row.style.transition = 'none';
        swipe.row.style.transform = 'translateX(' + swipe.dx + 'px)';
      }
      function up() {
        document.removeEventListener('mousemove', mv, true);
        document.removeEventListener('mouseup', up, true);
        if (!swipe) return;
        var s = swipe; swipe = null;
        if (!s.moved) return;
        s.row.style.transition = '';
        var open = s.dx < -40;
        s.row.classList.toggle('bp-na-open', open);
        s.row.style.transform = open ? 'translateX(-80px)' : '';
        s.row.setAttribute('data-swiped', '1');
        setTimeout(function () { s.row.removeAttribute('data-swiped'); }, 60);
      }
      document.addEventListener('mousemove', mv, true);
      document.addEventListener('mouseup', up, true);
    });
  }
  function closeSwiped(except) {
    Array.prototype.forEach.call(view.querySelectorAll('.bp-na-row.bp-na-open'), function (r) {
      if (r !== except) { r.classList.remove('bp-na-open'); r.style.transform = ''; }
    });
  }

  // ------------------------------------------------------------------ editor
  function findNote(id) { var l = notes(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }

  function blockHtml(b, i) {
    var isTitle = i === 0 && b.t === 'p';
    return '<div class="bp-na-block' + (b.t === 'c' ? ' bp-na-check' + (b.d ? ' bp-na-done' : '') : '') + (isTitle ? ' bp-na-isTitle' : '') + '" data-i="' + i + '">' +
      (b.t === 'c' ? '<button class="bp-na-chk" data-chk="' + i + '" type="button">' + ICON.check + '</button>' : '') +
      '<div class="bp-na-txt" contenteditable="plaintext-only" spellcheck="false" data-ph="' + esc(isTitle ? t('nTitlePh') : (b.t === 'c' ? '' : t('nTextPh'))) + '">' + esc(b.x || '') + '</div></div>';
  }

  function renderDoc(focusIdx, caretEnd) {
    var n = findNote(st.openId);
    var doc = $('[data-bp="na-doc"]');
    if (!n || !doc) return;
    doc.innerHTML = n.blocks.map(blockHtml).join('');
    var pin = $('[data-bp="na-pin"]');
    if (pin) pin.classList.toggle('bp-on', !!n.pinned);
    if (focusIdx != null) focusBlock(focusIdx, caretEnd);
  }

  function focusBlock(i, atEnd) {
    var el = view.querySelector('.bp-na-block[data-i="' + i + '"] .bp-na-txt');
    if (!el) return;
    el.focus();
    var r = document.createRange(), s = window.getSelection();
    r.selectNodeContents(el);
    r.collapse(!atEnd);
    s.removeAllRanges(); s.addRange(r);
  }

  function readDoc() {
    var n = findNote(st.openId);
    if (!n) return null;
    var blocks = [];
    Array.prototype.forEach.call(view.querySelectorAll('.bp-na-block'), function (bl, i) {
      var old = n.blocks[i] || { t: 'p', d: false };
      var txt = bl.querySelector('.bp-na-txt');
      blocks.push({ t: bl.classList.contains('bp-na-check') ? 'c' : 'p', x: txt ? txt.innerText.replace(/\n+$/, '') : '', d: bl.classList.contains('bp-na-done') });
    });
    n.blocks = blocks.length ? blocks : [{ t: 'p', x: '', d: false }];
    return n;
  }

  function scheduleSave() {
    clearTimeout(st.saveT);
    st.saveT = setTimeout(saveNow, 350);
  }
  function saveNow() {
    clearTimeout(st.saveT);
    var n = readDoc();
    if (!n) return;
    n.modified = Date.now();
    ud().touch('notes');
  }

  function openNote(id) {
    st.openId = id;
    renderDoc();
    view.classList.add('bp-na-editing');
    var n = findNote(id);
    if (n && isEmpty(n)) setTimeout(function () { focusBlock(0, true); }, 80);
  }

  function closeNote() {
    if (st.openId) {
      saveNow();
      var n = findNote(st.openId);
      if (n && isEmpty(n)) ud().set('notes', notes().filter(function (x) { return x.id !== n.id; }));
    }
    st.openId = null;
    view.classList.remove('bp-na-editing');
    renderList();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function newNote() {
    var n = { id: uid(), created: Date.now(), modified: Date.now(), pinned: false, blocks: [{ t: 'p', x: '', d: false }] };
    var l = notes(); l.unshift(n); ud().set('notes', l);
    openNote(n.id);
  }

  function deleteNote(id) {
    ud().set('notes', notes().filter(function (n) { return n.id !== id; }));
    if (st.openId === id) { st.openId = null; view.classList.remove('bp-na-editing'); }
    renderList();
  }

  function currentBlockIndex() {
    var a = document.activeElement;
    var bl = a && a.closest ? a.closest('.bp-na-block') : null;
    return bl ? parseInt(bl.getAttribute('data-i'), 10) : -1;
  }

  function wireEditor() {
    var doc = $('[data-bp="na-doc"]');
    doc.addEventListener('input', scheduleSave);
    doc.addEventListener('click', function (ev) {
      var chk = ev.target.closest('[data-chk]');
      if (!chk) return;
      var bl = chk.closest('.bp-na-block');
      bl.classList.toggle('bp-na-done');
      scheduleSave();
    });
    doc.addEventListener('keydown', function (ev) {
      var txt = ev.target.closest('.bp-na-txt');
      if (!txt) return;
      ev.stopPropagation();                         // typing must never reach the game's key bindings
      var i = currentBlockIndex(), n = readDoc();
      if (!n || i < 0) return;
      var sel = window.getSelection();
      var off = sel && sel.rangeCount ? sel.getRangeAt(0).startOffset : 0;
      var text = txt.innerText.replace(/\n+$/, '');
      if (ev.key === 'Enter') {
        ev.preventDefault();
        var b = n.blocks[i];
        if (b.t === 'c' && !text.trim()) { b.t = 'p'; b.d = false; renderDoc(i, true); scheduleSave(); return; }
        var left = text.slice(0, off), right = text.slice(off);
        b.x = left;
        var nb = { t: b.t, x: right, d: false };
        if (i === 0 && b.t === 'p') nb.t = 'p';
        n.blocks.splice(i + 1, 0, nb);
        renderDoc(i + 1, false);
        scheduleSave();
      } else if (ev.key === 'Backspace' && off === 0 && sel.isCollapsed) {
        var cur = n.blocks[i];
        if (cur.t === 'c') { ev.preventDefault(); cur.t = 'p'; cur.d = false; renderDoc(i, false); scheduleSave(); }
        else if (i > 0) {
          ev.preventDefault();
          var prev = n.blocks[i - 1], plen = (prev.x || '').length;
          prev.x = (prev.x || '') + cur.x;
          n.blocks.splice(i, 1);
          renderDoc(null);
          var pe = view.querySelector('.bp-na-block[data-i="' + (i - 1) + '"] .bp-na-txt');
          if (pe) {
            pe.focus();
            var tn = pe.firstChild, r = document.createRange();
            if (tn) { r.setStart(tn, Math.min(plen, tn.length)); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); }
          }
          scheduleSave();
        }
      } else if (ev.key === 'ArrowUp' && off === 0 && i > 0) { ev.preventDefault(); focusBlock(i - 1, true); }
      else if (ev.key === 'ArrowDown' && off >= text.length && i < n.blocks.length - 1) { ev.preventDefault(); focusBlock(i + 1, false); }
    });
    doc.addEventListener('keyup', function (ev) { if (ev.target.closest('.bp-na-txt')) ev.stopPropagation(); });
    doc.addEventListener('paste', function (ev) {
      // plain text only, one paragraph per line
      ev.preventDefault();
      var data = (ev.clipboardData || window.clipboardData).getData('text') || '';
      document.execCommand('insertText', false, data.replace(/\r?\n/g, ' '));
    });
  }

  // ------------------------------------------------------------------ wiring
  function wire() {
    $('[data-bp="na-q"]').setAttribute('placeholder', t('nSearch'));
    $('[data-bp="na-new"]').addEventListener('click', newNote);
    $('[data-bp="na-q"]').addEventListener('input', function (ev) { st.q = ev.target.value; renderList(); });
    $('[data-bp="na-q"]').addEventListener('keydown', function (ev) { ev.stopPropagation(); });
    $('[data-bp="na-groups"]').addEventListener('click', function (ev) {
      var del = ev.target.closest('[data-del]');
      if (del) { deleteNote(del.getAttribute('data-del')); return; }
      var row = ev.target.closest('[data-open]');
      if (!row || row.hasAttribute('data-swiped')) return;
      if (row.classList.contains('bp-na-open')) { closeSwiped(null); return; }
      openNote(row.getAttribute('data-open'));
    });
    wireSwipe();
    $('[data-bp="na-close"]').addEventListener('click', closeNote);
    $('[data-bp="na-done"]').addEventListener('click', closeNote);
    $('[data-bp="na-pin"]').addEventListener('click', function () {
      var n = findNote(st.openId); if (!n) return;
      n.pinned = !n.pinned; ud().touch('notes'); this.classList.toggle('bp-on', n.pinned);
    });
    $('[data-bp="na-del"]').addEventListener('click', function () { if (st.openId) deleteNote(st.openId); });
    $('[data-bp="na-checklist"]').addEventListener('click', function () {
      var n = readDoc(); if (!n) return;
      var i = currentBlockIndex();
      if (i < 0) i = n.blocks.length - 1;
      var b = n.blocks[i];
      if (i === 0 && b.t === 'p' && n.blocks.length === 1 && !(b.x || '').trim()) {         // a fresh note: title first
        n.blocks.push({ t: 'c', x: '', d: false }); renderDoc(1, true); scheduleSave(); return;
      }
      if (b.t === 'c') { b.t = 'p'; b.d = false; renderDoc(i, true); }
      else if (i === 0) { n.blocks.splice(1, 0, { t: 'c', x: '', d: false }); renderDoc(1, true); }
      else { b.t = 'c'; renderDoc(i, true); }
      scheduleSave();
    });
    wireEditor();
  }

  function mount(c) {
    core = c;
    core.addI18n(I18N);
    view = core.addView('notes', html(), 'open-notes');
    if (!view) return;
    wire();
    renderList();
    ud().onChange(function (key) { if ((key === 'notes' || key === '*') && !st.openId) renderList(); });
  }

  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: mount,
    onShow: function (name, prev) {
      if (!view) return;
      if (name === 'notes') { renderList(); }
    }
  });
})();
