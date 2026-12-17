// BeamPhone :: js/clockApp.js -- the Clock app (iOS 27 look): World Clock, Alarm, Stopwatch, Timer.
// Alarms ring by the computer's real time or by BeamNG's in-game time, chosen per alarm. Alarms, cities and the
// rest are kept for good (userdata.js). A running timer and the alarm check keep working when the app is closed.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var core = null, view = null, layer = null;
  var st = { tab: 'world', edit: false, draft: null };
  var sw = { run: false, t0: 0, acc: 0, laps: [], lapBase: 0 };
  var tm = { state: 'idle', total: 0, end: 0, left: 0 };
  var game = { min: null, prev: null };
  var ring = { timer: null, kind: null, stopT: null, ctx: null, alarm: null, snoozeAt: 0 };
  var envTimer = null, tickTimer = null, lastWorldMin = -1, swInt = null;

  var I18N = {
    ckWorld: { ru: 'Мировые часы', en: 'World Clock' },
    ckAlarm: { ru: 'Будильник', en: 'Alarm' },
    ckStopwatch: { ru: 'Секундомер', en: 'Stopwatch' },
    ckTimer: { ru: 'Таймер', en: 'Timer' },
    ckEdit: { ru: 'Изменить', en: 'Edit' },
    ckDone: { ru: 'Готово', en: 'Done' },
    ckLocal: { ru: 'Это устройство', en: 'This device' },
    ckGame: { ru: 'Игровое время', en: 'In-game time' },
    ckToday: { ru: 'Сегодня', en: 'Today' },
    ckYesterday: { ru: 'Вчера', en: 'Yesterday' },
    ckTomorrow: { ru: 'Завтра', en: 'Tomorrow' },
    ckHrs: { ru: 'ч', en: 'HRS' },
    ckAddCity: { ru: 'Выберите город', en: 'Choose a City' },
    ckCancel: { ru: 'Отменить', en: 'Cancel' },
    ckSave: { ru: 'Сохранить', en: 'Save' },
    ckSearch: { ru: 'Поиск', en: 'Search' },
    ckAlarmNew: { ru: 'Новый будильник', en: 'Add Alarm' },
    ckAlarmEdit: { ru: 'Изменить будильник', en: 'Edit Alarm' },
    ckRepeat: { ru: 'Повтор', en: 'Repeat' },
    ckNever: { ru: 'Никогда', en: 'Never' },
    ckEveryDay: { ru: 'Каждый день', en: 'Every day' },
    ckWeekdays: { ru: 'По будням', en: 'Weekdays' },
    ckWeekends: { ru: 'По выходным', en: 'Weekends' },
    ckLabel: { ru: 'Название', en: 'Label' },
    ckLabelPh: { ru: 'Будильник', en: 'Alarm' },
    ckSource: { ru: 'Время', en: 'Time' },
    ckSrcReal: { ru: 'Реальное (ПК)', en: 'Real (PC)' },
    ckSrcGame: { ru: 'Игровое (BeamNG)', en: 'In-game (BeamNG)' },
    ckSnooze: { ru: 'Повторение сигнала', en: 'Snooze' },
    ckDelete: { ru: 'Удалить будильник', en: 'Delete Alarm' },
    ckNoAlarms: { ru: 'Нет будильников', en: 'No Alarms' },
    ckLap: { ru: 'Круг', en: 'Lap' },
    ckReset: { ru: 'Сброс', en: 'Reset' },
    ckStart: { ru: 'Старт', en: 'Start' },
    ckStop: { ru: 'Стоп', en: 'Stop' },
    ckPause: { ru: 'Пауза', en: 'Pause' },
    ckResume: { ru: 'Продолжить', en: 'Resume' },
    ckHours: { ru: 'часов', en: 'hours' },
    ckMin: { ru: 'мин', en: 'min' },
    ckSec: { ru: 'сек', en: 'sec' },
    ckSnoozeBtn: { ru: 'Отложить', en: 'Snooze' },
    ckStopBtn: { ru: 'Остановить', en: 'Stop' },
    ckTimerDone: { ru: 'Таймер завершён', en: 'Timer Done' },
    ckAlarmWord: { ru: 'Будильник', en: 'Alarm' }
  };
  var DAYS = { ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
  var CITIES = [
    ['Europe/Moscow', 'Москва', 'Moscow'], ['Europe/London', 'Лондон', 'London'], ['America/New_York', 'Нью-Йорк', 'New York'],
    ['Asia/Tokyo', 'Токио', 'Tokyo'], ['Europe/Berlin', 'Берлин', 'Berlin'], ['Europe/Paris', 'Париж', 'Paris'],
    ['Europe/Rome', 'Рим', 'Rome'], ['Europe/Madrid', 'Мадрид', 'Madrid'], ['Europe/Warsaw', 'Варшава', 'Warsaw'],
    ['Europe/Prague', 'Прага', 'Prague'], ['Europe/Kyiv', 'Киев', 'Kyiv'], ['Europe/Minsk', 'Минск', 'Minsk'],
    ['Europe/Istanbul', 'Стамбул', 'Istanbul'], ['Europe/Lisbon', 'Лиссабон', 'Lisbon'], ['Europe/Stockholm', 'Стокгольм', 'Stockholm'],
    ['Europe/Helsinki', 'Хельсинки', 'Helsinki'], ['Europe/Athens', 'Афины', 'Athens'], ['Europe/Vienna', 'Вена', 'Vienna'],
    ['Asia/Dubai', 'Дубай', 'Dubai'], ['Asia/Tbilisi', 'Тбилиси', 'Tbilisi'], ['Asia/Yerevan', 'Ереван', 'Yerevan'],
    ['Asia/Almaty', 'Алма-Ата', 'Almaty'], ['Asia/Tashkent', 'Ташкент', 'Tashkent'], ['Asia/Yekaterinburg', 'Екатеринбург', 'Yekaterinburg'],
    ['Asia/Novosibirsk', 'Новосибирск', 'Novosibirsk'], ['Asia/Vladivostok', 'Владивосток', 'Vladivostok'], ['Asia/Kolkata', 'Мумбаи', 'Mumbai'],
    ['Asia/Bangkok', 'Бангкок', 'Bangkok'], ['Asia/Singapore', 'Сингапур', 'Singapore'], ['Asia/Hong_Kong', 'Гонконг', 'Hong Kong'],
    ['Asia/Shanghai', 'Шанхай', 'Shanghai'], ['Asia/Seoul', 'Сеул', 'Seoul'], ['Australia/Sydney', 'Сидней', 'Sydney'],
    ['Pacific/Auckland', 'Окленд', 'Auckland'], ['America/Los_Angeles', 'Лос-Анджелес', 'Los Angeles'], ['America/Chicago', 'Чикаго', 'Chicago'],
    ['America/Denver', 'Денвер', 'Denver'], ['America/Toronto', 'Торонто', 'Toronto'], ['America/Mexico_City', 'Мехико', 'Mexico City'],
    ['America/Sao_Paulo', 'Сан-Паулу', 'São Paulo'], ['America/Argentina/Buenos_Aires', 'Буэнос-Айрес', 'Buenos Aires'], ['Africa/Cairo', 'Каир', 'Cairo'],
    ['Africa/Johannesburg', 'Йоханнесбург', 'Johannesburg'], ['Africa/Lagos', 'Лагос', 'Lagos'], ['Pacific/Honolulu', 'Гонолулу', 'Honolulu'],
    ['America/Anchorage', 'Анкоридж', 'Anchorage'], ['Atlantic/Reykjavik', 'Рейкьявик', 'Reykjavik']
  ];

  var ICON = {
    globe: '<svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="11" fill="currentColor"/><path d="M3.5 14h21M14 3c3.4 3.2 3.4 18.8 0 22M14 3c-3.4 3.2-3.4 18.8 0 22M5.5 8.5h17M5.5 19.5h17" fill="none" stroke="var(--ck-cut,#000)" stroke-width="1.5"/></svg>',
    alarm: '<svg viewBox="0 0 28 28"><circle cx="14" cy="15" r="9.4" fill="currentColor"/><path d="M14 9.5V15l3.6 2.2" fill="none" stroke="var(--ck-cut,#000)" stroke-width="2" stroke-linecap="round"/><path d="M4 8l4-3.6M24 8l-4-3.6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    stopwatch: '<svg viewBox="0 0 28 28"><circle cx="14" cy="15.5" r="9.2" fill="currentColor"/><path d="M14 10v6l3 2.2M11.5 3.5h5M14 3.5V6M21.5 7l1.6-1.6" fill="none" stroke="var(--ck-cut,#000)" stroke-width="2" stroke-linecap="round"/></svg>',
    timer: '<svg viewBox="0 0 28 28"><circle cx="14" cy="15.5" r="9.2" fill="currentColor"/><path d="M14 15.5V9.8M11.5 3.5h5M14 3.5V6.2" fill="none" stroke="var(--ck-cut,#000)" stroke-width="2.2" stroke-linecap="round"/><path d="M14 15.5L19 18" fill="none" stroke="var(--ck-cut,#000)" stroke-width="2.2" stroke-linecap="round"/></svg>',
    plus: '<svg viewBox="0 0 28 28"><path d="M14 6v16M6 14h16" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
    minus: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#ff453a"/><path d="M6.5 12h11" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
    bell: '<svg viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0-6 6v3.5L4 16h16l-2-3.5V9a6 6 0 0 0-6-6zM10 19a2 2 0 0 0 4 0" fill="currentColor"/></svg>'
  };

  function t(k) { return core ? core.t(k) : k; }
  function ud() { return window.BeamPhone.userData; }
  function lang() { return (core && core.lang && core.lang()) || 'en'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(sel, root) { return (root || view) ? (root || view).querySelector(sel) : null; }
  function pad(n, w) { return String(n).padStart(w || 2, '0'); }
  function uid() { return 'a' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); }
  function cityName(tz) { for (var i = 0; i < CITIES.length; i++) if (CITIES[i][0] === tz) return lang() === 'ru' ? CITIES[i][1] : CITIES[i][2]; return tz.split('/').pop().replace(/_/g, ' '); }
  function dayNames() { return lang() === 'ru' ? DAYS.ru : DAYS.en; }

  // ================================================================== world clock
  function tzParts(tz, ms) {
    try {
      var f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
      var o = {}; f.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = parseInt(p.value, 10); });
      return o;
    } catch (e) { return null; }
  }
  function minutesOf(p) { return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / 60000; }
  function worldRows() {
    var ids = ud().get('clocks', ['local', 'game', 'Europe/Moscow', 'Europe/London', 'America/New_York', 'Asia/Tokyo']);
    var now = Date.now(), loc = new Date(now);
    var localMin = Date.UTC(loc.getFullYear(), loc.getMonth(), loc.getDate(), loc.getHours(), loc.getMinutes()) / 60000;
    return ids.map(function (id) {
      if (id === 'local') return { id: id, name: t('ckLocal'), time: pad(loc.getHours()) + ':' + pad(loc.getMinutes()), sub: t('ckToday') };
      if (id === 'game') {
        var gm = game.min;
        return { id: id, name: 'BeamNG', time: gm == null ? '--:--' : pad(Math.floor(gm / 60) % 24) + ':' + pad(Math.floor(gm) % 60), sub: t('ckGame') };
      }
      var p = tzParts(id, now);
      if (!p) return { id: id, name: cityName(id), time: '--:--', sub: '' };
      var diffMin = minutesOf(p) - localMin, dd = Math.round((Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(loc.getFullYear(), loc.getMonth(), loc.getDate())) / 86400000);
      var h = diffMin / 60, hs = (h >= 0 ? '+' : '') + (Math.abs(h % 1) > 0.01 ? h.toFixed(1) : String(h)) + ' ' + t('ckHrs');
      return { id: id, name: cityName(id), time: pad(p.hour) + ':' + pad(p.minute), sub: (dd === 0 ? t('ckToday') : (dd < 0 ? t('ckYesterday') : t('ckTomorrow'))) + ', ' + hs };
    });
  }
  function renderWorld() {
    var host = $('[data-bp="ck-world-list"]');
    if (!host) return;
    host.innerHTML = worldRows().map(function (r) {
      return '<div class="bp-ck-wrow' + (st.edit ? ' bp-ck-editing' : '') + '" data-id="' + esc(r.id) + '">' +
        '<button class="bp-ck-rm" data-rmc="' + esc(r.id) + '" type="button">' + ICON.minus + '</button>' +
        '<div class="bp-ck-wmeta"><div class="bp-ck-wsub">' + esc(r.sub) + '</div><div class="bp-ck-wname">' + esc(r.name) + '</div></div>' +
        '<div class="bp-ck-wtime">' + esc(r.time) + '</div></div>';
    }).join('');
    lastWorldMin = new Date().getMinutes();
  }
  function openCityPicker() {
    var sheet = $('[data-bp="ck-city"]');
    sheet.classList.add('bp-show');
    $('[data-bp="ck-city-q"]').value = '';
    renderCityList('');
  }
  function renderCityList(q) {
    var have = ud().get('clocks', ['local', 'game']);
    q = (q || '').toLowerCase();
    $('[data-bp="ck-city-list"]').innerHTML = CITIES.filter(function (c) {
      return have.indexOf(c[0]) === -1 && (!q || (c[1] + ' ' + c[2]).toLowerCase().indexOf(q) !== -1);
    }).map(function (c) { return '<div class="bp-ck-crow" data-city="' + esc(c[0]) + '"><span>' + esc(lang() === 'ru' ? c[1] : c[2]) + '</span><i>' + esc(c[0].split('/')[0]) + '</i></div>'; }).join('');
  }

  // ================================================================== alarms
  function alarms() { return ud().get('alarms', []); }
  function repeatText(a) {
    var r = a.repeat || [];
    if (!r.length) return t('ckNever');
    if (r.length === 7) return t('ckEveryDay');
    var wd = [1, 2, 3, 4, 5], we = [0, 6];
    if (r.length === 5 && wd.every(function (d) { return r.indexOf(d) >= 0; })) return t('ckWeekdays');
    if (r.length === 2 && we.every(function (d) { return r.indexOf(d) >= 0; })) return t('ckWeekends');
    var names = dayNames();
    return [1, 2, 3, 4, 5, 6, 0].filter(function (d) { return r.indexOf(d) >= 0; }).map(function (d) { return names[d]; }).join(' ');
  }
  function renderAlarms() {
    var host = $('[data-bp="ck-alarm-list"]');
    if (!host) return;
    var list = alarms().slice().sort(function (a, b) { return (a.h * 60 + a.m) - (b.h * 60 + b.m); });
    if (!list.length) { host.innerHTML = '<div class="bp-ck-empty">' + ICON.bell + '<div>' + esc(t('ckNoAlarms')) + '</div></div>'; return; }
    host.innerHTML = list.map(function (a) {
      return '<div class="bp-ck-arow' + (a.on ? '' : ' bp-ck-off') + (st.edit ? ' bp-ck-editing' : '') + '" data-aid="' + esc(a.id) + '">' +
        '<button class="bp-ck-rm" data-rma="' + esc(a.id) + '" type="button">' + ICON.minus + '</button>' +
        '<div class="bp-ck-ameta"><div class="bp-ck-atime">' + pad(a.h) + ':' + pad(a.m) + '</div>' +
        '<div class="bp-ck-alabel">' + esc((a.label || t('ckLabelPh')) + ', ' + repeatText(a)) + (a.src === 'game' ? ' · BeamNG' : '') + '</div></div>' +
        '<button class="bp-ck-switch' + (a.on ? ' bp-on' : '') + '" data-tog="' + esc(a.id) + '" type="button"><i></i></button></div>';
    }).join('');
  }

  // a scrolling wheel (hours / minutes / seconds)
  function wheel(count, initial, cls) {
    var el = document.createElement('div');
    el.className = 'bp-ck-wheel ' + (cls || '');
    var h = '<div class="bp-ck-pad"></div>';
    for (var i = 0; i < count; i++) h += '<div class="bp-ck-wi" data-v="' + i + '">' + pad(i) + '</div>';
    el.innerHTML = h + '<div class="bp-ck-pad"></div>';
    el.__get = function () { return Math.max(0, Math.min(count - 1, Math.round(el.scrollTop / 44))); };
    el.__set = function (v) { el.scrollTop = v * 44; };
    el.addEventListener('wheel', function (ev) { ev.stopPropagation(); }, { passive: true });
    // drag the wheel with the mouse (the page has no touch screen)
    el.addEventListener('mousedown', function (ev) {
      if (ev.button !== 0) return;
      var y0 = ev.clientY, s0 = el.scrollTop, ratio = el.getBoundingClientRect().height / (el.offsetHeight || 1) || 1, moved = false;
      el.style.scrollSnapType = 'none';
      function mv(e) { moved = true; el.scrollTop = s0 - (e.clientY - y0) / ratio; }
      function up() {
        document.removeEventListener('mousemove', mv, true); document.removeEventListener('mouseup', up, true);
        el.style.scrollSnapType = '';
        el.scrollTo({ top: Math.round(el.scrollTop / 44) * 44, behavior: 'smooth' });
      }
      document.addEventListener('mousemove', mv, true); document.addEventListener('mouseup', up, true);
      ev.preventDefault();
    });
    setTimeout(function () { el.__set(initial || 0); }, 0);
    return el;
  }
  function fillWheel(slot, count, initial) {
    slot.innerHTML = '';
    var w = wheel(count, initial);
    slot.appendChild(w);
    return w;
  }

  function openAlarmEditor(id) {
    var a = id ? alarms().filter(function (x) { return x.id === id; })[0] : null;
    var now = new Date();
    st.draft = a ? JSON.parse(JSON.stringify(a)) : { id: uid(), h: now.getHours(), m: (now.getMinutes() + 1) % 60, label: '', repeat: [], on: true, src: 'real', snooze: true, isNew: true };
    var sheet = $('[data-bp="ck-aedit"]');
    sheet.classList.add('bp-show');
    $('[data-bp="ck-aedit-title"]').textContent = a ? t('ckAlarmEdit') : t('ckAlarmNew');
    st.wH = fillWheel($('[data-bp="ck-wh"]'), 24, st.draft.h);
    st.wM = fillWheel($('[data-bp="ck-wm"]'), 60, st.draft.m);
    $('[data-bp="ck-label"]').value = st.draft.label || '';
    $('[data-bp="ck-delete"]').style.display = a ? 'block' : 'none';
    renderDraft();
  }
  function renderDraft() {
    var d = st.draft;
    var names = dayNames(), order = [1, 2, 3, 4, 5, 6, 0];
    $('[data-bp="ck-days"]').innerHTML = order.map(function (n) {
      return '<button class="bp-ck-day' + (d.repeat.indexOf(n) >= 0 ? ' bp-on' : '') + '" data-day="' + n + '" type="button">' + esc(names[n]) + '</button>';
    }).join('');
    Array.prototype.forEach.call(view.querySelectorAll('[data-src]'), function (b) { b.classList.toggle('bp-on', b.getAttribute('data-src') === d.src); });
    $('[data-bp="ck-snooze"]').classList.toggle('bp-on', !!d.snooze);
  }
  function saveDraft() {
    var d = st.draft; if (!d) return;
    d.h = st.wH.__get(); d.m = st.wM.__get(); d.label = $('[data-bp="ck-label"]').value.trim(); d.on = true; d.last = '';
    var isNew = d.isNew; delete d.isNew;
    var list = alarms();
    if (isNew) list.push(d); else { for (var i = 0; i < list.length; i++) if (list[i].id === d.id) list[i] = d; }
    ud().set('alarms', list);
    closeAlarmEditor(); renderAlarms(); ensureTimers();
  }
  function closeAlarmEditor() { $('[data-bp="ck-aedit"]').classList.remove('bp-show'); st.draft = null; }

  // ================================================================== stopwatch
  function swMs() { return sw.acc + (sw.run ? performance.now() - sw.t0 : 0); }
  function fmtSw(ms) {
    var c = Math.floor(ms / 10) % 100, s = Math.floor(ms / 1000) % 60, m = Math.floor(ms / 60000);
    return pad(m) + ':' + pad(s) + ',' + pad(c);
  }
  function renderSw() {
    var big = $('[data-bp="ck-swtime"]'); if (big) core.setText(big, fmtSw(swMs()));
  }
  function renderSwButtons() {
    var left = $('[data-bp="ck-swleft"]'), right = $('[data-bp="ck-swright"]');
    var running = sw.run, has = swMs() > 0;
    left.textContent = running ? t('ckLap') : t('ckReset'); left.classList.toggle('bp-dim', !running && !has);
    right.textContent = running ? t('ckStop') : t('ckStart'); right.classList.toggle('bp-stop', running);
  }
  function renderLaps() {
    var host = $('[data-bp="ck-laps"]');
    var laps = sw.laps, n = laps.length;
    if (!n) { host.innerHTML = ''; return; }
    var times = laps.map(function (l) { return l.d; }), best = Math.min.apply(null, times), worst = Math.max.apply(null, times);
    host.innerHTML = laps.slice().reverse().map(function (l, i) {
      var idx = n - i, cls = n > 1 ? (l.d === best ? ' bp-best' : (l.d === worst ? ' bp-worst' : '')) : '';
      return '<div class="bp-ck-lap' + cls + '"><span>' + esc(t('ckLap')) + ' ' + idx + '</span><span>' + fmtSw(l.d) + '</span></div>';
    }).join('');
  }
  function swLeft() {
    if (sw.run) { var total = swMs(); sw.laps.push({ d: total - sw.lapBase }); sw.lapBase = total; renderLaps(); }
    else { sw.acc = 0; sw.laps = []; sw.lapBase = 0; renderLaps(); renderSw(); renderSwButtons(); }
  }
  function swRight() {
    if (sw.run) { sw.acc = swMs(); sw.run = false; } else { sw.t0 = performance.now(); sw.run = true; }
    if (sw.run) { if (!swInt) swInt = setInterval(swTick, 50); } else if (swInt) { clearInterval(swInt); swInt = null; }
    renderSwButtons();
    ensureTimers();
  }

  // ================================================================== timer
  function tmLeftMs() { return tm.state === 'run' ? Math.max(0, tm.end - Date.now()) : tm.left; }
  function fmtTm(ms) {
    var s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return (h > 0 ? h + ':' : '') + (h > 0 ? pad(m) : String(m)) + ':' + pad(s % 60);
  }
  function renderTimer() {
    var panel = $('[data-panel="timer"]');
    panel.classList.toggle('bp-tm-active', tm.state !== 'idle');
    if (tm.state !== 'idle') {
      var left = tmLeftMs();
      core.setText($('[data-bp="ck-tmtime"]'), fmtTm(left));
      var frac = tm.total ? left / tm.total : 0;
      $('[data-bp="ck-tmring"]').style.strokeDashoffset = String(603 * (1 - frac));
      $('[data-bp="ck-tmpause"]').textContent = tm.state === 'run' ? t('ckPause') : t('ckResume');
      $('[data-bp="ck-tmpause"]').classList.toggle('bp-resume', tm.state !== 'run');
    }
    var start = $('[data-bp="ck-tmstart"]');
    if (start) {
      var any = st.tH && (st.tH.__get() + st.tM.__get() + st.tS.__get() > 0);
      start.classList.toggle('bp-dim', !any);
    }
  }
  function tmStart() {
    var ms = ((st.tH.__get() * 60 + st.tM.__get()) * 60 + st.tS.__get()) * 1000;
    if (ms <= 0) return;
    tm.total = ms; tm.end = Date.now() + ms; tm.state = 'run';
    renderTimer(); ensureTimers();
  }
  function tmCancel() { tm.state = 'idle'; renderTimer(); }
  function tmPause() {
    if (tm.state === 'run') { tm.left = tmLeftMs(); tm.state = 'pause'; }
    else if (tm.state === 'pause') { tm.end = Date.now() + tm.left; tm.state = 'run'; }
    renderTimer();
  }

  // ================================================================== ringing
  function audio() {
    try { if (!ring.ctx) ring.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ring.ctx.state === 'suspended') ring.ctx.resume(); } catch (e) { ring.ctx = null; }
    return ring.ctx;
  }
  function bell(freq, at, dur, vol) {
    var ctx = audio(); if (!ctx) return;
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + at;
    o.type = 'sine'; o.frequency.value = freq; o2.type = 'sine'; o2.frequency.value = freq * 2.01;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); o2.connect(g); g.connect(ctx.destination);
    o.start(t0); o2.start(t0); o.stop(t0 + dur + 0.05); o2.stop(t0 + dur + 0.05);
  }
  function ringPattern() {
    var notes = [784, 988, 1175, 1568, 1175, 988];
    notes.forEach(function (f, i) { bell(f, i * 0.16, 0.7, 0.16); });
    [784, 988, 1175, 1568, 1175, 988].forEach(function (f, i) { bell(f, 1.1 + i * 0.16, 0.7, 0.16); });
  }
  function startRinging(kind, title, label, alarm) {
    stopRinging(true);
    ring.kind = kind; ring.alarm = alarm || null;
    core.wake();
    var L = layer;
    $('[data-bp="ck-rtitle"]', L).textContent = title;
    $('[data-bp="ck-rtime"]', L).textContent = kind === 'timer' ? '' : pad(new Date().getHours()) + ':' + pad(new Date().getMinutes());
    $('[data-bp="ck-rlabel"]', L).textContent = label || '';
    $('[data-bp="ck-rsnooze"]', L).style.display = (kind === 'alarm' && alarm && alarm.snooze) ? 'block' : 'none';
    L.classList.add('bp-show');
    ringPattern(); ring.timer = setInterval(ringPattern, 2600);
    ring.stopT = setTimeout(function () { stopRinging(); }, 120000);
  }
  function stopRinging(silent) {
    if (ring.timer) { clearInterval(ring.timer); ring.timer = null; }
    if (ring.stopT) { clearTimeout(ring.stopT); ring.stopT = null; }
    if (layer) layer.classList.remove('bp-show');
    ring.kind = null; ring.alarm = null;
  }
  function snoozeRinging() {
    var a = ring.alarm;
    stopRinging();
    if (a) ring.snoozeAt = Date.now() + 9 * 60000, ring.snoozeAlarm = a;
  }

  function fireAlarm(a) {
    if (!(a.repeat && a.repeat.length)) { a.on = false; ud().touch('alarms'); renderAlarms(); }
    startRinging('alarm', t('ckAlarmWord'), a.label || '', a);
  }

  // ================================================================== ticking
  function dayMatch(a, d) { return !a.repeat || !a.repeat.length || a.repeat.indexOf(d.getDay()) >= 0; }
  function tick() {
    var now = new Date(), key = now.getFullYear() + '-' + now.getMonth() + '-' + now.getDate() + ' ' + now.getHours() + ':' + now.getMinutes();
    alarms().forEach(function (a) {
      if (!a.on || a.src === 'game') return;
      if (a.h === now.getHours() && a.m === now.getMinutes() && dayMatch(a, now) && a.last !== key) { a.last = key; fireAlarm(a); }
    });
    if (ring.snoozeAt && Date.now() >= ring.snoozeAt) { var sa = ring.snoozeAlarm; ring.snoozeAt = 0; if (sa) startRinging('alarm', t('ckAlarmWord'), sa.label || '', sa); }
    if (tm.state === 'run' && Date.now() >= tm.end) { tm.state = 'idle'; renderTimer(); startRinging('timer', t('ckTimerDone'), fmtTm(tm.total), null); }
    var active = view && view.classList.contains('bp-view-active');
    if (active) {
      if (st.tab === 'timer' && tm.state === 'run') renderTimer();
      if (st.tab === 'world' && now.getMinutes() !== lastWorldMin) renderWorld();
    }
  }
  function swTick() { if (sw.run && view && view.classList.contains('bp-view-active') && st.tab === 'stopwatch') renderSw(); }

  function needEnv() {
    var gameAlarm = alarms().some(function (a) { return a.on && a.src === 'game'; });
    var worldVisible = view && view.classList.contains('bp-view-active') && st.tab === 'world' && ud().get('clocks', ['game']).indexOf('game') >= 0;
    return gameAlarm || worldVisible;
  }
  function ensureTimers() {
    // the 1 s clock only runs while something needs it: an enabled alarm, a running timer, a snooze, or this app on screen
    var onScreen = view && view.classList.contains('bp-view-active');
    var needTick = alarms().some(function (a) { return a.on && a.src !== 'game'; }) || tm.state === 'run' || ring.snoozeAt > 0 || onScreen;
    if (needTick && !tickTimer) tickTimer = setInterval(tick, 1000);
    if (!needTick && tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    var envNeeded = needEnv();
    if (envNeeded && !envTimer) { envTimer = setInterval(function () { if (window.BeamPhone.bridge) window.BeamPhone.bridge.requestEnv(); }, 1500); if (window.BeamPhone.bridge) window.BeamPhone.bridge.requestEnv(); }
    if (!envNeeded && envTimer) { clearInterval(envTimer); envTimer = null; }
  }

  function onEnv(data) {
    if (!data || !data.ok || typeof data.time !== 'number') return;
    var cur = (((data.time * 24) + 12) % 24) * 60;
    var prev = game.min;
    game.min = cur;
    if (prev != null) {
      var fwd = cur >= prev ? cur - prev : cur + 1440 - prev;
      if (fwd > 0 && fwd < 180) {
        alarms().forEach(function (a) {
          if (!a.on || a.src !== 'game') return;
          var tg = a.h * 60 + a.m, crossed = cur >= prev ? (prev < tg && tg <= cur) : (tg > prev || tg <= cur);
          if (crossed) fireAlarm(a);
        });
      }
    }
    if (view && view.classList.contains('bp-view-active') && st.tab === 'world') {
      var g = $('[data-id="game"] .bp-ck-wtime');
      if (g) g.textContent = pad(Math.floor(cur / 60) % 24) + ':' + pad(Math.floor(cur) % 60);
    }
  }

  // ================================================================== markup + wiring
  function tabsHtml() {
    return '<div class="bp-ck-tabs"><div class="bp-ck-tabbar" data-sel="0"><i class="bp-ck-sel"></i>' +
      '<button data-tab="world" type="button">' + ICON.globe + '<span data-i18n="ckWorld">Мировые часы</span></button>' +
      '<button data-tab="alarm" type="button">' + ICON.alarm + '<span data-i18n="ckAlarm">Будильник</span></button>' +
      '<button data-tab="stopwatch" type="button">' + ICON.stopwatch + '<span data-i18n="ckStopwatch">Секундомер</span></button>' +
      '<button data-tab="timer" type="button">' + ICON.timer + '<span data-i18n="ckTimer">Таймер</span></button>' +
      '</div></div>';
  }
  function html() {
    return '' +
      '<div class="bp-ck-panel" data-panel="world">' +
      '  <div class="bp-ck-head"><button class="bp-ck-pill" data-bp="ck-edit-w" type="button" data-i18n="ckEdit">Изменить</button><button class="bp-ck-circle" data-bp="ck-add-w" type="button">' + ICON.plus + '</button></div>' +
      '  <div class="bp-ck-title" data-i18n="ckWorld">Мировые часы</div>' +
      '  <div class="bp-ck-scroll"><div class="bp-ck-list" data-bp="ck-world-list"></div></div>' +
      '</div>' +
      '<div class="bp-ck-panel" data-panel="alarm">' +
      '  <div class="bp-ck-head"><button class="bp-ck-pill" data-bp="ck-edit-a" type="button" data-i18n="ckEdit">Изменить</button><button class="bp-ck-circle" data-bp="ck-add-a" type="button">' + ICON.plus + '</button></div>' +
      '  <div class="bp-ck-title" data-i18n="ckAlarm">Будильник</div>' +
      '  <div class="bp-ck-scroll"><div class="bp-ck-list" data-bp="ck-alarm-list"></div></div>' +
      '</div>' +
      '<div class="bp-ck-panel" data-panel="stopwatch">' +
      '  <div class="bp-ck-swtime" data-bp="ck-swtime">00:00,00</div>' +
      '  <div class="bp-ck-btnrow"><button class="bp-ck-round bp-dim" data-bp="ck-swleft" type="button"></button><button class="bp-ck-round bp-go" data-bp="ck-swright" type="button"></button></div>' +
      '  <div class="bp-ck-laps" data-bp="ck-laps"></div>' +
      '</div>' +
      '<div class="bp-ck-panel" data-panel="timer">' +
      '  <div class="bp-ck-tmpick">' +
      '    <div class="bp-ck-wheels"><div class="bp-ck-band"></div>' +
      '      <div class="bp-ck-wcol"><div data-bp="ck-th"></div><span data-i18n="ckHours">часов</span></div>' +
      '      <div class="bp-ck-wcol"><div data-bp="ck-tm"></div><span data-i18n="ckMin">мин</span></div>' +
      '      <div class="bp-ck-wcol"><div data-bp="ck-ts"></div><span data-i18n="ckSec">сек</span></div>' +
      '    </div>' +
      '    <div class="bp-ck-btnrow"><button class="bp-ck-round bp-dim" data-bp="ck-tmcancel0" type="button" data-i18n="ckCancel">Отменить</button><button class="bp-ck-round bp-go bp-dim" data-bp="ck-tmstart" type="button" data-i18n="ckStart">Старт</button></div>' +
      '  </div>' +
      '  <div class="bp-ck-tmrun">' +
      '    <div class="bp-ck-ringwrap"><svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="96" class="bp-ck-ringbg"/><circle cx="110" cy="110" r="96" class="bp-ck-ringfg" data-bp="ck-tmring" transform="rotate(-90 110 110)"/></svg><div class="bp-ck-tmtime" data-bp="ck-tmtime">0:00</div></div>' +
      '    <div class="bp-ck-btnrow"><button class="bp-ck-round" data-bp="ck-tmcancel" type="button" data-i18n="ckCancel">Отменить</button><button class="bp-ck-round bp-orange" data-bp="ck-tmpause" type="button" data-i18n="ckPause">Пауза</button></div>' +
      '  </div>' +
      '</div>' +
      '<div class="bp-ck-sheet" data-bp="ck-city"><div class="bp-ck-sheethead"><span data-i18n="ckAddCity">Выберите город</span><button class="bp-ck-link" data-bp="ck-city-x" type="button" data-i18n="ckCancel">Отменить</button></div>' +
      '  <input class="bp-ck-input" data-bp="ck-city-q" type="text" spellcheck="false" autocomplete="off" /><div class="bp-ck-citylist" data-bp="ck-city-list"></div></div>' +
      '<div class="bp-ck-sheet bp-ck-aedit" data-bp="ck-aedit">' +
      '  <div class="bp-ck-sheethead"><button class="bp-ck-link" data-bp="ck-acancel" type="button" data-i18n="ckCancel">Отменить</button><b data-bp="ck-aedit-title"></b><button class="bp-ck-link bp-ck-bold" data-bp="ck-asave" type="button" data-i18n="ckSave">Сохранить</button></div>' +
      '  <div class="bp-ck-wheels bp-ck-bigwheels"><div class="bp-ck-band"></div><div data-bp="ck-wh"></div><span class="bp-ck-colon">:</span><div data-bp="ck-wm"></div></div>' +
      '  <div class="bp-ck-form">' +
      '    <div class="bp-ck-frow bp-ck-colrow"><span data-i18n="ckRepeat">Повтор</span><div class="bp-ck-days" data-bp="ck-days"></div></div>' +
      '    <div class="bp-ck-frow"><span data-i18n="ckLabel">Название</span><input class="bp-ck-fin" data-bp="ck-label" type="text" spellcheck="false" autocomplete="off" /></div>' +
      '    <div class="bp-ck-frow bp-ck-colrow"><span data-i18n="ckSource">Время</span><div class="bp-ck-seg"><button data-src="real" type="button" data-i18n="ckSrcReal">Реальное (ПК)</button><button data-src="game" type="button" data-i18n="ckSrcGame">Игровое (BeamNG)</button></div></div>' +
      '    <div class="bp-ck-frow"><span data-i18n="ckSnooze">Повторение сигнала</span><button class="bp-ck-switch" data-bp="ck-snooze" type="button"><i></i></button></div>' +
      '    <button class="bp-ck-delete" data-bp="ck-delete" type="button" data-i18n="ckDelete">Удалить будильник</button>' +
      '  </div>' +
      '</div>' +
      tabsHtml();
  }
  function layerHtml() {
    return '<div class="bp-ck-ringbox"><div class="bp-ck-rtitle" data-bp="ck-rtitle"></div><div class="bp-ck-rtime" data-bp="ck-rtime"></div><div class="bp-ck-rlabel" data-bp="ck-rlabel"></div>' +
      '<div class="bp-ck-rbtns"><button class="bp-ck-rbtn bp-ck-rsnz" data-bp="ck-rsnooze" type="button" data-i18n="ckSnoozeBtn">Отложить</button><button class="bp-ck-rbtn bp-ck-rstop" data-bp="ck-rstop" type="button" data-i18n="ckStopBtn">Остановить</button></div></div>';
  }

  function setTab(tab) {
    st.tab = tab; st.edit = false;
    var idx = { world: 0, alarm: 1, stopwatch: 2, timer: 3 }[tab];
    $('.bp-ck-tabbar').setAttribute('data-sel', String(idx));
    Array.prototype.forEach.call(view.querySelectorAll('.bp-ck-tabbar button'), function (b) { b.classList.toggle('bp-sel', b.getAttribute('data-tab') === tab); });
    Array.prototype.forEach.call(view.querySelectorAll('.bp-ck-panel'), function (p) { p.classList.toggle('bp-active', p.getAttribute('data-panel') === tab); });
    Array.prototype.forEach.call(view.querySelectorAll('[data-bp="ck-edit-w"],[data-bp="ck-edit-a"]'), function (b) { b.textContent = t('ckEdit'); });
    if (tab === 'world') renderWorld(); else if (tab === 'alarm') renderAlarms(); else if (tab === 'stopwatch') { renderSw(); renderSwButtons(); renderLaps(); } else renderTimer();
    ensureTimers();
  }

  function wire() {
    $('.bp-ck-tabbar').addEventListener('click', function (ev) { var b = ev.target.closest('button[data-tab]'); if (b) setTab(b.getAttribute('data-tab')); });
    // world
    $('[data-bp="ck-edit-w"]').addEventListener('click', function (ev) { st.edit = !st.edit; ev.currentTarget.textContent = st.edit ? t('ckDone') : t('ckEdit'); renderWorld(); });
    $('[data-bp="ck-add-w"]').addEventListener('click', openCityPicker);
    $('[data-bp="ck-world-list"]').addEventListener('click', function (ev) {
      var rm = ev.target.closest('[data-rmc]'); if (!rm) return;
      var id = rm.getAttribute('data-rmc');
      ud().set('clocks', ud().get('clocks', []).filter(function (c) { return c !== id; })); renderWorld(); ensureTimers();
    });
    $('[data-bp="ck-city-x"]').addEventListener('click', function () { $('[data-bp="ck-city"]').classList.remove('bp-show'); });
    $('[data-bp="ck-city-q"]').addEventListener('input', function (ev) { renderCityList(ev.target.value); });
    $('[data-bp="ck-city-q"]').addEventListener('keydown', function (ev) { ev.stopPropagation(); });
    $('[data-bp="ck-city-list"]').addEventListener('click', function (ev) {
      var c = ev.target.closest('[data-city]'); if (!c) return;
      var l = ud().get('clocks', ['local', 'game']); l.push(c.getAttribute('data-city')); ud().set('clocks', l);
      $('[data-bp="ck-city"]').classList.remove('bp-show'); renderWorld();
    });
    // alarms
    $('[data-bp="ck-edit-a"]').addEventListener('click', function (ev) { st.edit = !st.edit; ev.currentTarget.textContent = st.edit ? t('ckDone') : t('ckEdit'); renderAlarms(); });
    $('[data-bp="ck-add-a"]').addEventListener('click', function () { openAlarmEditor(null); });
    $('[data-bp="ck-alarm-list"]').addEventListener('click', function (ev) {
      var tog = ev.target.closest('[data-tog]'), rm = ev.target.closest('[data-rma]'), row = ev.target.closest('[data-aid]');
      if (tog) { var l = alarms(); l.forEach(function (a) { if (a.id === tog.getAttribute('data-tog')) a.on = !a.on; }); ud().set('alarms', l); renderAlarms(); ensureTimers(); return; }
      if (rm) { ud().set('alarms', alarms().filter(function (a) { return a.id !== rm.getAttribute('data-rma'); })); renderAlarms(); ensureTimers(); return; }
      if (row) openAlarmEditor(row.getAttribute('data-aid'));
    });
    $('[data-bp="ck-acancel"]').addEventListener('click', closeAlarmEditor);
    $('[data-bp="ck-asave"]').addEventListener('click', saveDraft);
    $('[data-bp="ck-delete"]').addEventListener('click', function () { var id = st.draft && st.draft.id; closeAlarmEditor(); ud().set('alarms', alarms().filter(function (a) { return a.id !== id; })); renderAlarms(); ensureTimers(); });
    $('[data-bp="ck-days"]').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-day]'); if (!b || !st.draft) return;
      var n = parseInt(b.getAttribute('data-day'), 10), i = st.draft.repeat.indexOf(n);
      if (i >= 0) st.draft.repeat.splice(i, 1); else st.draft.repeat.push(n);
      renderDraft();
    });
    view.querySelector('.bp-ck-seg').addEventListener('click', function (ev) { var b = ev.target.closest('[data-src]'); if (b && st.draft) { st.draft.src = b.getAttribute('data-src'); renderDraft(); } });
    $('[data-bp="ck-snooze"]').addEventListener('click', function () { if (st.draft) { st.draft.snooze = !st.draft.snooze; renderDraft(); } });
    $('[data-bp="ck-label"]').addEventListener('keydown', function (ev) { ev.stopPropagation(); });
    // stopwatch
    $('[data-bp="ck-swleft"]').addEventListener('click', swLeft);
    $('[data-bp="ck-swright"]').addEventListener('click', swRight);
    // timer
    st.tH = fillWheel($('[data-bp="ck-th"]'), 24, 0); st.tM = fillWheel($('[data-bp="ck-tm"]'), 60, 5); st.tS = fillWheel($('[data-bp="ck-ts"]'), 60, 0);
    ['tH', 'tM', 'tS'].forEach(function (k) { st[k].addEventListener('scroll', function () { renderTimer(); }); });
    $('[data-bp="ck-tmstart"]').addEventListener('click', tmStart);
    $('[data-bp="ck-tmcancel"]').addEventListener('click', tmCancel);
    $('[data-bp="ck-tmpause"]').addEventListener('click', tmPause);
    // ringing layer
    $('[data-bp="ck-rstop"]', layer).addEventListener('click', function () { stopRinging(); });
    $('[data-bp="ck-rsnooze"]', layer).addEventListener('click', snoozeRinging);
  }

  function mount(c) {
    core = c;
    core.addI18n(I18N);
    view = core.addView('clockx', html(), 'open-clock');
    layer = core.addLayer('alarm', layerHtml());
    if (!view) return;
    $('[data-bp="ck-city-q"]').setAttribute('placeholder', t('ckSearch'));
    wire();
    setTab('world');
    ud().onChange(function (key) { if (key === '*') { renderWorld(); renderAlarms(); ensureTimers(); } });
    ensureTimers();
  }

  window.BeamPhone.clockApp = { ring: function (title, label) { startRinging('alarm', title || 'Alarm', label || '', null); } };
  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: mount, onEnv: onEnv,
    onShow: function (name) { if (name === 'clockx' && view) { setTab(st.tab); } setTimeout(ensureTimers, 0); }
  });
})();
