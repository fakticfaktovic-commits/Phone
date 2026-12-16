-- BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
-- Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
-- BeamPhone :: lua/ge/extensions/beamphone/rides.lua  (extension name: beamphone_rides)
--
-- The world side of the taxi app. The JS app decides prices, passengers and money; this file only knows about
-- ROADS and the CAR: it picks pickup / drop-off points on the level's own road graph (so it works on any map,
-- mod maps included, as long as the map has AI roads), sets the game's route to the current target, draws a
-- beacon in the world, watches the car (stopped inside the circle, hard braking, bumps) and reports back through
-- guihooks.trigger('beamPhoneRide', { type = ... }).
--
-- Everything the UI sends here is a number or a boolean: no strings are ever built from user input.

local M = {}

local CFG = {
  pickRadius = 7,        -- m: stop this close to the marker (it stands at the road edge) to pick the passenger up
  dropRadius = 7,        -- m: ... and to drop them off
  stopKmh = 5,           -- below this the car counts as stopped
  stopSeconds = 2.0,     -- stopped inside the circle for this long (game time)
  tick = 0.4,            -- s between progress messages to the phone
  minNodeRadius = 2.0,   -- road half-width: filters out tracks and footpaths
  minDrivability = 0.6,  -- links below this are rough tracks
  harshDecel = 9.8,      -- m/s^2 (about 1 g) held for harshHold seconds: only really hard braking counts
  harshHold = 0.25,
  bumpDropKmh = 25,      -- speed lost within bumpWindow seconds = a hit
  bumpWindow = 0.3,
  orderCooldown = 1.0
}

local ride = { phase = 'idle' }
local pending = {}          -- orders offered to the phone but not accepted yet
local nextId = 1
local nodeCache = nil       -- current navgraph snapshot
local nodeCacheSerial = nil  -- EarthNG changes buildSerial as its streamed road window moves
local lastRequestAt = -100
local clock = 0
local earthNative, earthRouting, earthNavigator, earthGraphCache, earthGraphKey = nil, nil, nil, nil, nil
local earthModulesTried = false
local drawFails = 0

local function emit(t)
  pcall(function() guihooks.trigger('beamPhoneRide', t) end)
end

local function num(v, d)
  v = tonumber(v)
  if v == nil or v ~= v then return d end
  return v
end

local function playerState()
  local ok, a, b, c, d = pcall(function()
    local veh = getPlayerVehicle and getPlayerVehicle(0)
    if not veh then return nil end
    local p = veh:getPosition()
    local v = veh:getVelocity()
    return p.x, p.y, p.z, v:length()
  end)
  if not ok or a == nil then return nil end
  return { x = a, y = b, z = c, ms = d, kmh = d * 3.6 }
end

-- ------------------------------------------------------------------ road graph
local function buildNodes(md)
  local out = { ids = {}, x = {}, y = {}, z = {}, n = 0, ok = false }
  local ok = pcall(function()
    md = md or map.getMap()
    local nodes = md and md.nodes
    if not nodes then return end
    for id, nd in pairs(nodes) do
      local best = 0
      for _, link in pairs(nd.links or {}) do
        local dv = (type(link) == 'table' and link.drivability) or 1
        if dv > best then best = dv end
      end
      if best >= CFG.minDrivability and (nd.radius or 3) >= CFG.minNodeRadius and nd.pos then
        local n = out.n + 1
        out.n = n
        out.ids[n] = id; out.x[n] = nd.pos.x; out.y[n] = nd.pos.y; out.z[n] = nd.pos.z
      end
    end
    out.ok = out.n > 20
  end)
  if not ok then out.ok = false end
  return out
end

local function nodes()
  local md = nil
  pcall(function() md = map.getMap() end)
  local serial = md and md.buildSerial
  -- Stock maps normally have no buildSerial and keep their cache for the level.
  -- EarthNG rebuilds the nearby navgraph as the world streams, so rebuild only when its serial changes.
  if not nodeCache or serial ~= nodeCacheSerial then
    nodeCache = buildNodes(md)
    nodeCacheSerial = serial
  end
  return nodeCache
