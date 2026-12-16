// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/yandexMusic.js
//
// Universal Multi-Platform Desktop Music Controller & State Client (Windows 10/11 GSMTC bridge).
// Receives real-time track metadata, cover art, and timeline position from Lua
// (which reads settings/beamphone/ym_state.json updated by the background
// PowerShell WinRT MediaSession helper) and sends transport commands back.
// Shared across all 4 visual themes: Yandex Music, Spotify, SoundCloud, and VK Music.

(function () {
  window.BeamPhone = window.BeamPhone || {};

  var COVER_YANDEX =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">' +
        '<defs>' +
          '<radialGradient id="yg" cx="50%" cy="38%" r="65%">' +
            '<stop offset="0%" stop-color="#ffdd55"/>' +
            '<stop offset="55%" stop-color="#f59e0b"/>' +
            '<stop offset="100%" stop-color="#181510"/>' +
          '</radialGradient>' +
        '</defs>' +
        '<rect width="240" height="240" rx="28" fill="#14110e"/>' +
        '<circle cx="120" cy="120" r="88" fill="url(#yg)" opacity="0.92"/>' +
        '<circle cx="120" cy="120" r="34" fill="#14110e"/>' +
        '<path d="M108 103 L140 120 L108 137 Z" fill="#ffdd55"/>' +
      '</svg>'
    );

  var COVER_SPOTIFY =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">' +
        '<defs>' +
          '<linearGradient id="sg" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0%" stop-color="#e11d38"/>' +
            '<stop offset="100%" stop-color="#9f1229"/>' +
          '</linearGradient>' +
        '</defs>' +
        '<rect width="240" height="240" fill="url(#sg)"/>' +
        '<rect x="74" y="74" width="92" height="92" fill="#2b2124" stroke="#facc15" stroke-width="4"/>' +
        '<rect x="82" y="82" width="25" height="25" fill="#994d33"/>' +
        '<rect x="107" y="82" width="25" height="25" fill="#d48c70"/>' +
        '<rect x="132" y="82" width="26" height="25" fill="#7aa2c4"/>' +
        '<rect x="82" y="107" width="25" height="25" fill="#5e3a24"/>' +
        '<rect x="107" y="107" width="25" height="25" fill="#c98a6b"/>' +
        '<rect x="132" y="107" width="26" height="25" fill="#46769e"/>' +
        '<rect x="82" y="132" width="25" height="26" fill="#2b6cb0"/>' +
        '<rect x="107" y="132" width="25" height="26" fill="#7c4a32"/>' +
        '<rect x="132" y="132" width="26" height="26" fill="#2d3748"/>' +
        '<rect x="192" y="206" width="34" height="20" rx="2" fill="#09090b"/>' +
        '<rect x="196" y="211" width="26" height="3" fill="#ffffff"/>' +
        '<rect x="196" y="217" width="20" height="3" fill="#ffffff"/>' +
      '</svg>'
    );

  var COVER_SOUNDCLOUD =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">' +
        '<defs>' +
          '<linearGradient id="scg" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0%" stop-color="#302b29"/>' +
            '<stop offset="50%" stop-color="#191616"/>' +
            '<stop offset="100%" stop-color="#0b0a0a"/>' +
          '</linearGradient>' +
          '<radialGradient id="scglow" cx="65%" cy="35%" r="55%">' +
            '<stop offset="0%" stop-color="#ff5500" stop-opacity="0.48"/>' +
            '<stop offset="100%" stop-color="#ff5500" stop-opacity="0"/>' +
          '</radialGradient>' +
        '</defs>' +
        '<rect width="240" height="240" fill="url(#scg)"/>' +
        '<rect width="240" height="240" fill="url(#scglow)"/>' +
        '<circle cx="120" cy="112" r="56" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>' +
        '<path d="M98 126a22 22 0 0 1 20-21.8 29 29 0 0 1 54 11.3A16 16 0 0 1 174 147h-54a21 21 0 0 1-22-21z" fill="#ff5500" opacity="0.88"/>' +
        '<rect x="66" y="106" width="5" height="41" rx="2.5" fill="#ff5500"/>' +
        '<rect x="76" y="96" width="5" height="51" rx="2.5" fill="#ff5500"/>' +
        '<rect x="86" y="102" width="5" height="45" rx="2.5" fill="#ff5500"/>' +
      '</svg>'
    );

  // Faithful 3D glowing blue note artwork matching the VK Music reference screenshot
  var COVER_VK =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 280">' +
        '<defs>' +
          '<linearGradient id="vkbg" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0%" stop-color="#3b68ff"/>' +
            '<stop offset="50%" stop-color="#1e65ff"/>' +
            '<stop offset="100%" stop-color="#2c54f5"/>' +
          '</linearGradient>' +
          '<radialGradient id="vkglow1" cx="35%" cy="62%" r="55%">' +
            '<stop offset="0%" stop-color="#00d4ff" stop-opacity="0.9"/>' +
            '<stop offset="60%" stop-color="#0077ff" stop-opacity="0.45"/>' +
            '<stop offset="100%" stop-color="#2250f4" stop-opacity="0"/>' +
          '</radialGradient>' +
          '<linearGradient id="vknote" x1="0.15" y1="0.05" x2="0.85" y2="0.95">' +
            '<stop offset="0%" stop-color="#8ce7ff"/>' +
            '<stop offset="35%" stop-color="#53b8ff"/>' +
            '<stop offset="75%" stop-color="#9ad8ff"/>' +
            '<stop offset="100%" stop-color="#256aff"/>' +
          '</linearGradient>' +
          '<linearGradient id="vkinner" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0%" stop-color="#2e7dff" stop-opacity="0.85"/>' +
            '<stop offset="100%" stop-color="#9be4ff" stop-opacity="0.72"/>' +
          '</linearGradient>' +
        '</defs>' +
        '<rect width="280" height="280" rx="26" fill="url(#vkbg)"/>' +
        '<rect width="280" height="280" rx="26" fill="url(#vkglow1)"/>' +
        '<path d="M92 205 C92 162 40 142 12 168 L12 252 C46 276 92 248 92 205 Z" fill="url(#vknote)" opacity="0.88"/>' +
        '<path d="M84 222 L84 58 C84 35 98 22 124 18 L242 5 L242 182 C242 222 198 248 164 234 C136 222 140 175 182 164 C205 158 222 168 228 178 L228 96 L112 114 L112 224 C112 256 84 268 62 264 Z" fill="url(#vknote)" opacity="0.92"/>' +
        '<path d="M110 72 L226 54 L226 146 L110 164 Z" fill="url(#vkinner)"/>' +
        '<path d="M84 56 C84 35 102 22 132 18 L236 6" fill="none" stroke="#b9f2ff" stroke-width="3.5" opacity="0.8"/>' +
        '<path d="M148 214 C150 176 196 154 230 178" fill="none" stroke="#bff4ff" stroke-width="3.2" opacity="0.85"/>' +
      '</svg>'
    );

  var PLATFORM_COVERS = {
    yandex: COVER_YANDEX,
    spotify: COVER_SPOTIFY,
    soundcloud: COVER_SOUNDCLOUD,
    vk: COVER_VK,
  };

  var state = {
    connected: false,
    bridgeAlive: false,
    diag: null,
    bridgeDir: 'BeamNG.drive/beamphone/pc_bridge/',
    appId: '',
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    volume: 0.8,
    muted: false,
    repeatMode: 'all', // 'off' (выкл) | 'all' (повтор альбома) | 'one' (повтор трека)
    repeat: true,
    currentTrack: null,
  };

  var listeners = [];
  var lastStateTs = 0;
  var interpTimer = null;
  var suppressRemotePlayUntil = 0;
  var suppressRemoteSeekUntil = 0;
  var suppressRemoteVolUntil = 0;
  var lastTrackSig = '';
  var lastManualSkipAt = 0;
  var lastAutoRepeatSeekAt = 0;
  var lastAutoRepeatPrevAt = 0;
  var volumeBeforeMute = 0.8;
  var volCmdDebounce = null;
  var lastCover = '';   // the bridge sends the cover only when it changes; keep it between states

  function emit() {
    var snap = getState();
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](snap);
      } catch (e) {}
    }
    if (window.BeamPhone.ui && typeof window.BeamPhone.ui.renderYandexState === 'function') {
      window.BeamPhone.ui.renderYandexState(snap);
    }
  }

  function sendCmd(action, val) {
    if (window.BeamPhone.bridge && typeof window.BeamPhone.bridge.yandexCmd === 'function') {
      window.BeamPhone.bridge.yandexCmd(action, val);
    }
  }

  function checkRepeatOneNearEnd() {
    if (!state.connected || state.repeatMode !== 'one') return;
    if (state.duration > 4 && state.currentTime >= state.duration - 1.35) {
      var now = Date.now();
      if (now - lastAutoRepeatSeekAt > 2500) {
        lastAutoRepeatSeekAt = now;
        state.currentTime = 0;
        suppressRemoteSeekUntil = now + 2400;
        sendCmd('seek', 0);
        emit();
      }
    }
  }

  function ensureInterpTimer() {
    if (interpTimer) return;
    interpTimer = setInterval(function () {
      if (!state.connected || !state.isPlaying) return;
      if (state.duration > 0 && state.currentTime < state.duration) {
        state.currentTime = Math.min(state.duration, state.currentTime + 0.25);
        checkRepeatOneNearEnd();
        emit();
      }
    }, 250);
  }

  function handleStateFromLua(raw) {
    if (!raw || typeof raw !== 'object') return;
    lastStateTs = Date.now();
    if (typeof raw.bridgeDir === 'string' && raw.bridgeDir) {
      state.bridgeDir = raw.bridgeDir;
    }
    state.bridgeAlive = !!raw.bridgeAlive;
    state.diag = (raw.diag && typeof raw.diag === 'object') ? raw.diag : null;
    var hasTitle = typeof raw.title === 'string' && raw.title.trim().length > 0;
    state.connected = !!(raw.connected && hasTitle);
    state.appId = raw.appId || '';

    var now = Date.now();
    if (typeof raw.volume === 'number' && isFinite(raw.volume) && raw.volume >= 0 && raw.volume <= 100) {
      if (now >= suppressRemoteVolUntil) {
        state.volume = Math.max(0, Math.min(1, raw.volume / 100));
        state.muted = state.volume <= 0.005;
      }
    }

    if (typeof raw.cover === 'string') lastCover = raw.cover;

    if (!state.connected) {
      lastCover = '';
      state.isPlaying = false;
      state.currentTime = 0;
      state.duration = 0;
      state.currentTrack = null;
      lastTrackSig = '';
      emit();
      return;
    }

    var title = (raw.title || '').trim();
    var artist = (raw.artist || '').trim() || 'Unknown artist';
    var album = (raw.album || '').trim();
    var hasCustomCover = lastCover.length > 20;
    var cover = hasCustomCover ? lastCover : COVER_YANDEX;

    var sig = title + '|' + artist;
    var trackChanged = sig !== lastTrackSig;

    // If repeatMode === 'one' and the desktop player advanced to the next song on its own
    // (without the user pressing Next/Prev), immediately return to the repeated track.
    if (
      trackChanged &&
      lastTrackSig !== '' &&
      state.repeatMode === 'one' &&
      now - lastManualSkipAt > 3500 &&
      now - lastAutoRepeatPrevAt > 3500
    ) {
      lastAutoRepeatPrevAt = now;
      sendCmd('prev');
      setTimeout(function () {
        sendCmd('seek', 0);
      }, 180);
    }

    lastTrackSig = sig;

    if (now >= suppressRemotePlayUntil) {
      state.isPlaying = !!raw.isPlaying;
    }

    var dur = Number(raw.duration);
    var pos = Number(raw.position);
    state.duration = isFinite(dur) && dur > 0 ? dur : 0;

    if (trackChanged) {
      suppressRemoteSeekUntil = 0;
    }
    if (now >= suppressRemoteSeekUntil) {
      state.currentTime = isFinite(pos) && pos >= 0 ? pos : 0;
      if (state.duration > 0 && state.currentTime > state.duration) {
        state.currentTime = state.duration;
      }
    }

    state.currentTrack = {
      id: 'ym:' + title + ':' + artist,
      title: title,
      artist: artist,
      album: album,
      coverUrl: cover,
      hasCustomCover: hasCustomCover,
      isYandex: true,
    };

    checkRepeatOneNearEnd();
    ensureInterpTimer();
    emit();
  }

  function play() {
    state.isPlaying = true;
    suppressRemotePlayUntil = Date.now() + 1800;
    sendCmd('play');
    emit();
  }

  function pause() {
    state.isPlaying = false;
    suppressRemotePlayUntil = Date.now() + 1800;
    sendCmd('pause');
    emit();
  }

  function togglePlayPause() {
    if (!state.connected) {
      sendCmd('toggle');
      return;
    }
    var nextPlaying = !state.isPlaying;
    state.isPlaying = nextPlaying;
    suppressRemotePlayUntil = Date.now() + 1800;
    sendCmd(nextPlaying ? 'play' : 'pause');
    emit();
  }

  function next() {
    lastManualSkipAt = Date.now();
    suppressRemoteSeekUntil = 0;
    sendCmd('next');
  }

  function previous() {
    lastManualSkipAt = Date.now();
    suppressRemoteSeekUntil = 0;
    if (state.currentTime > 4) {
      seekToSeconds(0);
    } else {
      sendCmd('prev');
    }
  }

  function seekToSeconds(sec) {
    sec = Math.max(0, Number(sec) || 0);
    if (state.duration > 0) sec = Math.min(state.duration, sec);
    state.currentTime = sec;
    suppressRemoteSeekUntil = Date.now() + 2400;
    sendCmd('seek', Math.round(sec * 10) / 10);
    emit();
  }

  function seekToFraction(fraction) {
    fraction = Math.max(0, Math.min(1, Number(fraction) || 0));
    if (state.duration > 0) {
      seekToSeconds(fraction * state.duration);
    }
  }

  function cycleRepeatMode() {
    if (state.repeatMode === 'off') {
      state.repeatMode = 'all';
    } else if (state.repeatMode === 'all') {
      state.repeatMode = 'one';
    } else {
      state.repeatMode = 'off';
    }
    state.repeat = state.repeatMode !== 'off';
    sendCmd('repeat', state.repeatMode);
    emit();
    return state.repeatMode;
  }

  function setVolume(v) {
    var clamped = Math.max(0, Math.min(1, Number(v)));
    if (!isFinite(clamped)) clamped = 0.8;
    state.volume = clamped;
    state.muted = clamped <= 0.005;
    if (clamped > 0.02) {
      volumeBeforeMute = clamped;
    }
    suppressRemoteVolUntil = Date.now() + 1800;
    var pct = Math.round(clamped * 100);
    clearTimeout(volCmdDebounce);
    volCmdDebounce = setTimeout(function () {
      sendCmd('volume', pct);
    }, 35);
    emit();
    return pct;
  }

  function toggleMute() {
    if (state.muted || state.volume <= 0.01) {
      var restore = volumeBeforeMute > 0.05 ? volumeBeforeMute : 0.75;
      setVolume(restore);
      return false;
    } else {
      volumeBeforeMute = state.volume;
      setVolume(0);
      return true;
    }
  }

  function cycleVolumeStep() {
    var pct = Math.round(state.volume * 100);
    var nextPct;
    if (state.muted || pct <= 5) {
      nextPct = 35;
    } else if (pct < 55) {
      nextPct = 70;
    } else if (pct < 90) {
      nextPct = 100;
    } else {
      nextPct = 0;
    }
    setVolume(nextPct / 100);
    return nextPct;
  }

  function getDefaultCoverForPlatform(platform) {
    return PLATFORM_COVERS[platform] || COVER_YANDEX;
  }

  function getState() {
    return {
      connected: state.connected,
      bridgeAlive: state.bridgeAlive,
      bridgeDir: state.bridgeDir,
      diag: state.diag,
      appId: state.appId,
      isPlaying: state.isPlaying,
      currentTime: state.currentTime,
      duration: state.duration,
      volume: state.volume,
      muted: state.muted,
      repeatMode: state.repeatMode,
      repeat: state.repeat,
      currentTrack: state.currentTrack,
      defaultCover: COVER_YANDEX,
      platformCovers: PLATFORM_COVERS,
      lastStateTs: lastStateTs,
    };
  }

  function onChange(cb) {
    if (typeof cb === 'function') listeners.push(cb);
  }

  window.BeamPhone.yandexMusic = {
    handleStateFromLua: handleStateFromLua,
    play: play,
    pause: pause,
    togglePlayPause: togglePlayPause,
    next: next,
    previous: previous,
    seekToSeconds: seekToSeconds,
    seekToFraction: seekToFraction,
    cycleRepeatMode: cycleRepeatMode,
    toggleRepeat: cycleRepeatMode,
    setVolume: setVolume,
    toggleMute: toggleMute,
    cycleVolumeStep: cycleVolumeStep,
    getState: getState,
    onChange: onChange,
    getDefaultCoverForPlatform: getDefaultCoverForPlatform,
    DEFAULT_COVER: COVER_YANDEX,
    PLATFORM_COVERS: PLATFORM_COVERS,
  };
})();
