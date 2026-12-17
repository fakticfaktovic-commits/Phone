# Технический отчёт — ветка taxi-career-tele

Дата: 2026-12-17  
Репозиторий: `fakticfaktovic-commits/Phone`  
Рабочая ветка: `taxi-career-tele`

## Базовая точка
Ветка создана от `main`, базовый SHA на момент создания:
`b86b7acf26f3924d0966217cc3bfdd2d6c902c6f`

На момент последней зафиксированной сводки в ветке было 8 коммитов поверх main:
1. `c870607f5d444a446a79c8067f12e14882b08623` — регистрация taxiCareer.js в app.js.
2. `c216bd78d191d402a5d7d36ce5c7b062aff0f94c` — добавлен js/taxiCareer.js.
3. `de1ea2a5383ee93b3ada8d92caa6db5db509a8e9` — загрузка taxiCareerApp.js и taxiCareer.css.
4. `8d736a61048c26d74c7fe9469fc596bdbb32e22f` — иконка и навигация Career в ui.js.
5. `42771fe0d95d42bf09bba40eef823a2576774234` — taxiCareerApp.js.
6. `f6b3022ddb48af25751120826d1b0e41c11ce6a0` — taxiCareer.css.
7. `37b5ffc5e2eadf3ef85695609e15bb608fd0bec2` — локализация иконки.
8. `24a73197e65187f1744603d490915975b887291e` — ключ локализации tcApp.

SHA выше — историческая сводка; перед новыми изменениями всегда проверять актуальный HEAD ветки.

## Изменённые исходники
- `tele/ui/modules/apps/BeamPhone/app.js`
- `tele/ui/modules/apps/BeamPhone/js/taxiCareer.js`
- `tele/ui/modules/apps/BeamPhone/js/taxiCareerApp.js`
- `tele/ui/modules/apps/BeamPhone/js/ui.js`
- `tele/ui/modules/apps/BeamPhone/styles/taxiCareer.css`

## taxiCareer.js
- ES5-style IIFE, экспортирует `window.BeamPhone.taxiCareer`.
- Хранение через `window.BeamPhone.userData`, ключ `taxiCareer`.
- Схема v1: status, XP, level, reputation, ownedVehicles, activeVehicleId, skills, unlockedRegions, stats.
- Методы: get, isStarted, start, addExperience, addReputation, addOwnedVehicle, setActiveVehicle, removeOwnedVehicle, recordTrip, reset, onChange.
- Подписка на сброс профиля через `profile.onReset`.
- Нет интеграции с реальными Uber trip callbacks, банковскими платежами, спавном/деспавном автомобилей или сервисными точками.

## taxiCareerApp.js
- RU/EN интерфейс.
- Экран до старта карьеры с кнопкой «Начать карьеру».
- Dashboard: уровень, XP, репутация, поездки, автопарк, дистанция, навыки.
- Не выдаёт фиктивные деньги/машины.
- Игровой runtime-тест не проведён/не подтверждён.

## Диагностика виджета
- В `beamng.log` архив `BeamPhone_TaxiCareer.zip` обнаружен и смонтирован как `/mods/BeamPhone_TaxiCareer.zip`.
- В логе нет достаточного подтверждения выполнения и регистрации UI-приложения.
- Игра использовала пользовательский каталог `C:\BeamNG_Mods\current\`.
- Ошибка `vehicles/vestayar/comfort.pc` выглядит отдельной проблемой и не доказана как связанная с BeamPhone.
- Старый архив `BeamPhone_EarthNG_Updated.zip` упоминался как отсутствующий/устаревший; новый архив монтировался.
- В ZIP, созданном прежним сборщиком, были замечены entry paths с обратными слешами. Возможная причина, почему VFS монтирует архив, а UI discovery не видит файлы. Гипотеза не подтверждена игрой.

## Исправляющий сборщик
Создан `Build_BeamPhone_FIXED.ps1` (ссылка на файл выдавалась в чате). Он:
- скачивает ветку `taxi-career-tele`;
- извлекает каталог `tele`;
- собирает ZIP через .NET ZipArchive;
- нормализует entry paths в прямые слеши;
- проверяет наличие обязательных UI-файлов и отсутствие лишнего префикса `tele/` и обратных слешей.
Имя выходного архива: `BeamPhone_TaxiCareer_FIXED.zip`.

Команда запуска, ранее переданная пользователю:
```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
& "$env:USERPROFILE\Downloads\Build_BeamPhone_FIXED.ps1"
```
Если файл сохранён на Desktop, путь заменить на Desktop.

## Статус проверки
- [x] Источник ZIP смонтирован игрой (по логу).
- [x] Подготовлена новая сборка с нормализованными путями.
- [ ] Пользователь запустил сборщик и подтвердил успешное создание ZIP.
- [ ] Проверено содержимое созданного ZIP.
- [ ] Исправленный ZIP установлен в фактический mods-каталог.
- [ ] BeamPhone снова отображается в UI Apps/на экране.
- [ ] Проверены CEF/JS ошибки и app discovery при необходимости.

## Следующая техническая задача
Не менять код карьеры до восстановления виджета. Сначала проверить результат сборщика. Если новый архив корректен, но UI-приложение не отображается, сравнить `app.json` и структуру с заведомо работающим UI app, проверить регистрацию в BeamNG UI Apps, очистку/перезагрузку кэша и JS console logs. Не считать проблему решённой до подтверждения пользователя.