end

-- A pick-up / drop-off marker stands at the EDGE of the road (never in the middle of it), within about 5 m of the road's centre line.
local function edgePoint(id, fx, fy, fz)
  local ok, x, y, z = pcall(function()
    local md = map.getMap()
    local nd = md and md.nodes and md.nodes[id]
    if not nd then return nil end
    local dx, dy = 0, 0
    for nb, _ in pairs(nd.links or {}) do
      local o = md.nodes[nb]
      if o and o.pos then dx = o.pos.x - nd.pos.x; dy = o.pos.y - nd.pos.y; break end
    end
    local l = math.sqrt(dx * dx + dy * dy)
    if l < 0.01 then return nd.pos.x, nd.pos.y, nd.pos.z end
    dx, dy = dx / l, dy / l
    local off = math.max(1.0, math.min((nd.radius or 3) - 1.0, 4.5))
    return nd.pos.x + dy * off, nd.pos.y - dx * off, nd.pos.z
  end)
  if ok and x then return x, y, z end
  return fx, fy, fz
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

-- length of the drivable route between two graph nodes, or nil when there is none
local function routeLength(idA, idB)
  local okp, path = pcall(function() return map.getPath(idA, idB) end)
  if not okp then return -1 end            -- no path finder in this game version: caller falls back to a straight line
  if type(path) ~= 'table' or #path < 2 then return nil end
  local md = map.getMap()
  local nd = md and md.nodes
  if not nd then return -1 end
  local len = 0
  for i = 2, #path do
    local a, b = nd[path[i - 1]], nd[path[i]]
    if not a or not b then return -1 end
    local dx, dy = a.pos.x - b.pos.x, a.pos.y - b.pos.y
    len = len + math.sqrt(dx * dx + dy * dy)
  end
  return len
end

