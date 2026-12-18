// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/beamngBridge.js
//
// This is the only file that talks to Angular/BeamNG directly. It exists so
// the rest of the mod (audioPlayer.js, musicLibrary.js, ui.js) stays plain,
// framework-agnostic JS.
//
//   Lua -> UI:  guihooks.trigger('beamPhoneToggle')       (see musicScanner.lua)
//               guihooks.trigger('beamPhoneMusicList', {...})
//   UI  -> Lua: bngApi.engineLua("extensions.beamphone_musicScanner.requestMusicScan()")
//
// guihooks events are delivered as normal Angular broadcasts, so any scope's
// $on() picks them up -- that's why app.js hands us its directive `scope`.

(function () {
  window.BeamPhone = window.BeamPhone || {};

  var hasScannedOnce = false;
  var scanTimeoutHandle = null;
  var SCAN_TIMEOUT_MS = 4000;
  var telemetryPollHandle = null;
  var TELEMETRY_POLL_MS = 1000;

  function requestTelemetry() {
    if (window.bngApi && window.bngApi.engineLua) {
      window.bngApi.engineLua(
        "extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.requestTelemetry()"
      );
    }
  }

  // Only ever polls while the Maps or Clock screen is actually visible --
  // never in the background, per the "no needless heavy loops" requirement.
  function startTelemetryPolling() {
    if (telemetryPollHandle) return;
    requestTelemetry();
    telemetryPollHandle = setInterval(requestTelemetry, TELEMETRY_POLL_MS);
  }

  function stopTelemetryPolling() {
    if (telemetryPollHandle) { clearInterval(telemetryPollHandle); telemetryPollHandle = null; }
  }

  // Lightweight watcher used for notifications: runs whenever the phone is open
  // (not only inside the Maps/Clock/Car apps) and only asks for the engine state.
  var vehWatchHandle = null;
  function requestVehState() {
    if (window.bngApi && window.bngApi.engineLua) {
      window.bngApi.engineLua(
        "extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.requestVehState()"
      );
    }
  }
  function startVehWatch() {
    if (vehWatchHandle) return;
    requestVehState();
    vehWatchHandle = setInterval(requestVehState, 1000);
  }
  function stopVehWatch() {
    if (vehWatchHandle) { clearInterval(vehWatchHandle); vehWatchHandle = null; }
  }

  function vehicleAction(action) {
    // remember when the phone itself started the engine, so it doesn't notify about it
    if (action === 'engine_start' || action === 'engine_stop') window.BeamPhone.ownEngineActionAt = Date.now();
    if (window.bngApi && window.bngApi.engineLua) {
      window.bngApi.engineLua(
        "extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.vehicleAction('" + action + "')"
      );
    }
  }

  function lua(cmd) {
    if (window.bngApi && window.bngApi.engineLua) window.bngApi.engineLua(cmd);
  }

  function openMusicFolder() { lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.openMusicFolder()"); }
  function requestEnv() { lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.requestEnv()"); }
  function setHour(h) { lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.setHour(" + (+h) + ")"); }
  function setTimeFlow(f) { lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.setTimeFlow(" + (+f) + ")"); }
  function setWeather(key, v) { lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.setWeather('" + String(key).replace(/[^a-z]/g, '') + "'," + (+v) + ")"); }
  function setWeatherPreset(name) { lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.setWeatherPreset('" + String(name).replace(/[^a-z]/g, '') + "')"); }

  function prepareNativeMap() { lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.prepareNativeMap()"); }
  // Real-time streams from Lua (car pose for the map, camera pose for spatial
  // audio). Only switched on while something actually needs them.
  var streamWant = { pose: false, listener: false };
  var streamOwners = { pose: {}, listener: {} }; // who wants each stream (map, spatial audio, ...)
  var streamSent = '';
  function setStreamWant(kind, on, owner) {
    var who = owner || '_';
    if (on) streamOwners[kind][who] = true; else delete streamOwners[kind][who];
    streamWant[kind] = Object.keys(streamOwners[kind]).length > 0;
    var sig = streamWant.pose + ',' + streamWant.listener;
    if (sig === streamSent) return;
    streamSent = sig;
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.setStreams(" + streamWant.pose + "," + streamWant.listener + ")");
  }

  function savePref(key, value) {
    var k = String(key).replace(/[^A-Za-z]/g, '');
    var v = typeof value === 'boolean' ? String(value) : "'" + String(value).replace(/[^A-Za-z0-9_-]/g, '') + "'";
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.savePref('" + k + "'," + v + ")");
  }

  function openUrl(url) {
    var safe = String(url).replace(/[^A-Za-z0-9:\/._~?#=&%-]/g, '');
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.openUrl('" + safe + "')");
  }

  function requestNaviData() { lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.requestNaviData()"); }
  function requestMap() { lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.requestMap()"); }
  function requestRoute() { lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.requestRoute()"); }
  var routePollHandle = null;
  function startRoutePolling() {
    if (routePollHandle) return;
    requestRoute();
    routePollHandle = setInterval(requestRoute, 1000);
  }
  function stopRoutePolling() {
    if (routePollHandle) { clearInterval(routePollHandle); routePollHandle = null; }
  }

  var envPollHandle = null;
  function startEnvPolling() {
    if (envPollHandle) return;
    requestEnv();
    envPollHandle = setInterval(requestEnv, 1000);
  }
  function stopEnvPolling() {
    if (envPollHandle) { clearInterval(envPollHandle); envPollHandle = null; }
  }

  function saveWallpaper(key) {
    if (window.bngApi && window.bngApi.engineLua) {
      window.bngApi.engineLua(
        "extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.saveWallpaper('" + key + "')"
      );
    }
  }

  function saveLanguage(code) {
    if (window.bngApi && window.bngApi.engineLua) {
      window.bngApi.engineLua(
        "extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.saveLanguage('" + code + "')"
      );
    }
  }

  // the player's own data (notes, calls, alarms...) as one JSON string; Lua stores it in settings/beamphone/userdata.json
  function saveUserData(json) {
    if (typeof json !== 'string' || json.length > 3000000) return;
    var esc = json.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n');
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.saveUserData('" + esc + "')");
  }

  // taxi: the world side lives in its own extension; only numbers go over
  var RIDE_CMDS = { requestOrder: 4, accept: 1, cancel: 0, reset: 0, ping: 0, status: 0 };
  function ride(cmd) {
    if (!RIDE_CMDS.hasOwnProperty(cmd)) return;
    var args = [];
    for (var i = 1; i <= RIDE_CMDS[cmd]; i++) { var n = +arguments[i]; args.push(isFinite(n) ? n : 0); }
    lua("extensions.load('beamphone_rides'); extensions.beamphone_rides." + cmd + "(" + args.join(',') + ")");
  }

  // world (cameras, vehicle info, stations, refuelling) and passenger mode: same idea, other extensions
  function makeFacade(ext, cmds) {
    return function (cmd) {
      if (!cmds.hasOwnProperty(cmd)) return;
      var args = [];
      for (var i = 1; i <= cmds[cmd]; i++) { var n = +arguments[i]; args.push(isFinite(n) ? n : 0); }
      lua("extensions.load('" + ext + "'); extensions." + ext + "." + cmd + "(" + args.join(',') + ")");
    };
  }
  var world = makeFacade('beamphone_world', { setFines: 1, setCamDraw: 1, vehicleInfo: 0, fuelScan: 1, fuelRoute: 2, fuelClear: 0, fuelInfo: 0, fuelFill: 2, repair: 0, repairScan: 0, towRepair: 2, careerCatalog: 0, careerSpawn: 3, dealershipCatalog: 0, dealershipSpawn: 3 });
  var passenger = makeFacade('beamphone_passenger', { suggest: 2, order: 4, cancel: 0, reset: 0, status: 0, marker: 0 });

  function requestUserData() {
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.requestUserData()");
  }

  // Typing: while a text field of the phone has focus, tell the game to hand the keyboard to the UI instead of the
  // driving controls. Both calls are optional on purpose: whichever exists in this game version is used.
  function setTyping(on) {
    var v = on ? 'true' : 'false';
    lua("pcall(function() if setCEFTyping then setCEFTyping(" + v + ") end end) pcall(function() if setCEFFocus then setCEFFocus(" + v + ") end end)");
  }

  function setFlashlight(on) {
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.setFlashlight(" + (on ? 'true' : 'false') + ")");
  }

  function setCrashDetect(on) {
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.setCrashDetect(" + (on ? 'true' : 'false') + ", 30)");
  }

  function crashFlowEnded() {
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.crashFlowEnded()");
  }

  function requestYandexState() {
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.requestYandexState()");
  }

  function setYandexWatch(on) {
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.setYandexWatch(" + (on ? 'true' : 'false') + ")");
  }

  function yandexCmd(action, val) {
    var safeAct = String(action || '').replace(/[^a-z_]/g, '');
    // numbers (seek seconds, volume %) or one of the three repeat modes; anything else is sent as 0
    var arg = 0;
    if (typeof val === 'number' && isFinite(val)) arg = val;
    else if (val === 'off' || val === 'all' || val === 'one') arg = "'" + val + "'";
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.yandexCmd('" + safeAct + "'," + arg + ")");
  }

  function openYandexBridgeFolder() {
    lua("extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.openYandexBridgeFolder()");
  }

  function requestPrefs() {
    if (window.bngApi && window.bngApi.engineLua) {
      window.bngApi.engineLua(
        "extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.requestPrefs()"
      );
    }
  }

  function requestMusicScan() {
    console.log('[BeamPhone] requesting music scan from Lua...');
    if (window.bngApi && window.bngApi.engineLua) {
      // extensions.load(...) is idempotent and defends against the
      // beamphone_musicScanner extension having been unloaded on a level
      // change (garage <-> freeroam <-> career) since it was last used.
      window.bngApi.engineLua(
        "extensions.load('beamphone_musicScanner'); extensions.beamphone_musicScanner.requestMusicScan()"
      );
    } else {
      console.error('[BeamPhone] bngApi.engineLua is not available!');
    }

    // Safety net: if Lua never answers (e.g. extension failed to load, typo
    // in the mod path, etc.) don't leave the screen silently blank forever --
    // show a helpful message instead after a short timeout.
    if (scanTimeoutHandle) clearTimeout(scanTimeoutHandle);
    scanTimeoutHandle = setTimeout(function () {
      console.warn('[BeamPhone] No response from Lua after ' + SCAN_TIMEOUT_MS + 'ms.');
      if (window.BeamPhone.ui && window.BeamPhone.ui.onLibraryUpdated) {
        window.BeamPhone.ui.onLibraryUpdated({ empty: true, error: 'no_response', musicDir: '' });
      }
    }, SCAN_TIMEOUT_MS);
  }

  var bridgeWired = false;
  var wiredRoot = null;
  var wiredOffs = [];

  function init(scope) {
    // BeamNG appears to re-link this directive periodically during normal
    // play (e.g. on camera view changes) without a clean scope teardown
    // first. Registering on the local `scope` every time would accumulate
    // duplicate listeners across those re-links (each real key press then
    // fires the toggle handler multiple times, and old listeners can end up
    // bound to an already-detached widget). $rootScope persists for the
    // whole game session, so registering everything there ONCE avoids all
    // of that -- guihooks events are broadcast from $rootScope anyway, so
    // any descendant scope (including $rootScope itself) receives them.
    var rootScope = scope.$root || scope;
    // The Angular app can be re-bootstrapped (UI reload, level change) while this
    // script's closure survives: then $rootScope is a NEW object and listeners that
    // were registered on the old one never fire again (F3 reaches Lua but the phone
    // never opens). So remember WHICH root we are wired to and re-wire when it changes.
    if (bridgeWired && wiredRoot === rootScope && !rootScope.$$destroyed) {
      console.log('[BeamPhone] bridge.init(): already wired this session, skipping re-registration');
      return;
    }
    if (bridgeWired) {
      console.warn('[BeamPhone] bridge.init(): $rootScope changed, re-registering listeners');
      wiredOffs.forEach(function (off) { try { off(); } catch (e) {} });
    }
    wiredOffs = [];
    wiredRoot = rootScope;
    bridgeWired = true;
    var origOn = rootScope.$on;
    var on = function (name, fn) { wiredOffs.push(origOn.call(rootScope, name, fn)); };

    // Lua tells us to open/close the phone.
    var lastToggleAt = 0;
    on('beamPhoneToggle', function () {
      console.log('[BeamPhone] beamPhoneToggle event received');
      var now = Date.now();
      if (now - lastToggleAt < 250) {
        console.warn('[BeamPhone] Ignoring a duplicate beamPhoneToggle event fired ' + (now - lastToggleAt) +
          'ms after the last one.');
        return;
      }
      lastToggleAt = now;

      try {
        var willOpen = window.BeamPhone.ui.toggleOpen();
        console.log('[BeamPhone] toggleOpen() -> willOpen=' + willOpen);
        // Only auto-scan the folder the first time the phone is actually opened
        // (spec #19: load at open/init, never poll every frame/second). The
        // user can still force a rescan later via the "Обновить" button.
        if (willOpen && !hasScannedOnce) {
          hasScannedOnce = true;
          requestMusicScan();
        }
      } catch (err) {
        console.error('[BeamPhone] FATAL: exception inside toggleOpen():', err);
      }
    });

    // Lua sends us the real track list after scanning the music/ folder.
    on('beamPhoneMusicList', function (event, data) {
      console.log('[BeamPhone] received music list from Lua:', data);
      if (scanTimeoutHandle) { clearTimeout(scanTimeoutHandle); scanTimeoutHandle = null; }
      window.BeamPhone.musicLibrary.handleScanResult(data);
    });

    // Lua sends us real vehicle/world telemetry (position, speed, heading,
    // level, in-game time of day) for the Maps and Clock apps.
    on('beamPhoneTelemetry', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onTelemetry) {
        window.BeamPhone.ui.onTelemetry(data);
      }
    });

    on('beamPhoneVehState', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onVehState) window.BeamPhone.ui.onVehState(data);
    });

    on('beamPhoneEnv', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onEnv) window.BeamPhone.ui.onEnv(data);
    });
    on('beamPhoneMap', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onMapData) window.BeamPhone.ui.onMapData(data);
    });
    on('beamPhoneFolder', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onFolder) window.BeamPhone.ui.onFolder(data);
    });
    on('beamPhoneOpenUrl', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onOpenUrl) window.BeamPhone.ui.onOpenUrl(data);
    });
    on('beamPhonePose', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onPose) window.BeamPhone.ui.onPose(data);
    });
    on('beamPhoneListener', function (event, data) {
      if (window.BeamPhone.spatial && window.BeamPhone.spatial.onListener) window.BeamPhone.spatial.onListener(data);
      if (window.BeamPhone.ui && window.BeamPhone.ui.onCamera) window.BeamPhone.ui.onCamera(data);
    });
    on('beamPhoneNaviData', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onNaviData) window.BeamPhone.ui.onNaviData(data);
    });
    on('beamPhoneRoute', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onRouteData) window.BeamPhone.ui.onRouteData(data);
    });
    on('beamPhoneMapDirty', function () {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onMapDirty) window.BeamPhone.ui.onMapDirty();
    });
    on('beamPhoneActionResult', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onActionResult) window.BeamPhone.ui.onActionResult(data);
    });

    // Real engine performance curve, broadcast by the game itself whenever
    // the current vehicle's engine data is (re)computed. Confirmed working
    // via the same event used by the well-known "Dragy" BeamNG mod.
    on('TorqueCurveChanged', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onTorqueCurve) {
        window.BeamPhone.ui.onTorqueCurve(data);
      }
    });

    // Real-time vehicle electrics/sensor stream (throttle, airspeed,
    // odometer, ...), broadcast continuously by the game's own UI streams
    // system -- same channel the "Dragy" mod uses for 0-100/quarter-mile
    // timing. Only meaningful while a vehicle is active.
    on('streamsUpdate', function (event, streams) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onStreamsUpdate) {
        window.BeamPhone.ui.onStreamsUpdate(streams);
      }
    });

    // Lua sends us the previously saved wallpaper choice (if any) on request.
    on('beamPhonePrefs', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onPrefs) {
        window.BeamPhone.ui.onPrefs(data);
      }
    });
    // State of the PC media session (read by Lua from the bridge's state file) and folder hints
    on('beamPhoneYandexState', function (event, data) {
      if (window.BeamPhone.yandexMusic && window.BeamPhone.yandexMusic.handleStateFromLua) {
        window.BeamPhone.yandexMusic.handleStateFromLua(data);
      }
    });
    on('beamPhoneFlashlight', function (event, data) {
      if (window.BeamPhone.controlCenter && window.BeamPhone.controlCenter.onFlashlight) window.BeamPhone.controlCenter.onFlashlight(!!(data && data.ok), data && data.on);
    });
    on('beamPhoneUserData', function (event, data) {
      if (window.BeamPhone.userData && data) window.BeamPhone.userData.applyFromLua(data.json);
    });
    requestUserData();
    on('beamPhoneWorld', function (event, data) {
      if (window.BeamPhone.world && window.BeamPhone.world.onEvent) window.BeamPhone.world.onEvent(data || {});
    });
    on('beamPhonePassenger', function (event, data) {
      if (window.BeamPhone.passenger && window.BeamPhone.passenger.onEvent) window.BeamPhone.passenger.onEvent(data || {});
    });
    on('beamPhoneRide', function (event, data) {
      if (window.BeamPhone.uber && window.BeamPhone.uber.onRide) window.BeamPhone.uber.onRide(data || {});
    });
    // Lua detected a severe crash: the phone wakes up and shows the emergency screen
    on('beamPhoneCrash', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onCrash) window.BeamPhone.ui.onCrash(data || {});
    });
    // the car was reset / repaired / respawned: the crash mode ends and waits for the next crash
    on('beamPhoneCrashDismiss', function () {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onCrashDismiss) window.BeamPhone.ui.onCrashDismiss();
    });
    on('beamPhoneYandexBridge', function (event, data) {
      if (window.BeamPhone.ui && window.BeamPhone.ui.onYandexBridge) {
        window.BeamPhone.ui.onYandexBridge(data);
      }
    });
    requestPrefs();

    // Keep the UI in sync with the real <audio> element at all times, even
    // while the phone is closed, so re-opening it shows the true state.
    window.BeamPhone.audioPlayer.onStateChange(function (state) {
      window.BeamPhone.ui.renderPlayerState(state);
    });
  }

  window.BeamPhone.bridge = {
    init: init,
    requestMusicScan: requestMusicScan,
    startTelemetryPolling: startTelemetryPolling,
    stopTelemetryPolling: stopTelemetryPolling,
    vehicleAction: vehicleAction,
    startVehWatch: startVehWatch,
    stopVehWatch: stopVehWatch,
    openMusicFolder: openMusicFolder,
    requestMap: requestMap,
    requestNaviData: requestNaviData,
    openUrl: openUrl,
    setStreamWant: setStreamWant,
    savePref: savePref,
    prepareNativeMap: prepareNativeMap,
    requestRoute: requestRoute,
    startRoutePolling: startRoutePolling,
    stopRoutePolling: stopRoutePolling,
    requestEnv: requestEnv,
    startEnvPolling: startEnvPolling,
    stopEnvPolling: stopEnvPolling,
    setHour: setHour,
    setTimeFlow: setTimeFlow,
    setWeather: setWeather,
    setWeatherPreset: setWeatherPreset,
    saveWallpaper: saveWallpaper,
    saveLanguage: saveLanguage,
    requestPrefs: requestPrefs,
    requestYandexState: requestYandexState,
    setCrashDetect: setCrashDetect,
    setFlashlight: setFlashlight,
    setTyping: setTyping,
    saveUserData: saveUserData,
    requestUserData: requestUserData,
    ride: ride,
    world: world,
    passenger: passenger,
    crashFlowEnded: crashFlowEnded,
    setYandexWatch: setYandexWatch,
    yandexCmd: yandexCmd,
    openYandexBridgeFolder: openYandexBridgeFolder
  };
})();
