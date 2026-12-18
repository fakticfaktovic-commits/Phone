// BeamPhone Dealership: live catalogue from the installed BeamNG vehicle library.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};
  var core = null, view = null, cars = [], filterText = '', filterType = 'all';
  var pending = null, previewPending = null, busy = false;

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;', "'":'&#39;' })[c]; }); }
  function rub(v) { return window.BeamPhone.profile.fmt(window.BeamPhone.profile.fromUsd((Number(v) || 0) / 90)); }
  function catalogRequest() {
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.world) window.BeamPhone.bridge.world('dealershipCatalog');
  }
  function appHtml() {
    return '<div class="dealer-app"><header class="dealer-header"><div class="dealer-kicker">BEAMPHONE • VEHICLE MARKET</div><div class="dealer-title-row"><div><h1>Автосалон</h1><p>Все автомобили, найденные в твоей библиотеке BeamNG</p></div><button type="button" class="dealer-refresh" data-dealer-action="refresh" title="Обновить">↻</button></div><div class="dealer-search"><span>⌕</span><input type="search" data-dealer-search placeholder="Поиск марки или модели…"></div><div class="dealer-filters"><button type="button" data-dealer-filter="all" class="active">Все</button><button type="button" data-dealer-filter="car">Легковые</button><button type="button" data-dealer-filter="truck">Внедорожники и пикапы</button><button type="button" data-dealer-filter="other">Остальные</button></div><div class="dealer-count" data-dealer-count>Загружаем библиотеку…</div></header><div class="dealer-grid" data-dealer-grid></div><div class="dealer-foot">Тест-драйв создаёт автомобиль рядом с текущим. Покупка сохраняет машину в карьерном гараже и требует активной карьеры и BeamBank.</div></div>';
  }
  function matches(car) {
    var hay = [car.name, car.brand, car.model, car.type, car.bodyStyle].join(' ').toLowerCase();
    if (filterText && hay.indexOf(filterText) < 0) return false;
    var type = (car.type + ' ' + car.bodyStyle + ' ' + car.model).toLowerCase();
    if (filterType === 'car') return !/(truck|pickup|bus|van|trailer|prop|plane|boat|motorcycle|bike|atv|tractor|train)/.test(type);
    if (filterType === 'truck') return /(truck|pickup|suv|off.?road|utility)/.test(type);
    if (filterType === 'other') return /(bus|van|trailer|prop|plane|boat|motorcycle|bike|atv|tractor|train)/.test(type);
    return true;
  }
  function render() {
    if (!view) return;
    var grid = view.querySelector('[data-dealer-grid]');
    var count = view.querySelector('[data-dealer-count]');
    if (!grid || !count) return;
    var filtered = cars.filter(matches);
    count.textContent = filtered.length + ' из ' + cars.length + ' автомобилей в библиотеке';
    if (!filtered.length) {
      grid.innerHTML = '<div class="dealer-empty"><b>Ничего не найдено</b><span>Измени запрос или категорию. Можно обновить список после установки новых модов.</span></div>';
      return;
    }
    grid.innerHTML = filtered.map(function (car) {
      var cfgs = Array.isArray(car.configs) ? car.configs : [];
      var configHtml = cfgs.length ? '<label class="dealer-config-label">Модификация / конфигурация<select data-dealer-config="' + car.id + '">' + cfgs.map(function (cfg, i) { return '<option value="' + (i + 1) + '" data-preview="' + esc(cfg.preview || '') + '">' + esc(cfg.name || cfg.key) + '</option>'; }).join('') + '</select></label>' : '<div class="dealer-config-none">Стандартная конфигурация</div>';
      var image = car.preview || ('/vehicles/' + car.model + '/' + car.model + '.jpg');
      return '<article class="dealer-card"><div class="dealer-photo"><img data-dealer-image="' + car.id + '" loading="lazy" src="' + esc(image) + '" alt="' + esc(car.name) + '" onerror="this.style.display=\'none\';this.parentNode.classList.add(\'no-photo\')"><span class="dealer-photo-fallback">🚘</span><span class="dealer-tag">' + esc(car.type || car.bodyStyle || 'Автомобиль') + '</span></div><div class="dealer-card-body"><div class="dealer-brand">' + esc(car.brand || 'BEAMNG LIBRARY') + '</div><h2>' + esc(car.name || car.model) + '</h2><div class="dealer-model-id">' + esc(car.model) + '</div><div class="dealer-price" data-dealer-price="' + car.id + '">' + esc(rub(priceFor(car, 1))) + '</div>' + configHtml + '<div class="dealer-actions"><button type="button" data-dealer-action="test" data-id="' + car.id + '">Тест-драйв</button><button type="button" class="dealer-buy" data-dealer-action="buy" data-id="' + car.id + '">Купить</button></div></div></article>';
    }).join('');
  }
  function priceFor(car, configIndex) {
    var cfg = car.configs && car.configs[configIndex - 1];
    return cfg && Number(cfg.value) > 0 ? Math.max(50000, Math.floor(Number(cfg.value) * 90)) : (Number(car.priceRub) || 250000);
  }
  function updateCardPrice(car) {
    var node = view.querySelector('[data-dealer-price=\"' + car.id + '\"]');
    if (node) node.textContent = rub(priceFor(car, selectedConfig(car)));
  }
  function selectedConfig(car) {
    var select = view.querySelector('[data-dealer-config="' + car.id + '"]');
    return select ? Math.max(1, Number(select.value) || 1) : 1;
  }
  function findCar(id) { for (var i = 0; i < cars.length; i++) if (Number(cars[i].id) === Number(id)) return cars[i]; return null; }
  function startSpawn(car, configIndex, mode, purchase) {
    if (busy) return;
    if (purchase) {
      var career = window.BeamPhone.taxiCareer;
      var bank = window.BeamPhone.bank;
      if (!career || !career.isStarted || !career.isStarted()) {
        window.BeamPhone.world.notify('bank', 'Автосалон', 'Чтобы сохранить покупку в гараже, сначала начни карьеру таксиста.');
        return;
      }
      if (!bank || !bank.isRegistered || !bank.isRegistered()) {
        window.BeamPhone.world.notify('bank', 'Автосалон', 'Сначала зарегистрируй счёт BeamBank.');
        return;
      }
      var priceMinor = window.BeamPhone.profile.fromUsd(priceFor(car, configIndex) / 90);
      var paid = bank.debit(priceMinor, 'dealership', 'Покупка автомобиля: ' + car.name, false);
      if (!paid) {
        window.BeamPhone.world.notify('bank', 'Автосалон', 'Недостаточно денег на счёте для покупки.');
        return;
      }
      pending = { id: car.id, paidMinor: paid, priceMinor: priceMinor, configIndex: configIndex, name: car.name, model: car.model, config: (car.configs && car.configs[configIndex - 1] && car.configs[configIndex - 1].key) || '' };
    } else {
      previewPending = { id: car.id };
    }
    busy = true;
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.world) {
      window.BeamPhone.bridge.world('dealershipSpawn', Number(car.id), Number(configIndex) || 1, mode);
    } else {
      busy = false;
      if (pending) { window.BeamPhone.bank.credit(pending.paidMinor, 'dealership_refund', 'Возврат: автосалон недоступен'); pending = null; }
    }
  }
  function onWorldEvent(data) {
    if (!data) return;
    if (data.type === 'dealershipCatalog') {
      cars = Array.isArray(data.list) ? data.list : [];
      render();
    } else if (data.type === 'dealershipSpawn') {
      busy = false;
      if (pending && Number(data.id) === Number(pending.id)) {
        var p = pending; pending = null;
        if (data.ok) {
          var career = window.BeamPhone.taxiCareer;
          var added = career.addOwnedVehicle({
            id: window.BeamPhone.profile.uid('car'), modelId: p.model, name: p.name,
            config: p.config, purchasePriceMinor: p.paidMinor, condition: 100, fuel: 100
          });
          if (added && added.ok) window.BeamPhone.world.notify('bank', 'Покупка завершена', p.name + ' добавлен в карьерный гараж.');
          else {
            window.BeamPhone.bank.credit(p.paidMinor, 'dealership_refund', 'Возврат: не удалось записать автомобиль в гараж');
            window.BeamPhone.world.notify('bank', 'Автосалон', 'Не удалось сохранить автомобиль в гараже. Деньги возвращены.');
          }
        } else {
          window.BeamPhone.bank.credit(p.paidMinor, 'dealership_refund', 'Возврат: автомобиль не появился');
          window.BeamPhone.world.notify('bank', 'Автосалон', 'Не удалось создать автомобиль. Деньги возвращены.');
        }
      } else if (previewPending && Number(data.id) === Number(previewPending.id)) {
        previewPending = null;
        window.BeamPhone.world.notify('bank', 'Тест-драйв', data.ok ? 'Автомобиль создан рядом с тобой.' : 'Не удалось создать автомобиль для осмотра.');
      }
    }
  }
  function wire() {
    view.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('[data-dealer-action],[data-dealer-filter]') : ev.target;
      if (!btn || !view.contains(btn)) return;
      var action = btn.getAttribute('data-dealer-action');
      if (action === 'refresh') catalogRequest();
      else if (btn.hasAttribute('data-dealer-filter')) {
        filterType = btn.getAttribute('data-dealer-filter');
        Array.prototype.forEach.call(view.querySelectorAll('[data-dealer-filter]'), function (b) { b.classList.toggle('active', b === btn); });
        render();
      } else if (action === 'test' || action === 'buy') {
        var car = findCar(btn.getAttribute('data-id'));
        if (car) startSpawn(car, selectedConfig(car), 1, action === 'buy');
      }
    });
    view.addEventListener('change', function (ev) {
      var select = ev.target;
      if (select && select.hasAttribute('data-dealer-config')) { var car = findCar(select.getAttribute('data-dealer-config')); if (car) { updateCardPrice(car); var opt = select.options[select.selectedIndex]; var img = view.querySelector('[data-dealer-image=\"' + car.id + '\"]'); if (img) img.src = (opt && opt.getAttribute('data-preview')) || car.preview || ('/vehicles/' + car.model + '/' + car.model + '.jpg'); } }
    });
    var search = view.querySelector('[data-dealer-search]');
    search.addEventListener('input', function () { filterText = String(search.value || '').toLowerCase().trim(); render(); var next = view.querySelector('[data-dealer-search]'); if (next) { next.value = search.value; next.focus(); next.setSelectionRange(next.value.length,next.value.length); } });
  }
  function mount(c) {
    core = c;
    view = core.addView('dealership', appHtml(), 'open-dealership');
    if (!view) return;
    wire();
    if (window.BeamPhone.world && window.BeamPhone.world.subscribe) window.BeamPhone.world.subscribe(onWorldEvent);
    catalogRequest();
  }
  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: mount,
    onShow: function (name) { if (name === 'dealership') catalogRequest(); }
  });
})();
