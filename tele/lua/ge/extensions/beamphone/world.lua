-- BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
-- Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
-- BeamPhone :: lua/ge/extensions/beamphone/world.lua  (extension name: beamphone_world)
--
-- What the phone needs to know about the WORLD around the car, on any map:
--   * speed cameras  - placed on the level's own roads (deterministic, so the same map has the same cameras every time);
--                      a car caught above the limit is reported to the phone, which writes the fine
--   * vehicle info   - model, price, body and fuel type of the car the player drives (the taxi class comes from it)
--   * fuel stations / charging stations - found among the level's objects; refuelling writes the new fuel level into the car
-- Everything goes out through guihooks.trigger('beamPhoneWorld', { type = ... }); everything the UI sends is a number.
-- Each game call is wrapped in pcall: a call that does not exist in some game version must never break the phone.

local M = {}

local clock = 0
local lastCarId = nil
local ignoreResetUntil = 0
local repairJob = nil
local damagePoll = 0
local damageCache = { vehicleId = nil, parts = 0, energy = 0 }

local function emit(t) pcall(function() guihooks.trigger('beamPhoneWorld', t) end) end
local function num(v, d) v = tonumber(v); if v == nil or v ~= v then return d end return v end

local function isWalker(v)
  local j = nil
  pcall(function() j = v.jbeam end)
  if j == nil then pcall(function() j = v:getJBeamFilename() end) end
  return j == 'unicycle'
end

local function playerVeh()
  local ok, v = pcall(function() return be:getPlayerVehicle(0) end)
  if ok then return v end
  return nil
end

-- the car the player is in, or the last car they were in while walking
local function carVeh()
  -- Keep this accessor side-effect free: it is called by UI requests outside
  -- onUpdate, where dtReal is not in scope and may be nil.
  local v = playerVeh()
  if v and not isWalker(v) then pcall(function() lastCarId = v:getID() end); return v, false end
  if lastCarId then
    local ok, cv = pcall(function() return be:getObjectByID(lastCarId) end)
    if ok and cv then return cv, true end
  end
  return nil, true
end

local function routeRemaining()
  local ok, v = pcall(function()
    local p = core_groundMarkers and core_groundMarkers.routePlanner and core_groundMarkers.routePlanner.path
    if type(p) == 'table' and #p > 1 and type(p[1].distToTarget) == 'number' then return p[1].distToTarget end
    return nil
  end)
  return ok and v or nil
end

-- ------------------------------------------------------------------ speed cameras
local cams = nil            -- { list = { {x,y,z,limit,id} }, grid = { ["gx:gy"] = { cam, ... } } }
local camCool = {}
local finesOn = true
local camAcc = 0
local drawFails = 0
local camDraw = true
M.setCamDraw = function(on) camDraw = (num(on, 1) ~= 0) end

local function hashStr(s)
  local h = 5381
  s = tostring(s)
  for i = 1, #s do h = (h * 33 + s:byte(i)) % 2147483647 end
  return h
end

