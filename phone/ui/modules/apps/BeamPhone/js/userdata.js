// BeamPhone :: js/userdata.js -- everything the player creates in the phone (notes, call history, alarms, world
// clocks, Control Center switches) lives here and is kept for good.
//
// It is saved as one JSON file in the game's settings folder (settings/beamphone/userdata.json), so it survives
// restarts, mod updates and reinstalling the mod. A copy in localStorage is kept as a safety net.
(function () {
  'use strict';
  window.BeamPhone = window.BeamPhone || {};

  var LS_KEY = 'bp_userdata_v1';
  var data = {};
  var timer = null;
  var listeners = [];

  try {
    var raw = localStorage.getItem(LS_KEY);
    if (raw) { var parsed = JSON.parse(raw); if (parsed && typeof parsed === 'object') data = parsed; }
  } catch (e) {}

  function fire(key) {
    for (var i = 0; i < listeners.length; i++) { try { listeners[i](key); } catch (e) {} }
  }

  function saveNow() {
    clearTimeout(timer);
    data.ts = Date.now();
    var json;
    try { json = JSON.stringify(data); } catch (e) { return; }
    try { localStorage.setItem(LS_KEY, json); } catch (e) {}
    var B = window.BeamPhone.bridge;
    if (B && B.saveUserData) B.saveUserData(json);
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(saveNow, 450);
  }

  window.BeamPhone.userData = {
    get: function (key, def) { return data[key] === undefined ? def : data[key]; },
    set: function (key, value) { data[key] = value; schedule(); fire(key); },
    // call after changing an object / array that was obtained with get()
    touch: function (key) { schedule(); fire(key); },
    flush: saveNow,
    onChange: function (fn) { listeners.push(fn); },
    // the saved file arrived from the game: it wins when it is newer than what this page remembers
    applyFromLua: function (json) {
      if (!window.BeamPhone.userDataLoaded) { window.BeamPhone.userDataLoaded = true; fire('loaded'); }
      if (!json) return;
      try {
        var d = JSON.parse(json);
        if (d && typeof d === 'object' && (d.ts || 0) >= (data.ts || 0)) { data = d; fire('*'); }
      } catch (e) {}
    }
  };

  window.addEventListener('beforeunload', function () { if (timer) saveNow(); });
})();
