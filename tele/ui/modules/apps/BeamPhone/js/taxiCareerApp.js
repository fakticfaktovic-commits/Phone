// BeamPhone Taxi Career app: first playable career screen.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var core = null, view = null, towView = null, career = null;

  var I18N = {
    tcTitle: { ru: 'Карьера таксиста', en: 'Taxi career' },
    tcApp: { ru: 'Карьера', en: 'Career' },
    tcStartTitle: { ru: 'Начни свой путь', en: 'Start your journey' },
    tcStartText: { ru: 'Начни с нуля, выполняй заказы, развивай навыки и постепенно собирай собственный автопарк.', en: 'Start from zero, complete trips, improve your skills and build your own fleet.' },
    tcStart: { ru: 'Начать карьеру', en: 'Start career' },
    tcLevel: { ru: 'Уровень', en: 'Level' },
    tcXp: { ru: 'Опыт', en: 'Experience' },
    tcRep: { ru: 'Репутация', en: 'Reputation' },
    tcTrips: { ru: 'Выполнено поездок', en: 'Completed trips' },
    tcFleet: { ru: 'Машин в гараже', en: 'Vehicles in garage' },
    tcDistance: { ru: 'Общий пробег', en: 'Total distance' },
    tcSkills: { ru: 'Навыки', en: 'Skills' },
    tcDriving: { ru: 'Вождение', en: 'Driving' },
    tcService: { ru: 'Обслуживание клиентов', en: 'Customer service' },
    tcNavigation: { ru: 'Навигация', en: 'Navigation' },
    tcMechanic: { ru: 'Механика', en: 'Mechanics' },
    tcComing: { ru: 'Следующий этап', en: 'Next step' },
    tcComingText: { ru: 'Стартовый капитал 5 000 ₽ начисляется на счёт BeamBank один раз. Выполняй заказы Uber, зарабатывай опыт и собирай автопарк.', en: 'A one-time 5,000 RUB starting grant is deposited to BeamBank. Complete Uber trips, earn XP and build your fleet.' },
    tcStarted: { ru: 'Карьера создана', en: 'Career created' }
  };

  function t(key) { return core.t(key); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>\"']/g, function (x) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;' })[x]; }); }
  function fmtDistance(m) {
    m = Math.max(0, Number(m) || 0);
    return m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' км' : Math.round(m) + ' м';
  }
  function html() {
    return '<div class="tc-app">' +
      '<header class="tc-header"><div class="tc-kicker">BEAMPHONE • EARTHNG</div><h1 data-i18n="tcTitle">Карьера таксиста</h1></header>' +
      '<div class="tc-content" data-tc="content"></div>' +
    '</div>';
  }
  function renderStart() {
    return '<section class="tc-start-card">' +
      '<div class="tc-emblem">✦</div>' +
      '<h2 data-i18n="tcStartTitle">Начни свой путь</h2>' +
      '<p data-i18n="tcStartText">Начни с нуля, выполняй заказы, развивай навыки и постепенно собирай собственный автопарк.</p>' +
      '<button class="tc-primary" data-tc-action="start" data-i18n="tcStart">Начать карьеру</button>' +
      '</section>' +
      '<div class="tc-footnote">Для получения стартовых 5 000 ₽ сначала открой счёт в BeamBank. Деньги будут начислены при создании карьеры или при следующем открытии приложения.</div>';
  }
  function skillRow(key, value) {
    var n = Math.max(0, Math.min(100, Number(value) || 0));
    return '<div class="tc-skill"><div><span data-i18n="' + key + '">' + t(key) + '</span><b>' + n + '/100</b></div><i><em style="width:' + n + '%"></em></i></div>';
  }
  function renderActive(s) {
    var xpInto = s.xp, level = 1;
    while (level < s.level) { xpInto -= level * 100; level++; }
    var need = level * 100;
    var pct = Math.max(0, Math.min(100, need ? xpInto / need * 100 : 0));
    var repairPoints = window.BeamPhone.taxiRepairPoints || [];
    var activeCar = null;
    for (var ac = 0; ac < s.ownedVehicles.length; ac++) if (s.ownedVehicles[ac].id === s.activeVehicleId) activeCar = s.ownedVehicles[ac];
    return '<section class="tc-level-card"><div class="tc-level-top"><div><small data-i18n="tcLevel">Уровень</small><strong>' + s.level + '</strong></div><div class="tc-xp"><span data-i18n="tcXp">Опыт</span><b>' + s.xp + ' XP</b></div></div>' +
      '<div class="tc-progress"><i style="width:' + pct + '%"></i></div><div class="tc-progress-label">' + Math.max(0, xpInto) + ' / ' + need + ' XP</div></section>' +
      '<div class="tc-stats">' +
      '<div class="tc-stat"><span data-i18n="tcRep">Репутация</span><b>' + s.reputation + '/100</b></div>' +
      '<div class="tc-stat"><span data-i18n="tcTrips">Выполнено поездок</span><b>' + s.stats.completedTrips + '</b></div>' +
      '<div class="tc-stat"><span data-i18n="tcFleet">Машин в гараже</span><b>' + s.ownedVehicles.length + '</b></div>' +
      '<div class="tc-stat"><span data-i18n="tcDistance">Общий пробег</span><b>' + fmtDistance(s.stats.distanceMeters) + '</b></div>' +
      '</div>' +
      '<section class="tc-section"><h3 data-i18n="tcSkills">Навыки</h3>' +
      skillRow('tcDriving', s.skills.driving) + skillRow('tcService', s.skills.customerService) +
      skillRow('tcNavigation', s.skills.navigation) + skillRow('tcMechanic', s.skills.mechanic) + '</section>' +
      '<section class="tc-section"><h3>Гараж</h3>' +
      (s.repairDebtMinor > 0 ? '<p class="tc-debt">Долг за ремонт: ' + window.BeamPhone.profile.fmt(s.repairDebtMinor) + ' · 30% заработка уходит на погашение.</p>' : '') +
      (s.ownedVehicles.length ? s.ownedVehicles.map(function (v) {
        return '<div class="tc-stat" style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:8px 0"><div><b>' + esc(v.name) + '</b><small style="display:block;opacity:.65">' + (s.activeVehicleId === v.id ? 'Активный автомобиль' : 'В автопарке') + '</small></div><button type="button" data-tc-action="spawn-nearby" data-id="' + esc(v.id) + '">Рядом</button><button type="button" data-tc-action="spawn-replace" data-id="' + esc(v.id) + '">Заменить текущую</button>' +
          (s.activeVehicleId === v.id ? '' : '<button type="button" data-tc-action="active" data-id="' + esc(v.id) + '">Выбрать</button>') + '</div>';
      }).join('') : '<p>Пока нет собственных автомобилей.</p>') +
      '</section>' +
      '<section class="tc-section"><h3>Автосалон</h3>' +
      ((window.BeamPhone.taxiCareerCatalog || []).length ? window.BeamPhone.taxiCareerCatalog.map(function (v) {
        var owned = s.ownedVehicles.some(function (o) { return o.modelId === v.model; });
        var requiredLevel = Math.max(1, Number(v.unlockLevel) || 1);
        var unlocked = s.level >= requiredLevel;
        var price = window.BeamPhone.profile.fromUsd(Number(v.priceRub || 0) / 90);
        var status = owned ? '<span>Куплен</span>' : (unlocked ? '<button type="button" data-tc-action="buy" data-id="' + Number(v.id) + '">Купить</button>' : '<span class="tc-locked">🔒 Откроется с уровня ' + requiredLevel + '</span>');
        return '<div class="tc-stat" style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:8px 0"><div><b>' + esc(v.name) + '</b><small style="display:block;opacity:.65">' + esc(v.category || 'Автомобили') + ' · ' + window.BeamPhone.profile.fmt(price) + ' · Ур. ' + requiredLevel + (Number(v.condition) < 30 ? ' · Под восстановление' : '') + '</small></div>' + status + '</div>';
      }).join('') : '<p>Загружаем список доступных автомобилей…</p>') +
      '</section>' +
      '<section class="tc-next"><b>Обслуживание</b><p>Стоимость ремонта зависит от количества повреждённых узлов и тяжести повреждений; лимит — 10 000 ₽ без учёта эвакуации. Если денег не хватает, разница оформляется в аварийный кредит с возвратом 3× суммы; 30% будущих заработков пойдёт на погашение.</p><button type="button" data-tc-action="open-tow">Открыть приложение «Эвакуатор»</button><button type="button" data-tc-action="fuel">Заправить автомобиль</button><p>Топливо оплачивается по фактическому объёму через BeamBank.</p></section>' +
      '<section class="tc-section tc-debug"><h3>DEBUG / ТЕСТИРОВАНИЕ</h3><p>Тестовые начисления идут на BeamBank в рублёвом эквиваленте.</p>' +
      '<div class="tc-debug-row"><button type="button" data-tc-action="debug-cash" data-amount="1000">+1 000 ₽</button><button type="button" data-tc-action="debug-cash" data-amount="10000">+10 000 ₽</button><button type="button" data-tc-action="debug-cash" data-amount="1000000">+1 000 000 ₽</button></div>' +
      '<div class="tc-debug-row"><button type="button" data-tc-action="debug-xp" data-amount="100">+100 XP</button><button type="button" data-tc-action="debug-xp" data-amount="1000">+1 000 XP</button><button type="button" data-tc-action="debug-rep" data-amount="10">+10 репутации</button></div>' +
      '<div class="tc-debug-row"><button type="button" data-tc-action="debug-trip">Тестовая поездка</button><button type="button" data-tc-action="debug-refresh">Обновить список машин</button><button type="button" data-tc-action="debug-reset">Сбросить прогресс</button></div></section>';
  }

  function towHtml() {
    return '<div class="tc-app tc-tow-app"><header class="tc-header"><div class="tc-kicker">BEAMPHONE • ROADSIDE ASSISTANCE</div><h1>Эвакуатор</h1></header><div class="tc-content" data-tow="content"></div></div>';
  }
  function renderTow() {
    if (!towView || !career) return;
    var content = towView.querySelector('[data-tow="content"]');
    if (!content) return;
    var s = career.get(), active = null;
    for (var i = 0; i < s.ownedVehicles.length; i++) if (s.ownedVehicles[i].id === s.activeVehicleId) active = s.ownedVehicles[i];
    var points = window.BeamPhone.taxiRepairPoints || [], scanning = !!window.BeamPhone.taxiRepairPointsScanning;
    var damage = window.BeamPhone.taxiDamageSnapshot || {};
    var damageParts = Math.max(0, Math.min(20, Number(damage.parts) || 0));
    var damageEnergy = Math.max(0, Number(damage.energy) || 0);
    var repairRub = Math.max(500, Math.min(10000, 500 + damageParts * 300 + Math.min(2500, Math.floor(damageEnergy / 500000) * 250)));
    var repairCost = window.BeamPhone.profile.fromUsd(repairRub / 90);
    var body = '<section class="tc-section"><h3>Текущий автомобиль</h3><b>' + esc(active ? active.name : 'Текущий автомобиль (включая стартовую машину)') + '</b><p>' + (active ? ('Состояние: ' + Math.round(Number(active.condition) || 0) + '% · повреждённых узлов: ' + (Number(damage.parts) || 0)) : 'Эвакуатор будет обслуживать машину, на которой ты сейчас ездишь или ездил последней.') + '</p><button type="button" data-tow-action="scan">Найти мастерские и точки эвакуации</button></section>';
    if (s.repairDebtMinor > 0) body += '<section class="tc-section"><b>Долг за ремонт: ' + window.BeamPhone.profile.fmt(s.repairDebtMinor) + '</b><p>30% будущего заработка автоматически направляется на погашение.</p></section>';
    body += '<section class="tc-section"><h3>Куда эвакуировать</h3>';
    if (scanning) body += '<p>Ищем сервисные точки на текущей карте…</p>';
    else if (!points.length) body += '<p>Точки пока не найдены. Нажми поиск ещё раз после загрузки карты.</p>';
    else body += points.map(function (p) {
      var towRub = 500 + Math.max(0, Number(p.d) || 0) / 1000 * 35;
      var towMinor = window.BeamPhone.profile.fromUsd(towRub / 90);
      var total = repairCost + towMinor;
      return '<div class="tc-stat"><b>' + esc(p.name || 'Сервисная точка') + '</b><small style="display:block;opacity:.7;margin:6px 0">' + (Number(p.d) / 1000).toFixed(1) + ' км · эвакуация ' + window.BeamPhone.profile.fmt(towMinor) + ' · ремонт и эвакуация примерно ' + window.BeamPhone.profile.fmt(total) + (p.fallback ? ' · запасная точка' : '') + '</small><button type="button" data-tow-action="tow" data-id="' + Number(p.id) + '">Вызвать эвакуатор</button></div>';
    }).join('');
    body += '</section><section class="tc-next"><b>Условия ремонта</b><p>После эвакуации автомобиль будет ждать ремонта около 25 секунд. Если средств не хватит, оформится аварийная рассрочка: долг составит тройную сумму недостающих денег.</p></section>';
    content.innerHTML = body;
  }
  function wireTow() {
    if (!towView) return;
    towView.addEventListener('click', function (ev) {
      var btn = ev.target;
      while (btn && btn !== towView && !btn.getAttribute('data-tow-action')) btn = btn.parentNode;
      if (!btn || btn === towView) return;
      var action = btn.getAttribute('data-tow-action');
      if (action === 'scan') {
        var res = career.requestRepairPoints();
        if (!res.ok) window.BeamPhone.world.notify('bank', 'Эвакуатор', 'Сначала выбери автомобиль в гараже.');
        renderTow();
      } else if (action === 'tow') {
        var resTow = career.repairAtPoint(Number(btn.getAttribute('data-id')));
        if (!resTow.ok) window.BeamPhone.world.notify('bank', 'Эвакуатор', 'Не удалось начать эвакуацию: ' + resTow.error);
        renderTow();
      }
    });
  }
  function render() {
    if (!view) return;
    career = window.BeamPhone.taxiCareer;
    if (!career) return;
    var s = career.get();
    var content = view.querySelector('[data-tc="content"]');
    if (!content) return;
    content.innerHTML = s.status === 'active' ? renderActive(s) : renderStart();
    core.translate(content);
  }
  function wire() {
    view.addEventListener('click', function (ev) {
      var btn = ev.target;
      while (btn && btn !== view && !btn.getAttribute('data-tc-action')) btn = btn.parentNode;
      if (!btn || btn === view) return;
      var action = btn.getAttribute('data-tc-action');
      if (action === 'open-tow') {
        if (core.openApp) core.openApp('tow');
      } else if (action === 'start') {
        var result = career.start({});
        if (result && result.ok) render();
      } else if (action === 'buy') {
        var catalog = window.BeamPhone.taxiCareerCatalog || [], entry = null, id = Number(btn.getAttribute('data-id'));
        for (var i = 0; i < catalog.length; i++) if (Number(catalog[i].id) === id) entry = catalog[i];
        if (entry) {
          var bought = career.purchaseVehicle(entry);
          if (!bought.ok) window.BeamPhone.world.notify('bank', 'Покупка автомобиля', bought.error === 'insufficient_funds' ? 'Недостаточно денег на счёте.' : (bought.error === 'level_locked' ? 'Автомобиль откроется на уровне ' + bought.requiredLevel + '.' : 'Не удалось начать покупку.'));
          render();
        }
      } else if (action === 'spawn-nearby' || action === 'spawn-replace') {
        career.spawnOwnedVehicle(btn.getAttribute('data-id'), action === 'spawn-nearby' ? 'nearby' : 'replace');
      } else if (action === 'active') {
        career.setActiveVehicle(btn.getAttribute('data-id'));
        render();
      } else if (action === 'repair') {
        var repaired = career.repairActiveVehicle();
        if (!repaired.ok) window.BeamPhone.world.notify('bank', 'Ремонт', repaired.error === 'insufficient_funds' ? 'Недостаточно денег на счёте.' : 'Нет активного автомобиля или ремонт уже выполняется.');
      } else if (action === 'tow-repair') {
        var tow = career.repairAtPoint(Number(btn.getAttribute('data-id')));
        if (!tow.ok) window.BeamPhone.world.notify('bank', 'Эвакуация и ремонт', tow.error === 'insufficient_funds' ? 'Не хватает денег и не удалось оформить кредит.' : 'Не удалось начать эвакуацию: ' + tow.error);
      } else if (action === 'fuel') {
        if (core.showView) core.showView('bank');
        if (window.BeamPhone.bankX) window.BeamPhone.bankX.openPage('fuel');
      } else if (action === 'debug-cash') {
        var cash = career.debugGrantRub(Number(btn.getAttribute('data-amount')));
        if (!cash.ok) window.BeamPhone.world.notify('bank', 'DEBUG', 'Сначала зарегистрируй BeamBank.');
      } else if (action === 'debug-xp') {
        career.debugAddXp(Number(btn.getAttribute('data-amount')));
      } else if (action === 'debug-rep') {
        career.debugAddRep(Number(btn.getAttribute('data-amount')));
      } else if (action === 'debug-trip') {
        career.debugTrip();
      } else if (action === 'debug-refresh') {
        if (window.BeamPhone.bridge && window.BeamPhone.bridge.world) window.BeamPhone.bridge.world('careerCatalog');
      } else if (action === 'debug-reset') {
        career.debugResetProgress();
      }
    });
  }
  function mount(c) {
    core = c;
    career = window.BeamPhone.taxiCareer;
    if (!career) { console.error('[BeamPhone] taxiCareer core is unavailable'); return; }
    core.addI18n(I18N);
    view = core.addView('career', html(), 'open-career');
    towView = core.addView('tow', towHtml(), 'open-tow');
    if (!view) return;
    wire();
    wireTow();
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.world) window.BeamPhone.bridge.world('careerCatalog');
    render();
    career.onChange(function () { if (core.currentView() === 'career') render(); if (core.currentView() === 'tow') renderTow(); });
  }
  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: mount,
    onShow: function (name) { if (name === 'career') { if (window.BeamPhone.bridge && window.BeamPhone.bridge.world) window.BeamPhone.bridge.world('careerCatalog'); render(); } else if (name === 'tow') { career.requestRepairPoints(); renderTow(); } }
  });
})();