local function buildCams()
  local c = { list = {}, grid = {} }
  pcall(function()
    local md = map.getMap()
    local nodes = md and md.nodes
    if not nodes then return end
    local best = {}
    for id, nd in pairs(nodes) do
      local r = nd.radius or 0
      if r >= 3.0 and nd.pos then
        local key = math.floor(nd.pos.x / 450) .. ':' .. math.floor(nd.pos.y / 450)
        local h = hashStr(id)
        local b = best[key]
        if not b or h < b.h then best[key] = { h = h, id = id, nd = nd } end
      end
    end
    local n = 0
    for _, b in pairs(best) do
      if b.h % 100 < 38 and n < 90 then
        local nd = b.nd
        local limit = 0
        if type(nd.speedLimit) == 'number' and nd.speedLimit > 0 then limit = math.floor(nd.speedLimit * 3.6 / 10 + 0.5) * 10 end
        if limit < 30 then
          local r = nd.radius or 3
          limit = (r >= 5) and 90 or ((r >= 3.8) and 70 or 50)
        end
        if limit > 110 then limit = 110 end
        -- the sign stands at the edge of the road (the check itself uses the road's centre line)
        local sx, sy = nd.pos.x, nd.pos.y
        pcall(function()
          for nb in pairs(nd.links or {}) do
            local o = nodes[nb]
            if o and o.pos then
              local dx, dy = o.pos.x - nd.pos.x, o.pos.y - nd.pos.y
              local l = math.sqrt(dx * dx + dy * dy)
              if l > 0.01 then
                dx, dy = dx / l, dy / l
                local off = math.max(1.0, math.min((nd.radius or 3) - 0.5, 5))
                sx, sy = nd.pos.x + dy * off, nd.pos.y - dx * off
              end
              break
            end
          end
        end)
        local cam = { x = nd.pos.x, y = nd.pos.y, z = nd.pos.z, sx = sx, sy = sy, limit = limit, id = hashStr(b.id) }
        n = n + 1
        c.list[n] = cam
        local gk = math.floor(cam.x / 100) .. ':' .. math.floor(cam.y / 100)
        c.grid[gk] = c.grid[gk] or {}
        table.insert(c.grid[gk], cam)
      end
    end
  end)
  return c
end

M.setFines = function(on) finesOn = (num(on, 1) ~= 0) end

local function camStep(me)
  if not cams then cams = buildCams() end
  local gx, gy = math.floor(me.x / 100), math.floor(me.y / 100)
  for ax = gx - 1, gx + 1 do
    for ay = gy - 1, gy + 1 do
      local cell = cams.grid[ax .. ':' .. ay]
      if cell then
        for _, cam in ipairs(cell) do
          local dx, dy = cam.x - me.x, cam.y - me.y
          local d = math.sqrt(dx * dx + dy * dy)
          if d < 20 and finesOn and (camCool[cam.id] or -1000) < clock - 120 then
            if me.kmh > cam.limit + 20 then
              camCool[cam.id] = clock
              emit({ type = 'fine', kind = 'speed', speed = math.floor(me.kmh + 0.5), limit = cam.limit, x = cam.x, y = cam.y, cam = cam.id })
            end
          end
        end
      end
    end
  end
end

local function drawCams(me)
  if not camDraw or not cams or drawFails > 20 or not debugDrawer then return end
  local ok = pcall(function()
    local gx, gy = math.floor(me.x / 100), math.floor(me.y / 100)
    for ax = gx - 2, gx + 2 do
      for ay = gy - 2, gy + 2 do
        local cell = cams.grid[ax .. ':' .. ay]
        if cell then
          for _, cam in ipairs(cell) do
            local dx, dy = cam.x - me.x, cam.y - me.y
            local d = math.sqrt(dx * dx + dy * dy)
            if d < 80 then
              local p = vec3(cam.sx, cam.sy, cam.z + 3.2)
              debugDrawer:drawLine(vec3(cam.sx, cam.sy, cam.z), p, ColorF(0.55, 0.55, 0.58, 0.8))
              -- a small speed-limit sign on a post: the limit in dark red on white
              debugDrawer:drawTextAdvanced(p, tostring(cam.limit), ColorF(0.75, 0.05, 0.05, 1), true, false, ColorI(245, 245, 245, 190))
            end
          end
        end
      end
    end
  end)
  if not ok then drawFails = drawFails + 1 end
end

-- ------------------------------------------------------------------ vehicle info (for the taxi class and the profile photo)
local function lc(s) return tostring(s or ''):lower() end

M.vehicleInfo = function()
  local v = carVeh()
  if not v then emit({ type = 'veh', ok = false }); return end
  local out = { type = 'veh', ok = true }
  local jb, cfgKey = nil, nil
  pcall(function() jb = v.jbeam end)
  pcall(function()
    local pc = v.partConfig
    if type(pc) == 'string' then cfgKey = pc:match('([^/\\]+)%.pc$') end
  end)
  out.model = jb or ''
  out.config = cfgKey or ''
  local info
  pcall(function() info = core_vehicles.getModel(jb) end)
  if type(info) == 'table' then
    local mdl = info.model or info
    local cfg = (info.configs and cfgKey) and info.configs[cfgKey] or nil
    local function g(k) return (cfg and cfg[k]) or (mdl and mdl[k]) end
    out.brand = g('Brand') or ''
    out.name = g('Name') or jb or ''
    out.value = num(g('Value'), 0)
    out.body = g('Body Style') or ''
    out.vtype = g('Type') or ''
    out.fuel = g('Fuel Type') or ''
    out.power = num(g('Power'), 0)
    out.weight = num(g('Weight'), 0)
    out.preview = (cfg and cfg.preview) or (mdl and mdl.preview) or ''
    if out.value == 0 and type(info.configs) == 'table' then
      -- no price for this exact config: use the cheapest of the model
      local lowest = nil
      for _, c in pairs(info.configs) do
        local val = num(c and c.Value, 0)
        if val > 0 and (not lowest or val < lowest) then lowest = val end
      end
      out.value = lowest or 0
    end
  else
    out.name = jb or ''
    out.unknown = true
  end
  emit(out)
end

-- ------------------------------------------------------------------ taxi career vehicle catalog / real spawn
-- The UI sends only a numeric catalog index. Model IDs are fixed here and checked against
-- the game's own vehicle database before they can be spawned.
local CAREER_CATALOG = {
  -- Imported modded vehicles detected in the user's installed BeamNG library.
  -- Prices are RUB. 1,020 RUB is the intentionally wrecked project-car offer.
  { id = 100, model = 'vaz2107', name = 'ВАЗ-2107 «Проект / под восстановление»', priceRub = 1020, unlockLevel = 1, condition = 5, category = 'Дешёвые' },
  { id = 101, model = 'pyatnar', config = 'vehicles/pyatnar/Razbita.pc', name = 'ВАЗ-2115 «Разбитая»', priceRub = 1020, unlockLevel = 1, condition = 5, category = 'Дешёвые' },
  { id = 130, model = 'VAZ2109', name = 'ВАЗ-2109', priceRub = 125000, unlockLevel = 2, condition = 72, category = 'Российские' },
  { id = 102, model = 'vestayar', name = 'Lada Vesta', priceRub = 720000, unlockLevel = 3, condition = 82, category = 'Российские' },
  { id = 103, model = 'solaaris', name = 'Hyundai Solaris', priceRub = 650000, unlockLevel = 3, condition = 80, category = 'Российские' },
  { id = 104, model = 'w211mb', name = 'Mercedes-Benz E-Class W211', priceRub = 390000, unlockLevel = 4, condition = 72, category = 'Иномарки' },
  { id = 105, model = 'G20_Domestic', name = 'BMW 3-Series G20', priceRub = 2350000, unlockLevel = 16, condition = 92, category = 'Премиум' },
  { id = 106, model = 'audib9', name = 'Audi A5 / S5 B9', priceRub = 1850000, unlockLevel = 17, condition = 88, category = 'Премиум' },
  { id = 107, model = 'arq_rs3', name = 'Audi RS3 Sedan', priceRub = 2950000, unlockLevel = 19, condition = 91, category = 'Премиум' },
  { id = 108, model = 'rs5menu', name = 'Audi RS5', priceRub = 2450000, unlockLevel = 18, condition = 86, category = 'Премиум' },
  { id = 109, model = 'rs6c8law', name = 'Audi RS6 Avant', priceRub = 5900000, unlockLevel = 21, condition = 95, category = 'Премиум' },
  { id = 110, model = 'fusion17', name = 'Ford Fusion 2017', priceRub = 950000, unlockLevel = 5, condition = 84, category = 'Иномарки' },
  { id = 111, model = 's550', name = 'Ford Mustang Shelby GT500', priceRub = 5600000, unlockLevel = 1, condition = 94, category = 'Премиум' },
  { id = 112, model = 'infcamarov3', name = 'Chevrolet Camaro', priceRub = 3100000, unlockLevel = 20, condition = 90, category = 'Премиум' },
  { id = 113, model = 'sw221', name = 'Mercedes-Benz S-Class W221', priceRub = 1250000, unlockLevel = 9, condition = 75, category = 'Премиум' },
  { id = 114, model = 'Mercedes Benz W223 2022 TwiXeR', name = 'Mercedes-Benz S-Class W223', priceRub = 7800000, unlockLevel = 24, condition = 96, category = 'Премиум' },
  { id = 115, model = 'beammods_992', name = 'Porsche 911 (992)', priceRub = 8900000, unlockLevel = 25, condition = 96, category = 'Премиум' },
  { id = 116, model = 'VWG8', name = 'Volkswagen Golf VIII', priceRub = 1750000, unlockLevel = 7, condition = 89, category = 'Иномарки' },
  { id = 117, model = 'volvos90', name = 'Volvo S90', priceRub = 2200000, unlockLevel = 8, condition = 88, category = 'Иномарки' },
  { id = 118, model = 'bsm_cayenne', name = 'Porsche Cayenne Turbo Electric', priceRub = 9600000, unlockLevel = 1, condition = 97, category = 'Премиум' },
  { id = 119, model = 'bsm_lc250', name = 'Toyota Land Cruiser 250', priceRub = 7200000, unlockLevel = 1, condition = 96, category = 'Внедорожники' },
  { id = 120, model = 'GMCFN', name = 'GMC Sierra 2500 HD', priceRub = 4600000, unlockLevel = 10, condition = 88, category = 'Пикапы' },
  { id = 121, model = '1977_f250', name = 'Ford F-250', priceRub = 2100000, unlockLevel = 6, condition = 76, category = 'Пикапы' },
  { id = 122, model = '2021gmcsierra', name = 'GMC Sierra', priceRub = 3900000, unlockLevel = 11, condition = 89, category = 'Пикапы' },
  { id = 123, model = 'yuko23_spd', name = 'GMC Yukon', priceRub = 4800000, unlockLevel = 14, condition = 92, category = 'Внедорожники' },
  { id = 124, model = 'gelik63', name = 'Mercedes-AMG G 63', priceRub = 8500000, unlockLevel = 22, condition = 94, category = 'Внедорожники' },
  { id = 125, model = 'EscaladeMon', name = 'Cadillac Escalade', priceRub = 5100000, unlockLevel = 15, condition = 90, category = 'Внедорожники' },
  { id = 126, model = 'PGP_tahoe', name = 'Chevrolet Tahoe GMT400', priceRub = 950000, unlockLevel = 5, condition = 65, category = 'Внедорожники' },
  { id = 127, model = 'inframtow', name = 'Ram 3500 Flatbed', priceRub = 3200000, unlockLevel = 12, condition = 84, category = 'Пикапы' },
  { id = 128, model = 'topkick_tonymodz', name = 'GMC TopKick / Kodiak', priceRub = 2800000, unlockLevel = 13, condition = 82, category = 'Грузовые' },
  -- Stock vehicles retained only as a fallback if no modded vehicle is installed.
  { id = 1, model = 'covet', name = 'Ibishu Covet', priceRub = 95000, unlockLevel = 1, condition = 80, category = 'Штатные' },
  { id = 2, model = 'pessima', name = 'Ibishu Pessima', priceRub = 180000, unlockLevel = 2, condition = 82, category = 'Штатные' },
  { id = 3, model = 'sunburst', name = 'Hirochi Sunburst', priceRub = 520000, unlockLevel = 3, condition = 88, category = 'Штатные' },
  { id = 4, model = 'pickup', name = 'Gavril D-Series', priceRub = 650000, unlockLevel = 4, condition = 85, category = 'Штатные' },
  { id = 5, model = 'roamer', name = 'Gavril Roamer', priceRub = 480000, unlockLevel = 4, condition = 80, category = 'Штатные' },
  { id = 6, model = 'etk800', name = 'ETK 800-Series', priceRub = 780000, unlockLevel = 5, condition = 90, category = 'Штатные' }
}

local function careerEntry(id)
  id = num(id, -1)
  for _, item in ipairs(CAREER_CATALOG) do
    if item.id == id then
      local exists = false
      pcall(function() exists = type(core_vehicles.getModel(item.model)) == 'table' end)
      if exists then return item end
      return nil
    end
  end
  return nil
end

M.careerCatalog = function()
  local list = {}
  for _, item in ipairs(CAREER_CATALOG) do
    if careerEntry(item.id) then
      list[#list + 1] = { id = item.id, model = item.model, name = item.name, config = item.config, priceRub = item.priceRub, price = item.priceRub, unlockLevel = item.unlockLevel or 1, condition = item.condition, category = item.category }
    end
  end
  emit({ type = 'careerCatalog', list = list })
end

M.careerSpawn = function(id, playerLevel, spawnMode)
  local item = careerEntry(id)
  if not item then emit({ type = 'careerSpawn', ok = false, id = num(id, -1), reason = 'unavailable' }); return end
  playerLevel = num(playerLevel, 1)
  if playerLevel < (item.unlockLevel or 1) then emit({ type = 'careerSpawn', ok = false, id = item.id, reason = 'level_locked', requiredLevel = item.unlockLevel or 1 }); return end

  local options = item.config and item.config ~= '' and { config = item.config } or {}
  local veh = nil
  local ok, err = pcall(function()
    if num(spawnMode, 0) == 1 then
      -- "Nearby" must create a second vehicle and leave the current one alone.
      veh = core_vehicles.spawnNewVehicle(item.model, options)
    else
      -- "Replace current" must use BeamNG's replacement API, not spawn+enter.
      -- Passing the current object explicitly prevents the new vehicle from
      -- being placed beside the old one.
      local current = playerVeh()
      if not core_vehicles or not core_vehicles.replaceVehicle then error('replace_api_unavailable') end
      if current and not isWalker(current) then
        -- The standard two-argument form is BeamNG's normal "replace player vehicle" path.
        veh = core_vehicles.replaceVehicle(item.model, options)
      else
        -- When on foot, explicitly target the last car instead of the walking vehicle.
        local lastTarget = nil
        if lastCarId then pcall(function() lastTarget = be:getObjectByID(lastCarId) end) end
        if lastTarget and not isWalker(lastTarget) then
          veh = core_vehicles.replaceVehicle(item.model, options, lastTarget)
        else
          error('no_vehicle_to_replace')
        end
      end
    end
  end)
  if not ok or not veh then
    log('E', 'beamphone', 'careerSpawn failed: ' .. tostring(err or 'no_vehicle_returned'))
    emit({ type = 'careerSpawn', ok = false, id = item.id, reason = num(spawnMode, 0) == 1 and 'spawn_failed' or 'replace_failed' })
    return
  end

  local vid = nil
  if type(veh) == 'number' then
    vid = veh
    pcall(function() veh = be:getObjectByID(vid) end)
  else
    pcall(function() vid = veh:getID() end)
  end
  if vid then lastCarId = vid end
  emit({ type = 'careerSpawn', ok = true, id = item.id, model = item.model, vehicleId = vid, spawnMode = num(spawnMode, 0) })
end


-- ------------------------------------------------------------------ dealership: every model installed in the user's BeamNG library
local DEALERSHIP_CATALOG = nil
local function dealershipName(model, key)
  return tostring(model.Name or model.name or model.Brand and (model.Brand .. ' ' .. key) or key)
end

M.dealershipCatalog = function()
  local ok, data = pcall(function() return core_vehicles.getModelList(true) end)
  local models = ok and data and data.models or {}
  local list, cache = {}, {}
  for _, row in ipairs(models) do
    local key = tostring(row.key or row.model_key or '')
    if key ~= '' and #list < 600 then
      local got, info = pcall(function() return core_vehicles.getModel(key) end)
      if got and type(info) == 'table' then
        local model = info.model or info
        local configs = info.configs or {}
        local cfgList = {}
        local bestValue = num(model.Value or model.value, 0)
        for cfgKey, cfg in pairs(configs) do
          if type(cfg) == 'table' and #cfgList < 40 then
            local value = num(cfg.Value or cfg.value, 0)
            if value > 0 and (bestValue <= 0 or value < bestValue) then bestValue = value end
            cfgList[#cfgList + 1] = { key = tostring(cfgKey), name = tostring(cfg.Name or cfg.name or cfgKey), value = value, preview = tostring(cfg.preview or cfg.Preview or '') }
          end
        end
        table.sort(cfgList, function(a,b) return a.name < b.name end)
        local name = tostring(row.Name or row.name or model.Name or model.name or key)
        local brand = tostring(row.Brand or row.brand or model.Brand or model.brand or '')
        local kind = tostring(row.Type or row.type or model.Type or model.type or '')
        local body = tostring(row.BodyStyle or row.bodyStyle or model.BodyStyle or model.bodyStyle or '')
        local preview = tostring(row.preview or row.Preview or model.preview or model.Preview or '')
        if preview == '' then preview = '/vehicles/' .. key .. '/' .. key .. '.jpg' end
        local priceRub = bestValue > 0 and math.floor(bestValue * 90) or 250000
        local id = #list + 1
        local entry = { id = id, model = key, name = name, brand = brand, type = kind, bodyStyle = body, preview = preview, priceRub = math.max(50000, priceRub), configs = cfgList }
        list[#list + 1] = entry
        cache[id] = { model = key, configs = cfgList }
      end
    end
  end
  DEALERSHIP_CATALOG = cache
  emit({ type = 'dealershipCatalog', list = list, total = #list })
end

M.dealershipSpawn = function(id, configIndex, mode)
  local item = DEALERSHIP_CATALOG and DEALERSHIP_CATALOG[num(id, -1)]
  if not item then emit({ type = 'dealershipSpawn', ok = false, id = num(id, -1), reason = 'catalog_expired' }); return end
  local options = {}
  local cfg = item.configs[num(configIndex, 0)]
  if cfg and cfg.key and cfg.key ~= '' then options.config = cfg.key end
  local ok, veh = pcall(function()
    if num(mode, 0) == 1 then
      return core_vehicles.spawnNewVehicle(item.model, options)
    end
    local current = playerVeh()
    if current and not isWalker(current) then
      return core_vehicles.replaceVehicle(item.model, options)
    end
    error('no_vehicle_to_replace')
  end)
  if not ok or not veh then
    log('E', 'beamphone', 'dealershipSpawn failed: ' .. tostring(veh or 'spawn_failed'))
    emit({ type = 'dealershipSpawn', ok = false, id = num(id, -1), reason = 'spawn_failed' })
    return
  end
  local vid = nil
  if type(veh) == 'number' then vid = veh else pcall(function() vid = veh:getID() end) end
  if vid then lastCarId = vid end
  emit({ type = 'dealershipSpawn', ok = true, id = num(id, -1), vehicleId = vid, model = item.model, config = cfg and cfg.key or '' })
end

-- ------------------------------------------------------------------ stations (gas + charging)
-- Found among the level's static objects: a pump / charger shape or an object named like one. Every provider is optional.
local GAS_WORDS = { 'gas_station', 'gasstation', 'gas_pump', 'gaspump', 'fuel_pump', 'fuelpump', 'fuel_station', 'fuelstation', 'petrol', 'gasoline', 'gas_canopy', 'pump_island' }
local EV_WORDS = { 'charger', 'charging', 'ev_station', 'evstation', 'supercharger', 'evcharg' }

local scan = nil            -- { names, i, gas = {}, ev = {}, done = false }
local stations = nil        -- { gas = { {id,x,y,z} }, ev = { ... } }

local function hasWord(s, words)
  for _, w in ipairs(words) do if s:find(w, 1, true) then return true end end
  return false
end

local function cluster(points)
  local out = {}
  for _, p in ipairs(points) do
    local joined = false
    for _, c in ipairs(out) do
      local dx, dy = c.x - p.x, c.y - p.y
      if dx * dx + dy * dy < 70 * 70 then
        c.sx = c.sx + p.x; c.sy = c.sy + p.y; c.sz = c.sz + p.z; c.n = c.n + 1
        c.x = c.sx / c.n; c.y = c.sy / c.n; c.z = c.sz / c.n
        joined = true; break
      end
    end
    if not joined then out[#out + 1] = { x = p.x, y = p.y, z = p.z, name = p.name, sx = p.x, sy = p.y, sz = p.z, n = 1 } end
  end
  for i, c in ipairs(out) do c.id = i end
  return out
end

local function startScan()
  scan = { names = {}, i = 1, gas = {}, ev = {}, repair = {}, done = false }
  pcall(function() scan.names = scenetree.findClassObjects('TSStatic') or {} end)
  -- Current-level facilities are exposed by the extension API as one
  -- level record (with gasStations / garages arrays), not getFacilitiesByType.
  pcall(function()
    local ff = extensions and extensions.freeroam_facilities
    local levelId = getCurrentLevelIdentifier and getCurrentLevelIdentifier()
    local facilities = (ff and ff.getFacilities and levelId) and ff.getFacilities(levelId) or nil
    if type(facilities) == 'table' then
      local function addFacility(list, target, label)
        for _, f in pairs(list or {}) do
          local p = f.pos or f.center or f.position
          if not p and type(f.doors) == 'table' and f.doors[1] then p = f.doors[1].pos or f.doors[1] end
          if p and p.x and p.y then
            target[#target + 1] = { x = p.x, y = p.y, z = p.z or 0, name = tostring(f.name or label) }
          end
        end
      end
      addFacility(facilities.gasStations, scan.gas, 'АЗС')
      addFacility(facilities.garages, scan.repair, 'Городской гараж')
    end
  end)
end

local function scanStep()
  if not scan or scan.done then return end
  local last = math.min(#scan.names, scan.i + 500)
  while scan.i <= last do
    local nm = scan.names[scan.i]
    scan.i = scan.i + 1
    pcall(function()
      local o = scenetree.findObject(nm)
      if not o then return end
      local shape = ''
      pcall(function() shape = lc(o.shapeName) end)
      local name = lc(nm)
      local str = shape .. ' ' .. name
      local isGas = hasWord(str, GAS_WORDS)
      local isEv = (not isGas) and hasWord(str, EV_WORDS)
      local isRepair = hasWord(str, { 'repair', 'workshop', 'mechanic', 'garage', 'service' })
      if isGas or isEv or isRepair then
        local p = o:getPosition()
        local rec = { x = p.x, y = p.y, z = p.z, name = tostring(nm) }
        if isGas then scan.gas[#scan.gas + 1] = rec elseif isEv then scan.ev[#scan.ev + 1] = rec elseif isRepair then scan.repair[#scan.repair + 1] = rec end
      end
    end)
  end
  if scan.i > #scan.names then
    scan.done = true
    stations = { gas = cluster(scan.gas), ev = cluster(scan.ev), repair = cluster(scan.repair) }
    if #stations.repair == 0 then stations.repair = cluster(scan.gas) end
    -- Last-resort city service points: road-network nodes are available on
    -- most freeroam maps even when the map has no named garage/fuel props.
    -- Pick spaced road nodes so the tow UI never ends up with an empty list.
    if #stations.repair == 0 then
      pcall(function()
        local md = map and map.getMap and map.getMap()
        local nodes = md and md.nodes
        local chosen = {}
        if type(nodes) == 'table' then
          for _, nd in pairs(nodes) do
            local p = nd and nd.pos
            if p and p.x and p.y then
              local far = true
              for _, q in ipairs(chosen) do
                local dx, dy = q.x - p.x, q.y - p.y
                if dx * dx + dy * dy < 500 * 500 then far = false; break end
              end
              if far then
                chosen[#chosen + 1] = { x = p.x, y = p.y, z = p.z or 0, name = 'Выездная ремонтная база' }
                if #chosen >= 12 then break end
              end
            end
          end
        end
        stations.repair = cluster(chosen)
      end)
    end
    -- Guaranteed mobile mechanic fallback. Some modded maps have no road
    -- graph and no facility/TSStatic markers; in that case service the last
    -- driven vehicle where it currently is rather than returning an empty UI.
    if #stations.repair == 0 then
      local v = carVeh()
      if v then
        pcall(function()
          local p = v:getPosition()
          if p and p.x and p.y then
            stations.repair = { { id = 1, x = p.x, y = p.y, z = p.z or 0, name = 'Выездной механик — на месте' } }
          end
        end)
      end
    end
    emit({ type = 'scanned', gas = #stations.gas, ev = #stations.ev, repair = #stations.repair })
    if M.repairScan then M.repairScan() end
  end
end

local sel = nil             -- the station the route leads to: { kind, x, y, z }
local selAcc = 0

local function nearestList(kind, vehicle)
  local me = vehicle or playerVeh()
  if not me or not stations then return {} end
  local p = me:getPosition()
  local list = stations[kind == 2 and 'ev' or (kind == 3 and 'repair' or 'gas')] or {}
  local out = {}
  for _, c in ipairs(list) do
    local dx, dy = c.x - p.x, c.y - p.y
    out[#out + 1] = { id = c.id, x = c.x, y = c.y, z = c.z, name = c.name, d = math.sqrt(dx * dx + dy * dy) }
  end
  table.sort(out, function(a, b) return a.d < b.d end)
  return out
end

-- kind: 1 = fuel, 2 = charging. Answers with the closest few; "at" is true when the car stands at a station.
M.fuelScan = function(kind)
  kind = num(kind, 1)
  if not scan then startScan() end
  if not scan.done then emit({ type = 'stations', kind = kind, scanning = true, list = {} }); return end
  local l = nearestList(kind)
  local top = {}
  for i = 1, math.min(3, #l) do top[i] = l[i] end
  emit({ type = 'stations', kind = kind, scanning = false, total = #l, at = (l[1] and l[1].d <= 32) or false, list = top })
end

M.repairScan = function()
  if not scan then startScan() end
  if not scan.done then emit({ type = 'repairPoints', scanning = true, list = {} }); return end
  local current = carVeh()
  local list = nearestList(3, current)
  local top = {}
  for i = 1, math.min(5, #list) do
    top[i] = { id = list[i].id, x = list[i].x, y = list[i].y, z = list[i].z, d = list[i].d, name = list[i].name or ('Мастерская #' .. tostring(list[i].id)), fallback = (#stations.repair == #stations.gas and #scan.repair == 0) }
  end
  local currentId = nil; if current then pcall(function() currentId = current:getID() end) end
  emit({ type = 'repairPoints', scanning = false, list = top, damageParts = (damageCache.vehicleId == currentId and damageCache.parts or 0), damageEnergy = (damageCache.vehicleId == currentId and damageCache.energy or 0) })
end

M.towRepair = function(pointId, waitSeconds)
  -- carVeh() also resolves the last driven vehicle when the player is on foot.
  local v = carVeh()
  if not v or isWalker(v) then emit({ type = 'repairTowStarted', ok = false, reason = 'no_vehicle' }); return end
  local list = nearestList(3, v)
  local point = nil
  for _, p in ipairs(list) do if p.id == num(pointId, -1) then point = p; break end end
  if not point then emit({ type = 'repairTowStarted', ok = false, reason = 'point_unavailable' }); return end
  -- setPosition(vec3) is the stable GE vehicle-object signature. The old
  -- setPositionRotation(vec3, quat) call passed the wrong argument shape and
  -- silently failed on current BeamNG builds.
  local moved = pcall(function()
    v:setPosition(vec3(point.x, point.y, point.z + 1.5))
    pcall(function() v:setVelocity(vec3(0, 0, 0)) end)
  end)
  if not moved then emit({ type = 'repairTowStarted', ok = false, reason = 'tow_failed' }); return end
  local vid = nil; pcall(function() vid = v:getID() end)
  repairJob = { vehicleId = vid, remaining = math.max(10, math.min(90, num(waitSeconds, 25))) }
  emit({ type = 'repairTowStarted', ok = true, waitSeconds = repairJob.remaining, distance = point.d, pointId = point.id })
end

M.fuelRoute = function(kind, id)
  kind = num(kind, 1); id = num(id, -1)
  local l = nearestList(kind)
  for _, c in ipairs(l) do
    if c.id == id then
      sel = { kind = kind, x = c.x, y = c.y, z = c.z }
      pcall(function()
        if core_groundMarkers and core_groundMarkers.setPath then core_groundMarkers.setPath(vec3(c.x, c.y, c.z))
        elseif core_groundMarkers and core_groundMarkers.setFocus then core_groundMarkers.setFocus(vec3(c.x, c.y, c.z)) end
      end)
      emit({ type = 'routed', ok = true })
      return
    end
  end
  emit({ type = 'routed', ok = false })
end

M.fuelClear = function()
  sel = nil
  pcall(function()
    if core_groundMarkers and core_groundMarkers.setPath then core_groundMarkers.setPath(nil)
    elseif core_groundMarkers and core_groundMarkers.setFocus then core_groundMarkers.setFocus(nil) end
  end)
end

-- ------------------------------------------------------------------ the car's tank / battery
-- Asked inside the vehicle (the energy storages live there); the answer comes back to onVehFuel as a JSON string.
M.fuelInfo = function()
  local v = playerVeh()
  if not v or isWalker(v) then emit({ type = 'finfo', ok = false }); return end
  pcall(function()
    v:queueLuaCommand([==[
      local out = { tanks = {}, el = {} }
      pcall(function()
        local ev = electrics and electrics.values or {}
        -- the numbers the car's own fuel gauge uses: the most reliable source of the current level
        out.el = { fuel = ev.fuel, vol = ev.fuelVolume, cap = ev.fuelCapacity }
      end)
      local dbg = {}
      pcall(function()
        local st = energyStorage and energyStorage.getStorages and energyStorage.getStorages() or {}
        for name, s in pairs(st) do
          local e = { name = tostring(name), kind = tostring(s.energyType or s.type or '?') }
          -- the physical state: stored energy over capacity; the other fields are only a fallback
          local raw = nil
          if s.storedEnergy and s.energyCapacity and s.energyCapacity > 0 then raw = s.storedEnergy / s.energyCapacity end
          local alt = s.remainingRatio
          if alt == nil and s.remainingVolume and s.capacity and s.capacity > 0 then alt = s.remainingVolume / s.capacity end
          e.raw = raw or -1
          e.alt = alt or -1
          e.ratio = raw or alt or -1
          e.cap = tonumber(s.capacity) or -1
          e.capJ = tonumber(s.energyCapacity) or tonumber(s.maxEnergy) or -1
          out.tanks[#out.tanks + 1] = e
          local n = 0
          local parts = { e.name .. '/' .. e.kind }
          for k, val in pairs(s) do
            if type(val) == 'number' and n < 14 then parts[#parts + 1] = tostring(k) .. '=' .. string.format('%.4g', val); n = n + 1 end
          end
          dbg[#dbg + 1] = table.concat(parts, ' ')
        end
      end)
      out.dbg = table.concat(dbg, ' | ')
      obj:queueGameEngineLua('extensions.beamphone_world.onVehFuel(' .. string.format('%q', jsonEncode(out)) .. ')')
    ]==])
  end)
end

M.onVehFuel = function(js)
  local ok, d = pcall(function() return jsonDecode(js) end)
  if not ok or type(d) ~= 'table' then emit({ type = 'finfo', ok = false }); return end
  if d.dbg and d.dbg ~= '' then log('I', 'beamphone', 'fuel storages: ' .. tostring(d.dbg) .. ' | electrics: ' .. tostring(jsonEncode(d.el or {}))) end
  emit({ type = 'finfo', ok = true, tanks = d.tanks or {}, el = d.el or {} })
end

-- Fill the storage of the given kind code (1 = gasoline, 2 = diesel, 3 = electric) up to `ratio` (0..1).
-- Several ways to write the level are tried; the phone reads the level back afterwards and only keeps the money if it changed.
M.fuelFill = function(kindCode, ratio)
  kindCode = num(kindCode, 1); ratio = math.max(0, math.min(1, num(ratio, 1)))
  local v = playerVeh()
  if not v or isWalker(v) then emit({ type = 'ffill', ok = false }); return end
  local want = (kindCode == 3) and 'electric' or ((kindCode == 2) and 'diesel' or 'gasoline')
  pcall(function()
    v:queueLuaCommand(string.format([==[
      local done, method = false, ''
      pcall(function()
        local st = energyStorage and energyStorage.getStorages and energyStorage.getStorages() or {}
        for name, s in pairs(st) do
          local k = tostring(s.energyType or s.type or ''):lower()
          if k:find(%q, 1, true) then
            local capJ = tonumber(s.energyCapacity) or tonumber(s.maxEnergy)
            if capJ and capJ > 0 and not done then
              if pcall(function() powertrain.setEnergyStorageEnergy(name, %f * capJ) end) then done = true; method = 'powertrain' end
            end
            if not done and pcall(function() s:setRemainingRatio(%f) end) then done = true; method = 'ratio' end
            if not done and s.capacity and pcall(function() s:setRemainingVolume(%f * s.capacity) end) then done = true; method = 'volume' end
            if not done and capJ and capJ > 0 then
              s.storedEnergy = %f * capJ
              done = true; method = 'stored'
            end
          end
        end
      end)
      obj:queueGameEngineLua('extensions.beamphone_world.onVehFill(' .. tostring(done) .. ',' .. string.format('%%q', method) .. ')')
    ]==], want, ratio, ratio, ratio, ratio))
  end)
end

M.onVehFill = function(ok, method)
  log('I', 'beamphone', 'refuel write: ' .. tostring(ok) .. ' via ' .. tostring(method))
  emit({ type = 'ffill', ok = (ok == true), method = method })
end

-- ------------------------------------------------------------------ repair
-- Puts the car back together where it stands (the game's own "restore vehicle"), then reports.
M.repair = function()
  local v = playerVeh()
  if not v or isWalker(v) then emit({ type = 'repaired', ok = false }); return end
  local ok = false
  ignoreResetUntil = clock + 4
  pcall(function() v:queueLuaCommand('obj:requestReset(RESET_PHYSICS)'); ok = true end)
  pcall(function() v:resetBrokenFlexMesh() end)
  pcall(function() v:queueLuaCommand('beamstate.reset()') end)
  emit({ type = 'repaired', ok = ok })
end

-- Observe the standard vehicle reset/recover action. This post-reset hook bills it; it cannot cancel it.
M.onDamageSummary = function(vehicleId, parts, energy)
  local v = playerVeh()
  local currentId = nil; if v then pcall(function() currentId = v:getID() end) end
  if currentId and tonumber(vehicleId) == tonumber(currentId) then
    damageCache.vehicleId = currentId
    damageCache.parts = math.max(0, math.min(200, num(parts, 0)))
    damageCache.energy = math.max(0, num(energy, 0))
  end
end

M.onVehicleResetted = function(vehicleId)
  if clock < ignoreResetUntil then return end
  local v = playerVeh()
  if not v then return end
  local currentId = nil; pcall(function() currentId = v:getID() end)
  if currentId and tonumber(vehicleId) == tonumber(currentId) then
    emit({ type = 'careerExternalReset', vehicleId = currentId, damageParts = (damageCache.vehicleId == currentId and damageCache.parts or 0), damageEnergy = (damageCache.vehicleId == currentId and damageCache.energy or 0) })
  end
end

-- ------------------------------------------------------------------ per frame
M.onUpdate = function(dtReal, dtSim)
  dtReal = num(dtReal, 0)
  clock = clock + dtReal
  scanStep()
  if repairJob then
    repairJob.remaining = repairJob.remaining - math.max(0, dtReal)
    if repairJob.remaining <= 0 then
      local target = playerVeh()
      if repairJob.vehicleId then pcall(function() target = be:getObjectByID(repairJob.vehicleId) end) end
      repairJob = nil
      if target then
        ignoreResetUntil = clock + 4
        local ok = pcall(function() target:queueLuaCommand('obj:requestReset(RESET_PHYSICS)'); target:resetBrokenFlexMesh(); target:queueLuaCommand('beamstate.reset()') end)
        emit({ type = 'repairJobDone', ok = ok })
      else
        emit({ type = 'repairJobDone', ok = false })
      end
    end
  end
  local v = playerVeh()
  if not v then return end
  if not isWalker(v) then
    pcall(function() lastCarId = v:getID() end)
    damagePoll = damagePoll + dtReal
    if damagePoll >= 0.75 then
      damagePoll = 0
      local vid = nil; pcall(function() vid = v:getID() end)
      if damageCache.vehicleId ~= vid then damageCache = { vehicleId = vid, parts = 0, energy = 0 } end
      local cmd = "local n=0; local ok,d=pcall(function() return beamstate.getPartDamageData() end); if ok and type(d)=='table' then for _ in pairs(d) do n=n+1 end end; local e=0; pcall(function() e=tonumber(beamstate.damage) or 0 end); obj:queueGameEngineLua(string.format('extensions.beamphone_world.onDamageSummary(%d,%d,%.3f)', obj:getID(),n,e))"
      pcall(function() v:queueLuaCommand(cmd) end)
    end
  end

  camAcc = camAcc + dtReal
  if camAcc >= 0.1 then
    camAcc = 0
    if not isWalker(v) then
      local ok, p, vel = pcall(function() return v:getPosition(), v:getVelocity() end)
      if ok and p then
        local me = { x = p.x, y = p.y, z = p.z, kmh = vel:length() * 3.6 }
        pcall(camStep, me)
      end
    end
  end
  do
    local ok, p = pcall(function() return v:getPosition() end)
    if ok and p and cams then pcall(drawCams, { x = p.x, y = p.y }) end
  end

  if sel then
    selAcc = selAcc + dtReal
    if selAcc >= 0.5 then
      selAcc = 0
      local ok, p = pcall(function() return v:getPosition() end)
      if ok and p then
        local dx, dy = sel.x - p.x, sel.y - p.y
        local d = math.sqrt(dx * dx + dy * dy)
        emit({ type = 'ftick', kind = sel.kind, d = d, route = routeRemaining(), at = d <= 32 })
      end
    end
  end
end

M.onClientEndMission = function()
  cams = nil; camCool = {}; scan = nil; stations = nil; sel = nil; lastCarId = nil; repairJob = nil
  emit({ type = 'reset' })
end

M.onExtensionLoaded = function() log('I', 'beamphone', 'BeamPhone world extension loaded.') end

return M
