// BeamPhone (c) 2026 ASPEE - https://boosty.to/aspee/donate - All rights reserved.
// Do not re-upload, redistribute or reuse without permission. See LICENSE.txt. [BP-ASPEE-A364B58F7647]
// BeamPhone :: js/navMap.js
//
// The phone's map renderer. Everything is drawn as VECTORS straight from the
// level's road graph on every frame, so lines stay razor sharp at any zoom
// (the old engine pre-rendered one big bitmap and scaled it, which is what
// looked pixelated). The map turns with the game CAMERA like the new stock
// minimap, not with the car.
//
// Feeding it (all from ui.js):
//   setRoads(nodes)        road graph { id: { pos:[x,y], radius, links:{ id2:{drivability} } } }
//   setRoute(flatXY)       active GPS route [x1,y1,x2,y2,...] (or [] / null)
//   setPose(p)             car { x, y, dx, dy, vx, vy } (~30 Hz)
//   setCamera(fx, fy)      camera forward vector (world X/Y)
//   setTheme('dark'|'light'), zoomBy(f), setMode('camera'|'car'|'north'), recenter()

(function () {
  window.BeamPhone = window.BeamPhone || {};

  var CELL = 400; // spatial bucket size, metres

  // ---- visual styles -------------------------------------------------
  // tier 0 = tracks, 1 = side roads, 2 = main roads. wMin/wMax are in CSS px, wM is metres.
  var THEMES = {
    dark: {
      bg: '#16181d',
      tiers: [
        { cas: '#101216', fill: '#2a2d34', wM: 3.2, wMin: 1.6, wMax: 8 },
        { cas: '#101216', fill: '#383c45', wM: 6.5, wMin: 2.6, wMax: 16 },
        { cas: '#0c0e11', fill: '#59606f', wM: 9.5, wMin: 3.6, wMax: 24 }
      ],
      casExtra: 1.6,
      route: '#2f8cff', routeCas: '#ffffff', routePassed: 'rgba(47,140,255,0.32)',
      chevron: 'rgba(255,255,255,0.92)', halo: 'rgba(10,132,255,0.20)', car: '#0a84ff', carEdge: '#ffffff'
    },
    light: {
      bg: '#ebe9e3',
      tiers: [
        { cas: '#d8d4ca', fill: '#f5f3ee', wM: 3.2, wMin: 1.6, wMax: 8 },
        { cas: '#d0ccc1', fill: '#ffffff', wM: 6.5, wMin: 2.6, wMax: 16 },
        { cas: '#e0b45f', fill: '#fbd98a', wM: 9.5, wMin: 3.6, wMax: 24 }
      ],
      casExtra: 1.6,
      route: '#1d7bff', routeCas: '#ffffff', routePassed: 'rgba(29,123,255,0.30)',
      chevron: 'rgba(255,255,255,0.95)', halo: 'rgba(10,132,255,0.18)', car: '#0a84ff', carEdge: '#ffffff'
    }
  };

  var S = {
    canvas: null, ctx: null, host: null, uiScaleFn: null,
    cssW: 0, cssH: 0, k: 1,
    theme: 'dark',
    roads: null,           // { cells: { key: [Float32Array x3 tiers... as arrays] } }
    roadsVer: 0,
    route: null,           // Float64Array [x,y,...]
    routeCum: null,        // cumulative length per point
    routeIdx: 0,
    routeVer: 0,
    pose: null,            // latest raw car pose
    cam: { fx: 0, fy: 1, stamp: 0, theta: 0, has: false },
    mode: 'camera',        // camera | car | north
    follow: true,
    zoom: 1,               // user zoom multiplier
    zoomShown: 1,
    view: { x: 0, y: 0, theta: 0, scale: 1.4, init: false },
    pan: { x: 0, y: 0 },   // free-look centre when follow = false
    disp: null,            // smoothed car position
    raf: 0, lastTs: 0,
    onChange: null,
    lastScaleInfoAt: 0
  };

  var BASE_SCALE = 1.45;   // px per metre at zoom 1 and standing still
  var ZMIN = 0.07, ZMAX = 7;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function changed() { S.forceDraw = true; if (S.onChange) S.onChange(); }

  // ---- road graph -> bucketed Path2D-ready segments -----------------------
  function setRoads(nodes) {
    S.roads = null;
    S.roadsVer++;
    if (!nodes) return;
    var cells = {};
    var ids = Object.keys(nodes);
    var count = 0;
    for (var i = 0; i < ids.length; i++) {
      var a = nodes[ids[i]];
      if (!a || !a.pos) continue;
      var links = a.links || {};
      var lk = Object.keys(links);
      for (var j = 0; j < lk.length; j++) {
        var b = nodes[lk[j]];
        if (!b || !b.pos) continue;
        var dr = links[lk[j]] && typeof links[lk[j]].drivability === 'number' ? links[lk[j]].drivability : 1;
        var radius = ((a.radius || 3) + (b.radius || 3)) / 2;
        var tier = dr < 0.45 ? 0 : (dr < 0.85 || radius < 3.2 ? 1 : 2);
        // very wide asphalt is a main road even when its drivability is a bit lower
        if (tier === 1 && radius >= 5.5 && dr >= 0.6) tier = 2;
        var x1 = a.pos[0], y1 = a.pos[1], x2 = b.pos[0], y2 = b.pos[1];
        var len = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1));
        var n = Math.max(1, Math.ceil(len / (CELL / 2)));
        for (var s = 0; s < n; s++) {
          var ax = x1 + (x2 - x1) * s / n, ay = y1 + (y2 - y1) * s / n;
          var bx = x1 + (x2 - x1) * (s + 1) / n, by = y1 + (y2 - y1) * (s + 1) / n;
          var key = Math.floor((ax + bx) / 2 / CELL) + ',' + Math.floor((ay + by) / 2 / CELL);
          var cell = cells[key];
          if (!cell) cell = cells[key] = { segs: [[], [], []], paths: null, ver: 0 };
          cell.segs[tier].push(ax, ay, bx, by);
          count++;
        }
      }
    }
    S.roads = { cells: cells, count: count };
  }

  function cellPath(cell, tier) {
    if (!cell.paths) cell.paths = [null, null, null];
    var p = cell.paths[tier];
    if (p) return p;
    var arr = cell.segs[tier];
    if (!arr.length) { cell.paths[tier] = false; return false; }
    p = new Path2D();
    for (var i = 0; i < arr.length; i += 4) { p.moveTo(arr[i], arr[i + 1]); p.lineTo(arr[i + 2], arr[i + 3]); }
    cell.paths[tier] = p;
    return p;
  }

  // ---- route ------------------------------------------------------------
  function setRoute(flat) {
    S.routeVer++;
    S.routeIdx = 0;
    if (!flat || flat.length < 4) { S.route = null; S.routeCum = null; changed(); return; }
    var n = Math.floor(flat.length / 2);
    var r = new Float64Array(n * 2), cum = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      r[i * 2] = flat[i * 2]; r[i * 2 + 1] = flat[i * 2 + 1];
      if (i > 0) {
        var dx = r[i * 2] - r[i * 2 - 2], dy = r[i * 2 + 1] - r[i * 2 - 1];
        cum[i] = cum[i - 1] + Math.sqrt(dx * dx + dy * dy);
      }
    }
    S.route = r; S.routeCum = cum;
    changed();
  }

  // nearest route vertex to (x,y); incremental window search with a full-scan fallback
  function updateRouteIdx(x, y) {
    var r = S.route;
    if (!r) return;
    var n = r.length / 2;
    function d2(i) { var dx = r[i * 2] - x, dy = r[i * 2 + 1] - y; return dx * dx + dy * dy; }
    var best = S.routeIdx, bd = d2(best);
    var lo = Math.max(0, best - 25), hi = Math.min(n - 1, best + 60);
    for (var i = lo; i <= hi; i++) { var d = d2(i); if (d < bd) { bd = d; best = i; } }
    if (bd > 60 * 60) { // lost it (new route / teleport): scan everything
      for (var j = 0; j < n; j++) { var dj = d2(j); if (dj < bd) { bd = dj; best = j; } }
    }
    S.routeIdx = best;
  }

  function routeInfo() {
    if (!S.route) return null;
    var n = S.route.length / 2;
    var total = S.routeCum[n - 1];
    var remaining = Math.max(0, total - S.routeCum[S.routeIdx]);
    return { remaining: remaining, total: total, done: remaining < 12 };
  }

  // ---- live input -------------------------------------------------------
  function setPose(p) {
    if (!p) return;
    S.pose = { x: p.x, y: p.y, dx: p.dx, dy: p.dy, vx: p.vx || 0, vy: p.vy || 0, stamp: Date.now() };
  }

  function setCamera(fx, fy) {
    var l = Math.sqrt(fx * fx + fy * fy);
    if (l < 0.08) return; // looking straight down: heading undefined, keep the last one
    S.cam.fx = fx / l; S.cam.fy = fy / l; S.cam.stamp = Date.now(); S.cam.has = true;
  }

  // ---- public controls ----------------------------------------------------
  function zoomBy(f) {
    S.zoom = clamp(S.zoom * f, ZMIN, ZMAX);
    S.lastScaleInfoAt = Date.now();
    changed();
  }
  function setMode(m) { S.mode = m; changed(); }
  function cycleMode() { setMode(S.mode === 'camera' ? 'north' : (S.mode === 'north' ? 'car' : 'camera')); }
  function recenter() { S.follow = true; changed(); }
  function setTheme(name) { S.theme = THEMES[name] ? name : 'dark'; changed(); }

  // a drag of the map by (dx, dy) CSS pixels
  function panBy(dx, dy) {
    var v = S.view, c = Math.cos(v.theta), s = Math.sin(v.theta), sc = v.scale;
    // inverse of the projection: the world delta that moves the map by (dx, dy) CSS px
    var X = (c * dx - s * dy) / sc;
    var Y = -(s * dx + c * dy) / sc;
    if (S.follow) { S.pan.x = v.x; S.pan.y = v.y; S.follow = false; }
    S.pan.x -= X; S.pan.y -= Y;
    changed();
  }

  // nice round scale-bar value for ~64 CSS px
  function scaleInfo() {
    var m = 64 / S.view.scale;
    var steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
    var pick = steps[0];
    for (var i = 0; i < steps.length; i++) { if (steps[i] <= m) pick = steps[i]; }
    return { meters: pick, px: pick * S.view.scale };
  }

  // ---- canvas sizing --------------------------------------------------------
  function resize() {
    if (!S.canvas || !S.host) return false;
    var w = S.host.clientWidth, h = S.host.clientHeight;
    if (!w || !h) return false;
    var us = S.uiScaleFn ? S.uiScaleFn() : 1;
    var k = Math.max(1, (window.devicePixelRatio || 1) * us);
    k = Math.min(k, 2);                                    // 2x is plenty for a 330 px phone; 3x cost 2.25x the pixels
    if (w !== S.cssW || h !== S.cssH || Math.abs(k - S.k) > 0.01) {
      S.cssW = w; S.cssH = h; S.k = k;
      S.canvas.width = Math.round(w * k);
      S.canvas.height = Math.round(h * k);
      S.canvas.style.width = w + 'px';
      S.canvas.style.height = h + 'px';
    }
    return true;
  }

  // ---- frame ---------------------------------------------------------------
  function angDiff(a, b) { return ((a - b + 540) % 360) - 180; }

  function step(dt) {
    var now = Date.now();
    var p = S.pose;
    // car position: dead-reckon with the real velocity, then ease toward it
    if (p) {
      var age = Math.min(0.25, (now - p.stamp) / 1000);
      var tx = p.x + p.vx * age, ty = p.y + p.vy * age;
      if (!S.disp || Math.abs(tx - S.disp.x) + Math.abs(ty - S.disp.y) > 80) {
        S.disp = { x: tx, y: ty, hx: p.dx, hy: p.dy };
      } else {
        var k = 1 - Math.exp(-dt / 0.05);
        S.disp.x += (tx - S.disp.x) * k;
        S.disp.y += (ty - S.disp.y) * k;
        S.disp.hx += (p.dx - S.disp.hx) * (1 - Math.exp(-dt / 0.08));
        S.disp.hy += (p.dy - S.disp.hy) * (1 - Math.exp(-dt / 0.08));
      }
    }
    var spd = p ? Math.sqrt(p.vx * p.vx + p.vy * p.vy) : 0;

    // heading the map turns to
    var targetTheta;
    var camFresh = S.cam.has && (now - S.cam.stamp) < 1500;
    if (S.mode === 'north') targetTheta = 0;
    else if (S.mode === 'camera' && camFresh) targetTheta = Math.atan2(S.cam.fx, S.cam.fy);
    else if (S.disp) targetTheta = Math.atan2(S.disp.hx, S.disp.hy);
    else targetTheta = 0;
    var v = S.view;
    if (!v.init) { v.theta = targetTheta; }
    var dth = ((targetTheta - v.theta + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    v.theta += dth * (1 - Math.exp(-dt / 0.10));

    // zoom: smooth the user's zoom, and zoom out a little with speed (like the stock minimap)
    S.zoomShown += (S.zoom - S.zoomShown) * (1 - Math.exp(-dt / 0.12));
    var speedF = S.follow ? clamp(1.22 - spd / 48, 0.46, 1.22) : 1;
    var targetScale = BASE_SCALE * S.zoomShown * speedF;
    v.scale = v.init ? v.scale + (targetScale - v.scale) * (1 - Math.exp(-dt / 0.5)) : targetScale;

    // centre
    if (S.follow && S.disp) {
      v.x = S.disp.x; v.y = S.disp.y;
    } else if (!S.follow) {
      v.x = S.pan.x; v.y = S.pan.y;
    }
    if (S.disp) v.init = true;
    if (S.disp) updateRouteIdx(S.disp.x, S.disp.y);
  }

  function draw() {
    var c = S.ctx;
    if (!c) return;
    var th = THEMES[S.theme] || THEMES.dark;
    var W = S.cssW, H = S.cssH, k = S.k, v = S.view;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = th.bg;
    c.fillRect(0, 0, S.canvas.width, S.canvas.height);
    if (!v.init && !S.pan.x && !S.pan.y) return;

    var heading = S.follow && S.mode !== 'north';
    var ox = W / 2, oy = heading ? H * 0.66 : H / 2;
    var cs = Math.cos(v.theta), sn = Math.sin(v.theta), sc = v.scale;
    // world -> CSS px
    var A = sc * cs, B = -sc * sn, C = -sc * sn, D = -sc * cs;
    var E = ox - A * v.x - C * v.y, F = oy - B * v.x - D * v.y;
    function px(x, y) { return [A * x + C * y + E, B * x + D * y + F]; }

    // ---- roads -----------------------------------------------------------
    var R = Math.sqrt(W * W + H * H) / sc;                 // metres from pivot to the farthest corner
    var cx0 = Math.floor((v.x - R) / CELL), cx1 = Math.floor((v.x + R) / CELL);
    var cy0 = Math.floor((v.y - R) / CELL), cy1 = Math.floor((v.y + R) / CELL);
    var visible = [];
    if (S.roads) {
      for (var gx = cx0; gx <= cx1; gx++) {
        for (var gy = cy0; gy <= cy1; gy++) {
          var cell = S.roads.cells[gx + ',' + gy];
          if (cell) visible.push(cell);
        }
      }
    }
    c.setTransform(A * k, B * k, C * k, D * k, E * k, F * k);
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (var t = 0; t < 3; t++) {
      if (t === 0 && sc < 0.28) continue;          // dirt tracks are sub-pixel when zoomed far out: skip them
      var tier = th.tiers[t];
      var wpx = clamp(tier.wM * sc, tier.wMin, tier.wMax);
      for (var pass = 0; pass < 2; pass++) {
        c.strokeStyle = pass === 0 ? tier.cas : tier.fill;
        c.lineWidth = (pass === 0 ? wpx + th.casExtra * 2 : wpx) / sc;
        for (var q = 0; q < visible.length; q++) {
          var path = cellPath(visible[q], t);
          if (path) c.stroke(path);
        }
      }
    }

    // ---- route -----------------------------------------------------------
    var r = S.hideRoute ? null : S.route;      // the taxi app can hide the game's own route while it draws its own
    if (r) {
      var n = r.length / 2, idx = S.routeIdx;
      var rw = clamp(6.2, 4, 9);
      c.setTransform(k, 0, 0, k, 0, 0);
      c.lineCap = 'round'; c.lineJoin = 'round';
      // what is already behind us
      if (idx > 0) {
        c.beginPath();
        var q0 = px(r[0], r[1]); c.moveTo(q0[0], q0[1]);
        for (var i = 1; i <= idx; i++) { var qq = px(r[i * 2], r[i * 2 + 1]); c.lineTo(qq[0], qq[1]); }
        c.strokeStyle = th.routePassed; c.lineWidth = rw; c.stroke();
      }
      // what is ahead: white casing, then the blue line
      c.beginPath();
      var s0 = S.disp ? px(S.disp.x, S.disp.y) : px(r[idx * 2], r[idx * 2 + 1]);
      c.moveTo(s0[0], s0[1]);
      for (var j = idx; j < n; j++) { var qj = px(r[j * 2], r[j * 2 + 1]); c.lineTo(qj[0], qj[1]); }
      c.strokeStyle = th.routeCas; c.globalAlpha = 0.95; c.lineWidth = rw + 3.4; c.stroke();
      c.globalAlpha = 1;
      c.strokeStyle = th.route; c.lineWidth = rw; c.stroke();
      // direction chevrons
      var acc = 22, prev = s0;
      c.fillStyle = th.chevron;
      for (var m = idx; m < n; m++) {
        var cur = px(r[m * 2], r[m * 2 + 1]);
        var segLen = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
        if (segLen < 0.01) { prev = cur; continue; }
        var ux = (cur[0] - prev[0]) / segLen, uy = (cur[1] - prev[1]) / segLen;
        var pos = acc;
        while (pos <= segLen) {
          var cxp = prev[0] + ux * pos, cyp = prev[1] + uy * pos;
          if (cxp > -10 && cxp < W + 10 && cyp > -10 && cyp < H + 10) {
            var ang = Math.atan2(uy, ux);
            c.save(); c.translate(cxp, cyp); c.rotate(ang);
            c.beginPath(); c.moveTo(3.8, 0); c.lineTo(-2.6, -3.7); c.lineTo(-0.9, 0); c.lineTo(-2.6, 3.7); c.closePath(); c.fill();
            c.restore();
          }
          pos += 34;
        }
        acc = pos - segLen;
        prev = cur;
      }
      // destination pin
      var end = px(r[(n - 1) * 2], r[(n - 1) * 2 + 1]);
      if (end[0] > -20 && end[0] < W + 20 && end[1] > -30 && end[1] < H + 30) drawPin(c, end[0], end[1]);
    }

    // ---- extra lines (the taxi app draws the drive to the drop-off in green) -------------------------
    c.setTransform(k, 0, 0, k, 0, 0);
    if (S.lines && S.lines.length) {
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (var li = 0; li < S.lines.length; li++) {
        var ln = S.lines[li], pp = ln.pts || [];
        if (pp.length < 4) continue;
        c.beginPath();
        for (var q = 0; q + 1 < pp.length; q += 2) { var pq = px(pp[q], pp[q + 1]); if (q === 0) c.moveTo(pq[0], pq[1]); else c.lineTo(pq[0], pq[1]); }
        c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = (ln.width || 5) + 3; c.stroke();
        c.strokeStyle = ln.color || '#30d158'; c.lineWidth = ln.width || 5; c.stroke();
      }
    }
    // ---- extra markers (the taxi app shows pick-up and drop-off before there is a route) ------------
    c.setTransform(k, 0, 0, k, 0, 0);
    if (S.markers && S.markers.length) {
      for (var mi = 0; mi < S.markers.length; mi++) {
        var mk = S.markers[mi], mp = px(mk.x, mk.y);
        if (mp[0] > -20 && mp[0] < W + 20 && mp[1] > -30 && mp[1] < H + 30) drawPin(c, mp[0], mp[1], mk.color, mk.label);
      }
    }
    // ---- the car -----------------------------------------------------------
    if (S.disp) {
      var cp = px(S.disp.x, S.disp.y);
      var rel = Math.atan2(S.disp.hx, S.disp.hy) - v.theta;
      drawCar(c, cp[0], cp[1], rel, th);
    }
    // compass hint is drawn by the UI layer
  }

  function drawPin(c, x, y, color, label) {
    c.save();
    c.translate(x, y);
    c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = 6; c.shadowOffsetY = 2;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-3, -7, -11, -12, -11, -20);
    c.arc(0, -20, 11, Math.PI, 0, false);
    c.bezierCurveTo(11, -12, 3, -7, 0, 0);
    c.closePath();
    c.fillStyle = color || '#ff3b30'; c.fill();
    c.shadowColor = 'transparent';
    c.lineWidth = 1.6; c.strokeStyle = '#ffffff'; c.stroke();
    if (label) { c.fillStyle = '#ffffff'; c.font = '700 12px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 0, -19.5); }
    else { c.beginPath(); c.arc(0, -20, 4.2, 0, Math.PI * 2); c.fillStyle = '#ffffff'; c.fill(); }
    c.restore();
  }

  function drawCar(c, x, y, rel, th) {
    c.save();
    c.translate(x, y);
    // soft halo
    c.beginPath(); c.arc(0, 0, 22, 0, Math.PI * 2); c.fillStyle = th.halo; c.fill();
    c.rotate(rel);
    c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 8; c.shadowOffsetY = 2;
    // Apple-style navigation arrow
    c.beginPath();
    c.moveTo(0, -14);
    c.quadraticCurveTo(2.2, -13, 9.6, 10.6);
    c.quadraticCurveTo(10.4, 13.4, 7.6, 12.4);
    c.lineTo(0, 8.6);
    c.lineTo(-7.6, 12.4);
    c.quadraticCurveTo(-10.4, 13.4, -9.6, 10.6);
    c.quadraticCurveTo(-2.2, -13, 0, -14);
    c.closePath();
    c.fillStyle = th.car; c.fill();
    c.shadowColor = 'transparent';
    c.lineWidth = 2.4; c.strokeStyle = th.carEdge; c.lineJoin = 'round'; c.stroke();
    c.restore();
  }

  // Draw only when the picture can actually have changed, and at most ~40 times a second:
  // the map used to repaint the whole canvas every display frame, even standing still.
  var MIN_FRAME_MS = 24;
  function signature() {
    var v = S.view, d = S.disp, p = S.pose;
    return [v.x.toFixed(2), v.y.toFixed(2), v.theta.toFixed(4), v.scale.toFixed(4),
      d ? d.x.toFixed(2) + d.y.toFixed(2) + d.hx.toFixed(3) + d.hy.toFixed(3) : '-',
      S.routeIdx, S.routeVer, S.roadsVer, S.theme, S.k, S.cssW, S.cssH, v.init ? 1 : 0, p ? 1 : 0].join('|');
  }
  function frame(ts) {
    S.raf = requestAnimationFrame(frame);
    if (S.lastDrawTs && ts - S.lastDrawTs < MIN_FRAME_MS) return;
    var dt = Math.min(0.1, Math.max(0.001, (ts - (S.lastTs || ts)) / 1000));
    S.lastTs = ts;
    if (!resize()) return;
    step(dt);
    var sig = signature();
    if (sig === S.lastSig && !S.forceDraw) return;
    S.lastSig = sig; S.forceDraw = false; S.lastDrawTs = ts;
    draw();
  }

  function attach(canvas, host, uiScaleFn) {
    S.canvas = canvas; S.host = host; S.uiScaleFn = uiScaleFn || null;
    S.ctx = canvas.getContext('2d', { alpha: false });
    S.cssW = 0; S.cssH = 0;
  }
  function start() { if (!S.raf && S.ctx) { S.lastTs = 0; S.raf = requestAnimationFrame(frame); } }
  function stop() { if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; } }

  window.BeamPhone.navMap = {
    attach: attach, start: start, stop: stop,
    setMarkers: function (list) { S.markers = list || []; changed(); },
    setLines: function (list) { S.lines = list || []; changed(); },
    setHideRoute: function (on) { S.hideRoute = !!on; changed(); },
    // show a whole area: centre it, fix north up and zoom so the box fits the map
    fitBounds: function (x0, y0, x1, y1) {
      var w = Math.max(60, x1 - x0), h = Math.max(60, y1 - y0), W = S.cssW || 274, H = S.cssH || 168;
      var scale = Math.min(W / (w * 1.35), H / (h * 1.35));
      S.mode = 'north'; S.follow = false;
      S.pan.x = (x0 + x1) / 2; S.pan.y = (y0 + y1) / 2;
      S.zoom = clamp(scale / BASE_SCALE, ZMIN, ZMAX); S.zoomShown = S.zoom;
      S.view.init = true; S.view.scale = BASE_SCALE * S.zoom; S.view.x = S.pan.x; S.view.y = S.pan.y;
      changed();
    },
    setRoads: setRoads, setRoute: setRoute, setPose: setPose, setCamera: setCamera,
    setTheme: setTheme, setMode: setMode, cycleMode: cycleMode, recenter: recenter,
    zoomBy: zoomBy, panBy: panBy, routeInfo: routeInfo, scaleInfo: scaleInfo,
    state: function () { return { mode: S.mode, follow: S.follow, theta: S.view.theta, zoom: S.zoom, hasRoads: !!S.roads, hasPose: !!S.pose, hasRoute: !!S.route, theme: S.theme }; },
    set onChange(fn) { S.onChange = fn; },
    // exposed for headless tests
    _frame: function (dt) { if (!resize()) return; step(dt || 0.016); draw(); }
  };
})();