-- the drive from pick-up to drop-off as a flat list of x,y values (about 70 points), so the phone can draw it before the trip starts
local function pathPoints(idA, idB)
  local pts = {}
  pcall(function()
    local path = map.getPath(idA, idB)
    local md = map.getMap()
    if type(path) ~= 'table' or not md then return end
    local n = #path
    local step = math.max(1, math.floor(n / 70))
    for i = 1, n do
      if (i - 1) % step == 0 or i == n then
        local nd = md.nodes[path[i]]
        if nd and nd.pos then
          pts[#pts + 1] = math.floor(nd.pos.x * 10) / 10
          pts[#pts + 1] = math.floor(nd.pos.y * 10) / 10
        end
      end
    end
  end)
  return pts
end

-- ------------------------------------------------------------------ world route + beacon
local function setRoute(x, y, z, lat, lon)
  ride.target = { x = x, y = y, z = z, lat = lat, lon = lon }
  local usedEarthNav = false
  if lat and lon and earthNavigator then
    local me = playerState()
    if me then
      local ok = pcall(earthNavigator.setDestination, x, y, lat, lon, {x = me.x, y = me.y}, nil)
      if ok then
        local stateOk, state = pcall(function() return select(1, earthNavigator.info()) end)
        usedEarthNav = stateOk and state ~= 'nograph'
      end
    end
  end
  ride.earthNav = usedEarthNav
  if not usedEarthNav then
    pcall(function()
      if not core_groundMarkers then return end
      if core_groundMarkers.setPath then core_groundMarkers.setPath(vec3(x, y, z))
      elseif core_groundMarkers.setFocus then core_groundMarkers.setFocus(vec3(x, y, z)) end
    end)
  end
  ride.routeSetAt = clock
end

local function clearRoute()
  ride.target = nil
  if ride.earthNav and earthNavigator then pcall(earthNavigator.clear) end
  ride.earthNav = false
  pcall(function()
    if not core_groundMarkers then return end
    if core_groundMarkers.setPath then core_groundMarkers.setPath(nil)
    elseif core_groundMarkers.setFocus then core_groundMarkers.setFocus(nil) end
  end)
end

local function routeRemaining()
  if ride.earthNav and earthNavigator and earthNavigator.info then
    local ok, state, route, along = pcall(earthNavigator.info)
    if ok and route and type(route.length) == 'number' then return math.max(0, route.length - (along or 0)) end
  end
  local ok, v = pcall(function()
    local p = core_groundMarkers and core_groundMarkers.routePlanner and core_groundMarkers.routePlanner.path
    if type(p) == 'table' and #p > 1 and type(p[1].distToTarget) == 'number' then return p[1].distToTarget end
    return nil
  end)
  return ok and v or nil
end

local function routeMissing()
  if ride.earthNav then
    local ok, state = pcall(function() return earthNavigator and earthNavigator.info and select(1, earthNavigator.info()) end)
    return ok and (state == 'nograph' or state == 'error' or state == 'none' or state == 'noroute' or state == 'noroad' or state == 'far')
  end
  local ok, v = pcall(function()
    local p = core_groundMarkers and core_groundMarkers.routePlanner and core_groundMarkers.routePlanner.path
    return type(p) ~= 'table' or #p < 2
  end)
  return ok and v
end

-- A small marker at the kerb: a short pulsing pillar, a little ring on the road and a letter. No big circle on the map.
local function drawMarker(x, y, z, r, g, b, label)
  local pulse = 0.55 + 0.45 * math.abs(math.sin(clock * 3))
  local col = ColorF(r, g, b, pulse)
  local top = z + 4.0
  debugDrawer:drawLine(vec3(x, y, z), vec3(x, y, top), col)
  debugDrawer:drawLine(vec3(x + 0.07, y, z), vec3(x + 0.07, y, top), col)
  local seg = 14
  local pr
  for i = 0, seg do
    local a = (i / seg) * math.pi * 2
    local p = vec3(x + math.cos(a) * 1.1, y + math.sin(a) * 1.1, z + 0.15)
    if pr then debugDrawer:drawLine(pr, p, col) end
    pr = p
  end
  pcall(function() debugDrawer:drawSphere(vec3(x, y, top + 0.3), 0.3, col) end)
  pcall(function() debugDrawer:drawTextAdvanced(vec3(x, y, top + 1.0), label, ColorF(1, 1, 1, 1), true, false, ColorI(0, 0, 0, 140)) end)
end

M.onPreRender = function()
  if ride.phase ~= 'toPickup' and ride.phase ~= 'toDrop' then return end
  if not ride.target or drawFails > 20 or not debugDrawer then return end
  local t = ride.target
  local ok = pcall(function()
    if ride.phase == 'toPickup' then drawMarker(t.x, t.y, t.z, 0.2, 0.95, 0.5, 'A')
    else drawMarker(t.x, t.y, t.z, 1.0, 0.35, 0.3, 'B') end
  end)
  if not ok then drawFails = drawFails + 1 end
end


-- ------------------------------------------------------------------ EarthNG global routing
-- EarthNG's live map.getMap() is only the streamed road window. Its regional routing graphs
-- cover installed packs and are the source for long-distance taxi offers and GPS.
local function earthModules()
  if not earthModulesTried then
    earthModulesTried = true
    local ok, v = pcall(require, 'ge/extensions/e2r/native')
    if ok and type(v) == 'table' and type(v.routingRegions) == 'function' then earthNative = v end
    ok, v = pcall(require, 'ge/extensions/e2r/routing')
    if ok and type(v) == 'table' and type(v.decode) == 'function' and type(v.graph) == 'function' then earthRouting = v end
    ok, v = pcall(require, 'ge/extensions/e2r/navigator')
    if ok and type(v) == 'table' and type(v.setDestination) == 'function' then earthNavigator = v end
  end
  if earthNative and earthRouting then return earthNative, earthRouting, earthNavigator end
  return nil
end

local function earthGraph(me, radius)
  local native, routing = earthModules()
  if not native or not earthNavigator then return nil end
  local ok, lat, lon = pcall(native.toGeo, me.x, me.y)
  if not ok or type(lat) ~= 'number' or type(lon) ~= 'number' then return nil end
  local activePath, activeKey = native.routing()
  if not activePath or not activeKey then return nil end
  local cosLat = math.max(0.2, math.abs(math.cos(math.rad(lat))))
  local dLat = radius / 110500 + 0.18
  local dLon = radius / (110500 * cosLat) + 0.18
  local okRegions, list = pcall(native.routingRegions, lat - dLat, lon - dLon, lat + dLat, lon + dLon)
  if not okRegions or type(list) ~= 'table' then return nil end
  local hasActive = false
  for _, r in ipairs(list) do if r.key == activeKey then hasActive = true; break end end
  if not hasActive then list[#list + 1] = {path = activePath, key = activeKey} end
  if #list == 0 then return nil end
  local keys = {activeKey}
  for _, r in ipairs(list) do keys[#keys + 1] = tostring(r.key or r.path) end
  table.sort(keys)
  local key = table.concat(keys, '|')
  if key ~= earthGraphKey then
    local decoded = {}
    for _, r in ipairs(list) do
      local good, bytes = pcall(native.readBytes, r.path)
      if good and type(bytes) == 'string' then
        local decodedOk, graphRegion = pcall(routing.decode, bytes, r.toWorld)
        if decodedOk and graphRegion then decoded[#decoded + 1] = graphRegion end
      end
    end
    if #decoded == 0 then return nil end
    local built, graph = pcall(routing.graph, decoded)
    if not built or not graph or graph.n < 2 then return nil end
    earthGraphCache, earthGraphKey = graph, key
  end
  return earthGraphCache, native, routing
end

local function earthPathPoints(route)
  local pts = {}
  if not route or type(route.points) ~= 'table' then return pts end
  local n = #route.points / 2
  local step = math.max(1, math.floor(n / 70))
  for i = 1, n do
    if (i - 1) % step == 0 or i == n then
      pts[#pts + 1] = math.floor(route.points[i * 2 - 1] * 10) / 10
      pts[#pts + 1] = math.floor(route.points[i * 2] * 10) / 10
    end
  end
  return pts
end

local function earthOrder(me, minPick, maxPick, minTrip, maxTrip)
  local graph, native, routing = earthGraph(me, maxPick + maxTrip)
  if not graph then return nil end
  local start = routing.nearest(graph, me.x, me.y)
  if start == nil then return nil end

  local near = {}
  for k = 0, graph.n - 1 do
    local dx, dy = graph.x[k] - me.x, graph.y[k] - me.y
    local d = math.sqrt(dx * dx + dy * dy)
    if d >= minPick * 0.55 and d <= maxPick * 0.9 then near[#near + 1] = k end
  end
  if #near == 0 then return nil end

  for _ = 1, 24 do
    local pi = near[math.random(#near)]
    local pickupRoute = routing.route(graph, start, pi, nil, nil, nil)
    local pick = pickupRoute and pickupRoute.length
    if pick and pick >= minPick and pick <= maxPick then
      local far = {}
      for k = 0, graph.n - 1 do
        if k ~= pi then
          local dx, dy = graph.x[k] - graph.x[pi], graph.y[k] - graph.y[pi]
          local d = math.sqrt(dx * dx + dy * dy)
          if d >= minTrip * 0.55 and d <= maxTrip * 0.9 then far[#far + 1] = k end
        end
      end
      for _2 = 1, 12 do
        if #far == 0 then break end
        local di = far[math.random(#far)]
        local tripRoute = routing.route(graph, pi, di, nil, nil, nil)
        local trip = tripRoute and tripRoute.length
        if trip and trip >= minTrip and trip <= maxTrip then
          local px, py = graph.x[pi], graph.y[pi]
          local dx, dy = graph.x[di], graph.y[di]
          local pOk, plat, plon = pcall(native.toGeo, px, py)
          local dOk, dlat, dlon = pcall(native.toGeo, dx, dy)
          if pOk and dOk and type(plat) == 'number' and type(plon) == 'number'
              and type(dlat) == 'number' and type(dlon) == 'number' then
            return {
              px = px, py = py, pz = 0, dx = dx, dy = dy, dz = 0,
              pick = pick, trip = trip, pickLat = plat, pickLon = plon,
              dropLat = dlat, dropLon = dlon,
              ptsPick = earthPathPoints(pickupRoute), pts = earthPathPoints(tripRoute),
              earth = true
            }
          end
        end
      end
    end
  end
  return nil
end

-- ------------------------------------------------------------------ orders
-- The phone asks for an order: pickup within [minPick, maxPick] metres (by road) of the car, drop-off
-- [minTrip, maxTrip] metres by road from there.
M.requestOrder = function(minPick, maxPick, minTrip, maxTrip)
  minPick = num(minPick, 150); maxPick = num(maxPick, 1800)
  minTrip = num(minTrip, 700); maxTrip = num(maxTrip, 7000)
  if clock - lastRequestAt < CFG.orderCooldown then return end
  lastRequestAt = clock
  local me = playerState()
  if not me then emit({ type = 'order', ok = false, reason = 'novehicle' }); return end

  -- Long pickup requests use EarthNG's installed regional routing packs, not map.getMap().
  if maxTrip > 10000 then
    local o = nil
    local ok = pcall(function() o = earthOrder(me, minPick, maxPick, minTrip, maxTrip) end)
    if ok and o then
      local id = nextId; nextId = nextId + 1
      o.id = id
      pending = {}
      pending[id] = o
      emit({ type = 'order', ok = true, id = id, px = o.px, py = o.py, dx = o.dx, dy = o.dy,
        pick = o.pick, trip = o.trip, pts = o.pts, ptsPick = o.ptsPick })
      return
    end
    -- Do not silently downgrade a requested long-distance order to a nearby one.
    -- The phone will retry; a missing routing pack must be visible as a failed long-order attempt.
    emit({ type = 'order', ok = false, reason = 'earthnoroute' })
    return
  end

  local nc = nodes()
  if not nc.ok then emit({ type = 'order', ok = false, reason = 'noroads' }); return end
  local near = {}
  for i = 1, nc.n do
    local dx, dy = nc.x[i] - me.x, nc.y[i] - me.y
    local d = math.sqrt(dx * dx + dy * dy)
    if d >= minPick * 0.8 and d <= maxPick * 0.85 then near[#near + 1] = i end
  end
  if #near == 0 then emit({ type = 'order', ok = false, reason = 'noroads' }); return end

  local meIdx = nearestIdx(nc, me.x, me.y)
  for _ = 1, 8 do
    local pi = near[math.random(#near)]
    local pick = routeLength(nc.ids[meIdx], nc.ids[pi])
    if pick == -1 then
      local dx, dy = nc.x[pi] - me.x, nc.y[pi] - me.y
      pick = math.sqrt(dx * dx + dy * dy) * 1.3
    end
    if pick and pick >= minPick and pick <= maxPick then
      local far = {}
      for i = 1, nc.n do
        local dx, dy = nc.x[i] - nc.x[pi], nc.y[i] - nc.y[pi]
        local d = math.sqrt(dx * dx + dy * dy)
        if d >= minTrip * 0.65 and d <= maxTrip * 0.85 then far[#far + 1] = i end
      end
      for _2 = 1, 6 do
        if #far == 0 then break end
        local di = far[math.random(#far)]
        local trip = routeLength(nc.ids[pi], nc.ids[di])
        if trip == -1 then
          local dx, dy = nc.x[di] - nc.x[pi], nc.y[di] - nc.y[pi]
          trip = math.sqrt(dx * dx + dy * dy) * 1.3
        end
        if trip and trip >= minTrip and trip <= maxTrip then
          local id = nextId; nextId = nextId + 1
          local px, py, pz = edgePoint(nc.ids[pi], nc.x[pi], nc.y[pi], nc.z[pi])
          local qx, qy, qz = edgePoint(nc.ids[di], nc.x[di], nc.y[di], nc.z[di])
          local o = { id = id, px = px, py = py, pz = pz, dx = qx, dy = qy, dz = qz, pick = pick, trip = trip }
          pending = {}
          pending[id] = o
          emit({ type = 'order', ok = true, id = id, px = o.px, py = o.py, dx = o.dx, dy = o.dy,
            pick = pick, trip = trip, pts = pathPoints(nc.ids[pi], nc.ids[di]), ptsPick = pathPoints(nc.ids[meIdx], nc.ids[pi]) })
          return
        end
      end
    end
  end
  emit({ type = 'order', ok = false, reason = 'retry' })
end

M.accept = function(id)
  id = num(id, -1)
  local o = pending[id]
  if not o then emit({ type = 'rejected', reason = 'gone' }); return end
  pending = {}
  ride = {
    phase = 'toPickup', order = o, elapsed = 0, stopT = 0, tickT = 0,
    maxWait = o.pick / 6 + 240,
    m = { dist = 0, time = 0, maxKmh = 0, harsh = 0, bumps = 0 },
    hist = {}, harshT = 0, harshCool = 0, bumpCool = 0, lastMs = nil, hinted = false
  }
  setRoute(o.px, o.py, o.pz, o.pickLat, o.pickLon)
  emit({ type = 'phase', phase = 'toPickup' })
end

local function finish(kind, extra)
  local m = ride.m
  clearRoute()
  ride = { phase = 'idle' }
  local t = { type = kind }
  if extra then for k, v in pairs(extra) do t[k] = v end end
  if m then t.dist = m.dist; t.time = m.time; t.maxKmh = m.maxKmh; t.harsh = m.harsh; t.bumps = m.bumps end
  emit(t)
end

M.cancel = function()
  pending = {}
  if ride.phase ~= 'idle' then finish('cancelled', { by = 'driver' }) end
end

M.reset = function()
  pending = {}
  if ride.phase ~= 'idle' then clearRoute(); ride = { phase = 'idle' } end
  emit({ type = 'reset' })
end

M.ping = function()
  local nc = nodes()
  emit({ type = 'hello', ok = true, roads = nc.ok, nodes = nc.n })
end

M.status = function()
  emit({ type = 'status', phase = ride.phase })
end

-- ------------------------------------------------------------------ per-frame
local function trackDriving(me, dtSim, dtReal)
  local m = ride.m
  if dtSim > 0 then
    m.dist = m.dist + me.ms * dtSim
    m.time = m.time + dtSim
  end
  if me.kmh > m.maxKmh then m.maxKmh = me.kmh end
  if dtReal <= 0 then return end

  -- bump: a lot of speed lost within a fraction of a second
  local h = ride.hist
  h[#h + 1] = { t = clock, v = me.ms }
  while #h > 2 and clock - h[1].t > CFG.bumpWindow do table.remove(h, 1) end
  local vmax = 0
  for i = 1, #h do if h[i].v > vmax then vmax = h[i].v end end
  ride.bumpCool = math.max(0, ride.bumpCool - dtReal)
  ride.harshCool = math.max(0, ride.harshCool - dtReal)
  if ride.bumpCool <= 0 and vmax * 3.6 >= 30 and (vmax - me.ms) * 3.6 >= CFG.bumpDropKmh then
    m.bumps = m.bumps + 1
    ride.bumpCool = 3.0; ride.harshCool = 2.5; ride.harshT = 0
    emit({ type = 'event', kind = 'bump' })
    return
  end

  -- hard braking
  if ride.lastMs then
    local a = (me.ms - ride.lastMs) / dtReal
    if a < -CFG.harshDecel and me.ms > 2 then
      ride.harshT = ride.harshT + dtReal
      if ride.harshT >= CFG.harshHold and ride.harshCool <= 0 then
        m.harsh = m.harsh + 1; ride.harshCool = 2.5; ride.harshT = 0
        emit({ type = 'event', kind = 'harsh' })
      end
    else
      ride.harshT = 0
    end
  end
  ride.lastMs = me.ms
end

M.onUpdate = function(dtReal, dtSim)
  dtReal = num(dtReal, 0); dtSim = num(dtSim, dtReal)
  clock = clock + dtReal
  if ride.phase == 'idle' then return end
  local me = playerState()
  if not me then return end
  local o = ride.order
  ride.elapsed = ride.elapsed + dtSim

  -- the game can drop the route (respawn, a new destination in the stock map): put ours back now and then
  if ride.target and clock - (ride.routeSetAt or 0) > 4 and routeMissing() then
    setRoute(ride.target.x, ride.target.y, ride.target.z)
  end

  local tx = ride.phase == 'toPickup' and o.px or o.dx
  local ty = ride.phase == 'toPickup' and o.py or o.dy
  local dxm, dym = tx - me.x, ty - me.y
  local d = math.sqrt(dxm * dxm + dym * dym)

  if ride.phase == 'toPickup' then
    if d <= CFG.pickRadius and me.kmh <= CFG.stopKmh then ride.stopT = ride.stopT + dtSim else ride.stopT = 0 end
    if not ride.hinted and d < 60 and me.kmh > 25 then ride.hinted = true; emit({ type = 'event', kind = 'slow' }) end
    if ride.stopT >= CFG.stopSeconds then
      ride.phase = 'toDrop'; ride.stopT = 0; ride.hinted = false; ride.elapsed = 0
      ride.m = { dist = 0, time = 0, maxKmh = 0, harsh = 0, bumps = 0 }
      ride.hist = {}; ride.lastMs = nil
      setRoute(o.dx, o.dy, o.dz, o.dropLat, o.dropLon)
      emit({ type = 'boarded' })
      return
    end
    if ride.elapsed > ride.maxWait then finish('cancelled', { by = 'passenger' }); return end
  else
    trackDriving(me, dtSim, dtReal)
    if d <= CFG.dropRadius and me.kmh <= CFG.stopKmh then ride.stopT = ride.stopT + dtSim else ride.stopT = 0 end
    if not ride.hinted and d < 60 and me.kmh > 25 then ride.hinted = true; emit({ type = 'event', kind = 'slow' }) end
    if ride.stopT >= 1.5 then finish('arrived'); return end
  end

  ride.tickT = ride.tickT + dtReal
  if ride.tickT >= CFG.tick then
    ride.tickT = 0
    local m = ride.m
    emit({ type = 'tick', phase = ride.phase, d = d, route = routeRemaining(), kmh = me.kmh, stop = ride.stopT,
           dist = m.dist, time = m.time, harsh = m.harsh, bumps = m.bumps })
  end
end

-- a new level (or leaving it): nothing carries over except the money, which lives in the phone's own data
M.onClientEndMission = function()
  nodeCache = nil
  nodeCacheSerial = nil
  earthGraphCache = nil
  earthGraphKey = nil
  pending = {}
  if ride.phase ~= 'idle' then clearRoute(); ride = { phase = 'idle' } end
  emit({ type = 'reset' })
end

local function onExtensionLoaded()
  math.randomseed(os.time() + math.floor((os.clock() * 1000) % 1000))
  math.random(); math.random(); math.random()
  log('I', 'beamphone', 'BeamPhone rides extension loaded.')
end
M.onExtensionLoaded = onExtensionLoaded

return M
