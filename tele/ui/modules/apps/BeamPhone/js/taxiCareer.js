// BeamPhone Taxi Career Core
// Separate career progression data stored through the existing userdata.js layer.
// This module deliberately does not alter Uber payouts, bank balances, vehicle spawning,
// or EarthNG routing. Those integrations will be added only after this data layer is tested.
(function () {
  'use strict';

  window.BeamPhone = window.BeamPhone || {};

  var KEY = 'taxiCareer';
  var SCHEMA_VERSION = 1;
  var listeners = [];
  var spawnPending = null;

  function ud() { return window.BeamPhone.userData; }
  function now() { return Date.now(); }
  function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
  function number(value, fallback, min, max) {
    var n = Number(value);
    if (!isFinite(n)) n = fallback;
    if (n < min) n = min;
    if (n > max) n = max;
    return Math.floor(n);
  }
  function copy(value) {
    try { return JSON.parse(JSON.stringify(value)); } catch (e) { return null; }
  }
  function blankState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      status: 'not_started',
      createdAt: 0,
      updatedAt: now(),
      xp: 0,
      level: 1,
      reputation: 50,
      ownedVehicles: [],
      activeVehicleId: null,
      starterGrantPending: false,
      starterGrantIssued: false,
      repairDebtMinor: 0,
      repairLoanPrincipalMinor: 0,
      skills: {
        driving: 0,
        customerService: 0,
        navigation: 0,
        mechanic: 0
      },
      unlockedRegions: [],
      stats: {
        completedTrips: 0,
        cancelledTrips: 0,
        distanceMeters: 0,
        grossEarningsMinor: 0
      }
    };
  }
  function normalize(raw) {
    var s = isObject(raw) ? raw : blankState();
    var d = blankState();
    var legacyGrantState = typeof s.starterGrantPending !== 'boolean' && typeof s.starterGrantIssued !== 'boolean';
    s.schemaVersion = SCHEMA_VERSION;
    s.status = s.status === 'active' ? 'active' : 'not_started';
    s.createdAt = number(s.createdAt, 0, 0, 9007199254740991);
    s.updatedAt = number(s.updatedAt, now(), 0, 9007199254740991);
    s.xp = number(s.xp, 0, 0, 2147483647);
    s.level = levelForXp(s.xp);
    s.reputation = number(s.reputation, 50, 0, 100);
    s.ownedVehicles = Array.isArray(s.ownedVehicles) ? s.ownedVehicles.filter(function (v) {
      return isObject(v) && typeof v.id === 'string' && v.id.length > 0;
    }) : [];
    s.activeVehicleId = typeof s.activeVehicleId === 'string' ? s.activeVehicleId : null;
    s.starterGrantPending = legacyGrantState && s.status === 'active' ? true : !!s.starterGrantPending;
    s.starterGrantIssued = !!s.starterGrantIssued;
    s.repairDebtMinor = number(s.repairDebtMinor, 0, 0, 2147483647);
    s.repairLoanPrincipalMinor = number(s.repairLoanPrincipalMinor, 0, 0, 2147483647);
    if (s.activeVehicleId && !hasVehicle(s, s.activeVehicleId)) s.activeVehicleId = null;
    s.skills = isObject(s.skills) ? s.skills : d.skills;
    ['driving', 'customerService', 'navigation', 'mechanic'].forEach(function (key) {
      s.skills[key] = number(s.skills[key], 0, 0, 100);
    });
    s.unlockedRegions = Array.isArray(s.unlockedRegions) ? s.unlockedRegions.filter(function (v) {
      return typeof v === 'string' && v.length > 0;
    }) : [];
    s.stats = isObject(s.stats) ? s.stats : d.stats;
    ['completedTrips', 'cancelledTrips', 'distanceMeters', 'grossEarningsMinor'].forEach(function (key) {
      s.stats[key] = number(s.stats[key], 0, 0, 2147483647);
    });
    return s;
  }
  function rawState() {
    return ud() ? ud().get(KEY, null) : null;
  }
  function getState() {
    var raw = rawState();
    return raw ? normalize(raw) : blankState();
  }
  function save(state) {
    if (!ud()) return false;
    state.updatedAt = now();
    ud().set(KEY, state);
    ud().flush();
    notify();
    return true;
  }
  function notify() {
    var snapshot = getState();
    listeners.slice().forEach(function (fn) {
      try { fn(copy(snapshot)); } catch (e) {}
    });
  }
  function hasVehicle(state, id) {
    for (var i = 0; i < state.ownedVehicles.length; i++) {
      if (state.ownedVehicles[i].id === id) return true;
    }
    return false;
  }
  function levelForXp(xp) {
    var level = 1;
    var remaining = Math.max(0, number(xp, 0, 0, 2147483647));
    while (level < 100 && remaining >= level * 100) {
      remaining -= level * 100;
      level++;
    }
    return level;
  }
  function grantStarterFunds(state) {
    if (!state || state.status !== 'active' || state.starterGrantIssued) return false;
    var bank = window.BeamPhone.bank, profile = window.BeamPhone.profile;
    if (!bank || !bank.isRegistered || !bank.isRegistered() || !bank.creditOnce || !profile || !profile.fromUsd) {
      if (!state.starterGrantPending) { state.starterGrantPending = true; save(state); }
      return false;
    }
    // RUB 5,000 converted to the phone's configured currency (the profile rate table is RUB/USD based).
    var amount = profile.fromUsd(5000 / 90);
    if (!bank.creditOnce(amount, 'career', 'Стартовый капитал карьеры — 5 000 ₽', 'taxiCareerStarter5000RUB')) return false;
    state.starterGrantPending = false;
    state.starterGrantIssued = true;
    save(state);
    return true;
  }
  function start(options) {
    var current = rawState();
    if (current && current.status === 'active') return { ok: false, error: 'already_started' };
    var s = blankState();
    s.status = 'active';
    s.createdAt = now();
    if (options && typeof options.regionId === 'string' && options.regionId) {
      s.unlockedRegions.push(options.regionId);
    }
    if (options && typeof options.starterVehicleId === 'string' && options.starterVehicleId) {
      s.starterVehicleId = options.starterVehicleId;
    }
    s.starterGrantPending = true;
    save(s);
    grantStarterFunds(getState());
    return { ok: true, state: copy(getState()) };
  }
  function addExperience(amount) {
    var s = getState();
    if (s.status !== 'active') return { ok: false, error: 'career_not_started' };
    var before = s.level;
    s.xp = number(s.xp + number(amount, 0, 0, 10000000), 0, 0, 2147483647);
    s.level = levelForXp(s.xp);
    save(s);
    return { ok: true, xp: s.xp, level: s.level, leveledUp: s.level > before };
  }
  function addReputation(amount) {
    var s = getState();
    if (s.status !== 'active') return false;
    s.reputation = number(s.reputation + number(amount, 0, -100, 100), 50, 0, 100);
    save(s);
    return s.reputation;
  }
  function addOwnedVehicle(vehicle) {
    var s = getState();
    if (s.status !== 'active') return { ok: false, error: 'career_not_started' };
    if (!isObject(vehicle) || typeof vehicle.id !== 'string' || !vehicle.id) {
      return { ok: false, error: 'invalid_vehicle' };
    }
    if (hasVehicle(s, vehicle.id)) return { ok: false, error: 'vehicle_exists' };
    var item = {
      id: vehicle.id,
      modelId: typeof vehicle.modelId === 'string' ? vehicle.modelId : '',
      name: typeof vehicle.name === 'string' ? vehicle.name : '',
      config: typeof vehicle.config === 'string' ? vehicle.config : '',
      purchasedAt: number(vehicle.purchasedAt, now(), 0, 9007199254740991),
      purchasePriceMinor: number(vehicle.purchasePriceMinor, 0, 0, 2147483647),
      condition: number(vehicle.condition, 100, 0, 100),
      fuel: number(vehicle.fuel, 100, 0, 100)
    };
    s.ownedVehicles.push(item);
    if (!s.activeVehicleId) s.activeVehicleId = item.id;
    save(s);
    return { ok: true, vehicle: copy(item) };
  }
  function setActiveVehicle(id) {
    var s = getState();
    if (s.status !== 'active') return { ok: false, error: 'career_not_started' };
    if (!hasVehicle(s, id)) return { ok: false, error: 'vehicle_not_owned' };
    s.activeVehicleId = id;
    save(s);
    return { ok: true, activeVehicleId: id };
  }
  function removeOwnedVehicle(id) {
    var s = getState();
    if (s.status !== 'active') return { ok: false, error: 'career_not_started' };
    var found = false;
    s.ownedVehicles = s.ownedVehicles.filter(function (v) {
      if (v.id === id) { found = true; return false; }
      return true;
    });
    if (!found) return { ok: false, error: 'vehicle_not_owned' };
    if (s.activeVehicleId === id) s.activeVehicleId = s.ownedVehicles.length ? s.ownedVehicles[0].id : null;
    save(s);
    return { ok: true };
  }
  function recordTrip(result) {
    var s = getState();
    if (s.status !== 'active') return { ok: false, error: 'career_not_started' };
    result = isObject(result) ? result : {};
    s.stats.completedTrips++;
    s.stats.distanceMeters += number(result.distanceMeters, 0, 0, 100000000);
    var tripEarnings = number(result.earningsMinor, 0, 0, 2147483647);
    s.stats.grossEarningsMinor += tripEarnings;
    if (s.repairDebtMinor > 0 && tripEarnings > 0 && window.BeamPhone.bank && window.BeamPhone.bank.debit) {
      var installment = Math.min(s.repairDebtMinor, Math.floor(tripEarnings * 0.30));
      var paidInstallment = installment > 0 ? window.BeamPhone.bank.debit(installment, 'career_loan', 'Погашение дорогой рассрочки за ремонт', false) : 0;
      if (paidInstallment > 0) s.repairDebtMinor = Math.max(0, s.repairDebtMinor - paidInstallment);
    }
    s.xp += number(result.xp, 25, 0, 100000);
    s.level = levelForXp(s.xp);
    if (result.reputation !== undefined) {
      s.reputation = number(s.reputation + number(result.reputation, 0, -100, 100), 50, 0, 100);
    }
    save(s);
    return { ok: true, state: copy(s) };
  }
  var purchasePending = null;
  var repairPending = null;

  function purchaseVehicle(entry) {
    var s = getState(), bank = window.BeamPhone.bank, profile = window.BeamPhone.profile;
    if (s.status !== 'active') return { ok: false, error: 'career_not_started' };
    if (purchasePending) return { ok: false, error: 'purchase_pending' };
    if (!entry || !entry.id || !(Number(entry.priceRub) > 0) || !bank || !bank.isRegistered || !bank.isRegistered()) {
      return { ok: false, error: 'bank_or_vehicle_unavailable' };
    }
    var requiredLevel = number(entry.unlockLevel, 1, 1, 100);
    if (s.level < requiredLevel) return { ok: false, error: 'level_locked', requiredLevel: requiredLevel };
    var priceMinor = profile.fromUsd(Number(entry.priceRub || 0) / 90);
    var took = bank.debit(priceMinor, 'career', 'Покупка автомобиля: ' + String(entry.name || entry.model), false);
    if (!took) return { ok: false, error: 'insufficient_funds' };
    purchasePending = { catalogId: Number(entry.id), paidMinor: took, name: String(entry.name || entry.model || 'Автомобиль'), modelId: String(entry.model || ''), config: String(entry.config || ''), condition: Number(entry.condition || 100) };
    if (!window.BeamPhone.bridge || !window.BeamPhone.bridge.world) {
      bank.credit(took, 'career', 'Возврат за несостоявшуюся покупку', null);
      purchasePending = null;
      return { ok: false, error: 'bridge_unavailable' };
    }
    window.BeamPhone.bridge.world('careerSpawn', purchasePending.catalogId, s.level);
    return { ok: true, pending: true, priceMinor: priceMinor };
  }

  function repairCostFor(vehicle, profile, damageParts, damageEnergy) {
    // Price repairs from the actual damage snapshot, not as a large percentage
    // of the car's purchase price. All values below are RUB; convert only once
    // at the BeamPhone profile currency boundary.
    var parts = Math.max(0, Math.min(20, Number(damageParts) || 0));
    var energy = Math.max(0, Number(damageEnergy) || 0);
    var partCostRub = parts * 300;
    var energyCostRub = Math.min(2500, Math.floor(energy / 500000) * 250);
    var repairRub = Math.max(500, Math.min(10000, 500 + partCostRub + energyCostRub));
    return profile.fromUsd(repairRub / 90);
  }

  function chargeRepair(costMinor, title) {
    var bank = window.BeamPhone.bank;
    if (!bank || !bank.isRegistered || !bank.isRegistered()) return { ok: false, error: 'bank_unavailable' };
    costMinor = Math.max(1, Math.floor(Number(costMinor) || 0));
    var balance = bank.balance ? Math.max(0, Number(bank.balance()) || 0) : 0;
    var shortfall = Math.max(0, costMinor - balance);
    var loanAdded = 0;
    if (shortfall > 0) {
      if (!bank.credit(shortfall, 'career_emergency_loan', 'Аварийный кредит на ремонт')) return { ok: false, error: 'loan_failed' };
      loanAdded = shortfall;
    }
    var paid = bank.debit(costMinor, 'career_repair', title || 'Ремонт автомобиля', false);
    if (!paid) {
      if (loanAdded > 0) bank.debit(loanAdded, 'career_loan_rollback', 'Отмена неудачного кредита', false);
      return { ok: false, error: 'payment_failed' };
    }
    var s = getState();
    if (loanAdded > 0) {
      s.repairLoanPrincipalMinor = Math.min(2147483647, s.repairLoanPrincipalMinor + loanAdded);
      s.repairDebtMinor = Math.min(2147483647, s.repairDebtMinor + loanAdded * 3);
      save(s);
    }
    return { ok: true, paidMinor: paid, loanPrincipalMinor: loanAdded, debtMinor: loanAdded * 3 };
  }

  function requestRepairPoints() {
    var s = getState();
    if (s.status !== 'active') return { ok: false, error: 'career_not_started' };
    if (!window.BeamPhone.bridge || !window.BeamPhone.bridge.world) return { ok: false, error: 'bridge_unavailable' };
    window.BeamPhone.bridge.world('repairScan');
    return { ok: true, pending: true };
  }

  function repairActiveVehicle() { return requestRepairPoints(); }

  function repairAtPoint(pointId) {
    var s = getState(), vehicle = null, points = window.BeamPhone.taxiRepairPoints || [];
    if (repairPending) return { ok: false, error: 'repair_pending' };
    for (var i = 0; i < s.ownedVehicles.length; i++) if (s.ownedVehicles[i].id === s.activeVehicleId) vehicle = s.ownedVehicles[i];
    var point = null;
    for (var j = 0; j < points.length; j++) if (Number(points[j].id) === Number(pointId)) point = points[j];
    if (!point) return { ok: false, error: 'repair_point_unavailable' };
    if (!window.BeamPhone.bridge || !window.BeamPhone.bridge.world) return { ok: false, error: 'bridge_unavailable' };
    var towRub = 500 + Math.max(0, Number(point.d) || 0) / 1000 * 35;
    var damage = window.BeamPhone.taxiDamageSnapshot || {};
    var totalCost = repairCostFor(vehicle, window.BeamPhone.profile, damage.parts, damage.energy) + window.BeamPhone.profile.fromUsd(towRub / 90);
    var charge = chargeRepair(totalCost, 'Эвакуация и ремонт автомобиля');
    if (!charge.ok) return charge;
    repairPending = { vehicleId: s.activeVehicleId, paidMinor: charge.paidMinor, loanPrincipalMinor: charge.loanPrincipalMinor, pointId: Number(pointId), totalCost: totalCost };
    window.BeamPhone.bridge.world('towRepair', Number(pointId), 25);
    return { ok: true, pending: true, costMinor: totalCost, loanPrincipalMinor: charge.loanPrincipalMinor };
  }

  function rollbackRepairPayment(pending, reason) {
    var bank = window.BeamPhone.bank;
    if (!pending || !bank || !bank.credit) return;
    bank.credit(pending.paidMinor, 'career', reason || 'Возврат за несостоявшийся ремонт');
    if (pending.loanPrincipalMinor > 0 && bank.debit) {
      var reversed = bank.debit(pending.loanPrincipalMinor, 'career_loan_rollback', 'Отмена кредита за несостоявшийся ремонт', false);
      if (reversed > 0) {
        var st = getState();
        st.repairLoanPrincipalMinor = Math.max(0, st.repairLoanPrincipalMinor - reversed);
        st.repairDebtMinor = Math.max(0, st.repairDebtMinor - reversed * 3);
        save(st);
      }
    }
  }

  function spawnOwnedVehicle(vehicleId, mode) {
    var s = getState(), v = null, catalog = window.BeamPhone.taxiCareerCatalog || [];
    for (var i = 0; i < s.ownedVehicles.length; i++) if (s.ownedVehicles[i].id === vehicleId) v = s.ownedVehicles[i];
    if (!v) return { ok: false, error: 'vehicle_not_owned' };
    if (spawnPending) return { ok: false, error: 'spawn_pending' };
    for (var j = 0; j < catalog.length; j++) if (catalog[j].model === v.modelId) {
      if (window.BeamPhone.bridge && window.BeamPhone.bridge.world) {
        spawnPending = { vehicleId: vehicleId, catalogId: catalog[j].id, mode: mode || 'replace' };
        window.BeamPhone.bridge.world('careerSpawn', catalog[j].id, Math.max(s.level, Number(catalog[j].unlockLevel) || 1), mode === 'nearby' ? 1 : 0);
        return { ok: true, pending: true };
      }
    }
    return { ok: false, error: 'vehicle_unavailable' };
  }

  function handleWorldEvent(event) {
    if (!event) return;
    if (event.type === 'repairPoints') {
      window.BeamPhone.taxiRepairPoints = Array.isArray(event.list) ? event.list : [];
      window.BeamPhone.taxiDamageSnapshot = { parts: Number(event.damageParts) || 0, energy: Number(event.damageEnergy) || 0 };
      window.BeamPhone.taxiRepairPointsScanning = !!event.scanning;
      notify();
      return;
    }
    if (event.type === 'repairTowStarted' && repairPending) {
      if (!event.ok) { var failedTow = repairPending; repairPending = null; rollbackRepairPayment(failedTow, 'Возврат: эвакуация невозможна'); window.BeamPhone.world.notify('bank', 'Эвакуация', 'Не удалось доставить автомобиль в мастерскую. Деньги возвращены.'); }
      else { window.BeamPhone.world.notify('bank', 'Эвакуация', 'Автомобиль доставлен. Ремонт займёт около ' + Math.ceil(event.waitSeconds) + ' секунд.'); }
      notify();
      return;
    }
    if (event.type === 'repairJobDone' && repairPending) {
      var finishedJob = repairPending; repairPending = null;
      if (event.ok) {
        var finishedState = getState();
        for (var fj = 0; fj < finishedState.ownedVehicles.length; fj++) if (finishedState.ownedVehicles[fj].id === finishedJob.vehicleId) finishedState.ownedVehicles[fj].condition = 100;
        save(finishedState);
        window.BeamPhone.world.notify('bank', 'Ремонт завершён', 'Автомобиль отремонтирован.');
      } else {
        rollbackRepairPayment(finishedJob, 'Возврат за неудачный ремонт');
        window.BeamPhone.world.notify('bank', 'Ремонт', 'Ремонт не удался, оплата возвращена.');
      }
      notify();
      return;
    }
    if (event.type === 'careerCatalog') {
      window.BeamPhone.taxiCareerCatalog = Array.isArray(event.list) ? event.list : [];
      notify();
    }
    if (event.type === 'careerExternalReset') {
      var resetState = getState(), resetVehicle = null;
      if (resetState.status === 'active' && resetState.activeVehicleId) {
        for (var ex = 0; ex < resetState.ownedVehicles.length; ex++) if (resetState.ownedVehicles[ex].id === resetState.activeVehicleId) resetVehicle = resetState.ownedVehicles[ex];
        var resetCost = repairCostFor(resetVehicle, window.BeamPhone.profile, event.damageParts, event.damageEnergy);
        var resetCharge = chargeRepair(resetCost, 'Оплата восстановления через игровую клавишу');
        if (resetCharge.ok) window.BeamPhone.world.notify('bank', 'Восстановление автомобиля', 'Списано за ремонт: ' + window.BeamPhone.profile.fmt(resetCost) + (resetCharge.loanPrincipalMinor ? '. Оформлена дорогая рассрочка.' : '.'));
        else window.BeamPhone.world.notify('bank', 'Восстановление автомобиля', 'Не удалось списать оплату за восстановление: ' + resetCharge.error);
      }
      return;
    }
    if (event.type === 'repaired' && repairPending) {
      var repair = repairPending; repairPending = null;
      var bankForRepair = window.BeamPhone.bank;
      if (event.ok) {
        var repairedState = getState();
        for (var ri = 0; ri < repairedState.ownedVehicles.length; ri++) {
          if (repairedState.ownedVehicles[ri].id === repair.vehicleId) repairedState.ownedVehicles[ri].condition = 100;
        }
        save(repairedState);
      } else if (bankForRepair && bankForRepair.credit) {
        bankForRepair.credit(repair.paidMinor, 'career', 'Возврат за несостоявшийся ремонт');
        if (repair.loanPrincipalMinor > 0 && bankForRepair.debit) {
          var reversedLoan = bankForRepair.debit(repair.loanPrincipalMinor, 'career_loan_rollback', 'Отмена кредита за несостоявшийся ремонт', false);
          if (reversedLoan > 0) {
            var rollbackState = getState();
            rollbackState.repairLoanPrincipalMinor = Math.max(0, rollbackState.repairLoanPrincipalMinor - reversedLoan);
            rollbackState.repairDebtMinor = Math.max(0, rollbackState.repairDebtMinor - reversedLoan * 3);
            save(rollbackState);
          }
        }
      }
      notify();
      return;
    }
    if (event.type !== 'careerSpawn') return;
    if (spawnPending && Number(event.id) === spawnPending.catalogId) {
      var spawned = spawnPending; spawnPending = null;
      if (event.ok) {
        setActiveVehicle(spawned.vehicleId);
        window.BeamPhone.world.notify('bank', 'Гараж', spawned.mode === 'nearby' ? 'Автомобиль появился рядом.' : 'Текущий автомобиль заменён.');
      } else {
        window.BeamPhone.world.notify('bank', 'Гараж', 'Не удалось вывести автомобиль: ' + (event.reason || 'ошибка спавна'));
      }
      notify();
      return;
    }
    if (!purchasePending) return;
    var pending = purchasePending;
    if (Number(event.id) !== pending.catalogId) return;
    purchasePending = null;
    var bank = window.BeamPhone.bank;
    if (!event.ok) {
      if (bank && bank.credit) bank.credit(pending.paidMinor, 'career', 'Возврат за несостоявшуюся покупку', null);
      notify();
      return;
    }
    var added = addOwnedVehicle({
      id: window.BeamPhone.profile.uid('car'),
      modelId: pending.modelId,
      config: pending.config,
      name: pending.name,
      purchasePriceMinor: pending.paidMinor,
      condition: pending.condition,
      fuel: 100
    });
    if (!added.ok && bank && bank.credit) bank.credit(pending.paidMinor, 'career', 'Возврат за несостоявшуюся покупку', null);
    notify();
  }

  function debugGrantRub(rub) {
    var bank = window.BeamPhone.bank, profile = window.BeamPhone.profile;
    rub = Math.max(0, Math.min(1000000000, Math.floor(Number(rub) || 0)));
    if (!rub || !bank || !bank.isRegistered || !bank.isRegistered()) return { ok: false, error: 'bank_unavailable' };
    var minor = profile.fromUsd(rub / 90);
    var ok = bank.credit(minor, 'career_debug', 'DEBUG: начисление ' + rub + ' ₽');
    return { ok: !!ok, rub: rub, minor: minor };
  }
  function debugAddXp(amount) { return addExperience(amount); }
  function debugAddRep(amount) { return { ok: addReputation(amount) !== false, reputation: getState().reputation }; }
  function debugTrip() { return recordTrip({ distanceMeters: 12000, earningsMinor: 0, xp: 25, reputation: 1 }); }
  function debugResetProgress() {
    var s = getState();
    if (s.status !== 'active') return { ok: false, error: 'career_not_started' };
    s.xp = 0; s.level = 1; s.reputation = 50;
    s.skills = { driving: 0, customerService: 0, navigation: 0, mechanic: 0 };
    s.stats = { completedTrips: 0, cancelledTrips: 0, distanceMeters: 0, grossEarningsMinor: 0 };
    save(s);
    return { ok: true };
  }

  function reset() {
    if (!ud()) return;
    ud().set(KEY, undefined);
    ud().flush();
    notify();
  }

  window.BeamPhone.taxiCareer = {
    schemaVersion: SCHEMA_VERSION,
    get: function () { var s = getState(); if (s.status === 'active' && s.starterGrantPending && !s.starterGrantIssued) grantStarterFunds(s); return copy(getState()); },
    isStarted: function () { return getState().status === 'active'; },
    start: start,
    addExperience: addExperience,
    addReputation: addReputation,
    addOwnedVehicle: addOwnedVehicle,
    purchaseVehicle: purchaseVehicle,
    repairActiveVehicle: repairActiveVehicle,
    requestRepairPoints: requestRepairPoints,
    repairAtPoint: repairAtPoint,
    repairDebt: function () { return getState().repairDebtMinor; },
    debugGrantRub: debugGrantRub,
    debugAddXp: debugAddXp,
    debugAddRep: debugAddRep,
    debugTrip: debugTrip,
    debugResetProgress: debugResetProgress,
    spawnOwnedVehicle: spawnOwnedVehicle,
    setActiveVehicle: setActiveVehicle,
    removeOwnedVehicle: removeOwnedVehicle,
    recordTrip: recordTrip,
    reset: reset,
    onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); }
  };

  if (window.BeamPhone.world && window.BeamPhone.world.subscribe) window.BeamPhone.world.subscribe(handleWorldEvent);

  if (window.BeamPhone.profile && window.BeamPhone.profile.onReset) {
    window.BeamPhone.profile.onReset(reset);
  }
  if (ud() && ud().onChange) {
    ud().onChange(function (key) {
      if (key === KEY || key === '*') notify();
    });
  }
})();
