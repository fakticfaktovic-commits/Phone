-- BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
-- Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
-- BeamPhone :: lua/ge/extensions/beamphone/passenger.lua  (extension name: beamphone_passenger)
--
-- Passenger mode of the taxi app. The player orders a ride: an AI-driven taxi is spawned on the level's road network a few hundred
-- metres away, drives to the player, the player is put on board (the camera moves into the taxi), the taxi drives to the chosen
-- destination and the player is moved back to their own car. Prices, drivers and money live in the phone's JS; this file only
-- handles the cars. Everything the UI sends is a number; replies go out as guihooks.trigger('beamPhonePassenger', { type = ... }).
-- Every game call is wrapped in pcall: if a call is missing in some game version the phone reports an error instead of breaking.

local M = {}

-- class codes come from the phone: 1 economy, 2 comfort, 3 business, 4 premium, 5 XL
local CLASS_MODELS = { [1] = 'covet', [2] = 'pessima', [3] = 'etk800', [4] = 'fullsize', [5] = 'roamer' }
local BOARD_DIST = 28        -- m: the taxi counts as arrived this close to the player
local ARRIVE_DIST = 9        -- m: at the destination

local clock = 0
local nodeCache = nil
local nodeCacheSerial = nil  -- EarthNG's streamed navgraph generation
local ride = { phase = 'idle' }
local departing = {}      -- taxis that have dropped their passenger and are driving off; each is removed 25 s later
local lastCarId = nil     -- the last real car (not a pedestrian, not a taxi) the player drove
local carTrackT = 0
local choices = {}           -- destination suggestions offered to the phone (id 100 = the marker the player put on the map)

local function emit(t) pcall(function() guihooks.trigger('beamPhonePassenger', t) end) end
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

local function posOf(v)
  local ok, p = pcall(function() return v:getPosition() end)
  if ok and p then return p.x, p.y, p.z end
  return nil
end

local function speedKmh(v)
  local ok, s = pcall(function() return v:getVelocity():length() * 3.6 end)
  return ok and s or 0
end

-- ------------------------------------------------------------------ road graph
local function nodes()
  local md = nil
  pcall(function() md = map.getMap() end)
  local serial = md and md.buildSerial
  if nodeCache and serial == nodeCacheSerial then return nodeCache end
  local out = { ids = {}, x = {}, y = {}, z = {}, n = 0 }
  pcall(function()
    md = md or map.getMap()
    for id, nd in pairs(md.nodes or {}) do
      local best = 0
      for _, link in pairs(nd.links or {}) do
        local dv = (type(link) == 'table' and link.drivability) or 1
        if dv > best then best = dv end
      end
      if best >= 0.6 and (nd.radius or 3) >= 2.2 and nd.pos then
        local n = out.n + 1
        out.n = n
        out.ids[n] = id; out.x[n] = nd.pos.x; out.y[n] = nd.pos.y; out.z[n] = nd.pos.z
      end
    end
  end)
  nodeCache = out
  nodeCacheSerial = serial
  return out
end

local function nearestIdx(nc, x, y)
  local best, bi = 1e18, nil
  for i = 1, nc.n do
    local dx, dy = nc.x[i] - x, nc.y[i] - y
    local d = dx * dx + dy * dy
    if d < best then best = d; bi = i end
  end
  return bi
end

local function pathBetween(a, b)
  local ok, path = pcall(function() return map.getPath(a, b) end)
  if not ok or type(path) ~= 'table' or #path < 2 then return nil end
  local md = map.getMap()
  local len = 0
  for i = 2, #path do
    local p, q = md.nodes[path[i - 1]], md.nodes[path[i]]
    if not p or not q then return nil end
    local dx, dy = p.pos.x - q.pos.x, p.pos.y - q.pos.y
    len = len + math.sqrt(dx * dx + dy * dy)
  end
  return len, path
end

