// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/ui.js
//
// Builds and updates the actual phone DOM. Appended directly to <body> (see
// app.js for why) so it behaves like a true full-screen overlay regardless of
// the (invisible) BeamNG "app" tile's position/size.

(function () {
  window.BeamPhone.origin = { author: 'ASPEE', url: 'https://boosty.to/aspee/donate', id: 'BP-ASPEE-A364B58F7647' };

  window.BeamPhone = window.BeamPhone || {};

  var root = null;
  var currentContainer = null;
  var isOpen = false;
  var isLocked = true;
  var currentView = 'home'; // 'home' | 'music' | 'calculator' | 'clock' | 'settings' | 'maps' | 'stub'
  var isSeeking = false;
  var isDragging = false;
  var dragStartY = 0;
  var dragTarget = null;
  var clockTimer = null;
  var lastLibraryStatus = { empty: true, error: null, musicDir: '' };
  var lastTelemetry = { ok: false };

  // ---- Small, original/generic SVG glyphs -----------------------------
  // Deliberately simple geometric shapes (not traced from any real app's
  // icon artwork) so the phone looks "iOS-inspired" without reproducing
  // anyone's copyrighted iconography or trademarks.
  var ICONS = {
    telegram: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M20.7 4.3 3.4 11c-.9.35-.88 1.65.03 1.97l4.2 1.45 1.6 5.05c.2.62 1 .8 1.47.33l2.3-2.3 4.3 3.15c.6.44 1.45.1 1.6-.62l2.95-14.2c.17-.83-.64-1.5-1.43-1.2zM9.2 13.9l8.3-5.1-6.4 6.3-.3 3.1-1.6-4.3z"/></svg>',
    musicNote:
      '<svg viewBox="0 0 24 24"><path fill="white" d="M9 17.5a2.5 2.5 0 1 1-2-2.45V5.7a1 1 0 0 1 .8-.98l9-1.8A1 1 0 0 1 18 3.9V14.5a2.5 2.5 0 1 1-2-2.45V6.42l-7 1.4v9.68z"/></svg>',
    gear:
      '<svg viewBox="0 0 24 24"><g fill="none" stroke="white" stroke-width="1.6"><circle cx="12" cy="12" r="3.4"/>' +
      '<path stroke-linecap="round" d="M12 3.2v2.3M12 18.5v2.3M20.8 12h-2.3M5.5 12H3.2M18 6l-1.6 1.6M7.6 16.4L6 18M18 18l-1.6-1.6M7.6 7.6L6 6"/></g></svg>',
    handset:
      '<svg viewBox="0 0 24 24"><path fill="white" d="M7.3 3.6c.6-.2 1.3 0 1.7.6l1.7 2.6c.4.6.3 1.4-.2 1.9L9 10.2c1 2.3 2.8 4.1 5.1 5.1l1.5-1.5c.5-.5 1.3-.6 1.9-.2l2.6 1.7c.6.4.8 1.1.6 1.7l-.7 2c-.3.8-1.1 1.3-1.9 1.1-6.6-1.4-11.8-6.6-13.2-13.2-.2-.8.3-1.6 1.1-1.9l2-.4z"/></svg>',
    compass:
      '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="#555" stroke-width="1.6"/>' +
      '<path fill="#d9433f" d="M15.5 8.5 13 13l-4.5 2.5L11 11z"/></svg>',
    calculator:
      '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2.5" fill="none" stroke="white" stroke-width="1.6"/>' +
      '<rect x="7.3" y="5.3" width="9.4" height="4" rx="1" fill="white"/>' +
      '<circle cx="8.3" cy="13" r="1.15" fill="white"/><circle cx="12" cy="13" r="1.15" fill="white"/><circle cx="15.7" cy="13" r="1.15" fill="white"/>' +
      '<circle cx="8.3" cy="17" r="1.15" fill="white"/><circle cx="12" cy="17" r="1.15" fill="white"/><circle cx="15.7" cy="17" r="1.15" fill="white"/></svg>',
    clockFace:
      '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="white" stroke-width="1.6"/>' +
      '<path stroke="white" stroke-width="1.6" stroke-linecap="round" d="M12 7v5l3.2 2"/></svg>',
    notes:
      '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2" fill="white"/>' +
      '<rect x="6.5" y="7" width="11" height="1.6" fill="#ddb84a"/><rect x="6.5" y="11" width="11" height="1.6" fill="#ddb84a"/><rect x="6.5" y="15" width="7" height="1.6" fill="#ddb84a"/></svg>',
    message:
      '<svg viewBox="0 0 24 24"><path fill="white" d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8A2.5 2.5 0 0 1 17.5 16H9l-4.2 3.6a.6.6 0 0 1-1-.46V5.5z"/></svg>',
    globe:
      '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="white" stroke-width="1.6"/>' +
      '<ellipse cx="12" cy="12" rx="3.6" ry="9" fill="none" stroke="white" stroke-width="1.3"/>' +
      '<path stroke="white" stroke-width="1.3" d="M3 12h18M4.3 7.5h15.4M4.3 16.5h15.4"/></svg>',
    signal:
      '<svg viewBox="0 0 20 14" class="bp-signal"><rect x="0" y="9" width="3" height="5" rx="0.8" fill="white"/>' +
      '<rect x="5.5" y="6.5" width="3" height="7.5" rx="0.8" fill="white"/>' +
      '<rect x="11" y="3.5" width="3" height="10.5" rx="0.8" fill="white"/>' +
      '<rect x="16.5" y="0.5" width="3" height="13.5" rx="0.8" fill="white" opacity="0.9"/></svg>',
    wifi:
      '<svg viewBox="0 0 20 16" class="bp-wifi"><g fill="none" stroke="white" stroke-width="1.7" stroke-linecap="round">' +
      '<path d="M2 6.2a11 11 0 0 1 16 0"/><path d="M4.8 9.4a7 7 0 0 1 10.4 0"/><path d="M7.6 12.5a3 3 0 0 1 4.8 0"/></g>' +
      '<circle cx="10" cy="14.5" r="1.1" fill="white"/></svg>',
    battery:
      '<svg viewBox="0 0 26 13" class="bp-battery"><rect x="0" y="0.5" width="22.5" height="12" rx="4.2" fill="white" opacity="0.32"/>' +
      '<rect x="0" y="0.5" width="17.5" height="12" rx="4.2" fill="white"/>' +
      '<rect x="23.6" y="4.2" width="1.8" height="4.6" rx="0.9" fill="white" opacity="0.5"/></svg>',
    compassNeedle:
      '<svg viewBox="0 0 24 24" data-bp="compass-needle"><path fill="#ff453a" d="M12 2 L14.4 11.2 12 12 z"/><path fill="#c9c9d6" d="M12 22 L9.6 12.8 12 12 z"/></svg>',
    flashlight:
      '<svg viewBox="0 0 24 24" fill="none"><path d="M14.5 8.25H9.5L8.74 5.37C8.58 4.77 9.04 4.25 9.66 4.25H14.34C14.96 4.25 15.42 4.77 15.26 5.37L14.5 8.25Z" fill="white"/>' +
      '<path fill-rule="evenodd" clip-rule="evenodd" d="M9.75 9.75H14.25V16.5C14.25 17.74 13.24 18.75 12 18.75C10.76 18.75 9.75 17.74 9.75 16.5V9.75ZM12 11.5C12.55 11.5 13 11.95 13 12.5V13.5C13 14.05 12.55 14.5 12 14.5C11.45 14.5 11 14.05 11 13.5V12.5C11 11.95 11.45 11.5 12 11.5Z" fill="white"/></svg>',
    cameraDot:
      '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2.5" fill="white"/><circle cx="12" cy="13.5" r="3.4" fill="#222"/><rect x="9" y="4" width="6" height="3" rx="1" fill="white"/></svg>',
    car:
      '<svg viewBox="0 0 24 24"><path fill="white" d="M5 13l1.5-4.5A2 2 0 0 1 8.4 7h7.2a2 2 0 0 1 1.9 1.5L19 13v5a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1H8v1a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/>' +
      '<circle cx="7.5" cy="15.5" r="1.3" fill="#222"/><circle cx="16.5" cy="15.5" r="1.3" fill="#222"/></svg>',
    headlight:
      '<svg viewBox="0 0 24 24"><path fill="white" d="M3 9h8l4 3-4 3H3z"/><path fill="white" opacity="0.6" d="M15 9.5 21 8v8l-6-1.5z"/></svg>',
    hazard:
      '<svg viewBox="0 0 24 24"><path fill="white" d="M12 2 L22 20 H2 Z"/><rect x="10.7" y="9" width="2.6" height="6" fill="#222"/><rect x="10.7" y="16" width="2.6" height="2" fill="#222"/></svg>',
    trunk:
      '<svg viewBox="0 0 24 24"><path fill="white" d="M3 15l1.3-3.9A2 2 0 0 1 6.2 10H13v7H4a1 1 0 0 1-1-1z"/>' +
      '<path fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M13 10 17.5 5.5H21v3.5L16.5 13"/>' +
      '<circle cx="7.5" cy="17" r="1.6" fill="white"/><circle cx="15" cy="17" r="1.6" fill="white"/></svg>',
    weather:
      '<svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3.4" fill="#ffd54a"/>' +
      '<path stroke="#ffd54a" stroke-width="1.6" stroke-linecap="round" d="M9 2.6v1.6M9 13.8v1.6M2.6 9h1.6M13.8 9h1.6M4.5 4.5l1.1 1.1M12.4 12.4l1.1 1.1M4.5 13.5l1.1-1.1M12.4 5.6l1.1-1.1"/>' +
      '<path fill="white" d="M9.5 20a4 4 0 0 1-.3-8 5 5 0 0 1 9.6 1.3 3.4 3.4 0 0 1-.6 6.7z"/></svg>',
    key:
      '<svg viewBox="0 0 24 24"><circle cx="8" cy="12" r="4.5" fill="none" stroke="white" stroke-width="1.8"/>' +
      '<path stroke="white" stroke-width="1.8" stroke-linecap="round" d="M12 12h9M17 12v3M20 12v3"/></svg>',
    dragy:
      '<svg viewBox="0 0 24 24"><path fill="none" stroke="white" stroke-width="1.6" d="M4 16 A8 8 0 0 1 20 16"/>' +
      '<path fill="white" d="M12 16 L17 9 L13 15 Z"/><circle cx="12" cy="16" r="1.4" fill="white"/></svg>',
    camera:
      '<svg viewBox="0 0 24 24"><path fill="white" d="M4 8a2 2 0 0 1 2-2h1.2l.9-1.4A1.5 1.5 0 0 1 9.4 4h5.2c.5 0 1 .25 1.3.7L16.8 6H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>' +
      '<circle cx="12" cy="13" r="3.4" fill="#222"/></svg>',
    streamNeutral:
      '<svg viewBox="0 0 24 24"><rect x="3" y="9" width="2.8" height="6" rx="1.4" fill="white"/><rect x="7.6" y="5" width="2.8" height="14" rx="1.4" fill="white"/><rect x="12.2" y="3" width="2.8" height="18" rx="1.4" fill="white"/><rect x="16.8" y="7" width="2.8" height="10" rx="1.4" fill="white"/></svg>',
    ymusic:
      '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="#0a0a0e"/>' +
      '<path fill="#fed42b" d="M12 3.2l1.45 5.1 4.65-2.5-2.5 4.65L20.8 12l-5.2 1.45 2.5 4.65-4.65-2.5L12 20.8l-1.45-5.2-4.65 2.5 2.5-4.65L3.2 12l5.2-1.45-2.5-4.65 4.65 2.5z"/>' +
      '<circle cx="12" cy="12" r="2.3" fill="#0a0a0e"/></svg>',
    spotify:
      '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="#1ed760"/>' +
      '<path d="M7.2 9.4c3.4-1 7.3-.8 10.3.8" fill="none" stroke="#0b0b0e" stroke-width="2.1" stroke-linecap="round"/>' +
      '<path d="M8 12.7c2.7-.8 5.8-.6 8.2.6" fill="none" stroke="#0b0b0e" stroke-width="1.85" stroke-linecap="round"/>' +
      '<path d="M8.8 15.7c2.1-.6 4.5-.4 6.3.5" fill="none" stroke="#0b0b0e" stroke-width="1.6" stroke-linecap="round"/></svg>',
    soundcloud:
      '<svg viewBox="0 0 24 24"><path fill="white" d="M10.8 16.8h7.5a3.3 3.3 0 0 0 .4-6.57 5.2 5.2 0 0 0-9.9-1.63c-.24-.03-.48-.05-.72-.05a3.8 3.8 0 0 0-.28 7.59z"/>' +
      '<rect x="2.4" y="11.2" width="1.5" height="5.6" rx="0.75" fill="white"/><rect x="4.8" y="9.4" width="1.5" height="7.4" rx="0.75" fill="white"/></svg>',
    vkmusic:
      '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#ffffff"/>' +
      '<path fill="#0050ff" d="M12.8 16.2c-4.5 0-7.1-3.1-7.2-8.2h2.3c.1 3.8 1.7 5.4 3 5.7V8h2.2v3.3c1.3-.1 2.7-1.6 3.1-3.3h2.2c-.4 2.1-1.9 3.6-3 4.2 1.1.5 2.8 1.8 3.4 4h-2.4c-.5-1.6-1.8-2.8-3.4-3v3h-.2z"/></svg>',
  };

  var SC_WAVE_HEIGHTS = [
    22, 34, 28, 42, 30, 18, 36, 48, 38, 26, 45, 56,
    68, 88, 95, 82, 92, 76, 86, 94, 72, 64, 88, 96,
    85, 78, 90, 96, 84, 74, 88, 92, 70, 62, 82, 94,
    86, 78, 90, 84, 72, 66, 80, 88, 74, 58, 44, 32
  ];

  function buildSoundCloudWaveform() {
    var topHtml = '';
    var botHtml = '';
    for (var i = 0; i < SC_WAVE_HEIGHTS.length; i++) {
      var h = SC_WAVE_HEIGHTS[i];
      var topPx = Math.max(6, Math.round((h / 100) * 36));
      var botPx = Math.max(4, Math.round((h / 100) * 20));
      topHtml += '<i class="bp-sc-wave-bar" data-sc-bar="' + i + '" style="height:' + topPx + 'px"></i>';
      botHtml += '<i class="bp-sc-wave-bar" data-sc-bar="' + i + '" style="height:' + botPx + 'px"></i>';
    }
    return (
      '<div class="bp-sc-wave-top">' + topHtml + '</div>' +
      '<div class="bp-sc-time-badge" data-bp="sc-time-badge">' +
      '  <span class="bp-sc-time-cur" data-bp="ym-time-cur">0:00</span>' +
      '  <span class="bp-sc-time-sep">|</span>' +
      '  <span class="bp-sc-time-dur" data-bp="ym-time-rem">0:00</span>' +
      '</div>' +
      '<div class="bp-sc-wave-bot">' + botHtml + '</div>'
    );
  }

  var DEFAULT_COVER_SVG =
    'data:image/svg+xml;utf8,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="%23434355"/><stop offset="1" stop-color="%231c1c26"/>' +
      '</linearGradient></defs>' +
      '<rect width="200" height="200" rx="18" fill="url(%23g)"/>' +
      '<path d="M70 130 L70 60 L140 45 L140 115" stroke="%237d7d92" stroke-width="6" fill="none"/>' +
      '<circle cx="62" cy="132" r="16" fill="%237d7d92"/>' +
      '<circle cx="132" cy="117" r="16" fill="%237d7d92"/>' +
      '</svg>'
    ).replace(/#/g, '%23');

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function el(selector) {
    return root ? root.querySelector(selector) : null;
  }

  function appIcon(gradientClass, glyph, label, dataAttr, iconKey, i18nKey) {
    return '' +
      '<button class="bp-app-icon" data-bp="' + dataAttr + '">' +
      '  <span class="bp-icon ' + gradientClass + '" data-icon-key="' + iconKey + '">' + glyph + '</span>' +
      '  <span class="bp-app-label"' + (i18nKey ? ' data-i18n="' + i18nKey + '"' : '') + '>' + label + '</span>' +
      '</button>';
  }

  function stubIcon(gradientClass, glyph, label, iconKey, i18nKey) {
    return '' +
      '<button class="bp-app-icon" data-bp="open-stub" data-label="' + label + '" data-i18n-label="' + (i18nKey || '') + '">' +
      '  <span class="bp-icon ' + gradientClass + '" data-icon-key="' + iconKey + '">' + glyph + '</span>' +
      '  <span class="bp-app-label"' + (i18nKey ? ' data-i18n="' + i18nKey + '"' : '') + '>' + label + '</span>' +
      '</button>';
  }

  // ------------------------------------------------------------------
  // DOM construction
  // ------------------------------------------------------------------

  function buildDom(container) {
    var wrapper = document.createElement('div');
    wrapper.className = 'bp-root notranslate';
    wrapper.setAttribute('translate', 'no');
    wrapper.innerHTML =
      '<div class="bp-scaler" data-bp="scaler">' +
      '<div class="bp-phone" data-bp="phone" data-wallpaper="sunset">' +
      '  <div class="bp-island" data-bp="island"></div>' +
      '  <div class="bp-statusbar notranslate" translate="no">' +
      '    <span class="bp-carrier notranslate" translate="no" data-bp="carrier">MTS</span>' +
      '    <span class="bp-clock notranslate" translate="no" data-bp="clock">--:--</span>' +
      '    <span class="bp-status-icons">' + ICONS.signal + '<span class="bp-status-5g notranslate" translate="no">5G</span>' + ICONS.battery + '</span>' +
      '  </div>' +

      '  <div class="bp-screen">' +

      '    <div class="bp-crash" data-bp="crash" data-phase="alert">' +
      '      <div class="bp-crash-head">' +
      '        <div class="bp-crash-title" data-i18n="crashTitle">It looks like you\'ve been in a crash.</div>' +
      '        <div class="bp-crash-sub" data-bp="crash-sub" data-i18n="crashSub">Your phone will call Emergency SOS if you don\'t respond.</div>' +
      '      </div>' +
      '      <div class="bp-crash-count" data-bp="crash-count"></div>' +
      '      <div class="bp-crash-foot">' +
      '        <div class="bp-sos-track" data-bp="sos-track">' +
      '          <div class="bp-sos-knob" data-bp="sos-knob">SOS</div>' +
      '          <div class="bp-sos-label" data-i18n="crashCall">Emergency Call</div>' +
      '        </div>' +
      '        <button class="bp-crash-cancel" data-bp="crash-cancel" type="button" aria-label="Cancel">' +
      '          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>' +
      '        </button>' +
      '        <div class="bp-crash-cancel-label" data-i18n="crashCancel">Cancel</div>' +
      '      </div>' +
      '    </div>' +
      '    <div class="bp-call" data-bp="call">' +
      '      <div class="bp-call-timer" data-bp="call-timer">calling…</div>' +
      '      <div class="bp-call-number">911</div>' +
      '      <div class="bp-call-grid">' +
      '        <div class="bp-call-cell"><button class="bp-call-btn" data-bp="call-speaker" type="button"><svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M15.2 8.8a4.4 4.4 0 0 1 0 6.4M18 6a8.4 8.4 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg></button><span data-i18n="callSpeaker">Speaker</span></div>' +
      '        <div class="bp-call-cell"><button class="bp-call-btn" data-bp="call-facetime" type="button"><svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="12" height="12" rx="3" fill="currentColor"/><path d="M16.5 10.2l5-2.8v9.2l-5-2.8z" fill="currentColor"/><text x="8.5" y="15.2" text-anchor="middle" font-size="9" font-weight="700" fill="#5d6166" font-family="Inter, sans-serif">?</text></svg></button><span>FaceTime</span></div>' +
      '        <div class="bp-call-cell"><button class="bp-call-btn" data-bp="call-mute" type="button"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7M4 4l16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button><span data-i18n="callMute">Mute</span></div>' +
      '        <div class="bp-call-cell"><button class="bp-call-btn" data-bp="call-add" type="button"><svg viewBox="0 0 24 24"><circle cx="14" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M6.5 20.5c.6-3.5 3.5-5.5 7.5-5.5s6.4 1.8 7 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="6" cy="14" r="4.4" fill="#6b7076"/><path d="M6 11.8v4.4M3.8 14h4.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button><span data-i18n="callAdd">Add</span></div>' +
      '        <div class="bp-call-cell"><button class="bp-call-btn" data-bp="call-keypad" type="button"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="5.5" r="2"/><circle cx="12" cy="5.5" r="2"/><circle cx="18.5" cy="5.5" r="2"/><circle cx="5.5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18.5" cy="12" r="2"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="12" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/></svg></button><span data-i18n="callKeypad">Keypad</span></div>' +
      '        <div class="bp-call-cell"><button class="bp-call-btn bp-call-end" data-bp="call-end" type="button"><svg viewBox="0 0 24 24"><path d="M12 9.4c-4.2 0-7.7 1.5-9.6 3.6-.5.6-.5 1.4.1 1.9l1.6 1.4c.5.4 1.1.4 1.6.1l2-1.4c.4-.3.6-.8.5-1.3l-.1-.6c1.6-.5 3.3-.5 4.9 0l-.1.6c-.1.5.1 1 .5 1.3l2 1.4c.5.3 1.1.3 1.6-.1l1.6-1.4c.6-.5.6-1.3.1-1.9C19.7 10.9 16.2 9.4 12 9.4z" fill="#fff"/></svg></button><span data-i18n="callEnd">End</span></div>' +
      '      </div>' +
      '    </div>' +
      '    <div class="bp-lockscreen" data-bp="lockscreen">' +
      '      <div class="bp-wallpaper bp-wallpaper-lock"></div>' +
      '      <div class="bp-lock-date" data-bp="lock-date">—</div>' +
      '      <div class="bp-lock-time" data-bp="lock-time"></div>' +
      '      <div class="bp-lock-bottom">' +
      '      <div class="bp-mini-player bp-lock-music" data-bp="lock-music" style="display:none">' + widgetMarkup('lock') + '</div>' +
      '        <div class="bp-lock-notifs-wrap" data-bp="lock-notifs-wrap">' +
      '          <div class="bp-lock-notifs" data-bp="lock-notifs"></div>' +
      '          <div class="bp-lock-fade"></div>' +
      '        </div>' +
      '      <div class="bp-lock-shortcuts">' +
      '        <span class="bp-lock-shortcut bp-lock-flash">' + ICONS.flashlight + '</span>' +
      '        <span class="bp-lock-shortcut">' + ICONS.cameraDot + '</span>' +
      '      </div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-view bp-view-home" data-bp="view-home">' +
      '      <div class="bp-wallpaper"></div>' +
      '      <div class="bp-home-ui" data-bp="home-ui">' +
      '      <div class="bp-app-grid">' +
      appIcon('bp-grad-music', ICONS.musicNote, 'Музыка', 'open-music', 'music', 'appMusic') +
      appIcon('bp-grad-dark', ICONS.calculator, 'Калькулятор', 'open-calculator', 'calculator', 'appCalculator') +
      appIcon('bp-grad-clock', ICONS.clockFace, 'Часы', 'open-clock', 'clock', 'appClock') +
      appIcon('bp-grad-gray', ICONS.gear, 'Настройки', 'open-settings', 'settings', 'appSettings') +
      appIcon('bp-grad-light', ICONS.compass, 'Карты', 'open-maps', 'maps', 'appMaps') +
      appIcon('bp-grad-red', ICONS.car, 'Моя машина', 'open-car', 'car', 'appCar') +
      appIcon('bp-grad-orange', ICONS.dragy, 'Dragy', 'open-dragy', 'dragy') +
      appIcon('bp-grad-blue', ICONS.weather, 'Weather', 'open-weather', 'weather', 'appWeather') +
      appIcon('bp-grad-yellow', ICONS.notes, 'Заметки', 'open-notes', 'notes', 'appNotes') +
      appIcon('bp-grad-telegram', ICONS.telegram, 'Telegram', 'open-telegram', 'telegram', 'appTelegram') +
      appIcon('bp-grad-uber', (window.BeamPhone.appGlyphs || {}).uber || '', 'Uber', 'open-uber', 'uber', null) +
      appIcon('bp-grad-bank', (window.BeamPhone.appGlyphs || {}).bank || '', 'Банк', 'open-bank', 'bank', 'appBank') +
      appIcon('bp-grad-career', (window.BeamPhone.appGlyphs || {}).career || '', 'Карьера', 'open-career', 'career', 'tcApp') +
      appIcon('bp-grad-orange', ICONS.car, 'Автосалон', 'open-dealership', 'dealership') +
      appIcon('bp-grad-orange', ICONS.car, 'Эвакуатор', 'open-tow', 'tow') +
      appIcon('bp-grad-stream', ICONS.streamNeutral, 'Стриминг', 'open-ymusic', 'ymusic', 'appStream') +
      '      </div>' +
      '      <div class="bp-mini-player" data-bp="mini-player" style="display:none">' + widgetMarkup('mini') + '</div>' +
      '      <div class="bp-dock">' +
      appIcon('bp-grad-green', ICONS.handset, 'Телефон', 'open-phone', 'phone', 'appPhone') +
      appIcon('bp-grad-blue', ICONS.globe, 'Safari', 'open-safari', 'safari', 'appSafari') +
      stubIcon('bp-grad-green2', ICONS.message, 'Сообщения', 'messages', 'appMessages') +
      appIcon('bp-grad-music', ICONS.musicNote, '', 'open-music-dock', 'music', null) +
      '      </div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-view bp-view-music" data-bp="view-music">' +
      '      <div class="bp-music-scroll">' +
      '        <div class="bp-section-row">' +
      '          <div class="bp-section-title" data-i18n="musicRecent">Недавно добавленные</div>' +
      '          <div class="bp-section-btns">' +
      '            <button class="bp-folder-btn" data-bp="refresh-top" data-i18n="musicRefreshShort">Refresh</button>' +
      '            <button class="bp-folder-btn" data-bp="open-folder" data-i18n="musicFolder">Folder</button>' +
      '          </div>' +
      '        </div>' +
      '        <div class="bp-music-path" data-bp="music-path"></div>' +
      '        <div class="bp-music-toast" data-bp="music-toast"></div>' +
      '        <div class="bp-track-list" data-bp="track-list"></div>' +
      '        <div class="bp-empty-state" data-bp="empty-state" style="display:none">' +
      '          <div class="bp-empty-title" data-bp="empty-title" data-i18n="musicEmptyTitle">No music yet</div>' +
      '          <div class="bp-empty-text" data-bp="empty-text" data-i18n="musicEmptyText">Add .mp3 / .ogg / .wav files to the folder:</div>' +
      '          <code class="bp-empty-path" data-bp="empty-path"></code>' +
      '          <button class="bp-refresh-btn" data-bp="refresh" data-i18n="musicRefresh">🔄 Обновить список</button>' +
      '        </div>' +
      '      </div>' +

      '      <div class="bp-now-playing" data-bp="now-playing" style="display:none">' +
      '        <img class="bp-np-cover" data-bp="np-cover" src="" alt="" />' +
      '        <div class="bp-np-title" data-bp="np-title">—</div>' +
      '        <div class="bp-np-artist" data-bp="np-artist">—</div>' +

      '        <div class="bp-progress" data-bp="progress">' +
      '          <div class="bp-progress-track">' +
      '            <div class="bp-progress-fill" data-bp="progress-fill"></div>' +
      '            <div class="bp-progress-handle" data-bp="progress-handle"></div>' +
      '          </div>' +
      '          <div class="bp-progress-times">' +
      '            <span data-bp="time-current">0:00</span>' +
      '            <span data-bp="time-duration">0:00</span>' +
      '          </div>' +
      '        </div>' +

      '        <div class="bp-controls">' +
      '          <button class="bp-ctrl-btn" data-bp="prev">⏮</button>' +
      '          <button class="bp-ctrl-btn bp-ctrl-play" data-bp="playpause">▶</button>' +
      '          <button class="bp-ctrl-btn" data-bp="next">⏭</button>' +
      '        </div>' +

      '        <div class="bp-volume">' +
      '          <span>🔊</span>' +
      '          <input type="range" min="0" max="100" value="70" data-bp="volume" />' +
      '        </div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-view bp-view-ymusic" data-bp="view-ymusic" data-platform="yandex" data-ym-connected="0" data-ym-playing="0">' +

      /* ---- PLATFORM 1: YANDEX MUSIC ---- */
      '      <div class="bp-mp-theme" data-theme="yandex">' +
      '        <div class="bp-ym-ambient" data-bp="ym-ambient"></div>' +
      '        <img class="bp-ym-bg-cover" data-bp="ym-bg-cover" src="' + DEFAULT_COVER_SVG + '" alt="" />' +
      '        <div class="bp-ym-top-header">' +
      '          <button class="bp-ym-HdrBtn" data-bp="back-home" aria-label="Minimize">' +
      '            <svg viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '          </button>' +
      '          <div class="bp-ym-header-center">' +
      '            <span class="bp-ym-header-center-sub" data-bp="ym-header-sub">YANDEX MUSIC</span>' +
      '            <span class="bp-ym-header-center-main" data-bp="ym-header-title">Плеер с ПК</span>' +
      '          </div>' +
      '          <div class="bp-ym-header-right">' +
      '            <button class="bp-ym-HdrBtn" data-bp="mp-open-settings" aria-label="Settings">' +
      '              <span class="bp-ym-cast-dot"></span>' +
      '              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M12 3.2v2.2M12 18.6v2.2M20.8 12h-2.2M5.4 12H3.2M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5M18.2 18.2l-1.5-1.5M7.3 7.3L5.8 5.8"/></svg>' +
      '            </button>' +
      '          </div>' +
      '        </div>' +
      '        <div class="bp-ym-body">' +
      '          <div class="bp-ym-stage">' +
      '            <div class="bp-ym-cover-wrap">' +
      '              <img class="bp-ym-cover" data-bp="ym-cover" src="' + DEFAULT_COVER_SVG + '" alt="" />' +
      '            </div>' +
      '          </div>' +
      '          <div class="bp-ym-bottom-stack">' +
      '            <div class="bp-ym-meta-row">' +
      '              <img class="bp-ym-mini-avatar" data-bp="ym-mini-avatar" src="' + DEFAULT_COVER_SVG + '" alt="" />' +
      '              <div class="bp-ym-meta-text">' +
      '                <span class="bp-ym-title" data-bp="ym-title">Ожидание воспроизведения</span>' +
      '                <div class="bp-ym-artist" data-bp="ym-artist">Включите трек на ПК</div>' +
      '              </div>' +
      '              <div class="bp-ym-meta-actions">' +
      '                <button class="bp-ym-icon-btn" data-bp="ym-share" aria-label="Copy Track">' +
      '                  <svg viewBox="0 0 24 24"><path d="M12 3.5v11M8.5 7L12 3.5 15.5 7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.5 11.5v6A2.5 2.5 0 0 0 9 20h6a2.5 2.5 0 0 0 2.5-2.5v-6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>' +
      '                </button>' +
      '              </div>' +
      '            </div>' +
      '            <div class="bp-ym-progress-wrap">' +
      '              <div class="bp-ym-progress-hit" data-bp="ym-progress-hit">' +
      '                <div class="bp-ym-progress-track" data-bp="ym-progress-track">' +
      '                  <div class="bp-ym-progress-fill" data-bp="ym-progress-fill"></div>' +
      '                  <div class="bp-ym-progress-thumb" data-bp="ym-progress-thumb"></div>' +
      '                </div>' +
      '              </div>' +
      '              <div class="bp-ym-times">' +
      '                <span data-bp="ym-time-cur">0:00</span>' +
      '                <span data-bp="ym-time-rem">0:00</span>' +
      '              </div>' +
      '            </div>' +
      '            <div class="bp-ym-controls">' +
      '              <button class="bp-ym-btn bp-ym-btn-side bp-ym-repeat-btn" data-bp="ym-repeat" data-repeat="all" aria-label="Repeat">' +
      '                <svg viewBox="0 0 24 24"><path d="M17 4l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 11V9a2 2 0 0 1 2-2h14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M7 20l-3-3 3-3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 13v2a2 2 0 0 1-2 2H4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><text class="bp-ym-repeat-one-badge" x="12" y="14.4" text-anchor="middle" font-size="7.8" font-weight="900" fill="currentColor">1</text></svg>' +
      '              </button>' +
      '              <button class="bp-ym-btn bp-ym-btn-skip" data-bp="ym-prev" aria-label="Previous">' +
      '                <svg viewBox="0 0 24 24"><rect x="4.2" y="5.5" width="2.5" height="13" rx="0.9" fill="currentColor"/><path d="M19.2 5.7v12.6a.9.9 0 0 1-1.42.73l-8.9-6.3a.9.9 0 0 1 0-1.46l8.9-6.3a.9.9 0 0 1 1.42.73z" fill="currentColor"/></svg>' +
      '              </button>' +
      '              <button class="bp-ym-btn bp-ym-btn-play" data-bp="ym-play" data-playing="0">' + W_ICON_PLAY + '</button>' +
      '              <button class="bp-ym-btn bp-ym-btn-skip" data-bp="ym-next" aria-label="Next">' +
      '                <svg viewBox="0 0 24 24"><rect x="17.3" y="5.5" width="2.5" height="13" rx="0.9" fill="currentColor"/><path d="M4.8 5.7v12.6a.9.9 0 0 0 1.42.73l8.9-6.3a.9.9 0 0 0 0-1.46l-8.9-6.3A.9.9 0 0 0 4.8 5.7z" fill="currentColor"/></svg>' +
      '              </button>' +
      '              <button class="bp-ym-btn bp-ym-btn-side bp-ym-vol-btn" data-bp="ym-vol-btn" data-muted="0" aria-label="Volume">' +
      '                <svg class="bp-ym-vol-waves" viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>' +
      '                <svg class="bp-ym-vol-muted" viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M22 9l-6 6M16 9l6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '              </button>' +
      '            </div>' +
      '          </div>' +
      '        </div>' +
      '      </div>' +

      /* ---- PLATFORM 2: SPOTIFY ---- */
      '      <div class="bp-mp-theme" data-theme="spotify">' +
      '        <div class="bp-ym-ambient"></div>' +
      '        <img class="bp-ym-bg-cover" data-bp="ym-bg-cover" src="' + DEFAULT_COVER_SVG + '" alt="" />' +
      '        <div class="bp-sp-header">' +
      '          <button class="bp-sp-icon-btn" data-bp="back-home" aria-label="Minimize">' +
      '            <svg viewBox="0 0 24 24"><path d="M5.5 9l6.5 6.5L18.5 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '          </button>' +
      '          <div class="bp-sp-header-title" data-bp="sp-header-album">Spotify · Windows Media</div>' +
      '          <div class="bp-sp-header-right">' +
      '            <button class="bp-sp-icon-btn" data-bp="mp-open-settings" aria-label="Settings">' +
      '              <span class="bp-ym-cast-dot"></span>' +
      '              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M12 3.2v2.2M12 18.6v2.2M20.8 12h-2.2M5.4 12H3.2M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5M18.2 18.2l-1.5-1.5M7.3 7.3L5.8 5.8"/></svg>' +
      '            </button>' +
      '          </div>' +
      '        </div>' +
      '        <div class="bp-sp-stage">' +
      '          <div class="bp-sp-cover-wrap">' +
      '            <img class="bp-sp-cover" data-bp="ym-cover" src="' + DEFAULT_COVER_SVG + '" alt="" />' +
      '          </div>' +
      '        </div>' +
      '        <div class="bp-sp-bottom">' +
      '          <div class="bp-sp-meta-row">' +
      '            <div class="bp-sp-meta-text">' +
      '              <div class="bp-sp-title" data-bp="ym-title">Ожидание воспроизведения</div>' +
      '              <div class="bp-sp-artist" data-bp="ym-artist">Включите трек на ПК</div>' +
      '            </div>' +
      '            <span class="bp-sp-heart" aria-hidden="true">' +
      '              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 20.4l-1.4-1.27C5.6 14.6 2.3 11.6 2.3 7.9 2.3 4.9 4.7 2.5 7.7 2.5c1.7 0 3.3.8 4.3 2.05C13 3.3 14.6 2.5 16.3 2.5c3 0 5.4 2.4 5.4 5.4 0 3.7-3.3 6.7-8.3 11.24L12 20.4z"/></svg>' +
      '            </span>' +
      '          </div>' +
      '          <div class="bp-ym-progress-wrap">' +
      '            <div class="bp-ym-progress-hit" data-bp="ym-progress-hit">' +
      '              <div class="bp-ym-progress-track" data-bp="ym-progress-track">' +
      '                <div class="bp-ym-progress-fill" data-bp="ym-progress-fill"></div>' +
      '                <div class="bp-ym-progress-thumb" data-bp="ym-progress-thumb"></div>' +
      '              </div>' +
      '            </div>' +
      '            <div class="bp-ym-times">' +
      '              <span data-bp="ym-time-cur">0:00</span>' +
      '              <span data-bp="ym-time-neg">-0:00</span>' +
      '            </div>' +
      '          </div>' +
      '          <div class="bp-sp-controls">' +
      '            <button class="bp-sp-ctrl-side bp-ym-vol-btn" data-bp="ym-vol-btn" data-muted="0" aria-label="Volume">' +
      '              <svg class="bp-ym-vol-waves" viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
      '              <svg class="bp-ym-vol-muted" viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M22 9l-6 6M16 9l6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '            </button>' +
      '            <button class="bp-sp-ctrl-skip" data-bp="ym-prev" aria-label="Previous">' +
      '              <svg viewBox="0 0 24 24"><rect x="4.2" y="5.5" width="2.6" height="13" fill="currentColor"/><path d="M19.5 5.5v13l-10-6.5z" fill="currentColor"/></svg>' +
      '            </button>' +
      '            <button class="bp-sp-ctrl-play" data-bp="ym-play" data-playing="0">' + W_ICON_PLAY + '</button>' +
      '            <button class="bp-sp-ctrl-skip" data-bp="ym-next" aria-label="Next">' +
      '              <svg viewBox="0 0 24 24"><rect x="17.2" y="5.5" width="2.6" height="13" fill="currentColor"/><path d="M4.5 5.5v13l10-6.5z" fill="currentColor"/></svg>' +
      '            </button>' +
      '            <button class="bp-sp-ctrl-side bp-ym-repeat-btn" data-bp="ym-repeat" data-repeat="all" aria-label="Repeat">' +
      '              <svg viewBox="0 0 24 24"><path d="M17 4l3 3-3 3M4 11V9a2 2 0 0 1 2-2h14M7 20l-3-3 3-3M20 13v2a2 2 0 0 1-2 2H4" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/><text class="bp-ym-repeat-one-badge" x="12" y="14.4" text-anchor="middle" font-size="7.8" font-weight="900" fill="currentColor">1</text></svg>' +
      '            </button>' +
      '          </div>' +
      '        </div>' +
      '      </div>' +

      /* ---- PLATFORM 3: SOUNDCLOUD ---- */
      '      <div class="bp-mp-theme" data-theme="soundcloud">' +
      '        <div class="bp-sc-card">' +
      '          <img class="bp-sc-cover-bg" data-bp="ym-cover" data-sc-toggle="1" src="' + DEFAULT_COVER_SVG + '" alt="" title="Click cover to Play/Pause" />' +
      '          <div class="bp-sc-cover-shade"></div>' +
      '          <div class="bp-sc-top-overlay">' +
      '            <div class="bp-sc-tags">' +
      '              <div class="bp-sc-tag-title" data-bp="ym-title">MySkin</div>' +
      '              <div class="bp-sc-tag-artist" data-bp="sc-artist">@SoundCloud</div>' +
      '              <div class="bp-sc-tag-behind"><span>ılı</span> <span>Behind this track</span></div>' +
      '            </div>' +
      '            <div class="bp-sc-right-rail">' +
      '              <button class="bp-sc-circle-btn" data-bp="back-home" aria-label="Minimize">' +
      '                <svg viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '              </button>' +
      '              <button class="bp-sc-circle-btn" data-bp="mp-open-settings" type="button" aria-label="Settings">' +
      '                <span class="bp-ym-cast-dot"></span>' +
      '                <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.9"/><path stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M12 3.2v2.2M12 18.6v2.2M20.8 12h-2.2M5.4 12H3.2M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5M18.2 18.2l-1.5-1.5M7.3 7.3L5.8 5.8"/></svg>' +
      '              </button>' +
      '            </div>' +
      '          </div>' +
      '          <div class="bp-sc-bottom-overlay">' +
      '            <div class="bp-sc-mid-row">' +
      '              <div class="bp-sc-comment-bubble">' +
      '                <img class="bp-sc-bubble-avatar" data-bp="ym-mini-avatar" src="' + DEFAULT_COVER_SVG + '" alt="" />' +
      '                <span class="bp-sc-bubble-pill">on repeat!!!</span>' +
      '              </div>' +
      '              <div class="bp-sc-mouse-ctrls">' +
      '                <button class="bp-sc-mini-btn" data-bp="ym-prev" aria-label="Previous">' + W_ICON_PREV + '</button>' +
      '                <button class="bp-sc-mini-btn bp-sc-mini-play" data-bp="ym-play" data-playing="0">' + W_ICON_PLAY + '</button>' +
      '                <button class="bp-sc-mini-btn" data-bp="ym-next" aria-label="Next">' + W_ICON_NEXT + '</button>' +
      '              </div>' +
      '            </div>' +
      '            <div class="bp-sc-waveform" data-bp="sc-waveform">' +
      buildSoundCloudWaveform() +
      '            </div>' +
      '            <div class="bp-sc-comment-input">' +
      '              <span>Comment...</span>' +
      '              <span class="bp-sc-reactions"><span>🔥</span><span>👏</span><span>🥺</span></span>' +
      '            </div>' +
      '          </div>' +
      '        </div>' +
      '        <div class="bp-sc-bottom-bar">' +
      '          <div class="bp-sc-stat-item">' +
      '            <svg class="bp-sc-heart-orange" viewBox="0 0 24 24"><path fill="currentColor" d="M12 20.4l-1.4-1.27C5.6 14.6 2.3 11.6 2.3 7.9 2.3 4.9 4.7 2.5 7.7 2.5c1.7 0 3.3.8 4.3 2.05C13 3.3 14.6 2.5 16.3 2.5c3 0 5.4 2.4 5.4 5.4 0 3.7-3.3 6.7-8.3 11.24L12 20.4z"/></svg>' +
      '            <span>2645</span>' +
      '          </div>' +
      '          <div class="bp-sc-stat-item">' +
      '            <svg viewBox="0 0 24 24"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-4 3.5V16H5.5A1.5 1.5 0 0 1 4 14.5v-9z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 8.5h8M8 11.5h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' +
      '            <span>54</span>' +
      '          </div>' +
      '          <button class="bp-sc-stat-btn" data-bp="ym-share" type="button" aria-label="Share">' +
      '            <svg viewBox="0 0 24 24"><path d="M12 3.5v11M8.5 7L12 3.5 15.5 7M6.5 11.5v6A2.5 2.5 0 0 0 9 20h6a2.5 2.5 0 0 0 2.5-2.5v-6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '          </button>' +
      '          <button class="bp-sc-stat-btn bp-ym-repeat-btn" data-bp="ym-repeat" data-repeat="all" type="button" aria-label="Repeat">' +
      '            <svg viewBox="0 0 24 24"><path d="M17 4l3 3-3 3M4 11V9a2 2 0 0 1 2-2h14M7 20l-3-3 3-3M20 13v2a2 2 0 0 1-2 2H4" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/><text class="bp-ym-repeat-one-badge" x="12" y="14.4" text-anchor="middle" font-size="7.8" font-weight="900" fill="currentColor">1</text></svg>' +
      '          </button>' +
      '          <button class="bp-sc-stat-btn bp-ym-vol-btn" data-bp="ym-vol-btn" data-muted="0" type="button" aria-label="Volume">' +
      '            <svg class="bp-ym-vol-waves" viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
      '            <svg class="bp-ym-vol-muted" viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M22 9l-6 6M16 9l6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '          </button>' +
      '        </div>' +
      '      </div>' +

      /* ---- PLATFORM 4: VK МУЗЫКА ---- */
      '      <div class="bp-mp-theme" data-theme="vk">' +
      '        <div class="bp-ym-ambient"></div>' +
      '        <img class="bp-ym-bg-cover" data-bp="ym-bg-cover" src="' + DEFAULT_COVER_SVG + '" alt="" />' +
      '        <div class="bp-vk-header">' +
      '          <button class="bp-vk-hdr-btn" data-bp="back-home" aria-label="Minimize">' +
      '            <svg viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '          </button>' +
      '          <div class="bp-vk-hdr-title" data-i18n="vkMyTracks">Мои треки</div>' +
      '          <div class="bp-vk-hdr-right">' +
      '            <button class="bp-vk-hdr-btn" data-bp="mp-open-settings" aria-label="Settings">' +
      '              <span class="bp-ym-cast-dot"></span>' +
      '              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M12 3.2v2.2M12 18.6v2.2M20.8 12h-2.2M5.4 12H3.2M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5M18.2 18.2l-1.5-1.5M7.3 7.3L5.8 5.8"/></svg>' +
      '            </button>' +
      '          </div>' +
      '        </div>' +
      '        <div class="bp-vk-body">' +
      '          <div class="bp-vk-stage">' +
      '            <div class="bp-vk-cover-wrap">' +
      '              <img class="bp-vk-cover" data-bp="ym-cover" src="' + DEFAULT_COVER_SVG + '" alt="" />' +
      '            </div>' +
      '          </div>' +
      '          <div class="bp-vk-bottom">' +
      '            <div class="bp-vk-meta-row">' +
      '              <div class="bp-vk-meta-text">' +
      '                <div class="bp-vk-title" data-bp="ym-title">Untitled</div>' +
      '                <div class="bp-vk-artist" data-bp="ym-artist">Unknown artist</div>' +
      '              </div>' +
      '              <div class="bp-vk-meta-btns">' +
      '                <span class="bp-vk-check-btn" aria-hidden="true">' +
      '                  <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5 9.5-9.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '                </span>' +
      '                <button class="bp-vk-more-btn" data-bp="ym-share" type="button" aria-label="Share">' +
      '                  <svg viewBox="0 0 24 24"><path d="M12 3.5v11M8.5 7L12 3.5 15.5 7M6.5 11.5v6A2.5 2.5 0 0 0 9 20h6a2.5 2.5 0 0 0 2.5-2.5v-6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '                </button>' +
      '              </div>' +
      '            </div>' +
      '            <div class="bp-ym-progress-wrap">' +
      '              <div class="bp-ym-progress-hit" data-bp="ym-progress-hit">' +
      '                <div class="bp-ym-progress-track" data-bp="ym-progress-track">' +
      '                  <div class="bp-ym-progress-fill" data-bp="ym-progress-fill"></div>' +
      '                  <div class="bp-ym-progress-thumb" data-bp="ym-progress-thumb"></div>' +
      '                </div>' +
      '              </div>' +
      '              <div class="bp-ym-times">' +
      '                <span data-bp="ym-time-cur">0:00</span>' +
      '                <span data-bp="ym-time-neg">-0:00</span>' +
      '              </div>' +
      '            </div>' +
      '            <div class="bp-vk-controls">' +
      '              <button class="bp-vk-ctrl-side bp-ym-vol-btn" data-bp="ym-vol-btn" data-muted="0" aria-label="Volume">' +
      '                <svg class="bp-ym-vol-waves" viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round"/></svg>' +
      '                <svg class="bp-ym-vol-muted" viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M22 9l-6 6M16 9l6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '              </button>' +
      '              <button class="bp-vk-ctrl-skip" data-bp="ym-prev" aria-label="Previous">' +
      '                <svg viewBox="0 0 24 24"><rect x="4.2" y="5.5" width="2.6" height="13" fill="currentColor"/><path d="M19.5 5.5v13l-10-6.5z" fill="currentColor"/></svg>' +
      '              </button>' +
      '              <button class="bp-vk-ctrl-play" data-bp="ym-play" data-playing="0">' + W_ICON_PLAY + '</button>' +
      '              <button class="bp-vk-ctrl-skip" data-bp="ym-next" aria-label="Next">' +
      '                <svg viewBox="0 0 24 24"><rect x="17.2" y="5.5" width="2.6" height="13" fill="currentColor"/><path d="M4.5 5.5v13l10-6.5z" fill="currentColor"/></svg>' +
      '              </button>' +
      '              <button class="bp-vk-ctrl-side bp-ym-repeat-btn" data-bp="ym-repeat" data-repeat="all" aria-label="Repeat">' +
      '                <svg viewBox="0 0 24 24"><path d="M17 4l3 3-3 3M4 11V9a2 2 0 0 1 2-2h14M7 20l-3-3 3-3M20 13v2a2 2 0 0 1-2 2H4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><text class="bp-ym-repeat-one-badge" x="12" y="14.4" text-anchor="middle" font-size="7.8" font-weight="900" fill="currentColor">1</text></svg>' +
      '              </button>' +
      '            </div>' +
      '          </div>' +
      '        </div>' +
      '      </div>' +

      /* ---- FLOATING INLINE TOAST ---- */
      '      <div class="bp-ym-inline-toast" data-bp="ym-inline-toast"></div>' +

      '    <div class="bp-ym-volpop" data-bp="ym-volpop">' +
      '      <button class="bp-ym-vol-mute-mini" data-bp="ym-mute-mini" type="button" aria-label="Mute">' +
      '        <svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>' +
      '      </button>' +
      '      <input type="range" class="bp-ym-vol-slider" data-bp="ym-vol-slider" min="0" max="100" value="80" />' +
      '      <span class="bp-ym-vol-pct" data-bp="ym-vol-pct">80%</span>' +
      '    </div>' +
      /* ---- SETTINGS SHEET (iOS-style bottom sheet) ---- */
      '<div class="bp-ym-settings-menu" data-bp="ym-settings-menu">' +
      '  <div class="bp-st-sheet">' +
      '    <div class="bp-st-grab"></div>' +
      '    <div class="bp-st-sheet-head">' +
      '      <span class="bp-st-sheet-title" data-i18n="stSetTitle">Плеер</span>' +
      '      <button class="bp-st-link" data-bp="ym-settings-close" type="button" data-i18n="stDone">Готово</button>' +
      '    </div>' +
      '    <div class="bp-st-group">' +
      '      <button class="bp-st-item" data-bp="mp-open-selector" type="button">' +
      '        <span data-i18n="stSetStyle">Оформление</span>' +
      '        <span class="bp-st-item-val"><span data-bp="mp-current-platform-name">Yandex Music</span><i class="bp-st-chev"></i></span>' +
      '      </button>' +
      '      <button class="bp-st-item" data-bp="ym-open-tutorial" type="button">' +
      '        <span data-i18n="stSetBridge">Подключение к ПК</span>' +
      '        <span class="bp-st-item-val"><i class="bp-st-chev"></i></span>' +
      '      </button>' +
      '      <button class="bp-st-item" data-bp="ym-repeat-pill" type="button">' +
      '        <span data-i18n="stSetRepeat">Повтор</span>' +
      '        <span class="bp-st-item-val"><span data-bp="ym-repeat-label">Повтор альбома</span><i class="bp-st-chev"></i></span>' +
      '      </button>' +
      '    </div>' +
      '    <div class="bp-st-group bp-st-vol">' +
      '      <button class="bp-ym-vol-mute-mini" data-bp="ym-mute-mini" type="button" aria-label="Mute">' +
      '        <svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>' +
      '      </button>' +
      '      <input type="range" class="bp-ym-vol-slider" data-bp="ym-vol-slider" min="0" max="100" value="80" />' +
      '      <span class="bp-ym-vol-pct" data-bp="ym-vol-pct">80%</span>' +
      '    </div>' +
      '  </div>' +
      '</div>' +

      /* ---- STYLE PICKER ---- */
      '<div class="bp-mp-selector" data-bp="mp-selector">' +
      '  <div class="bp-st-nav">' +
      '    <button class="bp-st-link" data-bp="mp-sel-cancel" type="button" style="display:none" data-i18n="mpCancel">Отмена</button>' +
      '  </div>' +
      '  <div class="bp-st-title" data-i18n="stTitle">Стриминг</div>' +
      '  <div class="bp-st-sub" data-i18n="stSub">Выберите оформление плеера</div>' +
      '  <div class="bp-st-list">' +
      '    <button class="bp-st-row" data-bp="mp-pick" data-platform-pick="yandex" type="button"><span class="bp-st-ico bp-grad-ymusic">' + ICONS.ymusic + '</span><span class="bp-st-name">Яндекс Музыка</span><span class="bp-st-end"></span></button>' +
      '    <button class="bp-st-row" data-bp="mp-pick" data-platform-pick="spotify" type="button"><span class="bp-st-ico bp-grad-spotify">' + ICONS.spotify + '</span><span class="bp-st-name">Spotify</span><span class="bp-st-end"></span></button>' +
      '    <button class="bp-st-row" data-bp="mp-pick" data-platform-pick="soundcloud" type="button"><span class="bp-st-ico bp-grad-soundcloud">' + ICONS.soundcloud + '</span><span class="bp-st-name">SoundCloud</span><span class="bp-st-end"></span></button>' +
      '    <button class="bp-st-row" data-bp="mp-pick" data-platform-pick="vk" type="button"><span class="bp-st-ico bp-grad-vkmusic">' + ICONS.vkmusic + '</span><span class="bp-st-name">VK Музыка</span><span class="bp-st-end"></span></button>' +
      '  </div>' +
      '  <div class="bp-st-foot" data-i18n="stFoot">Меняется только внешний вид. Музыка играет на вашем компьютере, а управлять ею можно отсюда.</div>' +
      '</div>' +

      /* ---- PC CONNECTION GUIDE (3 steps) ---- */
      '<div class="bp-ym-tutorial" data-bp="ym-tutorial" data-step="1">' +
      '  <div class="bp-st-nav">' +
      '    <button class="bp-st-link" data-bp="mp-open-selector" type="button" data-i18n="stStyle">Оформление</button>' +
      '    <button class="bp-st-link" data-bp="ym-tut-close" type="button" data-i18n="wzSkip">Пропустить</button>' +
      '  </div>' +
      '  <div class="bp-st-dots">' +
      '    <i class="bp-st-dot" data-bp="ym-step-btn" data-step="1" data-active="1"></i>' +
      '    <i class="bp-st-dot" data-bp="ym-step-btn" data-step="2" data-active="0"></i>' +
      '    <i class="bp-st-dot" data-bp="ym-step-btn" data-step="3" data-active="0"></i>' +
      '  </div>' +
      '  <div class="bp-st-wz-body">' +
      '    <div class="bp-ym-tut-panel" data-bp="ym-tut-panel" data-panel="1" data-active="1">' +
      '      <div class="bp-st-title" data-i18n="wzTitle1">Запустите мост</div>' +
      '      <div class="bp-st-lead" data-i18n="wzBody1">Откройте папку и дважды щёлкните Start_PC_Bridge.bat. Окно, которое появится, должно оставаться открытым.</div>' +
      '      <div class="bp-st-group bp-st-pathbox">' +
      '        <div class="bp-st-path" data-bp="ym-bridge-path">BeamNG.drive/beamphone/pc_bridge/</div>' +
      '      </div>' +
      '      <button class="bp-st-btn-soft" data-bp="ym-open-folder" type="button" data-i18n="wzBtnFolder">Открыть папку</button>' +
      '      <div class="bp-st-note" data-i18n="wzAutostart">Чтобы не запускать мост каждый раз, один раз откройте Autostart_ON.bat.</div>' +
      '    </div>' +
      '    <div class="bp-ym-tut-panel" data-bp="ym-tut-panel" data-panel="2">' +
      '      <div class="bp-st-title" data-i18n="wzTitle2">Проверка связи</div>' +
      '      <div class="bp-st-lead" data-i18n="wzBody2">Телефон ищет мост на компьютере. Это занимает пару секунд.</div>' +
      '      <div class="bp-st-group">' +
      '        <div class="bp-st-status"><span class="bp-ym-tut-dot" data-bp="ym-tut-dot-bridge" data-ok="0"></span><span data-bp="ym-tut-status-bridge">Мост не найден</span></div>' +
      '      </div>' +
      '      <div class="bp-st-note" data-bp="ym-diag"></div>' +
      '    </div>' +
      '    <div class="bp-ym-tut-panel" data-bp="ym-tut-panel" data-panel="3">' +
      '      <div class="bp-st-title" data-i18n="wzTitle3">Включите музыку</div>' +
      '      <div class="bp-st-lead" data-i18n="wzBody3">Запустите любой трек на компьютере: в приложении или в браузере. Он сразу появится здесь.</div>' +
      '      <div class="bp-st-group">' +
      '        <div class="bp-st-status"><span class="bp-ym-tut-dot" data-bp="ym-tut-dot-music" data-ok="0"></span><span data-bp="ym-tut-status-music">Ожидание воспроизведения</span></div>' +
      '      </div>' +
      '    </div>' +
      '    <div class="bp-ym-toast" data-bp="ym-toast"></div>' +
      '  </div>' +
      '  <div class="bp-st-foot-actions">' +
      '    <button class="bp-st-btn" data-bp="ym-tut-primary" data-ready="0" type="button">Далее</button>' +
      '  </div>' +
      '</div>' +

      '    </div>' +

      '    <div class="bp-view bp-view-calculator" data-bp="view-calculator">' +
      '      <div class="bp-app-header"><span style="width:28px"></span></div>' +
      '      <div class="bp-calc-display" data-bp="calc-display">0</div>' +
      '      <div class="bp-calc-grid" data-bp="calc-grid">' +
      buildCalcButtons() +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-view bp-view-clock" data-bp="view-clock">' +
      '      <div class="bp-app-header"><span style="width:28px"></span><span data-i18n="appClock">Clock</span><span style="width:28px"></span></div>' +
      '      <div class="bp-clock-tabs">' +
      '        <button class="bp-clock-tab bp-clock-tab-active" data-bp="clock-tab" data-tab="world" data-i18n="clockTabTime">Time</button>' +
      '        <button class="bp-clock-tab" data-bp="clock-tab" data-tab="stopwatch" data-i18n="clockTabStopwatch">Stopwatch</button>' +
      '        <button class="bp-clock-tab" data-bp="clock-tab" data-tab="timer" data-i18n="clockTabTimer">Timer</button>' +
      '      </div>' +
      '      <div class="bp-clock-panel bp-clock-panel-active" data-bp="clock-panel-world">' +
      '        <div class="bp-time-card">' +
      '          <div class="bp-time-card-label" data-i18n="clockRealTime">Real time (your PC)</div>' +
      '          <div class="bp-time-card-value" data-bp="real-time">--:--:--</div>' +
      '          <div class="bp-time-card-sub" data-bp="real-date">—</div>' +
      '        </div>' +
      '        <div class="bp-time-card">' +
      '          <div class="bp-time-card-label" data-i18n="clockGameTime">Time in BeamNG</div>' +
      '          <div class="bp-time-card-value" data-bp="game-time">--:--</div>' +
      '          <div class="bp-time-card-sub" data-bp="game-time-sub">No data</div>' +
      '        </div>' +
      '      </div>' +
      '      <div class="bp-clock-panel" data-bp="clock-panel-stopwatch">' +
      '        <div class="bp-stopwatch-value" data-bp="stopwatch-value">00:00.0</div>' +
      '        <div class="bp-clock-btn-row">' +
      '          <button class="bp-clock-btn" data-bp="stopwatch-toggle" data-i18n="btnStart">Start</button>' +
      '          <button class="bp-clock-btn bp-clock-btn-secondary" data-bp="stopwatch-reset" data-i18n="btnReset">Reset</button>' +
      '        </div>' +
      '      </div>' +
      '      <div class="bp-clock-panel" data-bp="clock-panel-timer">' +
      '        <div class="bp-stopwatch-value" data-bp="timer-value">00:00</div>' +
      '        <div class="bp-clock-btn-row">' +
      '          <button class="bp-clock-btn bp-clock-btn-secondary" data-bp="timer-add1" data-i18n="timerAdd1">+1 min</button>' +
      '          <button class="bp-clock-btn bp-clock-btn-secondary" data-bp="timer-add5" data-i18n="timerAdd5">+5 min</button>' +
      '        </div>' +
      '        <div class="bp-clock-btn-row">' +
      '          <button class="bp-clock-btn" data-bp="timer-toggle" data-i18n="btnStart">Start</button>' +
      '          <button class="bp-clock-btn bp-clock-btn-secondary" data-bp="timer-reset" data-i18n="btnReset">Reset</button>' +
      '        </div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-view bp-view-settings" data-bp="view-settings">' +
      '      <div class="bp-app-header"><span style="width:28px"></span><span data-i18n="appSettings">Settings</span><span style="width:28px"></span></div>' +
      '      <div class="bp-settings-scroll">' +
      '        <div class="bp-settings-section-title" data-i18n="settingsWallpaper">Обои</div>' +
      '        <div class="bp-wallpaper-swatches" data-bp="wallpaper-swatches">' +
      '          <button class="bp-swatch bp-swatch-sunset" data-bp="wallpaper" data-wp="sunset"></button>' +
      '          <button class="bp-swatch bp-swatch-orbs" data-bp="wallpaper" data-wp="orbs"></button>' +
      '          <button class="bp-swatch bp-swatch-ocean" data-bp="wallpaper" data-wp="ocean"></button>' +
      '          <button class="bp-swatch bp-swatch-forest" data-bp="wallpaper" data-wp="forest"></button>' +
      '        </div>' +
      '        <div class="bp-settings-section-title" data-i18n="settingsTheme">Тема приложений</div>' +
      '        <div class="bp-settings-row">' +
      '          <span data-i18n="settingsThemeDark">Тёмная тема</span>' +
      '          <button class="bp-theme-toggle" data-bp="theme-toggle" data-on="1"><span class="bp-theme-toggle-knob"></span></button>' +
      '        </div>' +
      '        <div class="bp-settings-section-title" data-i18n="settingsSpatial">Spatial audio</div>' +
      '        <div class="bp-settings-row">' +
      '          <span data-i18n="settingsSpatialHint">Music plays from the car speakers</span>' +
      '          <button class="bp-theme-toggle" data-bp="spatial-toggle" data-on="1"><span class="bp-theme-toggle-knob"></span></button>' +
      '        </div>' +
      '        <div class="bp-settings-section-title" data-i18n="settingsCrash">Crash detection</div>' +
      '        <div class="bp-settings-row">' +
      '          <span data-i18n="settingsCrashHint">After a severe impact the phone calls for help</span>' +
      '          <button class="bp-theme-toggle" data-bp="crash-toggle" data-on="1"><span class="bp-theme-toggle-knob"></span></button>' +
      '        </div>' +
      '        <div class="bp-settings-section-title" data-i18n="settingsLanguage">Язык</div>' +
      '        <div class="bp-settings-row bp-lang-row" data-bp="lang-open" role="button" tabindex="0">' +
      '          <span data-bp="lang-current-name">English</span><span class="bp-lang-chevron">⌄</span>' +
      '        </div>' +
      '        <div class="bp-settings-section-title" data-i18n="settingsAbout">Об этом BeamPhone</div>' +
      '        <div class="bp-about-card">' +
      '          <div class="bp-about-row"><span data-i18n="aboutVersion">Версия</span><span>1.4</span></div>' +
      '          <div class="bp-about-row"><span data-i18n="aboutModel">Модель</span><span>BeamPhone</span></div>' +
      '          <div class="bp-about-row"><span data-i18n="aboutKey">Клавиша</span><span>F3</span></div>' +
      '          <div class="bp-about-row"><span data-i18n="aboutAuthor">Author</span><span>ASPEE</span></div>' +
      '          <div class="bp-about-text" data-i18n="aboutText">Made for BeamNG.drive. Real audio player, real car telemetry, zero fake data.</div>' +
      '        </div>' +
      '      </div>' +
      '      <div class="bp-lang-sheet" data-bp="lang-sheet">' +
      '        <div class="bp-lang-menu">' +
      '          <div class="bp-lang-option" data-lang="ru" role="button" tabindex="0"><span>Русский</span><span class="bp-lang-check">✓</span></div>' +
      '          <div class="bp-lang-option" data-lang="en" role="button" tabindex="0"><span>English</span><span class="bp-lang-check">✓</span></div>' +
      '          <div class="bp-lang-option" data-lang="pl" role="button" tabindex="0"><span>Polski</span><span class="bp-lang-check">✓</span></div>' +
      '          <div class="bp-lang-option" data-lang="de" role="button" tabindex="0"><span>Deutsch</span><span class="bp-lang-check">✓</span></div>' +
      '          <div class="bp-lang-option" data-lang="cs" role="button" tabindex="0"><span>Čeština</span><span class="bp-lang-check">✓</span></div>' +
      '          <div class="bp-lang-option" data-lang="pt" role="button" tabindex="0"><span>Português</span><span class="bp-lang-check">✓</span></div>' +
      '          <div class="bp-lang-option" data-lang="fr" role="button" tabindex="0"><span>Français</span><span class="bp-lang-check">✓</span></div>' +
      '          <div class="bp-lang-option" data-lang="it" role="button" tabindex="0"><span>Italiano</span><span class="bp-lang-check">✓</span></div>' +
      '        </div>' +
      '      </div>' +
      '    </div>' +

      '<div class="bp-view bp-view-maps" data-bp="view-maps">' +
      '  <div class="bp-mp" data-bp="map-wrap" data-mt="dark">' +
      '    <canvas class="bp-mp-canvas" data-bp="map-canvas"></canvas>' +
      '    <div class="bp-mp-fade"></div>' +
      '    <div class="bp-mp-rail">' +
      '      <div class="bp-mp-glass bp-mp-capsule">' +
      '        <button class="bp-mp-btn" data-bp="map-style" aria-label="Map style"><svg viewBox="0 0 24 24" width="21" height="21"><circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.4a8.6 8.6 0 0 1 0 17.2z" fill="currentColor"/></svg></button>' +
      '        <button class="bp-mp-btn" data-bp="map-mode" aria-label="Compass"><svg class="bp-mp-needle" data-bp="map-needle" viewBox="0 0 24 24" width="26" height="26"><path d="M12 3.2l3.3 8.3h-6.6z" fill="#ff453a"/><path d="M12 20.8l-3.3-8.3h6.6z" fill="currentColor" opacity="0.55"/></svg></button>' +
      '        <button class="bp-mp-btn" data-bp="map-follow" aria-label="Follow"><svg viewBox="0 0 24 24" width="21" height="21"><path d="M20.4 3.6L3.9 10.5c-.7.3-.6 1.3.1 1.5l6.4 1.6 1.6 6.4c.2.7 1.2.8 1.5.1z" class="bp-mp-loc" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button>' +
      '      </div>' +
      '      <div class="bp-mp-glass bp-mp-capsule">' +
      '        <button class="bp-mp-btn" data-bp="map-zin" aria-label="Zoom in"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>' +
      '        <button class="bp-mp-btn" data-bp="map-zout" aria-label="Zoom out"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>' +
      '      </div>' +
      '    </div>' +
      '    <div class="bp-mp-scale" data-bp="map-scale"><i data-bp="map-scale-bar"></i><span data-bp="map-scale-label"></span></div>' +
      '    <div class="bp-mp-glass bp-mp-msg" data-bp="map-msg"></div>' +
      '    <div class="bp-mp-bottom">' +
      '      <div class="bp-mp-speedrow">' +
      '        <div class="bp-mp-limit" data-bp="maps-limit-sign"><span data-bp="maps-limit">—</span></div>' +
      '        <div class="bp-mp-glass bp-mp-speed" data-bp="maps-speed-box"><b data-bp="maps-speed">0</b><small data-i18n="unitKmh">km/h</small></div>' +
      '      </div>' +
      '      <div class="bp-mp-glass bp-mp-card" data-bp="map-card">' +
      '        <div class="bp-mp-card-main"><div class="bp-mp-card-title" data-bp="maps-route-title"></div><div class="bp-mp-card-sub" data-bp="maps-route-sub"></div></div>' +
      '        <div class="bp-mp-card-dist" data-bp="maps-route">—</div>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</div>' +

      '    <div class="bp-view bp-view-car" data-bp="view-car">' +
      '      <div class="bp-app-header"><span style="width:28px"></span><span data-i18n="appCar">My Car</span><span style="width:28px"></span></div>' +
      '      <div class="bp-car-body" data-bp="car-body">' +
      '        <div class="bp-car-hero">' +
      '          <div class="bp-car-swatch" data-bp="car-swatch"></div>' +
      '          <img class="bp-car-photo" src="/ui/modules/apps/BeamPhone/car/hero.png" alt="" />' +
      '        </div>' +
      '        <div class="bp-car-name" data-bp="car-name">No vehicle data</div>' +
      '        <div class="bp-car-status" data-bp="car-status" data-i18n="carOutside" style="display:none">Out of the car</div>' +
      '        <div class="bp-car-stats">' +
      '          <div class="bp-car-stat"><span data-i18n="carPower">Power</span><b data-bp="car-power">—</b></div>' +
      '          <div class="bp-car-stat"><span data-i18n="carTorque">Torque</span><b data-bp="car-torque">—</b></div>' +
      '        </div>' +
      '        <div class="bp-car-actions">' +
      '          <button class="bp-car-btn" data-bp="car-engine-start">' + ICONS.key + '<span data-i18n="carEngine">Зажигание / Завести</span></button>' +
      '          <button class="bp-car-btn" data-bp="car-engine-stop">' + ICONS.key + '<span data-i18n="carEngineStop">Заглушить</span></button>' +
      '          <button class="bp-car-btn" data-bp="car-lights">' + ICONS.headlight + '<span data-i18n="carLights">Свет</span></button>' +
      '          <button class="bp-car-btn" data-bp="car-hazard">' + ICONS.hazard + '<span data-i18n="carHazard">Аварийка</span></button>' +
      '          <button class="bp-car-btn bp-car-btn-wide" data-bp="car-trunk">' + ICONS.trunk + '<span data-i18n="carTrunk">Trunk</span></button>' +
      '        </div>' +
      '        <div class="bp-car-toast" data-bp="car-toast"></div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-view bp-view-weather" data-bp="view-weather">' +
      '      <div class="bp-app-header"><span style="width:28px"></span><span data-i18n="appWeather">Weather</span><span style="width:28px"></span></div>' +
      '      <div class="bp-weather-body">' +
      '        <div class="bp-w-hero" data-bp="w-hero">' +
      '          <div class="bp-w-sky bp-w-sky-night" data-bp="w-sky-night"></div>' +
      '          <div class="bp-w-sky bp-w-sky-dawn" data-bp="w-sky-dawn"></div>' +
      '          <div class="bp-w-sky bp-w-sky-day" data-bp="w-sky-day"></div>' +
      '          <div class="bp-w-sky bp-w-sky-dusk" data-bp="w-sky-dusk"></div>' +
      '          <div class="bp-w-orb" data-bp="w-orb"></div>' +
      '          <div class="bp-w-cloudlayer" data-bp="w-cloudlayer"><i></i><i></i><i></i></div>' +
      '          <div class="bp-w-grey" data-bp="w-grey"></div>' +
      '          <div class="bp-w-rainlayer" data-bp="w-rainlayer"><div></div></div>' +
      '          <div class="bp-w-foglayer" data-bp="w-foglayer"></div>' +
      '          <div class="bp-w-heroinfo">' +
      '            <div class="bp-w-herolabel" data-i18n="wNow">Now</div>' +
      '            <div class="bp-w-big" data-bp="w-time-val">12:00</div>' +
      '            <div class="bp-w-cond" data-bp="w-cond">Clear</div>' +
      '          </div>' +
      '        </div>' +
      '        <div class="bp-w-card">' +
      '          <div class="bp-w-label"><span data-i18n="wTimeTitle">Time of day</span></div>' +
      '          <input type="range" class="bp-w-range bp-w-range-time" data-bp="w-hour" min="0" max="1435" step="5" value="720" />' +
      '          <div class="bp-w-label bp-w-sub"><span data-i18n="wFlow">Time flow</span></div>' +
      '          <div class="bp-w-seg" data-bp="w-flow">' +
      '            <button class="bp-w-segbtn" data-flow="0" data-i18n="btnPause">Pause</button>' +
      '            <button class="bp-w-segbtn" data-flow="1">x1</button>' +
      '            <button class="bp-w-segbtn" data-flow="5">x5</button>' +
      '            <button class="bp-w-segbtn" data-flow="20">x20</button>' +
      '            <button class="bp-w-segbtn" data-flow="60">x60</button>' +
      '          </div>' +
      '        </div>' +
      '        <div class="bp-w-card">' +
      '          <div class="bp-w-label"><span data-i18n="wPresets">Presets</span></div>' +
      '          <div class="bp-w-presets">' +
      '            <button class="bp-w-preset" data-wpreset="clear"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg><span data-i18n="wClear">clear</span></button>' +
      '            <button class="bp-w-preset" data-wpreset="cloudy"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M7.5 19a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.5 1.5A3.8 3.8 0 0 1 18 19z"/></svg><span data-i18n="wCloudy">cloudy</span></button>' +
      '            <button class="bp-w-preset" data-wpreset="rain"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M7.5 15a4.2 4.2 0 0 1-.3-8.4 5.6 5.6 0 0 1 10.7 1.4A3.5 3.5 0 0 1 17.5 15z"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8 18l-1 3M12.5 18l-1 3M17 18l-1 3"/></svg><span data-i18n="wRain">rain</span></button>' +
      '            <button class="bp-w-preset" data-wpreset="fog"><svg viewBox="0 0 24 24"><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M4 8h13M7 12.5h13M4 17h11"/></svg><span data-i18n="wFog">fog</span></button>' +
      '          </div>' +
      '        </div>' +
      '        <div class="bp-w-card bp-w-sliders">' +
      '          <div class="bp-w-row"><div class="bp-w-label"><span data-i18n="wClouds">Clouds</span><b data-bp="w-clouds-val">—</b></div>' +
      '          <input type="range" class="bp-w-range" data-bp="w-clouds" data-wkey="clouds" min="0" max="3" step="0.05" value="0" /></div>' +
      '          <div class="bp-w-row"><div class="bp-w-label"><span data-i18n="wFog">Fog</span><b data-bp="w-fog-val">—</b></div>' +
      '          <input type="range" class="bp-w-range" data-bp="w-fog" data-wkey="fog" min="0" max="60" step="1" value="0" /></div>' +
      '          <div class="bp-w-row"><div class="bp-w-label"><span data-i18n="wRain">Rain</span><b data-bp="w-rain-val">—</b></div>' +
      '          <input type="range" class="bp-w-range" data-bp="w-rain" data-wkey="rain" min="0" max="100" step="1" value="0" /></div>' +
      '          <div class="bp-w-row"><div class="bp-w-label"><span data-i18n="wWind">Wind</span><b data-bp="w-wind-val">—</b></div>' +
      '          <input type="range" class="bp-w-range" data-bp="w-wind" data-wkey="wind" min="0" max="3" step="0.05" value="0" /></div>' +
      '        </div>' +
      '        <div class="bp-w-note" data-bp="w-note"></div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-view bp-view-telegram" data-bp="view-telegram">' +
      '      <div class="bp-app-header"><span style="width:28px"></span><span>Telegram</span><span style="width:28px"></span></div>' +
      '      <div class="bp-tg-body">' +
      '        <div class="bp-tg-hero">' +
      '          <div class="bp-tg-avatar" data-bp="tg-avatar">' + ICONS.telegram + '</div>' +
      '          <div class="bp-tg-name">BeamPhone</div>' +
      '          <div class="bp-tg-sub" data-i18n="tgSub">Официальный канал · t.me/beamphone</div>' +
      '          <div class="bp-tg-actions">' +
      '            <button class="bp-tg-btn bp-tg-btn-primary" data-bp="tg-open" type="button" data-i18n="tgOpen">Открыть канал</button>' +
      '            <button class="bp-tg-btn" data-bp="tg-copy" type="button" data-i18n="tgCopy">Копировать ссылку</button>' +
      '          </div>' +
      '          <div class="bp-tg-toast" data-bp="tg-toast"></div>' +
      '        </div>' +
      '        <div class="bp-tg-qr"><img data-bp="tg-qr" alt="QR" /><div class="bp-tg-qr-cap" data-i18n="tgScan">Наведите камеру телефона на QR-код</div></div>' +
      '        <div class="bp-tg-list">' +
      '          <div class="bp-tg-item"><i class="bp-tg-dot" style="background:#34c759"></i><div><b data-i18n="tgF1">Обновления первыми</b><span data-i18n="tgF1d">Новые версии мода выходят в канале раньше всех</span></div></div>' +
      '          <div class="bp-tg-item"><i class="bp-tg-dot" style="background:#0a84ff"></i><div><b data-i18n="tgF2">Общение с автором</b><span data-i18n="tgF2d">Задайте вопрос администратору напрямую</span></div></div>' +
      '          <div class="bp-tg-item"><i class="bp-tg-dot" style="background:#ff9f0a"></i><div><b data-i18n="tgF3">Опросы</b><span data-i18n="tgF3d">Вы решаете, что добавить в следующих версиях</span></div></div>' +
      '          <div class="bp-tg-item"><i class="bp-tg-dot" style="background:#ff453a"></i><div><b data-i18n="tgF4">Помощь с ошибками</b><span data-i18n="tgF4d">Решения частых проблем и поддержка</span></div></div>' +
      '        </div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-view bp-view-safari" data-bp="view-safari">' +
      '      <div class="bp-app-header bp-hd-center">' +
      '        <div class="bp-safari-url"><svg viewBox="0 0 24 24" width="11" height="11"><path fill="currentColor" d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z"/></svg><span>boosty.to/aspee/donate</span></div>' +
      '      </div>' +
      '      <div class="bp-safari-body">' +
      '        <div class="bp-safari-hero">' +
      '          <div class="bp-safari-avatar">A</div>' +
      '          <div class="bp-safari-name">ASPEE</div>' +
      '          <div class="bp-safari-role" data-i18n="safariRole">Author of the BeamPhone mod</div>' +
      '          <button class="bp-safari-btn bp-safari-btn-primary" data-bp="safari-open" data-i18n="safariOpen">Open Boosty</button>' +
      '          <button class="bp-safari-btn" data-bp="safari-copy" data-i18n="safariCopy">Copy link</button>' +
      '          <div class="bp-safari-toast" data-bp="safari-toast"></div>' +
      '        </div>' +
      '        <div class="bp-safari-card bp-safari-qr">' +
      '          <div class="bp-safari-qrbox">' + QR_SVG + '</div>' +
      '          <div class="bp-safari-qrtext"><b data-i18n="safariScan">Point your phone camera here</b><span>boosty.to/aspee/donate</span></div>' +
      '        </div>' +
      '        <div class="bp-safari-card">' +
      '          <div class="bp-safari-h" data-i18n="safariSupport">Support the author</div>' +
      '          <div class="bp-safari-p" data-i18n="safariSupportText"></div>' +
      '        </div>' +
      '        <div class="bp-safari-card">' +
      '          <div class="bp-safari-h" data-i18n="safariNews">News</div>' +
      '          <div data-bp="safari-news"></div>' +
      '        </div>' +
      '        <div class="bp-safari-foot">BeamPhone 1.4 · © ASPEE</div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-view bp-view-dragy" data-bp="view-dragy">' +
      '      <div class="bp-app-header"><span style="width:60px"></span><span>Dragy</span><button class="bp-dragy-clear" data-bp="dragy-clear" data-i18n="dragyClear">Очистить</button></div>' +
      '      <div class="bp-dragy-body" data-bp="dragy-body">' +
      '        <div class="bp-dragy-speed" data-bp="dragy-speed">0</div>' +
      '        <div class="bp-dragy-speed-unit" data-i18n="unitKmh">km/h</div>' +
      '        <div class="bp-dragy-presets">' +
      '          <button class="bp-dragy-preset" data-bp="dragy-preset" data-preset="z100">0-100</button>' +
      '          <button class="bp-dragy-preset" data-bp="dragy-preset" data-preset="z200">0-200</button>' +
      '          <button class="bp-dragy-preset" data-bp="dragy-preset" data-preset="r80_120">80-120</button>' +
      '          <button class="bp-dragy-preset" data-bp="dragy-preset" data-preset="quarter" data-i18n="quarterMile">1/4 mile</button>' +
      '        </div>' +
      '        <div class="bp-dragy-results" data-bp="dragy-results">' +
      '          <div class="bp-dragy-empty" data-i18n="dragyEmpty">Launch from a standstill</div>' +
      '        </div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-view bp-view-dragy-detail" data-bp="view-dragy-detail">' +
      '      <div class="bp-app-header"><button class="bp-back" data-bp="dragy-detail-back">‹</button><span data-bp="dragy-detail-title">0-100 km/h</span><button class="bp-dragy-clear" data-bp="dragy-detail-reset" data-i18n="dragyReset">Сбросить</button></div>' +
      '      <div class="bp-dragy-detail-body">' +
      '        <div class="bp-dragy-detail-status" data-bp="dragy-detail-status">Come to a stop</div>' +
      '        <div class="bp-dragy-detail-timer" data-bp="dragy-detail-timer">0.0</div>' +
      '        <div class="bp-dragy-detail-unit" data-i18n="dragySeconds">seconds</div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-view bp-view-stub" data-bp="view-stub">' +
      '      <div class="bp-app-header"><span style="width:28px"></span><span data-bp="stub-title">App</span><span style="width:28px"></span></div>' +
      '      <div class="bp-stub-body">' +
      '        <div class="bp-stub-icon">🚧</div>' +
      '        <div class="bp-stub-text" data-i18n="comingSoon">Coming soon</div>' +
      '      </div>' +
      '    </div>' +

      '    <div class="bp-home-indicator-zone" data-bp="home-indicator-zone">' +
      '      <div class="bp-home-indicator" data-bp="home-indicator"></div>' +
      '    </div>' +

      '  </div>' +
      '</div></div>';

    container.appendChild(wrapper);
    root = wrapper;
    fitUi();
    startFitWatcher();
    wireEvents();
    startClock();
  }

  // ------------------------------------------------------------------
  // Fixed internal layout: the phone is always laid out at one design size and
  // the whole thing is scaled to fit the widget, so resizing the app makes it
  // bigger/smaller as one piece instead of re-flowing (and breaking) its content.
  // ------------------------------------------------------------------
  var DESIGN_W = 336, DESIGN_H = 715;   // 330 phone + 3px on each side for the hardware buttons
  var AUTHOR_URL = 'https://boosty.to/aspee/donate';
  var QR_SVG = "<svg viewBox=\"0 0 25 25\" xmlns=\"http://www.w3.org/2000/svg\" shape-rendering=\"crispEdges\"><path fill=\"#000\" d=\"M0 0h7v1h-7zM8 0h1v1h-1zM11 0h1v1h-1zM14 0h2v1h-2zM18 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM8 1h1v1h-1zM10 1h1v1h-1zM12 1h1v1h-1zM16 1h1v1h-1zM18 1h1v1h-1zM24 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM8 2h2v1h-2zM11 2h2v1h-2zM14 2h1v1h-1zM18 2h1v1h-1zM20 2h3v1h-3zM24 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM8 3h7v1h-7zM16 3h1v1h-1zM18 3h1v1h-1zM20 3h3v1h-3zM24 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM9 4h1v1h-1zM11 4h1v1h-1zM13 4h4v1h-4zM18 4h1v1h-1zM20 4h3v1h-3zM24 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h3v1h-3zM13 5h2v1h-2zM18 5h1v1h-1zM24 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h7v1h-7zM10 7h2v1h-2zM14 7h2v1h-2zM0 8h2v1h-2zM4 8h3v1h-3zM10 8h1v1h-1zM12 8h1v1h-1zM16 8h1v1h-1zM19 8h1v1h-1zM21 8h4v1h-4zM0 9h4v1h-4zM7 9h2v1h-2zM11 9h1v1h-1zM13 9h1v1h-1zM15 9h2v1h-2zM20 9h2v1h-2zM23 9h1v1h-1zM2 10h3v1h-3zM6 10h1v1h-1zM8 10h4v1h-4zM13 10h1v1h-1zM15 10h2v1h-2zM18 10h1v1h-1zM20 10h3v1h-3zM0 11h3v1h-3zM4 11h2v1h-2zM8 11h2v1h-2zM12 11h1v1h-1zM14 11h1v1h-1zM18 11h1v1h-1zM22 11h2v1h-2zM3 12h2v1h-2zM6 12h3v1h-3zM11 12h2v1h-2zM15 12h1v1h-1zM17 12h3v1h-3zM21 12h4v1h-4zM0 13h2v1h-2zM3 13h3v1h-3zM7 13h5v1h-5zM13 13h1v1h-1zM15 13h1v1h-1zM20 13h1v1h-1zM23 13h1v1h-1zM3 14h1v1h-1zM5 14h2v1h-2zM9 14h4v1h-4zM15 14h1v1h-1zM18 14h5v1h-5zM2 15h2v1h-2zM10 15h1v1h-1zM12 15h1v1h-1zM15 15h2v1h-2zM18 15h3v1h-3zM22 15h2v1h-2zM0 16h3v1h-3zM6 16h1v1h-1zM8 16h1v1h-1zM10 16h3v1h-3zM15 16h8v1h-8zM8 17h4v1h-4zM13 17h4v1h-4zM20 17h1v1h-1zM0 18h7v1h-7zM11 18h1v1h-1zM14 18h1v1h-1zM16 18h1v1h-1zM18 18h1v1h-1zM20 18h1v1h-1zM0 19h1v1h-1zM6 19h1v1h-1zM8 19h2v1h-2zM11 19h2v1h-2zM14 19h1v1h-1zM16 19h1v1h-1zM20 19h5v1h-5zM0 20h1v1h-1zM2 20h3v1h-3zM6 20h1v1h-1zM8 20h2v1h-2zM12 20h1v1h-1zM16 20h8v1h-8zM0 21h1v1h-1zM2 21h3v1h-3zM6 21h1v1h-1zM10 21h2v1h-2zM13 21h2v1h-2zM17 21h3v1h-3zM22 21h3v1h-3zM0 22h1v1h-1zM2 22h3v1h-3zM6 22h1v1h-1zM10 22h3v1h-3zM14 22h1v1h-1zM16 22h1v1h-1zM18 22h1v1h-1zM21 22h1v1h-1zM23 22h1v1h-1zM0 23h1v1h-1zM6 23h1v1h-1zM8 23h1v1h-1zM10 23h1v1h-1zM12 23h1v1h-1zM14 23h1v1h-1zM17 23h1v1h-1zM19 23h5v1h-5zM0 24h7v1h-7zM8 24h1v1h-1zM10 24h3v1h-3zM14 24h2v1h-2zM17 24h1v1h-1zM22 24h3v1h-3z\"/></svg>";
  var fitTimer = null, fitObserver = null;

  function fitUi() {
    if (!root) return;
    var sc = root.querySelector('[data-bp="scaler"]');
    var w = root.clientWidth, h = root.clientHeight;
    if (!sc || !w || !h) return;
    var k = Math.max(0.2, Math.min(w / DESIGN_W, h / DESIGN_H));
    // CSS zoom lays the phone out at its final size (always crisp, also with
    // glass/blur effects); a plain transform is only the fallback. transform:
    // scale() made every backdrop-filter element visibly blurry.
    if (typeof sc.style.zoom === 'string') {
      var z = k.toFixed(4);
      if (sc.style.zoom !== z) sc.style.zoom = z;
      if (sc.style.transform) sc.style.transform = '';
    } else {
      var txt = 'scale(' + k.toFixed(4) + ')';
      if (sc.style.transform !== txt) sc.style.transform = txt;
    }
  }

  function startFitWatcher() {
    stopFitWatcher();
    if (typeof ResizeObserver === 'function') {
      try { fitObserver = new ResizeObserver(fitUi); fitObserver.observe(root); } catch (e) { fitObserver = null; }
    }
    fitTimer = setInterval(fitUi, 2000); // safety net for widgets that resize without an observer event
  }

  function stopFitWatcher() {
    if (fitObserver) { try { fitObserver.disconnect(); } catch (e) {} fitObserver = null; }
    if (fitTimer) { clearInterval(fitTimer); fitTimer = null; }
  }

  // visual pixels per layout pixel (includes the fit scale and any scaling of the app itself)
  function uiScale() {
    var sc = root && root.querySelector('[data-bp="scaler"]');
    if (!sc || !sc.offsetWidth) return 1;
    var r = sc.getBoundingClientRect();
    return (r.width / sc.offsetWidth) || 1;
  }

  function buildCalcButtons() {
    var rows = [
      ['AC', '±', '%', '÷'],
      ['7', '8', '9', '×'],
      ['4', '5', '6', '−'],
      ['1', '2', '3', '+'],
      ['0', '.', '=']
    ];
    var html = '';
    rows.forEach(function (row) {
      row.forEach(function (label) {
        var cls = 'bp-calc-btn';
        if (['÷', '×', '−', '+', '='].indexOf(label) !== -1) cls += ' bp-calc-op';
        if (['AC', '±', '%'].indexOf(label) !== -1) cls += ' bp-calc-fn';
        if (label === '0') cls += ' bp-calc-wide';
        html += '<button class="' + cls + '" data-bp="calc-key" data-key="' + label + '">' + label + '</button>';
      });
    });
    return html;
  }

  // ------------------------------------------------------------------
  // Navigation / view switching
  // ------------------------------------------------------------------

  var VIEW_NAMES = ['home', 'music', 'ymusic', 'telegram', 'calculator', 'clock', 'settings', 'maps', 'car', 'weather', 'safari', 'dragy', 'dragy-detail', 'stub'];

  function viewAlias(n) { return n === 'music' ? 'musicx' : (n === 'clock' ? 'clockx' : n); }

  function showView(name) {
    name = viewAlias(name);
    var previous = currentView;
    currentView = name;
    if (window.BeamPhone.island) window.BeamPhone.island.setContext({ locked: isLocked, view: name });
    var phoneNode = el('[data-bp="phone"]');
    if (phoneNode) phoneNode.setAttribute('data-app', name === 'home' ? '0' : '1');
    VIEW_NAMES.forEach(function (v) {
      var node = el('[data-bp="view-' + v + '"]');
      if (node) node.classList.toggle('bp-view-active', v === name);
    });

    if (name === 'maps' || name === 'clock' || name === 'car') {
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.startTelemetryPolling();
      if (name === 'clock') startClockAppTicker();
    }
    if (previous === 'maps' || previous === 'clock' || previous === 'car') {
      if (name !== 'maps' && name !== 'clock' && name !== 'car' && window.BeamPhone.bridge) {
        window.BeamPhone.bridge.stopTelemetryPolling();
      }
    }
    if (previous === 'clock' && name !== 'clock') stopClockAppTicker();
    if (name === 'musicx') requestMusicRescan();
    forEachApp('onShow', name, previous);
    if (name === 'ymusic') {
      if (window.BeamPhone.bridge && window.BeamPhone.bridge.requestYandexState) {
        window.BeamPhone.bridge.requestYandexState();
      }
      closeYmSettingsMenu();
      if (!currentMusicPlatform) {
        openPlatformSelector(false);
      } else {
        closePlatformSelector();
        beginYmBridgeDecision();
      }
      if (window.BeamPhone.yandexMusic) {
        renderYandexState(window.BeamPhone.yandexMusic.getState());
      }
    }
    if (name === 'safari') loadSafariNews();
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.setStreamWant) {
      window.BeamPhone.bridge.setStreamWant('pose', name === 'maps', 'maps');
      window.BeamPhone.bridge.setStreamWant('listener', name === 'maps', 'maps');
    }
    if (name === 'maps') startMapLoop();
    if (previous === 'maps' && name !== 'maps') stopMapLoop();
    if (name === 'weather' && window.BeamPhone.bridge) window.BeamPhone.bridge.startEnvPolling();
    if (previous === 'weather' && name !== 'weather' && window.BeamPhone.bridge) window.BeamPhone.bridge.stopEnvPolling();

    var langSheetEl = el('[data-bp="lang-sheet"]');
    if (langSheetEl && name !== 'settings') langSheetEl.classList.remove('bp-open');

    var indicatorEl = el('[data-bp="home-indicator-zone"]');
    if (indicatorEl) {
      indicatorEl.classList.toggle('bp-indicator-on-home', name === 'home' && !isLocked);
    }
  }

  function showStub(label) {
    var titleEl = el('[data-bp="stub-title"]');
    if (titleEl) titleEl.textContent = label || t('appGeneric');
    showView('stub');
  }

  function unlock() {
    isLocked = false;
    markLocked(false);
    var lockEl = el('[data-bp="lockscreen"]');
    if (lockEl) lockEl.classList.add('bp-lockscreen-hidden');
    var indicatorEl = el('[data-bp="home-indicator-zone"]');
    if (indicatorEl) indicatorEl.classList.remove('bp-indicator-breathing');
    showView('home');
  }

  function markLocked(v) {
    var ph = el('[data-bp="phone"]');
    if (ph) ph.setAttribute('data-locked', v ? '1' : '0');
    if (window.BeamPhone.island && window.BeamPhone.island.remeasure) window.BeamPhone.island.remeasure();
  }

  function relock() {
    isLocked = true;
    markLocked(true);
    var lockEl = el('[data-bp="lockscreen"]');
    if (lockEl) {
      lockEl.classList.remove('bp-lockscreen-hidden');
      lockEl.style.transform = '';
      lockEl.style.opacity = '';
    }
    var indicatorEl = el('[data-bp="home-indicator-zone"]');
    if (indicatorEl) indicatorEl.classList.add('bp-indicator-breathing');
    showView('home');
  }

  // ------------------------------------------------------------------
  // Crash detection: alert -> countdown -> emergency call (911), modelled on the iPhone.
  //   0-10 s   alert with an alarm; slide "Emergency Call" to call at once, or Cancel
  //   10-20 s  countdown with a louder alarm
  //   20 s     the phone calls 911 by itself
  // The call rings, the dispatcher's phrase plays once, and the call stays up until End.
  // The detector itself lives in Lua (musicScanner.lua); it fires 'beamPhoneCrash'.
  // ------------------------------------------------------------------
  var SOUND_BASE = '/ui/modules/apps/BeamPhone/sounds/';
  var crashT = { alertMs: 10000, countMs: 10000, ringMs: 5000 };   // exposed on ui.__crashTiming for tests
  var crash = { phase: 'idle', timers: [], alarmTimer: null, ctx: null, voice: null, callTimer: null, callStart: 0, dialTimers: [], callSource: 'crash', callNumber: '911', callBegan: 0 };
  var crashEnabled = true;

  function crashAudio() {
    try {
      if (!crash.ctx) crash.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (crash.ctx.state === 'suspended') crash.ctx.resume();
    } catch (e) { crash.ctx = null; }
    return crash.ctx;
  }

  // one tone: frequency glides f0 -> f1 over `dur` seconds
  function crashTone(f0, f1, dur, vol, type) {
    var ctx = crashAudio();
    if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain(), now = ctx.currentTime;
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, now);
    if (f1 !== f0) o.frequency.linearRampToValueAtTime(f1, now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.02);
    g.gain.setValueAtTime(vol, now + Math.max(0.03, dur - 0.05));
    g.gain.linearRampToValueAtTime(0.0001, now + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(now); o.stop(now + dur + 0.02);
  }

  function crashAlarmStop() {
    if (crash.alarmTimer) { clearInterval(crash.alarmTimer); crash.alarmTimer = null; }
    if (crash.alarmAudio) { try { crash.alarmAudio.pause(); } catch (e) {} crash.alarmAudio = null; }
  }

  function crashAlarmStart(mode) {
    crashAlarmStop();
    if (mode === 'count') {                           // the loud countdown siren: a recorded sound, not a synthesised one
      try {
        var au = new Audio(SOUND_BASE + 'sos_alarm.mp3');
        au.loop = true; au.volume = 1;
        crash.alarmAudio = au;
        var pr = au.play();
        if (pr && pr.catch) pr.catch(function () { crash.alarmAudio = null; crashAlarmSynth(mode); });
        return;
      } catch (e) { crash.alarmAudio = null; }
    }
    crashAlarmSynth(mode);
  }

  function crashAlarmSynth(mode) {
    var beat = function () {
      if (mode === 'alert') { crashTone(1180, 1180, 0.17, 0.30, 'triangle'); setTimeout(function () { crashTone(1180, 1180, 0.17, 0.30, 'triangle'); }, 230); }
      else { crashTone(640, 1500, 0.42, 0.38, 'sawtooth'); }
    };
    beat();
    crash.alarmTimer = setInterval(beat, mode === 'alert' ? 900 : 560);
  }

  function crashClearTimers() {
    crash.timers.forEach(clearTimeout);
    crash.timers = [];
    crash.dialTimers.forEach(clearTimeout);
    crash.dialTimers = [];
    if (crash.callTimer) { clearInterval(crash.callTimer); crash.callTimer = null; }
  }

  function crashLater(fn, ms) { var id = setTimeout(fn, ms); crash.timers.push(id); return id; }

  // the status bar shows the clock (not the carrier) on top of both screens
  function crashStatusBar(on) {
    var ph = el('[data-bp="phone"]');
    if (!ph) return;
    ph.setAttribute('data-locked', on ? '0' : (isLocked ? '1' : '0'));
    if (window.BeamPhone.island && window.BeamPhone.island.remeasure) window.BeamPhone.island.remeasure();
  }

  function crashShow(which, on) {
    var node = el('[data-bp="' + which + '"]');
    if (node) node.classList.toggle('bp-show', !!on);
  }

  function crashSetCount(sec) {
    var c = el('[data-bp="crash-count"]');
    var s = el('[data-bp="crash-sub"]');
    if (c) setTextIfDiff(c, String(sec));
    if (s) setTextIfDiff(s, t('crashSubCount').replace('{n}', sec));
  }

  // a call dialled from the Phone app (only 911 exists). Same screen and the same dispatcher as after a crash.
  function phoneStartCall(number) {
    if (crash.phase !== 'idle') return false;
    crash.callSource = 'phone';
    crash.callNumber = number || '911';
    crash.phase = 'count';                            // crashStartCall expects to be called from an alert stage
    crashStartCall();
    return true;
  }

  function crashOnCrash(info) {
    if (!root || !crashEnabled && !(info && info.test)) return;
    if (crash.phase !== 'idle') return;
    // The emergency overlay must never keep CEF keyboard focus: after an impact,
    // steering/throttle/brake controls must remain available to the player.
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.setTyping) window.BeamPhone.bridge.setTyping(false);
    forEachApp('onCrash', info);
    if (!isOpen) setOpen(true);                       // the phone wakes by itself, no F3 needed
    if (window.BeamPhone.hardware) window.BeamPhone.hardware.wake(true);   // ... and so does a switched-off screen
    crash.phase = 'alert';
    var node = el('[data-bp="crash"]');
    if (node) node.setAttribute('data-phase', 'alert');
    crashSetCount('');
    var sub = el('[data-bp="crash-sub"]');
    if (sub) sub.textContent = t('crashSub');
    resetSosKnob(false);
    crashStatusBar(true);
    crashShow('crash', true);
    crashAlarmStart('alert');
    crashLater(function () {
      if (crash.phase !== 'alert') return;
      crash.phase = 'count';
      if (node) node.setAttribute('data-phase', 'count');
      crashAlarmStart('count');
      var left = Math.round(crashT.countMs / 1000);
      crashSetCount(left);
      var tick = function () {
        if (crash.phase !== 'count') return;
        left--;
        if (left <= 0) { crashStartCall(); return; }
        crashSetCount(left);
        crashLater(tick, 1000);
      };
      crashLater(tick, 1000);
    }, crashT.alertMs);
  }

  function crashFlowEnded() {
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.crashFlowEnded) window.BeamPhone.bridge.crashFlowEnded();
  }

  function crashCancel() {
    if (crash.phase !== 'alert' && crash.phase !== 'count') return;
    crashAlarmStop();
    crashClearTimers();
    crash.phase = 'idle';
    crashShow('crash', false);
    crashStatusBar(false);
    crashFlowEnded();
    unlock();                                         // back to the home screen
  }

  // The car was reset, repaired or respawned: whatever stage the crash mode is in, it is over. The phone goes
  // back to the home screen and the detector waits for the next crash.
  function crashDismiss() {
    if (crash.phase === 'idle') return;
    if (crash.callSource === 'phone') return;         // a call the player dialled is not a crash
    crashAlarmStop();
    crashClearTimers();
    if (crash.voice) { try { crash.voice.pause(); } catch (e) {} crash.voice = null; }
    crash.phase = 'idle';
    sosDrag = null;
    crashShow('crash', false);
    crashShow('call', false);
    crashStatusBar(false);
    crashFlowEnded();
    unlock();
  }

  // ---- the call -----------------------------------------------------
  function crashFmt(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function crashStartCall() {
    if (crash.phase !== 'alert' && crash.phase !== 'count') return;
    crashAlarmStop();
    crashClearTimers();
    crash.phase = 'calling';
    var timer = el('[data-bp="call-timer"]');
    if (timer) timer.textContent = t('callCalling');
    Array.prototype.forEach.call(root.querySelectorAll('.bp-call-btn[data-on]'), function (b) { b.removeAttribute('data-on'); });
    var numEl = el('.bp-call-number');
    if (numEl) numEl.textContent = crash.callNumber || '911';
    crash.callBegan = Date.now();
    crashShow('call', true);
    crashShow('crash', false);
    if (crash.callSource === 'crash') unlock();       // so that the home screen is what you return to
    crashStatusBar(true);
    // ringback tone, US style: two rings, then the line is picked up
    var ringMs = crashT.ringMs, k = ringMs / 5000;
    [[0.4, 1.6], [3.0, 1.6]].forEach(function (r) {
      crash.dialTimers.push(setTimeout(function () {
        if (crash.phase !== 'calling') return;
        crashTone(440, 440, r[1] * k, 0.12, 'sine'); crashTone(480, 480, r[1] * k, 0.12, 'sine');
      }, r[0] * 1000 * k));
    });
    crash.dialTimers.push(setTimeout(crashConnected, ringMs));
  }

  function crashConnected() {
    if (crash.phase !== 'calling') return;
    crash.phase = 'incall';
    crash.callStart = Date.now();
    var timer = el('[data-bp="call-timer"]');
    if (timer) timer.textContent = crashFmt(0);
    crash.callTimer = setInterval(function () {
      var tm = el('[data-bp="call-timer"]');
      if (tm) setTextIfDiff(tm, crashFmt(Math.floor((Date.now() - crash.callStart) / 1000)));
    }, 500);
    try {                                              // the dispatcher answers, once
      crash.voice = new Audio(SOUND_BASE + '911_whats_your_emergency.mp3');
      crash.voice.volume = 1;
      var pr = crash.voice.play();
      if (pr && pr.catch) pr.catch(function () {});
    } catch (e) {}
  }

  function crashHangUp() {
    if (crash.phase !== 'calling' && crash.phase !== 'incall') return;
    var wasConnected = crash.phase === 'incall';
    var callDur = wasConnected ? Math.floor((Date.now() - crash.callStart) / 1000) : 0;
    crashClearTimers();
    crashAlarmStop();
    if (crash.voice) { try { crash.voice.pause(); } catch (e) {} crash.voice = null; }
    crash.phase = 'idle';
    crashShow('call', false);
    crashStatusBar(false);
    crashFlowEnded();
    var wasPhone = crash.callSource === 'phone';
    if (window.BeamPhone.phoneApp && window.BeamPhone.phoneApp.logCall) {
      window.BeamPhone.phoneApp.logCall({ number: crash.callNumber || '911', ts: crash.callBegan || Date.now(), dur: callDur, connected: wasConnected });
    }
    crash.callSource = 'crash'; crash.callNumber = '911';
    if (!wasPhone) unlock();                          // a call made from the Phone app returns to the Phone app
  }

  // ---- the SOS slider: drag the red knob to the right ------------------
  var sosDrag = null;
  function resetSosKnob(animate) {
    var knob = el('[data-bp="sos-knob"]');
    if (!knob) return;
    knob.style.transition = animate ? 'transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)' : 'none';
    knob.style.transform = 'translateX(0)';
    var lbl = el('.bp-sos-label');
    if (lbl) lbl.style.opacity = '';
  }

  function wireCrash() {
    var track = el('[data-bp="sos-track"]'), knob = el('[data-bp="sos-knob"]');
    if (track && knob) {
      mouseDrag(knob, {
        down: function (ev) {
          if (crash.phase !== 'alert' && crash.phase !== 'count') return false;
          var tr = track.getBoundingClientRect();
          var ratio = tr.width / (track.offsetWidth || 1) || 1;
          sosDrag = { ratio: ratio, max: track.offsetWidth - knob.offsetWidth - 8, dx: 0 };
          knob.style.transition = 'none';
        },
        move: function (ev, dx) {
          if (!sosDrag) return;
          var x = Math.max(0, Math.min(sosDrag.max, dx / sosDrag.ratio));
          knob.style.transform = 'translateX(' + x + 'px)';
          var lbl = el('.bp-sos-label');
          if (lbl) lbl.style.opacity = String(Math.max(0, 1 - x / (sosDrag.max * 0.6)));
          sosDrag.dx = x;
        },
        up: function () {
          if (!sosDrag) return;
          var done = sosDrag.dx >= sosDrag.max * 0.88;
          sosDrag = null;
          if (done) crashStartCall(); else resetSosKnob(true);
        }
      });
    }
    var cancelBtn = el('[data-bp="crash-cancel"]');
    if (cancelBtn) cancelBtn.addEventListener('click', crashCancel);
    var endBtn = el('[data-bp="call-end"]');
    if (endBtn) endBtn.addEventListener('click', crashHangUp);
    ['call-speaker', 'call-mute'].forEach(function (name) {
      var b = el('[data-bp="' + name + '"]');
      if (b) b.addEventListener('click', function () { if (b.getAttribute('data-on')) b.removeAttribute('data-on'); else b.setAttribute('data-on', '1'); });
    });

    // settings
    var tg = el('[data-bp="crash-toggle"]');
    if (tg) tg.addEventListener('click', function (ev) {
      var nowOn = ev.currentTarget.getAttribute('data-on') !== '1';
      ev.currentTarget.setAttribute('data-on', nowOn ? '1' : '0');
      crashEnabled = nowOn;
      if (window.BeamPhone.bridge) {
        window.BeamPhone.bridge.setCrashDetect(nowOn);
        window.BeamPhone.bridge.savePref('crashDetect', nowOn);
      }
    });
    var test = el('[data-bp="crash-test"]');
    if (test) test.addEventListener('click', function () { crashOnCrash({ test: true }); });
  }

  // ------------------------------------------------------------------
  // Event wiring
  // ------------------------------------------------------------------

  function wireEvents() {
    try {
      wireEventsInner();
    } catch (err) {
      console.error(
        '[BeamPhone] FATAL: exception while wiring up event listeners (some buttons may not work). ' +
        'This usually means a data-bp selector in ui.js points at an element that no longer exists ' +
        'in the HTML. Error:', err
      );
    }
  }

  function wireEventsInner() {
    el('[data-bp="open-music"]').addEventListener('click', function () { openApp('music'); });
    ['phone', 'notes', 'uber', 'bank', 'career', 'tow', 'dealership'].forEach(function (nm) {
      var b = el('[data-bp="open-' + nm + '"]');
      if (b) b.addEventListener('click', function () { openApp(nm); });
    });
    var tgOpenBtn = el('[data-bp="open-telegram"]');
    if (tgOpenBtn) tgOpenBtn.addEventListener('click', function () { openApp('telegram'); });
    var ymOpenBtn = el('[data-bp="open-ymusic"]');
    if (ymOpenBtn) ymOpenBtn.addEventListener('click', function () { openApp('ymusic'); });
    el('[data-bp="open-music-dock"]').addEventListener('click', function () { openApp('music'); });
    el('[data-bp="open-calculator"]').addEventListener('click', function () { openApp('calculator'); });
    el('[data-bp="open-clock"]').addEventListener('click', function () { openApp('clock'); });
    el('[data-bp="open-settings"]').addEventListener('click', function () { openApp('settings'); });
    el('[data-bp="open-maps"]').addEventListener('click', function () { openApp('maps'); });
    el('[data-bp="open-car"]').addEventListener('click', function () { openApp('car'); });
    el('[data-bp="open-dragy"]').addEventListener('click', function () { openApp('dragy'); });
    el('[data-bp="open-weather"]').addEventListener('click', function () { openApp('weather'); });
    el('[data-bp="open-safari"]').addEventListener('click', function () { openApp('safari'); });
    wireSafari();
    wireTelegram();
    wireWeather();
    wireMap();
    el('[data-bp="dragy-clear"]').addEventListener('click', function (ev) {
      ev.stopPropagation();
      dragyClear();
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="dragy-preset"]'), function (btn) {
      btn.addEventListener('click', function () {
        dragyOpenPreset(btn.getAttribute('data-preset'));
      });
    });
    el('[data-bp="dragy-detail-back"]').addEventListener('click', function () {
      dragyCloseDetail();
    });
    el('[data-bp="dragy-detail-reset"]').addEventListener('click', function () {
      if (dragyArmedPreset) dragyOpenPreset(dragyArmedPreset);
    });

    el('[data-bp="car-engine-start"]').addEventListener('click', function () {
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.vehicleAction('engine_start');
    });
    el('[data-bp="car-engine-stop"]').addEventListener('click', function () {
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.vehicleAction('engine_stop');
    });
    el('[data-bp="car-lights"]').addEventListener('click', function () {
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.vehicleAction('lights');
    });
    el('[data-bp="car-hazard"]').addEventListener('click', function () {
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.vehicleAction('hazard');
    });
    el('[data-bp="car-trunk"]').addEventListener('click', function () {
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.vehicleAction('trunk');
    });

    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="open-stub"]'), function (btn) {
      btn.addEventListener('click', function () {
        var i18nKey = btn.getAttribute('data-i18n-label');
        showStub(i18nKey ? t(i18nKey) : btn.getAttribute('data-label'));
      });
    });

    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="back-home"]'), function (btn) {
      btn.addEventListener('click', function () { closeAppAnimated(); });
    });

    el('[data-bp="playpause"]').addEventListener('click', function () {
      window.BeamPhone.audioPlayer.togglePlayPause();
    });
    wireWidget('mini');
    wireWidget('lock');
    el('[data-bp="mini-player"]').addEventListener('click', function (ev) {
      // Don't hijack clicks on the widget's own buttons -- only taps on the
      // card background open the full Music app.
      if (ev.target.closest('.bp-mini-ctrl, .bp-mini-progress-hit')) return;
      if (Date.now() - (window.BeamPhone.scrubEndedAt || 0) < 400) return; // drag that ended outside the bar
      openApp(mediaSource === 'pc' ? 'ymusic' : 'music');
    });

    el('[data-bp="open-folder"]').addEventListener('click', function (ev) {
      ev.stopPropagation();
      // always put the path on the clipboard too, so the folder is reachable even
      // if this system's "open folder" call does nothing
      var shown = el('[data-bp="music-path"]');
      if (shown && shown.textContent) copyText(shown.textContent);
      showMusicToast(t('musicFolderHint'));
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.openMusicFolder();
    });

    el('[data-bp="refresh-top"]').addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (window.BeamPhone.bridge && window.BeamPhone.bridge.requestMusicScan) window.BeamPhone.bridge.requestMusicScan();
    });

    el('[data-bp="refresh"]').addEventListener('click', function () {
      if (window.BeamPhone.bridge && window.BeamPhone.bridge.requestMusicScan) {
        window.BeamPhone.bridge.requestMusicScan();
      }
    });

    el('[data-bp="prev"]').addEventListener('click', function () { window.BeamPhone.audioPlayer.previous(); });
    el('[data-bp="next"]').addEventListener('click', function () { window.BeamPhone.audioPlayer.next(); });

    el('[data-bp="volume"]').addEventListener('input', function (ev) {
      window.BeamPhone.audioPlayer.setVolume(ev.target.value / 100);
    });

    var progressTrack = el('[data-bp="progress"] .bp-progress-track');
    function seekFromEvent(ev) {
      var rect = progressTrack.getBoundingClientRect();
      var fraction = (ev.clientX - rect.left) / rect.width;
      window.BeamPhone.audioPlayer.seekToFraction(fraction);
    }
    progressTrack.addEventListener('mousedown', function (ev) {
      isSeeking = true;
      seekFromEvent(ev);
    });

    wireCalculator();
    wireClockApp();
    wireSettings();
    wireCrash();
    wireYandexMusic();
    mountExtraApps();

    // ---- Real, working swipe-UP-only gesture -----------------------
    // Locked: swipe up unlocks into the home screen.
    // Swipe-up-to-unlock on the lock screen, swipe-up-to-go-home from
    // within any app. Not shown/active on the home screen itself.
    var indicatorZone = el('[data-bp="home-indicator-zone"]');

    function currentDragTarget() {
      if (isLocked) return el('[data-bp="lockscreen"]');
      if (currentView !== 'home') return el('[data-bp="view-' + currentView + '"]');
      return null;
    }

    var releasing = false;

    function homeEl() { return el('[data-bp="view-home"]'); }

    // the part of the home screen that scales while an app is dragged / flying: icons, widget, dock.
    // The wallpaper is NOT part of it, so it stays perfectly still.
    function homeUi(h) { return (h && h.querySelector('[data-bp="home-ui"]')) || h; }

    function endAppDrag(target, home) {
      target.classList.remove('bp-dragging', 'bp-view-releasing');
      target.style.transform = '';
      target.style.opacity = '';
      if (home) {
        home.classList.remove('bp-peek-home');
        homeUi(home).style.transform = '';
        homeUi(home).style.transition = '';
      }
      pillFollow(null);
      releasing = false;
    }

    indicatorZone.addEventListener('mousedown', function (ev) {
      if (releasing) return;
      dragTarget = currentDragTarget();
      if (!dragTarget) return; // not locked and already home: nothing to drag
      isDragging = true;
      dragStartY = ev.clientY;
      dragLastY = ev.clientY;
      dragTarget.classList.add('bp-dragging');
      if (!isLocked) {
        // Reveal the home screen underneath the app, like iOS does.
        var h = homeEl();
        if (h) { h.classList.add('bp-peek-home'); homeUi(h).style.transition = 'none'; homeUi(h).style.transform = 'scale(0.94)'; }
      }
      indicatorZone.classList.add('bp-indicator-paused');
      ev.preventDefault();
    });

    // The drag is applied once per animation frame (not once per mouse event)
    // and only touches transform/opacity, which the GPU animates without
    // re-painting the page. Corner radius is static (set in CSS), never animated.
    var dragLastY = 0;
    var dragRaf = 0;
    function applyDrag() {
      dragRaf = 0;
      if (!isDragging || !dragTarget) return;
      var delta = Math.max(0, dragStartY - dragLastY) / uiScale(); // only allow dragging UP
      if (isLocked) {
        var clamped = Math.min(delta, 380);
        dragTarget.style.transform = 'translate3d(0,-' + clamped + 'px,0)';
        dragTarget.style.opacity = String(Math.max(0.15, 1 - clamped / 300));
      } else {
        var d = Math.min(delta, 420);
        var p = Math.min(d / 300, 1);
        dragTarget.style.transform = 'translate3d(0,' + (-d * 0.55) + 'px,0) scale(' + (1 - 0.3 * p) + ')';
        var h2 = homeEl();
        if (h2) homeUi(h2).style.transform = 'scale(' + (0.94 + 0.06 * p) + ')';
        pillFollow(dragTarget.style.transform, 1 - p * 0.0);
      }
    }

    document.addEventListener('mousemove', function (ev) {
      if (isSeeking) seekFromEvent(ev);
      if (isDragging && dragTarget) {
        dragLastY = ev.clientY;
        if (!dragRaf) dragRaf = requestAnimationFrame(applyDrag);
      }
    });

    document.addEventListener('mouseup', function (ev) {
      isSeeking = false;
      indicatorZone.classList.remove('bp-indicator-paused');
      if (!isDragging) return;
      isDragging = false;
      if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
      var target = dragTarget;
      dragTarget = null;
      var delta = target ? Math.max(0, dragStartY - ev.clientY) / uiScale() : 0;
      if (!target) return;

      if (isLocked) {
        target.classList.remove('bp-dragging');
        target.style.transform = '';
        target.style.opacity = '';
        if (delta > 70) unlock();
        return;
      }

      // App -> home: from wherever the finger left it, the screen flies into its own icon.
      var home = homeEl();
      releasing = true;
      var appName = currentView;
      var flight = (delta > 70) ? iconFlight(appName) : null;
      if (flight && home && target.animate) {
        var fromTransform = getComputedStyle(target).transform;
        target.classList.remove('bp-dragging');
        target.classList.add('bp-view-releasing');
        target.style.transition = 'none';
        flying = true;
        flyToIcon(target, home, flight, fromTransform, function () {
          showView('home');
          target.style.transition = '';
          target.style.transformOrigin = '';
          endAppDrag(target, home);
          flying = false;
        });
        return;
      }
      target.classList.remove('bp-dragging');
      target.classList.add('bp-view-releasing');
      if (home) homeUi(home).style.transition = 'transform 0.26s cubic-bezier(0.2, 0.8, 0.2, 1)';
      if (delta > 70) {
        target.style.transform = 'translate3d(0,-30%,0) scale(0.2)';
        target.style.opacity = '0';
        if (home) homeUi(home).style.transform = 'scale(1)';
        setTimeout(function () {
          showView('home');
          endAppDrag(target, home);
        }, 270);
      } else {
        target.style.transform = '';
        if (home) homeUi(home).style.transform = 'scale(0.94)';
        setTimeout(function () { endAppDrag(target, home); }, 270);
      }
    });

    // Never let clicks/hover on the phone leak through to the game underneath.
    root.addEventListener('mousedown', function (ev) {
      ev.stopPropagation();
      // Diagnostic for click-offset reports: what element is really under the pointer?
      try {
        var hit = document.elementFromPoint(ev.clientX, ev.clientY);
        console.log('[BeamPhone] mousedown target=' + (ev.target && (ev.target.getAttribute('data-bp') || ev.target.className)) +
          ' | elementFromPoint=' + (hit && (hit.getAttribute('data-bp') || hit.className)) +
          ' @' + Math.round(ev.clientX) + ',' + Math.round(ev.clientY));
      } catch (e) {}
    });
    root.addEventListener('wheel', function (ev) { ev.stopPropagation(); });
  }

  var lastMusicScanAt = 0;
  function requestMusicRescan() {
    var now = Date.now();
    if (now - lastMusicScanAt < 1500) return;
    lastMusicScanAt = now;
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.requestMusicScan) window.BeamPhone.bridge.requestMusicScan();
  }
  if (typeof window.addEventListener === 'function' && !window.__bpFocusWired) {
    window.__bpFocusWired = true;
    window.addEventListener('focus', function () {
      if (currentView === 'music') requestMusicRescan();
    });
  }

  function updateLockDate() {
    var lockDateEl = el('[data-bp="lock-date"]');
    if (lockDateEl) {
      lockDateEl.textContent = new Date().toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
    }
  }

  function startClock() {
    var first = true;
    var carrierNode = el('[data-bp="carrier"]');
    if (carrierNode) {
      carrierNode.textContent = 'MTS';
      if (typeof MutationObserver === 'function') {
        try {
          var mo = new MutationObserver(function () {
            if (carrierNode.textContent !== 'MTS') carrierNode.textContent = 'MTS';
          });
          mo.observe(carrierNode, { childList: true, characterData: true, subtree: true });
        } catch (e) {}
      }
    }
    function tick() {
      var cEl = el('[data-bp="carrier"]');
      if (cEl && cEl.textContent !== 'MTS') cEl.textContent = 'MTS';
      var now = new Date();
      var ov = window.BeamPhone && window.BeamPhone.clockOverride;
      var hm = (typeof ov === 'string' && /^\d{2}:\d{2}$/.test(ov)) ? ov : (pad2(now.getHours()) + ':' + pad2(now.getMinutes()));
      var clockEl = el('[data-bp="clock"]');
      if (clockEl) clockEl.textContent = hm;
      var lockTimeEl = el('[data-bp="lock-time"]');
      if (lockTimeEl && window.BeamPhone.lockClock) {
        if (first || !lockTimeEl.firstChild) window.BeamPhone.lockClock.build(lockTimeEl);
        window.BeamPhone.lockClock.set(hm, !first); // digits roll only when they change
      }
      first = false;
      updateLockDate();
    }
    tick();
    clockTimer = setInterval(tick, 15000);
    startBreathTimer();
  }

  // Re-arms the one-shot home-indicator nudge every 3.2 s while the phone is open and locked
  // (see phone.css); between nudges nothing animates, so the page can go fully idle.
  var breathTimer = null, breathFlip = false;
  function startBreathTimer() {
    if (breathTimer) return;
    function nudge() {
      var z = el('[data-bp="home-indicator-zone"]');
      if (!z || !root || !root.classList.contains('bp-open')) return;
      if (!z.classList.contains('bp-indicator-breathing') || z.classList.contains('bp-indicator-paused')) return;
      breathFlip = !breathFlip;
      z.classList.toggle('bp-ind-a', breathFlip);
      z.classList.toggle('bp-ind-b', !breathFlip);
    }
    nudge();
    breathTimer = setInterval(nudge, 3200);
  }

  // ------------------------------------------------------------------
  // Music (track list / now playing) -- unchanged logic, restyled via CSS
  // ------------------------------------------------------------------

  function renderTrackList(tracks, status) {
    var pathCaption = el('[data-bp="music-path"]');
    if (pathCaption && status && status.displayPath) pathCaption.textContent = status.displayPath;
    var list = el('[data-bp="track-list"]');
    var empty = el('[data-bp="empty-state"]');
    var emptyTitle = el('[data-bp="empty-title"]');
    var emptyText = el('[data-bp="empty-text"]');
    var emptyPath = el('[data-bp="empty-path"]');
    if (!list) return;

    if (!tracks || tracks.length === 0) {
      list.innerHTML = '';
      empty.style.display = 'flex';

      if (status && status.error === 'no_response') {
        emptyTitle.textContent = t('musicNoReply');
        emptyText.textContent = t('musicNoReplyText');
        if (emptyPath) emptyPath.textContent = '';
      } else if (status && status.error === 'scan_failed') {
        emptyTitle.textContent = t('musicReadFail');
        emptyText.textContent = t('musicReadFailText');
        if (emptyPath) emptyPath.textContent = (status.displayPath || status.musicDir || '') || 'BeamNG.drive/beamphone/music/';
      } else {
        emptyTitle.textContent = t('musicEmptyTitle');
        emptyText.textContent = t('musicEmptyText');
        if (emptyPath) {
          emptyPath.textContent = (status && status.displayPath) || 'BeamNG.drive/beamphone/music/';
        }
      }
      return;
    }
    empty.style.display = 'none';

    list.innerHTML = tracks.map(function (t, i) {
      return '' +
        '<div class="bp-track-row" data-bp-index="' + i + '" role="button" tabindex="0" ' +
        '  onmousedown="this.style.background=\'#2f6fed\';console.log(\'[BeamPhone] inline onmousedown fired, index=' + i + '\');" ' +
        '  onclick="this.style.background=\'\';var __r=this;__r.style.background=\'#ff3b30\';setTimeout(function(){__r.style.background=\'\';},500);' +
        'console.log(\'[BeamPhone] inline onclick fired, index=' + i + '\');window.__bpPlayTrack(' + i + ');">' +
        '  <img class="bp-track-cover" src="' + (t.coverUrl || DEFAULT_COVER_SVG) + '" ' +
        '       onerror="this.onerror=null;this.src=\'' + DEFAULT_COVER_SVG + '\';" />' +
        '  <span class="bp-track-meta">' +
        '    <span class="bp-track-title">' + escapeHtml(t.title) + '</span>' +
        '    <span class="bp-track-artist">' + escapeHtml(t.artist) + '</span>' +
        '  </span>' +
        '</div>';
    }).join('');

    console.log('[BeamPhone] renderTrackList: rendered ' + tracks.length + ' row(s)');
    // Kept as a backup in case inline handlers ever get stripped/ignored --
    // harmless to have both.
    wireTrackListDelegation();
  }

  window.__bpPlayTrack = function (idx) {
    console.log('[BeamPhone] __bpPlayTrack called, index=' + idx);
    window.BeamPhone.audioPlayer.play(idx);
  };

  var trackListDelegationWired = false;
  function walkUpToRow(node) {
    while (node && node !== document.body) {
      if (node.classList && node.classList.contains('bp-track-row')) return node;
      node = node.parentNode;
    }
    return null;
  }

  function wireTrackListDelegation() {
    if (trackListDelegationWired) return;
    trackListDelegationWired = true;
    var list = el('[data-bp="track-list"]');
    if (!list) return;

    // Visual-only confirmation that mousedown reaches the row at all (blue
    // flash), independent of whether a full click later fires.
    list.addEventListener('mousedown', function (ev) {
      var row = walkUpToRow(ev.target);
      if (row) {
        row.style.background = '#2f6fed';
        setTimeout(function () { row.style.background = ''; }, 300);
      }
      console.log('[BeamPhone] track-list mousedown, landed on row:', !!row);
    });

    list.addEventListener('click', function (ev) {
      var row = walkUpToRow(ev.target);
      if (!row) {
        console.log('[BeamPhone] track-list click did not land on a row', ev.target);
        return;
      }
      // Bright, unmistakable visual confirmation the click handler ran,
      // visible even without opening any console.
      row.style.background = '#ff3b30';
      setTimeout(function () { row.style.background = ''; }, 500);

      var idx = parseInt(row.getAttribute('data-bp-index'), 10);
      console.log('[BeamPhone] track row clicked, index=' + idx);
      window.BeamPhone.audioPlayer.play(idx);
    });
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var lastRenderedTrackListSignature = null;

  function onLibraryUpdated(status) {
    lastLibraryStatus = status || {};
    var state = window.BeamPhone.audioPlayer.getState();
    var signature = state.playlist.map(function (t) { return t.file; }).join('|');
    var forceRerender = !!(status && status.error);
    if (forceRerender || signature !== lastRenderedTrackListSignature) {
      lastRenderedTrackListSignature = signature;
      renderTrackList(state.playlist, lastLibraryStatus);
    }
  }

  // ---- which player the island and the music widgets show --------------------------------------
  // The local player (music files in the mod's folder) and the PC player (the streaming app) can both have a
  // track. Whichever is playing is shown; if both are paused the last one that played stays on screen.
  // Buttons on the widgets and in the island always control the player that is shown.
  var mediaSource = 'local';
  var lastLocalState = null;
  var lastPcState = null;
  var EMPTY_LOCAL = { currentTrack: null, isPlaying: false, currentTime: 0, duration: 0, volume: 1 };

  function pcHasTrack(pc) { return !!(pc && pc.connected && pc.currentTrack); }

  function pcAsPlayerState(pc) {
    var tr = pc.currentTrack;
    return {
      currentTrack: { title: tr.title, artist: tr.artist, coverUrl: (tr.hasCustomCover && tr.coverUrl) ? tr.coverUrl : '' },
      isPlaying: !!pc.isPlaying,
      currentTime: pc.currentTime || 0,
      duration: pc.duration || 0,
      volume: (typeof pc.volume === 'number') ? pc.volume : 1,
      synthetic: true
    };
  }

  function pickMediaState(local) {
    local = local || EMPTY_LOCAL;
    var pc = lastPcState, pcHas = pcHasTrack(pc), localHas = !!local.currentTrack;
    if (localHas && local.isPlaying) mediaSource = 'local';
    else if (pcHas && pc.isPlaying) mediaSource = 'pc';
    else if (mediaSource === 'pc' && !pcHas) mediaSource = 'local';
    else if (mediaSource === 'local' && !localHas && pcHas) mediaSource = 'pc';
    return (mediaSource === 'pc' && pcHas) ? pcAsPlayerState(pc) : local;
  }

  var pcControls = {
    previous: function () { var Y = window.BeamPhone.yandexMusic; if (Y) Y.previous(); },
    next: function () { var Y = window.BeamPhone.yandexMusic; if (Y) Y.next(); },
    togglePlayPause: function () { var Y = window.BeamPhone.yandexMusic; if (Y) Y.togglePlayPause(); },
    seekToFraction: function (f) { var Y = window.BeamPhone.yandexMusic; if (Y) Y.seekToFraction(f); }
  };

  function activeControls() {
    return mediaSource === 'pc' ? pcControls : window.BeamPhone.audioPlayer;
  }

  // island + both widgets + the "has music" flags that show / hide them
  function renderMediaSurfaces() {
    if (!root) return;
    var eff = pickMediaState(lastLocalState);
    if (window.BeamPhone.island) window.BeamPhone.island.update(eff);
    var hasEff = !!eff.currentTrack;
    renderWidget('mini', eff);
    renderWidget('lock', eff);
    var homeV = el('[data-bp="view-home"]');
    if (homeV) homeV.classList.toggle('bp-has-music', hasEff);
    var lockV = el('[data-bp="lockscreen"]');
    if (lockV) lockV.classList.toggle('bp-has-music', hasEff);
    for (var mi = 0; mi < mediaListeners.length; mi++) { try { mediaListeners[mi](eff, mediaSource); } catch (e) {} }
  }

  // called by the streaming app on every state change
  function onPcMedia(pc) {
    var before = lastPcState;
    lastPcState = pc;
    // nothing visible changes while no PC track exists and none existed a moment ago
    if (!pcHasTrack(pc) && !pcHasTrack(before) && mediaSource === 'local') return;
    renderMediaSurfaces();
  }

  function renderPlayerState(state) {
    if (!root) return;
    lastLocalState = state;
    renderMediaSurfaces();

    var hasTrack = !!state.currentTrack;
    var playIcon = state.isPlaying ? '❚❚' : '▶';

    var now = el('[data-bp="now-playing"]');
    if (now) {
      now.style.display = hasTrack ? 'flex' : 'none';
      if (hasTrack) {
        el('[data-bp="np-cover"]').src = state.currentTrack.coverUrl || DEFAULT_COVER_SVG;
        el('[data-bp="np-title"]').textContent = state.currentTrack.title;
        el('[data-bp="np-artist"]').textContent = state.currentTrack.artist;
        el('[data-bp="playpause"]').textContent = playIcon;

        var fraction = state.duration > 0 ? (state.currentTime / state.duration) : 0;
        el('[data-bp="progress-fill"]').style.width = (fraction * 100) + '%';
        el('[data-bp="progress-handle"]').style.left = (fraction * 100) + '%';
        el('[data-bp="time-current"]').textContent = formatTime(state.currentTime);
        el('[data-bp="time-duration"]').textContent = formatTime(state.duration);
      }
    }

    var volumeInput = el('[data-bp="volume"]');
    if (volumeInput && document.activeElement !== volumeInput) {
      volumeInput.value = Math.round(state.volume * 100);
    }
  }

  function setTextIfDiff(node, txt) {
    if (node && node.textContent !== txt) node.textContent = txt;
  }

  // ------------------------------------------------------------------
  // Multi-Platform Music Center (Yandex Music, Spotify, SoundCloud, VK Music)
  // Single shared Windows GSMTC bridge + 4 visual themes + 5-step wizard
  // ------------------------------------------------------------------
  var VALID_PLATFORMS = ['yandex', 'spotify', 'soundcloud', 'vk'];
  var PLATFORM_DISPLAY_NAMES = {
    yandex: 'Yandex Music',
    spotify: 'Spotify',
    soundcloud: 'SoundCloud',
    vk: 'VK Музыка'
  };
  var customPlatformIcons = {};
  var currentMusicPlatform = null;
  var musicOnboarded = false;
  try {
    var savedPlat = localStorage.getItem('bp_music_platform');
    if (savedPlat && VALID_PLATFORMS.indexOf(savedPlat) !== -1) {
      currentMusicPlatform = savedPlat;
    }
    if (localStorage.getItem('bp_music_onboarded') === '1') {
      musicOnboarded = true;
    }
  } catch (e) {}

  var ymToastTimer = null;
  var ymInlineToastTimer = null;
  var lastSampledCoverUrl = '';
  var ymTutorialDismissed = false;
  var ymTutorialForcedOpen = false;
  var ymWasConnected = false;
  var currentTutStep = 1;

  function showYmToast(text) {
    var node = el('[data-bp="ym-toast"]');
    if (node) {
      node.textContent = text;
      clearTimeout(ymToastTimer);
      ymToastTimer = setTimeout(function () { if (node) node.textContent = ''; }, 6000);
    }
    showYmInlineToast(text);
  }

  function showYmInlineToast(text) {
    var pill = el('[data-bp="ym-inline-toast"]');
    if (!pill || !text) return;
    pill.textContent = text;
    pill.classList.add('bp-show');
    clearTimeout(ymInlineToastTimer);
    ymInlineToastTimer = setTimeout(function () {
      if (pill) pill.classList.remove('bp-show');
    }, 2400);
  }

  function applyMusicPlatformBrand(platform) {
    if (!root) return;
    var activePlat = (platform && VALID_PLATFORMS.indexOf(platform) !== -1) ? platform : null;
    var viewEl = el('[data-bp="view-ymusic"]');
    if (viewEl) {
      viewEl.setAttribute('data-platform', activePlat || 'yandex');
    }

    // Update Home Screen icon and label immediately without game restart
    var iconSpan = el('[data-bp="view-home"] [data-icon-key="ymusic"]');
    var labelSpan = el('[data-bp="open-ymusic"] .bp-app-label') || el('[data-bp="ym-app-label"]');
    var gradClasses = ['bp-grad-stream', 'bp-grad-ymusic', 'bp-grad-spotify', 'bp-grad-soundcloud', 'bp-grad-vkmusic'];
    if (iconSpan) {
      gradClasses.forEach(function (c) { iconSpan.classList.remove(c); });
      var customUrl = (activePlat && customPlatformIcons[activePlat]) || (!activePlat && customPlatformIcons.stream) || null;
      if (customUrl) {
        iconSpan.style.padding = '0';
        iconSpan.style.background = 'transparent';
        iconSpan.innerHTML = '<img src="' + customUrl + '" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;" />';
      } else {
        iconSpan.style.padding = '';
        iconSpan.style.background = '';
        if (activePlat === 'yandex') {
          iconSpan.classList.add('bp-grad-ymusic');
          iconSpan.innerHTML = ICONS.ymusic;
        } else if (activePlat === 'spotify') {
          iconSpan.classList.add('bp-grad-spotify');
          iconSpan.innerHTML = ICONS.spotify;
        } else if (activePlat === 'soundcloud') {
          iconSpan.classList.add('bp-grad-soundcloud');
          iconSpan.innerHTML = ICONS.soundcloud;
        } else if (activePlat === 'vk') {
          iconSpan.classList.add('bp-grad-vkmusic');
          iconSpan.innerHTML = ICONS.vkmusic;
        } else {
          iconSpan.classList.add('bp-grad-stream');
          iconSpan.innerHTML = ICONS.streamNeutral;
        }
      }
    }
    if (labelSpan) {
      var labelKey = 'appStream';
      if (activePlat === 'yandex') labelKey = 'appYMusic';
      else if (activePlat === 'spotify') labelKey = 'appSpotify';
      else if (activePlat === 'soundcloud') labelKey = 'appSoundCloud';
      else if (activePlat === 'vk') labelKey = 'appVKMusic';
      labelSpan.setAttribute('data-i18n', labelKey);
      labelSpan.textContent = t(labelKey);
    }

    // Highlight active platform card in selector & apply custom card icons if present
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="mp-pick"]'), function (card) {
      var pick = card.getAttribute('data-platform-pick');
      var isSel = (activePlat && pick === activePlat) ? '1' : '0';
      card.setAttribute('data-active', isSel);
      card.setAttribute('data-selected', isSel);
      var cardIcon = card.querySelector('.bp-st-ico');
      if (cardIcon && pick && customPlatformIcons[pick]) {
        cardIcon.style.padding = '0';
        cardIcon.style.background = 'transparent';
        cardIcon.innerHTML = '<img src="' + customPlatformIcons[pick] + '" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;" />';
      }
    });

    // Update current platform name inside settings menu
    var curPlatNameEl = el('[data-bp="mp-current-platform-name"]');
    if (curPlatNameEl) {
      var disp = activePlat ? (PLATFORM_DISPLAY_NAMES[activePlat] || activePlat) : t('appStream');
      curPlatNameEl.textContent = disp;
    }
  }

  function setMusicPlatform(platform, fromSelector) {
    if (platform !== null && VALID_PLATFORMS.indexOf(platform) !== -1) {
      currentMusicPlatform = platform;
    } else if (platform === null) {
      currentMusicPlatform = null;
    } else {
      return;
    }
    try {
      if (platform) localStorage.setItem('bp_music_platform', platform);
      else localStorage.removeItem('bp_music_platform');
    } catch (e) {}
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.savePref) {
      window.BeamPhone.bridge.savePref('musicPlatform', platform || '');
    }
    applyMusicPlatformBrand(platform);
    if (platform && window.BeamPhone.bridge && window.BeamPhone.bridge.setYandexWatch) window.BeamPhone.bridge.setYandexWatch(true);
    if (fromSelector && platform) {
      closePlatformSelector();
      beginYmBridgeDecision();
    }
    if (window.BeamPhone.yandexMusic) {
      renderYandexState(window.BeamPhone.yandexMusic.getState());
    }
  }

  function openPlatformSelector(allowCancel) {
    closeYmSettingsMenu();
    var tutEl = el('[data-bp="ym-tutorial"]');
    if (tutEl) tutEl.classList.remove('bp-tut-open');
    stopYmWizardTimer();
    var selEl = el('[data-bp="mp-selector"]');
    if (!selEl) return;
    var cancelBtn = el('[data-bp="mp-sel-cancel"]');
    if (cancelBtn) {
      cancelBtn.style.display = (allowCancel && currentMusicPlatform) ? 'inline-flex' : 'none';
    }
    applyMusicPlatformBrand(currentMusicPlatform);
    selEl.classList.add('bp-mp-open');
    selEl.classList.add('bp-sel-open');
  }

  function closePlatformSelector() {
    var selEl = el('[data-bp="mp-selector"]');
    if (selEl) {
      selEl.classList.remove('bp-mp-open');
      selEl.classList.remove('bp-sel-open');
    }
  }

  function openYmSettingsMenu() {
    var menuEl = el('[data-bp="ym-settings-menu"]');
    if (menuEl) menuEl.classList.add('bp-menu-open');
  }

  function closeYmSettingsMenu() {
    var menuEl = el('[data-bp="ym-settings-menu"]');
    if (menuEl) menuEl.classList.remove('bp-menu-open');
  }

  var ymBridgeOk = false;
  var ymWizTimer = null;
  var ymAdvanceTimer = null;

  // Opening the player: if the PC bridge is already running (started by hand or by autostart) go straight
  // to the player; otherwise show the connection guide. The answer comes back from Lua a moment later, so
  // the view stays invisible (class bp-ym-deciding) until it arrives, with a short timeout as a safety net.
  var ymDecideTimer = null;
  var ymGuideSkipped = false;

  function beginYmBridgeDecision() {
    var viewEl = el('[data-bp="view-ymusic"]');
    var st = window.BeamPhone.yandexMusic ? window.BeamPhone.yandexMusic.getState() : null;
    if (st && (st.bridgeAlive || st.connected)) {
      ymBridgeOk = true;
      finishYmDecision(true);
      return;
    }
    if (ymGuideSkipped) { finishYmDecision(true); return; }
    if (viewEl) viewEl.classList.add('bp-ym-deciding');
    clearTimeout(ymDecideTimer);
    ymDecideTimer = setTimeout(function () { finishYmDecision(false); }, 700);
  }

  function finishYmDecision(bridgeUp) {
    clearTimeout(ymDecideTimer);
    var viewEl = el('[data-bp="view-ymusic"]');
    if (viewEl) viewEl.classList.remove('bp-ym-deciding');
    if (!bridgeUp && !ymGuideSkipped) openYmTutorial(false, 1);
  }

  function setYmTutStep(step) {
    currentTutStep = Math.max(1, Math.min(3, step || 1));
    if (!root) return;
    var tutEl = el('[data-bp="ym-tutorial"]');
    if (tutEl) tutEl.setAttribute('data-step', String(currentTutStep));
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-step-btn"]'), function (btn) {
      var s = parseInt(btn.getAttribute('data-step'), 10);
      btn.setAttribute('data-active', s === currentTutStep ? '1' : '0');
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-tut-panel"]'), function (panel) {
      var p = parseInt(panel.getAttribute('data-panel'), 10);
      panel.setAttribute('data-active', p === currentTutStep ? '1' : '0');
    });
    updateTutPrimary();
    if (currentTutStep === 2 && window.BeamPhone.bridge && window.BeamPhone.bridge.requestYandexState) {
      window.BeamPhone.bridge.requestYandexState();
    }
  }

  // The single big button of the guide: its label and action follow the step and the live connection
  function updateTutPrimary() {
    var btn = el('[data-bp="ym-tut-primary"]');
    if (!btn) return;
    var st = window.BeamPhone.yandexMusic ? window.BeamPhone.yandexMusic.getState() : null;
    var connected = !!(st && st.connected);
    var label, ready = '1';
    if (currentTutStep === 1) label = t('wzIRan');
    else if (currentTutStep === 2) { label = ymBridgeOk ? t('wzNext') : t('wzBtnCheck'); ready = ymBridgeOk ? '1' : '0'; }
    else { label = t('wzOpenPlayer'); ready = connected ? '1' : '0'; }
    setTextIfDiff(btn, label);
    btn.setAttribute('data-ready', ready);
  }

  function startYmWizardTimer() {
    stopYmWizardTimer();
    ymWizTimer = setInterval(function () {
      if (window.BeamPhone.bridge && window.BeamPhone.bridge.requestYandexState && currentTutStep >= 2) {
        window.BeamPhone.bridge.requestYandexState();
      }
    }, 2000);
  }

  function stopYmWizardTimer() {
    if (ymWizTimer) { clearInterval(ymWizTimer); ymWizTimer = null; }
    if (ymAdvanceTimer) { clearTimeout(ymAdvanceTimer); ymAdvanceTimer = null; }
  }

  function openYmTutorial(manual, step) {
    closeYmSettingsMenu();
    closePlatformSelector();
    ymTutorialForcedOpen = !!manual;
    ymTutorialDismissed = false;
    setYmTutStep(step || 1);
    var tutEl = el('[data-bp="ym-tutorial"]');
    if (tutEl) tutEl.classList.add('bp-tut-open');
    startYmWizardTimer();
  }

  function closeYmTutorial(markDone) {
    ymTutorialForcedOpen = false;
    ymTutorialDismissed = true;
    if (markDone !== false) {
      musicOnboarded = true;
      try { localStorage.setItem('bp_music_onboarded', '1'); } catch (e) {}
      if (window.BeamPhone.bridge && window.BeamPhone.bridge.savePref) {
        window.BeamPhone.bridge.savePref('musicOnboarded', true);
      }
    }
    var tutEl = el('[data-bp="ym-tutorial"]');
    if (tutEl) tutEl.classList.remove('bp-tut-open');
    stopYmWizardTimer();
  }

  function applyRgbAmbient(viewEl, r, g, b) {
    var r1 = Math.min(220, Math.max(40, Math.round(r * 0.85 + 28)));
    var g1 = Math.min(205, Math.max(36, Math.round(g * 0.82 + 24)));
    var b1 = Math.min(215, Math.max(36, Math.round(b * 0.82 + 24)));
    var r2 = Math.max(22, Math.round(r1 * 0.58));
    var g2 = Math.max(20, Math.round(g1 * 0.56));
    var b2 = Math.max(22, Math.round(b1 * 0.58));
    var r3 = Math.max(12, Math.round(r1 * 0.28));
    var g3 = Math.max(12, Math.round(g1 * 0.26));
    var b3 = Math.max(14, Math.round(b1 * 0.30));
    viewEl.style.setProperty('--ym-bg-1', 'rgb(' + r1 + ',' + g1 + ',' + b1 + ')');
    viewEl.style.setProperty('--ym-bg-2', 'rgb(' + r2 + ',' + g2 + ',' + b2 + ')');
    viewEl.style.setProperty('--ym-bg-3', 'rgb(' + r3 + ',' + g3 + ',' + b3 + ')');
  }

  function updateYmAmbientColor(coverUrl) {
    if (!coverUrl) return;
    var viewEl = el('[data-bp="view-ymusic"]');
    if (!viewEl) return;
    if (coverUrl === lastSampledCoverUrl) return;
    lastSampledCoverUrl = coverUrl;

    // Instant synchronous extraction for SVG data URIs (stop-color / fill hex)
    if (coverUrl.indexOf('data:image/svg') === 0) {
      try {
        var decoded = decodeURIComponent(coverUrl);
        var hexMatches = decoded.match(/#([0-9a-fA-F]{6})/g);
        if (hexMatches && hexMatches.length > 0) {
          var h = hexMatches[0].slice(1);
          var hr = parseInt(h.slice(0, 2), 16);
          var hg = parseInt(h.slice(2, 4), 16);
          var hb = parseInt(h.slice(4, 6), 16);
          if (!isNaN(hr) && !isNaN(hg) && !isNaN(hb)) {
            applyRgbAmbient(viewEl, hr, hg, hb);
          }
        }
      } catch (e) {}
    }

    var img = new Image();
    img.onload = function () {
      try {
        var cv = document.createElement('canvas');
        cv.width = 16;
        cv.height = 16;
        var ctx = cv.getContext('2d');
        ctx.drawImage(img, 0, 0, 16, 16);
        var data = ctx.getImageData(0, 0, 16, 16).data;
        var rSum = 0, gSum = 0, bSum = 0, count = 0;
        for (var i = 0; i < data.length; i += 4) {
          var a = data[i + 3];
          if (a < 128) continue;
          rSum += data[i];
          gSum += data[i + 1];
          bSum += data[i + 2];
          count++;
        }
        if (count > 0) {
          applyRgbAmbient(
            viewEl,
            Math.round(rSum / count),
            Math.round(gSum / count),
            Math.round(bSum / count)
          );
        }
      } catch (e) {}
    };
    img.src = coverUrl;
  }

  function onYandexBridge(data) {
    if (!data) return;
    if (data.path) {
      var pathEl = el('[data-bp="ym-bridge-path"]');
      if (pathEl) pathEl.textContent = data.path;
      copyText(data.path);
    }
    if (data.action === 'start') {
      showYmToast(t('ymBridgeStarted'));
    } else if (data.action === 'folder') {
      showYmToast(t('ymBridgeFolderHint'));
    }
  }

  // Player cover before anything plays: a white card that says what to do
  var emptyCoverCache = { key: '', url: '' };
  function emptyCoverUrl() {
    var raw = t('ymEmptyCover') || '';
    if (emptyCoverCache.key === raw) return emptyCoverCache.url;
    var lines = String(raw).split('|');
    var y0 = 200 - (lines.length - 1) * 21 + 22;
    var texts = '';
    for (var i = 0; i < lines.length; i++) {
      var s = lines[i].replace(/&/g, '&amp;').replace(/</g, '&lt;');
      texts += '<text x="200" y="' + (y0 + i * 42) + '" text-anchor="middle" font-family="Inter, -apple-system, Segoe UI, sans-serif" font-size="29" font-weight="600" fill="#1c1c1e">' + s + '</text>';
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#fff"/>' +
      '<g transform="translate(176 84) scale(2)" fill="none" stroke="#c7c7cc" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3" fill="#c7c7cc"/><circle cx="17" cy="16" r="3" fill="#c7c7cc"/></g>' +
      texts + '</svg>';
    emptyCoverCache.key = raw;
    emptyCoverCache.url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    return emptyCoverCache.url;
  }

  function getRepeatLabel(mode) {
    if (mode === 'one') return t('ymRepeatOne');
    if (mode === 'all') return t('ymRepeatAll');
    return t('ymRepeatOff');
  }

  function renderYandexState(ymState) {
    if (!root || !ymState) return;
    onPcMedia(ymState);
    // the player view is the only consumer: while it is not on screen there is nothing to repaint
    // (showView('ymusic') renders the current state when it opens)
    if (currentView !== 'ymusic') return;
    var viewEl = el('[data-bp="view-ymusic"]');
    if (!viewEl) return;
    var connFlag = ymState.connected ? '1' : '0';
    var playFlag = (ymState.connected && ymState.isPlaying) ? '1' : '0';
    if (viewEl.getAttribute('data-ym-connected') !== connFlag) viewEl.setAttribute('data-ym-connected', connFlag);
    if (viewEl.getAttribute('data-ym-playing') !== playFlag) viewEl.setAttribute('data-ym-playing', playFlag);

    // Automatically transition from Tutorial to Player when PC connects (unless manually opened)
    if (ymState.connected && !ymWasConnected) {
      ymWasConnected = true;
      if (!ymTutorialForcedOpen) {
        closeYmTutorial(true);
        showYmInlineToast(t('ymConnectedToast'));
      }
    } else if (!ymState.connected) {
      ymWasConnected = false;
    }

    // live status rows of the connection guide
    var bridgeOk = !!(ymState.bridgeAlive || ymState.connected);
    var dotBridge = el('[data-bp="ym-tut-dot-bridge"]');
    var txtBridge = el('[data-bp="ym-tut-status-bridge"]');
    if (dotBridge) dotBridge.setAttribute('data-ok', bridgeOk ? '1' : '0');
    if (txtBridge) setTextIfDiff(txtBridge, bridgeOk ? t('wzStatusOk') : t('wzStatusWait'));

    var diagEl = el('[data-bp="ym-diag"]');
    if (diagEl) {
      var diagTxt = '';
      if (!bridgeOk && ymState.diag && ymState.diag.statePath) {
        var dg = ymState.diag;
        diagTxt = t('wzDiagFile') + dg.statePath + ' (' + (dg.exists ? t('wzDiagStale') : t('wzDiagMissing')) + ')' +
          ' [io ' + (dg.readIo ? 1 : 0) + ' vfs ' + (dg.readVfs ? 1 : 0) + ' json ' + (dg.readJson ? 1 : 0) +
          ' hasIo ' + (dg.hasIo ? 1 : 0) + ' hasReadFile ' + (dg.hasReadFile ? 1 : 0) + ']';
      }
      setTextIfDiff(diagEl, diagTxt);
    }

    var dotMusic = el('[data-bp="ym-tut-dot-music"]');
    var txtMusic = el('[data-bp="ym-tut-status-music"]');
    if (dotMusic) dotMusic.setAttribute('data-ok', ymState.connected ? '1' : '0');
    if (txtMusic) {
      setTextIfDiff(txtMusic, (ymState.connected && ymState.currentTrack)
        ? ymState.currentTrack.artist + ' — ' + ymState.currentTrack.title
        : t('wzStatusMusicWait'));
    }

    var wasOk = ymBridgeOk;
    ymBridgeOk = bridgeOk;
    var deciding = el('[data-bp="view-ymusic"]');
    if (deciding && deciding.classList.contains('bp-ym-deciding')) finishYmDecision(bridgeOk);
    updateTutPrimary();
    // bridge found while looking at "checking": move on by itself
    if (bridgeOk && !wasOk && currentTutStep === 2) {
      clearTimeout(ymAdvanceTimer);
      ymAdvanceTimer = setTimeout(function () { if (currentTutStep === 2) setYmTutStep(3); }, 700);
    }

    var hdrTitle = el('[data-bp="ym-header-title"]');
    if (hdrTitle) {
      setTextIfDiff(hdrTitle, ymState.connected ? t('ymConnected') : t('ymBridgeWait'));
    }

    var pathEl = el('[data-bp="ym-bridge-path"]');
    if (pathEl && ymState.bridgeDir) setTextIfDiff(pathEl, ymState.bridgeDir);

    var tr = ymState.currentTrack;
    var activePlat = currentMusicPlatform || 'yandex';
    var platDefaultCover = (window.BeamPhone.yandexMusic && window.BeamPhone.yandexMusic.getDefaultCoverForPlatform)
      ? window.BeamPhone.yandexMusic.getDefaultCoverForPlatform(activePlat)
      : (ymState.defaultCover || DEFAULT_COVER_SVG);
    var showEmpty = !(ymState.connected && tr);
    var covUrl = (tr && tr.hasCustomCover && tr.coverUrl) ? tr.coverUrl : platDefaultCover;
    if (showEmpty) covUrl = emptyCoverUrl();

    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-cover"], [data-bp="ym-mini-avatar"], [data-bp="ym-bg-cover"]'), function (imgEl) {
      if (imgEl.getAttribute('data-src') !== covUrl) {
        imgEl.src = covUrl;
        imgEl.setAttribute('data-src', covUrl);
      }
    });
    updateYmAmbientColor(showEmpty ? platDefaultCover : covUrl);

    var titleText = tr ? tr.title : t('ymIdleTitle');
    var artistText = tr ? tr.artist : t('ymIdleArtist');
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-title"]'), function (node) {
      setTextIfDiff(node, titleText);
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-artist"]'), function (node) {
      setTextIfDiff(node, artistText);
    });

    var scArtistEl = el('[data-bp="sc-artist"]');
    if (scArtistEl) {
      var scHandle = (tr && tr.artist) ? ('@' + tr.artist.replace(/^@+/, '')) : ('@' + t('ymIdleArtist'));
      setTextIfDiff(scArtistEl, scHandle);
    }

    var spHeaderAlbum = el('[data-bp="sp-header-album"]');
    if (spHeaderAlbum) {
      var spAlbumTxt = tr ? (tr.album || tr.artist || 'Spotify · Windows Media') : t('ymBridgeWait');
      setTextIfDiff(spHeaderAlbum, spAlbumTxt);
    }

    // Repeat buttons & Repeat label across all 4 themes
    var repMode = ymState.repeatMode || 'all';
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-repeat"]'), function (btn) {
      if (btn.getAttribute('data-repeat') !== repMode) btn.setAttribute('data-repeat', repMode);
    });
    var repActive = repMode !== 'off' ? '1' : '0';
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-repeat-pill"]'), function (pill) {
      if (pill.getAttribute('data-active') !== repActive) pill.setAttribute('data-active', repActive);
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-repeat-label"]'), function (lbl) {
      setTextIfDiff(lbl, getRepeatLabel(repMode));
    });

    // Volume buttons & sliders across all themes
    var volPct = Math.round((typeof ymState.volume === 'number' ? ymState.volume : 0.8) * 100);
    var isMuted = !!(ymState.muted || volPct <= 0);
    var mStr = isMuted ? '1' : '0';
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-vol-btn"]'), function (vb) {
      if (vb.getAttribute('data-muted') !== mStr) vb.setAttribute('data-muted', mStr);
    });
    var vVal = String(isMuted ? 0 : volPct);
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-vol-slider"]'), function (vs) {
      if (document.activeElement !== vs && vs.value !== vVal) vs.value = vVal;
      vs.style.setProperty('--fill', vVal + '%');
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-vol-pct"]'), function (vp) {
      setTextIfDiff(vp, (isMuted ? 0 : volPct) + '%');
    });

    // Play/Pause buttons across all themes
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-play"]'), function (pb) {
      if (pb.getAttribute('data-playing') !== playFlag) {
        pb.innerHTML = (ymState.connected && ymState.isPlaying) ? W_ICON_PAUSE : W_ICON_PLAY;
        pb.setAttribute('data-playing', playFlag);
      }
    });

    // Timeline progress & SoundCloud 48-bar waveform
    var frac = ymState.duration > 0 ? Math.min(1, Math.max(0, ymState.currentTime / ymState.duration)) : 0;
    var pct = (frac * 100).toFixed(2) + '%';
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-progress-fill"]'), function (fe) {
      fe.style.width = pct;
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-progress-thumb"]'), function (te) {
      te.style.left = pct;
    });
    var curTimeStr = formatTime(ymState.currentTime);
    var totTimeStr = formatTime(ymState.duration);
    var remSecs = Math.max(0, (ymState.duration || 0) - (ymState.currentTime || 0));
    var negTimeStr = '-' + formatTime(remSecs);
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-time-cur"]'), function (tc) {
      setTextIfDiff(tc, curTimeStr);
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-time-rem"]'), function (trm) {
      setTextIfDiff(trm, totTimeStr);
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-time-neg"]'), function (tn) {
      setTextIfDiff(tn, negTimeStr);
    });

    var scBars = root.querySelectorAll('[data-sc-bar]');
    var totalWaveCols = SC_WAVE_HEIGHTS.length || 48;
    var activeBarCount = Math.round(frac * totalWaveCols);
    for (var bi = 0; bi < scBars.length; bi++) {
      var barIdx = parseInt(scBars[bi].getAttribute('data-sc-bar'), 10);
      var isPlayed = barIdx < activeBarCount;
      var wantPlayed = isPlayed ? '1' : '0';
      if (scBars[bi].getAttribute('data-played') !== wantPlayed) {
        scBars[bi].setAttribute('data-played', wantPlayed);
      }
      if (scBars[bi].classList.contains('bp-played') !== isPlayed) {
        scBars[bi].classList.toggle('bp-played', isPlayed);
      }
    }
    var scBadge = el('[data-bp="sc-time-badge"]');
    if (scBadge) {
      var badgePct = Math.min(84, Math.max(16, frac * 100));
      scBadge.style.left = badgePct.toFixed(1) + '%';
    }
  }

  function wireYandexMusic() {
    var YM = function () { return window.BeamPhone.yandexMusic; };

    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-play"]'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (YM()) YM().togglePlayPause();
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-prev"]'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (YM()) YM().previous();
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-next"]'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (YM()) YM().next();
      });
    });

    // SoundCloud click-on-cover toggles Play/Pause
    Array.prototype.forEach.call(root.querySelectorAll('[data-sc-toggle="1"]'), function (cov) {
      cov.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (YM()) {
          YM().togglePlayPause();
          var st = YM().getState();
          showYmInlineToast(st && st.isPlaying ? '▶ Play' : '❚❚ Pause');
        }
      });
    });

    function handleCycleRepeat(ev) {
      if (ev) ev.stopPropagation();
      if (!YM()) return;
      var nextRep = YM().cycleRepeatMode();
      showYmInlineToast(getRepeatLabel(nextRep));
    }

    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-repeat"], [data-bp="ym-repeat-pill"]'), function (btn) {
      btn.addEventListener('click', handleCycleRepeat);
    });

    // the speaker button opens a slider popover (no more fixed 0 / 33 / 66 / 100 steps)
    var volPop = el('[data-bp="ym-volpop"]');
    var volPopTimer = null;
    function closeVolPop() { clearTimeout(volPopTimer); if (volPop) volPop.classList.remove('bp-open'); }
    function bumpVolPop() { clearTimeout(volPopTimer); volPopTimer = setTimeout(closeVolPop, 3200); }
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-vol-btn"]'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (!YM() || !volPop) return;
        if (volPop.classList.contains('bp-open')) { closeVolPop(); return; }
        var viewEl = el('[data-bp="view-ymusic"]');
        var vr = viewEl.getBoundingClientRect(), br = btn.getBoundingClientRect();
        var ratio = vr.width / (viewEl.offsetWidth || 1) || 1;
        var popH = 54;
        var top = (br.top - vr.top) / ratio - popH - 12;
        volPop.style.top = Math.max(64, top).toFixed(0) + 'px';
        volPop.classList.add('bp-open');
        bumpVolPop();
      });
    });
    var ymViewForPop = el('[data-bp="view-ymusic"]');
    if (ymViewForPop) ymViewForPop.addEventListener('click', function (ev) {
      if (volPop && volPop.classList.contains('bp-open') && !ev.target.closest('[data-bp="ym-volpop"]')) closeVolPop();
    });
    if (volPop) {
      volPop.addEventListener('input', bumpVolPop);
      volPop.addEventListener('click', function (ev) { ev.stopPropagation(); bumpVolPop(); });
    }

    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-mute-mini"]'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (!YM()) return;
        var muted = YM().toggleMute();
        var st = YM().getState();
        showYmInlineToast(muted ? t('ymMutedToast') : (t('ymVolumeToast') + ': ' + Math.round(st.volume * 100) + '%'));
      });
    });

    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-vol-slider"]'), function (slider) {
      slider.addEventListener('input', function (ev) {
        if (!YM()) return;
        var val = parseInt(ev.target.value, 10);
        ev.target.style.setProperty('--fill', ev.target.value + '%');
        if (!isNaN(val)) {
          YM().setVolume(val / 100);
        }
      });
    });

    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-share"]'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (!YM()) return;
        var st = YM().getState();
        if (st.currentTrack) {
          copyText(st.currentTrack.artist + ' — ' + st.currentTrack.title);
          showYmInlineToast(t('ymSharedToast'));
        }
      });
    });

    // Settings gear button (⚙) in top-right of all 4 themes
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="mp-open-settings"]'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        openYmSettingsMenu();
      });
    });

    var closeSettingsBtn = el('[data-bp="ym-settings-close"]');
    if (closeSettingsBtn) {
      closeSettingsBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        closeYmSettingsMenu();
      });
    }
    var settingsMenuEl = el('[data-bp="ym-settings-menu"]');
    if (settingsMenuEl) {
      settingsMenuEl.addEventListener('click', function (ev) {
        if (ev.target === settingsMenuEl) closeYmSettingsMenu();
      });
    }

    // Platform selector triggers
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="mp-open-selector"]'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        closeYmTutorial(false);
        openPlatformSelector(true);
      });
    });

    var selCancelBtn = el('[data-bp="mp-sel-cancel"]');
    if (selCancelBtn) {
      selCancelBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        closePlatformSelector();
      });
    }

    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="mp-pick"]'), function (card) {
      card.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var picked = card.getAttribute('data-platform-pick');
        setMusicPlatform(picked, true);
      });
    });

    // 5-Step Wizard controls
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-open-tutorial"]'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        openYmTutorial(true, 1);
      });
    });

    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-step-btn"]'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var s = parseInt(btn.getAttribute('data-step'), 10);
        if (!isNaN(s)) setYmTutStep(s);
      });
    });

    var stepPrevBtn = el('[data-bp="ym-step-prev"]');
    var stepNextBtn = el('[data-bp="ym-step-next"]');
    if (stepPrevBtn) {
      stepPrevBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        setYmTutStep(currentTutStep - 1);
      });
    }
    if (stepNextBtn) {
      stepNextBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        setYmTutStep(currentTutStep + 1);
      });
    }

    var checkConnBtn = el('[data-bp="ym-check-conn"]');
    if (checkConnBtn) {
      checkConnBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (window.BeamPhone.bridge && window.BeamPhone.bridge.requestYandexState) {
          window.BeamPhone.bridge.requestYandexState();
        }
        showYmToast(ymBridgeOk ? t('tutCheckOkToast') : t('tutCheckWaitToast'));
      });
    }

    var primaryBtn = el('[data-bp="ym-tut-primary"]');
    if (primaryBtn) {
      primaryBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (currentTutStep === 1) { setYmTutStep(2); return; }
        if (currentTutStep === 2) {
          if (ymBridgeOk) setYmTutStep(3);
          else if (window.BeamPhone.bridge && window.BeamPhone.bridge.requestYandexState) window.BeamPhone.bridge.requestYandexState();
          return;
        }
        closeYmTutorial(true);
      });
    }

    var closeTutBtn = el('[data-bp="ym-tut-close"]');
    if (closeTutBtn) closeTutBtn.addEventListener('click', function () { ymGuideSkipped = true; });
    var doneTutBtn = el('[data-bp="ym-tut-done"]');
    if (closeTutBtn) {
      closeTutBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        closeYmTutorial(true);
      });
    }
    if (doneTutBtn) {
      doneTutBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        closeYmTutorial(true);
      });
    }

    var bridgePathEl = el('[data-bp="ym-bridge-path"]');
    if (bridgePathEl) {
      bridgePathEl.addEventListener('click', function () {
        if (bridgePathEl.textContent) {
          copyText(bridgePathEl.textContent);
          showYmToast(t('ymBridgeFolderHint'));
        }
      });
    }

    var openFolderBtn = el('[data-bp="ym-open-folder"]');
    if (openFolderBtn) {
      openFolderBtn.addEventListener('click', function () {
        var pathEl = el('[data-bp="ym-bridge-path"]');
        if (pathEl && pathEl.textContent) copyText(pathEl.textContent);
        showYmToast(t('ymBridgeFolderHint'));
        if (window.BeamPhone.bridge && window.BeamPhone.bridge.openYandexBridgeFolder) {
          window.BeamPhone.bridge.openYandexBridgeFolder();
        }
      });
    }

    // Standard progress bars across Yandex, Spotify, VK
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="ym-progress-hit"]'), function (hitEl) {
      var trackEl = hitEl.querySelector('[data-bp="ym-progress-track"]');
      if (!trackEl) return;
      hitEl.addEventListener('mousedown', function (ev) {
        if (ev.button !== 0) return;
        ev.preventDefault();
        ev.stopPropagation();
        hitEl.classList.add('bp-scrubbing');
        function seek(e) {
          var r = trackEl.getBoundingClientRect();
          if (!r.width || !YM()) return;
          YM().seekToFraction(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
        }
        function up() {
          hitEl.classList.remove('bp-scrubbing');
          document.removeEventListener('mousemove', seek);
          document.removeEventListener('mouseup', up);
        }
        seek(ev);
        document.addEventListener('mousemove', seek);
        document.addEventListener('mouseup', up);
      });
    });

    // Interactive SoundCloud waveform scrubbing
    var scWave = el('[data-bp="sc-waveform"]');
    if (scWave) {
      scWave.addEventListener('mousedown', function (ev) {
        if (ev.button !== 0) return;
        ev.preventDefault();
        ev.stopPropagation();
        function seekWave(e) {
          var r = scWave.getBoundingClientRect();
          if (!r.width || !YM()) return;
          YM().seekToFraction(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
        }
        function upWave() {
          document.removeEventListener('mousemove', seekWave);
          document.removeEventListener('mouseup', upWave);
        }
        seekWave(ev);
        document.addEventListener('mousemove', seekWave);
        document.addEventListener('mouseup', upWave);
      });
    }

    applyMusicPlatformBrand(currentMusicPlatform);
  }

  // ------------------------------------------------------------------
  // Now-playing widget (home screen + lock screen), iOS lock-screen style
  // ------------------------------------------------------------------
  var W_ICON_PLAY = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z"/></svg>';
  var W_ICON_PAUSE = '<svg viewBox="0 0 24 24"><rect x="5.5" y="4.5" width="4.6" height="15" rx="1.4" fill="currentColor"/><rect x="13.9" y="4.5" width="4.6" height="15" rx="1.4" fill="currentColor"/></svg>';
  var W_ICON_PREV = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M11.2 6.6v10.8a.8.8 0 0 1-1.25.66L2.9 12.66a.8.8 0 0 1 0-1.32l7.05-5.4a.8.8 0 0 1 1.25.66zM21 6.6v10.8a.8.8 0 0 1-1.25.66l-7.05-5.4a.8.8 0 0 1 0-1.32l7.05-5.4A.8.8 0 0 1 21 6.6z"/></svg>';
  var W_ICON_NEXT = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12.8 6.6v10.8a.8.8 0 0 0 1.25.66l7.05-5.4a.8.8 0 0 0 0-1.32l-7.05-5.4a.8.8 0 0 0-1.25.66zM3 6.6v10.8a.8.8 0 0 0 1.25.66l7.05-5.4a.8.8 0 0 0 0-1.32l-7.05-5.4A.8.8 0 0 0 3 6.6z"/></svg>';

  function widgetMarkup(prefix) {
    return '' +
      '<div class="bp-mini-top">' +
      '  <img class="bp-mini-cover" data-bp="' + prefix + '-cover" src="" alt="" />' +
      '  <div class="bp-mini-meta">' +
      '    <div class="bp-mini-title" data-bp="' + prefix + '-title">—</div>' +
      '    <div class="bp-mini-artist" data-bp="' + prefix + '-artist">—</div>' +
      '  </div>' +
      '  <div class="bp-eq"><i></i><i></i><i></i><i></i></div>' +
      '</div>' +
      '<div class="bp-mini-progress-hit"><div class="bp-mini-progress-track"><div class="bp-mini-progress-fill" data-bp="' + prefix + '-progress-fill"></div></div></div>' +
      '<div class="bp-mini-times"><span data-bp="' + prefix + '-time-current">0:00</span><span data-bp="' + prefix + '-time-remaining">-0:00</span></div>' +
      '<div class="bp-mini-controls">' +
      '  <button class="bp-mini-ctrl" data-bp="' + prefix + '-prev">' + W_ICON_PREV + '</button>' +
      '  <button class="bp-mini-ctrl bp-mini-ctrl-play" data-bp="' + prefix + '-toggle">' + W_ICON_PLAY + '</button>' +
      '  <button class="bp-mini-ctrl" data-bp="' + prefix + '-next">' + W_ICON_NEXT + '</button>' +
      '</div>';
  }

  function renderWidget(prefix, state) {
    var box = el('[data-bp="' + (prefix === 'mini' ? 'mini-player' : 'lock-music') + '"]');
    if (!box) return;
    var hasTrack = !!state.currentTrack;
    box.style.display = hasTrack ? 'flex' : 'none';
    box.classList.toggle('bp-playing', hasTrack && !!state.isPlaying);
    if (!hasTrack) return;
    var cover = el('[data-bp="' + prefix + '-cover"]');
    var coverUrl = state.currentTrack.coverUrl || DEFAULT_COVER_SVG;
    if (cover && cover.getAttribute('data-src') !== coverUrl) { cover.src = coverUrl; cover.setAttribute('data-src', coverUrl); }
    el('[data-bp="' + prefix + '-title"]').textContent = state.currentTrack.title;
    el('[data-bp="' + prefix + '-artist"]').textContent = state.currentTrack.artist;
    var btn = el('[data-bp="' + prefix + '-toggle"]');
    var playingNow = state.isPlaying ? '1' : '0';
    if (btn && btn.getAttribute('data-playing') !== playingNow) {
      btn.innerHTML = state.isPlaying ? W_ICON_PAUSE : W_ICON_PLAY;
      btn.setAttribute('data-playing', playingNow);
    }
    var fraction = state.duration > 0 ? (state.currentTime / state.duration) : 0;
    var fill = el('[data-bp="' + prefix + '-progress-fill"]');
    if (fill) fill.style.transform = 'scaleX(' + Math.min(1, Math.max(0, fraction)) + ')';
    var cur = el('[data-bp="' + prefix + '-time-current"]');
    if (cur) cur.textContent = formatTime(state.currentTime);
    var rem = el('[data-bp="' + prefix + '-time-remaining"]');
    if (rem) rem.textContent = '-' + formatTime(Math.max(0, state.duration - state.currentTime));
  }

  function wireWidget(prefix) {
    var A = function () { return activeControls(); };
    el('[data-bp="' + prefix + '-prev"]').addEventListener('click', function (ev) { ev.stopPropagation(); A().previous(); });
    el('[data-bp="' + prefix + '-toggle"]').addEventListener('click', function (ev) { ev.stopPropagation(); A().togglePlayPause(); });
    el('[data-bp="' + prefix + '-next"]').addEventListener('click', function (ev) { ev.stopPropagation(); A().next(); });

    // scrub: click or drag on the progress bar
    var fill = el('[data-bp="' + prefix + '-progress-fill"]');
    var hit = fill && fill.parentNode && fill.parentNode.parentNode;
    if (hit) {
      hit.addEventListener('mousedown', function (ev) {
        if (ev.button !== 0) return;
        ev.preventDefault();
        ev.stopPropagation();
        var track = fill.parentNode;
        hit.classList.add('bp-scrubbing');
        function seek(e) {
          var r = track.getBoundingClientRect();
          if (!r.width) return;
          A().seekToFraction(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
        }
        function up() {
          window.BeamPhone.scrubEndedAt = Date.now();
          hit.classList.remove('bp-scrubbing');
          document.removeEventListener('mousemove', seek);
          document.removeEventListener('mouseup', up);
        }
        seek(ev);
        document.addEventListener('mousemove', seek);
        document.addEventListener('mouseup', up);
      });
      hit.addEventListener('click', function (ev) { ev.stopPropagation(); });
    }
  }

  // ------------------------------------------------------------------
  // Calculator -- real, classic single-pending-operation logic
  // ------------------------------------------------------------------

  var calc = { display: '0', pending: null, operand: null, justEvaluated: false, awaitingOperand: false };

  function calcRender() {
    var d = el('[data-bp="calc-display"]');
    if (d) {
      d.textContent = calc.display;
      var n = String(calc.display).length;
      d.style.fontSize = (n > 11 ? 34 : n > 8 ? 44 : n > 6 ? 56 : 68) + 'px';
    }
  }

  function calcApplyOp(a, op, b) {
    switch (op) {
      case '+': return a + b;
      case '−': return a - b;
      case '×': return a * b;
      case '÷': return b === 0 ? NaN : a / b;
      default: return b;
    }
  }

  function calcFormat(n) {
    if (isNaN(n)) return t('calcError');
    if (!isFinite(n)) return t('calcError');
    var s = String(Math.round(n * 1e10) / 1e10);
    if (s.length > 12) s = n.toPrecision(10).replace(/\.?0+$/, '');
    return s;
  }

  function calcPressKey(key) {
    if (key === 'AC') {
      calc = { display: '0', pending: null, operand: null, justEvaluated: false, awaitingOperand: false };
    } else if (key === '±') {
      calc.display = String(parseFloat(calc.display) * -1);
    } else if (key === '%') {
      calc.display = calcFormat(parseFloat(calc.display) / 100);
    } else if (key === '.') {
      if (calc.awaitingOperand || calc.justEvaluated) {
        calc.display = '0.'; calc.justEvaluated = false; calc.awaitingOperand = false;
      } else if (calc.display.indexOf('.') === -1) {
        calc.display += '.';
      }
    } else if (/[0-9]/.test(key)) {
      if (calc.display === '0' || calc.justEvaluated || calc.awaitingOperand) {
        calc.display = key;
        calc.justEvaluated = false;
        calc.awaitingOperand = false;
      } else {
        calc.display += key;
      }
    } else if (['+', '−', '×', '÷'].indexOf(key) !== -1) {
      if (calc.operand !== null && calc.pending && !calc.awaitingOperand) {
        calc.operand = calcApplyOp(calc.operand, calc.pending, parseFloat(calc.display));
        calc.display = calcFormat(calc.operand);
      } else if (calc.operand === null) {
        calc.operand = parseFloat(calc.display);
      }
      calc.pending = key;
      calc.justEvaluated = false;
      calc.awaitingOperand = true;
    } else if (key === '=') {
      if (calc.pending && calc.operand !== null) {
        var result = calcApplyOp(calc.operand, calc.pending, parseFloat(calc.display));
        calc.display = calcFormat(result);
        calc.operand = result;
        calc.pending = null;
        calc.justEvaluated = true;
        calc.awaitingOperand = false;
      }
    }
    calcRender();
  }

  function wireCalculator() {
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="calc-key"]'), function (btn) {
      btn.addEventListener('click', function () { calcPressKey(btn.getAttribute('data-key')); });
    });
  }

  // ------------------------------------------------------------------
  // Clock app: real-life time + in-game time-of-day, plus a real
  // stopwatch and countdown timer (timestamp-based, so accurate even
  // when the panel isn't visible / updating).
  // ------------------------------------------------------------------

  var clockAppTickHandle = null;
  var stopwatch = { running: false, startedAt: 0, accumulatedMs: 0 };
  var timer = { running: false, endsAt: 0, remainingMs: 0, totalMs: 0 };

  function startClockAppTicker() {
    if (clockAppTickHandle) return;
    clockAppTick();
    clockAppTickHandle = setInterval(clockAppTick, 100);
  }
  function stopClockAppTicker() {
    if (clockAppTickHandle) { clearInterval(clockAppTickHandle); clockAppTickHandle = null; }
  }

  // write to the DOM only when the text really changed: the ticker runs 10x a second, but most of its
  // fields change once a second (or never), and every textContent write forces a layout
  function setText(node, txt) {
    if (node && node.textContent !== txt) node.textContent = txt;
  }

  function clockAppTick() {
    var now = new Date();
    var realTimeEl = el('[data-bp="real-time"]');
    if (realTimeEl) setText(realTimeEl, pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds()));
    var realDateEl = el('[data-bp="real-date"]');
    if (realDateEl) setText(realDateEl, now.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' }));

    if (stopwatch.running) {
      var elapsedMs = stopwatch.accumulatedMs + (Date.now() - stopwatch.startedAt);
      renderStopwatch(elapsedMs);
    }
    if (timer.running) {
      var remaining = Math.max(0, timer.endsAt - Date.now());
      renderTimer(remaining);
      if (remaining <= 0) { timer.running = false; setTimerButtonLabel(); }
    }
  }

  function renderStopwatch(ms) {
    var el2 = el('[data-bp="stopwatch-value"]');
    if (!el2) return;
    var totalTenths = Math.floor(ms / 100);
    var tenths = totalTenths % 10;
    var totalSeconds = Math.floor(ms / 1000);
    var s = totalSeconds % 60;
    var m = Math.floor(totalSeconds / 60);
    setText(el2, pad2(m) + ':' + pad2(s) + '.' + tenths);
  }

  function renderTimer(ms) {
    var el2 = el('[data-bp="timer-value"]');
    if (!el2) return;
    var totalSeconds = Math.ceil(ms / 1000);
    var s = totalSeconds % 60;
    var m = Math.floor(totalSeconds / 60);
    setText(el2, pad2(m) + ':' + pad2(s));
  }

  function setTimerButtonLabel() {
    var btn = el('[data-bp="timer-toggle"]');
    if (btn) btn.textContent = timer.running ? t('btnPause') : t('btnStart');
  }

  function wireClockApp() {
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="clock-tab"]'), function (tab) {
      tab.addEventListener('click', function () {
        Array.prototype.forEach.call(root.querySelectorAll('[data-bp="clock-tab"]'), function (t) {
          t.classList.toggle('bp-clock-tab-active', t === tab);
        });
        var target = tab.getAttribute('data-tab');
        ['world', 'stopwatch', 'timer'].forEach(function (name) {
          var panel = el('[data-bp="clock-panel-' + name + '"]');
          if (panel) panel.classList.toggle('bp-clock-panel-active', name === target);
        });
      });
    });

    el('[data-bp="stopwatch-toggle"]').addEventListener('click', function (ev) {
      if (stopwatch.running) {
        stopwatch.accumulatedMs += Date.now() - stopwatch.startedAt;
        stopwatch.running = false;
        ev.target.textContent = t('btnStart');
      } else {
        stopwatch.startedAt = Date.now();
        stopwatch.running = true;
        ev.target.textContent = t('btnPause');
      }
    });
    el('[data-bp="stopwatch-reset"]').addEventListener('click', function () {
      stopwatch = { running: false, startedAt: 0, accumulatedMs: 0 };
      renderStopwatch(0);
      el('[data-bp="stopwatch-toggle"]').textContent = t('btnStart');
    });

    el('[data-bp="timer-add1"]').addEventListener('click', function () { timerAddMinutes(1); });
    el('[data-bp="timer-add5"]').addEventListener('click', function () { timerAddMinutes(5); });
    el('[data-bp="timer-toggle"]').addEventListener('click', function () {
      if (timer.totalMs <= 0) return;
      if (timer.running) {
        timer.remainingMs = Math.max(0, timer.endsAt - Date.now());
        timer.running = false;
      } else {
        timer.endsAt = Date.now() + (timer.remainingMs || timer.totalMs);
        timer.running = true;
      }
      setTimerButtonLabel();
    });
    el('[data-bp="timer-reset"]').addEventListener('click', function () {
      timer = { running: false, endsAt: 0, remainingMs: 0, totalMs: 0 };
      renderTimer(0);
      setTimerButtonLabel();
    });
  }

  function timerAddMinutes(mins) {
    timer.totalMs += mins * 60000;
    timer.remainingMs = timer.running ? Math.max(0, timer.endsAt - Date.now()) + mins * 60000 : timer.totalMs;
    if (timer.running) timer.endsAt += mins * 60000;
    renderTimer(timer.remainingMs);
  }

  // ------------------------------------------------------------------
  // Settings: wallpaper picker, theme toggle, about
  // ------------------------------------------------------------------

  // the glass clock samples the wallpaper, so it repaints whenever the wallpaper changes
  var clockRefreshTimer = 0;
  function refreshClockGlass() {
    clearTimeout(clockRefreshTimer);
    clockRefreshTimer = setTimeout(function () {
      if (window.BeamPhone.lockClock) window.BeamPhone.lockClock.refresh();
    }, 80);
  }

  function applyWallpaper(key) {
    var phoneEl = el('[data-bp="phone"]');
    if (phoneEl) phoneEl.setAttribute('data-wallpaper', key);
    applyTone();
    refreshClockGlass();
    if (root) {
      Array.prototype.forEach.call(root.querySelectorAll('[data-bp="wallpaper"]'), function (b) {
        b.classList.toggle('bp-swatch-active', b.getAttribute('data-wp') === key);
      });
    }
  }

  function onPrefs(data) {
    if (data && data.wallpaper) applyWallpaper(data.wallpaper);
    if (data && typeof data.spatial === 'boolean') {
      var sbtn = el('[data-bp="spatial-toggle"]');
      if (sbtn) sbtn.setAttribute('data-on', data.spatial ? '1' : '0');
      if (window.BeamPhone.spatial) window.BeamPhone.spatial.setEnabled(data.spatial);
    }
    if (data && typeof data.crashDetect === 'boolean') {
      crashEnabled = data.crashDetect;
      var cbtn = el('[data-bp="crash-toggle"]');
      if (cbtn) cbtn.setAttribute('data-on', data.crashDetect ? '1' : '0');
      if (window.BeamPhone.bridge && window.BeamPhone.bridge.setCrashDetect) window.BeamPhone.bridge.setCrashDetect(data.crashDetect);
    }
    if (data && (data.mapStyle === 'dark' || data.mapStyle === 'light')) { mapThemeChoice = data.mapStyle; mapApplyTheme(); }
    // Default is always English; only a language the user picked themselves
    // (saved in prefs) overrides it.
    if (data && typeof data.musicOnboarded === 'boolean') {
      musicOnboarded = data.musicOnboarded;
      try { localStorage.setItem('bp_music_onboarded', musicOnboarded ? '1' : '0'); } catch (e) {}
    }
    if (data && typeof data.musicPlatform === 'string') {
      if (VALID_PLATFORMS.indexOf(data.musicPlatform) !== -1) {
        currentMusicPlatform = data.musicPlatform;
        try { localStorage.setItem('bp_music_platform', currentMusicPlatform); } catch (e) {}
      }
      applyMusicPlatformBrand(currentMusicPlatform);
    }
    if (data && data.language) {
      setLanguage(data.language, false);
    }
  }

  function wireSettings() {
    Array.prototype.forEach.call(root.querySelectorAll('[data-bp="wallpaper"]'), function (btn) {
      btn.addEventListener('click', function () {
        var wp = btn.getAttribute('data-wp');
        applyWallpaper(wp);
        if (window.BeamPhone.bridge) window.BeamPhone.bridge.saveWallpaper(wp);
      });
    });

    el('[data-bp="spatial-toggle"]').addEventListener('click', function (ev) {
      var nowOn = ev.currentTarget.getAttribute('data-on') !== '1';
      ev.currentTarget.setAttribute('data-on', nowOn ? '1' : '0');
      if (window.BeamPhone.spatial) window.BeamPhone.spatial.setEnabled(nowOn);
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.savePref('spatial', nowOn);
    });

    el('[data-bp="theme-toggle"]').addEventListener('click', function (ev) {
      var phoneEl = el('[data-bp="phone"]');
      var isOn = ev.currentTarget.getAttribute('data-on') === '1';
      var nowOn = !isOn;
      ev.currentTarget.setAttribute('data-on', nowOn ? '1' : '0');
      if (phoneEl) phoneEl.classList.toggle('bp-theme-light', !nowOn);
    });

    var langSheet = el('[data-bp="lang-sheet"]');
    el('[data-bp="lang-open"]').addEventListener('click', function (ev) {
      ev.stopPropagation();
      updateLangSelection();
      langSheet.classList.add('bp-open');
    });
    langSheet.addEventListener('click', function (ev) {
      if (ev.target === langSheet) langSheet.classList.remove('bp-open');
    });
    Array.prototype.forEach.call(root.querySelectorAll('.bp-lang-option'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        setLanguage(btn.getAttribute('data-lang'), true);
        langSheet.classList.remove('bp-open');
      });
    });
  }

  // ------------------------------------------------------------------
  // Maps: real vehicle telemetry (position/speed/heading/level)
  // ------------------------------------------------------------------


  // ------------------------------------------------------------------
  // Weather & time: real game time-of-day and weather via the game's own
  // environment API (Lua side). Sliders only ever show what the game reports.
  // ------------------------------------------------------------------

  var wBusy = {};            // slider keys the user is dragging right now
  var wSendTimers = {};

  function fmtHour(minutes) {
    var m = Math.round(minutes) % 1440;
    return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
  }

  function wSend(kind, key, value) {
    var b = window.BeamPhone.bridge;
    if (!b) return;
    clearTimeout(wSendTimers[key]);
    wSendTimers[key] = setTimeout(function () {
      if (kind === 'hour') b.setHour(value / 60);
      else b.setWeather(key, value);
    }, 90);
  }

  // Colour the filled part of a slider (CSS reads --p).
  function wFill(inp) {
    if (!inp) return;
    var mn = +inp.min, mx = +inp.max;
    inp.style.setProperty('--p', (((+inp.value - mn) / (mx - mn)) * 100).toFixed(1) + '%');
  }

  // Hero card: sky colour, sun/moon position, clouds, rain and fog all follow
  // the real slider values (which follow the game).
  var SKY_KEYS = [['night', 0], ['dawn', 6.5], ['day', 12], ['dusk', 18.5], ['night', 24]];
  function updateWeatherHero() {
    var hourInp = el('[data-bp="w-hour"]');
    if (!hourInp) return;
    var h = (+hourInp.value) / 60;
    var weights = { night: 0, dawn: 0, day: 0, dusk: 0 };
    for (var i = 0; i < SKY_KEYS.length - 1; i++) {
      var a0 = SKY_KEYS[i], b0 = SKY_KEYS[i + 1];
      if (h >= a0[1] && h <= b0[1]) {
        var f = (h - a0[1]) / (b0[1] - a0[1]);
        weights[a0[0]] += 1 - f;
        weights[b0[0]] += f;
        break;
      }
    }
    Object.keys(weights).forEach(function (k) {
      var node = el('[data-bp="w-sky-' + k + '"]');
      if (node) node.style.opacity = String(Math.min(1, weights[k]));
    });
    var clouds = +(el('[data-bp="w-clouds"]') || {}).value || 0;
    var fog = +(el('[data-bp="w-fog"]') || {}).value || 0;
    var rain = +(el('[data-bp="w-rain"]') || {}).value || 0;
    var cl = el('[data-bp="w-cloudlayer"]'); if (cl) cl.style.opacity = String(Math.min(1, 0.12 + clouds / 2.4));
    var gr = el('[data-bp="w-grey"]'); if (gr) gr.style.opacity = String(Math.min(0.7, clouds / 3 * 0.55 + rain / 100 * 0.25));
    var rl = el('[data-bp="w-rainlayer"]'); if (rl) rl.style.opacity = String(Math.min(1, rain / 100 * 1.4));
    var fl = el('[data-bp="w-foglayer"]'); if (fl) fl.style.opacity = String(Math.min(0.85, fog / 60 * 1.1));
    // sun by day, moon by night, riding an arc across the card
    var orb = el('[data-bp="w-orb"]');
    if (orb) {
      var day = h >= 6 && h < 18;
      var x = day ? (h - 6) / 12 : (((h + 6) % 24) / 12);
      var y = 1 - Math.sin(Math.PI * Math.min(1, Math.max(0, x)));
      orb.classList.toggle('bp-w-moon', !day);
      orb.style.left = 'calc(' + (x * 100).toFixed(1) + '% - 22px)';
      orb.style.transform = 'translate3d(0,' + (y * 64).toFixed(1) + 'px,0)';
      orb.style.opacity = String(1 - Math.min(0.8, clouds / 3 * 0.7 + rain / 100 * 0.3));
    }
    var cond = el('[data-bp="w-cond"]');
    if (cond) {
      var key = rain > 20 ? 'wRain' : fog > 15 ? 'wFog' : clouds > 1.4 ? 'wCloudy' : 'wClear';
      var txt = t(key);
      if (cond.textContent !== txt) cond.textContent = txt;
    }
  }

  function wShowValue(key, v) {
    var out = el('[data-bp="w-' + key + '-val"]');
    if (!out) return;
    if (key === 'clouds' || key === 'wind') out.textContent = Number(v).toFixed(1);
    else if (key === 'rain') out.textContent = Math.round(v) + '%';
    else out.textContent = String(Math.round(v));
  }

  function wireWeather() {
    var hour = el('[data-bp="w-hour"]');
    hour.addEventListener('input', function () {
      wBusy.hour = Date.now();
      el('[data-bp="w-time-val"]').textContent = fmtHour(+hour.value);
      wFill(hour);
      updateWeatherHero();
      wSend('hour', 'hour', +hour.value);
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-wkey]'), function (inp) {
      var key = inp.getAttribute('data-wkey');
      inp.addEventListener('input', function () {
        wBusy[key] = Date.now();
        wShowValue(key, +inp.value);
        wFill(inp);
        updateWeatherHero();
        // rain slider is a percentage; Lua expects drops (0-5000)
        wSend('weather', key, key === 'rain' ? Math.round(+inp.value * 50) : +inp.value);
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-flow]'), function (btn) {
      btn.addEventListener('click', function () {
        var f = +btn.getAttribute('data-flow');
        if (window.BeamPhone.bridge) window.BeamPhone.bridge.setTimeFlow(f);
        Array.prototype.forEach.call(root.querySelectorAll('[data-flow]'), function (o) {
          o.classList.toggle('bp-w-seg-on', o === btn);
        });
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-wpreset]'), function (btn) {
      btn.addEventListener('click', function () {
        if (window.BeamPhone.bridge) window.BeamPhone.bridge.setWeatherPreset(btn.getAttribute('data-wpreset'));
        // Lua answers with the real resulting state; refresh shortly after.
        setTimeout(function () { if (window.BeamPhone.bridge) window.BeamPhone.bridge.requestEnv(); }, 350);
      });
    });
  }

  function onEnv(data) {
    forEachApp('onEnv', data);
    if (!root) return;
    var note = el('[data-bp="w-note"]');
    if (!data || !data.ok) {
      if (note) note.textContent = t('clockUnavailable');
      return;
    }
    if (note) note.textContent = '';
    function idle(key) { return !wBusy[key] || (Date.now() - wBusy[key]) > 1500; }
    if (typeof data.time === 'number' && idle('hour')) {
      var minutes = (((data.time * 24) + 12) % 24) * 60;
      el('[data-bp="w-hour"]').value = String(Math.round(minutes / 5) * 5 % 1440);
      el('[data-bp="w-time-val"]').textContent = fmtHour(minutes);
      wFill(el('[data-bp="w-hour"]'));
    }
    var map = { clouds: data.cloudCover, fog: data.fogDensity, wind: data.windSpeed,
                rain: typeof data.rain === 'number' ? data.rain / 50 : undefined };
    Object.keys(map).forEach(function (key) {
      var v = map[key];
      var inp = el('[data-bp="w-' + key + '"]');
      if (inp && typeof v === 'number' && idle(key)) {
        inp.value = String(v);
        wShowValue(key, v);
        wFill(inp);
      }
    });
    updateWeatherHero();
    var flow = typeof data.flowSpeed === 'number' ? data.flowSpeed : 0;
    Array.prototype.forEach.call(root.querySelectorAll('[data-flow]'), function (o) {
      o.classList.toggle('bp-w-seg-on', +o.getAttribute('data-flow') === flow);
    });
  }

  var carToastTimer = null;
  function onActionResult(data) {
    if (!data || data.action !== 'trunk' || data.ok) return;
    try {
      var found = [];
      var src = data.names || {};
      Object.keys(src).forEach(function (k) { found.push(src[k]); });
      console.log('[BeamPhone] trunk: no matching controller. This car declares: ' + (found.join(', ') || '(none)'));
    } catch (e) {}
    var toast = el('[data-bp="car-toast"]');
    if (!toast) return;
    toast.textContent = t('carTrunkNone');
    toast.classList.add('bp-show');
    clearTimeout(carToastTimer);
    carToastTimer = setTimeout(function () { toast.classList.remove('bp-show'); }, 3000);
  }


  // ------------------------------------------------------------------
  // Maps: an Apple-Maps-style app. The map itself is drawn by js/navMap.js
  // (crisp vectors from the level's road graph, turning with the game
  // camera). This section feeds it and drives the glass controls, the
  // speed-limit sign and the route card.
  // ------------------------------------------------------------------
  var mapLive = { veh: false, x: 0, y: 0, hx: 0, hy: 1, spd: 0 };
  var mapRoadsState = 'idle';        // idle | loading | ok | fail
  var mapRoadsTimer = null;
  var mapTickTimer = null;
  var mapDrag = null;
  var mapDocWired = false;
  var mapThemeChoice = null;         // null = follow the phone's theme | 'dark' | 'light'
  var mapSpeedAvg = 11;              // smoothed m/s, for a believable ETA
  var mapToastTimer = null;
  var mapWired = false;
  var mapLimitKmh = null;

  function clampNum(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function toPlainArray(x) {
    if (!x) return [];
    if (Array.isArray(x)) return x;
    var a = [];
    Object.keys(x).forEach(function (k) { a.push(x[k]); });
    return a;
  }

  function mapEffectiveTheme() {
    if (mapThemeChoice) return mapThemeChoice;
    var phone = el('[data-bp="phone"]');
    return phone && phone.classList.contains('bp-theme-light') ? 'light' : 'dark';
  }

  function mapApplyTheme() {
    var theme = mapEffectiveTheme();
    var wrap = el('[data-bp="map-wrap"]');
    if (wrap) wrap.setAttribute('data-mt', theme);
    var ph = el('[data-bp="phone"]');
    if (ph) { if (currentView === 'maps' && theme === 'light') ph.setAttribute('data-maptone', 'light'); else ph.removeAttribute('data-maptone'); }
    if (window.BeamPhone.navMap) window.BeamPhone.navMap.setTheme(theme);
  }

  function mapToast(text) {
    var m = el('[data-bp="map-msg"]');
    if (!m) return;
    m.textContent = text;
    m.classList.add('bp-show');
    clearTimeout(mapToastTimer);
    mapToastTimer = setTimeout(function () { mapToastTimer = null; mapRefreshMessage(); }, 1600);
  }

  function mapRefreshMessage() {
    var m = el('[data-bp="map-msg"]');
    if (!m) return;
    var text = '';
    if (!mapLive.veh) text = t('mapsNoCar');
    else if (mapRoadsState === 'loading' || mapRoadsState === 'idle') text = t('mapsLoading');
    else if (mapRoadsState === 'fail') text = t('mapsUnavailable');
    m.textContent = text;
    m.classList.toggle('bp-show', !!text);
  }

  function onNaviData(d) {
    clearTimeout(mapRoadsTimer);
    if (!d || !d.nodes) return;
    window.BeamPhone.navMap.setRoads(d.nodes);
    mapRoadsState = 'ok';
    mapRefreshMessage();
  }

  function requestRoads() {
    if (!window.BeamPhone.bridge || mapRoadsState === 'ok' || mapRoadsState === 'loading') return;
    mapRoadsState = 'loading';
    window.BeamPhone.bridge.requestNaviData();
    clearTimeout(mapRoadsTimer);
    mapRoadsTimer = setTimeout(function () {
      if (mapRoadsState === 'loading') { mapRoadsState = 'fail'; mapRefreshMessage(); }
    }, 20000);
    mapRefreshMessage();
  }

  function onRouteData(d) {
    var pts = toPlainArray(d && d.pts);
    window.BeamPhone.navMap.setRoute(pts.length > 3 ? pts : null);
    mapUiTick();
  }

  function onMapDirty() {
    mapRoadsState = 'idle';
    window.BeamPhone.navMap.setRoads(null);
    window.BeamPhone.navMap.setRoute(null);
    if (currentView === 'maps') requestRoads();
  }

  function onPose(d) {
    if (!d) return;
    mapLive.veh = true;
    mapLive.x = d.x; mapLive.y = d.y;
    mapLive.hx = d.dx; mapLive.hy = d.dy;
    mapLive.spd = Math.sqrt(d.vx * d.vx + d.vy * d.vy);
    mapLive.stamp = Date.now();
    mapLive.poseStamp = mapLive.stamp;
    window.BeamPhone.navMap.setPose(d);
  }

  // camera forward vector from the listener stream (the map turns with the camera)
  function onCamera(d) {
    if (d && d.f && window.BeamPhone.navMap) window.BeamPhone.navMap.setCamera(d.f[0], d.f[1]);
  }

  function mapUpdateLive(data) {
    // the 30 Hz pose stream is authoritative while it is flowing
    if (Date.now() - (mapLive.poseStamp || 0) < 800) { mapLive.veh = true; return; }
    if (data && data.ok && data.position && typeof data.dirX === 'number') {
      var spd = (typeof data.speedKmh === 'number' ? data.speedKmh : 0) / 3.6;
      mapLive.spd = spd;
      onPoseFromTelemetry(data, spd);
    } else {
      mapLive.veh = false;
    }
  }

  function onPoseFromTelemetry(data, spd) {
    mapLive.veh = true;
    mapLive.x = data.position.x; mapLive.y = data.position.y;
    mapLive.hx = data.dirX; mapLive.hy = data.dirY;
    mapLive.stamp = Date.now();
    window.BeamPhone.navMap.setPose({ x: data.position.x, y: data.position.y, dx: data.dirX, dy: data.dirY, vx: data.dirX * spd, vy: data.dirY * spd });
  }

  function fmtDist(m) {
    return m >= 1000 ? (m / 1000).toFixed(m >= 10000 ? 0 : 1) + ' ' + t('unitKm') : (Math.round(m / 10) * 10) + ' ' + t('unitM');
  }

  // 100 ms: speed, speed-limit sign, route card, compass, scale bar
  function mapUiTick() {
    var NM = window.BeamPhone.navMap;
    if (!NM || currentView !== 'maps') return;
    if (!mapToastTimer) mapRefreshMessage();
    var kmh = Math.round(mapLive.spd * 3.6);
    var spEl = el('[data-bp="maps-speed"]');
    if (spEl) {
      spEl.textContent = mapLive.veh ? String(kmh) : '—';
      var over = typeof mapLimitKmh === 'number' && kmh > mapLimitKmh + 3;
      var box = el('[data-bp="maps-speed-box"]');
      if (box) box.classList.toggle('bp-over', over);
    }
    var sign = el('[data-bp="maps-limit-sign"]');
    if (sign) {
      var has = typeof mapLimitKmh === 'number' && mapLimitKmh > 0;
      sign.classList.toggle('bp-show', has);
      var limEl = el('[data-bp="maps-limit"]');
      if (limEl) {
        var txt = has ? String(Math.round(mapLimitKmh)) : '—';
        if (limEl.textContent !== txt) limEl.textContent = txt;
        sign.setAttribute('data-len', String(txt.length));
      }
    }
    mapSpeedAvg += (mapLive.spd - mapSpeedAvg) * 0.01;
    var info = NM.routeInfo();
    var card = el('[data-bp="map-card"]');
    var titleEl = el('[data-bp="maps-route-title"]');
    var subEl = el('[data-bp="maps-route-sub"]');
    var distEl = el('[data-bp="maps-route"]');
    if (card && titleEl && subEl && distEl) {
      if (!info) {
        card.classList.add('bp-idle');
        titleEl.textContent = t('mapsNoRoute');
        subEl.textContent = t('mapsNoRouteHint');
        distEl.textContent = '';
      } else if (info.done) {
        card.classList.remove('bp-idle');
        titleEl.textContent = t('mapsArrived');
        subEl.textContent = '';
        distEl.textContent = '';
      } else {
        card.classList.remove('bp-idle');
        titleEl.textContent = t('mapsRoute');
        var secs = info.remaining / clampNum(mapSpeedAvg, 7, 28);
        var mins = Math.max(1, Math.round(secs / 60));
        subEl.textContent = '≈ ' + mins + ' ' + t('unitMin');
        distEl.textContent = fmtDist(info.remaining);
      }
    }
    var st = NM.state();
    var needle = el('[data-bp="map-needle"]');
    if (needle) needle.style.transform = 'rotate(' + (-st.theta * 180 / Math.PI).toFixed(1) + 'deg)';
    var fol = el('[data-bp="map-follow"]');
    if (fol) fol.classList.toggle('bp-on', st.follow);
    var scale = el('[data-bp="map-scale"]');
    if (scale) {
      var si = NM.scaleInfo();
      var bar = el('[data-bp="map-scale-bar"]'), lab = el('[data-bp="map-scale-label"]');
      if (bar) bar.style.width = si.px.toFixed(0) + 'px';
      var label = si.meters >= 1000 ? (si.meters / 1000) + ' ' + t('unitKm') : si.meters + ' ' + t('unitM');
      if (lab && lab.textContent !== label) lab.textContent = label;
    }
  }

  function startMapLoop() {
    var NM = window.BeamPhone.navMap;
    var cv = el('[data-bp="map-canvas"]');
    var wrap = el('[data-bp="map-wrap"]');
    if (!NM || !cv || !wrap) return;
    NM.attach(cv, wrap, uiScale);
    mapApplyTheme();
    NM.start();
    requestRoads();
    mapRefreshMessage();
    clearInterval(mapTickTimer);
    mapTickTimer = setInterval(mapUiTick, 100);
    mapUiTick();
    if (window.BeamPhone.bridge) window.BeamPhone.bridge.startRoutePolling();
  }

  function stopMapLoop() {
    var ph = el('[data-bp="phone"]'); if (ph) ph.removeAttribute('data-maptone');
    if (window.BeamPhone.navMap) window.BeamPhone.navMap.stop();
    clearInterval(mapTickTimer); mapTickTimer = null;
    if (window.BeamPhone.bridge) window.BeamPhone.bridge.stopRoutePolling();
  }

  // A small live map for other apps (the taxi app shows one on the order screen). It borrows the renderer from the Maps app:
  // whoever opens the real Maps view takes it back, and the mini map is opened again when its screen is shown.
  window.BeamPhone.miniMap = {
    open: function (cv, host) {
      var NM = window.BeamPhone.navMap, br = window.BeamPhone.bridge;
      if (!NM || !cv || !host) return;
      if (!window.BeamPhone.miniMap._prev) window.BeamPhone.miniMap._prev = NM.state();
      NM.attach(cv, host, uiScale);
      var theme = mapEffectiveTheme(); NM.setTheme(theme);
      NM.start();
      requestRoads();
      if (br) { br.setStreamWant('pose', true, 'mini'); br.setStreamWant('listener', true, 'mini'); br.startRoutePolling(); }
    },
    close: function () {
      var NM = window.BeamPhone.navMap, br = window.BeamPhone.bridge;
      // the pins and green line of a running order stay on the map (the taxi app clears them when the order is over);
      // opening the full Maps view keeps the view the mini map had, so the order is still in sight
      var pv = window.BeamPhone.miniMap._prev; window.BeamPhone.miniMap._prev = null;
      if (currentView !== 'maps' && pv && NM) { NM.setMode(pv.mode || 'camera'); if (pv.follow) NM.recenter(); }
      if (currentView !== 'maps' && NM) NM.stop();
      if (br) {
        br.setStreamWant('pose', false, 'mini'); br.setStreamWant('listener', false, 'mini');
        if (currentView !== 'maps') br.stopRoutePolling();
      }
    }
  };

  function wireMap() {
    var NM = window.BeamPhone.navMap;
    var cv = el('[data-bp="map-canvas"]');
    if (!NM || !cv) return;
    var scaleEl = el('[data-bp="map-scale"]');
    var scaleTimer = null;
    function flashScale() {
      if (!scaleEl) return;
      scaleEl.classList.add('bp-show');
      clearTimeout(scaleTimer);
      scaleTimer = setTimeout(function () { scaleEl.classList.remove('bp-show'); }, 1500);
    }
    el('[data-bp="map-zin"]').addEventListener('click', function () { NM.zoomBy(1.5); flashScale(); });
    el('[data-bp="map-zout"]').addEventListener('click', function () { NM.zoomBy(1 / 1.5); flashScale(); });
    el('[data-bp="map-follow"]').addEventListener('click', function () { NM.recenter(); });
    el('[data-bp="map-mode"]').addEventListener('click', function () {
      NM.cycleMode();
      var m = NM.state().mode;
      mapToast(t(m === 'camera' ? 'mapsModeCamera' : (m === 'north' ? 'mapsModeNorth' : 'mapsModeCar')));
    });
    el('[data-bp="map-style"]').addEventListener('click', function () {
      mapThemeChoice = mapEffectiveTheme() === 'dark' ? 'light' : 'dark';
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.savePref('mapStyle', mapThemeChoice);
      mapApplyTheme();
    });
    cv.addEventListener('mousedown', function (ev) {
      mapDrag = { x: ev.clientX, y: ev.clientY };
      ev.preventDefault();
    });
    cv.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      NM.zoomBy(ev.deltaY < 0 ? 1.18 : 1 / 1.18);
      flashScale();
    });
    if (mapDocWired) return; // document-level listeners only once, even if the UI is rebuilt
    mapDocWired = true;
    document.addEventListener('mousemove', function (ev) {
      if (!mapDrag) return;
      var us = uiScale();
      var dx = (ev.clientX - mapDrag.x) / us, dy = (ev.clientY - mapDrag.y) / us;
      mapDrag.x = ev.clientX; mapDrag.y = ev.clientY;
      if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
      window.BeamPhone.navMap.panBy(dx, dy);
    });
    document.addEventListener('mouseup', function () { mapDrag = null; });
  }

  // ------------------------------------------------------------------
  // Safari: the author's page (name, Boosty link + QR code, news). The game
  // can't host a real browser, so the "Open" button asks the game to open the
  // link in your desktop browser (Lua side) and falls back to copying it.
  // News live in safari/news.json so they can be edited without touching code.
  // ------------------------------------------------------------------
  var safariToastTimer = null;
  var safariNewsLoaded = false;

  function safariToast(text) {
    var toast = el('[data-bp="safari-toast"]');
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('bp-show');
    clearTimeout(safariToastTimer);
    safariToastTimer = setTimeout(function () { toast.classList.remove('bp-show'); }, 4200);
  }

  function copyText(text) {
    var done = false;
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-1000px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      done = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { done = false; }
    if (!done && navigator.clipboard && navigator.clipboard.writeText) {
      try { navigator.clipboard.writeText(text); done = true; } catch (e2) {}
    }
    return done;
  }

  function pickText(v) {
    if (!v) return '';
    if (typeof v === 'string') return v;
    return v[currentLang] || v.en || v.ru || '';
  }

  function renderSafariNews(list) {
    var box = el('[data-bp="safari-news"]');
    if (!box) return;
    if (!list || !list.length) { box.innerHTML = '<div class="bp-safari-p">' + escapeHtml(t('safariNoNews')) + '</div>'; return; }
    box.innerHTML = list.slice(0, 8).map(function (n) {
      return '<div class="bp-safari-news">' +
        (n.date ? '<div class="bp-safari-date">' + escapeHtml(String(n.date)) + '</div>' : '') +
        '<div class="bp-safari-ntitle">' + escapeHtml(pickText(n.title)) + '</div>' +
        '<div class="bp-safari-p">' + escapeHtml(pickText(n.text)) + '</div></div>';
    }).join('');
  }

  var safariNewsData = null;
  function loadSafariNews() {
    if (safariNewsData) { renderSafariNews(safariNewsData); return; }
    fetch('/ui/modules/apps/BeamPhone/safari/news.json')
      .then(function (r) { if (!r.ok) throw new Error('news ' + r.status); return r.json(); })
      .then(function (data) { safariNewsData = (data && data.news) || []; renderSafariNews(safariNewsData); })
      .catch(function () { renderSafariNews([]); });
  }

  var TG_URL = 'https://t.me/beamphone';
  var tgToastTimer = null;
  function tgToast(text) {
    var toast = el('[data-bp="tg-toast"]');
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('bp-show');
    clearTimeout(tgToastTimer);
    tgToastTimer = setTimeout(function () { toast.classList.remove('bp-show'); }, 3500);
  }

  function wireTelegram() {
    var qr = el('[data-bp="tg-qr"]');
    if (qr) qr.src = ICON_BASE + 'telegram_qr.png';
    var avatar = el('[data-bp="tg-avatar"]');
    if (avatar) {
      var av = new Image();
      av.onload = function () {
        av.alt = '';
        avatar.appendChild(av);
        avatar.classList.add('bp-has-img');
      };
      av.src = ICON_BASE + 'telegram_avatar.jpg';   // the plane stays if this file is missing
    }
    var openBtn = el('[data-bp="tg-open"]');
    if (openBtn) openBtn.addEventListener('click', function () {
      tgToast(t('safariOpening'));
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.openUrl(TG_URL);
    });
    var copyBtn = el('[data-bp="tg-copy"]');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      copyText(TG_URL);
      tgToast(t('safariCopied'));
    });
  }

  function wireSafari() {
    el('[data-bp="safari-open"]').addEventListener('click', function () {
      safariToast(t('safariOpening'));
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.openUrl(AUTHOR_URL);
    });
    el('[data-bp="safari-copy"]').addEventListener('click', function () {
      copyText(AUTHOR_URL);
      safariToast(t('safariCopied'));
    });
  }

  var musicToastTimer = null;
  function showMusicToast(text) {
    var toast = el('[data-bp="music-toast"]');
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('bp-show');
    clearTimeout(musicToastTimer);
    musicToastTimer = setTimeout(function () { toast.classList.remove('bp-show'); }, 9000);
  }

  // Lua reports which method it used and the exact folder it tried to open
  function onFolder(data) {
    if (!data || !data.path) return;
    var shown = el('[data-bp="music-path"]');
    if (shown) shown.textContent = data.path;
    copyText(data.path);
    console.log('[BeamPhone] folder method ' + data.method + ' path=' + data.path + ' ok=' + data.ok);
  }

  // The game could not open the link itself: try the browser's own way of opening a new tab (the embedded browser
  // hands it to the system), and in any case put the link on the clipboard and say so.
  function browserFallback(url) {
    try {
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.display = 'none';
      document.body.appendChild(a); a.click();
      setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 0);
    } catch (e) { /* nothing more to try */ }
  }

  function onOpenUrl(data) {
    if (data && data.ok) return;
    var url = (data && data.url) || AUTHOR_URL;
    browserFallback(url);
    copyText(url);
    if (url.indexOf('t.me') !== -1) tgToast(t('safariOpenFail')); else safariToast(t('safariOpenFail'));
  }

  // ------------------------------------------------------------------
  // Notifications from the "My car" app: the engine was started by something
  // other than this phone (key, in-game controls, another mod, ...).
  // ------------------------------------------------------------------
  var vsPrev = null;
  var OWN_ACTION_WINDOW_MS = 9000;

  function onVehState(d) {
    if (!d || !d.has) { vsPrev = null; return; }
    if (vsPrev && vsPrev.id === d.id && !vsPrev.engineOn && d.engineOn) {
      var own = window.BeamPhone.ownEngineActionAt || 0;
      if (Date.now() - own > OWN_ACTION_WINDOW_MS && window.BeamPhone.notifications) {
        window.BeamPhone.notifications.push({
          app: 'car',
          iconHtml: (function () {
            var ic = el('[data-bp="view-home"] [data-icon-key="car"]');
            return ic ? ic.outerHTML : '<span class="bp-icon bp-grad-red">' + ICONS.car + '</span>';
          })(),
          title: t('appCar'),
          body: t('notifEngineOn') + (d.name ? ': ' + d.name : '')
        });
      }
    }
    vsPrev = { id: d.id, engineOn: !!d.engineOn };
  }

  function onTelemetry(data) {
    lastTelemetry = data || { ok: false };

    var gameTimeEl = el('[data-bp="game-time"]');
    var gameTimeSubEl = el('[data-bp="game-time-sub"]');
    if (gameTimeEl) {
      if (data && typeof data.timeOfDayFraction === 'number') {
        // BeamNG's time fraction is 0 at NOON and 0.5 at midnight, so shift by 12 h
        var totalMinutes = Math.round((((data.timeOfDayFraction * 24) + 12) % 24) * 60) % (24 * 60);
        var hh = Math.floor(totalMinutes / 60);
        var mm = totalMinutes % 60;
        gameTimeEl.textContent = pad2(hh) + ':' + pad2(mm);
        if (gameTimeSubEl) gameTimeSubEl.textContent = (hh >= 6 && hh < 20) ? t('clockDay') : t('clockNight');
      } else {
        gameTimeEl.textContent = '--:--';
        if (gameTimeSubEl) gameTimeSubEl.textContent = t('clockUnavailable');
      }
    }

    var speedEl = el('[data-bp="maps-speed"]');

    var carNameEl = el('[data-bp="car-name"]');
    var carSwatchEl = el('[data-bp="car-swatch"]');
    var carStatusEl = el('[data-bp="car-status"]');
    if (carNameEl) {
      if (data && data.vehicleName) {
        carNameEl.textContent = data.vehicleName;
      } else {
        carNameEl.textContent = t('carNoData');
      }
    }
    if (carStatusEl) {
      carStatusEl.style.display = (data && data.remembered) ? 'block' : 'none';
    }
    if (carSwatchEl) {
      if (data && data.color) {
        var r = Math.round(data.color.r * 255);
        var g = Math.round(data.color.g * 255);
        var b = Math.round(data.color.b * 255);
        carSwatchEl.style.background = 'rgb(' + r + ',' + g + ',' + b + ')';
      } else {
        carSwatchEl.style.background = '#3a3a3f';
      }
    }

    if (!speedEl) return; // maps view DOM not built yet
    mapUpdateLive(data);
    mapLimitKmh = (data && data.ok && typeof data.speedLimitKmh === 'number') ? data.speedLimitKmh : null;
  }

  // ------------------------------------------------------------------
  // Dragy: real 0-100/0-200/quarter-mile timing, driven by the game's own
  // 'streamsUpdate' broadcast (electrics.airspeed / throttle_input /
  // odometer) -- the same real data channel the user's own "Dragy" BeamNG
  // mod uses. Nothing here is simulated; every split only appears once the
  // real odometer/airspeed values actually cross that threshold.
  // ------------------------------------------------------------------

  var dragyState = null;
  var dragyAttempt = 0;
  var dragyArmedPreset = null; // 'z100' | 'z200' | 'r80_120' | 'quarter' | null -- only set on the detail page
  var dragyDetailRunning = false;
  var dragyDetailStart = 0;
  var dragyRollingWatch = null; // {waiting80:true} for the 80-120 rolling preset

  function presetTitle(preset) {
    var kmh = t('unitKmh');
    if (preset === 'z100') return '0-100 ' + kmh;
    if (preset === 'z200') return '0-200 ' + kmh;
    if (preset === 'r80_120') return '80-120 ' + kmh;
    if (preset === 'quarter') return t('quarterMile') + ' (0-400 ' + t('unitM') + ')';
    return '';
  }

  function dragyResetPending() {
    dragyState = dragyState || {};
    dragyState.pending = {
      s100: true, s200: true, s300: true, s400: true,
      m200: true, m400: true, m800: true, m1000: true, m1500: true
    };
  }

  function dragyFlashGreen() {
    var screenEl = el('.bp-screen') || (root ? root.querySelector('.bp-screen') : null);
    if (!screenEl) return;
    screenEl.classList.add('bp-dragy-flash');
    setTimeout(function () { screenEl.classList.remove('bp-dragy-flash'); }, 700);
  }

  var dragyAttempts = []; // [{label, speed:[{text,highlight}], dist:[...]}]
  var dragyPendingLabel = null;

  function dragyArmNewAttempt() {
    dragyAttempt++;
    dragyPendingLabel = t('attempt') + ' ' + dragyAttempt; // only shown once a real result lands
  }

  function dragyEnsureAttempt() {
    if (dragyPendingLabel) {
      dragyAttempts.push({ label: dragyPendingLabel, speed: [], dist: [] });
      dragyPendingLabel = null;
    }
    if (dragyAttempts.length === 0) {
      dragyAttempts.push({ label: t('attempt'), speed: [], dist: [] });
    }
    return dragyAttempts[dragyAttempts.length - 1];
  }

  function dragyAddResult(text, highlight, kind) {
    var attempt = dragyEnsureAttempt();
    var entry = { text: text, highlight: !!highlight };
    if (kind === 'dist') attempt.dist.push(entry);
    else attempt.speed.push(entry);
    if (window.BeamPhone.yandexMusic) renderYandexState(window.BeamPhone.yandexMusic.getState());
    renderDragyResults();
  }

  function renderDragyResults() {
    var list = el('[data-bp="dragy-results"]');
    if (!list) return;
    if (dragyAttempts.length === 0) {
      list.innerHTML = '<div class="bp-dragy-empty">' + escapeHtml(t('dragyEmpty')) + '</div>';
      return;
    }
    function col(entries) {
      return entries.map(function (e) {
        return '<div class="bp-dragy-row' + (e.highlight ? ' bp-dragy-row-hi' : '') + '">' + escapeHtml(e.text) + '</div>';
      }).join('');
    }
    list.innerHTML = dragyAttempts.map(function (a) {
      return '' +
        '<div class="bp-dragy-group">' + escapeHtml(a.label) + '</div>' +
        '<div class="bp-dragy-columns">' +
        '  <div class="bp-dragy-col">' + col(a.speed) + '</div>' +
        '  <div class="bp-dragy-col bp-dragy-col-dist">' + col(a.dist) + '</div>' +
        '</div>';
    }).join('');
  }

  function dragyClear() {
    dragyAttempts = [];
    dragyAttempt = 0;
    dragyPendingLabel = null;
    renderDragyResults();
  }

  function dragyOpenPreset(preset) {
    dragyArmedPreset = preset;
    dragyDetailRunning = false;
    dragyRollingWatch = null;
    var titleEl = el('[data-bp="dragy-detail-title"]');
    if (titleEl) titleEl.textContent = presetTitle(preset);
    var statusEl = el('[data-bp="dragy-detail-status"]');
    if (statusEl) statusEl.textContent = t(preset === 'r80_120' ? 'dragyRolling' : 'dragyReady');
    var timerEl = el('[data-bp="dragy-detail-timer"]');
    if (timerEl) timerEl.textContent = '0.0';
    showView('dragy-detail');
  }

  function dragyCloseDetail() {
    dragyArmedPreset = null;
    dragyDetailRunning = false;
    dragyRollingWatch = null;
    showView('dragy');
  }

  function dragyRenderDetailTimer(now) {
    if (!dragyDetailRunning) return;
    var timerEl = el('[data-bp="dragy-detail-timer"]');
    if (timerEl) timerEl.textContent = ((now - dragyDetailStart) / 1000).toFixed(1);
  }

  function dragyFinishDetail(seconds) {
    dragyDetailRunning = false;
    var timerEl = el('[data-bp="dragy-detail-timer"]');
    if (timerEl) timerEl.textContent = seconds.toFixed(2);
    var statusEl = el('[data-bp="dragy-detail-status"]');
    if (statusEl) statusEl.textContent = t('dragyResult');
    dragyFlashGreen();
  }

  // 80-120 km/h, measured on every pull, not only in its own test page. It starts when the speed crosses
  // 80 km/h on the throttle and stops at 120; the exact moments are interpolated between two samples, so the
  // time does not depend on the frame rate. A run that starts at a standstill keeps its 80-120 in the same
  // attempt as 0-100 / 0-200; a rolling pull gets an attempt of its own.
  var dragyRoll = { state: 'waiting', t0: 0, prevV: null, prevT: 0 };

  function dragyRollingStep(v, throttle, now) {
    var r = dragyRoll, pv = r.prevV, pt = r.prevT;
    r.prevV = v; r.prevT = now;
    if (pv === null) return;
    if (r.state === 'waiting') {
      if (pv < 80 && v >= 80 && throttle > 0.3) {
        r.t0 = pt + ((80 - pv) / (v - pv)) * (now - pt);
        r.state = 'running';
        if (!(dragyState && dragyState.fromStopRun)) dragyArmNewAttempt();
        if (dragyArmedPreset === 'r80_120') { dragyDetailRunning = true; dragyDetailStart = r.t0; }
      }
    } else if (r.state === 'running') {
      if (v >= 120) {
        var f = pv < 120 ? (120 - pv) / (v - pv) : 0;
        var secs = (pt + f * (now - pt) - r.t0) / 1000;
        dragyAddResult('80-120 ' + t('unitKmh') + ': ' + secs.toFixed(2) + ' ' + t('unitSec'), true, 'speed');
        if (dragyArmedPreset === 'r80_120') dragyFinishDetail(secs);
        r.state = 'done';
      } else if (v < 78 && throttle < 0.3) {
        r.state = 'waiting';                       // the driver lifted: this run does not count
        if (dragyArmedPreset === 'r80_120') dragyDetailRunning = false;
      }
    } else if (v < 70) {
      r.state = 'waiting';                         // slowed down after a finished run: ready again
      if (dragyArmedPreset === 'r80_120') dragyDetailRunning = false;
    }
  }

  function onStreamsUpdate(streams) {
    if (!streams || !streams.electrics) return;
    var e = streams.electrics;
    if (e.throttle_input === undefined || e.airspeed === undefined || e.odometer === undefined) return;
    if (!dragyState) dragyResetPending();

    var airspeedKmh = e.airspeed * 3.6;
    var speedEl = el('[data-bp="dragy-speed"]');
    if (speedEl) speedEl.textContent = Math.max(0, Math.round(airspeedKmh));

    var now = performance.now();
    var s = dragyState;
    // Only treat the brake as "released" if this vehicle even reports it;
    // otherwise don't block the start on a field that doesn't exist.
    var brakeReleased = (e.brake_input === undefined) || (e.brake_input < 0.1);

    // Stationary, gas down, brake released: (re)arm a fresh run. Requiring
    // the brake to be off (not just "moving") fixes two-foot/launch-control
    // starts where the driver revs against the brake -- the timer used to
    // start the instant the throttle went down, before the car actually
    // moved, making every time look slower than it really was.
    if (airspeedKmh <= 1 && e.throttle_input > 0.5 && brakeReleased) {
      if (!s.armedThisStop) {
        s.armedThisStop = true;
        s.fromStopRun = true;
        dragyArmNewAttempt();
        s.odometerStart = e.odometer;
        s.startTime = now;
        s.startTimeDist = now;
        s.splitTime = now;
        dragyResetPending();
        if (dragyArmedPreset && dragyArmedPreset !== 'r80_120') {
          dragyDetailRunning = true;
          dragyDetailStart = now;
        }
      }
    } else if (airspeedKmh > 1 || e.throttle_input <= 0.5) {
      s.armedThisStop = false;
    }

    // 80-120 km/h is timed on every run (from a standstill or from a rolling start), see dragyRollingStep
    if (s.fromStopRun && airspeedKmh > 1 && airspeedKmh < 60 && e.throttle_input < 0.3) s.fromStopRun = false;
    dragyRollingStep(airspeedKmh, e.throttle_input, now);

    dragyRenderDetailTimer(now);
    if (s.startTime === undefined) return; // no from-a-stop run armed yet this session

    if (airspeedKmh >= 100 && s.pending.s100) {
      s.pending.s100 = false;
      s.splitTime = now;
      var t100 = (now - s.startTime) / 1000;
      dragyAddResult('0-100 ' + t('unitKmh') + ': ' + t100.toFixed(2) + ' ' + t('unitSec'), true, 'speed');
      if (dragyArmedPreset === 'z100') dragyFinishDetail(t100);
    }
    if (airspeedKmh >= 200 && s.pending.s200) {
      s.pending.s200 = false;
      var split200 = (now - s.splitTime) / 1000;
      s.splitTime = now;
      var t200 = (now - s.startTime) / 1000;
      dragyAddResult('0-200 ' + t('unitKmh') + ': ' + t200.toFixed(2) + ' ' + t('unitSec'), true, 'speed');
      dragyAddResult('100-200 ' + t('unitKmh') + ': ' + split200.toFixed(2) + ' ' + t('unitSec'), false, 'speed');
      if (dragyArmedPreset === 'z200') dragyFinishDetail(t200);
    }
    if (airspeedKmh >= 300 && s.pending.s300) {
      s.pending.s300 = false;
      dragyAddResult('0-300 ' + t('unitKmh') + ': ' + ((now - s.startTime) / 1000).toFixed(2) + ' ' + t('unitSec'), false, 'speed');
    }
    if (airspeedKmh >= 400 && s.pending.s400) {
      s.pending.s400 = false;
      dragyAddResult('0-400 ' + t('unitKmh') + ': ' + ((now - s.startTime) / 1000).toFixed(2) + ' ' + t('unitSec'), false, 'speed');
    }

    var dist = e.odometer - s.odometerStart;
    if (dist >= 200 && s.pending.m200) {
      s.pending.m200 = false;
      dragyAddResult('0-200 ' + t('unitM') + ': ' + ((now - s.startTimeDist) / 1000).toFixed(2) + ' ' + t('unitSec'), false, 'dist');
    }
    if (dist >= 400 && s.pending.m400) {
      s.pending.m400 = false;
      var tQuarter = (now - s.startTimeDist) / 1000;
      dragyAddResult('0-400 ' + t('unitM') + ' (≈ ' + t('quarterMile') + '): ' + tQuarter.toFixed(2) + ' ' + t('unitSec'), true, 'dist');
      if (dragyArmedPreset === 'quarter') dragyFinishDetail(tQuarter);
    }
    if (dist >= 800 && s.pending.m800) {
      s.pending.m800 = false;
      dragyAddResult('0-800 ' + t('unitM') + ': ' + ((now - s.startTimeDist) / 1000).toFixed(2) + ' ' + t('unitSec'), false, 'dist');
    }
    if (dist >= 1000 && s.pending.m1000) {
      s.pending.m1000 = false;
      dragyAddResult('0-1000 ' + t('unitM') + ': ' + ((now - s.startTimeDist) / 1000).toFixed(2) + ' ' + t('unitSec'), false, 'dist');
    }
    if (dist >= 1500 && s.pending.m1500) {
      s.pending.m1500 = false;
      dragyAddResult('0-1500 ' + t('unitM') + ': ' + ((now - s.startTimeDist) / 1000).toFixed(2) + ' ' + t('unitSec'), false, 'dist');
    }
  }

  // Real max power/torque, broadcast by the game whenever the current
  // vehicle's engine curve is (re)computed -- exact same event the user's
  // own Dragy mod listens to.
  function onTorqueCurve(data) {
    if (!data || !data.curves) return;
    var maxPower = 0, maxTorque = 0;
    for (var key in data.curves) {
      var curve = data.curves[key];
      if (!curve || !curve.power || !curve.torque) continue;
      var mp = Math.max.apply(Math, curve.power);
      var mt = Math.max.apply(Math, curve.torque);
      if (mp > maxPower) maxPower = mp;
      if (mt > maxTorque) maxTorque = mt;
    }

    var powerText, torqueText;
    try {
      powerText = window.UiUnits.power(maxPower).val.toFixed(0) + ' ' + window.UiUnits.power(maxPower).unit;
      torqueText = window.UiUnits.torque(maxTorque).val.toFixed(0) + ' ' + window.UiUnits.torque(maxTorque).unit;
    } catch (e) {
      // Fallback if UiUnits isn't reachable from this context: raw BeamNG
      // engine units are watts and newton-metres.
      powerText = Math.round(maxPower / 1000) + ' ' + t('unitKw');
      torqueText = Math.round(maxTorque) + ' ' + t('unitNm');
    }

    var powerEl = el('[data-bp="car-power"]');
    var torqueEl = el('[data-bp="car-torque"]');
    if (powerEl) powerEl.textContent = powerText;
    if (torqueEl) torqueEl.textContent = torqueText;
  }

  // ------------------------------------------------------------------
  // i18n: translation dictionary + apply/persist helpers.
  // ------------------------------------------------------------------

  var SUPPORTED_LANGS = ['ru', 'en', 'pl', 'de', 'cs', 'pt', 'fr', 'it'];
  var DATE_LOCALES = { ru: 'ru-RU', en: 'en-US', pl: 'pl-PL', de: 'de-DE', cs: 'cs-CZ', pt: 'pt-PT', fr: 'fr-FR', it: 'it-IT' };
  function dateLocale() { return DATE_LOCALES[currentLang] || 'en-US'; }
  var currentLang = 'en';

  var I18N = {
    appMusic: { ru: 'Музыка', en: 'Music', pl: 'Muzyka', de: 'Musik', cs: 'Hudba', pt: 'Música', fr: 'Musique', it: 'Musica' },
    appCalculator: { ru: 'Калькулятор', en: 'Calculator', pl: 'Kalkulator', de: 'Rechner', cs: 'Kalkulačka', pt: 'Calculadora', fr: 'Calculatrice', it: 'Calcolatrice' },
    appClock: { ru: 'Часы', en: 'Clock', pl: 'Zegar', de: 'Uhr', cs: 'Hodiny', pt: 'Relógio', fr: 'Horloge', it: 'Orologio' },
    appSettings: { ru: 'Настройки', en: 'Settings', pl: 'Ustawienia', de: 'Einstellungen', cs: 'Nastavení', pt: 'Definições', fr: 'Réglages', it: 'Impostazioni' },
    appMaps: { ru: 'Карты', en: 'Maps', pl: 'Mapy', de: 'Karten', cs: 'Mapy', pt: 'Mapas', fr: 'Plans', it: 'Mappe' },
    notifShowLess: { ru: 'Свернуть', en: 'Show less', pl: 'Pokaż mniej', de: 'Weniger anzeigen', cs: 'Zobrazit méně', pt: 'Mostrar menos', fr: 'Afficher moins', it: 'Mostra meno' },
    notifNow: { ru: 'сейчас', en: 'now', pl: 'teraz', de: 'Jetzt', cs: 'nyní', pt: 'agora', fr: 'maintenant', it: 'ora' },
    notifEngineOn: { ru: 'Машина заведена', en: 'Car started', pl: 'Samochód uruchomiony', de: 'Auto gestartet', cs: 'Auto nastartováno', pt: 'Carro ligado', fr: 'Voiture démarrée', it: 'Auto avviata' },
    appCar: { ru: 'Моя машина', en: 'My Car', pl: 'Mój samochód', de: 'Mein Auto', cs: 'Moje auto', pt: 'Meu carro', fr: 'Ma voiture', it: 'La mia auto' },
    appNotes: { ru: 'Заметки', en: 'Notes', pl: 'Notatki', de: 'Notizen', cs: 'Poznámky', pt: 'Notas', fr: 'Notes', it: 'Note' },
    appMessages: { ru: 'Сообщения', en: 'Messages', pl: 'Wiadomości', de: 'Nachrichten', cs: 'Zprávy', pt: 'Mensagens', fr: 'Messages', it: 'Messaggi' },
    appSafari: { ru: 'Safari', en: 'Safari', pl: 'Safari', de: 'Safari', cs: 'Safari', pt: 'Safari', fr: 'Safari', it: 'Safari' },
    appPhone: { ru: 'Телефон', en: 'Phone', pl: 'Telefon', de: 'Telefon', cs: 'Telefon', pt: 'Telefone', fr: 'Téléphone', it: 'Telefono' },
    musicHeader: { ru: 'Музыка', en: 'Music', pl: 'Muzyka', de: 'Musik', cs: 'Hudba', pt: 'Música', fr: 'Musique', it: 'Musica' },
    musicRecent: { ru: 'Недавно добавленные', en: 'Recently added', pl: 'Ostatnio dodane', de: 'Kürzlich hinzugefügt', cs: 'Nedávno přidané', pt: 'Adicionadas recentemente', fr: 'Ajoutés récemment', it: 'Aggiunti di recente' },
    musicRefresh: { ru: '🔄 Обновить список', en: '🔄 Refresh list', pl: '🔄 Odśwież listę', de: '🔄 Liste aktualisieren', cs: '🔄 Obnovit seznam', pt: '🔄 Atualizar lista', fr: '🔄 Actualiser la liste', it: '🔄 Aggiorna elenco' },
    settingsWallpaper: { ru: 'Обои', en: 'Wallpaper', pl: 'Tapeta', de: 'Hintergrundbild', cs: 'Tapeta', pt: 'Papel de parede', fr: 'Fond d\u2019écran', it: 'Sfondo' },
    settingsTheme: { ru: 'Тема приложений', en: 'App theme', pl: 'Motyw aplikacji', de: 'App-Design', cs: 'Motiv aplikací', pt: 'Tema das apps', fr: 'Thème des applis', it: 'Tema delle app' },
    settingsThemeDark: { ru: 'Тёмная тема', en: 'Dark theme', pl: 'Ciemny motyw', de: 'Dunkles Design', cs: 'Tmavý motiv', pt: 'Tema escuro', fr: 'Thème sombre', it: 'Tema scuro' },
    settingsLanguage: { ru: 'Язык', en: 'Language', pl: 'Język', de: 'Sprache', cs: 'Jazyk', pt: 'Idioma', fr: 'Langue', it: 'Lingua' },
    settingsAbout: { ru: 'Об этом BeamPhone', en: 'About BeamPhone', pl: 'O BeamPhone', de: 'Über BeamPhone', cs: 'O aplikaci BeamPhone', pt: 'Sobre o BeamPhone', fr: 'À propos de BeamPhone', it: 'Informazioni su BeamPhone' },
    aboutVersion: { ru: 'Версия', en: 'Version', pl: 'Wersja', de: 'Version', cs: 'Verze', pt: 'Versão', fr: 'Version', it: 'Versione' },
    aboutModel: { ru: 'Модель', en: 'Model', pl: 'Model', de: 'Modell', cs: 'Model', pt: 'Modelo', fr: 'Modèle', it: 'Modello' },
    aboutKey: { ru: 'Клавиша', en: 'Key', pl: 'Klawisz', de: 'Taste', cs: 'Klávesa', pt: 'Tecla', fr: 'Touche', it: 'Tasto' },
    dragyClear: { ru: 'Очистить', en: 'Clear', pl: 'Wyczyść', de: 'Löschen', cs: 'Vymazat', pt: 'Limpar', fr: 'Effacer', it: 'Cancella' },
    dragyReset: { ru: 'Сбросить', en: 'Reset', pl: 'Resetuj', de: 'Zurücksetzen', cs: 'Resetovat', pt: 'Reiniciar', fr: 'Réinitialiser', it: 'Reimposta' },
    dragyResult: { ru: 'Результат:', en: 'Result:', pl: 'Wynik:', de: 'Ergebnis:', cs: 'Výsledek:', pt: 'Resultado:', fr: 'Résultat :', it: 'Risultato:' },
    dragySeconds: { ru: 'секунд', en: 'seconds', pl: 'sekund', de: 'Sekunden', cs: 'sekund', pt: 'segundos', fr: 'secondes', it: 'secondi' },
    carEngine: { ru: 'Зажигание / Завести', en: 'Ignition / Start', pl: 'Zapłon / Start', de: 'Zündung / Starten', cs: 'Zapalování / Start', pt: 'Ignição / Ligar', fr: 'Contact / Démarrer', it: 'Accensione / Avvia' },
    carEngineStop: { ru: 'Заглушить', en: 'Stop engine', pl: 'Zgaś silnik', de: 'Motor abstellen', cs: 'Vypnout motor', pt: 'Desligar motor', fr: 'Couper le moteur', it: 'Spegni motore' },
    carLights: { ru: 'Свет', en: 'Lights', pl: 'Światła', de: 'Licht', cs: 'Světla', pt: 'Luzes', fr: 'Phares', it: 'Luci' },
    carHazard: { ru: 'Аварийка', en: 'Hazards', pl: 'Awaryjne', de: 'Warnblinker', cs: 'Výstražky', pt: 'Pisca-alerta', fr: 'Feux de détresse', it: 'Frecce di emergenza' },
    mapsLevel: { ru: 'Карта', en: 'Map', pl: 'Mapa', de: 'Karte', cs: 'Mapa', pt: 'Mapa', fr: 'Carte', it: 'Mappa' },
    mapsSpeed: { ru: 'Скорость', en: 'Speed', pl: 'Prędkość', de: 'Geschwindigkeit', cs: 'Rychlost', pt: 'Velocidade', fr: 'Vitesse', it: 'Velocità' },
    mapsCoords: { ru: 'Координаты', en: 'Coordinates', pl: 'Współrzędne', de: 'Koordinaten', cs: 'Souřadnice', pt: 'Coordenadas', fr: 'Coordonnées', it: 'Coordinate' },
    mapsHeading: { ru: 'Курс', en: 'Heading', pl: 'Kurs', de: 'Kurs', cs: 'Kurz', pt: 'Rumo', fr: 'Cap', it: 'Rotta' },
    btnStart: { ru: "Старт", en: "Start", pl: "Start", de: "Start", cs: "Start", pt: "Iniciar", fr: "Démarrer", it: "Avvia" },
    btnPause: { ru: "Пауза", en: "Pause", pl: "Pauza", de: "Pause", cs: "Pauza", pt: "Pausar", fr: "Pause", it: "Pausa" },
    btnReset: { ru: "Сброс", en: "Reset", pl: "Resetuj", de: "Zurücksetzen", cs: "Resetovat", pt: "Repor", fr: "Réinitialiser", it: "Azzera" },
    clockTabTime: { ru: "Время", en: "Time", pl: "Czas", de: "Zeit", cs: "Čas", pt: "Hora", fr: "Heure", it: "Ora" },
    clockTabStopwatch: { ru: "Секундомер", en: "Stopwatch", pl: "Stoper", de: "Stoppuhr", cs: "Stopky", pt: "Cronómetro", fr: "Chronomètre", it: "Cronometro" },
    clockTabTimer: { ru: "Таймер", en: "Timer", pl: "Minutnik", de: "Timer", cs: "Časovač", pt: "Temporizador", fr: "Minuteur", it: "Timer" },
    clockRealTime: { ru: "Реальное время (ваш ПК)", en: "Real time (your PC)", pl: "Czas rzeczywisty (twój komputer)", de: "Echtzeit (dein PC)", cs: "Skutečný čas (váš počítač)", pt: "Hora real (o teu PC)", fr: "Heure réelle (votre PC)", it: "Ora reale (il tuo PC)" },
    clockGameTime: { ru: "Время в BeamNG", en: "Time in BeamNG", pl: "Czas w BeamNG", de: "Zeit in BeamNG", cs: "Čas v BeamNG", pt: "Hora no BeamNG", fr: "Heure dans BeamNG", it: "Ora in BeamNG" },
    clockNoData: { ru: "Нет данных", en: "No data", pl: "Brak danych", de: "Keine Daten", cs: "Žádná data", pt: "Sem dados", fr: "Aucune donnée", it: "Nessun dato" },
    clockDay: { ru: "День", en: "Day", pl: "Dzień", de: "Tag", cs: "Den", pt: "Dia", fr: "Jour", it: "Giorno" },
    clockNight: { ru: "Ночь", en: "Night", pl: "Noc", de: "Nacht", cs: "Noc", pt: "Noite", fr: "Nuit", it: "Notte" },
    clockUnavailable: { ru: "Недоступно в этой версии BeamNG", en: "Unavailable in this BeamNG version", pl: "Niedostępne w tej wersji BeamNG", de: "In dieser BeamNG-Version nicht verfügbar", cs: "Není dostupné v této verzi BeamNG", pt: "Indisponível nesta versão do BeamNG", fr: "Indisponible dans cette version de BeamNG", it: "Non disponibile in questa versione di BeamNG" },
    timerAdd1: { ru: "+1 мин", en: "+1 min", pl: "+1 min", de: "+1 Min.", cs: "+1 min", pt: "+1 min", fr: "+1 min", it: "+1 min" },
    timerAdd5: { ru: "+5 мин", en: "+5 min", pl: "+5 min", de: "+5 Min.", cs: "+5 min", pt: "+5 min", fr: "+5 min", it: "+5 min" },
    calcError: { ru: "Ошибка", en: "Error", pl: "Błąd", de: "Fehler", cs: "Chyba", pt: "Erro", fr: "Erreur", it: "Errore" },
    musicEmptyTitle: { ru: "Музыки пока нет", en: "No music yet", pl: "Brak muzyki", de: "Noch keine Musik", cs: "Zatím žádná hudba", pt: "Ainda sem música", fr: "Pas encore de musique", it: "Ancora nessuna musica" },
    musicEmptyText: { ru: "Добавьте .mp3 / .ogg / .wav файлы в папку:", en: "Add .mp3 / .ogg / .wav files to the folder:", pl: "Dodaj pliki .mp3 / .ogg / .wav do folderu:", de: "Füge .mp3-/.ogg-/.wav-Dateien in diesen Ordner ein:", cs: "Přidejte soubory .mp3 / .ogg / .wav do složky:", pt: "Adiciona ficheiros .mp3 / .ogg / .wav à pasta:", fr: "Ajoutez des fichiers .mp3 / .ogg / .wav dans le dossier :", it: "Aggiungi file .mp3 / .ogg / .wav nella cartella:" },
    musicNoReply: { ru: "Нет ответа от игры", en: "No response from the game", pl: "Brak odpowiedzi od gry", de: "Keine Antwort vom Spiel", cs: "Hra neodpovídá", pt: "Sem resposta do jogo", fr: "Aucune réponse du jeu", it: "Nessuna risposta dal gioco" },
    musicNoReplyText: { ru: "Lua-часть мода не ответила. Похоже, расширение BeamPhone не загрузилось. Проверьте, что мод включён, и посмотрите консоль (~ или F11) на ошибки \"beamphone\".", en: "The mod's Lua part did not respond. The BeamPhone extension probably failed to load. Make sure the mod is enabled and check the console (~ or F11) for \"beamphone\" errors.", pl: "Część Lua moda nie odpowiedziała. Wygląda na to, że rozszerzenie BeamPhone się nie załadowało. Upewnij się, że mod jest włączony, i sprawdź konsolę (~ lub F11) pod kątem błędów „beamphone”.", de: "Der Lua-Teil des Mods hat nicht geantwortet. Wahrscheinlich wurde die BeamPhone-Erweiterung nicht geladen. Prüfe, ob der Mod aktiviert ist, und sieh in der Konsole (~ oder F11) nach „beamphone“-Fehlern.", cs: "Lua část modu neodpověděla. Rozšíření BeamPhone se pravděpodobně nenačetlo. Zkontrolujte, že je mod zapnutý, a v konzoli (~ nebo F11) hledejte chyby „beamphone“.", pt: "A parte Lua do mod não respondeu. Parece que a extensão BeamPhone não carregou. Verifica se o mod está ativado e consulta a consola (~ ou F11) por erros de \"beamphone\".", fr: "La partie Lua du mod n'a pas répondu. L'extension BeamPhone ne s'est probablement pas chargée. Vérifiez que le mod est activé et consultez la console (~ ou F11) pour des erreurs « beamphone ».", it: "La parte Lua della mod non ha risposto. Probabilmente l'estensione BeamPhone non si è caricata. Verifica che la mod sia attiva e controlla la console (~ o F11) per errori \"beamphone\"." },
    musicReadFail: { ru: "Не удалось прочитать папку", en: "Could not read the folder", pl: "Nie udało się odczytać folderu", de: "Ordner konnte nicht gelesen werden", cs: "Složku se nepodařilo přečíst", pt: "Não foi possível ler a pasta", fr: "Impossible de lire le dossier", it: "Impossibile leggere la cartella" },
    musicReadFailText: { ru: "Проверьте путь к папке music/ внутри мода:", en: "Check the path to the music/ folder inside the mod:", pl: "Sprawdź ścieżkę do folderu music/ w modzie:", de: "Prüfe den Pfad zum Ordner music/ im Mod:", cs: "Zkontrolujte cestu ke složce music/ v modu:", pt: "Verifica o caminho da pasta music/ dentro do mod:", fr: "Vérifiez le chemin du dossier music/ dans le mod :", it: "Controlla il percorso della cartella music/ nella mod:" },
    mapsNote: { ru: "Точная спутниковая карта недоступна через открытые API BeamNG — здесь честные координаты и курс вашей машины в реальном времени.", en: "Exact satellite maps aren't available through BeamNG's public APIs — here are your car's real coordinates and heading in real time.", pl: "Dokładna mapa satelitarna nie jest dostępna przez publiczne API BeamNG — tutaj widać rzeczywiste współrzędne i kurs twojego auta na żywo.", de: "Eine genaue Satellitenkarte ist über die öffentlichen BeamNG-APIs nicht verfügbar – hier siehst du die echten Koordinaten und den Kurs deines Autos in Echtzeit.", cs: "Přesná satelitní mapa není přes veřejná API BeamNG dostupná – zde vidíte skutečné souřadnice a kurz svého auta v reálném čase.", pt: "Um mapa de satélite exato não está disponível através das APIs públicas do BeamNG — aqui estão as coordenadas e o rumo reais do teu carro em tempo real.", fr: "Une carte satellite précise n'est pas disponible via les API publiques de BeamNG — voici les coordonnées et le cap réels de votre voiture en temps réel.", it: "Una mappa satellitare precisa non è disponibile tramite le API pubbliche di BeamNG — qui vedi le coordinate e la rotta reali della tua auto in tempo reale." },
    mapsNoCar: { ru: "Нет активного автомобиля игрока — сядьте за руль, чтобы увидеть телеметрию.", en: "No active player vehicle — get behind the wheel to see telemetry.", pl: "Brak aktywnego pojazdu gracza — wsiądź do auta, aby zobaczyć telemetrię.", de: "Kein aktives Spielerfahrzeug – steig ein, um die Telemetrie zu sehen.", cs: "Žádné aktivní vozidlo hráče – nasedněte do auta, abyste viděli telemetrii.", pt: "Sem veículo ativo do jogador — entra num carro para ver a telemetria.", fr: "Aucun véhicule actif du joueur — montez dans une voiture pour voir la télémétrie.", it: "Nessun veicolo attivo del giocatore — sali in auto per vedere la telemetria." },
    carNoData: { ru: "Нет данных об автомобиле", en: "No vehicle data", pl: "Brak danych o pojeździe", de: "Keine Fahrzeugdaten", cs: "Žádná data o vozidle", pt: "Sem dados do veículo", fr: "Aucune donnée du véhicule", it: "Nessun dato sul veicolo" },
    carOutside: { ru: "Вы вне машины — управление последней машиной доступно", en: "You're out of the car — you can still control your last car", pl: "Jesteś poza autem — nadal możesz sterować ostatnim samochodem", de: "Du bist nicht im Auto – du kannst das letzte Auto weiter steuern", cs: "Jste mimo auto – posledním autem můžete dál ovládat", pt: "Está fora do carro — ainda pode controlar o último carro", fr: "Vous êtes hors de la voiture — vous pouvez toujours contrôler la dernière", it: "Sei fuori dall'auto — puoi ancora controllare l'ultima auto" },
    carPower: { ru: "Мощность", en: "Power", pl: "Moc", de: "Leistung", cs: "Výkon", pt: "Potência", fr: "Puissance", it: "Potenza" },
    carTorque: { ru: "Крутящий момент", en: "Torque", pl: "Moment obrotowy", de: "Drehmoment", cs: "Točivý moment", pt: "Binário", fr: "Couple", it: "Coppia" },
    carNote: { ru: "Мощность/крутящий момент — реальная кривая двигателя текущей машины из самой игры. «Зажигание/Завести»: 1-е нажатие — зажигание, 2-е — стартер. Свет/аварийка — стандартные команды BeamNG (проверены), но на редких модифицированных авто может не сработать. Если что-то не срабатывает на конкретной машине — откройте консоль вашей машины и введите dump(electrics), чтобы увидеть точные названия её электрики.", en: "Power/torque come from the real engine curve of the current car, straight from the game. “Ignition / Start”: 1st press — ignition, 2nd — starter. Lights/hazards use standard BeamNG commands (verified), but may not work on rare modded cars. If something doesn't work on a specific car, open your car's console and enter dump(electrics) to see the exact names of its electrics.", pl: "Moc/moment obrotowy pochodzą z rzeczywistej krzywej silnika aktualnego auta, prosto z gry. „Zapłon / Start”: 1. naciśnięcie — zapłon, 2. — rozrusznik. Światła/awaryjne korzystają ze standardowych poleceń BeamNG (sprawdzonych), ale w rzadkich modyfikowanych autach mogą nie działać. Jeśli coś nie działa w konkretnym aucie, otwórz konsolę pojazdu i wpisz dump(electrics), aby zobaczyć dokładne nazwy jego elektryki.", de: "Leistung/Drehmoment stammen aus der echten Motorkurve des aktuellen Autos, direkt aus dem Spiel. „Zündung / Starten“: 1. Druck – Zündung, 2. – Anlasser. Licht/Warnblinker nutzen Standardbefehle von BeamNG (geprüft), funktionieren aber bei seltenen modifizierten Autos eventuell nicht. Wenn bei einem bestimmten Auto etwas nicht klappt, öffne die Fahrzeugkonsole und gib dump(electrics) ein, um die genauen Namen der Elektrik zu sehen.", cs: "Výkon/točivý moment pocházejí ze skutečné křivky motoru aktuálního auta přímo ze hry. „Zapalování / Start“: 1. stisk – zapalování, 2. – startér. Světla/výstražná světla používají standardní příkazy BeamNG (ověřené), ale u vzácných modifikovaných aut nemusí fungovat. Pokud něco u konkrétního auta nefunguje, otevřete konzoli vozidla a zadejte dump(electrics), abyste viděli přesné názvy jeho elektriky.", pt: "A potência/binário vêm da curva real do motor do carro atual, diretamente do jogo. «Ignição / Ligar»: 1.º toque — ignição, 2.º — motor de arranque. As luzes/pisca-alerta usam comandos padrão do BeamNG (verificados), mas podem não funcionar em carros modificados raros. Se algo não funcionar num carro específico, abre a consola do veículo e escreve dump(electrics) para ver os nomes exatos da sua eletrónica.", fr: "La puissance/le couple proviennent de la vraie courbe moteur de la voiture actuelle, directement du jeu. « Contact / Démarrer » : 1re pression — contact, 2e — démarreur. Les phares/feux de détresse utilisent les commandes standard de BeamNG (vérifiées), mais peuvent ne pas fonctionner sur de rares voitures modifiées. Si quelque chose ne marche pas sur une voiture précise, ouvrez la console du véhicule et saisissez dump(electrics) pour voir les noms exacts de son électrique.", it: "Potenza/coppia provengono dalla curva motore reale dell'auto attuale, direttamente dal gioco. «Accensione / Avvia»: 1ª pressione — accensione, 2ª — motorino. Luci/frecce di emergenza usano i comandi standard di BeamNG (verificati), ma su rare auto modificate potrebbero non funzionare. Se qualcosa non va su un'auto specifica, apri la console del veicolo e digita dump(electrics) per vedere i nomi esatti della sua elettrica." },
    aboutText: { ru: "Сделано специально для BeamNG.drive. Реальный аудиоплеер, реальная телеметрия автомобиля, ноль фейковых данных.", en: "Made for BeamNG.drive. Real audio player, real car telemetry, zero fake data.", pl: "Stworzone specjalnie dla BeamNG.drive. Prawdziwy odtwarzacz audio, prawdziwa telemetria auta, zero fałszywych danych.", de: "Speziell für BeamNG.drive gemacht. Echter Audioplayer, echte Fahrzeugtelemetrie, keine Fake-Daten.", cs: "Vytvořeno speciálně pro BeamNG.drive. Skutečný audio přehrávač, skutečná telemetrie auta, žádná falešná data.", pt: "Feito de propósito para o BeamNG.drive. Leitor de áudio real, telemetria real do carro, zero dados falsos.", fr: "Conçu spécialement pour BeamNG.drive. Vrai lecteur audio, vraie télémétrie de la voiture, zéro fausse donnée.", it: "Creato appositamente per BeamNG.drive. Lettore audio reale, telemetria reale dell'auto, zero dati falsi." },
    dragyEmpty: { ru: "Разгонитесь с места (отпустите тормоз с зажатым газом), чтобы увидеть реальные замеры", en: "Launch from a standstill (release the brake with the throttle held down) to see real measurements", pl: "Ruszaj z miejsca (puść hamulec przy wciśniętym gazie), aby zobaczyć prawdziwe pomiary", de: "Fahre aus dem Stand los (Bremse lösen bei durchgedrücktem Gas), um echte Messwerte zu sehen", cs: "Rozjeďte se z místa (uvolněte brzdu při sešlápnutém plynu), abyste viděli skutečná měření", pt: "Arranca da imobilidade (solta o travão com o acelerador pressionado) para ver medições reais", fr: "Démarrez à l'arrêt (relâchez le frein en gardant l'accélérateur enfoncé) pour voir de vraies mesures", it: "Parti da fermo (rilascia il freno tenendo premuto l'acceleratore) per vedere misurazioni reali" },
    dragyReady: { ru: "Остановитесь и отпустите тормоз с зажатым газом", en: "Come to a stop, then release the brake with the throttle held down", pl: "Zatrzymaj się, a potem puść hamulec przy wciśniętym gazie", de: "Komm zum Stehen und löse die Bremse bei durchgedrücktem Gas", cs: "Zastavte a poté uvolněte brzdu při sešlápnutém plynu", pt: "Pára e depois solta o travão com o acelerador pressionado", fr: "Arrêtez-vous, puis relâchez le frein en gardant l'accélérateur enfoncé", it: "Fermati, poi rilascia il freno tenendo premuto l'acceleratore" },
    dragyRolling: { ru: "Разгонитесь до 80 км/ч и продолжайте газовать", en: "Accelerate to 80 km/h and keep the throttle down", pl: "Rozpędź się do 80 km/h i trzymaj gaz", de: "Beschleunige auf 80 km/h und bleib auf dem Gas", cs: "Zrychlete na 80 km/h a držte plyn", pt: "Acelera até 80 km/h e mantém o acelerador pressionado", fr: "Accélérez jusqu'à 80 km/h et gardez l'accélérateur enfoncé", it: "Accelera fino a 80 km/h e continua ad accelerare" },
    unitKmh: { ru: "км/ч", en: "km/h", pl: "km/h", de: "km/h", cs: "km/h", pt: "km/h", fr: "km/h", it: "km/h" },
    unitSec: { ru: "с", en: "s", pl: "s", de: "s", cs: "s", pt: "s", fr: "s", it: "s" },
    unitM: { ru: "м", en: "m", pl: "m", de: "m", cs: "m", pt: "m", fr: "m", it: "m" },
    unitKw: { ru: "кВт", en: "kW", pl: "kW", de: "kW", cs: "kW", pt: "kW", fr: "kW", it: "kW" },
    unitNm: { ru: "Нм", en: "Nm", pl: "Nm", de: "Nm", cs: "Nm", pt: "Nm", fr: "Nm", it: "Nm" },
    quarterMile: { ru: "1/4 мили", en: "1/4 mile", pl: "1/4 mili", de: "1/4 Meile", cs: "1/4 míle", pt: "1/4 de milha", fr: "1/4 de mile", it: "1/4 di miglio" },
    attempt: { ru: "Испытание", en: "Attempt", pl: "Próba", de: "Versuch", cs: "Pokus", pt: "Tentativa", fr: "Essai", it: "Tentativo" },
    appGeneric: { ru: "Приложение", en: "App", pl: "Aplikacja", de: "App", cs: "Aplikace", pt: "Aplicação", fr: "Application", it: "App" },
    comingSoon: { ru: "Скоро появится", en: "Coming soon", pl: "Wkrótce", de: "Demnächst", cs: "Již brzy", pt: "Em breve", fr: "Bientôt disponible", it: "In arrivo" },
    carTrunk: { ru: "Багажник", en: "Trunk", pl: "Bagażnik", de: "Kofferraum", cs: "Kufr", pt: "Porta-bagagens", fr: "Coffre", it: "Bagagliaio" },
    carTrunkNone: { ru: "У этой машины нет багажника, который можно открыть", en: "This car has no trunk that can be opened", pl: "Ten samochód nie ma bagażnika, który można otworzyć", de: "Dieses Auto hat keinen Kofferraum, der sich öffnen lässt", cs: "Toto auto nemá kufr, který lze otevřít", pt: "Este carro não tem porta-bagagens que possa ser aberto", fr: "Cette voiture n'a pas de coffre ouvrable", it: "Questa auto non ha un bagagliaio apribile" },
    unitMin: { ru: "мин", en: "min", pl: "min", de: "Min.", cs: "min", pt: "min", fr: "min", it: "min" },
    mapsNoRoute: { ru: "Маршрут не задан", en: "No route", pl: "Brak trasy", de: "Keine Route", cs: "Žádná trasa", pt: "Sem rota", fr: "Aucun itinéraire", it: "Nessun percorso" },
    mapsNoRouteHint: { ru: "Поставьте метку на карте игры (M)", en: "Set a waypoint on the in-game map (M)", pl: "Ustaw punkt na mapie w grze (M)", de: "Setze einen Wegpunkt auf der Spielkarte (M)", cs: "Nastavte bod na mapě ve hře (M)", pt: "Define um ponto no mapa do jogo (M)", fr: "Placez un point sur la carte du jeu (M)", it: "Imposta un punto sulla mappa di gioco (M)" },
    mapsArrived: { ru: "Вы прибыли", en: "You have arrived", pl: "Jesteś na miejscu", de: "Sie sind angekommen", cs: "Jste v cíli", pt: "Chegou ao destino", fr: "Vous êtes arrivé", it: "Sei arrivato" },
    mapsUnavailable: { ru: "Не удалось загрузить дороги этой карты", en: "Could not load this level’s roads", pl: "Nie udało się wczytać dróg", de: "Straßen konnten nicht geladen werden", cs: "Silnice se nepodařilo načíst", pt: "Não foi possível carregar as estradas", fr: "Impossible de charger les routes", it: "Impossibile caricare le strade" },
    mapsModeCamera: { ru: "Поворот по камере", en: "Rotates with camera", pl: "Obrót z kamerą", de: "Dreht mit der Kamera", cs: "Otáčí se s kamerou", pt: "Roda com a câmara", fr: "Tourne avec la caméra", it: "Ruota con la camera" },
    mapsModeNorth: { ru: "Север сверху", en: "North up", pl: "Północ u góry", de: "Norden oben", cs: "Sever nahoře", pt: "Norte para cima", fr: "Nord en haut", it: "Nord in alto" },
    mapsModeCar: { ru: "Поворот по машине", en: "Rotates with car", pl: "Obrót z autem", de: "Dreht mit dem Auto", cs: "Otáčí se s autem", pt: "Roda com o carro", fr: "Tourne avec la voiture", it: "Ruota con l’auto" },
    mapsLimit: { ru: "Ограничение скорости", en: "Speed limit", pl: "Ograniczenie prędkości", de: "Tempolimit", cs: "Rychlostní limit", pt: "Limite de velocidade", fr: "Limitation de vitesse", it: "Limite di velocità" },
    musicFolder: { ru: "Папка", en: "Folder", pl: "Folder", de: "Ordner", cs: "Složka", pt: "Pasta", fr: "Dossier", it: "Cartella" },
    appWeather: { ru: "Погода", en: "Weather", pl: "Pogoda", de: "Wetter", cs: "Počasí", pt: "Meteorologia", fr: "Météo", it: "Meteo" },
    wTimeTitle: { ru: "Время суток", en: "Time of day", pl: "Pora dnia", de: "Tageszeit", cs: "Denní doba", pt: "Hora do dia", fr: "Heure du jour", it: "Ora del giorno" },
    wFlow: { ru: "Ход времени", en: "Time flow", pl: "Upływ czasu", de: "Zeitablauf", cs: "Plynutí času", pt: "Passagem do tempo", fr: "Écoulement du temps", it: "Scorrere del tempo" },
    wPresets: { ru: "Пресеты", en: "Presets", pl: "Presety", de: "Voreinstellungen", cs: "Předvolby", pt: "Predefinições", fr: "Préréglages", it: "Preset" },
    wClear: { ru: "Ясно", en: "Clear", pl: "Pogodnie", de: "Klar", cs: "Jasno", pt: "Limpo", fr: "Dégagé", it: "Sereno" },
    wCloudy: { ru: "Облачно", en: "Cloudy", pl: "Pochmurno", de: "Bewölkt", cs: "Zataženo", pt: "Nublado", fr: "Nuageux", it: "Nuvoloso" },
    wRain: { ru: "Дождь", en: "Rain", pl: "Deszcz", de: "Regen", cs: "Déšť", pt: "Chuva", fr: "Pluie", it: "Pioggia" },
    wFog: { ru: "Туман", en: "Fog", pl: "Mgła", de: "Nebel", cs: "Mlha", pt: "Nevoeiro", fr: "Brouillard", it: "Nebbia" },
    wClouds: { ru: "Облака", en: "Clouds", pl: "Chmury", de: "Wolken", cs: "Mraky", pt: "Nuvens", fr: "Nuages", it: "Nuvole" },
    wWind: { ru: "Ветер", en: "Wind", pl: "Wiatr", de: "Wind", cs: "Vítr", pt: "Vento", fr: "Vent", it: "Vento" },
    unitKm: { ru: "км", en: "km", pl: "km", de: "km", cs: "km", pt: "km", fr: "km", it: "km" },
    mapsRoute: { ru: "Маршрут", en: "Route", pl: "Trasa", de: "Route", cs: "Trasa", pt: "Rota", fr: "Itinéraire", it: "Percorso" },
    mapsLoading: { ru: "Загрузка карты…", en: "Loading map…", pl: "Ładowanie mapy…", de: "Karte wird geladen…", cs: "Načítání mapy…", pt: "A carregar o mapa…", fr: "Chargement de la carte…", it: "Caricamento mappa…" },
    wNow: { ru: "Сейчас", en: "Now", pl: "Teraz", de: "Jetzt", cs: "Nyní", pt: "Agora", fr: "Maintenant", it: "Adesso" },
    musicRefreshShort: { ru: "Обновить", en: "Refresh", pl: "Odśwież", de: "Aktualisieren", cs: "Obnovit", pt: "Atualizar", fr: "Actualiser", it: "Aggiorna" },
    settingsSpatial: { ru: "Пространственный звук", en: "Spatial audio", pl: "Dźwięk przestrzenny", de: "Räumlicher Klang", cs: "Prostorový zvuk", pt: "Áudio espacial", fr: "Audio spatial", it: "Audio spaziale" },
    settingsSpatialHint: { ru: "Музыка играет из динамиков машины", en: "Music plays from the car speakers", pl: "Muzyka gra z głośników auta", de: "Musik kommt aus den Lautsprechern des Autos", cs: "Hudba hraje z reproduktorů auta", pt: "A música toca dos altifalantes do carro", fr: "La musique sort des haut-parleurs de la voiture", it: "La musica esce dagli altoparlanti dell'auto" },
    safariRole: { ru: "Автор мода BeamPhone", en: "Author of the BeamPhone mod", pl: "Autor modyfikacji BeamPhone", de: "Autor des BeamPhone-Mods", cs: "Autor módu BeamPhone", pt: "Autor do mod BeamPhone", fr: "Auteur du mod BeamPhone", it: "Autore della mod BeamPhone" },
    safariOpen: { ru: "Открыть Boosty", en: "Open Boosty", pl: "Otwórz Boosty", de: "Boosty öffnen", cs: "Otevřít Boosty", pt: "Abrir Boosty", fr: "Ouvrir Boosty", it: "Apri Boosty" },
    safariCopy: { ru: "Скопировать ссылку", en: "Copy link", pl: "Kopiuj link", de: "Link kopieren", cs: "Kopírovat odkaz", pt: "Copiar ligação", fr: "Copier le lien", it: "Copia link" },
    safariCopied: { ru: "Ссылка скопирована", en: "Link copied", pl: "Link skopiowany", de: "Link kopiert", cs: "Odkaz zkopírován", pt: "Ligação copiada", fr: "Lien copié", it: "Link copiato" },
    safariOpenFail: { ru: "Браузер не открылся. Ссылка скопирована, вставьте её в браузере", en: "Could not open the browser. The link was copied, paste it into your browser", pl: "Nie udało się otworzyć przeglądarki. Link skopiowano, wklej go w przeglądarce", de: "Browser konnte nicht geöffnet werden. Der Link wurde kopiert, füge ihn im Browser ein", cs: "Prohlížeč se nepodařilo otevřít. Odkaz je zkopírován, vložte ho do prohlížeče", pt: "Não foi possível abrir o navegador. A ligação foi copiada, cola-a no navegador", fr: "Impossible d'ouvrir le navigateur. Le lien est copié, collez-le dans votre navigateur", it: "Impossibile aprire il browser. Il link è stato copiato, incollalo nel browser" },
    safariOpening: { ru: "Открываю в браузере…", en: "Opening in your browser…", pl: "Otwieram w przeglądarce…", de: "Wird im Browser geöffnet…", cs: "Otevírám v prohlížeči…", pt: "A abrir no navegador…", fr: "Ouverture dans le navigateur…", it: "Apertura nel browser…" },
    safariScan: { ru: "Наведи камеру телефона", en: "Point your phone camera here", pl: "Skieruj aparat telefonu", de: "Richte deine Handykamera darauf", cs: "Namiř fotoaparát telefonu", pt: "Aponta a câmara do telemóvel", fr: "Pointez l'appareil photo de votre téléphone", it: "Inquadra con la fotocamera del telefono" },
    safariSupport: { ru: "Поддержать автора", en: "Support the author", pl: "Wesprzyj autora", de: "Den Autor unterstützen", cs: "Podpořit autora", pt: "Apoiar o autor", fr: "Soutenir l'auteur", it: "Sostieni l'autore" },
    safariSupportText: { ru: "На Boosty выходят новые идеи, обновления мода и исправления, а ещё там можно пообщаться с автором. Донаты помогают делать мод дальше.", en: "On Boosty you get new ideas, mod updates and fixes, and you can chat with the author. Donations help the mod keep growing.", pl: "Na Boosty pojawiają się nowe pomysły, aktualizacje moda i poprawki, a także można porozmawiać z autorem. Darowizny pomagają rozwijać moda.", de: "Auf Boosty gibt es neue Ideen, Mod-Updates und Fixes, außerdem kannst du mit dem Autor chatten. Spenden helfen, den Mod weiterzuentwickeln.", cs: "Na Boosty najdete nové nápady, aktualizace módu i opravy a můžete si popovídat s autorem. Dary pomáhají módu dál růst.", pt: "No Boosty há novas ideias, atualizações do mod e correções, e podes falar com o autor. Os donativos ajudam o mod a continuar a crescer.", fr: "Sur Boosty : nouvelles idées, mises à jour du mod et correctifs, et vous pouvez discuter avec l'auteur. Les dons aident le mod à continuer.", it: "Su Boosty trovi nuove idee, aggiornamenti della mod e correzioni, e puoi parlare con l'autore. Le donazioni aiutano la mod a crescere." },
    safariNews: { ru: "Новости", en: "News", pl: "Nowości", de: "Neuigkeiten", cs: "Novinky", pt: "Novidades", fr: "Nouveautés", it: "Novità" },
    safariNoNews: { ru: "Пока пусто", en: "Nothing here yet", pl: "Na razie pusto", de: "Noch nichts", cs: "Zatím nic", pt: "Ainda nada", fr: "Rien pour l'instant", it: "Ancora niente" },
    aboutAuthor: { ru: "Автор", en: "Author", pl: "Autor", de: "Autor", cs: "Autor", pt: "Autor", fr: "Auteur", it: "Autore" },
    musicFolderHint: { ru: "Путь скопирован: вставьте его в адресную строку Проводника. Если окно не открылось, нажмите «Папка» ещё раз (я пробую другой способ).", en: "Path copied: paste it into the Explorer address bar. If no window opened, press “Folder” again (it tries another method).", pl: "Ścieżka skopiowana: wklej ją w pasku adresu Eksploratora. Jeśli okno się nie otworzyło, naciśnij „Folder” jeszcze raz (próbuję innej metody).", de: "Pfad kopiert: füge ihn in die Adressleiste des Explorers ein. Falls kein Fenster aufging, tippe nochmal auf „Ordner“ (andere Methode).", cs: "Cesta zkopírována: vložte ji do adresního řádku Průzkumníka. Pokud se okno neotevřelo, klepněte na „Složka“ znovu (zkusím jiný způsob).", pt: "Caminho copiado: cola-o na barra de endereços do Explorador. Se nenhuma janela abriu, carrega em “Pasta” outra vez (tenta outro método).", fr: "Chemin copié : collez-le dans la barre d'adresse de l'Explorateur. Si aucune fenêtre ne s'est ouverte, appuyez encore sur « Dossier » (autre méthode).", it: "Percorso copiato: incollalo nella barra degli indirizzi di Esplora file. Se non si è aperta nessuna finestra, premi di nuovo «Cartella» (provo un altro metodo)." },
    appStream: { ru: "Стриминг", en: "Streaming", pl: "Streaming", de: "Streaming", cs: "Streaming", pt: "Streaming", fr: "Streaming", it: "Streaming" },
    appYMusic: { ru: "Я.Музыка", en: "Y.Music", pl: "Y.Muzyka", de: "Y.Musik", cs: "Y.Hudba", pt: "Y.Música", fr: "Y.Musique", it: "Y.Musica" },
    appSpotify: { ru: "Spotify", en: "Spotify", pl: "Spotify", de: "Spotify", cs: "Spotify", pt: "Spotify", fr: "Spotify", it: "Spotify" },
    appSoundCloud: { ru: "SoundCloud", en: "SoundCloud", pl: "SoundCloud", de: "SoundCloud", cs: "SoundCloud", pt: "SoundCloud", fr: "SoundCloud", it: "SoundCloud" },
    appVKMusic: { ru: "VK Музыка", en: "VK Music", pl: "VK Muzyka", de: "VK Musik", cs: "VK Hudba", pt: "VK Música", fr: "VK Musique", it: "VK Musica" },
    ymHeader: { ru: "Яндекс Музыка", en: "Yandex Music", pl: "Yandex Music", de: "Yandex Music", cs: "Yandex Music", pt: "Yandex Music", fr: "Yandex Music", it: "Yandex Music" },
    ymSharedToast: { ru: "Название трека скопировано", en: "Track title copied", pl: "Skopiowano tytuł utworu", de: "Titelname kopiert", cs: "Název skladby zkopírován", pt: "Título copiado", fr: "Titre copié", it: "Titolo copiato" },
    ymRepeatAll: { ru: "Повтор альбома", en: "Repeat album", pl: "Powtarzaj album", de: "Album wiederholen", cs: "Opakovat album", pt: "Repetir álbum", fr: "Répéter l'album", it: "Ripeti album" },
    ymRepeatOne: { ru: "Повтор трека (1)", en: "Repeat track (1)", pl: "Powtarzaj utwór (1)", de: "Titel wiederholen (1)", cs: "Opakovat skladbu (1)", pt: "Repetir faixa (1)", fr: "Répéter le titre (1)", it: "Ripeti brano (1)" },
    ymRepeatOff: { ru: "Повтор: Выкл", en: "Repeat: Off", pl: "Powtarzanie wył.", de: "Wiederholung aus", cs: "Opakování vyp.", pt: "Repetição desativada", fr: "Répétition désactivée", it: "Ripetizione disattivata" },
    ymVolumeToast: { ru: "Громкость ПК", en: "PC Volume", pl: "Głośność PC", de: "PC-Lautstärke", cs: "Hlasitost PC", pt: "Volume do PC", fr: "Volume PC", it: "Volume PC" },
    ymMutedToast: { ru: "Звук выключен (0%)", en: "Muted (0%)", pl: "Wyciszono (0%)", de: "Stumm (0%)", cs: "Ztlumeno (0%)", pt: "Sem som (0%)", fr: "Muet (0%)", it: "Muto (0%)" },
    ymConnectedToast: { ru: "✅ ПК подключён! Музыка синхронизирована", en: "✅ PC connected! Music synced", pl: "✅ Połączono z PC!", de: "✅ PC verbunden!", cs: "✅ PC připojeno!", pt: "✅ PC conectado!", fr: "✅ PC connecté !", it: "✅ PC connesso!" },
    ymBridgeWait: { ru: "Ожидание подключения ПК", en: "Waiting for PC connection", pl: "Oczekiwanie na PC", de: "Warte auf PC", cs: "Čekání na PC", pt: "Aguardando PC", fr: "En attente du PC", it: "In attesa del PC" },
    ymConnected: { ru: "ПК подключён · Играет", en: "PC Connected · Live", pl: "Most PC: Online", de: "PC-Brücke: Aktiv", cs: "Most PC: Online", pt: "Ponte PC: Ativo", fr: "Pont PC : Actif", it: "Ponte PC: Attivo" },
    ymIdleTitle: { ru: "Ожидание воспроизведения", en: "Waiting for playback", pl: "Oczekiwanie na odtwarzanie", de: "Warte auf Wiedergabe", cs: "Čekání na přehrávání", pt: "Aguardando reprodução", fr: "En attente de lecture", it: "In attesa di riproduzione" },
    ymIdleArtist: { ru: "Включите трек на ПК или откройте ⚙", en: "Play a track on PC or tap ⚙", pl: "Włącz utwór na PC lub kliknij ⚙", de: "Starte einen Track am PC oder tippe ⚙", cs: "Spusťte skladbu na PC nebo klepněte na ⚙", pt: "Toque uma faixa no PC ou abra ⚙", fr: "Lancez un titre sur PC ou touchez ⚙", it: "Avvia un brano su PC o tocca ⚙" },
    ymBridgeFolderHint: { ru: "Путь скопирован. Откройте папку (Win+E, Ctrl+V) и запустите Start_PC_Bridge.bat", en: "Path copied. Open the folder (Win+E, Ctrl+V) and run Start_PC_Bridge.bat" },
    mpSwitchShort: { ru: "Платформа", en: "Platform", pl: "Platforma", de: "Plattform", cs: "Platforma", pt: "Plataforma", fr: "Plateforme", it: "Piattaforma" },
    mpToHome: { ru: "‹ На стол", en: "‹ Home", pl: "‹ Ekran", de: "‹ Home", cs: "‹ Domů", pt: "‹ Início", fr: "‹ Accueil", it: "‹ Home" },
    mpCancel: { ru: "Отмена", en: "Cancel", pl: "Anuluj", de: "Abbrechen", cs: "Zrušit", pt: "Cancelar", fr: "Annuler", it: "Annulla" },
    mpChooseTitle: { ru: "Выберите дизайн плеера", en: "Choose Player Design", pl: "Wybierz wygląd odtwarzacza", de: "Player-Design wählen", cs: "Vyberte vzhled přehrávače", pt: "Escolha o design do leitor", fr: "Choisissez le design du lecteur", it: "Scegli il design del lettore" },
    mpChooseSub: { ru: "Универсальный музыкальный центр BeamPhone", en: "BeamPhone Universal Music Center", pl: "Uniwersalne centrum muzyczne BeamPhone", de: "BeamPhone Universal-Musikcenter", cs: "Univerzální hudební centrum BeamPhone", pt: "Centro musical universal BeamPhone", fr: "Centre musical universel BeamPhone", it: "Centro musicale universale BeamPhone" },
    mpExplain: {
      ru: "Выбор меняет только внешний вид приложения. Музыка воспроизводится через медиасессию Windows, поэтому можно использовать поддерживаемые музыкальные сервисы, браузер и другие совместимые проигрыватели.",
      en: "Your choice only changes the app's appearance. Music is played through the Windows media session, so you can use supported music services, a browser, and other compatible media players.",
      pl: "Wybór zmienia tylko wygląd aplikacji. Muzyka jest odtwarzana przez sesję multimedialną Windows, więc możesz korzystać z obsługiwanych serwisów muzycznych, przeglądarki i innych zgodnych odtwarzaczy.",
      de: "Deine Auswahl ändert nur das Aussehen der App. Die Musik läuft über die Windows-Mediensitzung, sodass du unterstützte Musikdienste, Browser und andere kompatible Player nutzen kannst.",
      cs: "Volba mění pouze vzhled aplikace. Hudba se přehrává přes mediální relaci Windows, takže můžete používat podporované hudební služby, prohlížeč a další kompatibilní přehrávače.",
      pt: "A escolha altera apenas a aparência da aplicação. A música é reproduzida através da sessão multimédia do Windows, permitindo usar serviços de música suportados, navegador e outros leitores compatíveis.",
      fr: "Ce choix modifie uniquement l'apparence de l'application. La musique passe par la session multimédia Windows, vous permettant d'utiliser les services musicaux pris en charge, un navigateur et d'autres lecteurs compatibles.",
      it: "La scelta modifica solo l'aspetto dell'app. La musica viene riprodotta tramite la sessione multimediale di Windows, quindi puoi usare i servizi musicali supportati, il browser e altri lettori compatibili."
    },
    mpSettingsTitle: { ru: "Настройки плеера", en: "Player Settings", pl: "Ustawienia odtwarzacza", de: "Player-Einstellungen", cs: "Nastavení přehrávače", pt: "Definições do leitor", fr: "Paramètres du lecteur", it: "Impostazioni lettore" },
    mpClose: { ru: "Закрыть", en: "Close", pl: "Zamknij", de: "Schließen", cs: "Zavřít", pt: "Fechar", fr: "Fermer", it: "Chiudi" },
    mpChangePlatform: { ru: "Изменить музыкальную платформу", en: "Change music platform", pl: "Zmień platformę muzyczną", de: "Musikplattform wechseln", cs: "Změnit hudební platformu", pt: "Mudar plataforma de música", fr: "Changer de plateforme musicale", it: "Cambia piattaforma musicale" },
    mpOpenWizard: { ru: "Мастер подключения ПК (5 шагов)", en: "PC Connection Wizard (5 steps)", pl: "Kreator połączenia PC (5 kroków)", de: "PC-Verbindungsassistent (5 Schritte)", cs: "Průvodce připojením PC (5 kroků)", pt: "Assistente de ligação PC (5 passos)", fr: "Assistant de connexion PC (5 étapes)", it: "Procedura connessione PC (5 passi)" },
    mpRepeatMode: { ru: "Режим повтора", en: "Repeat mode", pl: "Tryb powtarzania", de: "Wiederholungsmodus", cs: "Režim opakování", pt: "Modo de repetição", fr: "Mode de répétition", it: "Modalità ripetizione" },
    mpChangePlatformShort: { ru: "‹ Платформа", en: "‹ Platform", pl: "‹ Platforma", de: "‹ Plattform", cs: "‹ Platforma", pt: "‹ Plataforma", fr: "‹ Plateforme", it: "‹ Piattaforma" },
    mpSkipToPlayer: { ru: "К плееру ›", en: "To player ›", pl: "Do odtwarzacza ›", de: "Zum Player ›", cs: "Do přehrávače ›", pt: "Para o leitor ›", fr: "Vers le lecteur ›", it: "Al lettore ›" },
    tutBadge1: { ru: "ШАГ 1 ИЗ 5 · ПРИНЦИП РАБОТЫ", en: "STEP 1 OF 5 · HOW IT WORKS", pl: "KROK 1 Z 5 · JAK TO DZIAŁA", de: "SCHRITT 1 VON 5 · FUNKTIONSWEISE", cs: "KROK 1 Z 5 · JAK TO FUNGUJE", pt: "PASSO 1 DE 5 · COMO FUNCIONA", fr: "ÉTAPE 1 SUR 5 · FONCTIONNEMENT", it: "PASSO 1 DI 5 · COME FUNZIONA" },
    tutStep1Title: { ru: "Как работает музыкальный мост", en: "How the Windows Media Bridge works", pl: "Jak działa most muzyczny", de: "Wie die Musikbrücke funktioniert", cs: "Jak funguje hudební most", pt: "Como funciona a ponte musical", fr: "Comment fonctionne le pont musical", it: "Come funziona il ponte musicale" },
    tutStep1Desc: { ru: "BeamPhone получает название трека, обложку и таймлайн напрямую из системной медиасессии Windows 10/11 (GSMTC). Вы можете слушать музыку в Яндекс Музыке, Spotify, SoundCloud, VK Музыке, в браузере (Chrome, Edge, Firefox, Яндекс) или любом совместимом плеере на ПК.", en: "BeamPhone reads track title, cover art, and timeline directly from the Windows 10/11 system media session (GSMTC). Play music in Yandex Music, Spotify, SoundCloud, VK Music, any browser (Chrome, Edge, Firefox), or any compatible PC player.", pl: "BeamPhone pobiera tytuł, okładkę i czas z sesji multimedialnej Windows 10/11 (GSMTC). Odtwarzaj w Yandex Music, Spotify, SoundCloud, VK Music lub przeglądarce.", de: "BeamPhone liest Titel, Cover und Zeitachse direkt aus der Windows 10/11 Mediensitzung (GSMTC). Nutze Yandex Music, Spotify, SoundCloud, VK Music oder deinen Browser.", cs: "BeamPhone čte název skladby, obal a čas přímo ze systémové relace Windows 10/11 (GSMTC).", pt: "O BeamPhone lê o título, capa e tempo diretamente da sessão multimédia do Windows 10/11 (GSMTC).", fr: "BeamPhone lit le titre, la pochette et la progression depuis la session multimédia Windows 10/11 (GSMTC).", it: "BeamPhone legge titolo, copertina e timeline direttamente dalla sessione multimediale di Windows 10/11 (GSMTC)." },
    tutBadge2: { ru: "ШАГ 2 ИЗ 5 · ЗАПУСК МОСТА", en: "STEP 2 OF 5 · START THE BRIDGE", pl: "KROK 2 Z 5 · URUCHOM MOST", de: "SCHRITT 2 VON 5 · BRÜCKE STARTEN", cs: "KROK 2 Z 5 · SPUŠTĚNÍ MOSTU", pt: "PASSO 2 DE 5 · INICIAR PONTE", fr: "ÉTAPE 2 SUR 5 · LANCER LE PONT", it: "PASSO 2 DI 5 · AVVIA IL PONTE" },
    tutStep2Title: { ru: "Запустите мост на ПК", en: "Start the PC bridge" },
    tutStep2Desc: { ru: "Откройте папку моста кнопкой ниже и запустите Start_PC_Bridge.bat. Откроется окно: пока оно открыто, мост работает, закройте его, чтобы остановить. Само по себе ничего не устанавливается. Хотите, чтобы мост стартовал вместе с Windows, один раз запустите Autostart_ON.bat (отключается через Autostart_OFF.bat).", en: "Open the bridge folder below and run Start_PC_Bridge.bat. A window opens: the bridge works while it is open, close it to stop. Nothing is installed by itself. If you want it to start with Windows, run Autostart_ON.bat once (Autostart_OFF.bat undoes it)." },
    tutBtnFolder: { ru: "📁 Открыть папку моста", en: "📁 Open bridge folder", pl: "📁 Otwórz folder mostu", de: "📁 Brücken-Ordner öffnen", cs: "📁 Otevřít složku mostu", pt: "📁 Abrir pasta da ponte", fr: "📁 Ouvrir le dossier", it: "📁 Apri cartella ponte" },
    tutBadge3: { ru: "ШАГ 3 ИЗ 5 · ПРОВЕРКА СВЯЗИ", en: "STEP 3 OF 5 · VERIFY CONNECTION", pl: "KROK 3 Z 5 · SPRAWDŹ POŁĄCZENIE", de: "SCHRITT 3 VON 5 · VERBINDUNG PRÜFEN", cs: "KROK 3 Z 5 · KONTROLA SPOJENÍ", pt: "PASSO 3 DE 5 · VERIFICAR LIGAÇÃO", fr: "ÉTAPE 3 SUR 5 · VÉRIFIER CONNEXION", it: "PASSO 3 DI 5 · VERIFICA CONNESSIONE" },
    tutStep3Title: { ru: "Проверка подключения моста к игре", en: "Verify bridge connection to game", pl: "Sprawdź połączenie mostu z grą", de: "Brückenverbindung zum Spiel prüfen", cs: "Kontrola připojení mostu ke hře", pt: "Verificar ligação da ponte ao jogo", fr: "Vérifier la connexion du pont au jeu", it: "Verifica connessione del ponte al gioco" },
    tutStep3Desc: { ru: "Нажмите «Проверить подключение». Когда скрипт моста активен в Windows, первый индикатор выше загорится зелёным цветом.", en: "Press “Verify connection”. When the bridge script is running in Windows, the first status indicator above turns green.", pl: "Kliknij „Sprawdź połączenie”. Gdy most działa, pierwszy wskaźnik zaświeci się na zielono.", de: "Tippe auf „Verbindung prüfen“. Wenn die Brücke läuft, leuchtet die erste Anzeige grün.", cs: "Klepněte na „Zkontrolovat připojení“. Když most běží, první indikátor se rozsvítí zeleně.", pt: "Toque em «Verificar ligação». Quando a ponte estiver ativa, o primeiro indicador ficará verde.", fr: "Appuyez sur « Vérifier la connexion ». Lorsque le pont est actif, le premier voyant passe au vert.", it: "Premi «Verifica connessione». Quando il ponte è attivo, il primo indicatore diventa verde." },
    tutBtnCheck: { ru: "🔄 Проверить подключение", en: "🔄 Verify connection", pl: "🔄 Sprawdź połączenie", de: "🔄 Verbindung prüfen", cs: "🔄 Zkontrolovat připojení", pt: "🔄 Verificar ligação", fr: "🔄 Vérifier la connexion", it: "🔄 Verifica connessione" },
    tutBadge4: { ru: "ШАГ 4 ИЗ 5 · ЗАПУСК ТРЕКА НА ПК", en: "STEP 4 OF 5 · PLAY A TRACK ON PC", pl: "KROK 4 Z 5 · WŁĄCZ UTWÓR NA PC", de: "SCHRITT 4 VON 5 · TRACK AM PC STARTEN", cs: "KROK 4 Z 5 · SPUSŤTE SKLADBU", pt: "PASSO 4 DE 5 · TOCAR FAIXA NO PC", fr: "ÉTAPE 4 SUR 5 · LANCER UN TITRE", it: "PASSO 4 DI 5 · AVVIA UN BRANO" },
    tutStep4Title: { ru: "Включите любой трек на компьютере", en: "Start playing any track on your PC", pl: "Włącz dowolny utwór na komputerze", de: "Starte einen beliebigen Track am PC", cs: "Spusťte libovolnou skladbu na PC", pt: "Inicie qualquer faixa no computador", fr: "Lancez n'importe quel titre sur votre PC", it: "Avvia qualsiasi brano sul computer" },
    tutStep4Desc: { ru: "Запустите воспроизведение в вашем музыкальном сервисе или браузере. Звук воспроизводится на ПК, а BeamPhone отображает метаданные и управляет треками.", en: "Start playback in your music service or browser. Audio plays on your PC while BeamPhone displays live metadata and controls playback.", pl: "Uruchom odtwarzanie w serwisie muzycznym lub przeglądarce.", de: "Starte die Wiedergabe in deinem Musikdienst oder Browser.", cs: "Spusťte přehrávání ve své hudební službě nebo prohlížeči.", pt: "Inicie a reprodução no seu serviço de música ou navegador.", fr: "Lancez la lecture dans votre service musical ou navigateur.", it: "Avvia la riproduzione nel tuo servizio musicale o browser." },
    tutBadge5: { ru: "ШАГ 5 ИЗ 5 · ГОТОВО!", en: "STEP 5 OF 5 · ALL SET!", pl: "KROK 5 Z 5 · GOTOWE!", de: "SCHRITT 5 VON 5 · FERTIG!", cs: "KROK 5 Z 5 · HOTOVO!", pt: "PASSO 5 DE 5 · PRONTO!", fr: "ÉTAPE 5 SUR 5 · TERMINÉ !", it: "PASSO 5 DI 5 · PRONTO!" },
    tutStep5Title: { ru: "Настройка завершена", en: "Setup complete", pl: "Konfiguracja zakończona", de: "Einrichtung abgeschlossen", cs: "Nastavení dokončeno", pt: "Configuração concluída", fr: "Configuration terminée", it: "Configurazione completata" },
    tutStep5Desc: { ru: "При следующих запусках BeamNG.drive приложение сразу откроет выбранный вами плеер. Сменить платформу или снова открыть этот мастер можно в любой момент через кнопку ⚙ в правом верхнем углу.", en: "On future BeamNG.drive launches, the app opens your chosen player directly. You can switch platforms or reopen this wizard anytime via the ⚙ button in the top-right corner.", pl: "Przy kolejnych uruchomieniach aplikacja od razu otworzy wybrany odtwarzacz. Zmienić platformę możesz w każdej chwili przez przycisk ⚙.", de: "Beim nächsten Start öffnet die App direkt deinen gewählten Player. Über ⚙ oben rechts kannst du jederzeit die Plattform wechseln.", cs: "Při příštím spuštění aplikace rovnou otevře vybraný přehrávač. Změnit platformu můžete kdykoli přes tlačítko ⚙.", pt: "Nas próximas vezes, a app abrirá diretamente o leitor escolhido. Pode mudar de plataforma a qualquer momento no botão ⚙.", fr: "Aux prochains lancements, l'application ouvrira directement le lecteur choisi. Vous pouvez changer de plateforme via le bouton ⚙.", it: "Ai prossimi avvii l'app aprirà direttamente il lettore scelto. Puoi cambiare piattaforma in qualsiasi momento col pulsante ⚙." },
    tutPrev: { ru: "‹ Назад", en: "‹ Back", pl: "‹ Wstecz", de: "‹ Zurück", cs: "‹ Zpět", pt: "‹ Voltar", fr: "‹ Retour", it: "‹ Indietro" },
    tutNext: { ru: "Далее ›", en: "Next ›", pl: "Dalej ›", de: "Weiter ›", cs: "Další ›", pt: "Seguinte ›", fr: "Suivant ›", it: "Avanti ›" },
    tutStatusBridgeOk: { ru: "1. Мост Windows: запущен и работает ✓", en: "1. Windows Bridge: running & active ✓", pl: "1. Most Windows: działa ✓", de: "1. Windows-Brücke: aktiv ✓", cs: "1. Most Windows: běží ✓", pt: "1. Ponte Windows: ativa ✓", fr: "1. Pont Windows : actif ✓", it: "1. Ponte Windows: attivo ✓" },
    tutStatusBridgeWait: { ru: "1. Мост Windows: ожидание запуска (Шаг 2)", en: "1. Windows Bridge: waiting for start (Step 2)", pl: "1. Most Windows: oczekiwanie (Krok 2)", de: "1. Windows-Brücke: warte auf Start (Schritt 2)", cs: "1. Most Windows: čekání na spuštění (Krok 2)", pt: "1. Ponte Windows: aguardando início (Passo 2)", fr: "1. Pont Windows : en attente (Étape 2)", it: "1. Ponte Windows: in attesa (Passo 2)" },
    tutStatusMusicOk: { ru: "2. Медиасессия: играет", en: "2. Media session: playing", pl: "2. Sesja audio: gra", de: "2. Mediensitzung: spielt", cs: "2. Mediální relace: hraje", pt: "2. Sessão multimédia: a tocar", fr: "2. Session média : lecture", it: "2. Sessione media: riproduzione" },
    tutStatusMusicWait: { ru: "2. Медиасессия: включите трек на ПК (Шаг 4)", en: "2. Media session: play a track on PC (Step 4)", pl: "2. Sesja audio: włącz utwór na PC (Krok 4)", de: "2. Mediensitzung: starte einen Track am PC (Schritt 4)", cs: "2. Mediální relace: spusťte skladbu na PC (Krok 4)", pt: "2. Sessão multimédia: toque uma faixa no PC (Passo 4)", fr: "2. Session média : lancez un titre sur PC (Étape 4)", it: "2. Sessione media: avvia un brano su PC (Passo 4)" },
    tutBtnReady: { ru: "▶ Открыть плеер (ПК подключён!)", en: "▶ Open Player (PC Connected!)", pl: "▶ Otwórz odtwarzacz (Połączono!)", de: "▶ Player öffnen (PC verbunden!)", cs: "▶ Otevřít přehrávač (Připojeno!)", pt: "▶ Abrir leitor (PC ligado!)", fr: "▶ Ouvrir le lecteur (PC connecté !)", it: "▶ Apri lettore (PC connesso!)" },
    tutBtnSkip: { ru: "Открыть плеер", en: "Open Player", pl: "Otwórz odtwarzacz", de: "Player öffnen", cs: "Otevřít přehrávač", pt: "Abrir leitor", fr: "Ouvrir le lecteur", it: "Apri lettore" },
    tutCheckOkToast: { ru: "Мост подключён", en: "Bridge connected" },
    tutCheckWaitToast: { ru: "Мост пока не отвечает. Проверьте, что окно Start_PC_Bridge.bat открыто", en: "Bridge is not responding. Make sure the Start_PC_Bridge.bat window is open" },
    vkMyTracks: { ru: "Мои треки", en: "My tracks", pl: "Moje utwory", de: "Meine Tracks", cs: "Moje skladby", pt: "Minhas faixas", fr: "Mes titres", it: "I miei brani" },
    vkDownload: { ru: "Скачать", en: "Download", pl: "Pobierz", de: "Download", cs: "Stáhnout", pt: "Baixar", fr: "Télécharger", it: "Scarica" },
    vkPlaylist: { ru: "В плейлист", en: "To playlist", pl: "Do playlisty", de: "Zur Playlist", cs: "Do playlistu", pt: "Para playlist", fr: "Vers playlist", it: "Alla playlist" },
    vkMix: { ru: "Микс п...", en: "Track mix", pl: "Miks...", de: "Track-Mix", cs: "Mix...", pt: "Mix...", fr: "Mix...", it: "Mix..." },
    vkQueue: { ru: "Очередь", en: "Queue", pl: "Kolejka", de: "Warteschlange", cs: "Fronta", pt: "Fila", fr: "File", it: "Coda" },
    vkLyrics: { ru: "Текст", en: "Lyrics", pl: "Tekst", de: "Songtext", cs: "Text", pt: "Letra", fr: "Paroles", it: "Testo" },
    stSetTitle: { ru: "Плеер", en: "Player" },
    stDone: { ru: "Готово", en: "Done" },
    stSetStyle: { ru: "Оформление", en: "Style" },
    stSetBridge: { ru: "Подключение к ПК", en: "PC connection" },
    stSetRepeat: { ru: "Повтор", en: "Repeat" },
    stBack: { ru: "Назад", en: "Back" },
    stTitle: { ru: "Стриминг", en: "Streaming" },
    stSub: { ru: "Выберите оформление плеера", en: "Choose how the player looks" },
    stFoot: { ru: "Меняется только внешний вид. Музыка играет на вашем компьютере, а управлять ею можно отсюда.", en: "Only the look changes. Music plays on your computer and is controlled from here." },
    stStyle: { ru: "Оформление", en: "Style" },
    wzSkip: { ru: "Пропустить", en: "Skip" },
    wzTitle1: { ru: "Запустите мост", en: "Start the bridge" },
    wzBody1: { ru: "Откройте папку и дважды щёлкните Start_PC_Bridge.bat. Окно, которое появится, должно оставаться открытым.", en: "Open the folder and double-click Start_PC_Bridge.bat. The window that appears must stay open." },
    wzBtnFolder: { ru: "Открыть папку", en: "Open folder" },
    wzAutostart: { ru: "Чтобы не запускать мост каждый раз, один раз откройте Autostart_ON.bat.", en: "To skip this next time, run Autostart_ON.bat once." },
    wzTitle2: { ru: "Проверка связи", en: "Checking the connection" },
    wzBody2: { ru: "Телефон ищет мост на компьютере. Это занимает пару секунд.", en: "The phone is looking for the bridge on your computer. It takes a few seconds." },
    wzBtnCheck: { ru: "Проверить ещё раз", en: "Check again" },
    wzStatusWait: { ru: "Мост не найден", en: "Bridge not found" },
    wzStatusOk: { ru: "Мост подключён", en: "Bridge connected" },
    wzDiagFile: { ru: "Ищу файл: ", en: "Looking for: " },
    wzDiagStale: { ru: "устарел, мост не запущен", en: "outdated, bridge not running" },
    wzDiagMissing: { ru: "не найден", en: "not found" },
    wzTitle3: { ru: "Включите музыку", en: "Play something" },
    wzBody3: { ru: "Запустите любой трек на компьютере: в приложении или в браузере. Он сразу появится здесь.", en: "Play any track on your computer, in an app or in a browser. It shows up here right away." },
    wzStatusMusicWait: { ru: "Ожидание воспроизведения", en: "Waiting for playback" },
    wzNext: { ru: "Далее", en: "Continue" },
    wzOpenPlayer: { ru: "Открыть плеер", en: "Open player" },
    wzIRan: { ru: "Мост запущен", en: "The bridge is running" },
    ymEmptyCover: { ru: "Включите трек|в приложении или|в браузере на ПК", en: "Play a track|in an app or|in a browser on your PC" },
    appTelegram: { ru: "Telegram", en: "Telegram" },
    tgSub: { ru: "Официальный канал · t.me/beamphone", en: "Official channel · t.me/beamphone" },
    tgOpen: { ru: "Открыть канал", en: "Open channel" },
    tgCopy: { ru: "Копировать ссылку", en: "Copy link" },
    tgScan: { ru: "Наведите камеру телефона на QR-код", en: "Point your phone camera at the QR code" },
    tgF1: { ru: "Обновления первыми", en: "Updates first" },
    tgF1d: { ru: "Новые версии мода выходят в канале раньше всех", en: "New versions of the mod land in the channel before anywhere else" },
    tgF2: { ru: "Общение с автором", en: "Talk to the author" },
    tgF2d: { ru: "Задайте вопрос администратору напрямую", en: "Ask the admin directly" },
    tgF3: { ru: "Опросы", en: "Polls" },
    tgF3d: { ru: "Вы решаете, что добавить в следующих версиях", en: "You decide what gets added next" },
    tgF4: { ru: "Помощь с ошибками", en: "Help with problems" },
    tgF4d: { ru: "Решения частых проблем и поддержка", en: "Fixes for common problems and support" },
    crashTitle: { ru: "Похоже, вы попали в аварию.", en: "It looks like you've been in a crash.", pl: "Wygląda na to, że doszło do wypadku.", de: "Es sieht so aus, als hätten Sie einen Unfall gehabt.", cs: "Vypadá to, že došlo k nehodě.", pt: "Parece que sofreu um acidente.", fr: "Il semble que vous ayez eu un accident.", it: "Sembra che tu abbia avuto un incidente." },
    crashSub: { ru: "Телефон вызовет службу спасения 911, если вы не ответите.", en: "Your phone will call Emergency SOS if you don't respond.", pl: "Telefon zadzwoni na numer alarmowy, jeśli nie odpowiesz.", de: "Das Telefon ruft den Notruf an, wenn Sie nicht reagieren.", cs: "Telefon zavolá tísňovou linku, pokud nezareagujete.", pt: "O telefone ligará para o SOS se não responder.", fr: "Le téléphone appellera les secours si vous ne répondez pas.", it: "Il telefono chiamerà i soccorsi se non rispondi." },
    crashSubCount: { ru: "Вызов 911 через {n} с", en: "Calling emergency services in {n} s", pl: "Połączenie z numerem alarmowym za {n} s", de: "Notruf in {n} s", cs: "Tísňová linka za {n} s", pt: "A ligar para emergência em {n} s", fr: "Appel des secours dans {n} s", it: "Chiamata di emergenza tra {n} s" },
    crashCall: { ru: "Экстренный вызов", en: "Emergency Call", pl: "Połączenie alarmowe", de: "Notruf", cs: "Tísňové volání", pt: "Chamada de emergência", fr: "Appel d'urgence", it: "Chiamata di emergenza" },
    crashCancel: { ru: "Отмена", en: "Cancel", pl: "Anuluj", de: "Abbrechen", cs: "Zrušit", pt: "Cancelar", fr: "Annuler", it: "Annulla" },
    callCalling: { ru: "вызов…", en: "calling…", pl: "łączenie…", de: "Anruf…", cs: "volání…", pt: "a chamar…", fr: "appel…", it: "chiamata…" },
    callSpeaker: { ru: "Динамик", en: "Speaker", pl: "Głośnik", de: "Lautspr.", cs: "Reproduktor", pt: "Altifalante", fr: "Haut-parl.", it: "Altoparlante" },
    callMute: { ru: "Без звука", en: "Mute", pl: "Wycisz", de: "Stumm", cs: "Ztlumit", pt: "Silenciar", fr: "Secret", it: "Muto" },
    callAdd: { ru: "Добавить", en: "Add", pl: "Dodaj", de: "Hinzufügen", cs: "Přidat", pt: "Adicionar", fr: "Ajouter", it: "Aggiungi" },
    callKeypad: { ru: "Клавиши", en: "Keypad", pl: "Klawiatura", de: "Tastatur", cs: "Klávesnice", pt: "Teclado", fr: "Clavier", it: "Tastierino" },
    callEnd: { ru: "Конец", en: "End", pl: "Zakończ", de: "Beenden", cs: "Ukončit", pt: "Terminar", fr: "Fin", it: "Fine" },
    settingsCrash: { ru: "Обнаружение аварии", en: "Crash detection", pl: "Wykrywanie wypadku", de: "Unfallerkennung", cs: "Detekce nehody", pt: "Deteção de acidentes", fr: "Détection d'accident", it: "Rilevamento incidenti" },
    settingsCrashHint: { ru: "После сильного удара телефон вызовет помощь", en: "After a severe impact the phone calls for help", pl: "Po silnym uderzeniu telefon wezwie pomoc", de: "Nach einem schweren Aufprall ruft das Telefon Hilfe", cs: "Po silném nárazu telefon přivolá pomoc", pt: "Após um impacto forte o telefone chama ajuda", fr: "Après un choc violent, le téléphone appelle les secours", it: "Dopo un forte urto il telefono chiama aiuto" },
    settingsCrashTest: { ru: "Показать экран аварии", en: "Preview the crash screen", pl: "Podgląd ekranu wypadku", de: "Unfallbildschirm ansehen", cs: "Ukázat obrazovku nehody", pt: "Pré-visualizar o ecrã de acidente", fr: "Aperçu de l'écran d'accident", it: "Anteprima schermata incidente" }
  };

  function t(key) {
    var entry = I18N[key];
    if (!entry) return key;
    return entry[currentLang] || entry.en || entry.ru || key;
  }

  function applyTranslations() {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('[data-i18n]'), function (elx) {
      elx.textContent = t(elx.getAttribute('data-i18n'));
    });
  }

  var LANG_NAMES = { ru: 'Русский', en: 'English', pl: 'Polski', de: 'Deutsch', cs: 'Čeština', pt: 'Português', fr: 'Français', it: 'Italiano' };

  function setLanguage(code, persist) {
    if (SUPPORTED_LANGS.indexOf(code) === -1) code = 'en';
    currentLang = code;
    applyTranslations();
    applyMusicPlatformBrand(currentMusicPlatform);
    refreshDynamicTexts();
    if (persist && window.BeamPhone.bridge) window.BeamPhone.bridge.saveLanguage(code);
    updateLangSelection();
  }

  function refreshDynamicTexts() {
    if (!root) return;
    var sw = el('[data-bp="stopwatch-toggle"]');
    if (sw) sw.textContent = stopwatch.running ? t('btnPause') : t('btnStart');
    setTimerButtonLabel();
    updateLockDate();
    onTelemetry(lastTelemetry);
    if (lastLibraryStatus) renderTrackList(window.BeamPhone.audioPlayer.getState().playlist, lastLibraryStatus);
    renderDragyResults();
    if (dragyArmedPreset) {
      var titleEl = el('[data-bp="dragy-detail-title"]');
      if (titleEl) titleEl.textContent = presetTitle(dragyArmedPreset);
      var statusEl = el('[data-bp="dragy-detail-status"]');
      var timerEl = el('[data-bp="dragy-detail-timer"]');
      if (statusEl && timerEl && !dragyDetailRunning && timerEl.textContent === '0.0') {
        statusEl.textContent = t(dragyArmedPreset === 'r80_120' ? 'dragyRolling' : 'dragyReady');
      }
    }
  }

  function updateLangSelection() {
    if (!root) return;
    var nameEl = el('[data-bp="lang-current-name"]');
    if (nameEl) nameEl.textContent = LANG_NAMES[currentLang] || currentLang;
    Array.prototype.forEach.call(root.querySelectorAll('.bp-lang-option'), function (btn) {
      btn.classList.toggle('bp-lang-selected', btn.getAttribute('data-lang') === currentLang);
    });
  }

  // ------------------------------------------------------------------
  // Custom wallpaper/icon assets: if the mod creator drops files with the
  // documented names into wallpapers/ or icons/, we use them instead of the
  // built-in gradients/SVGs. Nothing breaks if the files are absent -- each
  // check just silently falls back to the default look.
  // ------------------------------------------------------------------

  var WALLPAPER_BASE = '/ui/modules/apps/BeamPhone/wallpapers/';
  var ICON_BASE = '/ui/modules/apps/BeamPhone/icons/';
  var WALLPAPER_KEYS = ['sunset', 'orbs', 'ocean', 'forest'];
  var ICON_KEYS = ['telegram', 'music', 'calculator', 'clock', 'settings', 'maps', 'notes', 'messages', 'safari', 'car', 'dragy', 'weather', 'phone', 'camera', 'uber', 'bank'];
  var customStyleEl = null;
  var appliedWallpaperRules = [];

  function checkImage(url) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(url); };
      img.onerror = function () { resolve(null); };
      img.src = url;
    });
  }

  // Is this picture bright? (looked at where the icon labels and clock sit)
  var wallpaperTone = {};
  function applyTone() {
    var phoneEl = el('[data-bp="phone"]');
    if (!phoneEl) return;
    var key = phoneEl.getAttribute('data-wallpaper');
    phoneEl.setAttribute('data-tone', wallpaperTone[key] || 'dark');
  }
  function measureTone(key, url) {
    var img = new Image();
    img.onload = function () {
      var tone = 'dark';
      try {
        var cv = document.createElement('canvas'); cv.width = 24; cv.height = 48;
        var cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, 24, 48);
        var px = cx.getImageData(0, 0, 24, 34).data, sum = 0, n = 0;
        for (var i = 0; i < px.length; i += 4) { sum += (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255; n++; }
        tone = (sum / n) > 0.6 ? 'light' : 'dark';
      } catch (e) { tone = 'dark'; }
      wallpaperTone[key] = tone;
      applyTone();
    };
    img.src = url;
  }

  function applyCustomWallpaper(key, url) {
    measureTone(key, url);
    appliedWallpaperRules.push(
      '.bp-phone[data-wallpaper="' + key + '"] .bp-wallpaper,' +
      '.bp-phone[data-wallpaper="' + key + '"] .bp-wallpaper-lock {' +
      'background-image:url(\'' + url + '\'); background-size:cover; background-position:center; }'
    );
    if (!customStyleEl) {
      customStyleEl = document.createElement('style');
      document.head.appendChild(customStyleEl);
    }
    customStyleEl.textContent = appliedWallpaperRules.join('\n');
    refreshClockGlass();
  }

  function applyCustomIcon(key, url) {
    (window.BeamPhone.customIcons = window.BeamPhone.customIcons || {})[key] = url;   // the taxi app and the bank show the same picture in their own screens
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('[data-icon-key="' + key + '"]'), function (span) {
      span.style.padding = '0';
      span.innerHTML = '<img src="' + url + '" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;" />';
    });
  }

  var PLATFORM_ICON_FILES = {
    yandex: ['yandex.png', 'ymusic.png'],
    spotify: ['spotify.png'],
    soundcloud: ['soundcloud.png'],
    vk: ['vk.png', 'vkmusic.png'],
    stream: ['stream.png'],
    ymusic: ['ymusic.png']
  };

  function probePlatformIcon(platKey, candidates, idx) {
    if (!candidates || idx >= candidates.length) return;
    checkImage(ICON_BASE + candidates[idx]).then(function (url) {
      if (url) {
        customPlatformIcons[platKey] = url;
        applyMusicPlatformBrand(currentMusicPlatform);
      } else {
        probePlatformIcon(platKey, candidates, idx + 1);
      }
    });
  }

  function loadCustomAssets() {
    WALLPAPER_KEYS.forEach(function (key, idx) {
      var n = idx + 1;
      checkImage(WALLPAPER_BASE + 'wallpaper' + n + '.jpg').then(function (url) {
        if (url) { applyCustomWallpaper(key, url); return; }
        checkImage(WALLPAPER_BASE + 'wallpaper' + n + '.png').then(function (url2) {
          if (url2) applyCustomWallpaper(key, url2);
        });
      });
    });
    ICON_KEYS.forEach(function (key) {
      checkImage(ICON_BASE + key + '.png').then(function (url) {
        if (url) applyCustomIcon(key, url);
      });
    });
    Object.keys(PLATFORM_ICON_FILES).forEach(function (platKey) {
      probePlatformIcon(platKey, PLATFORM_ICON_FILES[platKey], 0);
    });
  }

  // ------------------------------------------------------------------
  // Open/close + mount/unmount
  // ------------------------------------------------------------------

  function setOpen(open) {
    if (!root) return isOpen;
    isOpen = open;
    root.classList.toggle('bp-open', isOpen);
    if (isOpen) {
      if (window.BeamPhone.hardware) window.BeamPhone.hardware.onOpen();   // F3 always wakes the screen
      relock(); // always opens from the lock screen, per spec
      refreshClockGlass();
      // F3 off/on wipes every notification, like turning a real phone off and on
      if (window.BeamPhone.notifications) window.BeamPhone.notifications.clearAll();
      vsPrev = null;
      if (window.BeamPhone.island) window.BeamPhone.island.faceId(); // Face ID scan right as the phone wakes
      if (window.BeamPhone.bridge && window.BeamPhone.bridge.startVehWatch) window.BeamPhone.bridge.startVehWatch();
    } else {
      if (window.BeamPhone.hardware) window.BeamPhone.hardware.onClose();
      setTyping(false);
      crashCancel(); crashHangUp();
      if (window.BeamPhone.notifications) window.BeamPhone.notifications.clearAll();
      if (window.BeamPhone.island) window.BeamPhone.island.cancelFaceId();
      if (window.BeamPhone.bridge && window.BeamPhone.bridge.stopVehWatch) window.BeamPhone.bridge.stopVehWatch();
      if (window.BeamPhone.bridge) window.BeamPhone.bridge.stopTelemetryPolling();
      stopClockAppTicker();
    }
    return isOpen;
  }

  function toggleOpen() {
    return setOpen(!isOpen);
  }

  // ------------------------------------------------------------------
  // Opening / closing an app: the screen flies from / into its own home-screen icon.
  // Everything runs through the Web Animations API on one element (transform + clip-path + opacity), so
  // the page does not re-layout while it plays.
  // ------------------------------------------------------------------
  var APP_ICON_ATTR = {
    music: 'open-music', calculator: 'open-calculator', clock: 'open-clock', settings: 'open-settings',
    maps: 'open-maps', car: 'open-car', dragy: 'open-dragy', weather: 'open-weather', safari: 'open-safari',
    ymusic: 'open-ymusic', telegram: 'open-telegram',
    musicx: 'open-music', clockx: 'open-clock', notes: 'open-notes', phone: 'open-phone', uber: 'open-uber', bank: 'open-bank', career: 'open-career', tow: 'open-tow', dealership: 'open-dealership'
  };
  function homeUi(h) { return (h && h.querySelector('[data-bp="home-ui"]')) || h; }
  var FLY_MS = 380;
  var FLY_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

  // The home-indicator pill belongs to the app: while the app is dragged or flies to its icon, the pill gets the
  // very same transform (and the same origin, the bottom centre of the screen), so it shrinks and leaves with it.
  function pillEl() { return el('[data-bp="home-indicator-zone"] .bp-home-indicator'); }
  var pillOriginCache = '';
  function pillFollow(transform, opacity) {
    var pill = pillEl();
    if (!pill) return;
    if (transform == null) {                          // let go
      pill.style.transform = ''; pill.style.opacity = ''; pill.style.transition = ''; pill.style.transformOrigin = '';
      var zr = el('[data-bp="home-indicator-zone"]'); if (zr) zr.classList.remove('bp-indicator-paused');
      return;
    }
    if (!pillOriginCache) {
      var screen = el('.bp-screen'), pos = screen ? layoutPosIn(pill, screen) : null;
      if (pos) pillOriginCache = (screen.offsetWidth / 2 - pos[0]).toFixed(1) + 'px ' + (screen.offsetHeight - pos[1]).toFixed(1) + 'px';
    }
    pill.style.transition = 'none';
    pill.style.transformOrigin = pillOriginCache || '50% 100%';
    pill.style.transform = transform;
    if (opacity != null) pill.style.opacity = String(opacity);
  }

  // position of a node inside .bp-screen in layout pixels (not affected by the transforms in play)
  function layoutPosIn(node, rootNode) {
    var x = 0, y = 0, n = node, guard = 0;
    while (n && n !== rootNode && guard++ < 24) {
      x += n.offsetLeft; y += n.offsetTop;
      n = n.offsetParent;
    }
    return n === rootNode ? [x, y] : null;
  }

  // Where the app's screen has to end up so that it exactly covers its icon. The view's transform-origin is
  // the bottom centre (the drag CSS uses it), so the maths is done around that point.
  function iconFlight(name) {
    var attr = APP_ICON_ATTR[name];
    var screen = el('.bp-screen');
    var icon = attr ? el('[data-bp="' + attr + '"] .bp-icon') : null;
    if (!screen || !icon) return null;
    var W = screen.offsetWidth, H = screen.offsetHeight, iw = icon.offsetWidth;
    var pos = layoutPosIn(icon, screen);
    if (!W || !H || !iw || !pos) return null;
    var s = iw / W;
    var cx = pos[0] + iw / 2, cy = pos[1] + icon.offsetHeight / 2;
    var tx = cx - W / 2;
    var ty = cy - H + s * H / 2;
    var q = (H - W) / 2;           // the visible window of the screen is a W x W square, centred
    return {
      transform: 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) scale(' + s.toFixed(4) + ')',
      clip: 'inset(' + q.toFixed(1) + 'px 0px ' + q.toFixed(1) + 'px 0px round ' + (0.225 * W).toFixed(1) + 'px)'
    };
  }

  var FULL_CLIP = 'inset(0px 0px 0px 0px round 0px)';

  function flyPill(frames) {
    var pill = pillEl();
    if (!pill || !pill.animate) return null;
    pillFollow('none', null);
    var zone = el('[data-bp="home-indicator-zone"]'); if (zone) zone.classList.add('bp-indicator-paused');
    return pill.animate(frames, { duration: FLY_MS, easing: FLY_EASE, fill: 'forwards' });
  }

  function flyHomeOpen() {
    return el('[data-bp="view-home"]');
  }

  // app -> icon. `fromTransform` is whatever the finger left on the screen ('none' for the back button).
  function flyToIcon(view, home, flight, fromTransform, done) {
    if (!view.animate) { done(); return; }
    view.style.transformOrigin = '50% 100%';
    var anim = view.animate([
      { transform: fromTransform || 'none', clipPath: FULL_CLIP, opacity: 1, offset: 0 },
      { opacity: 1, offset: 0.55 },
      { transform: flight.transform, clipPath: flight.clip, opacity: 0, offset: 1 }
    ], { duration: FLY_MS, easing: FLY_EASE, fill: 'forwards' });
    var pillAnim = flyPill([
      { transform: fromTransform || 'none', opacity: 1, offset: 0 },
      { opacity: 1, offset: 0.55 },
      { transform: flight.transform, opacity: 0, offset: 1 }
    ]);
    if (home) {
      homeUi(home).style.transition = 'transform ' + FLY_MS + 'ms ' + FLY_EASE;
      homeUi(home).style.transform = 'scale(1)';
    }
    var finished = false;
    function end() { if (finished) return; finished = true; try { anim.cancel(); } catch (e) {} if (pillAnim) { try { pillAnim.cancel(); } catch (e2) {} } pillFollow(null); done(); }
    anim.onfinish = end;
    setTimeout(end, FLY_MS + 120);   // safety net: never leave the phone stuck mid-animation
  }

  // icon -> app
  function flyFromIcon(view, home, flight, done) {
    if (!view.animate) { done(); return; }
    view.style.transformOrigin = '50% 100%';
    view.classList.add('bp-view-releasing');
    var anim = view.animate([
      { transform: flight.transform, clipPath: flight.clip, opacity: 0, offset: 0 },
      { opacity: 1, offset: 0.25 },
      { transform: 'none', clipPath: FULL_CLIP, opacity: 1, offset: 1 }
    ], { duration: FLY_MS, easing: FLY_EASE, fill: 'forwards' });
    var pillAnim = flyPill([
      { transform: flight.transform, opacity: 0, offset: 0 },
      { opacity: 1, offset: 0.25 },
      { transform: 'none', opacity: 1, offset: 1 }
    ]);
    if (home) {
      var hu = homeUi(home);
      hu.style.transition = 'none';
      hu.style.transform = 'scale(1)';
      void home.offsetWidth;
      hu.style.transition = 'transform ' + FLY_MS + 'ms ' + FLY_EASE;
      hu.style.transform = 'scale(0.94)';
    }
    var finished = false;
    function end() { if (finished) return; finished = true; try { anim.cancel(); } catch (e) {} if (pillAnim) { try { pillAnim.cancel(); } catch (e2) {} } pillFollow(null); done(); }
    anim.onfinish = end;
    setTimeout(end, FLY_MS + 120);
  }

  var flying = false;

  function openApp(name) {
    name = viewAlias(name);
    var home = flyHomeOpen();
    var flight = (!flying && currentView === 'home' && !isLocked) ? iconFlight(name) : null;
    if (!flight || !home) { showView(name); return; }
    flying = true;
    showView(name);
    var view = el('[data-bp="view-' + name + '"]');
    if (!view) { flying = false; return; }
    home.classList.add('bp-peek-home');
    flyFromIcon(view, home, flight, function () {
      view.classList.remove('bp-view-releasing');
      view.style.transformOrigin = '';
      home.classList.remove('bp-peek-home');
      homeUi(home).style.transform = '';
      homeUi(home).style.transition = '';
      flying = false;
    });
  }

  // back button: same flight as the swipe, starting from the resting position
  function closeAppAnimated() {
    var name = currentView;
    if (name === 'home' || flying) { if (name !== 'home') return; showView('home'); return; }
    var view = el('[data-bp="view-' + name + '"]');
    var home = flyHomeOpen();
    if (!view || !home) { showView('home'); return; }
    // the home screen is display:none while an app is open, and a hidden icon has no position:
    // let it peek out first, then measure the icon
    home.classList.add('bp-peek-home');
    var flight = iconFlight(name);
    if (!flight) { home.classList.remove('bp-peek-home'); showView('home'); return; }
    flying = true;
    view.classList.add('bp-view-releasing');
    homeUi(home).style.transition = 'none';
    homeUi(home).style.transform = 'scale(0.94)';
    void home.offsetWidth;
    flyToIcon(view, home, flight, 'none', function () {
      showView('home');
      view.classList.remove('bp-view-releasing');
      view.style.transformOrigin = '';
      home.classList.remove('bp-peek-home');
      homeUi(home).style.transform = '';
      homeUi(home).style.transition = '';
      flying = false;
    });
  }

  // blurred copy of the wallpaper behind every view: when an app shrinks or the home screen is scaled
  // down, what shows at the edges is the wallpaper, never the black phone body
  function initBackdrop() {
    var screen = el('.bp-screen');
    if (!screen || screen.querySelector('.bp-screen-bd')) return;
    var bd = document.createElement('div');
    bd.className = 'bp-wallpaper bp-screen-bd';
    bd.setAttribute('aria-hidden', 'true');
    screen.insertBefore(bd, screen.firstChild);
  }

  // ------------------------------------------------------------------
  // App kit: the redesigned apps (Phone, Notes, Clock, Music) and the Control Center live in their own files and
  // plug in here. Each registers itself in BeamPhone.apps = [{ mount(core), onShow(name, prev), onEnv(data) }].
  // ------------------------------------------------------------------
  // Mouse dragging that works the way the rest of this phone does it (mousedown here, mousemove / mouseup on the
  // whole document). BeamNG's embedded browser delivers plain mouse events, so pointer events are not relied on.
  function mouseDrag(el, h) {
    el.addEventListener('mousedown', function (ev) {
      if (ev.button !== 0) return;
      if (h.down && h.down(ev) === false) return;
      var x0 = ev.clientX, y0 = ev.clientY;
      function mv(e) { if (h.move) h.move(e, e.clientX - x0, e.clientY - y0); }
      function up(e) {
        document.removeEventListener('mousemove', mv, true);
        document.removeEventListener('mouseup', up, true);
        if (h.up) h.up(e, e.clientX - x0, e.clientY - y0);
      }
      document.addEventListener('mousemove', mv, true);
      document.addEventListener('mouseup', up, true);
      ev.preventDefault();
    });
  }

  function forEachApp(hook, a, b) {
    var list = window.BeamPhone.apps || [];
    for (var i = 0; i < list.length; i++) {
      try { if (list[i][hook]) list[i][hook](a, b); } catch (e) { if (window.console) console.error('[BeamPhone] ' + hook + ' failed', e); }
    }
  }

  var core = {
    el: function (sel) { return el(sel); },
    root: function () { return root; },
    t: function (k) { return t(k); },
    lang: function () { return currentLang; },
    addI18n: function (obj) { for (var k in obj) I18N[k] = obj[k]; },
    showView: showView,
    openApp: openApp,
    closeApp: closeAppAnimated,
    currentView: function () { return currentView; },
    isLocked: function () { return isLocked; },
    setText: setTextIfDiff,
    copyText: function (s) { copyText(s); },
    startCall: function (number) { return phoneStartCall(number); },
    drag: mouseDrag,
    mediaControls: function () { return activeControls(); },
    mediaState: function () { return pickMediaState(lastLocalState); },
    onMediaChange: function (fn) { mediaListeners.push(fn); },
    wake: function () { if (!isOpen) setOpen(true); else if (window.BeamPhone.hardware) window.BeamPhone.hardware.wake(true); },
    relock: relock,
    isOpen: function () { return isOpen; },
    translate: function (node) {
      Array.prototype.forEach.call(node.querySelectorAll('[data-i18n]'), function (n) { n.textContent = t(n.getAttribute('data-i18n')); });
    },
    // a new full-screen view inside the phone screen
    addView: function (name, html, iconAttr) {
      var screen = el('.bp-screen');
      var existing = el('[data-bp="view-' + name + '"]');
      if (!screen) return null;
      if (existing) return existing;
      var div = document.createElement('div');
      div.className = 'bp-view bp-view-' + name;
      div.setAttribute('data-bp', 'view-' + name);
      div.innerHTML = html;
      screen.insertBefore(div, el('[data-bp="crash"]') || null);
      if (VIEW_NAMES.indexOf(name) < 0) VIEW_NAMES.push(name);
      if (iconAttr) APP_ICON_ATTR[name] = iconAttr;
      core.translate(div);
      return div;
    },
    // a floating layer above the views (Control Center, alarm ringing): not a view, never part of navigation
    addLayer: function (name, html) {
      var screen = el('.bp-screen');
      if (!screen) return null;
      var existing = el('[data-bp="layer-' + name + '"]');
      if (existing) return existing;
      var div = document.createElement('div');
      div.className = 'bp-layer bp-layer-' + name;
      div.setAttribute('data-bp', 'layer-' + name);
      div.innerHTML = html;
      screen.insertBefore(div, el('[data-bp="crash"]') || null);
      core.translate(div);
      return div;
    }
  };
  var mediaListeners = [];

  // Keyboard: a text field in the phone (search, notes, labels) must get the keys, not the car. While one has focus
  // the game is told to give the keyboard to the UI, and the keys do not bubble up to anything that listens on the page.
  var typingOn = false;
  function isTextTarget(n) {
    if (!n || !n.tagName) return false;
    if (n.tagName === 'TEXTAREA' || n.isContentEditable) return true;
    if (n.tagName === 'INPUT') { var tp = (n.type || 'text').toLowerCase(); return tp === 'text' || tp === 'search' || tp === 'number' || tp === 'tel' || tp === 'url' || tp === ''; }
    return false;
  }
  function setTyping(on) {
    if (typingOn === on) return;
    typingOn = on;
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.setTyping) window.BeamPhone.bridge.setTyping(on);
  }
  function wireTyping() {
    root.addEventListener('focusin', function (ev) { if (isTextTarget(ev.target)) setTyping(true); });
    root.addEventListener('focusout', function () {
      setTimeout(function () { if (!isTextTarget(document.activeElement)) setTyping(false); }, 0);
    });
    ['keydown', 'keyup', 'keypress'].forEach(function (type) {
      root.addEventListener(type, function (ev) { if (isTextTarget(ev.target)) ev.stopPropagation(); });
    });
  }

  function mountExtraApps() { wireTyping(); forEachApp('mount', core); }

  // Liquid Glass: bake real refraction into the surfaces that sit directly on the wallpaper (see js/glass.js)
  function initGlass() {
    var G = window.BeamPhone.glass;
    if (!G || !root) return;
    var dock = el('.bp-dock');
    if (dock) G.attach(dock, 'dock');
    root.querySelectorAll('.bp-mini-player').forEach(function (n) { G.attach(n, 'widget'); });
    root.querySelectorAll('.bp-lock-shortcut').forEach(function (n) { G.attach(n, 'button'); });
    var lb = el('.bp-lock-bottom');
    if (lb) G.watch(lb);
    var ls = el('.bp-lockscreen');
    if (ls) G.watch(ls);
  }

  function forceTeardown() {
    stopFitWatcher();
    if (clockTimer) clearInterval(clockTimer);
    if (breathTimer) { clearInterval(breathTimer); breathTimer = null; }
    stopClockAppTicker();
    if (window.BeamPhone.bridge) window.BeamPhone.bridge.stopTelemetryPolling();
    if (window.BeamPhone.bridge && window.BeamPhone.bridge.stopVehWatch) window.BeamPhone.bridge.stopVehWatch();
    if (window.BeamPhone.island) window.BeamPhone.island.detach();
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
    currentContainer = null;
    trackListDelegationWired = false;
    lastRenderedTrackListSignature = null;
  }

  function mount(container) {
    // The game re-links the widget when a menu, the map or the pause screen comes and goes: the phone must come back exactly as it
    // was (locked or not, the same app), so the state is taken before the old DOM goes and put on the new one.
    var keepLocked = isLocked, keepView = currentView;
    if (root) {
      // A phone DOM already exists from an earlier mount. BeamNG appears to
      // re-link this directive periodically during normal play (e.g. on
      // camera view changes) without a clean destroy first -- trying to
      // preserve/relocate the old DOM risks it ending up parented inside an
      // already-detached container (invisible, unclickable, but still
      // "working" internally, which is exactly the kind of silent failure
      // that's impossible to diagnose from the outside). Tearing down and
      // rebuilding fresh here is simpler and always correct.
      console.log('[BeamPhone] mount(): a previous instance existed, rebuilding fresh');
      forceTeardown();
      isLocked = keepLocked;
    }
    currentContainer = container;
    buildDom(container);
    // The game can re-link the widget while the phone is open: the fresh DOM
    // must follow the module state, otherwise isOpen stays true while the new
    // root is hidden and F3 "closes" an already invisible phone.
    if (root) root.classList.toggle('bp-open', isOpen);
    if (window.BeamPhone.notifications) {
      window.BeamPhone.notifications.attach(el('.bp-screen'), el('[data-bp="lock-notifs"]'), {
        getScale: uiScale,
        isLocked: function () { return isLocked; },
        t: t,
        onOpen: function (app) {
          if (isLocked) unlock();
          if (app === 'car') showView('car');
          else if (app && el('[data-bp="view-' + app + '"]')) showView(app);
        }
      });
    }
    initGlass();
    vsPrev = null;
    markLocked(keepLocked);
    if (!keepLocked) {
      var lk0 = el('[data-bp="lockscreen"]'); if (lk0) lk0.classList.add('bp-lockscreen-hidden');
      var ind0 = el('[data-bp="home-indicator-zone"]'); if (ind0) ind0.classList.remove('bp-indicator-breathing');
    }
    if (window.BeamPhone.island) {
      window.BeamPhone.island.attach(el('[data-bp="island"]'), {
        A: function () { return activeControls(); },
        getScale: uiScale,
        defaultCover: DEFAULT_COVER_SVG,
        icons: { prev: W_ICON_PREV, play: W_ICON_PLAY, pause: W_ICON_PAUSE, next: W_ICON_NEXT }
      });
      window.BeamPhone.island.setContext({ locked: isLocked, view: currentView });
      if (window.BeamPhone.audioPlayer) window.BeamPhone.island.update(window.BeamPhone.audioPlayer.getState());
    }
    loadCustomAssets();
    applyTranslations();
    applyMusicPlatformBrand(currentMusicPlatform);
    updateLangSelection();
    refreshDynamicTexts();
    showView((!keepLocked && keepView && el('[data-bp="view-' + keepView + '"]')) ? keepView : 'home'); // the app that was open, or the home screen under the lock screen
    renderPlayerState(window.BeamPhone.audioPlayer.getState());
    if (lastLibraryStatus) renderTrackList(window.BeamPhone.audioPlayer.getState().playlist, lastLibraryStatus);
    onTelemetry(lastTelemetry);
    if (window.BeamPhone.yandexMusic) renderYandexState(window.BeamPhone.yandexMusic.getState());
    if (currentMusicPlatform && window.BeamPhone.bridge && window.BeamPhone.bridge.setYandexWatch) {
      window.BeamPhone.bridge.setYandexWatch(true);   // only once the user has picked a platform
    }
  }

  function unmount(container) {
    // Only tear the phone down if the widget being removed is the one that
    // actually hosts it right now. Removing an inert leftover/duplicate
    // widget must NOT kill the phone for everyone else.
    if (container && currentContainer && container !== currentContainer) {
      console.log('[BeamPhone] unmount(): an inactive duplicate widget was removed, phone stays put');
      return;
    }
    forceTeardown();
  }

  window.BeamPhone.ui = {
    mount: mount,
    unmount: unmount,
    toggleOpen: toggleOpen,
    renderPlayerState: renderPlayerState,
    onLibraryUpdated: onLibraryUpdated,
    onTelemetry: onTelemetry,
    onVehState: onVehState,
    onEnv: onEnv,
    onNaviData: onNaviData,
    onPose: onPose,
    onCamera: onCamera,
    onOpenUrl: onOpenUrl,
    onFolder: onFolder,
    onMapDirty: onMapDirty,
    onRouteData: onRouteData,
    onActionResult: onActionResult,
    onStreamsUpdate: onStreamsUpdate,
    onTorqueCurve: onTorqueCurve,
    onPrefs: onPrefs,
    onCrash: crashOnCrash,
    onCrashDismiss: crashDismiss,
    __crashTiming: crashT,
    renderYandexState: renderYandexState,
    onYandexBridge: onYandexBridge
  };
})();
