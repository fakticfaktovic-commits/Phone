// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/uberApp.js -- the taxi app, in two modes you pick when you first open it (and can switch in the profile):
//   DRIVER    go online, get orders with a passenger's wish ("hurry" / "smooth ride"), drive to the pick-up marker, take them
//             to the destination, get paid, tipped and rated by how you drove for THAT wish. Your car sets your class.
//   PASSENGER order a ride to a place; an AI taxi comes for you, you ride in it and pay from your BeamBank card.
// Money, rating, level, car and history are saved through userdata.js, so they are the same on every map.
// Splits the work with lua/ge/extensions/beamphone/rides.lua (driver side), passenger.lua (passenger side) and world.lua (car info).
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var APP_NAME = 'Uber';   // one place to rename the app

  var GLYPH = '<svg viewBox="0 0 24 24"><circle cx="6.6" cy="18.4" r="2.7" fill="#fff"/><rect x="14.4" y="3.6" width="6" height="6" rx="1.4" fill="#fff"/><path d="M6.6 15.5v-3.7a3.5 3.5 0 0 1 3.5-3.5h3.4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  window.BeamPhone.appGlyphs = window.BeamPhone.appGlyphs || {};
  window.BeamPhone.appGlyphs.uber = GLYPH;

  var core = null, view = null, timer = null;
  var S = {
    mode: null,                 // 'driver' | 'passenger' (saved in userdata)
    phase: 'offline',           // driver: offline | idle | offer | toPickup | toDrop | summary
    tab: 'drive',
    online: false, surge: 1.1, surgeAt: 0, carAt: 0,
    car: null,                  // { ok, cls, ev, name, preview, ... } from the car the player drives
    offer: null, offerEnd: 0, order: null, tick: null, summary: null,
    reqPending: false, reqAt: 0, nextAt: 0, retry: 1, helloOk: null, helloAt: 0, ignored: 0,
    notice: '', noticeAt: 0, aud: null, sheet: false
  };
  function newPS() { return { cardId: 'main', stage: 'home', list: [], sel: null, cls: 'comfort', wish: 'normal', tp: true, ride: null, tick: null, err: '', loading: false, result: null, tip: 0, stars: 5 }; }
  var PS = newPS();
  var markTimer = 0;
  function startMarkerPoll() { if (markTimer || !window.BeamPhone.bridge) return; B().passenger('marker'); markTimer = setInterval(function () { if (PS.stage === 'home' && S.tab === 'ride' && mode() === 'passenger') B().passenger('marker'); }, 2000); }
  function stopMarkerPoll() { if (markTimer) { clearInterval(markTimer); markTimer = 0; } }

  var LEVELS = [
    { n: 0, ru: 'Бронза', en: 'Bronze', c: '#cd7f32', bonus: 0 },
    { n: 15, ru: 'Серебро', en: 'Silver', c: '#c0c6cf', bonus: 0.02 },
    { n: 50, ru: 'Золото', en: 'Gold', c: '#ffd60a', bonus: 0.04 },
    { n: 120, ru: 'Платина', en: 'Platinum', c: '#7fe3ff', bonus: 0.06 },
    { n: 300, ru: 'Алмаз', en: 'Diamond', c: '#b794ff', bonus: 0.08 }
  ];
  var TARIFF = { base: 2.0, km: 1.35, min: 0.25, minFare: 3.2, pickKm: 0.15, fee: 0.02, fineUsd: 25 };
  // the daily goals: earn this much in a day (in roubles; other currencies get the same amounts at their rate) and get the bonus
  var GOALS_RUB = [{ earn: 2500, bonus: 10000 }, { earn: 6000, bonus: 15000 }, { earn: 12000, bonus: 25000 }, { earn: 25000, bonus: 50000 }];
  function goalList() { return GOALS_RUB.map(function (g) { return { earn: P().fromUsd(g.earn / 90), bonus: P().fromUsd(g.bonus / 90) }; }); }
  var RANK = { economy: 0, comfort: 1, xl: 1, business: 2, premium: 3 };
  var RANK_KEYS = ['economy', 'comfort', 'business', 'premium'];
  var TAXI_CARS = { economy: 'Ibishu Covet', comfort: 'Ibishu Pessima', business: 'ETK 800', premium: 'Gavril Grand Marshal', xl: 'Gavril Roamer' };
  var AGGR = { fast: 58, normal: 35, comfort: 20 };

  var NAMES = {
    ru: ['Алексей', 'Мария', 'Дмитрий', 'Анна', 'Иван', 'Екатерина', 'Сергей', 'Ольга', 'Михаил', 'Наталья', 'Артём', 'Ирина', 'Павел', 'Елена', 'Никита', 'Татьяна', 'Андрей', 'Юлия', 'Егор', 'Виктория'],
    en: ['James', 'Emma', 'Liam', 'Olivia', 'Noah', 'Sophia', 'Lucas', 'Mia', 'Ethan', 'Ava', 'Mason', 'Isla', 'Logan', 'Chloe', 'Leo', 'Zoe', 'Jack', 'Ruby', 'Owen', 'Grace']
  };
  var STREETS = {
    ru: ['Лесная', 'Речная', 'Солнечная', 'Центральная', 'Школьная', 'Садовая', 'Заводская', 'Луговая', 'Озёрная', 'Нагорная', 'Парковая', 'Полевая', 'Мостовая', 'Береговая', 'Южная', 'Северная'],
    en: ['Oak', 'River', 'Sunset', 'Main', 'School', 'Garden', 'Mill', 'Meadow', 'Lake', 'Hill', 'Park', 'Field', 'Bridge', 'Shore', 'South', 'North']
  };
  var AVATAR = ['#0a84ff', '#30d158', '#ff9f0a', '#bf5af2', '#ff453a', '#64d2ff', '#ff375f', '#5e5ce6'];

  var I18N = {
    ubPickMode: { ru: 'Как вы будете пользоваться Uber?', en: 'How will you use Uber?' },
    ubPickModeS: { ru: 'Режим можно сменить в профиле в любой момент.', en: 'You can switch the mode in your profile at any time.' },
    ubModePass: { ru: 'Пассажир', en: 'Passenger' },
    ubModePassS: { ru: 'Вызывайте такси: за вами приедет водитель и довезёт, куда нужно.', en: 'Order a ride: a driver comes for you and takes you where you need to go.' },
    ubModeDrv: { ru: 'Водитель', en: 'Driver' },
    ubModeDrvS: { ru: 'Работайте в такси на своей машине и зарабатывайте.', en: 'Work as a taxi driver in your own car and earn money.' },
    ubMode: { ru: 'Режим', en: 'Mode' },
    ubSwitchBusy: { ru: 'Сначала завершите текущую поездку.', en: 'Finish the current trip first.' },
    ubOnline: { ru: 'На линии', en: 'Online' },
    ubOffline: { ru: 'Вы офлайн', en: 'You’re offline' },
    ubGoOnline: { ru: 'Выйти на линию', en: 'Go online' },
    ubGoOffline: { ru: 'Завершить смену', en: 'Go offline' },
    ubFinding: { ru: 'Ищем заказы рядом…', en: 'Looking for trips nearby…' },
    ubGoHint: { ru: 'Выйдите на линию, чтобы получать заказы.', en: 'Go online to start getting trips.' },
    ubCar: { ru: 'Автомобиль', en: 'Vehicle' },
    ubClass: { ru: 'Класс', en: 'Class' },
    ubClassCapped: { ru: 'ограничен уровнем «{l}»', en: 'capped by your {l} level' },
    ubNoCarYet: { ru: 'Сядьте в машину', en: 'Get in a car' },
    ubUnfit: { ru: 'Эта машина не подходит для такси.', en: 'This vehicle can’t be used as a taxi.' },
    ubDemand: { ru: 'Спрос', en: 'Demand' },
    ubToday: { ru: 'Сегодня', en: 'Today' },
    ubRating: { ru: 'Рейтинг', en: 'Rating' },
    ubTrips: { ru: 'Поездки', en: 'Trips' },
    ubGoal: { ru: 'Цель дня', en: 'Daily goal' },
    ubGoalDone: { ru: 'Цель выполнена, бонус получен', en: 'Goal reached, bonus paid' },
    ubGoalHint: { ru: 'Бонус за цель: {b}', en: 'Goal bonus: {b}' },
    ubBankBanner: { ru: 'Откройте банк, чтобы выводить заработок на карту', en: 'Open the Bank to cash out your earnings' },
    ubOpenBank: { ru: 'Открыть банк', en: 'Open Bank' },
    ubTaxDue: { ru: 'Налог к оплате', en: 'Tax due' },
    ubNoModule: { ru: 'Модуль заказов не загрузился. Перезапустите игру.', en: 'The trips module did not load. Restart the game.' },
    ubNoRoads: { ru: 'На этой карте нет дорог для заказов (нужна дорожная сеть для ИИ).', en: 'This map has no roads for trips (it needs an AI road network).' },
    ubNoCar: { ru: 'Сядьте в машину, чтобы получать заказы.', en: 'Get in a car to receive trips.' },
    ubNewTrip: { ru: 'Новый заказ', en: 'New trip' },
    ubAccept: { ru: 'Принять', en: 'Accept' },
    ubDecline: { ru: 'Пропустить', en: 'Skip' },
    ubAway: { ru: 'до пассажира', en: 'to passenger' },
    ubTrip: { ru: 'поездка', en: 'trip' },
    ubMinShort: { ru: 'мин', en: 'min' },
    ubKm: { ru: 'км', en: 'km' },
    ubM: { ru: 'м', en: 'm' },
    ubWishNormal: { ru: 'Без пожеланий', en: 'No special requests' },
    ubWishFast: { ru: 'Я опаздываю, поторопитесь', en: 'I’m late, please hurry' },
    ubWishComfort: { ru: 'Пожалуйста, ехать плавно', en: 'A smooth ride, please' },
    ubWishFastS: { ru: 'Резкие торможения не считаются, важна скорость', en: 'Hard braking is fine, speed matters' },
    ubWishComfortS: { ru: 'Резкие торможения сильно снижают оценку', en: 'Hard braking costs you stars' },
    ubIgnored: { ru: 'Вы пропустили несколько заказов подряд, линия закрыта.', en: 'You missed several trips in a row, so you went offline.' },
    ubToPickup: { ru: 'Едем за пассажиром', en: 'Heading to the passenger' },
    ubToDrop: { ru: 'Везём пассажира', en: 'Driving the passenger' },
    ubStopA: { ru: 'Остановитесь у метки A', en: 'Stop at marker A' },
    ubStopB: { ru: 'Остановитесь у метки B', en: 'Stop at marker B' },
    ubBoarding: { ru: 'Пассажир садится…', en: 'Passenger is getting in…' },
    ubFollow: { ru: 'Следуйте за меткой в мире и маршрутом на карте.', en: 'Follow the marker in the world and the route on the map.' },
    ubOpenMap: { ru: 'Карта', en: 'Map' },
    ubCancel: { ru: 'Отменить', en: 'Cancel' },
    ubCancelAsk: { ru: 'Отменить заказ?', en: 'Cancel this trip?' },
    ubCancelPick: { ru: 'Пассажир не получит машину. Это немного снизит ваш рейтинг принятия.', en: 'The passenger will not get a car. Your acceptance rate drops a little.' },
    ubCancelDrop: { ru: 'Пассажир останется на дороге: вы получите 1 звезду и ничего не заработаете.', en: 'The passenger is left on the road: you get 1 star and earn nothing.' },
    ubKeep: { ru: 'Продолжить поездку', en: 'Keep going' },
    ubDoCancel: { ru: 'Отменить заказ', en: 'Cancel trip' },
    ubPassCancelled: { ru: 'Пассажир отменил заказ', en: 'The passenger cancelled' },
    ubMapChanged: { ru: 'Карта сменилась: заказ отменён без штрафа', en: 'The map changed: the trip was cancelled, no penalty' },
    ubHarsh: { ru: 'Резкое торможение', en: 'Hard braking' },
    ubHarshComfort: { ru: 'Пассажир просит ехать плавнее', en: 'The passenger asks for a smoother ride' },
    ubBump: { ru: 'Удар! Пассажир испугался', en: 'Impact! The passenger got scared' },
    ubSlow: { ru: 'Сбросьте скорость и остановитесь', en: 'Slow down and stop' },
    ubDone: { ru: 'Поездка завершена', en: 'Trip complete' },
    ubFare: { ru: 'Поездка', en: 'Fare' },
    ubTip: { ru: 'Чаевые', en: 'Tip' },
    ubBonus: { ru: 'Бонус', en: 'Bonus' },
    ubSpeedBonus: { ru: 'Бонус за скорость', en: 'Speed bonus' },
    ubTotal: { ru: 'Итого', en: 'Total' },
    ubDriving: { ru: 'Как вы ехали', en: 'How you drove' },
    ubSmooth: { ru: 'Плавно и аккуратно', en: 'Smooth and careful' },
    ubHarshN: { ru: 'Резких торможений: {n}', en: 'Hard brakes: {n}' },
    ubHarshIgn: { ru: 'Резкие торможения не засчитаны: пассажир торопился', en: 'Hard braking ignored: the passenger was in a hurry' },
    ubBumpN: { ru: 'Ударов: {n}', en: 'Impacts: {n}' },
    ubSpeedN: { ru: 'Слишком быстро: {n} км/ч', en: 'Too fast: {n} km/h' },
    ubLate: { ru: 'Ехали дольше, чем нужно торопящемуся пассажиру', en: 'Too slow for a passenger in a hurry' },
    ubUnhappy: { ru: 'Пассажир недоволен: оплата снижена на 20%', en: 'Unhappy passenger: the fare was cut by 20%' },
    ubContinue: { ru: 'Продолжить', en: 'Continue' },
    ubLevelUp: { ru: 'Новый уровень: {l}', en: 'New level: {l}' },
    ubCrash: { ru: 'Авария! Поездка прервана, штраф {f}', en: 'Crash! The trip ended, fine {f}' },
    ubTabDrive: { ru: 'Работа', en: 'Drive' },
    ubTabEarn: { ru: 'Заработок', en: 'Earnings' },
    ubTabProfile: { ru: 'Профиль', en: 'Profile' },
    ubTabRide: { ru: 'Поездка', en: 'Ride' },
    ubTabTrips: { ru: 'Мои поездки', en: 'My trips' },
    ubWallet: { ru: 'Кошелёк Uber', en: 'Uber wallet' },
    ubCashOut: { ru: 'Вывести на карту', en: 'Cash out to card' },
    ubLast7: { ru: 'Последние 7 дней', en: 'Last 7 days' },
    ubRecent: { ru: 'Последние поездки', en: 'Recent trips' },
    ubNoTrips: { ru: 'Поездок пока нет', en: 'No trips yet' },
    ubNoTripsS: { ru: 'Здесь появятся ваши поездки.', en: 'Your trips will show up here.' },
    ubLevel: { ru: 'Уровень', en: 'Level' },
    ubToNext: { ru: 'До «{l}»: ещё {n}', en: 'To {l}: {n} more' },
    ubMaxLevel: { ru: 'Максимальный уровень', en: 'Top level' },
    ubLevelBonus: { ru: 'Бонус к оплате: +{p}%', en: 'Fare bonus: +{p}%' },
    ubEarnedAll: { ru: 'Заработано всего', en: 'Earned in total' },
    ubAccept2: { ru: 'Принято заказов', en: 'Trips accepted' },
    ubCancelled: { ru: 'Отмен', en: 'Cancelled' },
    ubSound: { ru: 'Звук заказов', en: 'Trip sound' },
    ubTariff: { ru: 'Тариф', en: 'Fares' },
    ubTariffLine: { ru: 'Подача {b} · {k} за км · {m} за минуту', en: 'Base {b} · {k} per km · {m} per minute' },
    ubMyCar: { ru: 'Моя машина', en: 'My car' },
    ubMyCars: { ru: 'Мои машины', en: 'My cars' },
    ubRefreshPhoto: { ru: 'Обновить фото', en: 'Update photo' },
    ubNoPhoto: { ru: 'Фото появится, когда вы сядете в машину.', en: 'The photo shows up once you get in a car.' },
    ubWithdrawT: { ru: 'Вывод на карту', en: 'Cash out' },
    ubAvail: { ru: 'Доступно: {a}', en: 'Available: {a}' },
    ubAll: { ru: 'Всё', en: 'All' },
    ubFeeLine: { ru: 'Комиссия 2%: {f}', en: 'Fee 2%: {f}' },
    ubArrive: { ru: 'На карту придёт: {a}', en: 'You receive: {a}' },
    ubDoOut: { ru: 'Вывести', en: 'Cash out' },
    ubBadAmt: { ru: 'Введите сумму не больше доступной', en: 'Enter an amount up to what you have' },
    ubNeedBank: { ru: 'Чтобы вывести деньги, откройте счёт в банке.', en: 'Open a Bank account to cash out.' },
    ubOutDone: { ru: 'Деньги отправлены на карту', en: 'Money sent to your card' },
    ubOutTitle: { ru: 'Вывод из Uber', en: 'Uber payout' },
    ubFineTitle: { ru: 'Штраф за аварию (Uber)', en: 'Crash fine (Uber)' },
    ubNotifBody: { ru: 'Новый заказ: {d} · {f}', en: 'New trip: {d} · {f}' },
    ubClose: { ru: 'Закрыть', en: 'Close' },
    ubWhere: { ru: 'Куда поедем?', en: 'Where to?' },
    ubWhereS: { ru: 'Выберите место поблизости или обновите список.', en: 'Pick a place nearby or refresh the list.' },
    ubNearby: { ru: 'Места рядом', en: 'Places nearby' },
    ubRefreshPlaces: { ru: 'Другие места', en: 'More places' },
    ubLoadingPlaces: { ru: 'Подбираем места…', en: 'Finding places…' },
    ubNeedCard: { ru: 'Для поездки нужна карта BeamBank с деньгами на счёте.', en: 'You need a BeamBank card with money on it to ride.' },
    ubTo: { ru: 'Куда', en: 'To' },
    ubHere: { ru: 'Моё местоположение', en: 'My location' },
    ubChooseClass: { ru: 'Класс поездки', en: 'Ride class' },
    ubPickup: { ru: 'подача {m} мин', en: 'pickup {m} min' },
    ubYourWish: { ru: 'Пожелание водителю', en: 'Request to the driver' },
    ubBringCar: { ru: 'Моя машина приедет следом', en: 'Bring my car along' },
    ubBringCarS: { ru: 'Ваша машина будет ждать вас в точке назначения.', en: 'Your car will be waiting at the destination.' },
    ubPayWith: { ru: 'Оплата', en: 'Payment' },
    ubOrder: { ru: 'Заказать', en: 'Request' },
    ubLowFunds: { ru: 'На карте не хватает денег на эту поездку.', en: 'Not enough money on the card for this ride.' },
    ubSearching: { ru: 'Ищем водителя…', en: 'Finding your driver…' },
    ubSearchingS: { ru: 'Подбираем ближайшую машину нужного класса.', en: 'Looking for the nearest car of your class.' },
    ubDriverComing: { ru: 'Водитель едет к вам', en: 'Your driver is on the way' },
    ubWaitHint: { ru: 'Оставайтесь на месте. Когда машина остановится рядом, вы сядете в неё автоматически.', en: 'Stay where you are. When the car stops next to you, you get in automatically.' },
    ubRiding: { ru: 'Вы в пути', en: 'On the way' },
    ubRideHint: { ru: 'Откиньтесь на сиденье: водитель едет сам.', en: 'Sit back: the driver does the driving.' },
    ubArrived: { ru: 'Вы приехали', en: 'You’ve arrived' },
    ubPayDone: { ru: 'Оплачено картой', en: 'Paid by card' },
    ubRateDriver: { ru: 'Оцените водителя', en: 'Rate your driver' },
    ubTipDriver: { ru: 'Чаевые водителю', en: 'Tip your driver' },
    ubNoTip: { ru: 'Без чаевых', en: 'No tip' },
    ubFinish: { ru: 'Готово', en: 'Done' },
    ubRidesCount: { ru: 'Поездок на такси', en: 'Rides taken' },
    ubSpent: { ru: 'Потрачено', en: 'Spent' },
    ubCancelRideAsk: { ru: 'Отменить поездку?', en: 'Cancel the ride?' },
    ubCancelRideFree: { ru: 'Водитель ещё не подъехал: отмена бесплатная.', en: 'The driver has not arrived yet: cancelling is free.' },
    ubCancelRidePaid: { ru: 'Вы уже в пути: при отмене спишется минимальная плата {f}.', en: 'You’re already on the way: cancelling costs the minimum fare, {f}.' },
    ubKeepRide: { ru: 'Остаться', en: 'Keep ride' },
    ubDoCancelRide: { ru: 'Отменить поездку', en: 'Cancel ride' },
    ubRideCancelled: { ru: 'Поездка отменена', en: 'Ride cancelled' },
    ubErrBusy: { ru: 'Поездка уже идёт.', en: 'A ride is already in progress.' },
    ubErrNoStart: { ru: 'Свободных водителей рядом нет. Попробуйте ещё раз.', en: 'No drivers nearby. Try again.' },
    ubErrSpawn: { ru: 'Не удалось вызвать машину на этой карте.', en: 'Could not call a car on this map.' },
    ubErrNoDest: { ru: 'Место недоступно. Выберите другое.', en: 'That place isn’t available. Pick another.' },
    ubBack: { ru: 'Назад', en: 'Back' },
    ubTryAgain: { ru: 'Попробовать снова', en: 'Try again' },
    ubDriverAssigned: { ru: 'Водитель принял заказ', en: 'A driver accepted your ride' },
    ubDriverArrivedN: { ru: 'Водитель подъехал', en: 'Your driver has arrived' },
    ubRideEndedN: { ru: 'Поездка завершена: {f}', en: 'Ride complete: {f}' },
    ubMinutes: { ru: '≈ {n} мин', en: '≈ {n} min' },
    ubExpandMap: { ru: 'Развернуть карту', en: 'Expand map' },
    ubClassPick: { ru: 'Класс машины', en: 'Car class' },
    ubClassPickS: { ru: 'У этой машины нет цены в конфигурации, поэтому класс выберите сами.', en: 'This car has no price in its configuration, so pick its class yourself.' },
    ubClassNeed: { ru: 'Выберите класс машины', en: 'Pick your car’s class' },
    ubClassSet: { ru: 'Выбрать', en: 'Choose' },
    ubMarkerRow: { ru: 'Поставить метку на карте', en: 'Set a pin on the map' },
    ubMarkerRowS: { ru: 'Откройте игровую карту (M) и проложите маршрут, затем вернитесь сюда.', en: 'Open the in-game map (M) and set a route, then come back here.' },
    ubMarkerFound: { ru: 'Ваша метка на карте', en: 'Your pin on the map' },
    ubMarkerHint: { ru: 'Поставьте метку на игровой карте (M) и вернитесь в Uber', en: 'Set a pin on the in-game map (M) and come back to Uber' },
    ubDropWalked: { ru: 'Вы вышли из такси на месте назначения', en: 'You stepped out of the taxi at your destination' },
    ubDropCar: { ru: 'Ваша машина ждёт вас на месте', en: 'Your car is waiting for you' },
    ubPhotoOk: { ru: 'Фото обновлено', en: 'Photo updated' },
    ubPhotoNone: { ru: 'Фото этой машины не найдено. Сядьте в машину и попробуйте снова.', en: 'No photo found for this car. Get in the car and try again.' },
    ubPayCardT: { ru: 'Чем оплатить поездку', en: 'Pay for the ride with' },
    ubCardLow: { ru: 'не хватает', en: 'not enough' },
    ubFaster: { ru: 'Быстрее', en: 'Faster' },
    ubSmoothW: { ru: 'Плавно', en: 'Smooth' },
    ubUsual: { ru: 'Обычно', en: 'Usual' }
  };

  var ICON = {
    drive: '<svg viewBox="0 0 24 24"><path d="M4 16.2l1.5-5.1A2.2 2.2 0 0 1 7.6 9.5h8.8a2.2 2.2 0 0 1 2.1 1.6l1.5 5.1v3.1h-2.4v-1.4H6.4v1.4H4z" fill="currentColor"/><path d="M8.2 6.4h7.6l1 2H7.2z" fill="currentColor" opacity=".8"/></svg>',
    earn: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v10M14.6 9.4c-.5-.9-1.5-1.3-2.6-1.3-1.5 0-2.6.8-2.6 2 0 3 5.2 1.5 5.2 4.3 0 1.2-1.2 2-2.6 2-1.2 0-2.2-.5-2.8-1.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.8" fill="currentColor"/><path d="M4.5 20c.6-4 3.6-6 7.5-6s6.9 2 7.5 6z" fill="currentColor"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-10.6a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="10.4" r="2.3" fill="currentColor"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M8 7h11M8 12h11M8 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    chev: '<svg viewBox="0 0 12 20"><path d="M2.5 3l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 3.4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.4l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" fill="currentColor"/></svg>',
    bolt: '<svg viewBox="0 0 24 24"><path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" fill="currentColor"/></svg>',
    leaf: '<svg viewBox="0 0 24 24"><path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14zM5 19l7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    car: '<svg viewBox="0 0 64 36"><path d="M5 26l3-10a5 5 0 0 1 4.8-3.6H41a5 5 0 0 1 3.9 1.9L52 20l5 1.6A3 3 0 0 1 59 24.5V27a2 2 0 0 1-2 2h-3.2a6 6 0 0 0-11.6 0H22.8a6 6 0 0 0-11.6 0H7a2 2 0 0 1-2-2z" fill="currentColor"/><circle cx="17" cy="29" r="4.4" fill="#000"/><circle cx="48" cy="29" r="4.4" fill="#000"/></svg>'
  };

  function logoHtml(extra) {
    var u = (window.BeamPhone.customIcons || {}).uber;
    return '<div class="ub-logo' + (u ? ' ub-img' : '') + (extra ? ' ' + extra : '') + '">' + (u ? '<img src="' + esc(u) + '" alt="" />' : GLYPH) + '</div>';
  }
  function t(k) { return core ? core.t(k) : k; }
  function ud() { return window.BeamPhone.userData; }
  function P() { return window.BeamPhone.profile; }
  function B() { return window.BeamPhone.bridge; }
  function W() { return window.BeamPhone.world; }
  function BK() { return window.BeamPhone.bank; }
  function lang() { return (core && core.lang && core.lang()) || 'en'; }
  function ru() { return lang() === 'ru'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(sel) { return view ? view.querySelector(sel) : null; }
  function fmt(m, o) { return P().fmt(m, o); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function now() { return Date.now(); }
  function active() { return S.phase === 'toPickup' || S.phase === 'toDrop'; }
  function clsName(c) { return ru() ? c.ru : c.en; }
  function passActive() { return PS.stage === 'search' || PS.stage === 'wait' || PS.stage === 'ride'; }
  function bankRec() { return ud().get('bank', null); }
  // the card chosen for the ride (the main one unless the passenger picked another)
  function fmtRide(m, cid) { return BK() && BK().fmtFor ? BK().fmtFor(m, cid || 'main') : fmt(m); }
  function payFmt(m) { return fmtRide(m, PS.cardId); }
  function cardList() { return BK() && BK().isRegistered() && BK().cardList ? BK().cardList() : []; }
  function payCard() { var l = cardList(); for (var i = 0; i < l.length; i++) if (l[i].id === PS.cardId) return l[i]; if (l.length) { PS.cardId = l[0].id; return l[0]; } return null; }
  function canPayRide(est) { return !!(BK() && BK().isRegistered() && BK().canPay && BK().canPay(est * 1.15, PS.cardId || 'main')); }
  function funds() { return BK() && BK().isRegistered() ? BK().balance() : -1; }

  // ---------------------------------------------------------------- saved data
  function U() {
    var u = ud().get('uber', null);
    if (!u) {
      u = { wallet: 0, trips: 0, earned: 0, ratings: [], history: [], cancelled: 0, accepted: 0, day: { key: '', trips: 0, earned: 0, goal: false, goalIdx: 0 }, sound: true, mode: null, rides: [], garage: [], car: null };
      ud().set('uber', u);
    }
    var k = dayKey();
    if (!u.day || u.day.key !== k) u.day = { key: k, trips: 0, earned: 0, goal: false, goalIdx: 0 };
    if (!u.rides) u.rides = [];
    if (!u.garage) u.garage = [];
    return u;
  }
  function save() { ud().touch('uber'); ud().flush(); }
  function dayKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function levelIdx(trips) { var i = 0; LEVELS.forEach(function (l, n) { if (trips >= l.n) i = n; }); return i; }
  function lv(u) { return LEVELS[levelIdx(u.trips)]; }
  function lvName(l) { return ru() ? l.ru : l.en; }
  function avgRating(u) {
    if (!u.ratings.length) return 5;
    var s = 0; u.ratings.forEach(function (r) { s += r; });
    return Math.round(s / u.ratings.length * 10) / 10;
  }
  function mode() { return S.mode || U().mode || null; }

  // ---------------------------------------------------------------- places, prices
  function addr(x, y) {
    var h = Math.abs(Math.floor(x / 90) * 73856093 ^ Math.floor(y / 90) * 19349663);
    var st = STREETS[ru() ? 'ru' : 'en'];
    var num = (h >> 4) % 118 + 1;
    return ru() ? ('ул. ' + st[h % st.length] + ', ' + num) : (num + ' ' + st[h % st.length] + ' St');
  }
  function fmtDist(m) { return m >= 1000 ? (m / 1000).toFixed(m >= 10000 ? 0 : 1) + ' ' + t('ubKm') : (Math.max(10, Math.round(m / 10) * 10)) + ' ' + t('ubM'); }
  function baseUsd(pickM, tripM) {
    var km = tripM / 1000, mins = Math.max(2, tripM / 530);
    return Math.max(TARIFF.minFare, TARIFF.base + km * TARIFF.km + mins * TARIFF.min + (pickM / 1000) * TARIFF.pickKm);
  }

  // ---------------------------------------------------------------- the car and the class it earns
  function levelCapRank(u) { var i = levelIdx(u.trips); return i >= 2 ? 3 : (i >= 1 ? 2 : 1); }
  // the class the driver actually works in: the car's class, never above what their level allows
  function carKey() { return S.car ? (S.car.model || '') + '|' + (S.car.config || '') : ''; }
  // a car with no price in its configuration cannot be classed automatically: the driver picks its class once per car
  function pickedClass() { var u = U(); return (u.classPick || {})[carKey()] || null; }
  function needsClass() { return !!(S.car && S.car.ok && S.car.unknown && !pickedClass()); }
  function effClass() {
    if (!S.car || !S.car.ok) return null;
    var u = U(), c = S.car.cls, cap = levelCapRank(u);
    if (S.car.unknown) { var pk = pickedClass(); if (!pk) return null; c = W().classByKey(pk); }
    return { cls: c, capped: false };
  }
  function carPhoto() {
    var c = S.car && S.car.ok ? S.car : null, u = U();
    var pv = (c && c.preview) || (u.car && u.car.preview) || '';
    if (pv) return '<img class="ub-photo" src="' + esc(pv) + '" alt="" onerror="this.style.display=\'none\'">';
    return '<span class="ub-photo-ph">' + ICON.car + '</span>';
  }
  function onVeh(d) {
    var c = W().classify(d);
    S.car = c; S.carAt = now();
    if (S.photoAsk && !(c && c.ok)) { S.photoAsk = false; toast(t('ubPhotoNone')); }
    if (c && c.ok && window.BeamPhone.carPhoto) {
      window.BeamPhone.carPhoto.resolve(d, function (url) {
        if (!S.car || !S.car.ok) return;
        S.car.preview = url || '';
        var uu = U();
        if (uu.car) { uu.car.preview = url || uu.car.preview; save(); }
        var g0 = uu.garage.filter(function (x) { return x.model === c.model && x.name === c.name; })[0]; if (g0 && url) { g0.preview = url; save(); }
        if (S.photoAsk) { S.photoAsk = false; toast(t(url ? 'ubPhotoOk' : 'ubPhotoNone')); }
        if (mode() === 'driver' && core.currentView() === 'uber' && !active() && S.phase !== 'offer' && S.phase !== 'summary' && !S.sheet) render();
      });
    }
    if (c && c.ok) {
      var u = U();
      u.car = { name: c.name, preview: c.preview, cls: c.cls.k, model: c.model };
      var g = u.garage.filter(function (x) { return x.model + x.name !== c.model + c.name; });
      g.unshift({ name: c.name, preview: c.preview, cls: c.cls.k, model: c.model });
      u.garage = g.slice(0, 6);
      save();
    }
    if (S.online && c && !c.ok && S.phase === 'idle') { goOffline(); S.notice = 'ubUnfit'; S.noticeAt = now(); }
    if (view && mode() === 'driver' && core.currentView() === 'uber' && !active() && S.phase !== 'offer' && S.phase !== 'summary' && !S.sheet) render();
  }

  // ---------------------------------------------------------------- driver: orders
  function fareFor(pickM, tripM, surge, u) {
    var ec = effClass(), mult = ec ? ec.cls.mult : 1.25, ev = S.car && S.car.ev ? 1.03 : 1;
    return P().fromUsd(baseUsd(pickM, tripM) * surge * (1 + lv(u).bonus) * mult * ev);
  }
  function requestOrder() {
    var u = U(), lvl = levelIdx(u.trips), sc = S.retry;
    // Mixed taxi demand: short trips are common, medium trips regular,
    // and long cross-region trips are rare but remain available on EarthNG.
    // Pickup is always kept close; the selected range is the passenger journey.
    var roll = Math.random();
    var minPick = 150, maxPick = 1800;
    var minTrip, maxTrip;
    if (roll < 0.65) {          // 65% short: 0.8–8 km
      minTrip = 800; maxTrip = 8000;
    } else if (roll < 0.92) {   // 27% medium: 8–30 km
      minTrip = 8000; maxTrip = 30000;
    } else {                    // 8% long: 30–100 km
      minTrip = 30000; maxTrip = 100000;
    }
    S.reqPending = true; S.reqAt = now();
    B().ride('requestOrder', minPick, maxPick, minTrip, maxTrip);
  }
  function scheduleNext(ms) { S.nextAt = now() + ms; }

  function makeOffer(d) {
    var u = U(), r0 = Math.random();
    var nm = pick(NAMES[ru() ? 'ru' : 'en']);
    var r = Math.min(5, Math.round((4.2 + Math.random() * 0.8) * 10) / 10);
    S.offer = {
      id: d.id, name: nm, rating: r, color: pick(AVATAR),
      cls: (effClass() || { cls: { k: 'comfort', mult: 1.4 } }).cls.k, mult: (effClass() || { cls: { mult: 1.4 } }).cls.mult,
      wish: r0 < 0.5 ? 'normal' : (r0 < 0.75 ? 'fast' : 'comfort'),
      pick: d.pick, trip: d.trip, surge: S.surge,
      from: addr(d.px, d.py), to: addr(d.dx, d.dy), px: d.px, py: d.py, dx: d.dx, dy: d.dy, pts: d.pts || [], ptsPick: d.ptsPick || [],
      fare: fareFor(d.pick, d.trip, S.surge, u),
      etaPick: Math.max(1, Math.round(d.pick / 11 / 60)), etaTrip: Math.max(2, Math.round(d.trip / 530))
    };
    S.phase = 'offer'; S.offerEnd = now() + 25000; S.reqPending = false; S.retry = 1;
    chime();
    // an order that turns up while you are in another app (or on the lock screen) is a banner you can tap
    if (core.currentView() !== 'uber') {
      W().notify('uber', APP_NAME, t('ubNotifBody').replace('{d}', fmtDist(d.pick)).replace('{f}', fmt(S.offer.fare)));
    }
    render();
  }

  function acceptOffer() {
    if (S.phase !== 'offer' || !S.offer) return;
    var u = U(); u.accepted++; save();
    S.order = S.offer; S.offer = null; S.ignored = 0; S.tick = null;
    S.phase = 'toPickup'; S.totalPick = S.order.pick; S.totalTrip = S.order.trip;
    B().ride('accept', S.order.id);
    render();
  }
  function declineOffer(timeout) {
    if (S.phase !== 'offer') return;
    S.offer = null; S.phase = 'idle';
    if (timeout) {
      S.ignored++;
      if (S.ignored >= 3) { S.ignored = 0; goOffline(); toast(t('ubIgnored')); return; }
    } else S.ignored = 0;
    scheduleNext(rnd(4000, 9000));
    render();
  }

  // ---------------------------------------------------------------- driver: going online / offline
  function goOnline() {
    if (!P().isDone() || !B()) return;
    if (S.car && !S.car.ok) { S.notice = S.car.reason === 'unfit' ? 'ubUnfit' : 'ubNoCar'; S.noticeAt = now(); W().requestVehicle(); render(); return; }
    if (needsClass()) { S.notice = 'ubClassNeed'; S.noticeAt = now(); render(); openClassSheet(); return; }
    ensureAudio();
    S.online = true; S.phase = 'idle'; S.helloOk = null; S.helloAt = now(); S.notice = ''; S.retry = 1; S.reqPending = false;
    W().requestVehicle();
    B().ride('ping');
    scheduleNext(3500);
    startTimer(); render();
  }
  function goOffline() {
    S.online = false; S.phase = 'offline'; S.offer = null; S.reqPending = false;
    render();
  }

  // ---------------------------------------------------------------- driver: messages from Lua
  function onRide(d) {
    if (!d || !view) return;
    switch (d.type) {
      case 'hello':
        S.helloOk = true;
        if (!d.roads) { S.notice = 'ubNoRoads'; S.noticeAt = now(); scheduleNext(30000); render(); }
        break;
      case 'order':
        if (!S.online || S.phase !== 'idle') { S.reqPending = false; return; }
        S.reqPending = false;
        if (d.ok) makeOffer(d);
        else if (d.reason === 'noroads') { S.notice = 'ubNoRoads'; S.noticeAt = now(); scheduleNext(30000); render(); }
        else if (d.reason === 'novehicle') { S.notice = 'ubNoCar'; S.noticeAt = now(); scheduleNext(4000); render(); }
        else { S.retry = Math.max(0.35, S.retry * 0.7); scheduleNext(2500); }
        break;
      case 'phase':
        if (d.phase === 'toPickup' && S.order) { S.phase = 'toPickup'; render(); }
        break;
      case 'rejected':
        S.phase = 'idle'; S.order = null; S.reqPending = false; scheduleNext(2500); render();
        break;
      case 'boarded':
        if (!S.order) return;
        S.phase = 'toDrop'; S.tick = null; render(); toast(t('ubBoarding'));
        break;
      case 'tick':
        S.tick = d; updateTrip();
        break;
      case 'event':
        onDriveEvent(d.kind);
        break;
      case 'arrived':
        finishTrip(d);
        break;
      case 'cancelled':
        if (d.by === 'passenger' && active()) { endActive(); toast(t('ubPassCancelled')); }
        break;
      case 'reset':
        if (active() || S.phase === 'offer') { endActive(); toast(t('ubMapChanged')); }
        S.reqPending = false;
        break;
    }
  }

  function onDriveEvent(kind) {
    var wish = S.order ? S.order.wish : 'normal';
    if (kind === 'harsh') {
      // a passenger who asked for a smooth ride says so, as a banner like the other apps send; "hurry" never complains about braking
      if (wish === 'comfort') W().notify('uber', APP_NAME, t('ubHarshComfort'));
      else if (wish === 'normal') toast(t('ubHarsh'));
    } else if (kind === 'bump') W().notify('uber', APP_NAME, t('ubBump'));
    else if (kind === 'slow') toast(t('ubSlow'));
  }

  function endActive() {
    S.order = null; S.offer = null; S.tick = null;
    S.phase = S.online ? 'idle' : 'offline';
    scheduleNext(rnd(4000, 8000));
    render();
  }

  // ---------------------------------------------------------------- driver: finishing a trip
  // The passenger's wish decides what counts against you.
  function scoreTrip(d, o) {
    var harsh = d.harsh || 0, bumps = d.bumps || 0, maxK = d.maxKmh || 0, tim = d.time || 0, est = o.trip / 9;
    var s = 5, late = false, harshIgnored = false;
    if (o.wish === 'fast') {
      harshIgnored = harsh > 0;
      if (maxK > 170) s -= 0.6;
      if (tim > est * 1.4) { s -= 1; late = true; }
    } else if (o.wish === 'comfort') {
      s -= 1.1 * Math.min(harsh, 3);
      if (maxK > 120) s -= 0.6;
    } else {
      s -= 0.6 * Math.min(harsh, 3);
      if (maxK > 150) s -= 0.6;
    }
    s -= 1.2 * Math.min(bumps, 3);
    var stars = Math.max(1, Math.min(5, Math.round(s)));
    var speedy = o.wish === 'fast' && !late && stars >= 4 && tim > 0 && tim < est * 0.8;
    return { stars: stars, late: late, harshIgnored: harshIgnored, speedy: speedy };
  }

  function finishTrip(d) {
    var o = S.order; if (!o) return;
    var u = U(), before = levelIdx(u.trips);
    var sc = scoreTrip(d, o), stars = sc.stars, fare = o.fare, note = [];
    if (stars <= 2) { fare = Math.round(fare * 0.8); note.push(t('ubUnhappy')); }
    var tip = 0, tipBoost = o.wish === 'comfort' ? 1.25 : 1;
    if (stars === 5 && Math.random() < 0.7) tip = Math.round(fare * rnd(0.12, 0.25) * tipBoost);
    else if (stars === 4 && Math.random() < 0.4) tip = Math.round(fare * rnd(0.03, 0.08));
    var speedBonus = sc.speedy ? Math.round(fare * 0.08) : 0;
    if (P().region().dec === 0) { fare = Math.round(fare / 100) * 100; tip = Math.round(tip / 100) * 100; speedBonus = Math.round(speedBonus / 100) * 100; }
    var bonus = 0;
    u.day.trips++; u.day.earned += fare + tip + speedBonus;
    var goals = goalList(), gIdx = u.day.goalIdx || (u.day.goal ? 1 : 0);
    while (gIdx < goals.length && u.day.earned >= goals[gIdx].earn) { bonus += goals[gIdx].bonus; gIdx++; }
    u.day.goalIdx = gIdx;
    var total = fare + tip + bonus + speedBonus;
    u.wallet += total; u.earned += total; u.trips++;
    u.ratings.push(stars); if (u.ratings.length > 30) u.ratings.shift();
    u.history.unshift({ id: P().uid('r'), ts: now(), fare: fare, tip: tip, bonus: bonus + speedBonus, total: total, dist: Math.round(d.dist || o.trip), min: Math.max(1, Math.round((d.time || 0) / 60)), stars: stars, name: o.name, from: o.from, to: o.to });
    if (u.history.length > 100) u.history.length = 100;
    save();
    // Feed completed driver trips into Taxi Career; passenger rides are handled separately.
    var career = window.BeamPhone.taxiCareer;
    if (career && career.isStarted()) {
      career.recordTrip({
        distanceMeters: Math.round(d.dist || o.trip || 0),
        xp: 25,
        reputation: stars - 3,
        earningsMinor: total
      });
    }
    W().accrueTax(total);
    var after = levelIdx(u.trips);
    S.summary = { o: o, stars: stars, fare: fare, tip: tip, bonus: bonus, speedBonus: speedBonus, total: total, d: d, sc: sc, note: note, levelUp: after > before ? LEVELS[after] : null };
    S.order = null; S.tick = null; S.phase = 'summary'; S.tab = 'drive';
    render();
    chime(true);
  }

  // an accident while a trip runs (the phone's own crash detector fired)
  function onCrash() {
    if (S.phase !== 'toDrop' && S.phase !== 'toPickup') return;
    var u = U(), drop = S.phase === 'toDrop';
    B().ride('cancel');
    var fine = P().fromUsd(TARIFF.fineUsd), taken = 0;
    if (drop) {
      if (BK() && BK().isRegistered()) taken = BK().debit(fine, 'fine', t('ubFineTitle'), true);
      if (!taken) { taken = Math.min(fine, u.wallet); u.wallet -= taken; }
      u.ratings.push(1); if (u.ratings.length > 30) u.ratings.shift();
      save();
    }
    endActive();
    toast(t('ubCrash').replace('{f}', fmt(drop ? taken : 0)));
  }

  function cancelTrip() {
    var u = U(), drop = S.phase === 'toDrop';
    B().ride('cancel');
    if (drop) { u.ratings.push(1); if (u.ratings.length > 30) u.ratings.shift(); }
    u.cancelled = (u.cancelled || 0) + 1; save();
    endActive();
  }

  // ---------------------------------------------------------------- sound
  function ensureAudio() {
    if (S.aud) return;
    try { var AC = window.AudioContext || window.webkitAudioContext; if (AC) S.aud = new AC(); } catch (e) { S.aud = null; }
  }
  function chime(soft) {
    var u = ud().get('uber', null);
    if (u && u.sound === false) return;
    var a = S.aud; if (!a) return;
    try {
      if (a.state === 'suspended') a.resume();
      var t0 = a.currentTime, notes = soft ? [660, 880] : [784, 988, 784, 988];
      notes.forEach(function (f, i) {
        var o = a.createOscillator(), g = a.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + i * 0.16);
        g.gain.exponentialRampToValueAtTime(0.09, t0 + i * 0.16 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.16 + 0.15);
        o.connect(g); g.connect(a.destination);
        o.start(t0 + i * 0.16); o.stop(t0 + i * 0.16 + 0.17);
      });
    } catch (e) {}
  }

  // ---------------------------------------------------------------- timer
  function startTimer() { if (!timer) timer = setInterval(onTimer, 500); }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function onTimer() {
    var n = now();
    if (!S.online && S.phase !== 'summary') { stopTimer(); return; }
    if (n - S.surgeAt > 150000) {
      S.surgeAt = n;
      S.surge = Math.max(1, Math.min(2.2, Math.round((S.surge + rnd(-0.3, 0.4)) * 10) / 10));
      if (S.phase === 'idle' || S.phase === 'offline') render();
    }
    if (S.phase === 'idle' && S.online) {
      if (n - S.carAt > 12000) { S.carAt = n; W().requestVehicle(); }   // the player may have switched cars
      if (S.helloOk === null && n - S.helloAt > 3500) { S.helloOk = false; S.notice = 'ubNoModule'; S.noticeAt = n; render(); }
      if (S.helloOk === false) return;
      if (S.reqPending && n - S.reqAt > 20000) { S.reqPending = false; scheduleNext(3000); }
      if (!S.reqPending && n >= S.nextAt) requestOrder();
    } else if (S.phase === 'offer') {
      var left = S.offerEnd - n;
      var bar = $('[data-bp="ub-bar"]'), sec = $('[data-bp="ub-sec"]');
      if (bar) bar.style.width = Math.max(0, left / 25000 * 100) + '%';
      if (sec) sec.textContent = Math.max(0, Math.ceil(left / 1000));
      if (left <= 0) declineOffer(true);
    }
  }

  // ================================================================ rendering
  function html() {
    return '' +
      '<div class="ub-top"><span class="ub-title">' + APP_NAME + '</span><span class="ub-lvl" data-bp="ub-lvl"></span></div>' +
      '<div class="ub-body" data-bp="ub-body"></div>' +
      '<div class="ub-tabs" data-bp="ub-tabs"></div>' +
      '<div class="ub-sheet" data-bp="ub-sheet"><div class="ub-dim" data-ub="sheet-close"></div><div class="ub-box" data-bp="ub-box"></div></div>';
  }
  function setBody(h, cls) { unmountMini(); var b = $('[data-bp="ub-body"]'), top = b.scrollTop; b.className = 'ub-body' + (cls ? ' ' + cls : ''); b.innerHTML = h; b.scrollTop = S.keep ? top : 0; }

  // the live mini map (and its "expand" button) of the order and trip screens
  var miniOn = false;
  function miniHtml() {
    return '<div class="ub-mm" data-bp="ub-mm"><canvas data-bp="ub-mm-cv"></canvas></div><div class="ub-cta ub-tight">' + btn(t('ubExpandMap'), 'map', 'gray') + '</div>';
  }
  // markers: pins to show; o.pts: the drive to the drop-off, drawn in green; o.fit: [x0,y0,x1,y1] to show a whole area instead of following the car
  // what the running order draws on the map: it stays when the full Maps view is opened and goes when the order ends
  function overlayWanted() {
    if (mode() === 'driver') return S.phase === 'offer' || active();
    return PS.stage === 'wait' || PS.stage === 'ride';
  }
  function clearOverlay() {
    var NM = window.BeamPhone.navMap;
    if (NM) { NM.setMarkers(null); NM.setLines(null); NM.setHideRoute(false); }
  }
  // what the running order draws on the map; it is set even when the mini map is not on screen, and stays when Maps is opened
  function applyOverlay(spec) {
    var NM = window.BeamPhone.navMap; if (!NM) return;
    NM.setMarkers(spec && spec.markers ? spec.markers : null);
    NM.setLines(spec && spec.lines && spec.lines.length ? spec.lines : null);
    NM.setHideRoute(!!(spec && spec.hide));
  }
  function mountMini(spec) {
    applyOverlay(spec);
    if (core.currentView() !== 'uber') return;        // the map belongs to whatever is on screen
    var mm = window.BeamPhone.miniMap, host = $('[data-bp="ub-mm"]'), cv = $('[data-bp="ub-mm-cv"]');
    if (!mm || !host || !cv) return;
    miniOn = true;
    mm.open(cv, host);
    var NM = window.BeamPhone.navMap; if (!NM) return;
    if (spec && spec.fit) NM.fitBounds(spec.fit[0], spec.fit[1], spec.fit[2], spec.fit[3]);
    else { NM.setMode('camera'); NM.recenter(); }
  }
  function lineOf(pts, color) { return pts && pts.length > 3 ? { pts: pts, color: color, width: 5 } : null; }
  // offer: blue = the way to the passenger, green = the way to the drop-off; accepted: only the game's own (blue) route to the
  // passenger; passenger on board: that route goes and the green one to the drop-off stays
  function specOffer(o) {
    var lines = [lineOf(o.ptsPick, '#0a84ff'), lineOf(o.pts, '#30d158')].filter(Boolean);
    return { markers: [{ x: o.px, y: o.py, color: '#30d158', label: 'A' }, { x: o.dx, y: o.dy, color: '#e5383b', label: 'B' }], lines: lines, hide: true,
      fit: boundsOf((o.pts || []).concat(o.ptsPick || []), [[o.px, o.py], [o.dx, o.dy]]) };
  }
  function specTrip(o) {
    if (S.phase === 'toDrop') return { markers: [{ x: o.dx, y: o.dy, color: '#e5383b', label: 'B' }], lines: [lineOf(o.pts, '#30d158')].filter(Boolean), hide: true };
    return { markers: null, lines: null, hide: false };
  }

  function boundsOf(pts, extra) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    function add(x, y) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    for (var i = 0; i + 1 < (pts || []).length; i += 2) add(pts[i], pts[i + 1]);
    (extra || []).forEach(function (p) { add(p[0], p[1]); });
    return [x0, y0, x1, y1];
  }
  function unmountMini() {
    if (!miniOn) return;
    miniOn = false;
    if (window.BeamPhone.miniMap) window.BeamPhone.miniMap.close();
  }

  // small builders
  function avatar(name, color, big) { return '<span class="ub-av' + (big ? ' ub-big' : '') + '" style="background:' + color + '">' + esc(String(name).charAt(0).toUpperCase()) + '</span>'; }
  function sec(txt) { return '<div class="ub-sec">' + esc(txt) + '</div>'; }
  function row(label, value, o) {
    o = o || {};
    var tag = o.act ? 'button' : 'div';
    return '<' + tag + ' class="ub-row' + (o.act ? ' ub-tap' : '') + '"' + (o.act ? ' type="button" data-ub="' + o.act + '"' + (o.data ? ' ' + o.data : '') : '') + '>' +
      (o.icon ? '<span class="ub-ri">' + o.icon + '</span>' : '') +
      '<span class="ub-rl">' + esc(label) + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</span>' +
      (value !== '' || o.raw ? '<span class="ub-rv' + (o.cls ? ' ' + o.cls : '') + '">' + (o.raw ? value : esc(value)) + '</span>' : '') + (o.act && o.chev !== false ? '<span class="ub-chev">' + ICON.chev + '</span>' : '') + '</' + tag + '>';
  }
  function group(inner) { return '<div class="ub-group">' + inner + '</div>'; }
  function btn(label, act, kind, data) { return '<button class="ub-btn' + (kind ? ' ub-' + kind : '') + '" type="button" data-ub="' + act + '"' + (data ? ' ' + data : '') + '>' + esc(label) + '</button>'; }
  function stars(n) { var s = ''; for (var i = 0; i < 5; i++) s += '<i class="' + (i < n ? 'ub-on' : '') + '">' + ICON.star + '</i>'; return '<span class="ub-stars">' + s + '</span>'; }
  function wishLabel(w) { return t(w === 'fast' ? 'ubWishFast' : (w === 'comfort' ? 'ubWishComfort' : 'ubWishNormal')); }
  function wishSub(w) { return w === 'fast' ? t('ubWishFastS') : (w === 'comfort' ? t('ubWishComfortS') : ''); }
  function wishIcon(w) { return w === 'fast' ? ICON.bolt : (w === 'comfort' ? ICON.leaf : ''); }
  function route(from, to) {
    return '<div class="ub-route"><div class="ub-rp"><i class="ub-a"></i><span>' + esc(from) + '</span></div><div class="ub-rline"></div><div class="ub-rp"><i class="ub-b"></i><span>' + esc(to) + '</span></div></div>';
  }
  function tabsHtml(list) {
    return list.map(function (x) { return '<button type="button" data-tab="' + x[0] + '"' + (S.tab === x[0] ? ' class="ub-on"' : '') + '>' + x[1] + '<span>' + esc(t(x[2])) + '</span></button>'; }).join('');
  }

  function render() {
    if (!view) return;
    if (!overlayWanted()) clearOverlay();
    var prof = P().get(), tabs = $('[data-bp="ub-tabs"]'), lvl = $('[data-bp="ub-lvl"]');
    if (lvl) lvl.textContent = (mode() === 'driver' && prof && prof.done) ? lvName(lv(U())) : '';
    if (!prof || !prof.done) { tabs.classList.remove('ub-show'); setBody('<div class="ub-center">' + logoHtml() + '<h1 class="ub-h1 ub-ctr">' + esc(core.t('bkNoProfile')) + '</h1></div>'); return; }
    var m = mode();
    if (!m) { tabs.classList.remove('ub-show'); renderModePick(); return; }
    var full;
    if (m === 'driver') {
      full = S.phase === 'offer' || active() || S.phase === 'summary';
      tabs.innerHTML = tabsHtml([['drive', ICON.drive, 'ubTabDrive'], ['earn', ICON.earn, 'ubTabEarn'], ['profile', ICON.user, 'ubTabProfile']]);
      if (S.tab !== 'drive' && S.tab !== 'earn' && S.tab !== 'profile') S.tab = 'drive';
    } else {
      full = passActive() || PS.stage === 'done' || PS.stage === 'error' || PS.stage === 'plan';
      tabs.innerHTML = tabsHtml([['ride', ICON.pin, 'ubTabRide'], ['trips', ICON.list, 'ubTabTrips'], ['profile', ICON.user, 'ubTabProfile']]);
      if (S.tab !== 'ride' && S.tab !== 'trips' && S.tab !== 'profile') S.tab = 'ride';
    }
    tabs.classList.toggle('ub-show', !full);
    if (m === 'driver') {
      if (S.phase === 'offer') renderOffer();
      else if (active()) renderTrip();
      else if (S.phase === 'summary') renderSummary();
      else if (S.tab === 'earn') renderEarn();
      else if (S.tab === 'profile') renderProfile();
      else renderDrive();
    } else {
      if (S.tab === 'profile') renderProfile();
      else if (S.tab === 'trips') renderPassTrips();
      else renderPassenger();
    }
  }

  function renderModePick() {
    setBody('<div class="ub-center ub-pick">' + logoHtml() + '<h1 class="ub-h1 ub-ctr">' + esc(t('ubPickMode')) + '</h1><p class="ub-sub ub-ctr">' + esc(t('ubPickModeS')) + '</p></div>' +
      group(row(t('ubModePass'), '', { act: 'mode-pass', sub: t('ubModePassS'), icon: ICON.pin }) + row(t('ubModeDrv'), '', { act: 'mode-drv', sub: t('ubModeDrvS'), icon: ICON.drive })));
  }

  // ---------------------------------------------------------------- driver screens
  function renderDrive() {
    var u = U(), on = S.online, ec = effClass();
    var gl = goalList(), gi = u.day.goalIdx || (u.day.goal ? 1 : 0), g = gl[Math.min(gi, gl.length - 1)], goal = g.earn, pct = Math.min(100, Math.round(Math.min(u.day.earned, goal) / goal * 100));
    var carName = S.car && S.car.ok ? S.car.name : (S.car && S.car.reason === 'unfit' ? (S.car.name || '') : '');
    var h = '<div class="ub-hero">' + carPhoto() + '</div>' +
      '<div class="ub-status"><i class="ub-dot' + (on ? ' ub-live' : '') + '"></i><h1 class="ub-h1">' + esc(t(on ? 'ubOnline' : 'ubOffline')) + '</h1></div>' +
      '<p class="ub-sub">' + esc(t(on ? 'ubFinding' : 'ubGoHint')) + '</p>';
    h += '<div class="ub-cta ub-tight">' + btn(t(on ? 'ubGoOffline' : 'ubGoOnline'), 'toggle', on ? 'gray' : '') + '</div>';
    if (S.notice) h += '<div class="ub-note">' + esc(t(S.notice)) + '</div>';
    var rows = row(t('ubCar'), carName || t('ubNoCarYet'), { cls: carName ? '' : 'ub-dim2' });
    if (S.car && S.car.ok && S.car.unknown) rows += row(t('ubClass'), ec ? clsName(ec.cls) : t('ubClassSet'), { act: 'class-pick', cls: 'ub-cls', sub: ec && ec.capped ? t('ubClassCapped').replace('{l}', lvName(lv(u))) : t('ubClassPickS') });
    else if (ec) rows += row(t('ubClass'), clsName(ec.cls), { cls: 'ub-cls', sub: ec.capped ? t('ubClassCapped').replace('{l}', lvName(lv(u))) : (S.car.ev ? 'EV' : '') });
    rows += row(t('ubDemand'), '×' + S.surge.toFixed(1), { cls: S.surge >= 1.2 ? 'ub-hot' : '' }) + row(t('ubToday'), fmt(u.day.earned)) + row(t('ubRating'), avgRating(u).toFixed(1) + ' ★');
    h += group(rows);
    h += group('<div class="ub-goal"><div class="ub-goalh"><span>' + esc(t('ubGoal')) + '</span><b>' + fmt(Math.min(u.day.earned, goal)) + ' / ' + fmt(goal) + '</b></div><div class="ub-track"><i style="width:' + pct + '%"></i></div><small>' + esc(gi >= gl.length ? t('ubGoalDone') : t('ubGoalHint').replace('{b}', fmt(g.bonus))) + '</small></div>');
    var due = W().tax().due;
    if (due > 0) h += group(row(t('ubTaxDue'), fmt(due), { act: 'open-bank', cls: 'ub-warn' }));
    else if (!(BK() && BK().isRegistered())) h += group(row(t('ubBankBanner'), '', { act: 'open-bank' }));
    setBody(h);
  }

  function renderOffer() {
    var o = S.offer; if (!o) return;
    var h = '<div class="ub-offer">' +
      '<div class="ub-cap">' + esc(t('ubNewTrip')) + (o.surge >= 1.2 ? ' · ×' + o.surge.toFixed(1) : '') + '</div>' +
      '<div class="ub-fare">' + fmt(o.fare) + '</div>' +
      '<div class="ub-meta">' + o.etaTrip + ' ' + esc(t('ubMinShort')) + ' · ' + fmtDist(o.trip) + ' ' + esc(t('ubTrip')) + ' · ' + esc(clsName(W().classByKey(o.cls))) + ' ×' + o.mult.toFixed(1) + '</div>' +
      // the buttons come first so a decision never needs scrolling
      '<div class="ub-cta ub-tight"><button class="ub-btn" type="button" data-ub="accept"><span class="ub-btnbar" data-bp="ub-bar" style="width:100%"></span><span class="ub-btntxt">' + esc(t('ubAccept')) + ' · <span data-bp="ub-sec">25</span></span></button>' +
      '<button class="ub-link" type="button" data-ub="decline">' + esc(t('ubDecline')) + '</button></div>' +
      miniHtml() +
      group('<div class="ub-pass">' + avatar(o.name, o.color) + '<div class="ub-pm"><b>' + esc(o.name) + '</b><span>' + o.rating.toFixed(1) + ' ★</span></div><div class="ub-pe">' + o.etaPick + ' ' + esc(t('ubMinShort')) + '<small>' + fmtDist(o.pick) + ' ' + esc(t('ubAway')) + '</small></div></div>') +
      group(route(o.from, o.to)) +
      (o.wish !== 'normal' ? group(row(wishLabel(o.wish), '', { icon: wishIcon(o.wish), sub: wishSub(o.wish) })) : '') + '</div>';
    setBody(h);
    mountMini(specOffer(o));
  }

  function renderTrip() {
    var o = S.order; if (!o) return;
    var pickup = S.phase === 'toPickup';
    var h = '<div class="ub-cap ' + (pickup ? 'ub-gc' : 'ub-rc') + '">' + esc(t(pickup ? 'ubToPickup' : 'ubToDrop')) + '</div>' +
      '<div class="ub-big" data-bp="ub-dist">—</div><div class="ub-meta" data-bp="ub-eta"></div>' +
      '<div class="ub-track ub-lg"><i data-bp="ub-prog" style="width:0%"></i></div>' + miniHtml() +
      group('<div class="ub-pass">' + avatar(o.name, o.color) + '<div class="ub-pm"><b>' + esc(o.name) + '</b><span>' + o.rating.toFixed(1) + ' ★</span></div><div class="ub-pe">' + fmt(o.fare) + '</div></div>') +
      (o.wish !== 'normal' ? group(row(wishLabel(o.wish), '', { icon: wishIcon(o.wish), sub: wishSub(o.wish) })) : '') +
      '<div class="ub-stopbox" data-bp="ub-stopbox"><div class="ub-ring"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bg"/><circle cx="20" cy="20" r="17" class="fg ' + (pickup ? 'g' : 'r') + '" data-bp="ub-ring" stroke-dasharray="106.8" stroke-dashoffset="106.8"/></svg></div><span data-bp="ub-hint">' + esc(t(pickup ? 'ubStopA' : 'ubStopB')) + '</span></div>' +
      '<p class="ub-foot">' + esc(t('ubFollow')) + '</p>' +
      '<div class="ub-two">' + btn(t('ubCancel'), 'cancel-ask', 'redsoft') + '</div>';
    setBody(h);
    mountMini(specTrip(o));
    updateTrip();
  }

  function updateTrip() {
    if (!view || !active() || !S.order) return;
    var d = S.tick, pickup = S.phase === 'toPickup';
    var total = pickup ? S.totalPick : S.totalTrip;
    var rem = d ? (typeof d.route === 'number' && d.route > 0 ? d.route : d.d) : total;
    var el1 = $('[data-bp="ub-dist"]'), el2 = $('[data-bp="ub-eta"]'), pr = $('[data-bp="ub-prog"]'), sb = $('[data-bp="ub-stopbox"]'), rg = $('[data-bp="ub-ring"]'), hint = $('[data-bp="ub-hint"]');
    if (!el1) return;
    el1.textContent = fmtDist(rem);
    el2.textContent = t('ubMinutes').replace('{n}', Math.max(1, Math.round(rem / (pickup ? 11 : 9) / 60)));
    if (pr) pr.style.width = Math.max(2, Math.min(100, Math.round((1 - rem / Math.max(total, 1)) * 100))) + '%';
    var near = d && d.d < 60;
    sb.classList.toggle('ub-show', !!near);
    if (rg && d) rg.style.strokeDashoffset = String(106.8 * (1 - Math.min(1, (d.stop || 0) / 2)));
    if (hint) hint.textContent = (near && d.stop > 0.05) ? t(pickup ? 'ubBoarding' : 'ubDone') : t(pickup ? 'ubStopA' : 'ubStopB');
  }

  function renderSummary() {
    var s = S.summary; if (!s) { S.phase = S.online ? 'idle' : 'offline'; render(); return; }
    var d = s.d, issues = [];
    if (s.sc.harshIgnored) issues.push(t('ubHarshIgn'));
    else if (d.harsh) issues.push(t('ubHarshN').replace('{n}', d.harsh));
    if (d.bumps) issues.push(t('ubBumpN').replace('{n}', d.bumps));
    if ((d.maxKmh || 0) > (s.o.wish === 'comfort' ? 120 : 150) && s.o.wish !== 'fast') issues.push(t('ubSpeedN').replace('{n}', Math.round(d.maxKmh)));
    if (s.sc.late) issues.push(t('ubLate'));
    var h = '<div class="ub-okc">' + ICON.check + '</div><h1 class="ub-h1 ub-ctr">' + esc(t('ubDone')) + '</h1>' +
      '<div class="ub-ctr ub-starsrow">' + stars(s.stars) + '</div>' +
      group(row(t('ubClass'), clsName(W().classByKey(s.o.cls)) + ' ×' + s.o.mult.toFixed(1)) + row(t('ubFare'), fmt(s.fare)) + (s.tip ? row(t('ubTip'), fmt(s.tip, { sign: true }), { cls: 'ub-pos' }) : '') + (s.speedBonus ? row(t('ubSpeedBonus'), fmt(s.speedBonus, { sign: true }), { cls: 'ub-pos' }) : '') + (s.bonus ? row(t('ubBonus') + ' · ' + t('ubGoal'), fmt(s.bonus, { sign: true }), { cls: 'ub-pos' }) : '') +
        '<div class="ub-row ub-totrow"><span class="ub-rl">' + esc(t('ubTotal')) + '</span><span class="ub-rv">' + fmt(s.total) + '</span></div>') +
      group('<div class="ub-lines"><b>' + esc(t('ubDriving')) + '</b><span>' + esc(issues.length ? issues.join(' · ') : t('ubSmooth')) + '</span>' + (s.note.length ? '<span class="ub-warn">' + esc(s.note.join(' ')) + '</span>' : '') + '</div>');
    if (s.levelUp) h += '<div class="ub-levelup" style="color:' + s.levelUp.c + '">' + esc(t('ubLevelUp').replace('{l}', lvName(s.levelUp))) + '</div>';
    h += '<div class="ub-cta">' + btn(t('ubContinue'), 'sum-done') + '</div>';
    setBody(h);
  }

  function renderEarn() {
    var u = U();
    var h = '<div class="ub-wallet"><span>' + esc(t('ubWallet')) + '</span><b>' + fmt(u.wallet) + '</b></div><div class="ub-cta ub-tight">' + btn(t('ubCashOut'), 'cash') + '</div>';
    var days = [], mx = 1;
    for (var i = 6; i >= 0; i--) { var d0 = new Date(); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() - i); days.push({ t0: d0.getTime(), v: 0, lab: d0 }); }
    u.history.forEach(function (r) { for (var j = days.length - 1; j >= 0; j--) if (r.ts >= days[j].t0) { days[j].v += r.total; break; } });
    days.forEach(function (d) { if (d.v > mx) mx = d.v; });
    h += sec(t('ubLast7')) + '<div class="ub-group ub-chart">';
    days.forEach(function (d) {
      var lab; try { lab = d.lab.toLocaleDateString(lang(), { weekday: 'short' }); } catch (e) { lab = ''; }
      h += '<div class="ub-col"><div class="ub-colbar"><i style="height:' + Math.max(d.v ? 6 : 2, Math.round(d.v / mx * 100)) + '%"></i></div><span>' + esc(lab) + '</span></div>';
    });
    h += '</div>' + sec(t('ubRecent'));
    if (!u.history.length) h += '<div class="ub-empty"><b>' + esc(t('ubNoTrips')) + '</b><span>' + esc(t('ubNoTripsS')) + '</span></div>';
    else {
      var rows = '';
      u.history.slice(0, 15).forEach(function (r) {
        var tm = new Date(r.ts), dl;
        try { dl = tm.toLocaleDateString(lang(), { day: 'numeric', month: 'short' }) + ' ' + String(tm.getHours()).padStart(2, '0') + ':' + String(tm.getMinutes()).padStart(2, '0'); } catch (e) { dl = ''; }
        rows += row(r.to, fmt(r.total), { sub: dl + ' · ' + (r.dist / 1000).toFixed(1) + ' ' + t('ubKm') + ' · ' + r.stars + ' ★' });
      });
      h += group(rows);
    }
    setBody(h);
  }

  // ---------------------------------------------------------------- profile (both modes)
  function renderProfile() {
    var u = U(), prof = P().get(), m = mode();
    var h = '<div class="ub-prof">' + avatar(prof.name, '#276ef1', true) + '<h1 class="ub-h1 ub-ctr">' + esc(prof.name) + '</h1>' +
      (m === 'driver' ? '<div class="ub-prr">' + avgRating(u).toFixed(1) + ' ★ · ' + esc(lvName(lv(u))) + '</div>' : '') + '</div>';
    h += sec(t('ubMode')) + '<div class="ub-seg" data-bp="ub-seg"><button type="button" data-ub="mode-drv"' + (m === 'driver' ? ' class="ub-on"' : '') + '>' + esc(t('ubModeDrv')) + '</button><button type="button" data-ub="mode-pass"' + (m === 'passenger' ? ' class="ub-on"' : '') + '>' + esc(t('ubModePass')) + '</button></div>';
    if (m === 'driver') {
      var l = lv(u), idx = levelIdx(u.trips), nxt = LEVELS[idx + 1];
      var lvHtml = '<div class="ub-goal"><div class="ub-goalh"><span>' + esc(t('ubLevel')) + '</span><b style="color:' + l.c + '">' + esc(lvName(l)) + '</b></div>';
      if (nxt) lvHtml += '<div class="ub-track"><i style="width:' + Math.round((u.trips - l.n) / (nxt.n - l.n) * 100) + '%;background:' + nxt.c + '"></i></div><small>' + esc(t('ubToNext').replace('{l}', lvName(nxt)).replace('{n}', nxt.n - u.trips)) + '</small>';
      else lvHtml += '<small>' + esc(t('ubMaxLevel')) + '</small>';
      lvHtml += '<small>' + esc(t('ubLevelBonus').replace('{p}', Math.round(l.bonus * 100))) + '</small></div>';
      h += sec(t('ubMyCar')) + group(carCard()) + group(lvHtml);
      h += group(row(t('ubTrips'), String(u.trips)) + row(t('ubEarnedAll'), fmt(u.earned)) + row(t('ubAccept2'), String(u.accepted || 0)) + row(t('ubCancelled'), String(u.cancelled || 0)));
      h += group('<div class="ub-row"><span class="ub-rl">' + esc(t('ubSound')) + '</span><button class="bp-theme-toggle ub-sw" type="button" data-ub="sound" data-on="' + (u.sound === false ? 0 : 1) + '"><span class="bp-theme-toggle-knob"></span></button></div>');
      h += group('<div class="ub-lines"><b>' + esc(t('ubTariff')) + '</b><span>' + esc(t('ubTariffLine').replace('{b}', fmt(P().fromUsd(TARIFF.base))).replace('{k}', fmt(P().fromUsd(TARIFF.km))).replace('{m}', fmt(P().fromUsd(TARIFF.min)))) + '</span></div>');
    } else {
      var spent = u.rides.reduce(function (a, r) { return a + (r.total || 0); }, 0);
      h += group(row(t('ubRidesCount'), String(u.rides.length)) + row(t('ubSpent'), fmt(spent)));
    }
    setBody(h);
    var gs = $('.ub-gscroll'); if (gs) P().dragScroll(gs);
  }

  // "My car": the picture of the car you drive (the game's own preview of it), its name and taxi class
  function carCard() {
    var u = U(), c = S.car && S.car.ok ? S.car : null, cur = c || u.car;
    var h = '<div class="ub-carcard"><div class="ub-carimg">' + carPhoto() + '</div><div class="ub-carin"><b>' + esc(cur ? cur.name : t('ubNoCarYet')) + '</b>' +
      (cur ? '<span>' + esc(clsName(W().classByKey(c ? c.cls.k : cur.cls))) + (c && c.ev ? ' · EV' : '') + '</span>' : '<span>' + esc(t('ubNoPhoto')) + '</span>') + '</div></div>';
    if (u.garage.length > 1) {
      h += '<div class="ub-garage"><span>' + esc(t('ubMyCars')) + '</span><div class="ub-gscroll">';
      u.garage.forEach(function (g, i) {
        h += '<button type="button" class="ub-gcar' + (u.car && u.car.model === g.model && u.car.name === g.name ? ' ub-on' : '') + '" data-ub="garage" data-i="' + i + '">' + (g.preview ? '<img src="' + esc(g.preview) + '" alt="" onerror="this.style.display=\'none\'">' : ICON.car) + '<small>' + esc(g.name) + '</small></button>';
      });
      h += '</div></div>';
    }
    return h;
  }

  // ---------------------------------------------------------------- passenger screens
  function passFare(trip, clsKey, wish) {
    var c = W().classByKey(clsKey);
    return P().fromUsd(baseUsd(0, trip) * c.mult * S.surge * (wish === 'fast' ? 1.1 : 1));
  }

  function loadPlaces() {
    if (PS.loading) return;
    PS.loading = true; PS.list = [];
    B().passenger('suggest', 800, 7000);
    setTimeout(function () { if (PS.loading) { PS.loading = false; PS.err = 'ubErrNoStart'; if (mode() === 'passenger' && PS.stage === 'home') render(); } }, 6000);
  }

  function renderPassenger() {
    if (PS.stage === 'home') return renderPlaces();
    if (PS.stage === 'plan') return renderPlan();
    if (PS.stage === 'search') return renderSearch();
    if (PS.stage === 'wait') return renderWait();
    if (PS.stage === 'ride') return renderRide();
    if (PS.stage === 'done') return renderPassDone();
    if (PS.stage === 'error') return renderPassError();
  }

  function renderPlaces() {
    var f = funds(), h = '<h1 class="ub-h1">' + esc(t('ubWhere')) + '</h1><p class="ub-sub">' + esc(t('ubWhereS')) + '</p>';
    if (f < 0) h += group(row(t('ubNeedCard'), '', { act: 'open-bank' }));
    if (PS.marker && PS.marker.has) h += group(row(t('ubMarkerFound'), payFmt(passFare(PS.marker.dist, 'comfort', 'normal')), { act: 'place-marker', icon: ICON.pin, sub: addr(PS.marker.x, PS.marker.y) + ' · ' + fmtDist(PS.marker.dist), chev: false }));
    else h += group(row(t('ubMarkerRow'), '', { act: 'set-marker', icon: ICON.pin, sub: t('ubMarkerRowS') }));
    if (PS.loading) h += '<div class="ub-empty"><span>' + esc(t('ubLoadingPlaces')) + '</span></div>';
    else if (PS.list.length) {
      var rows = '';
      PS.list.forEach(function (p, i) {
        rows += row(addr(p.x, p.y), payFmt(passFare(p.dist, 'comfort', 'normal')), { act: 'place', data: 'data-i="' + i + '"', icon: ICON.pin, sub: fmtDist(p.dist) + ' · ' + t('ubMinutes').replace('{n}', Math.max(2, Math.round(p.dist / 530))), chev: false });
      });
      h += sec(t('ubNearby')) + group(rows);
    } else if (PS.err) h += '<div class="ub-note">' + esc(t(PS.err)) + '</div>';
    h += '<div class="ub-cta ub-tight">' + btn(t('ubRefreshPlaces'), 'places', 'gray') + '</div>';
    setBody(h);
    if (!PS.list.length && !PS.loading && !PS.err) loadPlaces();
  }

  function renderPlan() {
    var p = PS.sel; if (!p) { PS.stage = 'home'; return render(); }
    var f = funds(), est = passFare(p.dist, PS.cls, PS.wish), enough = canPayRide(est), b = bankRec();
    var h = '<button type="button" class="ub-back" data-ub="plan-back">' + ICON.chev + '<span>' + esc(t('ubBack')) + '</span></button>' +
      group(route(t('ubHere'), addr(p.x, p.y))) + sec(t('ubChooseClass'));
    var rows = '';
    W().classes.forEach(function (c) {
      rows += '<button type="button" class="ub-row ub-tap ub-clsrow' + (PS.cls === c.k ? ' ub-on' : '') + '" data-ub="cls" data-k="' + c.k + '"><span class="ub-rl"><b>' + esc(clsName(c)) + '</b><small>' + esc(TAXI_CARS[c.k]) + ' · ' + esc(t('ubPickup').replace('{m}', 2 + c.n)) + '</small></span><span class="ub-rv">' + payFmt(passFare(p.dist, c.k, PS.wish)) + '</span></button>';
    });
    h += group(rows) + sec(t('ubYourWish'));
    h += '<div class="ub-seg ub-seg3">' + [['normal', 'ubUsual'], ['fast', 'ubFaster'], ['comfort', 'ubSmoothW']].map(function (w) { return '<button type="button" data-ub="wish" data-w="' + w[0] + '"' + (PS.wish === w[0] ? ' class="ub-on"' : '') + '>' + esc(t(w[1])) + '</button>'; }).join('') + '</div>';
    h += group('<div class="ub-row"><span class="ub-rl">' + esc(t('ubBringCar')) + '<small>' + esc(t('ubBringCarS')) + '</small></span><button class="bp-theme-toggle ub-sw" type="button" data-ub="tp" data-on="' + (PS.tp === false ? 0 : 1) + '"><span class="bp-theme-toggle-knob"></span></button></div>' +
      row(t('ubPayWith'), payCard() ? '•••• ' + payCard().last4 + ' · ' + payCard().cur : '—', { act: 'pay-card', sub: payCard() ? payCard().bal : t('ubNeedCard') }));
    if (!enough) h += '<div class="ub-note">' + esc(f < 0 ? t('ubNeedCard') : t('ubLowFunds')) + '</div>';
    h += '<div class="ub-cta ub-tight"><button class="ub-btn" type="button" data-ub="order"' + (enough ? '' : ' disabled') + '><span class="ub-btntxt">' + esc(t('ubOrder')) + ' · ' + payFmt(est) + '</span></button></div>';
    setBody(h);
  }

  function startOrder() {
    var p = PS.sel; if (!p) return;
    var c = W().classByKey(PS.cls), est = passFare(p.dist, PS.cls, PS.wish);
    if (!canPayRide(est)) return;
    PS.ride = {
      cardId: PS.cardId || 'main',
      est: est, cls: c, wish: PS.wish, dest: p, tp: PS.tp !== false,
      driver: { name: pick(NAMES[ru() ? 'ru' : 'en']), rating: Math.round(rnd(4.5, 5) * 10) / 10, color: pick(AVATAR), car: TAXI_CARS[c.k], plate: 'BP ' + String(1000 + Math.floor(Math.random() * 9000)) }
    };
    PS.stage = 'search'; PS.tick = null; PS.err = '';
    render();
    setTimeout(function () {
      if (PS.stage !== 'search') return;
      B().world('setFines', 0);           // the taxi is driven by the AI: no camera fines for the player
      B().passenger('order', p.id, c.n, AGGR[PS.wish] || 45, PS.tp !== false ? 1 : 0);
    }, 1800);
    PS.searchTm = setTimeout(function () { if (PS.stage === 'search') { PS.stage = 'error'; PS.err = 'ubErrNoStart'; W().restoreFines(); render(); } }, 16000);
  }

  function renderSearch() {
    setBody('<div class="ub-center ub-find"><div class="ub-pulse"><i></i><i></i></div><h1 class="ub-h1 ub-ctr">' + esc(t('ubSearching')) + '</h1><p class="ub-sub ub-ctr">' + esc(t('ubSearchingS')) + '</p></div><div class="ub-cta">' + btn(t('ubCancel'), 'pcancel-now', 'gray') + '</div>');
  }

  function driverCard(r) {
    var dr = r.driver;
    return group('<div class="ub-pass">' + avatar(dr.name, dr.color) + '<div class="ub-pm"><b>' + esc(dr.name) + '</b><span>' + dr.rating.toFixed(1) + ' ★</span></div><div class="ub-pe">' + esc(dr.plate) + '<small>' + esc(dr.car) + '</small></div></div>');
  }
  function renderWait() {
    var r = PS.ride; if (!r) return;
    setBody('<div class="ub-cap ub-gc">' + esc(t('ubDriverComing')) + '</div><div class="ub-big" data-bp="ub-pd">—</div><div class="ub-meta" data-bp="ub-peta"></div>' + miniHtml() + driverCard(r) + group(route(t('ubHere'), addr(r.dest.x, r.dest.y))) +
      (r.wish !== 'normal' ? group(row(wishLabel(r.wish), '', { icon: wishIcon(r.wish) })) : '') + '<p class="ub-foot">' + esc(t('ubWaitHint')) + '</p>' +
      '<div class="ub-two">' + btn(t('ubCancel'), 'pcancel-ask', 'redsoft') + '</div>');
    mountMini({ markers: [{ x: r.dest.x, y: r.dest.y, color: '#e5383b', label: 'B' }], lines: null, hide: false });
    updatePass();
  }
  function renderRide() {
    var r = PS.ride; if (!r) return;
    setBody('<div class="ub-cap ub-rc">' + esc(t('ubRiding')) + '</div><div class="ub-big" data-bp="ub-pd">—</div><div class="ub-meta" data-bp="ub-peta"></div><div class="ub-track ub-lg"><i data-bp="ub-prog" style="width:0%"></i></div>' + miniHtml() + driverCard(r) + group(route(t('ubHere'), addr(r.dest.x, r.dest.y))) +
      '<p class="ub-foot">' + esc(t('ubRideHint')) + '</p><div class="ub-two">' + btn(t('ubCancel'), 'pcancel-ask', 'redsoft') + '</div>');
    mountMini({ markers: [{ x: r.dest.x, y: r.dest.y, color: '#e5383b', label: 'B' }], lines: null, hide: false });
    updatePass();
  }
  function updatePass() {
    var r = PS.ride, d = PS.tick; if (!r || !view) return;
    var el = $('[data-bp="ub-pd"]'), eta = $('[data-bp="ub-peta"]'), pr = $('[data-bp="ub-prog"]');
    if (!el) return;
    var dd = d ? d.d : (PS.stage === 'ride' ? r.dest.dist : 600);
    el.textContent = fmtDist(dd);
    eta.textContent = t('ubMinutes').replace('{n}', Math.max(1, Math.round(dd / (PS.stage === 'ride' ? 9 : 10) / 60)));
    if (pr) pr.style.width = Math.max(2, Math.min(100, Math.round((1 - dd / Math.max(r.dest.dist, 1)) * 100))) + '%';
  }

  function onPassenger(d) {
    if (!d || !view) return;
    var r = PS.ride;
    switch (d.type) {
      case 'suggest':
        PS.loading = false;
        if (d.ok) { PS.list = d.list || []; PS.err = ''; } else { PS.list = []; PS.err = d.reason === 'noroads' ? 'ubNoRoads' : 'ubErrNoStart'; }
        if (mode() === 'passenger' && PS.stage === 'home') render();
        break;
      case 'marker':
        PS.marker = d.has ? d : null;
        if (mode() === 'passenger' && PS.stage === 'home' && S.tab === 'ride' && core.currentView() === 'uber' && !PS.loading) renderPlaces();
        break;
      case 'ptaxi':
        if (r && d.name) { r.driver.car = d.name; if (PS.stage === 'wait') renderWait(); }
        break;
      case 'pdone':
        toast(t(d.car ? 'ubDropCar' : 'ubDropWalked'));
        break;
      case 'pphase':
        if (!r) return;
        if (d.phase === 'toPickup') { clearTimeout(PS.searchTm); PS.stage = 'wait'; PS.tick = null; W().notify('uber', APP_NAME, t('ubDriverAssigned') + ': ' + r.driver.name + ', ' + r.driver.car); render(); }
        else if (d.phase === 'riding') { PS.stage = 'ride'; PS.tick = null; W().notify('uber', APP_NAME, t('ubDriverArrivedN')); render(); }
        break;
      case 'ptick':
        PS.tick = d; updatePass(); break;
      case 'parrived':
        if (!r) return;
        passFinish(d);
        break;
      case 'pcancelled':
        if (passActive()) { W().restoreFines(); PS.stage = 'home'; PS.ride = null; PS.list = []; toast(t('ubRideCancelled')); render(); }
        break;
      case 'perr':
        clearTimeout(PS.searchTm);
        W().restoreFines();
        PS.stage = 'error'; PS.err = d.reason === 'busy' ? 'ubErrBusy' : (d.reason === 'nodest' ? 'ubErrNoDest' : (d.reason === 'spawn' ? 'ubErrSpawn' : 'ubErrNoStart'));
        render(); break;
      case 'preset':
        if (passActive()) { W().restoreFines(); PS.stage = 'home'; PS.ride = null; PS.list = []; toast(t('ubMapChanged')); render(); }
        break;
    }
  }

  function passFinish(d) {
    var r = PS.ride, u = U();
    W().restoreFines();
    var paid = BK() && BK().isRegistered() ? BK().debit(r.est, 'uber', ru() ? 'Поездка Uber' : 'Uber ride', true, r.cardId || 'main') : 0;
    var rec = { id: P().uid('p'), ts: now(), total: paid, fare: paid, to: addr(r.dest.x, r.dest.y), dist: Math.round(d.dist || r.dest.dist), driver: r.driver.name, cls: r.cls.k, stars: 0 };
    u.rides.unshift(rec); if (u.rides.length > 50) u.rides.length = 50;
    save();
    W().notify('uber', APP_NAME, t('ubRideEndedN').replace('{f}', fmtRide(paid, r.cardId)));
    PS.result = { rec: rec, paid: paid }; PS.tip = 0; PS.stars = 5; PS.stage = 'done';
    render();
  }

  function renderPassDone() {
    var rs = PS.result; if (!rs) { PS.stage = 'home'; return render(); }
    var tips = [0, 5, 10, 15];
    var h = '<div class="ub-okc">' + ICON.check + '</div><h1 class="ub-h1 ub-ctr">' + esc(t('ubArrived')) + '</h1>' +
      group(row(t('ubPayDone'), fmtRide(rs.paid, PS.ride && PS.ride.cardId)) + row(t('ubTo'), rs.rec.to)) +
      sec(t('ubRateDriver')) + '<div class="ub-ctr ub-rate">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" class="ub-rs' + (n <= PS.stars ? ' ub-on' : '') + '" data-ub="rate" data-n="' + n + '">' + ICON.star + '</button>'; }).join('') + '</div>' +
      sec(t('ubTipDriver')) + '<div class="ub-seg ub-seg4">' + tips.map(function (p) { return '<button type="button" data-ub="tip" data-p="' + p + '"' + (PS.tip === p ? ' class="ub-on"' : '') + '>' + (p ? p + '%' : esc(t('ubNoTip'))) + '</button>'; }).join('') + '</div>' +
      '<div class="ub-cta">' + btn(t('ubFinish'), 'pass-done') + '</div>';
    setBody(h);
  }

  function passDone() {
    var rs = PS.result;
    if (rs && PS.tip > 0 && BK() && BK().isRegistered()) {
      var tip = Math.round(rs.rec.fare * PS.tip / 100);
      if (P().region().dec === 0) tip = Math.round(tip / 100) * 100;
      var took = BK().debit(tip, 'uber', ru() ? 'Чаевые водителю' : 'Tip for the driver', false, (PS.ride && PS.ride.cardId) || 'main');
      if (took) rs.rec.total += took;
    }
    if (rs) { rs.rec.stars = PS.stars; save(); }
    PS.stage = 'home'; PS.ride = null; PS.result = null; PS.list = []; PS.sel = null;
    render();
  }

  function renderPassError() {
    setBody('<div class="ub-center"><div class="ub-logo ub-err">!</div><h1 class="ub-h1 ub-ctr">' + esc(t(PS.err || 'ubErrNoStart')) + '</h1></div><div class="ub-cta">' + btn(t('ubTryAgain'), 'pass-reset') + '</div>');
  }

  function renderPassTrips() {
    var u = U(), h = '';
    if (!u.rides.length) h = '<div class="ub-empty"><b>' + esc(t('ubNoTrips')) + '</b><span>' + esc(t('ubNoTripsS')) + '</span></div>';
    else {
      var rows = '';
      u.rides.slice(0, 30).forEach(function (r) {
        var tm = new Date(r.ts), dl;
        try { dl = tm.toLocaleDateString(lang(), { day: 'numeric', month: 'short' }) + ' ' + String(tm.getHours()).padStart(2, '0') + ':' + String(tm.getMinutes()).padStart(2, '0'); } catch (e) { dl = ''; }
        rows += row(r.to, fmt(r.total), { sub: dl + ' · ' + (r.dist / 1000).toFixed(1) + ' ' + t('ubKm') + ' · ' + r.driver });
      });
      h = sec(t('ubTabTrips')) + group(rows);
    }
    setBody(h);
  }

  // ---------------------------------------------------------------- sheets, toast
  function openSheet(h) {
    var box = $('[data-bp="ub-box"]'), sh = $('[data-bp="ub-sheet"]');
    box.innerHTML = h; S.sheet = true;
    sh.classList.add('ub-show'); requestAnimationFrame(function () { sh.classList.add('ub-in'); });
  }
  function closeSheet() {
    var sh = $('[data-bp="ub-sheet"]'); if (!sh) return;
    S.sheet = false; sh.classList.remove('ub-in');
    setTimeout(function () { if (!sh.classList.contains('ub-in')) sh.classList.remove('ub-show'); }, 250);
  }
  function toast(msg) {
    if (!view) return;
    Array.prototype.forEach.call(view.querySelectorAll('.ub-toast'), function (o) { if (o.parentNode) o.parentNode.removeChild(o); });
    var n = document.createElement('div');
    n.className = 'ub-toast'; n.textContent = msg;
    view.appendChild(n);
    setTimeout(function () { n.classList.add('ub-out'); }, 2300);
    setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 2700);
  }

  function openCancelSheet(passenger) {
    var drop = S.phase === 'toDrop', fee = P().fromUsd(TARIFF.minFare);
    var txt = passenger ? (PS.stage === 'ride' ? t('ubCancelRidePaid').replace('{f}', fmt(fee)) : t('ubCancelRideFree')) : t(drop ? 'ubCancelDrop' : 'ubCancelPick');
    openSheet('<div class="ub-sh-t">' + esc(t(passenger ? 'ubCancelRideAsk' : 'ubCancelAsk')) + '</div><div class="ub-sh-s">' + esc(txt) + '</div>' +
      btn(t(passenger ? 'ubKeepRide' : 'ubKeep'), 'sheet-close') + btn(t(passenger ? 'ubDoCancelRide' : 'ubDoCancel'), passenger ? 'pcancel-go' : 'cancel-go', 'red'));
  }

  function openClassSheet() {
    var cur = pickedClass(), rows = '';
    W().classes.forEach(function (c) { rows += row(clsName(c), '', { act: 'class-set', data: 'data-k="' + c.k + '"', chev: false, sub: cur === c.k ? '✓' : '' }); });
    openSheet('<div class="ub-sh-t">' + esc(t('ubClassPick')) + '</div><div class="ub-sh-s">' + esc(t('ubClassPickS')) + '</div><div class="ub-group ub-sheetlist">' + rows + '</div>');
  }

  function openPayCardSheet() {
    var rows = '';
    cardList().forEach(function (c) { rows += row('•••• ' + c.last4 + ' · ' + c.cur, '', { act: 'pay-set', data: 'data-id="' + c.id + '"', chev: false, sub: c.bal + (c.id === PS.cardId ? '  ✓' : '') }); });
    openSheet('<div class="ub-sh-t">' + esc(t('ubPayCardT')) + '</div><div class="ub-group ub-sheetlist">' + rows + '</div>');
  }

  function openCashSheet() {
    var u = U();
    if (!(BK() && BK().isRegistered())) {
      openSheet('<div class="ub-sh-t">' + esc(t('ubWithdrawT')) + '</div><div class="ub-sh-s">' + esc(t('ubNeedBank')) + '</div>' + btn(t('ubOpenBank'), 'open-bank') + '<button class="ub-link" type="button" data-ub="sheet-close">' + esc(t('ubClose')) + '</button>');
      return;
    }
    openSheet('<div class="ub-sh-t">' + esc(t('ubWithdrawT')) + '</div><div class="ub-sh-s">' + esc(t('ubAvail').replace('{a}', fmt(u.wallet))) + '</div>' +
      '<div class="ub-amtrow"><input class="ub-input" data-bp="ub-amt" type="text" maxlength="10" spellcheck="false" autocomplete="off" /><button type="button" class="ub-all" data-ub="all">' + esc(t('ubAll')) + '</button></div>' +
      '<div class="ub-sh-s" data-bp="ub-feeline"> </div><div class="ub-err" data-bp="ub-err"></div>' +
      btn(t('ubDoOut'), 'cash-go') + '<button class="ub-link" type="button" data-ub="sheet-close">' + esc(t('ubCancel')) + '</button>');
    $('[data-bp="ub-amt"]').addEventListener('input', feeLine);
  }
  function feeLine() {
    var inp = $('[data-bp="ub-amt"]'), fl = $('[data-bp="ub-feeline"]');
    if (!inp || !fl) return;
    var a = P().parseUnits(inp.value);
    if (!a) { fl.textContent = ' '; return; }
    var fee = Math.ceil(a * TARIFF.fee);
    fl.textContent = t('ubFeeLine').replace('{f}', fmt(fee)) + ' · ' + t('ubArrive').replace('{a}', fmt(a - fee));
  }
  function doCash() {
    var u = U(), inp = $('[data-bp="ub-amt"]'), err = $('[data-bp="ub-err"]');
    var a = P().parseUnits(inp.value);
    if (!a || a > u.wallet || a < 100) { err.textContent = t('ubBadAmt'); return; }
    var fee = Math.ceil(a * TARIFF.fee);
    if (!BK().credit(a - fee, 'uber', t('ubOutTitle'))) { err.textContent = t('ubNeedBank'); return; }
    u.wallet -= a; save();
    closeSheet(); render(); toast(t('ubOutDone'));
  }

  // ---------------------------------------------------------------- mode switch
  function setMode(m) {
    var driverBusy = active() || S.phase === 'offer' || S.phase === 'summary';
    if ((m === 'driver' && passActive()) || (m === 'passenger' && driverBusy)) { toast(t('ubSwitchBusy')); return; }
    if (m === 'passenger' && S.online) goOffline();
    var u = U(); u.mode = m; save(); S.mode = m;
    S.tab = m === 'driver' ? 'drive' : 'ride';
    if (m === 'driver') W().requestVehicle();
    if (m === 'passenger') startMarkerPoll(); else stopMarkerPoll();
    render();
  }

  // ---------------------------------------------------------------- wiring
  function wire() {
    view.addEventListener('click', function (ev) {
      var n = ev.target;
      var tab = n.closest ? n.closest('[data-tab]') : null;
      if (tab && view.contains(tab)) { S.tab = tab.getAttribute('data-tab'); if (S.tab === 'drive' && mode() === 'driver') W().requestVehicle(); render(); return; }
      var a = n.closest ? n.closest('[data-ub]') : null;
      if (!a || !view.contains(a)) return;
      var act = a.getAttribute('data-ub');
      switch (act) {
        case 'mode-drv': setMode('driver'); break;
        case 'mode-pass': setMode('passenger'); break;
        case 'toggle': if (S.online) goOffline(); else goOnline(); break;
        case 'accept': acceptOffer(); break;
        case 'decline': declineOffer(false); break;
        case 'map': core.showView('maps'); break;
        case 'cancel-ask': openCancelSheet(false); break;
        case 'cancel-go': closeSheet(); cancelTrip(); break;
        case 'sheet-close': closeSheet(); break;
        case 'sum-done': S.summary = null; S.phase = S.online ? 'idle' : 'offline'; scheduleNext(rnd(3000, 7000)); render(); break;
        case 'cash': openCashSheet(); break;
        case 'all': var i = $('[data-bp="ub-amt"]'); if (i) { var w = U().wallet; i.value = P().region().dec === 0 ? String(Math.floor(w / 100)) : (w / 100).toFixed(2); feeLine(); } break;
        case 'cash-go': doCash(); break;
        case 'open-bank': closeSheet(); core.showView('bank'); break;
        case 'sound': var u = U(); u.sound = u.sound === false; S.keep = true; save(); S.keep = false; a.setAttribute('data-on', u.sound === false ? '0' : '1'); if (u.sound) { ensureAudio(); chime(true); } break;
        case 'class-pick': openClassSheet(); break;
        case 'class-set': var uc = U(); uc.classPick = uc.classPick || {}; uc.classPick[carKey()] = a.getAttribute('data-k'); save(); closeSheet(); S.notice = ''; render(); break;
        case 'car-refresh': S.photoAsk = true; W().requestVehicle(); break;
        case 'garage': var g = U().garage[+a.getAttribute('data-i')]; if (g) { var uu = U(); uu.car = { name: g.name, preview: g.preview, cls: g.cls, model: g.model }; save(); render(); } break;
        case 'places': PS.err = ''; PS.list = []; loadPlaces(); render(); break;
        case 'set-marker': toast(t('ubMarkerHint')); core.showView('maps'); break;
        case 'place-marker': PS.sel = { id: 100, x: PS.marker.x, y: PS.marker.y, dist: PS.marker.dist }; PS.stage = 'plan'; render(); break;
        case 'place': PS.sel = PS.list[+a.getAttribute('data-i')]; PS.stage = 'plan'; render(); break;
        case 'plan-back': PS.stage = 'home'; render(); break;
        case 'cls': PS.cls = a.getAttribute('data-k'); renderPlan(); break;
        case 'wish': PS.wish = a.getAttribute('data-w'); renderPlan(); break;
        case 'tp': PS.tp = !(PS.tp !== false); a.setAttribute('data-on', PS.tp === false ? '0' : '1'); break;
        case 'order': startOrder(); break;
        case 'pay-card': openPayCardSheet(); break;
        case 'pay-set': PS.cardId = a.getAttribute('data-id'); closeSheet(); renderPlan(); break;
        case 'pcancel-now': clearTimeout(PS.searchTm); PS.stage = 'home'; PS.ride = null; B().passenger('cancel'); W().restoreFines(); render(); break;
        case 'pcancel-ask': openCancelSheet(true); break;
        case 'pcancel-go':
          closeSheet();
          if (PS.stage === 'ride' && BK() && BK().isRegistered()) BK().debit(P().fromUsd(TARIFF.minFare), 'uber', ru() ? 'Отмена поездки Uber' : 'Uber ride cancelled', true, (PS.ride && PS.ride.cardId) || 'main');
          B().passenger('cancel'); break;
        case 'rate': PS.stars = +a.getAttribute('data-n'); renderPassDone(); break;
        case 'tip': PS.tip = +a.getAttribute('data-p'); renderPassDone(); break;
        case 'pass-done': passDone(); break;
        case 'pass-reset': PS.stage = 'home'; PS.err = ''; PS.list = []; render(); break;
      }
    });
  }

  // the profile was wiped: everything about the job goes with it
  function hardReset() {
    stopTimer();
    try { if (B()) { B().ride('reset'); B().passenger('reset'); W().restoreFines(); } } catch (e) {}
    S.phase = 'offline'; S.online = false; S.offer = null; S.order = null; S.tick = null; S.summary = null; S.tab = 'drive'; S.notice = ''; S.reqPending = false; S.sheet = false; S.mode = null; S.car = null;
    PS = newPS(); stopMarkerPoll();
    closeSheet();
  }

  function mount(c) {
    core = c;
    core.addI18n(I18N);
    view = core.addView('uber', html(), 'open-uber');
    if (!view) return;
    wire();
    core.translate(view);
    S.surge = Math.round(rnd(1, 1.5) * 10) / 10; S.surgeAt = now();
    W().subscribe(function (d) { if (d.type === 'veh') onVeh(d); });
    P().onReset(hardReset);
    P().onChange(function () { if (core.currentView() === 'uber') render(); });
    ud().onChange(function (key) {
      if (key === 'loaded') { var u0 = ud().get('uber', null); if (u0 && u0.mode && !S.mode) { S.mode = u0.mode; S.tab = u0.mode === 'driver' ? 'drive' : 'ride'; } }
      if ((key === 'uber' || key === 'tax' || key === '*' || key === 'loaded') && core.currentView() === 'uber' && S.phase !== 'offer' && !active() && !S.sheet && !passActive() && PS.stage !== 'plan' && PS.stage !== 'done') { S.keep = true; render(); S.keep = false; }
    });
  }

  window.BeamPhone.uber = { onRide: onRide, onCrash: onCrash };
  window.BeamPhone.passenger = window.BeamPhone.passenger || {};
  window.BeamPhone.passenger.onEvent = onPassenger;

  (window.BeamPhone.apps = window.BeamPhone.apps || []).push({
    mount: mount,
    onCrash: onCrash,
    onShow: function (name, prev) {
      if (prev === 'uber' && name !== 'uber') { unmountMini(); stopMarkerPoll(); }
      if (name === 'uber' && view) {
        if (mode() === 'passenger') startMarkerPoll();
        var u = ud().get('uber', null);
        if (u && u.mode && !S.mode) { S.mode = u.mode; S.tab = u.mode === 'driver' ? 'drive' : 'ride'; }
        if (mode() === 'driver') W().requestVehicle();
        if (S.notice && now() - S.noticeAt > 60000) S.notice = '';
        render();
      }
    }
  });
})();
