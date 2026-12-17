-- BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
-- Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
-- BeamPhone :: lua/ge/extensions/beamphone/musicScanner.lua
--
-- Extension name (derived from path by BeamNG: folders joined with "_"):
--   extensions.beamphone_musicScanner
--
-- Responsibilities:
--   * toggle the phone overlay open/closed (via guihooks -> Angular)
--   * scan the mod's own music/ folder for real audio files (no fake/hardcoded tracks)
--   * detect a matching cover image per track (song.mp3 <-> song.jpg/png) and/or a
--     folder-wide cover.jpg/cover.png
--   * send the resulting JSON track list to the UI via guihooks.trigger
--
-- The music folder lives *inside* the UI app folder on purpose:
--   ui/modules/apps/BeamPhone/music/
-- because that whole folder is already served by BeamNG's UI (CEF) at the URL
--   /ui/modules/apps/BeamPhone/music/<file>
-- (the same way app.html / app.css are served, see BeamNG UI docs). That means the
-- browser's own <audio> element can play the file directly with a normal HTTP-style
-- URL -- no extra bridge is needed for *playback*, only for *listing* the folder,
-- which JS cannot do on its own (no Node.js / fs module inside CEF).

local M = {}
M.origin = { author = 'ASPEE', url = 'https://boosty.to/aspee/donate', id = 'BP-ASPEE-A364B58F7647' }

-- Music lives in the game's USER folder (BeamNG.drive/beamphone/music/), which
-- we create automatically: it survives mod updates/re-installs, works for zipped
-- and unpacked mods alike, and is served to the UI at the same URL path.
-- The old location inside the mod is still scanned, so nothing is lost.
-- These are VFS paths (BeamNG virtual filesystem root), not real OS paths.
local USER_MUSIC_DIR = '/beamphone/music/'
local MOD_MUSIC_DIR = '/ui/modules/apps/BeamPhone/music/'
local MUSIC_DIR = MOD_MUSIC_DIR -- legacy name still used by the folder-opening fallback

local AUDIO_EXT = { mp3 = true, ogg = true, wav = true }
local IMAGE_EXT = { jpg = true, jpeg = true, png = true }

local function getExt(fileName)
  local ext = fileName:match('%.([%a%d]+)$')
  return ext and ext:lower() or nil
end

local function ensureUserMusicDir()
  pcall(function()
    if not FS:directoryExists(USER_MUSIC_DIR) then FS:directoryCreate(USER_MUSIC_DIR, true) end
  end)
end