-- ------------------------------------------------------------------ destinations
-- A handful of places to go, spread around and reachable by road.
M.suggest = function(minTrip, maxTrip)
  minTrip = num(minTrip, 800); maxTrip = num(maxTrip, 8000)
  local me = playerVeh()
  local nc = nodes()
  if not me or nc.n < 20 then emit({ type = 'suggest', ok = false, reason = 'noroads' }); return end
  local px, py = posOf(me)
  local meIdx = nearestIdx(nc, px, py)
  local cand = {}
  for i = 1, nc.n do
    local dx, dy = nc.x[i] - px, nc.y[i] - py
    local d = math.sqrt(dx * dx + dy * dy)
    if d >= minTrip * 0.7 and d <= maxTrip * 0.85 then cand[#cand + 1] = i end
  end
  if #cand == 0 then emit({ type = 'suggest', ok = false, reason = 'noroads' }); return end
  choices = {}
  local out, tries = {}, 0
  while #out < 4 and tries < 30 do
    tries = tries + 1
    local i = cand[math.random(#cand)]
    local dup = false
    for _, c in ipairs(out) do
      local dx, dy = c.x - nc.x[i], c.y - nc.y[i]
      if dx * dx + dy * dy < 400 * 400 then dup = true; break end
    end
    if not dup then
      local len = pathBetween(nc.ids[meIdx], nc.ids[i])
      if len and len >= minTrip and len <= maxTrip then
        local id = #out + 1
        out[id] = { id = id, x = nc.x[i], y = nc.y[i], dist = len }
        choices[id] = { node = nc.ids[i], x = nc.x[i], y = nc.y[i], z = nc.z[i], dist = len }
      end
    end
  end
  emit({ type = 'suggest', ok = #out > 0, reason = (#out == 0) and 'retry' or nil, list = out })
end

-- ------------------------------------------------------------------ the player's own marker
-- The player sets a route/waypoint on the game's own map (M); the phone reads where it ends and offers it as a destination.
M.marker = function()
  local tx, ty, tz
  pcall(function()
    local p = core_groundMarkers and core_groundMarkers.routePlanner and core_groundMarkers.routePlanner.path
    if type(p) == 'table' and #p > 1 then
      local last = p[#p] and p[#p].pos
      if last then tx, ty, tz = last.x, last.y, last.z end
    end
  end)
  local me = playerVeh()
  local nc = nodes()
  if not tx or not me or nc.n < 20 then emit({ type = 'marker', has = false }); return end
  local px, py = posOf(me)
  local mi, ni = nearestIdx(nc, px, py), nearestIdx(nc, tx, ty)
  local len = pathBetween(nc.ids[mi], nc.ids[ni])
  if not len then len = math.sqrt((tx - px) ^ 2 + (ty - py) ^ 2) * 1.3 end
  choices[100] = { node = nc.ids[ni], x = tx, y = ty, z = tz or nc.z[ni], dist = len }
  emit({ type = 'marker', has = true, id = 100, x = tx, y = ty, dist = len })
end

-- ------------------------------------------------------------------ the taxi
-- Any car of the game's library can be the taxi, mods included: a random configuration whose price fits the class.
local FALLBACK = { [1] = 'covet', [2] = 'pessima', [3] = 'etk800', [4] = 'fullsize', [5] = 'roamer' }
local NOT_CAR = { 'trailer', 'prop', 'tractor', 'dump', 'semi', 'mower', 'forklift', 'cart', 'buggy', 'atv', 'moped', 'bike', 'quad', 'unicycle', 'crawler', 'loader', 'excavator', 'boat', 'plane', 'jet', 'heli', 'aircraft', 'airplane', 'cessna', 'glider', 'blimp', 'ship', 'train', 'tank', 'bulldozer', 'roller' }

local function valueOf(c)
  local v = c.Value or c.value
  if type(v) == 'string' then v = tonumber((v:gsub('[^%d%.]', ''))) end
  return tonumber(v) or 0
end

local modelCache = {}
local function modelFields(mk)
  if modelCache[mk] ~= nil then return modelCache[mk] end
  local out = {}
  pcall(function()
    local info = core_vehicles.getModel(mk)
    local m = info and (info.model or info)
    if type(m) == 'table' then out = m end
  end)
  modelCache[mk] = out
  return out
end

local function collectConfigs()
  local out = {}
  local function add(c, mk, ck)
    if type(c) ~= 'table' then return end
    local model = c.model_key or mk
    local key = c.key or c.config_key or ck
    if model and key then
      -- a config entry may leave out what the model entry says (Type, Fuel Type, Power, Years ...)
      local mf = modelFields(model)
      for _, f in ipairs({ 'Type', 'Fuel Type', 'Body Style', 'Years', 'Brand', 'Power', 'Weight' }) do
        if c[f] == nil and mf[f] ~= nil then c[f] = mf[f] end
      end
      out[#out + 1] = { model = model, key = key, cfg = c }
    end
  end
  pcall(function()
    local r = core_vehicles.getConfigList()
    local cl = r and (r.configs or r) or {}
    for k, c in pairs(cl) do add(c, nil, (type(k) == 'string') and k or nil) end
  end)
  if #out == 0 then
    pcall(function()
      local r = core_vehicles.getVehicleList()
      for _, m in pairs(r and r.vehicles or {}) do
        local mk = m.model and (m.model.key or m.model.model_key)
        for ck, c in pairs(m.configs or {}) do add(c, mk, ck) end
      end
    end)
  end
  return out
end

-- A taxi should look like a taxi: a factory car of a plain body, not too old, not too powerful, nothing tuned, raced or odd.
local BAD_WORDS = { 'drift', 'race', 'racing', 'rally', 'track', 'tuned', 'tuning', 'wide', 'stance', 'rat ', 'police', 'ambulance', 'fire', 'military', 'army', 'offroad', 'off-road', 'lifted', 'dragster', 'modified', 'custom', 'stripped', 'lowered', 'hotrod', 'muscle', 'gt3', 'gtr', ' rs', 'sport', 'type r', 'turbo s', 'trophy', 'pro ', 'baja', 'crawler', 'monster', 'limo', 'hearse' }
local OK_BODY = { 'sedan', 'wagon', 'hatch', 'suv', 'crossover', 'van', 'minivan', 'mpv' }
-- horsepower window of each class: economy up to 170, comfort 170-260, business 260-360, premium 360-520, XL (vans) 130-300
local POWER_RANGE = { [1] = { 50, 170 }, [2] = { 170, 260 }, [3] = { 260, 360 }, [4] = { 360, 520 }, [5] = { 130, 300 } }

local function firstNumber(v)
  if type(v) == 'number' then return v end
  if type(v) == 'string' then return tonumber(v:match('%d+%.?%d*')) end
  return nil
end

local function powerOf(cfg)
  for _, k in ipairs({ 'Power', 'power', 'Horsepower', 'horsepower', 'Power (hp)', 'hp', 'HP' }) do
    local v = firstNumber(cfg[k])
    if v and v > 0 then return v end
  end
  -- no power listed: estimate it from how fast the car reaches 100 km/h and what it weighs
  local t100 = firstNumber(cfg['0-100 km/h']) or firstNumber(cfg['0-100km/h'])
  if not t100 then
    local t60 = firstNumber(cfg['0-60 mph'])
    if t60 then t100 = t60 * 1.06 end
  end
  local w = firstNumber(cfg.Weight)
  if t100 and t100 > 0 and w and w > 0 then
    return (w * (27.8 ^ 2) / 2 / t100 / 0.6) / 745.7
  end
  return nil
end

local FUEL_OK = { 'gasoline', 'petrol', 'diesel', 'electric', 'hybrid', 'lpg', 'cng', 'бензин', 'дизел', 'электр' }
local function fuelOk(cfg)
  local f = tostring(cfg['Fuel Type'] or ''):lower()
  if f == '' then return false end
  for _, w in ipairs(FUEL_OK) do if f:find(w, 1, true) then return true end end
  return false                                    -- JP-8 and the like: aircraft
end

local function lastYear(y)
  if type(y) == 'table' then return tonumber(y.max or y[2] or y[1]) end
  if type(y) == 'string' then
    local last = nil
    for n in y:gmatch('%d%d%d%d') do last = tonumber(n) end
    return last
  end
  return tonumber(y)
end

local function civil(code, cfg)
  local ct = tostring(cfg['Config Type'] or 'factory'):lower()
  if ct ~= 'factory' then return false end
  local ymax = lastYear(cfg.Years)
  if ymax and ymax < 2012 then return false end      -- nothing older than 2012
  local pw = powerOf(cfg)
  local rg = POWER_RANGE[code] or { 50, 300 }
  if not pw or pw < rg[1] or pw > rg[2] then return false end       -- unknown power is not allowed either
  local name = (' ' .. tostring(cfg.Name or '') .. ' ' .. tostring(cfg.key or cfg.config_key or '') .. ' '):lower()
  for _, w in ipairs(BAD_WORDS) do if name:find(w, 1, true) then return false end end
  local body = tostring(cfg['Body Style'] or ''):lower()
  if body == '' then return false end                                -- no body style: not a road car (planes, props...)
  local ok = false
  for _, w in ipairs(OK_BODY) do if body:find(w, 1, true) then ok = true; break end end
  return ok
end

local function classMatches(code, cfg)
  local val = valueOf(cfg)
  if val < 3000 then return false end
  local t = tostring(cfg.Type or ''):lower()
  if t ~= 'car' then return false end                 -- aircraft, trucks, props... all have another type
  if not fuelOk(cfg) then return false end
  local text = (tostring(cfg.model_key or '') .. ' ' .. tostring(cfg.Name or '') .. ' ' .. tostring(cfg['Body Style'] or '') .. ' ' .. t):lower()
  for _, w in ipairs(NOT_CAR) do if text:find(w, 1, true) then return false end end
  local body = tostring(cfg['Body Style'] or ''):lower()
  local big = body:find('van', 1, true) or body:find('bus', 1, true) or body:find('minivan', 1, true)
  if not civil(code, cfg) then return false end
  if code == 5 then return big and true or false end
  if big then return false end
  if code == 1 then return val < 16000 end
  if code == 2 then return val >= 16000 and val < 36000 end
  if code == 3 then return val >= 36000 and val < 75000 end
  return val >= 75000
end

local function isTaxiName(c)
  local nm = (tostring(c.cfg.Name or '') .. ' ' .. tostring(c.key or '') .. ' ' .. tostring(c.model or '') .. ' ' .. tostring(c.cfg.Brand or '')):lower()
  return nm:find('taxi', 1, true) ~= nil or nm:find('такси', 1, true) ~= nil
end

-- Cars that pass the filters above; if any of them is a taxi by name ("taxi" / "такси") those are preferred,
-- otherwise any of the filtered cars will do.
local function pickLibraryCars(code, count)
  local list, ok, taxi, out = collectConfigs(), {}, {}, {}
  for _, c in ipairs(list) do
    if classMatches(code, c.cfg) then
      ok[#ok + 1] = c
      if isTaxiName(c) then taxi[#taxi + 1] = c end
    end
  end
  for _ = 1, count do
    local pool = (#taxi > 0 and math.random() < 0.85) and taxi or ok
    if #pool == 0 then break end
    out[#out + 1] = pool[math.random(#pool)]
  end
  return out
end

local function spawnOne(model, config, x, y, z, dirx, diry)
  local veh = nil
  local rot = nil
  pcall(function() rot = quatFromDir(vec3(dirx, diry, 0), vec3(0, 0, 1)) end)
  pcall(function()
    local opt = { pos = vec3(x, y, z + 0.4), rot = rot, autoEnterVehicle = false, vehicleName = 'bp_taxi' }
    if config then opt.config = config end
    veh = core_vehicles.spawnNewVehicle(model, opt)
  end)
  if not veh and not config then
    pcall(function() veh = spawn.spawnVehicle(model, nil, vec3(x, y, z + 0.4), rot, nil, nil, 'bp_taxi') end)
  end
  return veh
end

-- The taxi drives like a driver, not like a cut-through: it keeps to its own lane (never the oncoming one), follows the
-- road's speed limit and avoids other cars. Everything goes in one call so nothing resets the lane rule; the older
-- set-a-target calls are only a fallback for game versions without driveUsingPath.
local function aiCommand(veh, nodeName, aggr)
  pcall(function()
    veh:queueLuaCommand(string.format([==[
      local ok = pcall(function()
        ai.setMode('manual')
        ai.driveUsingPath({ wpTargetList = { %q }, driveInLane = 'on', avoidCars = 'on', aggression = %f, routeSpeedMode = 'limit', noOfLaps = 1 })
      end)
      if not ok then
        pcall(function() ai.setMode('manual') end)
        pcall(function() ai.setAggression(%f) end)
        pcall(function() ai.driveInLane('on') end)
        pcall(function() ai.setAvoidCars('on') end)
        pcall(function() ai.setTarget(%q) end)
      end
      pcall(function() ai.setAggression(%f) end)
      pcall(function() ai.setSpeedMode('legal') end)
      pcall(function() ai.driveInLane('on') end)
      pcall(function() electrics.set_warn_signal(0) end)
    ]==], nodeName, math.min(aggr, 0.6), aggr, nodeName, math.min(aggr, 0.6)))
  end)
end


-- ------------------------------------------------------------------ the player's own car
local function isTaxiId(id)
  if ride and ride.veh then
    local rid = nil
    pcall(function() rid = ride.veh:getID() end)
    if rid == id then return true end
  end
  for _, d in ipairs(departing) do
    local did = nil
    pcall(function() did = d.veh:getID() end)
    if did == id then return true end
  end
  return false
end

-- "My car" for the delivery: the current vehicle, or, when the player is on foot (a pedestrian is a vehicle too),
-- the last car they drove, or else the nearest ordinary non-traffic vehicle.
local function findOwnCar(me)
  if me and not isWalker(me) then
    local id = nil
    pcall(function() id = me:getID() end)
    log('I', 'beamphone', 'own car teleport: own car = current vehicle ' .. tostring(id))
    return id
  end
  if lastCarId then
    local v = nil
    pcall(function() v = be:getObjectByID(lastCarId) end)
    if v then
      log('I', 'beamphone', 'own car teleport: player on foot, own car = last driven vehicle ' .. tostring(lastCarId))
      return lastCarId
    end
  end
  local traffic = {}
  pcall(function() if gameplay_traffic and gameplay_traffic.getTrafficData then traffic = gameplay_traffic.getTrafficData() or {} end end)
  local mx, my = nil, nil
  if me then mx, my = posOf(me) end
  local best, bestD = nil, 1e9
  pcall(function()
    for i = 0, be:getObjectCount() - 1 do
      local v = be:getObject(i)
      local id = v and v:getID()
      if v and id and not isWalker(v) and not traffic[id] and not isTaxiId(id) then
        local x, y = posOf(v)
        local d = (x and mx) and math.sqrt((x - mx) ^ 2 + (y - my) ^ 2) or 0
        if d < bestD then best, bestD = id, d end
      end
    end
  end)
  log('I', 'beamphone', 'own car teleport: player on foot, nearest vehicle = ' .. tostring(best) .. ' (' .. tostring(math.floor(bestD)) .. ' m)')
  return best
end

-- classCode 1..5, wish aggression 0..100, tp = bring the player's own car to the destination (1/0)
M.order = function(destId, classCode, aggrPct, tp)
  destId = num(destId, -1); classCode = num(classCode, 2); aggrPct = num(aggrPct, 45); tp = num(tp, 1)
  local dest = choices[destId]
  local me = playerVeh()
  if ride.phase ~= 'idle' then emit({ type = 'perr', reason = 'busy' }); return end
  if not dest or not me then emit({ type = 'perr', reason = 'nodest' }); return end
  local nc = nodes()
  local px, py, pz = posOf(me)
  local meIdx = nearestIdx(nc, px, py)
  -- where the taxi starts: a road point 250-800 m from the player by road
  local cand = {}
  for i = 1, nc.n do
    local dx, dy = nc.x[i] - px, nc.y[i] - py
    local d = math.sqrt(dx * dx + dy * dy)
    if d >= 220 and d <= 650 then cand[#cand + 1] = i end
  end
  local start, startPath = nil, nil
  for _ = 1, 10 do
    if #cand == 0 then break end
    local i = cand[math.random(#cand)]
    local len, path = pathBetween(nc.ids[i], nc.ids[meIdx])
    if len and len >= 250 and len <= 900 and #path >= 2 then start = i; startPath = path; break end
  end
  if not start then emit({ type = 'perr', reason = 'nostart' }); return end

  local md = map.getMap()
  local n1, n2 = md.nodes[startPath[1]], md.nodes[startPath[2]]
  local dx, dy = n2.pos.x - n1.pos.x, n2.pos.y - n1.pos.y
  local l = math.sqrt(dx * dx + dy * dy); if l < 0.01 then l = 1 end
  dx, dy = dx / l, dy / l
  local off = math.max(0.8, math.min((n1.radius or 3) - 1.6, 3))       -- keep to the right-hand side of the road
  local sx, sy = n1.pos.x + dy * off, n1.pos.y - dx * off

  -- a random car of this class from the whole library (mods included); a few tries, then the fixed model of the class
  local veh, shown = nil, nil
  for _, c in ipairs(pickLibraryCars(classCode, 3)) do
    veh = spawnOne(c.model, c.key, sx, sy, n1.pos.z, dx, dy)
    if veh then shown = ((c.cfg.Brand and (tostring(c.cfg.Brand) .. ' ') or '') .. tostring(c.cfg.Name or c.model)); break end
  end
  if not veh then
    local model = FALLBACK[classCode] or 'pessima'
    veh = spawnOne(model, nil, sx, sy, n1.pos.z, dx, dy)
    if not veh and model ~= 'pessima' then veh = spawnOne('pessima', nil, sx, sy, n1.pos.z, dx, dy) end
    shown = model
  end
  if not veh then emit({ type = 'perr', reason = 'spawn' }); return end

  local ownId = findOwnCar(me)
  ride = {
    phase = 'toPickup', veh = veh, ownId = ownId, dest = dest, aggr = math.max(0.1, math.min(0.95, aggrPct / 100)), tp = (tp ~= 0),
    pickNode = nc.ids[meIdx], t0 = clock, stopT = 0, setupAt = clock + 1.2, setupDone = false, tickT = 0,
    m = { dist = 0, time = 0 }, lastX = sx, lastY = sy
  }
  emit({ type = 'ptaxi', name = shown })
  emit({ type = 'pphase', phase = 'toPickup' })
end


-- after the player is out the taxi drives off and is removed 25 s later, instead of vanishing on the spot
local function sendAway(taxi)
  local tx, ty = posOf(taxi)
  if not tx then return { phase = 'idle' } end
  pcall(function() taxi:queueLuaCommand("pcall(function() electrics.set_warn_signal(0) end)") end)
  local nc = nodes()
  local ti = nearestIdx(nc, tx, ty)
  local cand = {}
  for i = 1, nc.n do
    local dx, dy = nc.x[i] - tx, nc.y[i] - ty
    local d = math.sqrt(dx * dx + dy * dy)
    if d >= 450 and d <= 800 then cand[#cand + 1] = i end
  end
  local life = 4
  for _ = 1, 6 do
    if #cand == 0 or not ti then break end
    local i = cand[math.random(#cand)]
    local len = pathBetween(nc.ids[ti], nc.ids[i])
    if len then aiCommand(taxi, nc.ids[i], 0.4); life = 25; break end
  end
  departing[#departing + 1] = { veh = taxi, until_ = clock + life }
  return { phase = 'idle' }          -- the next ride can be ordered at once
end

-- brake in place (no loops or U-turns looking for the exact point) and show the hazard lights
local function stopCommand(veh)
  pcall(function()
    veh:queueLuaCommand([==[
      pcall(function() ai.setMode('stop') end)
      pcall(function() electrics.set_warn_signal(1) end)
    ]==])
  end)
end

local function removeTaxi(v)
  if not v then return end
  pcall(function() v:delete() end)
end

-- Get on board: any seat but the driver's when the game can do it (0.40 lets the player sit on any seat); else the plain enter.
local function boardTaxi(taxi)
  local seated = false
  for _, seat in ipairs({ 1, 2, 3 }) do
    if not seated then
      pcall(function()
        if gameplay_walk and gameplay_walk.getInVehicle then
          gameplay_walk.getInVehicle(taxi, seat)
          seated = true
        end
      end)
    end
  end
  local ok, cur = pcall(function() return be:getPlayerVehicle(0):getID() end)
  local taxiId = nil
  pcall(function() taxiId = taxi:getID() end)
  if not (ok and cur == taxiId) then
    pcall(function() be:enterVehicle(0, taxi) end)
  end
end

-- Put the player's own car beside the place where they got out. Four ways, tried one after another until the car really is there:
-- 1 move it, 2 the game's safe teleport, 3 move only the position, 4 spawn the same car anew at that spot and remove the old one.
local function teleportOwn(r, own, dest, method)
  local dx, dy = dest.dx or 0, dest.dy or 1
  local l = math.sqrt(dx * dx + dy * dy); if l < 0.01 then dx, dy, l = 0, 1, 1 end
  dx, dy = dx / l, dy / l
  -- a little behind the taxi and to its right, out of the lane
  local x, y, z = dest.x - dx * 6 + dy * 4.5, dest.y - dy * 6 - dx * 4.5, dest.z + 0.5
  local q = nil
  pcall(function() q = quatFromDir(vec3(dx, dy, 0), vec3(0, 0, 1)) end)
  if not q then pcall(function() q = own:getRotation() end) end
  if not q then return false end
  log('I', 'beamphone', string.format('own car teleport, method %d, target %.0f,%.0f', method, x, y))
  if method == 1 then
    return (pcall(function() own:setPositionRotation(x, y, z, q.x, q.y, q.z, q.w) end))
  elseif method == 2 then
    return (pcall(function() spawn.safeTeleport(own, vec3(x, y, z), q) end))
  elseif method == 3 then
    return (pcall(function() own:setPosition(vec3(x, y, z)) end))
  end
  local ok = pcall(function()
    local model, cfg = own.jbeam, own.partConfig
    local nv = core_vehicles.spawnNewVehicle(model, { pos = vec3(x, y, z), rot = q, config = cfg, autoEnterVehicle = false })
    if not nv then error('no vehicle') end
    pcall(function() own:delete() end)
    r.ownId = nv:getID()
  end)
  return ok
end

local function distTo(v, dest)
  local x, y = posOf(v)
  if not x then return 1e9 end
  return math.sqrt((x - dest.x) ^ 2 + (y - dest.y) ^ 2)
end

-- the ride is over: the player ends up AT the destination, never back where the ride was ordered
local function startDropoff(r, kind, extra)
  local t = { type = kind }
  if extra then for k, v in pairs(extra) do t[k] = v end end
  if r.m then t.dist = r.m.dist; t.time = r.m.time end
  emit(t)
  if r.phase == 'riding' then
    local x, y, z = posOf(r.veh)
    local dest = { x = x or r.dest.x, y = y or r.dest.y, z = z or r.dest.z }
    pcall(function() local d = r.veh:getDirectionVector(); dest.dx, dest.dy = d.x, d.y end)
    ride = { phase = 'dropoff', veh = r.veh, ownId = r.ownId, dest = dest, tp = r.tp, step = 0, at = clock, method = 1 }
  else
    -- cancelled before boarding: nobody moved, only the taxi goes away
    ride = sendAway(r.veh)
  end
end

M.cancel = function()
  local r = ride
  if r.phase == 'idle' or r.phase == 'cleanup' or r.phase == 'dropoff' or r.phase == 'leaving' or r.phase == 'stopping' then return end
  if r.phase == 'riding' then
    emit({ type = 'pcancelled', riding = true })
    pcall(function() r.veh:queueLuaCommand("pcall(function() ai.setMode('stop') end)") end)
    ride = { phase = 'stopping', veh = r.veh, ownId = r.ownId, dest = r.dest, tp = r.tp, at = clock }
    return
  end
  startDropoff(r, 'pcancelled', { riding = false })
end

M.reset = function()
  local r = ride
  if r.phase ~= 'idle' and r.phase ~= 'riding' and r.phase ~= 'dropoff' and r.phase ~= 'stopping' then removeTaxi(r.veh) end
  ride = { phase = 'idle' }
  choices = {}
  for _, d in ipairs(departing) do removeTaxi(d.veh) end
  departing = {}
  emit({ type = 'preset' })
end

M.status = function() emit({ type = 'pstatus', phase = ride.phase }) end

local function walkOut()
  local ok = pcall(function()
    if gameplay_walk and gameplay_walk.setWalkingMode then gameplay_walk.setWalkingMode(true)
    elseif gameplay_walk and gameplay_walk.toggleWalkingMode then gameplay_walk.toggleWalkingMode() end
  end)
  return ok
end

-- ------------------------------------------------------------------ per frame
M.onUpdate = function(dtReal, dtSim)
  dtReal = num(dtReal, 0); dtSim = num(dtSim, dtReal)
  clock = clock + dtReal
  for i = #departing, 1, -1 do
    local d = departing[i]
    if clock >= d.until_ then removeTaxi(d.veh); table.remove(departing, i) end
  end
  -- remember the last real car the player drove, so ordering a taxi on foot can still bring that car
  carTrackT = carTrackT + dtReal
  if carTrackT >= 0.5 then
    carTrackT = 0
    pcall(function()
      local pv = playerVeh()
      if pv and not isWalker(pv) then
        local id = pv:getID()
        if not isTaxiId(id) then lastCarId = id end
      end
    end)
  end
  local r = ride
  if r.phase == 'idle' then return end
  if r.phase == 'cleanup' then
    if clock >= r.until_ then removeTaxi(r.veh); ride = { phase = 'idle' } end
    return
  end
  if r.phase == 'leaving' then
    local x, y = posOf(r.veh)
    if not x then ride = { phase = 'idle' }; return end
    if clock >= r.until_ or math.sqrt((x - r.x0) ^ 2 + (y - r.y0) ^ 2) >= 450 then removeTaxi(r.veh); ride = { phase = 'idle' } end
    return
  end
  if r.phase == 'stopping' then
    -- the ride was ended on the road: the taxi pulls over right away, then the player is put out
    local kmhS = speedKmh(r.veh)
    if kmhS < 3 or clock - r.at > 5 then
      local x, y, z = posOf(r.veh)
      local dest = { x = x or r.dest.x, y = y or r.dest.y, z = z or r.dest.z }
      pcall(function() local d = r.veh:getDirectionVector(); dest.dx, dest.dy = d.x, d.y end)
      ride = { phase = 'dropoff', veh = r.veh, ownId = r.ownId, dest = dest, tp = r.tp, step = 0, at = clock, method = 1 }
    end
    return
  end

  if r.phase == 'dropoff' then
    -- step 0: move the player's own car to the drop-off; step 1: check it arrived, then get into it; otherwise walk out of the taxi
    local own = nil
    if r.ownId then pcall(function() own = be:getObjectByID(r.ownId) end) end
    if r.step == 0 then
      if r.tp and own then teleportOwn(r, own, r.dest, r.method); r.step = 1; r.at = clock
      else r.step = 3; r.at = clock end
    elseif r.step == 1 and clock - r.at >= 0.5 then
      if r.ownId and not own then pcall(function() own = be:getObjectByID(r.ownId) end) end
      log('I', 'beamphone', string.format('own car teleport check: method %d, distance %.1f m, car found: %s', r.method, own and distTo(own, r.dest) or -1, tostring(own ~= nil)))
      if own and distTo(own, r.dest) < 40 then
        pcall(function() be:enterVehicle(0, own) end)
        ride = sendAway(r.veh)
        emit({ type = 'pdone', car = true })
      elseif r.method < 4 then
        r.method = r.method + 1; r.step = 0
      else
        r.step = 3; r.at = clock
      end
    elseif r.step == 3 then
      -- no own car to give back (or it could not be moved): the player steps out where the taxi stopped
      local out = walkOut()
      ride = out and sendAway(r.veh) or { phase = 'idle' }
      emit({ type = 'pdone', car = false, walked = out })
    end
    return
  end

  local taxi = r.veh
  local tx, ty = posOf(taxi)
  if not tx then
    startDropoff(r, 'pcancelled', { by = 'lost' })
    return
  end

  -- the AI needs a moment after the spawn before it can be driven
  if not r.setupDone and clock >= r.setupAt then
    r.setupDone = true
    aiCommand(taxi, r.pickNode, r.aggr)
  end
  if dtSim > 0 then r.m.time = r.m.time + dtSim end

  local kmh = speedKmh(taxi)
  if r.phase == 'toPickup' then
    local me = playerVeh()
    local px, py = nil, nil
    if me then px, py = posOf(me) end
    if px then
      local d = math.sqrt((px - tx) ^ 2 + (py - ty) ^ 2)
      r.tickT = r.tickT + dtReal
      if r.tickT >= 0.5 then r.tickT = 0; emit({ type = 'ptick', phase = 'toPickup', d = d, kmh = kmh }) end
      if r.setupDone and d <= 45 and not r.stopCmd then r.stopCmd = true; stopCommand(taxi) end
      if r.setupDone and d <= BOARD_DIST and kmh < 4 then r.stopT = r.stopT + dtSim else r.stopT = 0 end
      if r.stopT >= 1.2 then
        boardTaxi(taxi)
        r.phase = 'riding'; r.stopT = 0; r.m = { dist = 0, time = 0 }; r.lastX, r.lastY = tx, ty
        aiCommand(taxi, r.dest.node, r.aggr)
        emit({ type = 'pphase', phase = 'riding' })
        return
      end
      -- the AI got stuck: give up after a while rather than leave the player waiting forever
      if clock - r.t0 > 420 then startDropoff(r, 'pcancelled', { by = 'timeout' }) end
    end
  elseif r.phase == 'riding' then
    local dd = math.sqrt((tx - r.lastX) ^ 2 + (ty - r.lastY) ^ 2)
    r.m.dist = r.m.dist + dd; r.lastX, r.lastY = tx, ty
    local d = math.sqrt((r.dest.x - tx) ^ 2 + (r.dest.y - ty) ^ 2)
    r.tickT = r.tickT + dtReal
    if r.tickT >= 0.5 then r.tickT = 0; emit({ type = 'ptick', phase = 'riding', d = d, kmh = kmh, dist = r.m.dist, time = r.m.time }) end
    if d <= 40 and not r.stopCmd then r.stopCmd = true; stopCommand(taxi) end
    -- stopped at the destination (1.5 s), or stopped within ~50 m of it for a while (5 s): the ride is over
    if kmh < 3 and d <= 50 then r.stopT = r.stopT + dtSim else r.stopT = 0 end
    if r.stopT >= (d <= ARRIVE_DIST and 1.5 or 5) then startDropoff(r, 'parrived'); return end
    if clock - r.t0 > 1800 then startDropoff(r, 'pcancelled', { by = 'timeout' }) end
  end
end

M.onClientEndMission = function()
  nodeCache = nil
  nodeCacheSerial = nil
  ride = { phase = 'idle' }
  choices = {}
  departing = {}
  emit({ type = 'preset' })
end

M.onExtensionLoaded = function()
  math.randomseed(os.time() + math.floor((os.clock() * 1000) % 1000))
  math.random(); math.random()
  log('I', 'beamphone', 'BeamPhone passenger extension loaded.')
end

return M
