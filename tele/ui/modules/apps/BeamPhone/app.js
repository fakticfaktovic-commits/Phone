// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: ui/modules/apps/BeamPhone/app.js
//
// This is the ONE file BeamNG's UI Apps system is guaranteed to load
// automatically for us (per the official "Creating an app" docs: an app is
// app.js + app.json + optional app.png). Everything else (separate CSS files,
// separate JS modules for audio/library/UI/bridge logic) is loaded by hand
// from here, using plain DOM APIs, which is standard, sandbox-safe browser
// behaviour inside CEF.
//
// IMPORTANT (changed from an earlier version): the phone now renders INSIDE
// this directive's own element, not on document.body. BeamNG's Apps are
// small, user-positioned/resized HUD widgets (like a speedometer) -- clicks
// outside the app's own box are meant to reach the game/vehicle underneath.
// An earlier version of this mod appended a full-viewport overlay to <body>,
// which silently captured mouse input across the WHOLE screen while open,
// making it impossible to control the vehicle at the same time. Rendering
// inside the app's own box (sized via app.json, resizable like any app)
// fixes that: only the phone's own on-screen rectangle ever captures clicks.

(function () {
  console.log('[BeamPhone] app.js executing');
  var BASE = '/ui/modules/apps/BeamPhone/';

  var CSS_FILES = [
    BASE + 'styles/phone.css',
    BASE + 'styles/home.css',
    BASE + 'styles/music.css',
    BASE + 'styles/extra.css',
    BASE + 'styles/notifications.css',
    BASE + 'styles/island.css',
    BASE + 'styles/maps.css',
    BASE + 'styles/lockClock.css',
    BASE + 'styles/yandexMusic.css',
    BASE + 'styles/streamUi.css',
    BASE + 'styles/telegram.css',
    BASE + 'styles/crash.css',
    BASE + 'styles/controlCenter.css',
    BASE + 'styles/hardware.css',
    BASE + 'styles/musicApp.css',
    BASE + 'styles/clockApp.css',
    BASE + 'styles/notesApp.css',
    BASE + 'styles/phoneApp.css',
    BASE + 'styles/setup.css',
    BASE + 'styles/bankApp.css',
    BASE + 'styles/uberApp.css',
    BASE + 'styles/taxiCareer.css',
    BASE + 'styles/dealership.css',
    BASE + 'styles/faceId.css',
    BASE + 'styles/clean.css',
    BASE + 'styles/glass.css',
    BASE + 'styles/animations.css'
  ];

  // Order matters: later files depend on earlier ones (app.js orchestrates last).
  var JS_FILES = [
    BASE + 'js/audioPlayer.js',
    BASE + 'js/musicLibrary.js',
    BASE + 'js/beamngBridge.js',
    BASE + 'js/spatialAudio.js',
    BASE + 'js/notifications.js',
    BASE + 'js/island.js',
    BASE + 'js/lockClock.js',
    BASE + 'js/yandexMusic.js',
    BASE + 'js/glass.js',
    BASE + 'js/navMap.js',
    BASE + 'js/userdata.js',
    BASE + 'js/profile.js',
    BASE + 'js/world.js',
    BASE + 'js/taxiCareer.js',
    BASE + 'js/carPhoto.js',
    BASE + 'js/faceId.js',
    BASE + 'js/phoneApp.js',
    BASE + 'js/notesApp.js',
    BASE + 'js/clockApp.js',
    BASE + 'js/onboarding.js',
    BASE + 'js/bankApp.js',
    BASE + 'js/bankExtra.js',
    BASE + 'js/uberApp.js',
    BASE + 'js/taxiCareerApp.js',
    BASE + 'js/dealershipApp.js',
    BASE + 'js/musicApp.js',
    BASE + 'js/controlCenter.js',
    BASE + 'js/hardware.js',
    BASE + 'js/ui.js'
  ];

  function loadCss(files) {
    files.forEach(function (href) {
      if (document.querySelector('link[data-beamphone][href="' + href + '"]')) return;
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.type = 'text/css';
      link.href = href;
      link.setAttribute('data-beamphone', '1');
      document.head.appendChild(link);
    });
  }

  function loadScriptsSequential(files, onDone) {
    var i = 0;
    function next() {
      if (i >= files.length) { onDone(); return; }
      var src = files[i++];
      if (window.__beamPhoneLoaded && window.__beamPhoneLoaded[src]) { next(); return; }
      var script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.onload = function () {
        window.__beamPhoneLoaded = window.__beamPhoneLoaded || {};
        window.__beamPhoneLoaded[src] = true;
        next();
      };
      script.onerror = function () {
        console.error('[BeamPhone] Failed to load script: ' + src);
        next();
      };
      document.head.appendChild(script);
    }
    next();
  }

  // Kick off asset loading exactly once, the first time this file is parsed,
  // and expose a "ready" promise the directive can wait on.
  if (!window.__beamPhoneAssetsPromise) {
    loadCss(CSS_FILES);
    window.__beamPhoneAssetsPromise = new Promise(function (resolve) {
      loadScriptsSequential(JS_FILES, resolve);
    });
  }

  angular.module('beamng.apps')
    .directive('beamPhoneApp', [function () {
      return {
        template: '<div class="beamphone-app-container"></div>',
        replace: true,
        restrict: 'EA',
        scope: true,
        link: function (scope, element) {
          window.__beamPhoneAssetsPromise.then(function () {
            if (!window.BeamPhone || !window.BeamPhone.ui) {
              console.error(
                '[BeamPhone] FATAL: assets finished loading but window.BeamPhone.ui is missing. ' +
                'This means one of the JS files (audioPlayer.js / musicLibrary.js / beamngBridge.js / ui.js) ' +
                'failed to load or threw an error while executing. Check above for a ' +
                '"[BeamPhone] Failed to load script" line or any red error.'
              );
              return;
            }
            try {
              window.BeamPhone.ui.mount(element[0]);
              window.BeamPhone.bridge.init(scope);
              console.log('[BeamPhone] mount + bridge init completed successfully');
            } catch (err) {
              console.error('[BeamPhone] FATAL: exception during mount/init:', err);
            }
          }).catch(function (err) {
            console.error('[BeamPhone] FATAL: asset loading promise itself rejected:', err);
          });

          scope.$on('$destroy', function () {
            if (window.BeamPhone && window.BeamPhone.ui && window.BeamPhone.ui.unmount) {
              window.BeamPhone.ui.unmount(element[0]);
            }
          });
        }
      };
    }]);
})();