-- Lists audio files (and matching cover images) below one folder, including
-- sub-folders. Returned file names are relative to the folder ("Album/x.mp3").
local function scanOneDir(dir, out)
  local ok, allFiles = pcall(function() return FS:findFiles(dir, '*', -1, true, false) end)
  if not ok or type(allFiles) ~= 'table' then return false end

  local rels = {}
  for _, p in ipairs(allFiles) do
    local path = tostring(p):gsub('\\', '/')
    local rel
    if path:sub(1, #dir):lower() == dir:lower() then
      rel = path:sub(#dir + 1)
    else
      rel = path:match('[Mm]usic/(.+)$') or path:match('([^/]+)$')
    end
    if rel and rel ~= '' then rels[#rels + 1] = rel end
  end

  local imagesByKey = {}
  for _, rel in ipairs(rels) do
    local ext = getExt(rel)
    if ext and IMAGE_EXT[ext] then
      imagesByKey[rel:gsub('%.[^%./]+$', ''):lower()] = rel
    end
  end

  for _, rel in ipairs(rels) do
    local ext = getExt(rel)
    if ext and AUDIO_EXT[ext] then
      local key = rel:gsub('%.[^%./]+$', ''):lower()
      out.tracks[#out.tracks + 1] = { file = rel, ext = ext, coverFile = imagesByKey[key], dir = dir }
    end
  end

  if not out.folderCover then
    for _, name in ipairs({ 'cover.jpg', 'cover.jpeg', 'cover.png' }) do
      for _, rel in ipairs(rels) do
        if rel:lower() == name then out.folderCover = rel; out.folderCoverDir = dir; break end
      end
      if out.folderCover then break end
    end
  end
  return true
end

local function realUserMusicPath()
  local p = nil
  pcall(function() p = FS:getUserPath() .. USER_MUSIC_DIR:sub(2) end)
  return p or ('BeamNG.drive' .. USER_MUSIC_DIR)
end

-- The game caches directory listings; ask it to re-read our folders so files
-- copied in while playing show up without reloading the level. (pcall: if this
-- build of the game has no such call we simply scan what it already knows.)
local function refreshFsCache(dir)
  pcall(function() FS:updateDirectoryCache(dir, true) end)
end

-- Builds a clean track list. Never invents tracks that are not actually on disk.
local function scanMusic()
  ensureUserMusicDir()
  refreshFsCache(USER_MUSIC_DIR)
  refreshFsCache(MOD_MUSIC_DIR)
  local out = { tracks = {}, folderCover = nil }
  local okUser = scanOneDir(USER_MUSIC_DIR, out)
  local okMod = scanOneDir(MOD_MUSIC_DIR, out)

  if not okUser and not okMod then
    log('E', 'beamphone', 'Could not read any music folder')
    guihooks.trigger('beamPhoneMusicList', { tracks = {}, musicDir = USER_MUSIC_DIR, displayPath = realUserMusicPath(), error = 'scan_failed' })
    return
  end

  -- Stable, predictable order (alphabetical by file name).
  table.sort(out.tracks, function(a, b) return a.file:lower() < b.file:lower() end)

  guihooks.trigger('beamPhoneMusicList', {
    tracks = out.tracks,
    musicDir = USER_MUSIC_DIR,
    displayPath = realUserMusicPath(),
    folderCover = out.folderCover,
    folderCoverDir = out.folderCoverDir,
  })
end

-- Called by the JS side (bngApi.engineLua) whenever it needs a fresh scan,
-- e.g. once when the phone/music app is first opened. We deliberately do NOT
-- poll this on a timer (see performance requirement: no needless heavy loops).
M.requestMusicScan = function()
  scanMusic()
end

-- Bound to the custom keybind action (see core/input/actions/beamphone_actions.json)
M.toggle = function()
  guihooks.trigger('beamPhoneToggle')
end

-- Real vehicle + world data for the Maps and Clock apps. Everything here is
-- read from actual game state -- nothing is invented. If a particular piece
-- of data isn't available (e.g. no player vehicle, or this BeamNG version
-- doesn't expose time-of-day the way we expect), that field is simply omitted
-- rather than faked, and the UI shows an honest "unavailable" state for it.
-- Remembers the last vehicle we had real telemetry for, so the "Моя машина"
-- screen can keep showing its name/colour after the player steps out --
-- engine/lights controls still require an actual live vehicle, but the
-- display itself doesn't need to go blank just because you got out.
M.lastVehicleInfo = nil
M.lastVehId = nil -- id of the last real car the player drove (for remote control on foot)

-- Posted speed limit (m/s) of the road segment nearest to pos, from the map's
-- own road network data. nil when the road has no limit or we're off-road.
local function getSpeedLimit(pos)
  if not (map and map.findClosestRoad and map.getMap) then return nil end
  local ok, n1, n2, dist = pcall(map.findClosestRoad, pos)
  if not ok or not n1 or not n2 then return nil end
  local okm, md = pcall(map.getMap)
  local nodes = okm and md and md.nodes
  if not nodes or not nodes[n1] then return nil end
  if dist and dist > (nodes[n1].radius or 4) + 6 then return nil end
  local link = nodes[n1].links and nodes[n1].links[n2]
  if not link and nodes[n2] and nodes[n2].links then link = nodes[n2].links[n1] end
  if type(link) == 'table' and type(link.speedLimit) == 'number' and link.speedLimit > 0 then
    return link.speedLimit
  end
  return nil
end

local getRememberedVehicle
local function isRealVehicle(veh)
  if not veh then return false end
  local okJ, jb = pcall(function() return veh:getJBeamFilename() end)
  if okJ and type(jb) == 'string' and jb:lower():find('unicycle', 1, true) then return false end
  return true
end

-- The last real car the player drove, if it still exists in the world.
getRememberedVehicle = function()
  if not M.lastVehId then return nil end
  local ok, veh = pcall(function() return be and be:getObjectByID(M.lastVehId) end)
  if ok and veh and isRealVehicle(veh) then return veh end
  return nil
end

-- The car the phone controls: the one you're driving, or -- when you're on
-- foot (pressed F) -- the last car you drove.
local function getControlVehicle()
  local ok, veh = pcall(function() return be and be:getPlayerVehicle(0) end)
  if ok and isRealVehicle(veh) then return veh end
  return getRememberedVehicle()
end

-- Engine state of the controlled car (also when the player is on foot), used by
-- the phone to raise "car started" notifications. The engine state lives in the
-- car's own VM, so we ask it and it answers back through onVehState().
M.requestVehState = function()
  local veh = getControlVehicle()
  local okId, id = false, nil
  if veh then okId, id = pcall(function() return veh:getID() end) end
  if not (veh and okId and id) then
    guihooks.trigger('beamPhoneVehState', { has = false })
    return
  end
  pcall(function()
    veh:queueLuaCommand([==[
      local r = ((electrics.values.engineRunning or 0) > 0.5) or ((electrics.values.rpm or 0) > 300)
      obj:queueGameEngineLua("extensions.beamphone_musicScanner.onVehState(]==] .. id .. [==[," .. tostring(r) .. ")")
    ]==])
  end)
end

M.onVehState = function(id, running)
  local name
  pcall(function()
    local vd = core_vehicle_manager and core_vehicle_manager.getVehicleData and core_vehicle_manager.getVehicleData(id)
    if vd and vd.vdata and vd.vdata.information then name = vd.vdata.information.name end
  end)
  if not name and M.lastVehicleInfo and M.lastVehId == id then name = M.lastVehicleInfo.vehicleName end
  if not name then
    pcall(function()
      local v = be:getObjectByID(id)
      name = v and v:getJBeamFilename()
    end)
  end
  guihooks.trigger('beamPhoneVehState', { has = true, id = id, engineOn = running and true or false, name = name })
end

M.requestTelemetry = function()
  local result = { ok = false }

  local okVeh, veh = pcall(function() return be and be:getPlayerVehicle(0) end)
  -- When the player is on foot BeamNG returns the walking-character pseudo
  -- vehicle ("unicycle"), not nil. Don't treat it as a real car.
  if okVeh and veh then
    local okJ, jb = pcall(function() return veh:getJBeamFilename() end)
    if okJ and type(jb) == 'string' and jb:lower():find('unicycle', 1, true) then
      veh = nil
    end
  end
  if okVeh and veh then
    local okPos, pos = pcall(function() return veh:getPosition() end)
    local okVel, vel = pcall(function() return veh:getVelocity() end)
    local okDir, dir = pcall(function() return veh:getDirectionVector() end)

    if okPos and pos then
      result.position = { x = pos.x, y = pos.y, z = pos.z }
      local okLim, lim = pcall(getSpeedLimit, pos)
      if okLim and lim then result.speedLimitKmh = lim * 3.6 end
    end
    if okVel and vel then
      local speedMs = math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z)
      result.speedKmh = speedMs * 3.6
    end
    if okDir and dir then
      -- Heading in degrees, 0 = the map's "north" (Y+) axis. This is an
      -- approximation based on the vehicle's forward vector, good enough for
      -- a compass-style readout.
      result.headingDeg = (math.deg(math.atan(dir.x, dir.y)) + 360) % 360
      result.dirX = dir.x
      result.dirY = dir.y
    end

    -- Best-effort vehicle display name (e.g. "Gavril D-Series"). If this
    -- BeamNG version doesn't expose it the way we expect, we simply omit it.
    local okInfo, vdata = pcall(function()
      return core_vehicle_manager and core_vehicle_manager.getPlayerVehicleData and core_vehicle_manager.getPlayerVehicleData()
    end)
    if okInfo and vdata and vdata.vdata and vdata.vdata.information and vdata.vdata.information.name then
      result.vehicleName = vdata.vdata.information.name
    end
    if not result.vehicleName then
      local okJbeam, jbeamName = pcall(function() return veh:getJBeamFilename() end)
      if okJbeam and jbeamName then result.vehicleName = jbeamName end
    end

    -- Best-effort paint color.
    local okColor, colorVec = pcall(function() return veh:getColor() end)
    if okColor and colorVec then
      local r = colorVec.x or colorVec.r
      local g = colorVec.y or colorVec.g
      local b = colorVec.z or colorVec.b
      if r and g and b then result.color = { r = r, g = g, b = b } end
    end

    result.ok = true
    result.controllable = true
    local okId, vid = pcall(function() return veh:getID() end)
    if okId and vid then M.lastVehId = vid end
    M.lastVehicleInfo = { vehicleName = result.vehicleName, color = result.color }
  elseif M.lastVehicleInfo and M.lastVehId and not getRememberedVehicle() then
    -- the car we remembered no longer exists (deleted / level changed)
    M.lastVehicleInfo = nil
    M.lastVehId = nil
  elseif M.lastVehicleInfo then
    -- No live vehicle right now (player got out) -- still show the last
    -- known car's name/colour instead of a blank screen. result.ok stays
    -- false so the UI knows position/speed/controls aren't live.
    result.vehicleName = M.lastVehicleInfo.vehicleName
    result.color = M.lastVehicleInfo.color
    result.remembered = true
    result.controllable = true -- engine/lights/trunk still work from outside
  end

  local okLevel, levelId = pcall(function() return getCurrentLevelIdentifier and getCurrentLevelIdentifier() end)
  if okLevel and levelId then
    result.level = levelId
  end

  local okTod, tod = pcall(function()
    return core_environment and core_environment.getTimeOfDay and core_environment.getTimeOfDay()
  end)
  if okTod and tod and tod.time then
    result.timeOfDayFraction = tod.time -- 0.0-1.0; 0 = NOON, 0.5 = midnight (the UI adds 12 h)
  end

  guihooks.trigger('beamPhoneTelemetry', result)
end

-- Called by the "Моя машина" app. Best-effort: BeamNG vehicles run their own
-- Lua VM for electrics, so we can only *ask* the vehicle to react via
-- queueLuaCommand -- exactly how mods commonly toggle fog lights/lightbars.
-- If a given vehicle doesn't implement a command (rare/custom vehicles),
-- this silently does nothing rather than erroring.
--
-- Real BeamNG ignition has 4 states: 0=Off, 1=Accessory, 2=On, 3=Starter
-- engaged (this is confirmed straight from BeamNG's own developer posts
-- about the ignition system rework). "Завести" therefore needs TWO stages:
-- first press moves to ignition-on (2), a second press while already on
-- engages the starter (3) to actually start the engine.
M.vehicleAction = function(action)
  local veh = getControlVehicle()
  if not veh then return end

  local function send(cmd) pcall(function() veh:queueLuaCommand(cmd) end) end

  if action == 'lights' then
    -- read the real state inside the car so it also works from outside
    send("local s = (electrics.values.lights_state or 0); electrics.setLightsState(s == 0 and 1 or 0)")
  elseif action == 'hazard' then
    send("electrics.toggle_warn_signal()")
  elseif action == 'engine_start' then
    -- ignition: 0 off, 1 accessory, 2 on, 3 starter. Stage 1 -> on, stage 2 -> crank,
    -- nothing if the engine already runs.
    send([==[
      local lvl = electrics.values.ignitionLevel or 0
      local running = (electrics.values.engineRunning or 0) > 0.5
      if lvl < 2 then electrics.setIgnitionLevel(2)
      elseif not running then electrics.setIgnitionLevel(3) end
    ]==])
  elseif action == 'engine_stop' then
    send("electrics.setIgnitionLevel(0)")
  elseif action == 'trunk' then
    -- Strategy inside the car's own VM (controller names differ per car):
    --  1) known coupler controller names
    --  2) any controller whose name/file/group looks like trunk/tailgate/hatch
    --  3) the car's own input actions (jbeam inputActions) that look like a trunk
    --  4) weaker match ("rear", not a door)
    send([==[
      local function report(ok, info)
        obj:queueGameEngineLua("guihooks.trigger('beamPhoneActionResult', {action='trunk', ok=" .. tostring(ok) .. ", names=" .. dumps(info or {}) .. "})")
      end
      -- getControllerSafe never returns nil: for an unknown name it returns a dummy
      -- "nilController" whose calls do nothing. So only try names the car really has.
      local exists = {}
      do
        local okL, lst = pcall(function() return v.data.controller end)
        if okL and type(lst) == 'table' then
          for _, e in pairs(lst) do
            if type(e) == 'table' then
              if e.name then exists[e.name] = true end
              if e.fileName then exists[e.fileName] = true end
            end
          end
        end
      end
      local function try(n)
        if not exists[n] then return false end
        local ok, c = pcall(controller.getControllerSafe, n)
        if ok and c then
          if c.toggleGroup then local o = pcall(c.toggleGroup) return o end
          if c.toggle then local o = pcall(c.toggle) return o end
        end
        return false
      end
      local known = {'trunkCoupler','tailgateCoupler','hatchCoupler','liftgateCoupler','bootCoupler',
                     'trunk_coupler','tailgate_coupler','hatch_coupler','rearDoorCoupler',
                     'trunkLatchCoupler','tailgateLatchCoupler','tailgateCouplerUpper'}
      for _, n in ipairs(known) do if try(n) then report(true) return end end

      local strong = {'trunk','tailgate','hatch','liftgate','boot','decklid','gate'}
      local function has(str, list)
        str = (str or ''):lower()
        for _, w in ipairs(list) do if str:find(w, 1, true) then return true end end
        return false
      end
      local function bad(str)
        str = (str or ''):lower()
        return str:find('hood',1,true) or str:find('spare',1,true) or str:find('bonnet',1,true)
      end

      local seen, weak = {}, {}
      local okList, list = pcall(function() return v.data.controller end)
      if okList and type(list) == 'table' then
        for _, e in pairs(list) do
          if type(e) == 'table' then
            local n = e.name or e.fileName
            local hay = tostring(e.name or '') .. ' ' .. tostring(e.fileName or '') .. ' ' .. tostring(e.groupType or '') .. ' ' .. tostring(e.type or '')
            if type(n) == 'string' then
              seen[#seen + 1] = n
              if not bad(hay) then
                if has(hay, strong) then
                  if try(n) then report(true) return end
                elseif hay:lower():find('rear', 1, true) and not hay:lower():find('door', 1, true) then
                  weak[#weak + 1] = n
                end
              end
            end
          end
        end
      end

      local okIA, ia = pcall(function() return v.data.inputActions end)
      if okIA and type(ia) == 'table' then
        for k, a in pairs(ia) do
          seen[#seen + 1] = 'action:' .. tostring(k)
          local title = type(a) == 'table' and tostring(a.title or '') or ''
          if (has(tostring(k), strong) or has(title, strong)) and not bad(tostring(k) .. title) and type(a) == 'table' and type(a.onDown) == 'string' then
            local f = loadstring(a.onDown)
            if f then local o = pcall(f) if o then report(true) return end end
          end
        end
      end

      for _, n in ipairs(weak) do if try(n) then report(true) return end end
      report(false, seen)
    ]==])
  end
end

-- Opens the music folder in the OS file manager. We cannot know from Lua which
-- of the game's folder-opening calls works on a given system, so every press
-- uses the next method in turn (and tells the UI which one and which path):
--   1 virtual path, 2 real path with /, 3 real path with \, 4 Windows `start`
local folderTry = 0

M.openMusicFolder = function()
  ensureUserMusicDir()
  local existsUser = false
  pcall(function() existsUser = FS:directoryExists(USER_MUSIC_DIR) end)
  -- prefer the (auto-created) user folder; if it could not be made, open the
  -- folder inside the mod, which is also scanned and certainly exists
  local vfs = existsUser and USER_MUSIC_DIR or MOD_MUSIC_DIR
  local real = nil
  pcall(function()
    if existsUser then real = FS:getUserPath() .. USER_MUSIC_DIR:sub(2)
    else real = FS:getFileRealPath(MOD_MUSIC_DIR) end
  end)
  if type(real) ~= 'string' or real == '' then real = nil end
  local fwd = real and (real:gsub('\\', '/')) or nil
  local back = real and (real:gsub('/', '\\')) or nil

  folderTry = (folderTry % 4) + 1
  local ok, err = false, nil
  if folderTry == 1 then
    ok, err = pcall(function() Engine.Platform.exploreFolder(vfs) end)
  elseif folderTry == 2 and fwd then
    ok, err = pcall(function() Engine.Platform.exploreFolder(fwd) end)
  elseif folderTry == 3 and back then
    ok, err = pcall(function() Engine.Platform.exploreFolder(back) end)
  elseif folderTry == 4 and back and back:match('^%a:') and os and os.execute then
    ok, err = pcall(function() os.execute('start "" "' .. back .. '"') end)
  end
  log('I', 'beamphone', 'openMusicFolder try=' .. folderTry .. ' exists=' .. tostring(existsUser) ..
    ' vfs=' .. tostring(vfs) .. ' real=' .. tostring(real) .. ' ok=' .. tostring(ok) .. ' err=' .. tostring(err))
  guihooks.trigger('beamPhoneFolder', { path = back or real or vfs, method = folderTry, ok = ok })
end

-- Opens one of the author's pages in the desktop browser. Only the author's own links are allowed (and only
-- plain URL characters), so this can never be used to open arbitrary sites or to run anything.
-- The game has no single documented call for this, so the known ones are tried in turn until one works:
--   1. the global openWebBrowser(url) that the game's own UI uses for its "open in browser" buttons
--   2. Engine.Platform.openBrowser / openURL / openUrl, if this build has one
--   3. the Windows shell ("start") as the last resort
-- When nothing works the phone is told (ok=false) and falls back to copying the link.
local function urlAllowed(url)
  if type(url) ~= 'string' or #url > 200 then return false end
  if not url:match('^[%w:/%._~%?#=&%%%-]+$') then return false end
  return url:sub(1, 18) == 'https://boosty.to/' or url == 'https://t.me/beamphone'
end

M.openUrl = function(url)
  local ok, how = false, 'none'
  if urlAllowed(url) then
    if type(openWebBrowser) == 'function' then
      ok = pcall(openWebBrowser, url)
      if ok then how = 'openWebBrowser' end
    end
    if not ok and Engine and Engine.Platform then
      for _, fname in ipairs({ 'openBrowser', 'openURL', 'openUrl' }) do
        local f = Engine.Platform[fname]
        if type(f) == 'function' then
          ok = pcall(f, url)
          if ok then how = 'Engine.Platform.' .. fname; break end
        end
      end
    end
    if not ok and os and type(os.execute) == 'function' then
      local okc, r = pcall(os.execute, 'start "" "' .. url .. '"')
      ok = okc and (r == 0 or r == true)
      if ok then how = 'os.execute' end
    end
  end
  log('I', 'beamphone', 'openUrl ' .. tostring(url) .. ' -> ' .. tostring(ok) .. ' via ' .. how)
  guihooks.trigger('beamPhoneOpenUrl', { ok = ok, url = url, how = how })
end

-- Best-effort preparation for the game's native navigator map: the in-car
-- navigation screens are fed by the game's navigation UI extension.
M.prepareNativeMap = function()
  local ok, err = pcall(function() extensions.load('ui_uinavi') end)
  log('I', 'beamphone', 'prepareNativeMap ui_uinavi load: ' .. tostring(ok) .. ' ' .. tostring(err or ''))
end

-- ---------------------------------------------------------------------
-- Weather & time of day (real game state through core_environment).
-- Time of day in BeamNG: 0 = noon, 0.5 = midnight. We advance time
-- ourselves while a flow speed is set, so it doesn't depend on the game's
-- internal play flag (which behaves differently between game versions).
-- ---------------------------------------------------------------------
local DAY_SECONDS = 1800 -- one in-game day at x1
local flow = { speed = 0, acc = 0 }

local function num(v) return type(v) == 'number' and v == v and v or nil end

local function getTod()
  if core_environment and core_environment.getTimeOfDay then
    local ok, tod = pcall(core_environment.getTimeOfDay)
    if ok and type(tod) == 'table' and num(tod.time) then return tod end
  end
  return nil
end

local function setTime(t, play)
  local tod = getTod()
  if not tod or not core_environment or not core_environment.setTimeOfDay then return end
  local nt = {}
  for k, v in pairs(tod) do nt[k] = v end
  nt.time = t % 1
  if play ~= nil then nt.play = play end
  pcall(core_environment.setTimeOfDay, nt)
end

local function getEnvState()
  if core_environment and core_environment.getState then
    local ok, st = pcall(core_environment.getState)
    if ok and type(st) == 'table' then return st end
  end
  return nil
end

local function setEnvStateKey(key, value)
  if not (core_environment and core_environment.getState and core_environment.setState) then return false end
  return pcall(function()
    local st = core_environment.getState()
    st[key] = value
    core_environment.setState(st)
  end)
end

local function readEnvValue(key, getter)
  if core_environment and core_environment[getter] then
    local ok, v = pcall(core_environment[getter])
    if ok and num(v) then return v end
  end
  local st = getEnvState()
  if st and num(st[key]) then return st[key] end
  return nil
end

M.requestEnv = function()
  local out = { ok = false }
  local tod = getTod()
  if tod then
    out.ok = true
    out.time = tod.time
    out.flowSpeed = flow.speed
  end
  out.cloudCover = readEnvValue('cloudCover', 'getCloudCover')
  out.windSpeed = readEnvValue('windSpeed', 'getWindSpeed')
  local st = getEnvState()
  if st and num(st.fogDensity) then
    out.fogDensity = st.fogDensity
  elseif core_environment and core_environment.getFogDensity then
    local ok, v = pcall(core_environment.getFogDensity)
    if ok and num(v) then out.fogDensity = v * 1000 end
  end
  out.rain = readEnvValue('precipitation', 'getPrecipitation')
  guihooks.trigger('beamPhoneEnv', out)
end

-- hour: 0-24 clock hour
M.setHour = function(hour)
  hour = tonumber(hour)
  if not hour then return end
  setTime(((hour - 12) / 24) % 1)
end

-- speed: 0 = paused, otherwise a multiplier of the default day length
M.setTimeFlow = function(speed)
  speed = tonumber(speed) or 0
  flow.speed = math.max(0, math.min(120, speed))
  flow.acc = 0
  local tod = getTod()
  if tod then setTime(tod.time, false) end -- stop the game's own flow so time isn't counted twice
end

M.setWeather = function(key, value)
  value = tonumber(value)
  if not value then return end
  if key == 'clouds' then
    value = math.max(0, math.min(3, value))
    if core_environment and core_environment.setCloudCover then pcall(core_environment.setCloudCover, value) end
    setEnvStateKey('cloudCover', value)
  elseif key == 'wind' then
    value = math.max(0, math.min(3, value))
    if core_environment and core_environment.setWindSpeed then pcall(core_environment.setWindSpeed, value) end
    setEnvStateKey('windSpeed', value)
  elseif key == 'fog' then
    value = math.max(0, math.min(60, value))
    if not setEnvStateKey('fogDensity', value) and core_environment and core_environment.setFogDensity then
      pcall(core_environment.setFogDensity, value / 1000)
    end
  elseif key == 'rain' then
    value = math.max(0, math.min(5000, math.floor(value)))
    if core_environment and core_environment.setPrecipitation then pcall(core_environment.setPrecipitation, value) end
    setEnvStateKey('precipitation', value)
  end
end

local PRESETS = {
  clear  = { clouds = 0.05, fog = 0.2, wind = 0.3, rain = 0 },
  cloudy = { clouds = 1.8,  fog = 0.4, wind = 0.6, rain = 0 },
  rain   = { clouds = 2.6,  fog = 1.5, wind = 1.0, rain = 2000 },
  fog    = { clouds = 1.2,  fog = 25,  wind = 0.1, rain = 0 },
}

M.setWeatherPreset = function(name)
  local p = PRESETS[name]
  if not p then return end
  for k, v in pairs(p) do M.setWeather(k, v) end
end

-- Called by the game every frame for loaded extensions; cheap when idle.
-- ---------------------------------------------------------------------
-- Real-time streams, pushed to the UI ~30x per second while enabled:
--   pose     : player car position/heading/velocity (smooth navigator map)
--   listener : camera + car basis vectors (spatial audio placement)
-- ---------------------------------------------------------------------
local stream = { pose = false, listener = false, acc = 0 }

M.setStreams = function(pose, listener)
  stream.pose = (pose == true)
  stream.listener = (listener == true)
  stream.acc = 0
end

local function v3(v) return { v.x, v.y, v.z } end

-- Are any of the car's doors open? Asked inside the vehicle (electrics live
-- there); the answer comes back through setDoorsOpen. Used so music leaks out
-- of the car clearly when you look at it from outside with a door open.
local doors = { open = false, nextAsk = 0 }

M.setDoorsOpen = function(open)
  doors.open = (open == true)
end

local function askDoors(veh)
  pcall(function()
    veh:queueLuaCommand([==[
      local open = false
      local ev = electrics and electrics.values
      if ev then
        for k, v in pairs(ev) do
          if type(k) == 'string' and type(v) == 'number' and v ~= 0 then
            local l = k:lower()
            if l:find('door') and (l:find('notattached') or l:find('open') or l:find('ajar')) then open = true break end
          end
        end
      end
      obj:queueGameEngineLua('extensions.beamphone_musicScanner.setDoorsOpen(' .. tostring(open) .. ')')
    ]==])
  end)
end

local function getCameraBasis()
  local p, f, u
  if core_camera then
    pcall(function() p = core_camera.getPosition() end)
    pcall(function() f = core_camera.getForward() end)
    pcall(function() u = core_camera.getUp() end)
    if p and not f then
      pcall(function()
        local q = core_camera.getQuat()
        f = q * vec3(0, 1, 0)
        u = q * vec3(0, 0, 1)
      end)
    end
  end
  if not p then pcall(function() p = getCameraPosition() end) end
  if p and not f then pcall(function() f = getCameraForward() end) end
  if p and f and not u then u = vec3(0, 0, 1) end
  return p, f, u
end

-- The music belongs to the last CAR the player sat in: stepping out (the walking unicycle) leaves the sound on that car,
-- so it gets quieter as you walk away, instead of following you around.
local lastCarId = nil
local function isWalker(v)
  local j = nil
  pcall(function() j = v.jbeam end)
  if j == nil then pcall(function() j = v:getJBeamFilename() end) end
  return j == 'unicycle'
end

local function pushStreams()
  local ok, veh = pcall(function() return be and be:getPlayerVehicle(0) end)
  if not ok or not veh then return end
  local pos = veh:getPosition()
  local dir = veh:getDirectionVector()
  -- which object is "the car" for the speakers
  local car = veh
  if isWalker(veh) then
    if lastCarId then
      local okc, cv = pcall(function() return be:getObjectByID(lastCarId) end)
      if okc and cv then car = cv else lastCarId = nil end
    end
  else
    pcall(function() lastCarId = veh:getID() end)
  end
  if stream.pose then
    local vx, vy = 0, 0
    pcall(function() local v = veh:getVelocity(); vx, vy = v.x, v.y end)
    guihooks.trigger('beamPhonePose', { x = pos.x, y = pos.y, dx = dir.x, dy = dir.y, vx = vx, vy = vy })
  end
  if stream.listener then
    local cp, cf, cu = getCameraBasis()
    if cp and cf and cu then
      local up = nil
      local cpos, cdir = pos, dir
      if car ~= veh then pcall(function() cpos = car:getPosition(); cdir = car:getDirectionVector() end) end
      pcall(function() up = car:getDirectionVectorUp() end)
      doors.nextAsk = doors.nextAsk - 1
      if doors.nextAsk <= 0 then doors.nextAsk = 8; askDoors(car) end -- ~4x per second
      guihooks.trigger('beamPhoneListener', {
        cam = v3(cp), f = v3(cf), u = v3(cu),
        car = v3(cpos), cf = v3(cdir), cu = up and v3(up) or { 0, 0, 1 },
        doors = doors.open,
      })
    end
  end
end

-- ---------------------------------------------------------------------
-- Crash detection. Measured in GAME time (dtSim), so slow motion cannot fool it, on the horizontal speed
-- only (landing from a jump must not look like hitting a wall).
-- A crash = the player's car was doing >= 40 km/h and lost >= `dropKmh` of speed within `windowSec`.
-- Resets (R), teleports, respawns, switching cars and the first seconds after loading are ignored.
-- ---------------------------------------------------------------------
local crash = {
  enabled = true,
  dropKmh = 30,
  windowSec = 0.3,
  minSpeedKmh = 40,
  buf = {},          -- {t, v} samples of the last ~0.6 s of game time
  t = 0,
  vehId = nil,
  lastPos = nil,
  grace = 3.0,       -- seconds of game time to ignore after loading / switching / teleporting
  cooldown = 0,      -- seconds of real time after a trigger
  alertUp = false,   -- the phone is showing the crash screen / call right now
  dmgPeak = nil,     -- highest damage value seen since the trigger
  dmgT = 0,
}

local function crashClear()
  crash.buf = {}
  crash.lastPos = nil
end

-- The player reset / repaired / respawned the car: a running crash alert is over and the detector waits for the
-- next crash.
local function crashResetSeen()
  crash.cooldown = 0
  if crash.alertUp then
    crash.alertUp = false
    crash.dmgPeak = nil
    guihooks.trigger('beamPhoneCrashDismiss', {})
  end
end

local function crashStep(dtReal, dtSim)
  if crash.cooldown > 0 then crash.cooldown = crash.cooldown - dtReal end
  if not crash.enabled then return end
  dtSim = tonumber(dtSim) or 0
  if dtSim <= 0 then return end                         -- paused
  local veh = be and be:getPlayerVehicle(0)
  if not veh then crashClear(); crash.vehId = nil; return end
  local okV, vel = pcall(function() return veh:getVelocity() end)
  local okP, pos = pcall(function() return veh:getPosition() end)
  if not (okV and okP and vel and pos) then return end
  local id = veh:getID()
  crash.t = crash.t + dtSim
  if crash.grace > 0 then crash.grace = crash.grace - dtSim end

  if id ~= crash.vehId then                             -- switched / respawned car
    crash.vehId = id; crashClear(); crash.grace = 3.0
    crashResetSeen()
    crash.lastPos = { x = pos.x, y = pos.y, z = pos.z }
    return
  end

  local speedKmh = math.sqrt(vel.x * vel.x + vel.y * vel.y) * 3.6
  -- a jump in position that the speed cannot explain = reset / teleport / recovery: forget everything
  if crash.lastPos then
    local dx, dy, dz = pos.x - crash.lastPos.x, pos.y - crash.lastPos.y, pos.z - crash.lastPos.z
    local moved = math.sqrt(dx * dx + dy * dy + dz * dz)
    local reach = (speedKmh / 3.6 + 15) * dtSim + 1.5
    if moved > reach then crashClear(); crash.grace = 1.5; crashResetSeen() end
  end
  crash.lastPos = { x = pos.x, y = pos.y, z = pos.z }

  -- a car that goes from fast to (almost) standing within ONE frame was reset / recovered in place, not crashed:
  -- real wrecks lose their speed over several frames while the body crumples
  local prev = crash.buf[#crash.buf]
  if prev and dtSim <= 0.04 and prev.v >= 40 and speedKmh <= 3 and (prev.v - speedKmh) >= prev.v * 0.95 then
    crashClear(); crash.grace = 1.5
    crashResetSeen()
    return
  end

  -- while the alert is up, watch the car's damage: a repair brings it back down to (almost) nothing
  if crash.alertUp then
    crash.dmgT = crash.dmgT + dtReal
    if crash.dmgT >= 0.4 then
      crash.dmgT = 0
      pcall(function()
        veh:queueLuaCommand('obj:queueGameEngineLua("extensions.beamphone_musicScanner.crashDamage(" .. tostring(beamstate.damage or 0) .. ")")')
      end)
    end
  end

  local buf = crash.buf
  buf[#buf + 1] = { t = crash.t, v = speedKmh }
  while #buf > 1 and (crash.t - buf[1].t) > 0.6 do table.remove(buf, 1) end
  if crash.grace > 0 or crash.cooldown > 0 then return end

  local vmax = 0
  for i = 1, #buf do
    if (crash.t - buf[i].t) <= crash.windowSec and buf[i].v > vmax then vmax = buf[i].v end
  end
  if vmax >= crash.minSpeedKmh and (vmax - speedKmh) >= crash.dropKmh then
    crash.cooldown = 60
    crash.alertUp = true; crash.dmgPeak = nil; crash.dmgT = 0
    crashClear()
    guihooks.trigger('beamPhoneCrash', { speed = math.floor(vmax + 0.5), drop = math.floor(vmax - speedKmh + 0.5) })
  end
end

-- vehicle -> Lua: current damage of the player's car (only polled while the alert is up)
M.crashDamage = function(d)
  d = tonumber(d)
  if not d or not crash.alertUp then return end
  if not crash.dmgPeak or d > crash.dmgPeak then crash.dmgPeak = d end
  if crash.dmgPeak > 0 and d < crash.dmgPeak * 0.3 then crashResetSeen() end
end

-- UI -> Lua: the crash screen / call is over (cancelled, hung up or dismissed)
M.crashFlowEnded = function()
  crash.alertUp = false
  crash.dmgPeak = nil
end

-- UI -> Lua: on/off and sensitivity (km/h of speed lost in 0.3 s)
M.setCrashDetect = function(on, dropKmh)
  crash.enabled = (on ~= false)
  local d = tonumber(dropKmh)
  if d and d >= 10 and d <= 80 then crash.dropKmh = d end
end

-- the flashlight (defined further down) is updated from onUpdate, so its names must exist before it
local flash = { on = false, obj = nil, lvl = 0, applied = -1 }
local flashUpdate, flashDrop

-- Flashlight tuning. brightness is the main knob (the old value, 8, burned the road out to white).
-- A small innerAngle with a wide outerAngle makes the beam fade out smoothly instead of ending in a hard circle.
local FLASH = {
  color = '1 0.96 0.9 1',
  -- the main beam: dim, and a wide cone with almost no full-strength core, so it dies out smoothly
  brightness = 0.55,  -- lower = dimmer (it was 8, then 1.5)
  range = 40,         -- metres
  innerAngle = 2,     -- degrees of the full-strength core
  outerAngle = 62,    -- degrees where the beam has faded away completely
  -- a soft glow right around the phone's owner, so the light spreads to the nearby ground and walls
  glowBrightness = 0.28,
  glowRadius = 7,     -- metres
  fadeSeconds = 0.25  -- switching on / off fades instead of popping
}

local ymWatch = { enabled = false, acc = 0, lastSeq = -1, alive = false }

M.onUpdate = function(dtReal, dtSim)
  local dtr = tonumber(dtReal) or 0
  crashStep(dtr, dtSim)
  if (flash.on or flash.lvl > 0) and flashUpdate then flashUpdate(dtr) end
  if ymWatch.enabled then
    ymWatch.acc = ymWatch.acc + dtr
    if ymWatch.acc >= (ymWatch.alive and 0.5 or 3.0) then
      ymWatch.acc = 0
      if M.pollYandexState then pcall(M.pollYandexState, false) end
    end
  end
  if stream.pose or stream.listener then
    stream.acc = stream.acc + dtr
    if stream.acc >= 0.033 then
      stream.acc = 0
      pcall(pushStreams)
    end
  end
  if flow.speed <= 0 then return end
  local dt = tonumber(dtSim) or tonumber(dtReal) or 0
  if dt <= 0 then return end -- game paused: time stops too
  flow.acc = flow.acc + dt
  if flow.acc < 0.1 then return end
  local tod = getTod()
  if tod then
    setTime(tod.time + (flow.speed / DAY_SECONDS) * flow.acc, false)
  end
  flow.acc = 0
end

-- ---------------------------------------------------------------------
-- Map: the level's real road network, as flat segments [x1,y1,x2,y2,width,...]
-- (cached per level), and the route currently set in the game's own
-- navigation (set a destination with the in-game map, M).
-- ---------------------------------------------------------------------
local mapCache = nil
local lastRouteKey = nil

local function r1(v) return math.floor(v * 10 + 0.5) / 10 end

local function buildMapSegments()
  local segs = {}
  local ok = pcall(function()
    local md = map.getMap()
    local nodes = md and md.nodes
    if not nodes then return end
    for id, n in pairs(nodes) do
      local sid = tostring(id)
      for id2, link in pairs(n.links or {}) do
        local n2 = nodes[id2]
        if n2 and sid < tostring(id2) then
          local drv = (type(link) == 'table' and link.drivability) or 1
          if drv > 0.25 then
            local w = (n.radius or 3) + (n2.radius or 3)
            segs[#segs + 1] = r1(n.pos.x);  segs[#segs + 1] = r1(n.pos.y)
            segs[#segs + 1] = r1(n2.pos.x); segs[#segs + 1] = r1(n2.pos.y)
            segs[#segs + 1] = r1(w)
          end
        end
      end
    end
  end)
  return segs, ok
end

M.requestMap = function()
  if not mapCache or #mapCache.segs == 0 then
    local segs, ok = buildMapSegments()
    mapCache = { segs = segs, ok = ok }
  end
  guihooks.trigger('beamPhoneMap', { segs = mapCache.segs, ok = mapCache.ok })
end

M.requestRoute = function()
  local ok, path = pcall(function()
    return core_groundMarkers and core_groundMarkers.routePlanner and core_groundMarkers.routePlanner.path
  end)
  if not ok or type(path) ~= 'table' or #path < 2 then
    if lastRouteKey ~= 'none' then
      lastRouteKey = 'none'
      guihooks.trigger('beamPhoneRoute', { pts = {}, key = 'none' })
    end
    return
  end
  local n = #path
  local step = math.max(1, math.floor(n / 500))
  local pts = {}
  for i = 1, n do
    if (i - 1) % step == 0 or i == n then
      local p = path[i] and path[i].pos
      if p then pts[#pts + 1] = r1(p.x); pts[#pts + 1] = r1(p.y) end
    end
  end
  local total = path[1] and type(path[1].distToTarget) == 'number' and path[1].distToTarget or nil
  local key = #pts .. ':' .. tostring(pts[#pts - 1]) .. ':' .. tostring(pts[#pts])
  lastRouteKey = key
  guihooks.trigger('beamPhoneRoute', { pts = pts, total = total, key = key })
end

-- Road network for the game's own navigator engine (bngNavigator.setData):
-- { nodes = { [id] = { pos = {x, y}, radius = r, links = { [id2] = { drivability = d } } } } }
-- Node ids are renamed to short strings to keep the payload small, and each
-- road is listed once (from one end) unless it only exists in one direction.
local naviCache = nil

local function r2(v) return math.floor(v * 100 + 0.5) / 100 end

local function buildNaviNodes()
  local out = {}
  local ok = pcall(function()
    local md = map.getMap()
    local nodes = md and md.nodes
    if not nodes then return end
    local short, n = {}, 0
    for id, _ in pairs(nodes) do n = n + 1; short[id] = 'n' .. n end
    for id, nd in pairs(nodes) do
      local links = {}
      for id2, link in pairs(nd.links or {}) do
        local other = nodes[id2]
        if other then
          local reverseMissing = not (other.links and other.links[id])
          if tostring(id) < tostring(id2) or reverseMissing then
            links[short[id2]] = { drivability = r2((type(link) == 'table' and link.drivability) or 1) }
          end
        end
      end
      out[short[id]] = { pos = { r1(nd.pos.x), r1(nd.pos.y) }, radius = r1(nd.radius or 3), links = links }
    end
  end)
  return out, ok
end

M.requestNaviData = function()
  if not naviCache then
    local nodes, ok = buildNaviNodes()
    naviCache = { nodes = nodes, ok = ok }
  end
  guihooks.trigger('beamPhoneNaviData', { nodes = naviCache.nodes, ok = naviCache.ok })
end

M.onClientEndMission = function()
  mapCache = nil; lastRouteKey = nil; naviCache = nil
  if flashDrop then flashDrop(true) end
end
M.onClientStartMission = function() guihooks.trigger('beamPhoneMapDirty', {}) end

-- Wallpaper choice persistence. Stored outside ui/ on purpose: writing files
-- inside the ui/modules folder triggers a live UI reload in BeamNG, which
-- would be disruptive here (it would visibly reset the open phone).
local PREFS_PATH = "settings/beamphone/prefs.json"

M.saveWallpaper = function(key)
  local ok, prefs = pcall(function() return jsonReadFile(PREFS_PATH) end)
  prefs = (ok and prefs) or {}
  prefs.wallpaper = key
  pcall(function() jsonWriteFile(PREFS_PATH, prefs, true) end)
end

M.saveLanguage = function(code)
  local ok, prefs = pcall(function() return jsonReadFile(PREFS_PATH) end)
  prefs = (ok and prefs) or {}
  prefs.language = code
  pcall(function() jsonWriteFile(PREFS_PATH, prefs, true) end)
end

-- Generic single-value preference (booleans / short strings).
M.savePref = function(key, value)
  if type(key) ~= 'string' then return end
  local ok, prefs = pcall(function() return jsonReadFile(PREFS_PATH) end)
  prefs = (ok and prefs) or {}
  prefs[key] = value
  pcall(function() jsonWriteFile(PREFS_PATH, prefs, true) end)
end

M.requestPrefs = function()
  local ok, prefs = pcall(function() return jsonReadFile(PREFS_PATH) end)
  local result = {}
  if ok and prefs then
    if prefs.wallpaper then result.wallpaper = prefs.wallpaper end
    if prefs.language then result.language = prefs.language end
    if type(prefs.spatial) == 'boolean' then result.spatial = prefs.spatial end
    if type(prefs.mapStyle) == 'string' then result.mapStyle = prefs.mapStyle end
    if type(prefs.musicPlatform) == 'string' then result.musicPlatform = prefs.musicPlatform end
    if type(prefs.musicOnboarded) == 'boolean' then result.musicOnboarded = prefs.musicOnboarded end
    if type(prefs.crashDetect) == 'boolean' then result.crashDetect = prefs.crashDetect end
  end

  -- Default language is always English (decided in the UI); only an explicitly
  -- saved choice is sent here.

  if next(result) ~= nil then
    guihooks.trigger('beamPhonePrefs', result)
  end
end

-- ---------------------------------------------------------------------
-- PC media bridge (Windows 10/11 media session) -- state in, commands out.
--
-- The game never starts anything by itself. It writes a small, readable PowerShell script plus two
-- .bat launchers into  <BeamNG user folder>/beamphone/pc_bridge/ . The player starts the bridge by
-- double-clicking Start_PC_Bridge.bat; it runs in a visible window until that window is closed.
-- Nothing is installed and nothing is added to Windows startup.
--
-- Data goes through plain files in settings/beamphone/ (outside ui/, so BeamNG never reloads the UI):
--   pc_state.json  written by the bridge   (track, position, volume, ... small)
--   pc_cover.txt   written by the bridge   (cover as a data: URI, only when the cover changes)
--   pc_cmd.json    written by this file    (one command: play / pause / next / prev / seek / repeat / volume)
-- ---------------------------------------------------------------------
local PC_BRIDGE_DIR  = '/beamphone/pc_bridge/'
local PC_STATE_PATH  = 'settings/beamphone/pc_state.json'
local PC_CMD_PATH    = 'settings/beamphone/pc_cmd.json'
local pcBridgePrepared = false
local pcCmdSeq = 0
local pcFolderTry = 0
local pcLastCoverId = nil

local PC_ALLOWED_ACTIONS = {
  play = true, pause = true, toggle = true, next = true, prev = true,
  seek = true, volume = true,
}
PC_ALLOWED_ACTIONS['repeat'] = true

local PC_PS1_SCRIPT = [==[

# BeamPhone 1.4 - PC media bridge (Windows 10/11)
#
# WHAT THIS DOES (read it, it is short):
#   * reads what the Windows media session is playing (title, artist, cover, position) -- the same data the
#     Windows volume flyout shows -- and writes it to settings\beamphone\pc_state.json
#   * reads commands (play, pause, next, previous, seek, repeat, volume) that the phone writes to
#     settings\beamphone\pc_cmd.json and applies them to that media session and to the volume of that player
#   * uses the network for one thing only: if the player gives Windows no cover picture, it looks the cover up on
#     Deezer / iTunes by artist and title (those two words are sent, nothing else). Start_PC_Bridge_no_internet.bat
#     turns that off.
#   * does NOT install anything, does NOT change autostart, does NOT stop other programs
#   * runs only while its window is open. Close the window to stop it.
param([switch]$WebCovers, [switch]$NoWebCovers)
$useWeb = -not $NoWebCovers
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
if ($useWeb) { [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12 }
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$inv = [System.Globalization.CultureInfo]::InvariantCulture

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$userRoot  = Split-Path -Parent (Split-Path -Parent $scriptDir)
$setDir    = Join-Path $userRoot 'settings\beamphone'
if (-not (Test-Path $setDir)) { New-Item -ItemType Directory -Force -Path $setDir | Out-Null }

$stateFile = Join-Path $setDir 'pc_state.json'
$cmdFile   = Join-Path $setDir 'pc_cmd.json'
$pidFile   = Join-Path $setDir 'pc_bridge.pid'
$coverFile = Join-Path $setDir 'pc_cover.txt'

# Single instance: the newest bridge writes its PID here; an older one notices and exits by itself.
try { [System.IO.File]::WriteAllText($pidFile, "$PID", $utf8NoBom) } catch {}

Add-Type -AssemblyName System.Runtime.WindowsRuntime

try {
  Add-Type @"
using System;
using System.Runtime.InteropServices;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevelScalar(float fLevel, System.Guid pguidEventContext);
  int j();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int k(); int l(); int m(); int n();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, System.Guid pguidEventContext);
  int GetMute(out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref System.Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int f();
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class MMDeviceEnumeratorComObject { }

public class BpAudio {
  private static IAudioEndpointVolume GetVolObj() {
    var enumerator = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;
    IMMDevice dev = null;
    Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(0, 1, out dev));
    var epvId = typeof(IAudioEndpointVolume).GUID;
    IAudioEndpointVolume epv = null;
    Marshal.ThrowExceptionForHR(dev.Activate(ref epvId, 23, 0, out epv));
    return epv;
  }
  public static void SetVolume(float level01) {
    try {
      var v = GetVolObj();
      if (level01 < 0f) level01 = 0f;
      if (level01 > 1f) level01 = 1f;
      v.SetMasterVolumeLevelScalar(level01, Guid.Empty);
      v.SetMute(level01 <= 0.005f, Guid.Empty);
    } catch {}
  }
  public static int GetVolumePct() {
    try {
      var v = GetVolObj();
      bool muted = false;
      v.GetMute(out muted);
      if (muted) return 0;
      float lvl = 0.8f;
      v.GetMasterVolumeLevelScalar(out lvl);
      return (int)Math.Round(lvl * 100f);
    } catch { return -1; }
  }
}
"@ -ErrorAction SilentlyContinue
} catch {}

# Per-application volume: the slider on the phone sets the volume of the player that is playing (its Windows
# audio session, the same slider as in the Windows volume mixer), not the master volume of your headphones.
# Separate block on purpose: if anything in it fails, the bridge falls back to the master volume.
try {
  Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Diagnostics;

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceAny {
  int Activate(ref System.Guid id, int clsCtx, int activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumeratorAny {
  int f();
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDeviceAny endpoint);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class MMDeviceEnumeratorComObjectAny { }

[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionManager2 {
  int a(); int b();
  int GetSessionEnumerator(out IAudioSessionEnumerator e);
}
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionEnumerator {
  int GetCount(out int count);
  int GetSession(int index, out IAudioSessionControl2 session);
}
[Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl2 {
  int GetState(out int state);
  int b1(); int b2(); int b3(); int b4(); int b5(); int b6(); int b7(); int b8();
  int GetSessionIdentifier(); int GetSessionInstanceIdentifier();
  int GetProcessId(out uint pid);
}
[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISimpleAudioVolume {
  int SetMasterVolume(float level, ref System.Guid ctx);
  int GetMasterVolume(out float level);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref System.Guid ctx);
  int GetMute(out bool mute);
}

public class BpAppVol {
  // the executable's product name ("Yandex Music", "Spotify") helps when the process name is not Latin or is generic
  static string Describe(int pid) {
    try {
      var p = Process.GetProcessById(pid);
      var fv = p.MainModule.FileVersionInfo;
      return ((fv.ProductName ?? "") + " " + (fv.FileDescription ?? "") + " " + (fv.InternalName ?? "")).ToLowerInvariant();
    } catch { return ""; }
  }
  // "what Windows calls the player" = "what its audio process may be called". Browsers and players that are
  // not matched by their own name go here.
  static readonly string[] AliasTable = new string[] {
    "chrome=chrome",
    "chromium=chromium",
    "canary=chrome",
    "ungoogled=chrome",
    "msedge=msedge",
    "edge=msedge",
    "firefox=firefox",
    "mozilla=firefox",
    "librewolf=librewolf",
    "waterfox=waterfox",
    "floorp=floorp",
    "zen=zen",
    "torbrowser=tor,firefox",
    "tor browser=tor,firefox",
    "brave=brave",
    "opera=opera",
    "operagx=opera",
    "opera gx=opera",
    "vivaldi=vivaldi",
    "yandex=yandex,browser",
    "thorium=thorium",
    "sidekick=sidekick",
    "maxthon=maxthon",
    "slimjet=slimjet",
    "comet=comet",
    "iridium=iridium",
    "srware=srware,iron",
    "palemoon=palemoon",
    "seamonkey=seamonkey",
    "basilisk=basilisk",
    "falkon=falkon",
    "duckduckgo=duckduckgo",
    "whale=whale",
    "naver=whale",
    "atom=atom",
    "amigo=amigo",
    "sputnik=sputnik",
    "orbitum=orbitum",
    "avast=avastbrowser,asb",
    "avg=avgbrowser",
    "coccoc=browser,coccoc",
    "torch=torch",
    "uran=uran",
    "blisk=blisk",
    "midori=midori",
    "ghostery=ghostery",
    "wavebox=wavebox",
    "qqbrowser=qqbrowser",
    "sogou=sogouexplorer",
    "ucbrowser=ucbrowser",
    "puffin=puffin",
    "cyberfox=cyberfox",
    "k-meleon=k-meleon",
    "otter=otter-browser",
    "chedot=chedot",
    "liebao=liebao",
    "operaneon=neon",
    "360=360chrome,360se",
    "spotify=spotify",
    "deezer=deezer",
    "tidal=tidal",
    "qobuz=qobuz",
    "amazon=amazon music,amazonmusic",
    "applemusic=applemusic",
    "appleinc=applemusic,itunes",
    "itunes=itunes",
    "cider=cider",
    "vkmusic=vkmusic",
    "vkontakte=vk",
    "boom=boom",
    "zvuk=zvuk,sber",
    "soundcloud=soundcloud",
    "ytmdesktop=ytmdesktop",
    "youtubemusic=youtube music,youtube-music,ytmdesktop",
    "youtube-music=youtube-music",
    "pear=pear",
    "foobar=foobar2000",
    "aimp=aimp",
    "musicbee=musicbee",
    "winamp=winamp",
    "vlc=vlc",
    "potplayer=potplayer",
    "mpc=mpc-hc,mpc-be,mpc-hc64",
    "mpv=mpv",
    "kmplayer=kmplayer",
    "gomplayer=gom",
    "jriver=mediacenter",
    "mediamonkey=mediamonkey",
    "clementine=clementine",
    "strawberry=strawberry",
    "plexamp=plexamp",
    "plex=plex",
    "jellyfin=jellyfin",
    "emby=emby",
    "zunemusic=microsoft.media.player,music.ui",
    "zunevideo=microsoft.media.player",
    "mediaplayer=microsoft.media.player,wmplayer",
    "groove=music.ui",
    "napster=napster",
    "pandora=pandora",
    "lastfm=last.fm",
    "audacious=audacious",
    "tunein=tunein",
    "mixxx=mixxx",
    "traktor=traktor",
    "serato=serato",
    "rekordbox=rekordbox",
    "virtualdj=virtualdj",
    "ymusic=yandex"
  };
  static bool IsHex16(string s) {
    if (s.Length != 16) return false;
    foreach (char ch in s) { if (!Uri.IsHexDigit(ch)) return false; }
    return true;
  }
  static bool Match(string appId, string proc, string desc) {
    if (string.IsNullOrEmpty(appId) || string.IsNullOrEmpty(proc)) return false;
    proc = proc.ToLowerInvariant();
    if (proc.Contains("beamng")) return false;               // never touch the game's own sound
    string idl = appId.ToLowerInvariant();

    // 1) words of the id itself, e.g. "Spotify.exe", "SpotifyAB.SpotifyMusic_...!Spotify"
    string[] stop = new string[] { "exe", "app", "microsoft", "windows", "browser", "music", "player", "media", "software", "desktop", "stable", "beta", "store", "edition" };
    foreach (string raw in idl.Split(new char[] { '.', '!', '_', ' ', '-', '\\', '/' })) {
      string t = raw.Trim();
      if (t.Length < 4 || Array.IndexOf(stop, t) >= 0) continue;
      if (proc.Contains(t)) return true;
      if (proc.Length >= 4 && t.Contains(proc)) return true;
      if (desc != null && desc.Length > 0 && desc.Contains(t)) return true;
    }

    // 2) known players and browsers
    var extra = new System.Collections.Generic.List<string>();
    foreach (string row in AliasTable) {
      int eq = row.IndexOf('=');
      if (eq <= 0) continue;
      if (idl.Contains(row.Substring(0, eq))) extra.AddRange(row.Substring(eq + 1).Split(','));
    }
    // Yandex: the id is Latin, the program may carry the Russian name
    if (idl.Contains("yandex") || idl.Contains("\u044f\u043d\u0434\u0435\u043a\u0441")) {
      extra.Add("\u044f\u043d\u0434\u0435\u043a\u0441"); extra.Add("\u043c\u0443\u0437\u044b\u043a");
    }
    // Firefox and its forks use a 16-digit hexadecimal id
    if (IsHex16(idl)) extra.AddRange(new string[] { "firefox", "librewolf", "waterfox", "floorp", "zen", "tor" });
    foreach (string raw in extra) {
      string t = raw.Trim();
      if (t.Length == 0) continue;
      if (proc.Contains(t)) return true;
      if (desc != null && desc.Length > 0 && desc.Contains(t)) return true;
    }
    return false;
  }
  static IAudioSessionEnumerator Sessions() {
    var en = new MMDeviceEnumeratorComObjectAny() as IMMDeviceEnumeratorAny;
    IMMDeviceAny dev = null;
    Marshal.ThrowExceptionForHR(en.GetDefaultAudioEndpoint(0, 1, out dev));
    var iid = typeof(IAudioSessionManager2).GUID;
    object o = null;
    Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, 0, out o));
    IAudioSessionEnumerator e = null;
    Marshal.ThrowExceptionForHR(((IAudioSessionManager2)o).GetSessionEnumerator(out e));
    return e;
  }
  // returns how many audio sessions of that app were set
  public static int SetForApp(string appId, float level) {
    int n = 0;
    try {
      var e = Sessions(); int count; e.GetCount(out count);
      for (int i = 0; i < count; i++) {
        IAudioSessionControl2 c; e.GetSession(i, out c);
        uint pid; c.GetProcessId(out pid);
        if (pid == 0) continue;
        string name = ""; try { name = Process.GetProcessById((int)pid).ProcessName; } catch { continue; }
        if (!Match(appId, name, Describe((int)pid))) continue;
        var v = c as ISimpleAudioVolume; if (v == null) continue;
        var ctx = Guid.Empty;
        v.SetMasterVolume(Math.Max(0f, Math.Min(1f, level)), ref ctx);
        v.SetMute(level <= 0.005f, ref ctx);
        n++;
      }
    } catch {}
    return n;
  }
  // volume of the first matching session in percent, -1 when the app has no audio session
  public static int GetForApp(string appId) {
    try {
      var e = Sessions(); int count; e.GetCount(out count);
      for (int i = 0; i < count; i++) {
        IAudioSessionControl2 c; e.GetSession(i, out c);
        uint pid; c.GetProcessId(out pid);
        if (pid == 0) continue;
        string name = ""; try { name = Process.GetProcessById((int)pid).ProcessName; } catch { continue; }
        if (!Match(appId, name, Describe((int)pid))) continue;
        var v = c as ISimpleAudioVolume; if (v == null) continue;
        float lvl = 0f; bool muted = false;
        v.GetMasterVolume(out lvl); v.GetMute(out muted);
        return muted ? 0 : (int)Math.Round(lvl * 100f);
      }
    } catch {}
    return -1;
  }
}
"@ -ErrorAction SilentlyContinue
} catch {}

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await($WinRtTask, $ResultType) {
  if (-not $WinRtTask) { return $null }
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(1500) | Out-Null
  return $netTask.Result
}

[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
[Windows.Media.MediaPlaybackAutoRepeatMode,Windows.Media,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStreamReference,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IInputStream,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.DataReader,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IBuffer,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null

function Fetch-WebCoverB64($title, $artist) {
  $q = "$artist $title".Trim()
  if (-not $q) { return '' }
  $enc = [System.Uri]::EscapeDataString($q)
  $imgUrl = ''
  try {
    $dz = Invoke-RestMethod -Uri "https://api.deezer.com/search?q=$enc&limit=1" -TimeoutSec 2 -ErrorAction Stop
    if ($dz -and $dz.data -and $dz.data.Count -gt 0 -and $dz.data[0].album) {
      $imgUrl = [string]$dz.data[0].album.cover_big
      if (-not $imgUrl) { $imgUrl = [string]$dz.data[0].album.cover_medium }
    }
  } catch {}
  if (-not $imgUrl) {
    try {
      $it = Invoke-RestMethod -Uri "https://itunes.apple.com/search?term=$enc&media=music&entity=song&limit=1" -TimeoutSec 2 -ErrorAction Stop
      if ($it -and $it.results -and $it.results.Count -gt 0 -and $it.results[0].artworkUrl100) {
        $imgUrl = ([string]$it.results[0].artworkUrl100).Replace('100x100bb', '400x400bb')
      }
    } catch {}
  }
  if ($imgUrl) {
    try {
      $wc = New-Object System.Net.WebClient
      $bytes = $wc.DownloadData($imgUrl)
      $wc.Dispose()
      if ($bytes -and $bytes.Length -gt 64) {
        return 'data:image/jpeg;base64,' + [Convert]::ToBase64String($bytes)
      }
    } catch {}
  }
  return ''
}

$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$cachedCoverKey = ''
$cachedCoverB64 = ''
$cachedCoverWebTried = ''
$coverId = 0
$coverSrc = ''
$lastWrittenCover = ''
$lastTrackKey   = ''
$localPosSec    = 0.0
$localPosAtMs   = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$lastToggleMs   = 0
$forcedPlayUntil = 0
$forcedPlayState = $false
$forcedSeekUntil = 0
$forcedSeekSec   = 0.0
$forcedSeekAtMs  = 0
$repeatMode      = 'all'
$lastRepeatLoopMs = 0
$currentVolPct   = 80
$writeTick = 0
$seq = 0

try {
  $initVol = [BpAudio]::GetVolumePct()
  if ($initVol -ge 0) { $currentVolPct = $initVol }
} catch {}

Write-Host "[BeamPhone] PC media bridge is running (PID $PID). Close this window to stop it." -ForegroundColor Yellow
Write-Host "State file : $stateFile" -ForegroundColor DarkGray
Write-Host "Commands   : $cmdFile" -ForegroundColor DarkGray
if ($mgr) { Write-Host "[BeamPhone] Windows media session API: OK" -ForegroundColor Green } else { Write-Host "[BeamPhone] Windows media session API: NOT available (needs Windows 10/11 and Windows PowerShell 5.1)" -ForegroundColor Red }
$lastLogTitle = "<none>"
$lastTargetId = ""
$lastErrText = ""

while ($true) {
  try {
    if (Test-Path $pidFile) {
      $activePid = ([System.IO.File]::ReadAllText($pidFile)).Trim()
      if ($activePid -ne '' -and $activePid -ne "$PID") { break }
    }

    if (-not $mgr) {
      $mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
    }

    $sessions = $mgr.GetSessions()
    $target = $null
    $musicFallback = $null
    $anyPlaying = $null
    $stickyTarget = $null
    foreach ($s in $sessions) {
      $id = [string]$s.SourceAppUserModelId
      $inf = $s.GetPlaybackInfo()
      $isPl = ($inf -and $inf.PlaybackStatus.ToString() -eq 'Playing')
      if ($isPl -and $id -eq $lastTargetId) { $stickyTarget = $s }
      if ($isPl -and -not $anyPlaying) { $anyPlaying = $s }
      if ($id -match '(?i)yandex|spotify|soundcloud|vk|music|chrome|msedge|firefox|opera|brave|vivaldi|\u044f\u043d\u0434\u0435\u043a\u0441|\u043c\u0443\u0437\u044b\u043a') {
        if (-not $musicFallback) { $musicFallback = $s }
        if ($isPl) {
          $target = $s
          break
        }
      }
    }
    if ($stickyTarget) { $target = $stickyTarget }   # keep following the player that is already playing
    if (-not $target) { $target = $anyPlaying }
    if (-not $target) { $target = $musicFallback }
    if (-not $target) { $target = $mgr.GetCurrentSession() }
    if (-not $target -and $sessions.Count -gt 0) { $target = $sessions[0] }

    if ($target) { $lastTargetId = [string]$target.SourceAppUserModelId }
    $nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()

    if (Test-Path $cmdFile) {
      $rawCmd = ''
      try {
        $rawCmd = [System.IO.File]::ReadAllText($cmdFile, [System.Text.Encoding]::UTF8)
        Remove-Item -Path $cmdFile -Force -ErrorAction SilentlyContinue
      } catch {}
      if ($rawCmd) {
        $rawCmd = $rawCmd.TrimStart([char]0xFEFF).Trim()
        $cmdObj = $rawCmd | ConvertFrom-Json
        if ($cmdObj -and $cmdObj.action) {
          $act = [string]$cmdObj.action
          if ($act -eq 'volume') {
            $vPct = 80
            if ([int]::TryParse(([string]$cmdObj.val), [ref]$vPct)) {
              $vPct = [math]::Max(0, [math]::Min(100, $vPct))
              $currentVolPct = $vPct
              $nApp = 0
              try { $nApp = [BpAppVol]::SetForApp($lastTargetId, [single]($vPct / 100.0)) } catch {}
              if ($nApp -le 0) { try { [BpAudio]::SetVolume($vPct / 100.0) } catch {} }
              Write-Host ("[BeamPhone] volume " + $vPct + "% -> " + $(if ($nApp -gt 0) { "the player (" + $nApp + " audio session(s))" } else { "Windows master volume (no audio session found for '" + $lastTargetId + "')" })) -ForegroundColor DarkGray
            }
          }
          elseif ($act -eq 'repeat') {
            $repVal = [string]$cmdObj.val
            if ($repVal -eq 'one' -or $repVal -eq 'all' -or $repVal -eq 'off') {
              $repeatMode = $repVal
            }
            if ($target) {
              try {
                if ($repeatMode -eq 'one') {
                  Await ($target.TryChangeAutoRepeatModeAsync([Windows.Media.MediaPlaybackAutoRepeatMode]::Track)) ([bool]) | Out-Null
                } elseif ($repeatMode -eq 'all') {
                  Await ($target.TryChangeAutoRepeatModeAsync([Windows.Media.MediaPlaybackAutoRepeatMode]::List)) ([bool]) | Out-Null
                } else {
                  Await ($target.TryChangeAutoRepeatModeAsync([Windows.Media.MediaPlaybackAutoRepeatMode]::None)) ([bool]) | Out-Null
                }
              } catch {}
            }
          }
          elseif ($target) {
            $curInfo = $target.GetPlaybackInfo()
            $curPlaying = ($curInfo -and $curInfo.PlaybackStatus.ToString() -eq 'Playing')
            if ($act -eq 'pause') {
              if ($nowMs - $lastToggleMs -gt 280) {
                $lastToggleMs = $nowMs
                if ($curPlaying) { Await ($target.TryPauseAsync()) ([bool]) | Out-Null }
                $forcedPlayState = $false
                $forcedPlayUntil = $nowMs + 1500
              }
            }
            elseif ($act -eq 'play') {
              if ($nowMs - $lastToggleMs -gt 280) {
                $lastToggleMs = $nowMs
                if (-not $curPlaying) { Await ($target.TryPlayAsync()) ([bool]) | Out-Null }
                $forcedPlayState = $true
                $forcedPlayUntil = $nowMs + 1500
              }
            }
            elseif ($act -eq 'toggle') {
              if ($nowMs - $lastToggleMs -gt 320) {
                $lastToggleMs = $nowMs
                if ($curPlaying) {
                  Await ($target.TryPauseAsync()) ([bool]) | Out-Null
                  $forcedPlayState = $false
                } else {
                  Await ($target.TryPlayAsync()) ([bool]) | Out-Null
                  $forcedPlayState = $true
                }
                $forcedPlayUntil = $nowMs + 1500
              }
            }
            elseif ($act -eq 'next') {
              Await ($target.TrySkipNextAsync()) ([bool]) | Out-Null
              $forcedSeekUntil = 0
            }
            elseif ($act -eq 'prev') {
              Await ($target.TrySkipPreviousAsync()) ([bool]) | Out-Null
              $forcedSeekUntil = 0
            }
            elseif ($act -eq 'seek') {
              $valStr = ([string]$cmdObj.val).Replace(',', '.')
              $sec = 0.0
              if ([double]::TryParse($valStr, [System.Globalization.NumberStyles]::Float, $inv, [ref]$sec)) {
                $sec = [math]::Max(0.0, $sec)
                $ticks = [long]([math]::Round($sec * 10000000.0))
                Await ($target.TryChangePlaybackPositionAsync($ticks)) ([bool]) | Out-Null
                $forcedSeekSec = $sec
                $forcedSeekAtMs = $nowMs
                $forcedSeekUntil = $nowMs + 2200
                $localPosSec = $sec
                $localPosAtMs = $nowMs
              }
            }
          }
          $writeTick = 99
        }
      }
    }

    $writeTick++
    if ($writeTick -ge 2) {
      $writeTick = 0
      $seq++
      $epoch = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()

      if (($seq % 6) -eq 0) {
        try {
          $readV = -1
          try { $readV = [BpAppVol]::GetForApp($lastTargetId) } catch {}
          if ($readV -lt 0) { $readV = [BpAudio]::GetVolumePct() }
          if ($readV -ge 0) { $currentVolPct = $readV }
        } catch {}
      }

      if ($target) {
        $info = $target.GetPlaybackInfo()
        $status = if ($info) { $info.PlaybackStatus.ToString() } else { 'Paused' }
        $isPlaying = ($status -eq 'Playing')
        if ($nowMs -lt $forcedPlayUntil) {
          $isPlaying = $forcedPlayState
        }

        $props = Await ($target.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        $tl = $target.GetTimelineProperties()

        $title  = if ($props -and $props.Title) { [string]$props.Title } else { '' }
        $artist = if ($props -and $props.Artist) { [string]$props.Artist } else { '' }
        $album  = if ($props -and $props.AlbumTitle) { [string]$props.AlbumTitle } else { '' }

        $durSec = 0.0
        $posSec = 0.0
        if ($tl) {
          $d1 = ($tl.EndTime - $tl.StartTime).TotalSeconds
          if ($d1 -le 0) { $d1 = $tl.EndTime.TotalSeconds }
          if ($d1 -le 0) { $d1 = $tl.MaxSeekTime.TotalSeconds }
          if ($d1 -gt 0 -and $d1 -lt 86400) { $durSec = [math]::Round($d1, 1) }

          $p1 = ($tl.Position - $tl.StartTime).TotalSeconds
          if ($p1 -lt 0) { $p1 = $tl.Position.TotalSeconds }
          if ($isPlaying -and $tl.LastUpdatedTime -and $tl.LastUpdatedTime.Year -gt 2000) {
            $el = ([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime).TotalSeconds
            if ($el -gt 0 -and $el -lt 3600) { $p1 += $el }
          }
          if ($p1 -ge 0 -and $p1 -lt 86400) { $posSec = [math]::Round($p1, 1) }
        }

        $coverKey = "$title|$artist|$album"
        if ($coverKey -ne $lastTrackKey) {
          $lastTrackKey = $coverKey
          $localPosSec = $posSec
          $localPosAtMs = $nowMs
          $forcedSeekUntil = 0
        } else {
          $dtSec = [math]::Max(0.0, ($nowMs - $localPosAtMs) / 1000.0)
          $localPosAtMs = $nowMs
          if ($isPlaying) { $localPosSec += $dtSec }
          if ($posSec -gt 0.5 -and $nowMs -ge $forcedSeekUntil) {
            $localPosSec = $posSec
          }
        }

        if ($nowMs -lt $forcedSeekUntil) {
          $seekEl = [math]::Max(0.0, ($nowMs - $forcedSeekAtMs) / 1000.0)
          $posSec = [math]::Round($forcedSeekSec + ($(if ($isPlaying) { $seekEl } else { 0.0 })), 1)
        } elseif ($posSec -le 0.1 -and $localPosSec -gt 0.2) {
          $posSec = [math]::Round($localPosSec, 1)
        }

        if ($durSec -le 0 -and $title -ne '') {
          $durSec = [math]::Max(180.0, [math]::Ceiling($posSec + 30.0))
        }
        if ($durSec -gt 0 -and $posSec -gt $durSec) {
          $posSec = $durSec
        }

        # Enforce single-track repeat ('one') directly at the GSMTC session level
        if ($repeatMode -eq 'one' -and $isPlaying -and $durSec -gt 5 -and $posSec -ge ($durSec - 1.35) -and ($nowMs - $lastRepeatLoopMs -gt 2500)) {
          $lastRepeatLoopMs = $nowMs
          try { Await ($target.TryChangePlaybackPositionAsync(0)) ([bool]) | Out-Null } catch {}
          $posSec = 0.0
          $localPosSec = 0.0
          $forcedSeekSec = 0.0
          $forcedSeekAtMs = $nowMs
          $forcedSeekUntil = $nowMs + 2000
        }

        if (($coverKey -ne $cachedCoverKey -or $cachedCoverB64 -eq '') -and $title -ne '') {
          if ($coverKey -ne $cachedCoverKey) {
            $cachedCoverKey = $coverKey
            $cachedCoverB64 = ''
          }
          if ($props -and $props.Thumbnail) {
            try {
              $stream = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
              if ($stream -and $stream.Size -gt 0 -and $stream.Size -lt 2500000) {
                $bytes = $null
                try {
                  $inStream = $stream.GetInputStreamAt(0)
                  $netStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($inStream)
                  $ms = New-Object System.IO.MemoryStream
                  $netStream.CopyTo($ms)
                  $bytes = $ms.ToArray()
                  $ms.Dispose()
                  $netStream.Dispose()
                  $inStream.Dispose()
                } catch {}
                if ((-not $bytes -or $bytes.Length -le 32) -and $stream.Size -gt 0) {
                  try {
                    $sz = [uint32]$stream.Size
                    $dr = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
                    $loaded = Await ($dr.LoadAsync($sz)) ([uint32])
                    if ($loaded -gt 32) {
                      $bytes = New-Object byte[] $loaded
                      $dr.ReadBytes($bytes)
                    }
                    $dr.Dispose()
                  } catch {}
                }
                if ($bytes -and $bytes.Length -gt 32) {
                  $mime = 'image/jpeg'
                  try { if ($stream.ContentType -and $stream.ContentType.StartsWith('image/')) { $mime = $stream.ContentType } } catch {}
                  $cachedCoverB64 = 'data:' + $mime + ';base64,' + [Convert]::ToBase64String($bytes)
                  $coverSrc = 'Windows media session'
                }
              }
              if ($stream) { $stream.Dispose() }
            } catch {}
          }
          if ($cachedCoverB64 -eq '' -and $cachedCoverWebTried -ne $coverKey) {
            $cachedCoverWebTried = $coverKey
            if ($useWeb) { $cachedCoverB64 = Fetch-WebCoverB64 $title $artist; if ($cachedCoverB64 -ne '') { $coverSrc = 'web (Deezer/iTunes)' } else { $coverSrc = 'none found' } }
          }
        }

        if ($cachedCoverB64 -ne $lastWrittenCover) {
          $lastWrittenCover = $cachedCoverB64
          $coverId++
          Write-Host ("[BeamPhone] cover: " + $(if ($cachedCoverB64 -ne '') { $coverSrc } else { 'none' })) -ForegroundColor DarkGray
          try { [System.IO.File]::WriteAllText($coverFile, $cachedCoverB64, $utf8NoBom) } catch {}
        }
        $out = @{
          connected  = [bool]($title -ne '')
          appId      = [string]$target.SourceAppUserModelId
          title      = $title
          artist     = $artist
          album      = $album
          isPlaying  = [bool]$isPlaying
          position   = $posSec
          duration   = $durSec
          volume     = $currentVolPct
          repeatMode = $repeatMode
          coverId    = $coverId
          seq        = $seq
          ts         = $epoch
        }
      } else {
        $out = @{
          connected  = $false
          appId      = ''
          title      = ''
          artist     = ''
          album      = ''
          isPlaying  = $false
          position   = 0
          duration   = 0
          volume     = $currentVolPct
          repeatMode = $repeatMode
          coverId    = $coverId
          seq        = $seq
          ts         = $epoch
        }
      }
      $json = $out | ConvertTo-Json -Compress
      [System.IO.File]::WriteAllText($stateFile, $json, $utf8NoBom)
      $logTitle = [string]$out.title
      if ($logTitle -ne $lastLogTitle) {
        $lastLogTitle = $logTitle
        if ($logTitle) { Write-Host ("[BeamPhone] Now playing: " + $out.artist + " - " + $logTitle + "   [player: " + $lastTargetId + "]") -ForegroundColor Green }
        else { Write-Host "[BeamPhone] No media session is playing right now" -ForegroundColor DarkGray }
      }
    }
  } catch {
    $errText = [string]$_.Exception.Message
    if ($errText -ne $lastErrText) { $lastErrText = $errText; Write-Host ("[BeamPhone] error: " + $errText) -ForegroundColor Red }
  }
  Start-Sleep -Milliseconds 120
}
]==]

local PC_BAT_SCRIPT = "@echo off\r\nchcp 65001 >nul\r\ntitle BeamPhone PC bridge - close this window to stop\r\npowershell.exe -NoProfile -ExecutionPolicy Bypass -File \"%~dp0pc_bridge.ps1\"\r\necho.\r\necho The bridge has stopped. If this happened right away, take a photo of this window.\r\npause\r\n"
local PC_BAT_WEB_SCRIPT = "@echo off\r\nchcp 65001 >nul\r\ntitle BeamPhone PC bridge (no internet) - close this window to stop\r\npowershell.exe -NoProfile -ExecutionPolicy Bypass -File \"%~dp0pc_bridge.ps1\" -NoWebCovers\r\necho.\r\necho The bridge has stopped.\r\npause\r\n"

local PC_VBS_SCRIPT = [==[
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & dir & "\pc_bridge.ps1""", 0, False
]==]

-- Opt-in only: these two files do nothing unless the player double-clicks them.
local PC_AUTOSTART_ON = "@echo off\r\nchcp 65001 >nul\r\nrem drop the autostart entry of the older Yandex-only bridge first (its files no longer exist)\r\nreg delete \"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\" /v \"BeamPhoneYandexBridge\" /f >nul 2>&1\r\nreg add \"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\" /v \"BeamPhonePcBridge\" /t REG_SZ /d \"wscript.exe \\\"%~dp0Start_Hidden.vbs\\\"\" /f >nul\r\nwscript.exe \"%~dp0Start_Hidden.vbs\"\r\necho BeamPhone bridge will now start with Windows (no window). Run Autostart_OFF.bat to undo.\r\ntimeout /t 4 >nul\r\n"
local PC_AUTOSTART_OFF = "@echo off\r\nchcp 65001 >nul\r\nreg delete \"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\" /v \"BeamPhonePcBridge\" /f >nul 2>&1\r\nrem also removes the autostart entry of the older Yandex-only bridge, if it was ever installed\r\nreg delete \"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\" /v \"BeamPhoneYandexBridge\" /f >nul 2>&1\r\npowershell.exe -NoProfile -Command \"Get-CimInstance Win32_Process -Filter \\\"Name='powershell.exe'\\\" | Where-Object { $_.CommandLine -like '*pc_bridge.ps1*' -or $_.CommandLine -like '*ym_bridge.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }\" >nul 2>&1\r\necho Autostart removed and the BeamPhone bridge stopped.\r\ntimeout /t 3 >nul\r\n"

local PC_README = [==[
BeamPhone - PC media bridge (Windows 10/11)
===========================================

What it is: a short PowerShell script (pc_bridge.ps1, open it in Notepad and read it) that lets the phone
in BeamNG show and control whatever is playing on this PC: Yandex Music, Spotify, SoundCloud, VK Music,
a browser tab, any player that appears in the Windows media controls.

How to use:
1. Double-click Start_PC_Bridge.bat. A window opens. While it is open, the bridge works.
2. Play something on the PC. The phone shows the cover, title and position and controls playback.
3. Close the window to stop the bridge.

Optional, only if YOU want it: double-click Autostart_ON.bat once. The bridge then starts hidden with Windows,
so you never have to launch it again. Autostart_OFF.bat removes that and stops the bridge. Nothing else
starts the bridge automatically; the game never launches it.

What it does NOT do on its own: it installs nothing, adds nothing to Windows startup (only Autostart_ON.bat does, if you run it) and does not stop other programs.
Internet: only when a player gives Windows no cover picture, the bridge looks the cover up on Deezer / iTunes by artist and
title (just those two words are sent). If you do not want that, start Start_PC_Bridge_no_internet.bat instead.

Files it writes: <BeamNG user folder>/settings/beamphone/pc_state.json, pc_cover.txt, pc_bridge.pid.
It reads: pc_cmd.json (commands from the phone).
]==]

local function realPcBridgeDir()
  local p = nil
  pcall(function() p = FS:getUserPath() .. PC_BRIDGE_DIR:sub(2) end)
  return p or ('BeamNG.drive' .. PC_BRIDGE_DIR)
end

local function realSettingsDir()
  local p = nil
  pcall(function() p = FS:getUserPath() .. 'settings/beamphone/' end)
  return p
end

local function ensurePcBridgeFiles()
  if pcBridgePrepared then return end
  pcBridgePrepared = true
  pcall(function()
    if not FS:directoryExists(PC_BRIDGE_DIR) then FS:directoryCreate(PC_BRIDGE_DIR, true) end
    if not FS:directoryExists('/settings/beamphone/') then FS:directoryCreate('/settings/beamphone/', true) end
    writeFile(PC_BRIDGE_DIR .. 'pc_bridge.ps1', PC_PS1_SCRIPT)
    writeFile(PC_BRIDGE_DIR .. 'Start_PC_Bridge.bat', PC_BAT_SCRIPT)
    writeFile(PC_BRIDGE_DIR .. 'Start_PC_Bridge_no_internet.bat', PC_BAT_WEB_SCRIPT)
    writeFile(PC_BRIDGE_DIR .. 'Start_Hidden.vbs', PC_VBS_SCRIPT)
    writeFile(PC_BRIDGE_DIR .. 'Autostart_ON.bat', PC_AUTOSTART_ON)
    writeFile(PC_BRIDGE_DIR .. 'Autostart_OFF.bat', PC_AUTOSTART_OFF)
    writeFile(PC_BRIDGE_DIR .. 'README.txt', PC_README)
  end)
end

local function readTextFile(path)
  if not (io and io.open) then return nil end
  local ok, raw = pcall(function()
    local f = io.open(path, 'rb')
    if not f then return nil end
    local data = f:read('*a')
    f:close()
    return data
  end)
  if ok and type(raw) == 'string' and raw ~= '' then return raw end
  return nil
end

-- Read a file the bridge wrote. Three routes, because which one works depends on the BeamNG build:
-- plain io.open on the real path, BeamNG's readFile (virtual path), jsonReadFile (virtual path).
local pcReadDiag = { io = false, vfs = false, json = false }

local function readBridgeFile(name)
  local setDir = realSettingsDir()
  if setDir then
    local raw = readTextFile(setDir .. name)
    if raw then pcReadDiag.io = true; return raw end
  end
  if type(readFile) == 'function' then
    local ok, raw = pcall(readFile, '/settings/beamphone/' .. name)
    if ok and type(raw) == 'string' and raw ~= '' then pcReadDiag.vfs = true; return raw end
    ok, raw = pcall(readFile, 'settings/beamphone/' .. name)
    if ok and type(raw) == 'string' and raw ~= '' then pcReadDiag.vfs = true; return raw end
  end
  return nil
end

local function readPcStateJson()
  local raw = readBridgeFile('pc_state.json')
  if raw then
    raw = raw:gsub('^\239\187\191', '')
    local ok, tbl = pcall(jsonDecode, raw)
    if ok and type(tbl) == 'table' then return tbl end
  end
  if type(jsonReadFile) == 'function' then
    local ok, tbl = pcall(jsonReadFile, PC_STATE_PATH)
    if ok and type(tbl) == 'table' then pcReadDiag.json = true; return tbl end
  end
  return nil
end

-- Poll cadence: ~2x a second while the bridge is alive, once every 3 s while it is not running.
local function pollInterval(alive) return alive and 0.5 or 3.0 end

M.pollYandexState = function(forcePush)
  ensurePcBridgeFiles()
  local st = readPcStateJson()
  local dirPath = realPcBridgeDir()

  -- the bridge stamps every write with the current Unix time; an old file means the bridge is not running
  local ts = type(st) == 'table' and tonumber(st.ts) or nil
  local alive = false
  if ts and os and os.time then alive = math.abs(os.time() - ts) <= 12 end

  if type(st) ~= 'table' or not alive then
    local aliveChanged = ymWatch.alive
    ymWatch.alive = false
    if forcePush or aliveChanged then
      -- say exactly what was looked for, so a bridge that "does not connect" can be diagnosed from the phone
      local sd = realSettingsDir()
      local diag = { statePath = (sd and (sd .. 'pc_state.json') or 'settings/beamphone/pc_state.json'), exists = (type(st) == 'table'),
        readIo = pcReadDiag.io, readVfs = pcReadDiag.vfs, readJson = pcReadDiag.json,
        hasIo = (io ~= nil and io.open ~= nil), hasReadFile = (type(readFile) == 'function') }
      if type(st) == 'table' and ts then diag.ageSec = math.abs((os and os.time and os.time() or ts) - ts) end
      guihooks.trigger('beamPhoneYandexState', { connected = false, bridgeAlive = false, bridgeDir = dirPath, diag = diag })
    end
    return
  end

  local seqNum = tonumber(st.seq) or ts or 0
  local changed = (seqNum ~= ymWatch.lastSeq)
  ymWatch.lastSeq = seqNum
  local aliveChanged = (alive ~= ymWatch.alive)
  ymWatch.alive = alive

  if not (changed or aliveChanged or forcePush) then return end

  st.bridgeAlive = true
  st.bridgeDir = dirPath

  -- the cover is big: only read and forward it when the bridge says it changed
  local coverId = tonumber(st.coverId)
  if forcePush or aliveChanged or coverId ~= pcLastCoverId then
    pcLastCoverId = coverId
    local cover = readBridgeFile('pc_cover.txt')
    st.cover = (cover and cover:sub(1, 5) == 'data:') and cover or ''
  else
    st.cover = nil
  end
  guihooks.trigger('beamPhoneYandexState', st)
end

M.requestYandexState = function()
  pcLastCoverId = nil
  M.pollYandexState(true)
end

M.setYandexWatch = function(on)
  ymWatch.enabled = (on ~= false)
  ymWatch.acc = 0
  if ymWatch.enabled then
    ensurePcBridgeFiles()
    pcLastCoverId = nil
    M.pollYandexState(true)
  end
end

M.yandexCmd = function(action, val)
  if type(action) ~= 'string' or not PC_ALLOWED_ACTIONS[action] then return end
  ensurePcBridgeFiles()
  pcCmdSeq = pcCmdSeq + 1
  local payload = {
    seq = pcCmdSeq,
    action = action,
    val = tonumber(val) or val or 0,
    ts = (os and os.time and os.time()) or pcCmdSeq
  }
  local wrote = false
  local setDir = realSettingsDir()
  if setDir and io and io.open and jsonEncode then
    pcall(function()
      local f = io.open(setDir .. 'pc_cmd.json', 'wb')
      if f then f:write(jsonEncode(payload)); f:close(); wrote = true end
    end)
  end
  if not wrote and type(jsonWriteFile) == 'function' then
    wrote = pcall(jsonWriteFile, PC_CMD_PATH, payload, false)
  end
  if not wrote and type(writeFile) == 'function' and jsonEncode then
    pcall(writeFile, '/settings/beamphone/pc_cmd.json', jsonEncode(payload))
  end
  ymWatch.acc = 0.3 -- read the new state soon after a command
end

M.openYandexBridgeFolder = function()
  ensurePcBridgeFiles()
  local vfs = PC_BRIDGE_DIR
  local real = realPcBridgeDir()
  local fwd = real and (real:gsub('\\', '/')) or nil
  local back = real and (real:gsub('/', '\\')) or nil
  pcFolderTry = (pcFolderTry % 3) + 1
  local ok = false
  if pcFolderTry == 1 then
    ok = pcall(function() Engine.Platform.exploreFolder(vfs) end)
  elseif pcFolderTry == 2 and fwd then
    ok = pcall(function() Engine.Platform.exploreFolder(fwd) end)
  elseif pcFolderTry == 3 and back then
    ok = pcall(function() Engine.Platform.exploreFolder(back) end)
  end
  guihooks.trigger('beamPhoneYandexBridge', { path = back or real or vfs, method = pcFolderTry, ok = ok, action = 'folder' })
end


-- ---------------------------------------------------------------------
-- The player's own data (notes, call history, alarms, ...): one JSON string, stored untouched.
-- ---------------------------------------------------------------------
local function writeBridgeFile(name, str)
  local setDir = realSettingsDir()
  if setDir and io and io.open then
    local ok = pcall(function()
      local f = io.open(setDir .. name, 'wb')
      if f then f:write(str); f:close() else error('open') end
    end)
    if ok then return true end
  end
  if type(writeFile) == 'function' then
    return pcall(writeFile, '/settings/beamphone/' .. name, str)
  end
  return false
end

M.saveUserData = function(json)
  if type(json) ~= 'string' or #json == 0 or #json > 3000000 then return end
  pcall(function() if not FS:directoryExists('/settings/beamphone/') then FS:directoryCreate('/settings/beamphone/', true) end end)
  writeBridgeFile('userdata.json', json)
end

M.requestUserData = function()
  local raw = readBridgeFile('userdata.json')
  if raw then raw = raw:gsub('^\239\187\191', '') end
  guihooks.trigger('beamPhoneUserData', { json = raw or '' })
end


-- ---------------------------------------------------------------------
-- Flashlight: a real spot light in the game world that follows the camera (the Control Center tile).
-- If this game version cannot create the light, the phone is told and the tile says so.
-- ---------------------------------------------------------------------
local function flashRemove()
  if flash.obj then pcall(function() flash.obj:delete() end) end
  if flash.glow then pcall(function() flash.glow:delete() end) end
  flash.obj = nil
  flash.glow = nil
  flash.lvl = 0
  flash.applied = -1
end

-- the light objects belong to the level: when the level ends they are gone, so drop our handles and switch the phone's tile off
flashDrop = function(tellPhone)
  local was = flash.on
  flash.on = false
  flashRemove()
  if tellPhone and was then guihooks.trigger('beamPhoneFlashlight', { ok = true, on = false }) end
end

flashUpdate = function(dt)
  if not flash.obj then flash.lvl = 0; return end
  -- ramp the brightness toward on (1) or off (0)
  local goal = flash.on and 1 or 0
  local step = (tonumber(dt) or 0) / FLASH.fadeSeconds
  if flash.lvl < goal then flash.lvl = math.min(goal, flash.lvl + step)
  elseif flash.lvl > goal then flash.lvl = math.max(goal, flash.lvl - step) end
  pcall(function()
    if flash.on or flash.lvl > 0 then
      local p = core_camera.getPosition()
      local q = core_camera.getQuat()
      flash.obj:setPosRot(p.x, p.y, p.z, q.x, q.y, q.z, q.w)
      if flash.glow then
        local gp = p
        pcall(function() gp = p + (q * vec3(0, 1, 0)) * 1.2 end)   -- a little ahead of the camera
        flash.glow:setPosRot(gp.x, gp.y, gp.z, 0, 0, 0, 1)
      end
    end
    -- only touch the lights' fields when the value really changed
    local k = math.floor(flash.lvl * 100 + 0.5) / 100
    if k ~= flash.applied then
      flash.applied = k
      flash.obj:setField('brightness', 0, tostring(FLASH.brightness * k))
      if flash.obj.postApply then flash.obj:postApply() end
      if flash.glow then
        flash.glow:setField('brightness', 0, tostring(FLASH.glowBrightness * k))
        if flash.glow.postApply then flash.glow:postApply() end
      end
    end
  end)
  if not flash.on and flash.lvl <= 0 then flashRemove() end   -- fully faded out: take the lights out of the world
end

local function flashMake(class, name, fields)
  local l = createObject(class)
  for k, v in pairs(fields) do l:setField(k, 0, tostring(v)) end
  l.canSave = false
  l:registerObject(name)
  if scenetree and scenetree.MissionGroup then scenetree.MissionGroup:addObject(l) end
  return l
end

M.setFlashlight = function(on)
  on = (on == true)
  if not on then
    flash.on = false                       -- flashUpdate fades it out, then removes the lights
    if not flash.obj then flash.lvl = 0 end
    return
  end
  if not flash.obj then
    pcall(function()
      flash.obj = flashMake('SpotLight', 'beamphone_flashlight', {
        color = FLASH.color, brightness = 0, range = FLASH.range,
        innerAngle = FLASH.innerAngle, outerAngle = FLASH.outerAngle })
      flash.lvl = 0
      flash.applied = 0
    end)
    -- the glow is optional: if this build refuses it the beam alone still works
    pcall(function()
      flash.glow = flashMake('PointLight', 'beamphone_flashglow', {
        color = FLASH.color, brightness = 0, radius = FLASH.glowRadius })
    end)
  end
  if not flash.obj then
    flash.on = false
    guihooks.trigger('beamPhoneFlashlight', { ok = false })
    return
  end
  flash.on = true
  flashUpdate(0)
  guihooks.trigger('beamPhoneFlashlight', { ok = true, on = true })
end


local function onExtensionLoaded()
  log('I', 'beamphone', 'BeamPhone musicScanner extension loaded.')
end

M.onExtensionLoaded = onExtensionLoaded

return M
