(function (global) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Cream Fairytale Christmas — FX, Fireworks & 3D Sky Text Renderer
  // ---------------------------------------------------------------------------

  function getDefaultCC() {
    return global.CreamChristmas || {};
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function wrapCoord(val, span, pad) {
    if (span <= 0) return val;
    return (((val + pad) % span) + span) % span - pad;
  }

  function smoothstep(edge0, edge1, x) {
    if (edge0 === edge1) return x >= edge1 ? 1 : 0;
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function easeOutCubic(t) {
    t = clamp(t, 0, 1);
    var inv = 1 - t;
    return 1 - inv * inv * inv;
  }

  function easeOutQuad(t) {
    t = clamp(t, 0, 1);
    return 1 - (1 - t) * (1 - t);
  }

  function easeInOutSine(t) {
    t = clamp(t, 0, 1);
    return -(Math.cos(Math.PI * t) - 1) / 2;
  }

  function hexToRgb(hex) {
    if (Array.isArray(hex)) return [hex[0] | 0, hex[1] | 0, hex[2] | 0];
    var clean = String(hex || '#ffffff').replace('#', '').trim();
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    var n = parseInt(clean, 16);
    if (isNaN(n)) return [255, 255, 255];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgba(color, alpha) {
    var rgb = Array.isArray(color) ? color : hexToRgb(color);
    var a = clamp(alpha === undefined ? 1 : alpha, 0, 1);
    return 'rgba(' + (rgb[0] | 0) + ',' + (rgb[1] | 0) + ',' + (rgb[2] | 0) + ',' + a.toFixed(4) + ')';
  }

  function lerpRgb(a, b, t) {
    var u = clamp(t, 0, 1);
    return [
      Math.round(a[0] + (b[0] - a[0]) * u),
      Math.round(a[1] + (b[1] - a[1]) * u),
      Math.round(a[2] + (b[2] - a[2]) * u)
    ];
  }

  function createRng(seed) {
    var s = (seed >>> 0) || 1337;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function drawFourPointStar(ctx, x, y, r, rot) {
    var inner = r * 0.28;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(inner, -inner);
    ctx.lineTo(r, 0);
    ctx.lineTo(inner, inner);
    ctx.lineTo(0, r);
    ctx.lineTo(-inner, inner);
    ctx.lineTo(-r, 0);
    ctx.lineTo(-inner, -inner);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Evaluate cubic Bezier position and tangent
  function evalCubicBezier(p0, p1, p2, p3, t) {
    var u = 1 - t;
    var uu = u * u;
    var tt = t * t;
    var uuu = uu * u;
    var ttt = tt * t;

    var x = uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x;
    var y = uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y;

    var dx = 3 * uu * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * tt * (p3.x - p2.x);
    var dy = 3 * uu * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * tt * (p3.y - p2.y);

    var ddx = 6 * u * (p2.x - 2 * p1.x + p0.x) + 6 * t * (p3.x - 2 * p2.x + p1.x);
    var ddy = 6 * u * (p2.y - 2 * p1.y + p0.y) + 6 * t * (p3.y - 2 * p2.y + p1.y);

    return { x: x, y: y, dx: dx, dy: dy, ddx: ddx, ddy: ddy };
  }

  // Rounded 5-pointed storybook star path matching tree topper silhouette
  function traceRoundedStarPath(ctx, cx, cy, outerR, innerR) {
    var pts = new Array(10);
    for (var i = 0; i < 10; i++) {
      var ang = -Math.PI / 2 + i * (Math.PI / 5);
      var rad = (i % 2 === 0) ? outerR : innerR;
      pts[i] = {
        x: cx + Math.cos(ang) * rad,
        y: cy + Math.sin(ang) * rad
      };
    }

    ctx.beginPath();
    for (var j = 0; j < 10; j++) {
      var prev = pts[(j + 9) % 10];
      var curr = pts[j];
      var next = pts[(j + 1) % 10];
      var cornerRound = (j % 2 === 0) ? 0.26 : 0.22;
      var inX = lerp(curr.x, prev.x, cornerRound);
      var inY = lerp(curr.y, prev.y, cornerRound);
      var outX = lerp(curr.x, next.x, cornerRound);
      var outY = lerp(curr.y, next.y, cornerRound);

      if (j === 0) {
        ctx.moveTo(inX, inY);
      } else {
        ctx.lineTo(inX, inY);
      }
      ctx.quadraticCurveTo(curr.x, curr.y, outX, outY);
    }
    ctx.closePath();
  }

  // ---------------------------------------------------------------------------
  // FxRenderer Class
  // ---------------------------------------------------------------------------
  function FxRenderer(CC) {
    this.cc = CC || getDefaultCC();
    this.math = this.cc.math || {};
    this.timeline = this.cc.TIMELINE || {
      ACT1_END: 2.96,
      SKY_TEXT_START: 26.95,
      SKY_TEXT_FULL: 27.98
    };

    this.w = 1280;
    this.h = 720;
    this.dpr = 1;
    this.quality = (this.cc.QUALITY && this.cc.QUALITY.high) || {
      maxDpr: 2,
      snowScale: 1.0,
      fwParticleScale: 1.0,
      maxFwParticles: 1650
    };

    this.snowMultiplier = 1.0;
    this.snowflakes = [];
    this.burstFlakes = [];
    this.candyMotes = [];
    this._snowRng = createRng(20261224);
    this._snowSprites = null;
    this._cachedSnowKey = '';

    this.shells = [];
    this.fwParticles = [];
    this.skyHazes = [];
    this._fwSeedCounter = 101;
    this._maxBurstFlakes = 280;
    this._maxCandyMotes = 42;

    this.trailStars = [];
    this._trailEmitAccum = 0;
    this._arrivalBurstDone = false;
    this._lastStoryTime = 0;
    this._lastWishStarState = null;
    this._frostingGustTimer = 5.5 + Math.random() * 4.0;
    this._candyClusterTimer = 3.2 + Math.random() * 3.0;

    this.skyText = '';
    this.skyTextText = '';
    this.skyTextValue = '';
    this.skyTextMode = 'calligraphy';
    this.skyTextPoints = [];
    this.skyTextAspect = 3.8;
    this._skySheenCanvas = null;
    this._skyMaskCanvas = null;
    this._skySheenKey = '';
    this._skyTextInitialized = false;

    var defaultSkyText = (this.cc.DEFAULT_COPY && this.cc.DEFAULT_COPY.skyText) || '圣诞快乐';
    this._initSnow();
    this.setSkyText(defaultSkyText);
    this._skyTextInitialized = true;
  }

  FxRenderer.prototype._getTheme = function (theme) {
    if (theme) return theme;
    if (this.cc.THEMES && this.cc.THEMES.gingerbread) return this.cc.THEMES.gingerbread;
    return {
      snow: ['#fff9ef', '#fcecd8'],
      fireworks: {
        willow: '#f6d893',
        peony: '#e99ab0',
        chrysanthemum: '#f0be67',
        strobe: '#e4edf8',
        heart: '#ec9d9b'
      },
      skyText: {
        core: '#ffeab8',
        mid: '#f2c66d',
        shadow: '#d99b44'
      }
    };
  };

  FxRenderer.prototype.resize = function (w, h, dpr, quality) {
    var prevW = this.w || w || 1280;
    var prevH = this.h || h || 720;
    this.w = Math.max(1, w || 1280);
    this.h = Math.max(1, h || 720);
    this.dpr = clamp(dpr || 1, 1, 3);
    if (quality) {
      this.quality = quality;
    }

    // Remap existing snowflakes proportionally so resize is visually seamless
    var sx = this.w / prevW;
    var sy = this.h / prevH;
    for (var i = 0; i < this.snowflakes.length; i++) {
      this.snowflakes[i].x *= sx;
      this.snowflakes[i].y *= sy;
    }
    for (var j = 0; j < this.burstFlakes.length; j++) {
      this.burstFlakes[j].x *= sx;
      this.burstFlakes[j].y *= sy;
    }
    this._rebalanceSnow();
  };

  FxRenderer.prototype.reset = function () {
    this.shells.length = 0;
    this.fwParticles.length = 0;
    this.skyHazes.length = 0;
    this.trailStars.length = 0;
    this.burstFlakes.length = 0;
    this.candyMotes.length = 0;
    this._trailEmitAccum = 0;
    this._arrivalBurstDone = false;
    this._lastStoryTime = 0;
    this._lastWishStarState = null;
    this._frostingGustTimer = 5.5 + Math.random() * 4.0;
    this._candyClusterTimer = 3.2 + Math.random() * 3.0;
    this._rebalanceSnow();
  };

  // ---------------------------------------------------------------------------
  // 1. Multi-Depth Fluffy Cream Snowflakes
  // ---------------------------------------------------------------------------
  FxRenderer.prototype._targetAmbientSnowCount = function () {
    var qScale = (this.quality && this.quality.snowScale) || 1.0;
    return Math.max(24, Math.round(118 * qScale * this.snowMultiplier));
  };

  FxRenderer.prototype._spawnFlake = function (randomY, isBurst, burstIndex) {
    var rng = this._snowRng;
    var planeRoll = rng();
    var plane;
    if (isBurst) {
      plane = planeRoll < 0.18 ? 0 : (planeRoll < 0.62 ? 1 : 2);
    } else {
      plane = planeRoll < 0.42 ? 0 : (planeRoll < 0.80 ? 1 : 2);
    }

    var radius, speedY, alpha, swayAmp, swayFreq, depth;
    if (plane === 0) {
      // Far tiny soft cream dots
      radius = lerp(1.1, 2.2, rng());
      speedY = lerp(15, 27, rng());
      alpha = lerp(0.24, 0.45, rng());
      swayAmp = lerp(6, 14, rng());
      swayFreq = lerp(0.55, 1.05, rng());
      depth = lerp(0.08, 0.35, rng());
    } else if (plane === 1) {
      // Mid velvety drifting flakes
      radius = lerp(2.5, 4.4, rng());
      speedY = lerp(28, 46, rng());
      alpha = lerp(0.38, 0.64, rng());
      swayAmp = lerp(12, 24, rng());
      swayFreq = lerp(0.7, 1.35, rng());
      depth = lerp(0.38, 0.68, rng());
    } else {
      // Near large soft bokeh cream snowflakes
      radius = lerp(5.2, 9.6, rng());
      speedY = lerp(42, 66, rng());
      alpha = lerp(0.30, 0.56, rng());
      swayAmp = lerp(18, 34, rng());
      swayFreq = lerp(0.6, 1.15, rng());
      depth = lerp(0.72, 1.00, rng());
    }

    var x = rng() * (this.w + 40) - 20;
    var y = randomY ? rng() * this.h : (-10 - rng() * this.h * 0.22);
    var vxGust = 0;
    var maxLife = 0;

    if (isBurst) {
      var upperBand = (burstIndex % 5) < 3;
      if (upperBand) {
        x = rng() * (this.w + 60) - 30;
        y = -this.h * (0.04 + rng() * 0.24);
      } else {
        // Swirling mid-air gust entering softly from upper-left/right
        x = rng() * this.w;
        y = rng() * this.h * 0.42;
      }
      speedY *= lerp(1.25, 1.65, rng());
      vxGust = lerp(-36, 36, rng());
      swayAmp *= 1.45;
      alpha = Math.min(0.74, alpha * 1.18);
      maxLife = lerp(4.8, 6.1, rng());
    }

    return {
      plane: plane,
      depth: depth,
      x: x,
      y: y,
      r: radius,
      vy: speedY,
      vxGust: vxGust,
      swayAmp: swayAmp,
      swayFreq: swayFreq,
      phase: rng() * Math.PI * 2,
      alpha: alpha,
      tintMix: rng(),
      age: 0,
      maxLife: maxLife
    };
  };

  FxRenderer.prototype._initSnow = function () {
    this.snowflakes.length = 0;
    var count = this._targetAmbientSnowCount();
    for (var i = 0; i < count; i++) {
      this.snowflakes.push(this._spawnFlake(true, false, i));
    }
  };

  FxRenderer.prototype._rebalanceSnow = function () {
    var target = this._targetAmbientSnowCount();
    while (this.snowflakes.length < target) {
      this.snowflakes.push(this._spawnFlake(true, false, this.snowflakes.length));
    }
    if (this.snowflakes.length > target) {
      this.snowflakes.length = target;
    }
  };

  FxRenderer.prototype.setSnowAmount = function (mult) {
    this.snowMultiplier = clamp(Number(mult) || 1.0, 0.3, 1.8);
    this._rebalanceSnow();
  };

  FxRenderer.prototype.triggerSnowBurst = function () {
    var qScale = (this.quality && this.quality.snowScale) || 1.0;
    var count = Math.round(140 * clamp(qScale, 0.72, 1.05));
    for (var i = 0; i < count; i++) {
      if (this.burstFlakes.length >= this._maxBurstFlakes) {
        this.burstFlakes.shift();
      }
      this.burstFlakes.push(this._spawnFlake(false, true, i));
    }
  };

  // Organic random frosting snow gust (28-45 plump cream flakes)
  FxRenderer.prototype._spawnFrostingGust = function () {
    var count = 28 + Math.floor(Math.random() * 18); // 28..45
    var sideBias = Math.random() < 0.5 ? -1 : 1;
    for (var i = 0; i < count; i++) {
      if (this.burstFlakes.length >= this._maxBurstFlakes) {
        this.burstFlakes.shift();
      }
      var flake = this._spawnFlake(false, true, i);
      flake.r *= lerp(1.06, 1.24, Math.random());
      flake.vxGust = sideBias * lerp(10, 32, Math.random()) + lerp(-12, 12, Math.random());
      flake.vy *= lerp(0.85, 1.08, Math.random());
      flake.alpha = Math.min(0.68, flake.alpha * 0.96);
      flake.maxLife = lerp(4.4, 5.8, Math.random());
      this.burstFlakes.push(flake);
    }
  };

  // Organic random floating pastel candy & sugar-star cluster (6-11 motes)
  FxRenderer.prototype._spawnCandyCluster = function (anchors) {
    var count = 6 + Math.floor(Math.random() * 6); // 6..11
    var w = anchors.w || this.w;
    var h = anchors.h || this.h;
    var palette = ['#f7b2c7', '#b8e3c8', '#ffe09e', '#d5c2ea', '#f6c4a6'];
    var kinds = ['drop', 'wrapped', 'heart', 'sugarStar'];

    // Pick anchor near tree or one of the 3 cottages
    var zoneRoll = Math.random();
    var originX = anchors.treeX;
    var originY = anchors.treeY - anchors.treeH * lerp(0.20, 0.72, Math.random());
    if (zoneRoll > 0.55 && anchors.cottages && anchors.cottages.length >= 3) {
      var cot = anchors.cottages[Math.floor(Math.random() * 3)];
      originX = cot.x + lerp(-48, 48, Math.random());
      originY = cot.y - lerp(14, 56, Math.random());
    } else {
      originX += lerp(-anchors.treeH * 0.40, anchors.treeH * 0.40, Math.random());
    }
    originX = clamp(originX, w * 0.08, w * 0.92);
    originY = clamp(originY, h * 0.22, h * 0.86);

    for (var i = 0; i < count; i++) {
      if (this.candyMotes.length >= this._maxCandyMotes) {
        this.candyMotes.shift();
      }
      var kind = kinds[(i + Math.floor(Math.random() * kinds.length)) % kinds.length];
      var col = kind === 'sugarStar' ? '#ffe09e' : palette[Math.floor(Math.random() * palette.length)];
      this.candyMotes.push({
        x: clamp(originX + lerp(-52, 52, Math.random()), w * 0.05, w * 0.95),
        y: clamp(originY + lerp(-34, 34, Math.random()), h * 0.16, h * 0.88),
        vx: lerp(-8, 8, Math.random()),
        vy: -lerp(9, 20, Math.random()),
        swayAmp: lerp(6, 15, Math.random()),
        swayFreq: lerp(1.0, 1.9, Math.random()),
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.9,
        size: lerp(3.4, 5.8, Math.random()),
        kind: kind,
        color: col,
        alpha: lerp(0.50, 0.70, Math.random()),
        age: 0,
        life: lerp(3.4, 5.2, Math.random())
      });
    }
  };

  FxRenderer.prototype._renderCandyMotes = function (ctx, params) {
    if (!this.candyMotes.length) return;
    var p = params || {};
    var t = p.t || 0;
    var px = p.parallaxX || 0;
    var py = p.parallaxY || 0;

    ctx.save();
    for (var i = 0; i < this.candyMotes.length; i++) {
      var m = this.candyMotes[i];
      var u = clamp(m.age / m.life, 0, 1);
      var env = smoothstep(0, 0.16, u) * smoothstep(1.0, 0.72, u);
      var twinkle = 0.76 + 0.24 * Math.sin(t * 3.4 + m.phase);
      var alpha = Math.min(0.72, m.alpha * env * twinkle);
      if (alpha <= 0.015) continue;

      var mx = m.x + Math.sin(t * m.swayFreq + m.phase) * m.swayAmp + px * 14;
      var my = m.y + py * 7;
      var s = m.size;

      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(m.rot);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = alpha;
      ctx.fillStyle = m.color;

      if (m.kind === 'drop') {
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.78, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 250, 242, 0.75)';
        ctx.beginPath();
        ctx.arc(-s * 0.22, -s * 0.22, s * 0.22, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.kind === 'wrapped') {
        var bw = s * 1.15;
        var bh = s * 0.68;
        // Pinched wrapper tails
        ctx.beginPath();
        ctx.moveTo(-bw * 0.85, 0);
        ctx.lineTo(-bw * 1.55, -bh * 0.62);
        ctx.lineTo(-bw * 1.55, bh * 0.62);
        ctx.closePath();
        ctx.moveTo(bw * 0.85, 0);
        ctx.lineTo(bw * 1.55, -bh * 0.62);
        ctx.lineTo(bw * 1.55, bh * 0.62);
        ctx.closePath();
        ctx.fill();
        // Rounded candy body
        ctx.beginPath();
        ctx.ellipse(0, 0, bw, bh, 0, 0, Math.PI * 2);
        ctx.fill();
        // Cream stripe
        ctx.strokeStyle = 'rgba(255, 249, 240, 0.85)';
        ctx.lineWidth = Math.max(0.9, s * 0.22);
        ctx.beginPath();
        ctx.moveTo(-bw * 0.28, -bh * 0.82);
        ctx.lineTo(bw * 0.28, bh * 0.82);
        ctx.stroke();
      } else if (m.kind === 'heart') {
        var hs = s * 0.68;
        ctx.beginPath();
        ctx.moveTo(0, hs * 0.9);
        ctx.bezierCurveTo(-hs * 1.35, hs * 0.1, -hs * 1.15, -hs * 1.15, 0, -hs * 0.35);
        ctx.bezierCurveTo(hs * 1.15, -hs * 1.15, hs * 1.35, hs * 0.1, 0, hs * 0.9);
        ctx.closePath();
        ctx.fill();
      } else {
        // Tiny honey-gold sugar star
        drawFourPointStar(ctx, 0, 0, s * 1.05, 0);
      }

      // Delicate translucent sparkle accent ('screen', alpha <= 0.28)
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.28, alpha * 0.38);
      ctx.fillStyle = '#fff5dc';
      ctx.beginPath();
      ctx.arc(0, 0, s * 1.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
    ctx.restore();
  };

  FxRenderer.prototype._ensureSnowSprites = function (theme) {
    if (typeof document === 'undefined') return null;
    var tObj = this._getTheme(theme);
    var c0 = hexToRgb((tObj.snow && tObj.snow[0]) || '#fff9ef');
    var c1 = hexToRgb((tObj.snow && tObj.snow[1]) || '#fcecd8');
    // Quantize slightly so smooth theme crossfades don't thrash canvas creation every frame
    var key = (c0[0] >> 2) + ',' + (c0[1] >> 2) + ',' + (c0[2] >> 2) + '|' +
              (c1[0] >> 2) + ',' + (c1[1] >> 2) + ',' + (c1[2] >> 2);
    if (this._snowSprites && this._cachedSnowKey === key) {
      return this._snowSprites;
    }

    var sprites = [];
    var variants = [c0, lerpRgb(c0, c1, 0.5), c1];
    for (var v = 0; v < variants.length; v++) {
      var col = variants[v];
      var size = 36;
      var canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      var sctx = canvas.getContext('2d');
      if (sctx) {
        var half = size * 0.5;
        var grad = sctx.createRadialGradient(half, half, 0, half, half, half);
        grad.addColorStop(0.0, rgba(col, 0.96));
        grad.addColorStop(0.38, rgba(col, 0.72));
        grad.addColorStop(0.72, rgba(col, 0.24));
        grad.addColorStop(1.0, rgba(col, 0.0));
        sctx.fillStyle = grad;
        sctx.beginPath();
        sctx.arc(half, half, half, 0, Math.PI * 2);
        sctx.fill();
      }
      sprites.push(canvas);
    }
    this._snowSprites = sprites;
    this._cachedSnowKey = key;
    return sprites;
  };

  FxRenderer.prototype._renderSnowLayer = function (ctx, params, isFront) {
    var p = params || {};
    var theme = this._getTheme(p.theme);
    var t = p.t || 0;
    var px = (p.parallaxX || 0);
    var py = (p.parallaxY || 0);
    var w = p.w || this.w;
    var h = p.h || this.h;
    var cam3d = p.cam3d || null;
    var skyTextProgress = clamp(p.skyTextProgress || 0, 0, 1);
    var sprites = this._ensureSnowSprites(theme);
    var c0 = hexToRgb((theme.snow && theme.snow[0]) || '#fff9ef');
    var c1 = hexToRgb((theme.snow && theme.snow[1]) || '#fcecd8');
    var pad = 24;
    var spanX = w + pad * 2;
    var spanY = h + pad * 2;

    // Text-avoidance soft attenuation zone when sky text or Act 4 card is active
    var skyBandMinY = h * 0.05;
    var skyBandMaxY = h * 0.28;
    var skyBandMinX = w * 0.16;
    var skyBandMaxX = w * 0.84;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    var lists = [this.snowflakes, this.burstFlakes];
    for (var l = 0; l < lists.length; l++) {
      var list = lists[l];
      for (var i = 0; i < list.length; i++) {
        var f = list[i];
        // Back renders plane 0 + even plane 1; Front renders odd plane 1 + plane 2
        var flakeIsFront = (f.plane === 2) || (f.plane === 1 && (i & 1) === 1);
        if (flakeIsFront !== isFront) continue;

        var fDepth = typeof f.depth === 'number'
          ? f.depth
          : (f.plane === 0 ? 0.20 : (f.plane === 1 ? 0.52 : 0.88));
        var depthParallax = f.plane === 0 ? 4 : (f.plane === 1 ? 10 : 20);
        var sway = Math.sin(t * f.swayFreq + f.phase) * f.swayAmp;

        var camShiftX = 0;
        var camShiftY = 0;
        var zScale = 1.0;
        if (cam3d) {
          var depthMul = isFront ? lerp(0.55, 1.55, fDepth) : lerp(0.14, 0.42, fDepth);
          camShiftX = (-(cam3d.camX || 0) * 0.24 - (cam3d.storyYaw || 0) * w * 0.22) * depthMul;
          camShiftY = (-(cam3d.camY || 0) * 0.16) * depthMul;
          zScale = isFront
            ? clamp((cam3d.fov || 820) / Math.max(220, (cam3d.camZ || 820) - 140), 0.78, 1.38)
            : 1.0;
        }

        var rawX = f.x + sway + px * depthParallax + camShiftX;
        var rawY = f.y + py * (depthParallax * 0.5) + camShiftY;
        var dx = wrapCoord(rawX, spanX, pad);
        var dy = (f.maxLife === 0 || f.y >= -pad) ? wrapCoord(rawY, spanY, pad) : rawY;

        var alpha = f.alpha;
        if (f.maxLife > 0) {
          var fadeIn = smoothstep(0, 0.35, f.age);
          var fadeOut = smoothstep(f.maxLife, f.maxLife - 1.35, f.age);
          alpha *= fadeIn * fadeOut;
        }
        if (alpha <= 0.01) continue;

        // Soften foreground flakes passing right over upper sky text
        if (isFront && skyTextProgress > 0.15 &&
            dy > skyBandMinY && dy < skyBandMaxY &&
            dx > skyBandMinX && dx < skyBandMaxX) {
          alpha *= lerp(1.0, 0.38, skyTextProgress);
        }

        ctx.globalAlpha = alpha;
        if (sprites) {
          var spIdx = f.tintMix < 0.33 ? 0 : (f.tintMix < 0.66 ? 1 : 2);
          var size = f.r * 2.75 * zScale;
          ctx.drawImage(sprites[spIdx], dx - size * 0.5, dy - size * 0.5, size, size);
        } else {
          ctx.fillStyle = rgba(lerpRgb(c0, c1, f.tintMix), 1);
          ctx.beginPath();
          ctx.arc(dx, dy, f.r * zScale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  };

  FxRenderer.prototype.renderSnowBack = function (ctx, params) {
    this._renderSnowLayer(ctx, params, false);
  };

  FxRenderer.prototype.renderSnowFront = function (ctx, params) {
    this._renderSnowLayer(ctx, params, true);
    this._renderCandyMotes(ctx, params);
  };

  // ---------------------------------------------------------------------------
  // 2. Luminous Wish-Star (星愿之星), Ribbon Wake & Snow-Ripple Awakening
  // ---------------------------------------------------------------------------
  FxRenderer.prototype._resolveStoryAnchors = function (p) {
    var w = p.w || this.w;
    var h = p.h || this.h;
    var isMobile = !!p.isMobile || (w < 680);
    var tb = p.treeBounds || {};

    var treeX = (typeof p.treeCenterX === 'number')
      ? p.treeCenterX
      : (typeof tb.cx === 'number' ? tb.cx
        : (typeof tb.starCenterX === 'number' ? tb.starCenterX
          : (typeof tb.x === 'number' ? tb.x : w * (isMobile ? 0.50 : 0.34))));
    var treeY = (typeof p.treeBaseY === 'number')
      ? p.treeBaseY
      : (typeof tb.baseY === 'number' ? tb.baseY : h * (isMobile ? 0.455 : 0.77));
    var starX = (typeof tb.starCenterX === 'number') ? tb.starCenterX : treeX;
    var starY = (typeof tb.starCenterY === 'number')
      ? tb.starCenterY
      : (typeof tb.starY === 'number' ? tb.starY
        : (typeof tb.topY === 'number' ? tb.topY : (treeY - h * (isMobile ? 0.30 : 0.50))));
    var treeH = (typeof p.treeHeight === 'number' && p.treeHeight > 0)
      ? p.treeHeight
      : (typeof tb.height === 'number' && tb.height > 0 ? tb.height : Math.max(80, treeY - starY));

    var cottages;
    if (Array.isArray(p.cottageAnchors) && p.cottageAnchors.length >= 3) {
      cottages = [
        { x: p.cottageAnchors[0].x, y: p.cottageAnchors[0].y, id: p.cottageAnchors[0].id || 'C' },
        { x: p.cottageAnchors[1].x, y: p.cottageAnchors[1].y, id: p.cottageAnchors[1].id || 'A' },
        { x: p.cottageAnchors[2].x, y: p.cottageAnchors[2].y, id: p.cottageAnchors[2].id || 'B' }
      ];
    } else {
      var cX = clamp(treeX - (isMobile ? Math.min(treeH * 0.50, w * 0.42) : treeH * 0.77), w * 0.06, Math.max(w * 0.07, treeX - w * 0.20));
      var aX = clamp(treeX - (isMobile ? Math.min(treeH * 0.41, w * 0.34) : treeH * 0.54), w * 0.08, Math.max(w * 0.10, treeX - w * 0.11));
      var bX = clamp(treeX + (isMobile ? Math.min(treeH * 0.415, w * 0.34) : treeH * 0.49), Math.min(w * 0.90, treeX + w * 0.11), w * 0.92);
      cottages = [
        { x: cX, y: treeY - treeH * 0.19, id: 'C' },
        { x: aX, y: treeY - treeH * 0.15, id: 'A' },
        { x: bX, y: treeY - treeH * 0.14, id: 'B' }
      ];
    }

    var startX = w * 0.50;
    var startY = h * (isMobile ? 0.57 : 0.54);
    var px = p.parallaxX || 0;
    var py = p.parallaxY || 0;
    var idleOffX = (typeof p.fgShiftX === 'number') ? p.fgShiftX : (Math.abs(px) <= 1.5 ? px * 12 : px);
    var idleOffY = (typeof p.fgShiftY === 'number') ? p.fgShiftY : (Math.abs(py) <= 1.5 ? py * 7 : py);

    return {
      w: w,
      h: h,
      isMobile: isMobile,
      treeX: treeX,
      treeY: treeY,
      starX: starX,
      starY: starY,
      treeH: treeH,
      cottages: cottages,
      startX: startX,
      startY: startY,
      idleX: startX + idleOffX,
      idleY: startY + idleOffY
    };
  };

  FxRenderer.prototype._buildDescentCurve = function (anchors) {
    var w = anchors.w;
    var h = anchors.h;
    var p0 = { x: anchors.idleX, y: anchors.idleY };
    var p3 = { x: anchors.treeX, y: anchors.treeY - 8 };
    var spanX = Math.max(w * 0.14, anchors.treeH * 0.34);

    // Smooth sweeping S-curve cubic Bezier directly from twilight hover into tree base
    var p1 = {
      x: clamp(p0.x + spanX * 0.52, w * 0.12, w * 0.88),
      y: Math.max(h * 0.16, lerp(p0.y, p3.y, 0.16) - Math.max(h * 0.08, 34))
    };
    var p2 = {
      x: clamp(p3.x - spanX * 0.46, w * 0.08, w * 0.86),
      y: lerp(p0.y, p3.y, 0.72)
    };
    return { p0: p0, p1: p1, p2: p2, p3: p3 };
  };

  FxRenderer.prototype._evalDescentAt = function (curve, u) {
    var uu = clamp(u, 0, 1);
    var eased = lerp(uu, easeInOutSine(uu), 0.35);
    return evalCubicBezier(curve.p0, curve.p1, curve.p2, curve.p3, eased);
  };

  FxRenderer.prototype._evalSpiralAt = function (anchors, u, growScaleX, growScaleY) {
    var uu = clamp(u, 0, 1);
    var yBase = lerp(anchors.treeY - 12, anchors.starY, uu);
    var coneOpen = smoothstep(0, 0.055, uu);
    var coneClose = 1 - smoothstep(0.955, 1.0, uu);
    var rx = coneOpen * coneClose * lerp(anchors.treeH * 0.40, anchors.treeH * 0.035, Math.pow(uu, 0.92));
    var ry = rx * 0.24;
    var theta = uu * Math.PI * 2 * 3.6 - Math.PI * 0.5;
    var cx = lerp(anchors.treeX, anchors.starX, uu);
    var depth = Math.cos(theta);
    return {
      x: cx + Math.sin(theta) * rx,
      y: yBase + depth * ry,
      depth: depth,
      theta: theta,
      rx: rx,
      ry: ry
    };
  };

  FxRenderer.prototype._sampleStoryTrail = function (anchors, curve, storyTime, count, growScaleX, growScaleY) {
    var samples = [];
    var descentEnd = 1.85;
    var spiralEnd = 6.85;
    var windowDur = 0.62;
    var endTime = Math.min(storyTime, spiralEnd);
    var startTime = Math.max(0, endTime - windowDur);
    if (endTime <= startTime + 0.005) return samples;

    for (var i = 0; i <= count; i++) {
      var frac = i / count;
      var st = lerp(startTime, endTime, frac);
      if (st <= descentEnd) {
        var du = clamp(st / descentEnd, 0, 1);
        var ev = this._evalDescentAt(curve, du);
        samples.push({ x: ev.x, y: ev.y, depth: 1.0, frac: frac });
      } else {
        var rawSu = clamp((st - descentEnd) / (spiralEnd - descentEnd), 0, 1);
        var su = lerp(rawSu, easeInOutSine(rawSu), 0.18);
        var sp = this._evalSpiralAt(anchors, su, growScaleX, growScaleY);
        samples.push({ x: sp.x, y: sp.y, depth: sp.depth, frac: frac });
      }
    }
    return samples;
  };

  FxRenderer.prototype._getWishStarGeometry = function (p) {
    var t = p.t || 0;
    var storyTime = p.storyTime || 0;
    var playing = !!p.playing;
    var growScaleX = p.treeGrowScaleX != null ? p.treeGrowScaleX : 1;
    var growScaleY = p.treeGrowScaleY != null ? p.treeGrowScaleY : 1;
    var descentEnd = 1.85;
    var spiralEnd = 6.85;
    var dissolveEnd = 7.45;
    var anchors = this._resolveStoryAnchors(p);
    var baseScale = anchors.isMobile ? 0.94 : 1.08;

    // Act 0: Luminous Wish-Star hovering gently in the moonlit twilight
    if (!playing && storyTime <= 0.001) {
      var hoverY = Math.sin(t * 2.15) * 6.5;
      var hoverX = Math.cos(t * 1.45) * 3.5;
      var idleGeom = {
        mode: 'idle',
        u: 0,
        progress: 0,
        x: anchors.idleX + hoverX,
        y: anchors.idleY + hoverY,
        angle: Math.sin(t * 1.4) * 0.06,
        bank: Math.sin(t * 1.6) * 0.08,
        scale: baseScale,
        alpha: 1.0,
        depth: 1.0,
        growScaleX: growScaleX,
        growScaleY: growScaleY,
        anchors: anchors,
        curve: null
      };
      this._lastWishStarState = {
        mode: 'idle',
        x: idleGeom.x,
        y: idleGeom.y,
        alpha: idleGeom.alpha,
        progress: 0
      };
      return idleGeom;
    }

    var curve = this._buildDescentCurve(anchors);

    // Act 1: 0.00s -> 1.85s — Sweeping S-curve descent straight to the Christmas tree base
    if (storyTime <= descentEnd) {
      var dU = clamp(storyTime / descentEnd, 0, 1);
      var ev = this._evalDescentAt(curve, dU);
      var heading = Math.atan2(ev.dy, ev.dx);
      var speedSq = ev.dx * ev.dx + ev.dy * ev.dy + 1e-4;
      var curvature = (ev.dx * ev.ddy - ev.dy * ev.ddx) / Math.pow(speedSq, 1.15);
      var bank = clamp(curvature * 110, -0.52, 0.52);
      var dGeom = {
        mode: 'descent',
        u: dU,
        progress: dU,
        x: ev.x,
        y: ev.y,
        angle: heading,
        bank: bank,
        scale: baseScale * lerp(1.0, 0.90, dU),
        alpha: 1.0,
        depth: 1.0,
        growScaleX: growScaleX,
        growScaleY: growScaleY,
        anchors: anchors,
        curve: curve
      };
      this._lastWishStarState = {
        mode: 'descent',
        x: dGeom.x,
        y: dGeom.y,
        alpha: dGeom.alpha,
        progress: dU
      };
      return dGeom;
    }

    // Act 2: 1.85s -> 6.85s — 3.6-Turn 3D Helical Spiral guiding golden ribbon up the tree
    if (storyTime <= spiralEnd) {
      var rawU = clamp((storyTime - descentEnd) / 5.00, 0, 1);
      var sU = lerp(rawU, easeInOutSine(rawU), 0.18);
      var sp = this._evalSpiralAt(anchors, sU, growScaleX, growScaleY);
      var eps = 0.0025;
      var spPrev = this._evalSpiralAt(anchors, Math.max(0, sU - eps), growScaleX, growScaleY);
      var spNext = this._evalSpiralAt(anchors, Math.min(1, sU + eps), growScaleX, growScaleY);
      var sHeading = Math.atan2(spNext.y - spPrev.y, spNext.x - spPrev.x);
      var sBank = clamp(-Math.sin(sp.theta) * 0.34, -0.50, 0.50);
      var depthNorm = sp.depth * 0.5 + 0.5;
      var sScale = baseScale * (0.68 + 0.32 * depthNorm);
      var sAlpha = 0.42 + 0.58 * depthNorm;

      var sGeom = {
        mode: 'spiral',
        u: rawU,
        progress: rawU,
        x: sp.x,
        y: sp.y,
        angle: sHeading,
        bank: sBank,
        scale: sScale,
        alpha: sAlpha,
        depth: sp.depth,
        growScaleX: growScaleX,
        growScaleY: growScaleY,
        anchors: anchors,
        curve: curve
      };
      this._lastWishStarState = {
        mode: 'spiral',
        x: sGeom.x,
        y: sGeom.y,
        alpha: sGeom.alpha,
        progress: rawU
      };
      return sGeom;
    }

    // Act 3: 6.85s -> 7.45s — Transforming cleanly into the tree-top honey-gold 5-pointed star
    if (storyTime <= dissolveEnd) {
      var disU = clamp((storyTime - spiralEnd) / (dissolveEnd - spiralEnd), 0, 1);
      var disAlpha = (1 - easeOutCubic(disU)) * 0.85;
      var disGeom = {
        mode: 'dissolve',
        u: disU,
        progress: disU,
        x: anchors.starX,
        y: anchors.starY,
        angle: disU * 0.35,
        bank: 0,
        scale: baseScale * lerp(0.86, 0.52, easeOutQuad(disU)),
        alpha: disAlpha,
        depth: 1.0,
        anchors: anchors,
        curve: curve
      };
      this._lastWishStarState = {
        mode: 'dissolve',
        x: disGeom.x,
        y: disGeom.y,
        alpha: disGeom.alpha,
        progress: disU
      };
      return disGeom;
    }

    // Done: > 7.45s
    var doneGeom = {
      mode: 'done',
      u: 1,
      progress: 1,
      x: anchors.starX,
      y: anchors.starY,
      angle: 0,
      bank: 0,
      scale: 0.4,
      alpha: 0,
      depth: 1.0,
      anchors: anchors,
      curve: curve
    };
    this._lastWishStarState = {
      mode: 'done',
      x: doneGeom.x,
      y: doneGeom.y,
      alpha: 0,
      progress: 1
    };
    return doneGeom;
  };

  FxRenderer.prototype.getAirplaneState = function (params) {
    if (params) {
      this._getWishStarGeometry(params);
    }
    if (this._lastWishStarState) {
      return {
        mode: this._lastWishStarState.mode,
        x: this._lastWishStarState.x,
        y: this._lastWishStarState.y,
        alpha: this._lastWishStarState.alpha,
        progress: this._lastWishStarState.progress
      };
    }
    var isMobile = this.w < 680;
    return {
      mode: 'idle',
      x: this.w * 0.50,
      y: this.h * (isMobile ? 0.57 : 0.54),
      alpha: 1.0,
      progress: 0
    };
  };

  FxRenderer.prototype.getWishStarState = FxRenderer.prototype.getAirplaneState;

  FxRenderer.prototype._emitSugarStar = function (x, y, vx, vy, isPink, life, size) {
    if (this.trailStars.length >= 240) {
      this.trailStars.shift();
    }
    this.trailStars.push({
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      age: 0,
      life: life,
      size: size,
      isPink: isPink,
      rot: Math.random() * Math.PI,
      rotSpeed: (Math.random() - 0.5) * 2.2,
      twinklePhase: Math.random() * Math.PI * 2,
      isStar: Math.random() < 0.56
    });
  };

  FxRenderer.prototype._triggerArrivalSparkleShower = function (x, y) {
    var count = 40;
    for (var i = 0; i < count; i++) {
      var a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      var spd = lerp(26, 118, Math.random());
      this._emitSugarStar(
        x + (Math.random() - 0.5) * 10,
        y + (Math.random() - 0.5) * 10,
        Math.cos(a) * spd,
        Math.sin(a) * spd - 14,
        (i % 3) === 0,
        lerp(0.95, 1.80, Math.random()),
        lerp(2.2, 5.0, Math.random())
      );
    }
  };

  FxRenderer.prototype._renderFairyRibbon = function (ctx, samples, trailFade, t, glow) {
    if (!samples || samples.length < 2 || trailFade <= 0.01) return;
    var n = samples.length;
    var leftPts = [];
    var rightPts = [];

    for (var i = 0; i < n; i++) {
      var cur = samples[i];
      var prev = samples[i > 0 ? i - 1 : i];
      var next = samples[i < n - 1 ? i + 1 : i];
      var tx = next.x - prev.x;
      var ty = next.y - prev.y;
      var len = Math.hypot(tx, ty) || 1;
      var nx = -ty / len;
      var ny = tx / len;

      var depthScale = 0.60 + 0.40 * (cur.depth * 0.5 + 0.5);
      var halfW = Math.pow(cur.frac, 1.35) * 4.4 * depthScale;
      leftPts.push({ x: cur.x + nx * halfW, y: cur.y + ny * halfW });
      rightPts.push({ x: cur.x - nx * halfW, y: cur.y - ny * halfW });
    }

    var traceTaperedRibbon = function (widthMul) {
      ctx.beginPath();
      ctx.moveTo(samples[0].x, samples[0].y);
      for (var i = 1; i < n - 1; i++) {
        var lx = lerp(samples[i].x, leftPts[i].x, widthMul);
        var ly = lerp(samples[i].y, leftPts[i].y, widthMul);
        var lnx = lerp(samples[i + 1].x, leftPts[i + 1].x, widthMul);
        var lny = lerp(samples[i + 1].y, leftPts[i + 1].y, widthMul);
        ctx.quadraticCurveTo(lx, ly, (lx + lnx) * 0.5, (ly + lny) * 0.5);
      }
      ctx.lineTo(samples[n - 1].x, samples[n - 1].y);
      for (var j = n - 2; j >= 1; j--) {
        var rx = lerp(samples[j].x, rightPts[j].x, widthMul);
        var ry = lerp(samples[j].y, rightPts[j].y, widthMul);
        var rpx = lerp(samples[j - 1].x, rightPts[j - 1].x, widthMul);
        var rpy = lerp(samples[j - 1].y, rightPts[j - 1].y, widthMul);
        ctx.quadraticCurveTo(rx, ry, (rx + rpx) * 0.5, (ry + rpy) * 0.5);
      }
      ctx.closePath();
    };

    var head = samples[n - 1];
    var tail = samples[0];

    // 1. Soft blush-pink & cream outer aura ribbon ('screen', alpha <= 0.34)
    ctx.globalCompositeOperation = 'screen';
    var glowGrad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
    glowGrad.addColorStop(0.0, 'rgba(247, 178, 199, 0)');
    glowGrad.addColorStop(0.55, 'rgba(247, 178, 199, 0.45)');
    glowGrad.addColorStop(1.0, 'rgba(255, 227, 163, 0.85)');
    ctx.globalAlpha = Math.min(0.34, 0.30 * trailFade * Math.min(glow, 1.15));
    ctx.fillStyle = glowGrad;
    traceTaperedRibbon(2.15);
    ctx.fill();

    // 2. Silky golden-cream core ribbon ('source-over')
    ctx.globalCompositeOperation = 'source-over';
    var coreGrad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
    coreGrad.addColorStop(0.0, 'rgba(247, 178, 199, 0)');
    coreGrad.addColorStop(0.45, 'rgba(247, 178, 199, 0.42)');
    coreGrad.addColorStop(0.80, 'rgba(255, 227, 163, 0.78)');
    coreGrad.addColorStop(1.0, 'rgba(255, 243, 212, 0.92)');
    ctx.globalAlpha = 0.74 * trailFade;
    ctx.fillStyle = coreGrad;
    traceTaperedRibbon(1.0);
    ctx.fill();

    // 3. Deterministic fluttering honey-gold & soft-pink 4-point sugar stars along the wake
    for (var s = 1; s < n; s++) {
      var pt = samples[s];
      var jitterX = Math.sin(s * 12.7 + 1.3) * (1 - pt.frac) * 11;
      var jitterY = Math.cos(s * 8.3 + 2.1) * (1 - pt.frac) * 9 + (1 - pt.frac) * 7;
      var depthFade = 0.55 + 0.45 * (pt.depth * 0.5 + 0.5);
      var fade = Math.pow(pt.frac, 1.25) * trailFade * depthFade;
      var twinkle = 0.55 + 0.45 * Math.sin(t * 5.2 + s * 1.9);
      var isPink = (s % 3) === 1;
      var col = isPink ? '#f7b2c7' : '#ffe3a3';

      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.46, fade * twinkle * 0.48);
      ctx.fillStyle = col;
      if ((s & 1) === 0) {
        drawFourPointStar(ctx, pt.x + jitterX, pt.y + jitterY, (2.2 + pt.frac * 2.5) * twinkle, s * 0.4 + t * 0.6);
      } else {
        ctx.beginPath();
        ctx.arc(pt.x + jitterX, pt.y + jitterY, 1.1 + pt.frac * 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  FxRenderer.prototype._renderGroundSnowRing = function (ctx, anchors, storyTime) {
    var ringStart = 1.85;
    var ringEnd = 3.05;
    if (storyTime < ringStart || storyTime > ringEnd) return;

    var ringU = clamp((storyTime - ringStart) / (ringEnd - ringStart), 0, 1);
    var ringEase = easeOutCubic(ringU);
    var ringFade = Math.sin(Math.min(1, ringU * 2.5) * Math.PI * 0.5) * Math.pow(1 - ringU, 1.25);
    if (ringFade <= 0.01) return;

    var rx = lerp(anchors.treeH * 0.08, anchors.treeH * 0.62, ringEase);
    var ry = rx * 0.26;
    var cx = anchors.treeX;
    var cy = anchors.treeY + 2;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(cx, cy);
    ctx.scale(1, ry / Math.max(1, rx));

    var rGrad = ctx.createRadialGradient(0, 0, rx * 0.56, 0, 0, rx);
    rGrad.addColorStop(0.0, 'rgba(255, 232, 178, 0)');
    rGrad.addColorStop(0.70, rgba('#ffe6aa', 0.38 * ringFade));
    rGrad.addColorStop(0.88, rgba('#fff4d4', 0.48 * ringFade));
    rGrad.addColorStop(1.0, 'rgba(255, 232, 178, 0)');
    ctx.fillStyle = rGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = rgba('#fff6da', 0.44 * ringFade);
    ctx.lineWidth = Math.max(1.2, lerp(3.0, 1.0, ringU));
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  };

  FxRenderer.prototype.renderAirplane = function (ctx, params) {
    var p = params || {};
    var w = p.w || this.w;
    var h = p.h || this.h;
    var t = p.t || 0;
    var storyTime = p.storyTime || 0;
    var glow = p.glowIntensity != null ? p.glowIntensity : 1.0;
    var geom = this._getWishStarGeometry(p);
    var anchors = geom.anchors;

    var hitR = Math.max(44, Math.min(w, h) * 0.075);
    var result = {
      hitX: geom.x,
      hitY: geom.y,
      hitR: geom.mode === 'idle' ? hitR : 0
    };

    ctx.save();

    // 0. Expanding warm golden-cream snow-ripple ring awakening cottages & lanterns (1.85s -> 3.05s, source-over)
    this._renderGroundSnowRing(ctx, anchors, storyTime);

    // 1. Silky, continuous, tapered stardust ribbon trail + fluttering sugar stars
    if ((geom.mode === 'descent' || geom.mode === 'spiral' || geom.mode === 'dissolve') && geom.curve) {
      var trailFade = geom.mode === 'dissolve' ? (1 - easeOutCubic(geom.u)) : 1.0;
      var samples = this._sampleStoryTrail(
        anchors,
        geom.curve,
        storyTime,
        26,
        geom.growScaleX,
        geom.growScaleY
      );
      this._renderFairyRibbon(ctx, samples, trailFade, t, glow);
    }

    // 2. Dynamic drifting sugar stars & fairy dust motes
    for (var i = 0; i < this.trailStars.length; i++) {
      var st = this.trailStars[i];
      var lifeFrac = 1 - st.age / st.life;
      if (lifeFrac <= 0) continue;
      var tw = 0.5 + 0.5 * Math.sin(t * 6.0 + st.twinklePhase);
      var starAlpha = Math.min(0.50, lifeFrac * (0.45 + 0.55 * tw) * 0.65);
      var color = st.isPink ? '#f7b2c7' : '#ffe3a3';

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = lifeFrac * 0.72;
      ctx.fillStyle = color;
      if (st.isStar) {
        drawFourPointStar(ctx, st.x, st.y, st.size * (0.7 + 0.45 * lifeFrac), st.rot);
      } else {
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = starAlpha;
      ctx.fillStyle = '#fff3d4';
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.size * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Pure Luminous Honey-Gold Wish-Star (星愿之星) Core (Act 0, Act 1 descent, Act 2 spiral, Act 3 dissolve)
    if (geom.alpha > 0.01 && geom.mode !== 'done') {
      var cx = geom.x;
      var cy = geom.y;
      var sc = geom.scale;
      var bankFactor = Math.cos(geom.bank || 0);

      // Warm golden-peach mist halo ('screen', alpha <= 0.42)
      ctx.globalCompositeOperation = 'screen';
      var auraR = (geom.mode === 'idle' ? 66 : 48) * sc;
      var auraPulse = 0.86 + 0.14 * Math.sin(t * 2.5);
      var auraAlpha = Math.min(0.42, 0.36 * glow * auraPulse * geom.alpha);
      var auraGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, auraR);
      auraGrad.addColorStop(0.0, rgba('#ffe3a3', 1.0));
      auraGrad.addColorStop(0.48, rgba('#f7b2c7', 0.46));
      auraGrad.addColorStop(1.0, 'rgba(255, 227, 163, 0)');
      ctx.globalAlpha = auraAlpha;
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Gentle pulsing honey-gold inner halo ('screen', alpha <= 0.36)
      var pulseBeat = 0.90 + 0.14 * Math.sin(t * 5.2);
      var innerHaloR = 23 * sc * pulseBeat;
      var innerHaloAlpha = Math.min(0.36, 0.30 * glow * pulseBeat * geom.alpha);
      var innerGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, innerHaloR);
      innerGrad.addColorStop(0.0, rgba('#fff0c4', 0.95));
      innerGrad.addColorStop(0.50, rgba('#f8c66b', 0.50));
      innerGrad.addColorStop(1.0, 'rgba(248, 198, 107, 0)');
      ctx.globalAlpha = innerHaloAlpha;
      ctx.fillStyle = innerGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, innerHaloR, 0, Math.PI * 2);
      ctx.fill();

      // Act 0: 8 gently orbiting micro sugar-star motes
      if (geom.mode === 'idle') {
        for (var m = 0; m < 8; m++) {
          var ma = t * (0.68 + m * 0.09) + m * (Math.PI * 2 / 8);
          var mr = (24 + (m % 3) * 11) * sc;
          var mx = cx + Math.cos(ma) * mr * 1.16;
          var my = cy + Math.sin(ma * 1.25) * mr * 0.56 - 2;
          var mtw = 0.42 + 0.58 * Math.sin(t * 3.4 + m * 1.55);
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = Math.min(0.44, 0.38 * mtw);
          ctx.fillStyle = (m % 3 === 0) ? '#f7b2c7' : '#ffe3a3';
          drawFourPointStar(ctx, mx, my, (2.1 + (m % 2) * 1.2) * mtw, t * 0.75 + m);
        }
      }

      // Soft rounded translucent honey-gold 5-pointed Wish-Star core ('source-over')
      ctx.save();
      ctx.translate(cx, cy);
      if (geom.mode === 'descent' || geom.mode === 'spiral') {
        ctx.rotate(geom.angle * 0.22 + Math.sin(t * 1.8) * 0.06);
        ctx.scale(sc * (0.84 + 0.16 * bankFactor), sc);
      } else {
        ctx.rotate(Math.sin(t * 1.4) * 0.08);
        ctx.scale(sc, sc);
      }

      var outerR = geom.mode === 'idle' ? 14.5 : 13.0;
      var innerR = outerR * 0.48;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = clamp(geom.alpha * 0.94, 0, 0.94);
      traceRoundedStarPath(ctx, 0, 0, outerR, innerR);

      var starGrad = ctx.createRadialGradient(-outerR * 0.12, -outerR * 0.15, outerR * 0.08, 0, 0, outerR);
      starGrad.addColorStop(0.0, '#fff7dc');
      starGrad.addColorStop(0.55, '#fbd27a');
      starGrad.addColorStop(1.0, '#e39e44');
      ctx.fillStyle = starGrad;
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 244, 212, 0.78)';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      // Delicate translucent 4-point inner star glint ('screen', alpha <= 0.44)
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.44, 0.40 * geom.alpha);
      ctx.fillStyle = '#ffeab8';
      drawFourPointStar(ctx, 0, 0, outerR * 0.78, t * 0.9);
      ctx.restore();
    }

    // 4. Delicate restrained honey-gold starburst halo at star hand-off (6.85s -> 7.65s, 'screen' alpha <= 0.44)
    var spiralEnd = 6.85;
    var dissolveEnd = 7.45;
    if (storyTime >= spiralEnd && storyTime <= dissolveEnd + 0.20) {
      var arrU = clamp((storyTime - spiralEnd) / (dissolveEnd + 0.20 - spiralEnd), 0, 1);
      var arrEase = easeOutCubic(arrU);
      var arrFade = Math.sin(Math.min(1, arrU * 1.5) * Math.PI * 0.5) * Math.pow(1 - arrU, 1.25);
      var bx = anchors.starX;
      var by = anchors.starY;

      if (arrFade > 0.01) {
        ctx.globalCompositeOperation = 'screen';
        var burstHaloR = lerp(14, 50, arrEase);
        var burstGrad = ctx.createRadialGradient(bx, by, 0, bx, by, burstHaloR);
        burstGrad.addColorStop(0, rgba('#ffe6a6', 0.88));
        burstGrad.addColorStop(0.50, rgba('#f5be5b', 0.44));
        burstGrad.addColorStop(1, 'rgba(245, 190, 91, 0)');
        ctx.globalAlpha = Math.min(0.44, 0.40 * arrFade * Math.min(glow, 1.15));
        ctx.fillStyle = burstGrad;
        ctx.beginPath();
        ctx.arc(bx, by, burstHaloR, 0, Math.PI * 2);
        ctx.fill();

        var starCount = 14;
        for (var as = 0; as < starCount; as++) {
          var ang = (as / starCount) * Math.PI * 2 + 0.22 * (as % 3);
          var dist = lerp(6, 44 + (as % 3) * 14, arrEase);
          var sx = bx + Math.cos(ang) * dist;
          var sy = by + Math.sin(ang) * dist + arrEase * arrEase * 8;
          var starTw = 0.6 + 0.4 * Math.sin(t * 7.0 + as * 1.4);
          ctx.globalAlpha = Math.min(0.44, 0.38 * arrFade * starTw);
          ctx.fillStyle = (as % 3 === 1) ? '#f7b2c7' : '#ffe3a3';
          if ((as & 1) === 0) {
            drawFourPointStar(ctx, sx, sy, lerp(3.4, 1.6, arrU) * starTw, ang + t * 0.8);
          } else {
            ctx.beginPath();
            ctx.arc(sx, sy, lerp(1.9, 0.8, arrU), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    ctx.restore();
    return result;
  };

  FxRenderer.prototype.renderWishStar = FxRenderer.prototype.renderAirplane;

  // ---------------------------------------------------------------------------
  // 3. Exposure-Controlled Luxury Storybook Fireworks
  // ---------------------------------------------------------------------------
  FxRenderer.prototype._resolveFireworkPalette = function (type, colorKey, theme) {
    var fw = (theme && theme.fireworks) || {};
    var primaryHex = fw[colorKey] || fw[type] || '#f6d893';
    var primary = hexToRgb(primaryHex);
    var core, tail, sparkle;

    if (type === 'willow') {
      core = lerpRgb(primary, [255, 242, 206], 0.52);
      tail = lerpRgb(primary, [188, 128, 52], 0.48);
      sparkle = [255, 232, 176];
    } else if (type === 'peony') {
      core = [255, 234, 210];
      tail = lerpRgb(primary, [180, 86, 118], 0.42);
      sparkle = lerpRgb(primary, [255, 224, 234], 0.48);
    } else if (type === 'chrysanthemum') {
      core = [255, 238, 192];
      tail = lerpRgb(primary, [196, 116, 42], 0.46);
      sparkle = [255, 224, 152];
    } else if (type === 'strobe') {
      core = [238, 244, 255];
      tail = lerpRgb(primary, [138, 162, 206], 0.5);
      sparkle = [226, 238, 255];
    } else {
      // heart (rich romantic rose-gold strawberry pink contour + warm-gold micro-glints)
      var roseBlush = [248, 142, 166]; // #f88ea6
      var warmCoral = [255, 157, 176]; // #ff9db0
      primary = lerpRgb(primary, roseBlush, 0.50);
      core = lerpRgb(warmCoral, [255, 220, 198], 0.36);
      tail = lerpRgb(primary, [196, 78, 108], 0.46);
      sparkle = lerpRgb(warmCoral, [255, 206, 186], 0.30);
    }

    return {
      primary: primary,
      core: core,
      tail: tail,
      sparkle: sparkle,
      gold: [255, 222, 148]
    };
  };

  FxRenderer.prototype.launchFirework = function (opts) {
    var o = opts || {};
    var w = this.w;
    var h = this.h;
    var targetX = o.targetX != null ? o.targetX : w * 0.5;
    var targetY = o.targetY != null ? o.targetY : h * 0.25;

    // Launch diagonally from snow hill shoulders when startX/Y are omitted
    var defaultStartX = targetX < w * 0.5
      ? clamp(targetX + w * 0.055, w * 0.14, w * 0.44)
      : clamp(targetX - w * 0.055, w * 0.56, w * 0.86);
    var startX = o.startX != null ? o.startX : defaultStartX;
    var startY = o.startY != null ? o.startY : h * 0.84;

    var type = o.type || 'peony';
    var colorKey = o.colorKey || type;
    var scale = o.scale != null ? o.scale : 1.0;
    var flightTime = o.flightTime != null ? o.flightTime : 1.05;
    var theme = this._getTheme(o.theme);

    // Subtle graceful outward tilt for left/right wing heart pairs
    var tilt = o.tilt;
    if (tilt == null && type === 'heart') {
      if (targetX < w * 0.44) tilt = -0.08;
      else if (targetX > w * 0.56) tilt = 0.08;
      else tilt = 0;
    }

    var shell = {
      startX: startX,
      startY: startY,
      targetX: targetX,
      targetY: targetY,
      x: startX,
      y: startY,
      curveOffset: (targetX >= startX ? -1 : 1) * clamp(w * 0.015, 8, 22),
      type: type,
      colorKey: colorKey,
      scale: scale,
      flightTime: Math.max(0, flightTime),
      age: 0,
      theme: theme,
      tilt: tilt || 0,
      seed: this._fwSeedCounter++,
      trail: [{ x: startX, y: startY }]
    };

    if (shell.flightTime <= 0.001) {
      this._burstShell(shell);
      return;
    }

    this.shells.push(shell);
  };

  FxRenderer.prototype._makeParticleCapRoom = function (needed) {
    var cap = (this.quality && this.quality.maxFwParticles) || 1400;
    var excess = (this.fwParticles.length + needed) - cap;
    if (excess <= 0) return needed;

    // Retire oldest fading particles first (up to 45% of needed headroom)
    var pruneLimit = Math.min(excess, Math.floor(this.fwParticles.length * 0.35));
    if (pruneLimit > 0) {
      this.fwParticles.splice(0, pruneLimit);
    }
    var remainingCap = Math.max(0, cap - this.fwParticles.length);
    return Math.min(needed, remainingCap);
  };

  FxRenderer.prototype._pushFwParticle = function (pt) {
    pt.trail = [{ x: pt.x, y: pt.y }];
    this.fwParticles.push(pt);
  };

  FxRenderer.prototype._burstShell = function (shell) {
    var rng = createRng(shell.seed * 7919);
    var qScale = (this.quality && this.quality.fwParticleScale) || 1.0;
    var scale = shell.scale * clamp(Math.min(this.w, this.h) / 760, 0.72, 1.32);
    var pal = this._resolveFireworkPalette(shell.type, shell.colorKey, shell.theme);
    var cx = shell.targetX;
    var cy = shell.targetY;
    var type = shell.type;

    var baseCount = 92;
    if (type === 'willow') baseCount = 86;
    else if (type === 'peony') baseCount = 110;
    else if (type === 'chrysanthemum') baseCount = 96;
    else if (type === 'strobe') baseCount = 78;
    else if (type === 'heart') baseCount = 136; // ~102 airy contour + ~34 warm-gold inner glints

    var desired = Math.max(type === 'heart' ? 76 : 36, Math.round(baseCount * qScale));
    var count = this._makeParticleCapRoom(desired);
    if (count < 16) return;

    // Subtle upper-sky ambient reflection haze near burst (champagne-gold / strawberry-rose blush)
    if (this.skyHazes.length >= 8) {
      this.skyHazes.shift();
    }
    var isRoseHaze = (type === 'peony' || type === 'heart' || shell.colorKey === 'peony' || shell.colorKey === 'heart');
    this.skyHazes.push({
      x: cx,
      y: cy,
      radius: Math.max(this.w, this.h) * (type === 'heart' ? 0.28 : 0.24) * clamp(shell.scale, 0.75, 1.32),
      color: isRoseHaze ? [238, 158, 178] : [248, 214, 146],
      age: 0,
      life: type === 'willow' ? 2.15 : 1.75,
      peakAlpha: isRoseHaze ? 0.11 : 0.12
    });

    if (type === 'heart') {
      // Airy rose-gold strawberry parametric heart contour + delicate warm-gold inner micro-glints
      var innerCount = Math.min(34, Math.floor(count * 0.25));
      var rimCount = Math.max(52, count - innerCount);
      var cosT = Math.cos(shell.tilt || 0);
      var sinT = Math.sin(shell.tilt || 0);
      var baseSpeed = 148 * scale;
      var innerGold = pal.gold || [255, 222, 148];

      for (var i = 0; i < rimCount; i++) {
        var a = (i / rimCount) * Math.PI * 2 + (rng() - 0.5) * 0.042;
        var hx = 16 * Math.pow(Math.sin(a), 3) / 16;
        var hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16;

        // Apply slight outward wing tilt
        var rx = hx * cosT - hy * sinT;
        var ry = hx * sinT + hy * cosT;

        // Softened radial spread (±7.5%) for an airy, silk-like contour
        var rJitter = 0.925 + rng() * 0.15;
        var vx = rx * baseSpeed * rJitter;
        var vy = ry * baseSpeed * rJitter;

        this._pushFwParticle({
          type: 'heart',
          x: cx,
          y: cy,
          vx: vx,
          vy: vy,
          drag: 3.35,
          gravity: 24 * scale,
          age: 0,
          life: lerp(1.95, 2.48, rng()),
          size: lerp(1.75, 2.55, rng()),
          maxTrail: 8,
          headCol: (i % 5 === 0) ? pal.core : pal.primary,
          tailCol: pal.tail,
          sparkCol: pal.sparkle,
          phase: rng() * Math.PI * 2,
          strobeFreq: (i % 3 === 0) ? lerp(8.5, 13.0, rng()) : 0
        });
      }

      // Delicate inner warm-gold micro-glints inside the hollow rim
      for (var k = 0; k < innerCount; k++) {
        var ia = rng() * Math.PI * 2;
        var ihx = 16 * Math.pow(Math.sin(ia), 3) / 16;
        var ihy = -(13 * Math.cos(ia) - 5 * Math.cos(2 * ia) - 2 * Math.cos(3 * ia) - Math.cos(4 * ia)) / 16;
        var irx = ihx * cosT - ihy * sinT;
        var iry = ihx * sinT + ihy * cosT;
        var innerRadial = lerp(0.24, 0.72, rng());
        this._pushFwParticle({
          type: 'heart-inner',
          x: cx,
          y: cy,
          vx: irx * baseSpeed * innerRadial,
          vy: iry * baseSpeed * innerRadial,
          drag: 3.8,
          gravity: 16 * scale,
          age: 0,
          life: lerp(1.55, 2.25, rng()),
          size: lerp(1.15, 1.85, rng()),
          maxTrail: 3,
          headCol: (k % 4 === 0) ? pal.core : innerGold,
          tailCol: pal.primary,
          sparkCol: innerGold,
          phase: rng() * Math.PI * 2,
          strobeFreq: lerp(11.5, 17.5, rng())
        });
      }
      return;
    }

    for (var p = 0; p < count; p++) {
      // Golden-angle spiral distribution blended with natural jitter for lush spherical blooms
      var theta = p * 2.3999632 + (rng() - 0.5) * 0.45;
      var radialFactor = Math.sqrt((p + 0.5) / count);

      if (type === 'willow') {
        var wSpd = lerp(82, 198, radialFactor * 0.65 + rng() * 0.35) * scale;
        this._pushFwParticle({
          type: 'willow',
          x: cx,
          y: cy,
          vx: Math.cos(theta) * wSpd,
          vy: Math.sin(theta) * wSpd - 16 * scale,
          drag: lerp(2.25, 2.75, rng()),
          gravity: lerp(62, 76, rng()) * scale,
          age: 0,
          life: lerp(2.65, 3.45, rng()),
          size: lerp(1.9, 2.8, rng()),
          maxTrail: 15,
          headCol: (p % 3 === 0) ? pal.core : pal.primary,
          tailCol: pal.tail,
          sparkCol: pal.sparkle,
          phase: rng() * Math.PI * 2,
          strobeFreq: 0
        });
      } else if (type === 'peony') {
        var ringRoll = rng();
        var pSpd, pHead, pTail;
        if (ringRoll < 0.24) {
          // Warm creamy heart core
          pSpd = lerp(47, 94, rng()) * scale;
          pHead = pal.core;
          pTail = pal.primary;
        } else if (ringRoll < 0.56) {
          pSpd = lerp(114, 164, rng()) * scale;
          pHead = pal.primary;
          pTail = pal.tail;
        } else {
          // Outer vibrant plush petals
          pSpd = lerp(170, 215, rng()) * scale;
          pHead = (p % 5 === 0) ? pal.sparkle : pal.primary;
          pTail = pal.tail;
        }
        this._pushFwParticle({
          type: 'peony',
          x: cx,
          y: cy,
          vx: Math.cos(theta) * pSpd,
          vy: Math.sin(theta) * pSpd,
          drag: lerp(3.0, 3.5, rng()),
          gravity: 34 * scale,
          age: 0,
          life: lerp(1.65, 2.25, rng()),
          size: lerp(2.2, 3.3, rng()),
          maxTrail: 7,
          headCol: pHead,
          tailCol: pTail,
          sparkCol: pal.sparkle,
          phase: rng() * Math.PI * 2,
          strobeFreq: 0
        });
      } else if (type === 'chrysanthemum') {
        var isInner = (p % 4 === 0);
        var cSpd = (isInner ? lerp(88, 124, rng()) : lerp(164, 212, rng())) * scale;
        this._pushFwParticle({
          type: 'chrysanthemum',
          x: cx,
          y: cy,
          vx: Math.cos(theta) * cSpd,
          vy: Math.sin(theta) * cSpd,
          drag: lerp(1.95, 2.35, rng()),
          gravity: 42 * scale,
          age: 0,
          life: lerp(1.95, 2.45, rng()),
          size: lerp(2.0, 2.9, rng()),
          maxTrail: 12,
          headCol: isInner ? pal.core : pal.primary,
          tailCol: pal.tail,
          sparkCol: pal.sparkle,
          phase: rng() * Math.PI * 2,
          strobeFreq: 0
        });
      } else {
        // strobe (airy silver-blue pearl stars, calm ~2-3 Hz twinkle)
        var sSpd = lerp(65, 168, radialFactor * 0.55 + rng() * 0.45) * scale;
        this._pushFwParticle({
          type: 'strobe',
          x: cx,
          y: cy,
          vx: Math.cos(theta) * sSpd,
          vy: Math.sin(theta) * sSpd,
          drag: lerp(2.65, 3.15, rng()),
          gravity: 26 * scale,
          age: 0,
          life: lerp(2.15, 2.85, rng()),
          size: lerp(2.0, 3.1, rng()),
          maxTrail: 4,
          headCol: pal.core,
          tailCol: pal.tail,
          sparkCol: pal.sparkle,
          phase: rng() * Math.PI * 2,
          strobeFreq: lerp(12.5, 18.8, rng()) // ~2.0 - 3.0 Hz
        });
      }
    }

    // Feathery secondary trailing ember tips for willow & chrysanthemum blooms
    if (type === 'willow' || type === 'chrysanthemum') {
      var featherDesired = Math.round((type === 'willow' ? 18 : 14) * qScale);
      var featherCount = this._makeParticleCapRoom(featherDesired);
      for (var fw = 0; fw < featherCount; fw++) {
        var fTheta = rng() * Math.PI * 2;
        var fSpd = (type === 'willow' ? lerp(58, 132, rng()) : lerp(76, 148, rng())) * scale;
        this._pushFwParticle({
          type: type + '-feather',
          x: cx,
          y: cy,
          vx: Math.cos(fTheta) * fSpd,
          vy: Math.sin(fTheta) * fSpd - (type === 'willow' ? 10 * scale : 0),
          drag: lerp(3.15, 3.85, rng()),
          gravity: (type === 'willow' ? 56 : 38) * scale,
          age: 0,
          life: lerp(2.15, 2.85, rng()),
          size: lerp(1.05, 1.55, rng()),
          maxTrail: 6,
          headCol: [255, 232, 178],
          tailCol: pal.tail,
          sparkCol: [255, 224, 152],
          phase: rng() * Math.PI * 2,
          strobeFreq: lerp(4.2, 6.4, rng())
        });
      }
    }
  };

  FxRenderer.prototype.renderFireworks = function (ctx, params) {
    var p = params || {};
    var glow = p.glowIntensity != null ? p.glowIntensity : 1.0;

    ctx.save();

    // 0. Subtle upper-sky ambient reflection haze ('screen', strictly ultra-low alpha <= 0.14)
    if (this.skyHazes.length > 0) {
      ctx.globalCompositeOperation = 'screen';
      for (var hIdx = 0; hIdx < this.skyHazes.length; hIdx++) {
        var hz = this.skyHazes[hIdx];
        var hu = clamp(hz.age / hz.life, 0, 1);
        var hFade = Math.sin(Math.min(1, hu * 1.45) * Math.PI * 0.5) * Math.pow(1 - hu, 1.15);
        var hAlpha = Math.min(0.14, hFade * hz.peakAlpha * Math.min(glow, 1.15));
        if (hAlpha <= 0.003) continue;

        var hGrad = ctx.createRadialGradient(hz.x, hz.y, 0, hz.x, hz.y, hz.radius);
        hGrad.addColorStop(0, rgba(hz.color, 1));
        hGrad.addColorStop(0.45, rgba(hz.color, 0.48));
        hGrad.addColorStop(1, rgba(hz.color, 0));
        ctx.globalAlpha = hAlpha;
        ctx.fillStyle = hGrad;
        ctx.beginPath();
        ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 1. Ascending rocket trails
    for (var s = 0; s < this.shells.length; s++) {
      var sh = this.shells[s];
      var tr = sh.trail;
      if (tr.length >= 2) {
        ctx.globalCompositeOperation = 'source-over';
        for (var j = 1; j < tr.length; j++) {
          var frac = j / tr.length;
          ctx.strokeStyle = rgba('#f7d086', frac * 0.72);
          ctx.lineWidth = 0.7 + frac * 1.9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tr[j - 1].x, tr[j - 1].y);
          ctx.lineTo(tr[j].x, tr[j].y);
          ctx.stroke();
        }
      }

      // Rocket warm spark head (screen, capped <= 0.52)
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.50, 0.46 * glow);
      ctx.fillStyle = '#ffeab8';
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = Math.min(0.52, 0.50);
      ctx.fillStyle = '#fff4d8';
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Burst silk trails (STRICTLY 'source-over' for rich velvety color)
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round';
    for (var i = 0; i < this.fwParticles.length; i++) {
      var pt = this.fwParticles[i];
      var lifeFrac = clamp(1 - pt.age / pt.life, 0, 1);
      if (lifeFrac <= 0.01) continue;

      var fade = Math.pow(lifeFrac, pt.type === 'willow' ? 0.85 : 1.15);
      var mod = 1.0;
      if (pt.strobeFreq > 0) {
        var wave = 0.5 + 0.5 * Math.sin(pt.age * pt.strobeFreq + pt.phase);
        mod = 0.25 + 0.75 * wave * wave;
      }

      var pts = pt.trail;
      if (pts.length >= 2) {
        for (var k = 1; k < pts.length; k++) {
          var segFrac = k / pts.length;
          var segAlpha = fade * segFrac * (pt.type === 'strobe' ? 0.36 * mod : 0.72);
          var segCol = segFrac < 0.55 ? pt.tailCol : pt.headCol;
          ctx.globalAlpha = segAlpha;
          ctx.strokeStyle = rgba(segCol, 1);
          ctx.lineWidth = Math.max(0.55, pt.size * (0.28 + 0.62 * segFrac));
          ctx.beginPath();
          ctx.moveTo(pts[k - 1].x, pts[k - 1].y);
          ctx.lineTo(pts[k].x, pts[k].y);
          ctx.stroke();
        }

        // Fine feathery secondary shimmer tips at tail ends for willow & chrysanthemum
        if ((pt.type === 'willow' || pt.type === 'chrysanthemum') && pts.length >= 3 && lifeFrac > 0.12 && lifeFrac < 0.76) {
          var tailPt = pts[0];
          var nextPt = pts[1];
          var tdx = tailPt.x - nextPt.x;
          var tdy = tailPt.y - nextPt.y;
          var tLen = Math.hypot(tdx, tdy) || 1;
          var nx = -tdy / tLen;
          var ny = tdx / tLen;
          var featherEnv = Math.sin(clamp((lifeFrac - 0.12) / 0.64, 0, 1) * Math.PI);
          var crackle = 0.40 + 0.60 * (0.5 + 0.5 * Math.sin(pt.age * 6.8 + pt.phase));
          var tipLen = Math.min(8.5, Math.max(2.6, tLen * 0.75)) * (0.7 + 0.3 * crackle);
          var featherAlpha = fade * featherEnv * crackle * 0.48;

          if (featherAlpha > 0.02) {
            ctx.globalAlpha = featherAlpha;
            ctx.strokeStyle = rgba(pt.sparkCol, 1);
            ctx.lineWidth = Math.max(0.42, pt.size * 0.24);
            ctx.beginPath();
            ctx.moveTo(nextPt.x, nextPt.y);
            ctx.lineTo(tailPt.x + nx * tipLen * 0.55, tailPt.y + ny * tipLen * 0.55);
            ctx.moveTo(nextPt.x, nextPt.y);
            ctx.lineTo(tailPt.x - nx * tipLen * 0.55, tailPt.y - ny * tipLen * 0.55);
            ctx.stroke();

            // Gentle warm amber/champagne crackle micro-dots at feathered tail tips
            ctx.fillStyle = rgba(pt.sparkCol, 1);
            ctx.beginPath();
            ctx.arc(tailPt.x + nx * tipLen * 0.55, tailPt.y + ny * tipLen * 0.55, Math.max(0.65, pt.size * 0.30), 0, Math.PI * 2);
            ctx.arc(tailPt.x - nx * tipLen * 0.55, tailPt.y - ny * tipLen * 0.55, Math.max(0.65, pt.size * 0.28), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Solid velvet core head on source-over so hues stay lush and saturated
      ctx.globalAlpha = fade * (pt.type === 'strobe' || pt.type === 'heart-inner' ? 0.76 * mod : 0.86);
      ctx.fillStyle = rgba(pt.headCol, 1);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.62 + 0.32 * lifeFrac), 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Delicate bloom glow & sparkle heads (STRICTLY 'screen', alpha <= 0.52)
    ctx.globalCompositeOperation = 'screen';
    for (var g = 0; g < this.fwParticles.length; g++) {
      var gp = this.fwParticles[g];
      var gLife = clamp(1 - gp.age / gp.life, 0, 1);
      if (gLife <= 0.02) continue;

      var gFade = Math.pow(gLife, 1.05);
      var gMod = 1.0;
      if (gp.strobeFreq > 0) {
        var sw = 0.5 + 0.5 * Math.sin(gp.age * gp.strobeFreq + gp.phase);
        gMod = 0.20 + 0.80 * sw * sw;
      }

      var bloomAlpha = Math.min(0.52, gFade * gMod * 0.34 * glow);
      if (bloomAlpha > 0.015) {
        ctx.globalAlpha = bloomAlpha;
        ctx.fillStyle = rgba(gp.sparkCol, 1);
        ctx.beginPath();
        ctx.arc(gp.x, gp.y, gp.size * 2.15, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft tail-end champagne shimmer dot for willow & chrysanthemum
      if ((gp.type === 'willow' || gp.type === 'chrysanthemum') && (g & 1) === 0 && gp.trail.length >= 2 && gLife > 0.14 && gLife < 0.74) {
        var tailTip = gp.trail[0];
        var tailTw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(gp.age * 7.2 + gp.phase));
        var tailAlpha = Math.min(0.32, gFade * tailTw * 0.34 * glow);
        if (tailAlpha > 0.015) {
          ctx.globalAlpha = tailAlpha;
          ctx.fillStyle = rgba(gp.sparkCol, 1);
          ctx.beginPath();
          ctx.arc(tailTip.x, tailTip.y, gp.size * 0.88, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Soft diamond glint on strobe / heart-inner / willow ember peak
      if ((gp.strobeFreq > 0 && gMod > 0.72) || (gp.type === 'chrysanthemum' && (g & 3) === 0 && gLife > 0.35)) {
        var starAlpha = Math.min(0.50, gFade * gMod * (gp.type === 'heart' ? 0.36 : 0.48));
        var glintRadius = gp.type === 'heart-inner' ? gp.size * 1.9 * gMod : gp.size * 2.4 * gMod;
        ctx.globalAlpha = starAlpha;
        ctx.fillStyle = rgba(gp.headCol || gp.sparkCol, 1);
        drawFourPointStar(ctx, gp.x, gp.y, glintRadius, gp.phase);
      }
    }

    ctx.restore();
  };

  // ---------------------------------------------------------------------------
  // 4. Luminous Gilded Storybook Calligraphy Sky Text
  // ---------------------------------------------------------------------------
  FxRenderer.prototype.setSkyText = function (text) {
    var clean = String(text || '').trim();
    if (!clean && !this._skyTextInitialized) {
      clean = '圣诞快乐';
    }
    this.skyTextText = clean;
    this.skyTextValue = clean;
    this.skyText = clean;
    this.skyTextMode = 'calligraphy';
    this.skyTextPoints = [];
    this._skySheenKey = '';
  };

  FxRenderer.prototype._buildSkyTextFont = function (fontSize) {
    return '600 ' + fontSize.toFixed(2) + 'px "STKaiti", "KaiTi", "Kaiti SC", "Songti SC", "STSong", "Noto Serif SC", serif';
  };

  FxRenderer.prototype._measureCalligraphyLine = function (ctx, chars, fontSize, trackFrac) {
    ctx.font = this._buildSkyTextFont(fontSize);
    var trackingPx = fontSize * trackFrac;
    var charWidths = new Array(chars.length);
    var totalW = 0;
    for (var i = 0; i < chars.length; i++) {
      var cw = ctx.measureText(chars[i]).width || fontSize;
      charWidths[i] = cw;
      totalW += cw;
    }
    totalW += Math.max(0, chars.length - 1) * trackingPx;
    return {
      charWidths: charWidths,
      trackingPx: trackingPx,
      totalW: totalW
    };
  };

  FxRenderer.prototype._renderSheenLayer = function (ctx, chars, charLayouts, fontSize, totalW, boxW, boxH, progress, t, overallFade, glow) {
    if (typeof document === 'undefined') return;
    if (!this._skySheenCanvas) {
      this._skySheenCanvas = document.createElement('canvas');
    }
    if (!this._skyMaskCanvas) {
      this._skyMaskCanvas = document.createElement('canvas');
    }

    var sheenScale = clamp(this.dpr || 1, 1, 2);
    var pixelW = Math.max(2, Math.round(boxW * sheenScale));
    var pixelH = Math.max(2, Math.round(boxH * sheenScale));
    var sheenCanvas = this._skySheenCanvas;
    if (sheenCanvas.width !== pixelW || sheenCanvas.height !== pixelH) {
      sheenCanvas.width = pixelW;
      sheenCanvas.height = pixelH;
      this._skySheenKey = '';
    }
    var sctx = sheenCanvas.getContext('2d');
    if (!sctx) return;

    var fontSpec = this._buildSkyTextFont(fontSize);
    var settled = progress >= 0.999;

    sctx.save();
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, pixelW, pixelH);

    if (settled) {
      var key = this.skyTextText + '|' + Math.round(fontSize * 10) + '|' + Math.round(totalW) + '|' + pixelW + 'x' + pixelH;
      var maskCanvas = this._skyMaskCanvas;
      if (this._skySheenKey !== key || maskCanvas.width !== pixelW || maskCanvas.height !== pixelH) {
        maskCanvas.width = pixelW;
        maskCanvas.height = pixelH;
        var mctx = maskCanvas.getContext('2d');
        if (mctx) {
          mctx.setTransform(1, 0, 0, 1, 0, 0);
          mctx.clearRect(0, 0, pixelW, pixelH);
          mctx.setTransform(sheenScale, 0, 0, sheenScale, boxW * 0.5 * sheenScale, boxH * 0.5 * sheenScale);
          mctx.font = fontSpec;
          mctx.textAlign = 'center';
          mctx.textBaseline = 'middle';
          mctx.fillStyle = '#ffffff';
          for (var i = 0; i < charLayouts.length; i++) {
            var mc = charLayouts[i];
            mctx.save();
            mctx.translate(mc.x, mc.baseY);
            if (mc.rot) mctx.rotate(mc.rot);
            mctx.fillText(mc.ch, 0, 0);
            mctx.restore();
          }
        }
        this._skySheenKey = key;
      }
      sctx.globalCompositeOperation = 'source-over';
      sctx.drawImage(maskCanvas, 0, 0);
    } else {
      sctx.setTransform(sheenScale, 0, 0, sheenScale, boxW * 0.5 * sheenScale, boxH * 0.5 * sheenScale);
      sctx.globalCompositeOperation = 'source-over';
      sctx.font = fontSpec;
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillStyle = '#ffffff';
      for (var j = 0; j < charLayouts.length; j++) {
        var c = charLayouts[j];
        if (c.alpha <= 0.01) continue;
        sctx.save();
        sctx.translate(c.x, c.y);
        if (c.rot) sctx.rotate(c.rot);
        sctx.scale(c.scale, c.scale);
        sctx.globalAlpha = c.alpha;
        sctx.fillText(c.ch, 0, 0);
        sctx.restore();
      }
    }

    // Compute sweeping diagonal champagne-cream sheen position:
    // Entrance sweep as progress -> 1, plus periodic 4.6s gold-leaf sweep once settled
    var sweepU = -1;
    if (!settled) {
      if (progress > 0.35) {
        sweepU = lerp(-0.28, 1.28, smoothstep(0.35, 0.99, progress));
      }
    } else {
      var cycle = (t % 4.6) / 4.6;
      if (cycle < 0.42) {
        sweepU = lerp(-0.28, 1.28, easeInOutSine(cycle / 0.42));
      }
    }

    if (sweepU >= -0.28 && sweepU <= 1.28) {
      // source-in clips the sweeping champagne-cream gradient strictly to the white glyph mask
      sctx.setTransform(sheenScale, 0, 0, sheenScale, 0, 0);
      sctx.globalCompositeOperation = 'source-in';
      sctx.globalAlpha = 1.0;

      var bandCenter = lerp(-totalW * 0.65, totalW * 0.65, sweepU) + boxW * 0.5;
      var bandHalf = Math.max(fontSize * 1.15, totalW * 0.22);
      var slant = boxH * 0.28;
      var sheenGrad = sctx.createLinearGradient(
        bandCenter - bandHalf - slant,
        0,
        bandCenter + bandHalf + slant,
        boxH
      );
      sheenGrad.addColorStop(0.0, 'rgba(255, 250, 230, 0)');
      sheenGrad.addColorStop(0.34, 'rgba(255, 250, 230, 0)');
      sheenGrad.addColorStop(0.47, 'rgba(255, 251, 234, 0.68)');
      sheenGrad.addColorStop(0.50, 'rgba(255, 254, 246, 0.98)');
      sheenGrad.addColorStop(0.53, 'rgba(255, 251, 234, 0.68)');
      sheenGrad.addColorStop(0.66, 'rgba(255, 250, 230, 0)');
      sheenGrad.addColorStop(1.0, 'rgba(255, 250, 230, 0)');

      sctx.fillStyle = sheenGrad;
      sctx.fillRect(0, 0, boxW, boxH);
      sctx.restore();

      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.38, overallFade * 0.38 * glow);
      ctx.drawImage(sheenCanvas, -boxW * 0.5, -boxH * 0.5, boxW, boxH);
    } else {
      sctx.restore();
    }
  };

  FxRenderer.prototype.renderSkyText = function (ctx, params) {
    var p = params || {};
    var progress = clamp(p.skyTextProgress != null ? p.skyTextProgress : 0, 0, 1);
    if (progress <= 0.002 || !this.skyTextText) return;

    var chars = Array.from(this.skyTextText);
    if (chars.length === 0) return;

    var w = p.w || this.w;
    var h = p.h || this.h;
    var t = p.t || 0;
    var isMobile = !!p.isMobile || (w < 680);
    var skyScale = p.skyTextScale != null ? p.skyTextScale : (p.skyScale != null ? p.skyScale : 1.0);
    var glow = p.glowIntensity != null ? p.glowIntensity : 1.0;
    var px = p.parallaxX || 0;
    var py = p.parallaxY || 0;
    var storyYaw = p.storyYaw || 0;
    var theme = this._getTheme(p.theme);
    var treeBounds = p.treeBounds || null;
    var isStrawberry = !!(theme && theme.id === 'strawberry');

    ctx.save();

    // Responsive sizing & horizontal clamp
    var fontSize = h * (isMobile ? 0.072 : 0.082) * skyScale;
    var trackFrac = chars.length <= 5 ? 0.22 : 0.10;
    var measured = this._measureCalligraphyLine(ctx, chars, fontSize, trackFrac);

    var maxW = w * (isMobile ? 0.84 : 0.58);
    if (measured.totalW > maxW && measured.totalW > 0) {
      fontSize *= maxW / measured.totalW;
      measured = this._measureCalligraphyLine(ctx, chars, fontSize, trackFrac);
    }

    // Vertical placement & strict anti-collision against tree star and top margin
    var totalH = fontSize * 1.40;
    var minTopY = h * 0.045;
    var starY = treeBounds
      ? (treeBounds.starCenterY != null ? treeBounds.starCenterY
        : (treeBounds.starY != null ? treeBounds.starY : treeBounds.topY))
      : null;
    var starClearance = Math.max(24, h * 0.045);
    var maxBottomY = starY != null ? (starY - starClearance) : (h * 0.45);
    var availH = Math.max(22, maxBottomY - minTopY);

    if (totalH > availH) {
      fontSize *= availH / totalH;
      measured = this._measureCalligraphyLine(ctx, chars, fontSize, trackFrac);
      totalH = fontSize * 1.40;
    }

    var centerY = h * (isMobile ? 0.205 : 0.158) + py * 6;
    if (centerY + totalH * 0.5 > maxBottomY) {
      centerY = maxBottomY - totalH * 0.5;
    }
    if (centerY - totalH * 0.5 < minTopY) {
      centerY = minTopY + totalH * 0.5;
    }

    // Horizontal center & crescent moon guard
    var totalW = measured.totalW;
    var centerX = w * 0.50 + px * 12 - storyYaw * w * 0.08;
    var moonRightGuard = w * (isMobile ? 0.23 : 0.235);
    if (centerX - totalW * 0.5 < moonRightGuard) {
      var shift = moonRightGuard - (centerX - totalW * 0.5);
      if (centerX + totalW * 0.5 + shift <= w * 0.94) {
        centerX += shift;
      } else {
        centerX += Math.max(0, w * 0.94 - (centerX + totalW * 0.5));
      }
    }

    // Build per-character layout with gentle festive upward arch & staggered unveil
    var useArch = chars.length >= 2 && chars.length <= 6;
    var staggerStep = chars.length <= 5 ? 0.10 : Math.min(0.10, 0.40 / Math.max(1, chars.length - 1));
    var charLayouts = new Array(chars.length);
    var curX = -totalW * 0.5;

    for (var i = 0; i < chars.length; i++) {
      var cw = measured.charWidths[i];
      var cx = curX + cw * 0.5;
      curX += cw + measured.trackingPx;

      var u = useArch ? ((i / (chars.length - 1)) * 2 - 1) : 0;
      var archY = useArch ? (u * u * fontSize * 0.075) : 0;
      var archRot = useArch ? (u * 0.028) : 0;
      var charU = easeOutCubic(clamp((progress - i * staggerStep) / 0.60, 0, 1));
      var offsetY = (1 - charU) * 14;
      var scale = lerp(0.93, 1.0, charU);

      charLayouts[i] = {
        ch: chars[i],
        x: cx,
        baseY: archY,
        y: archY + offsetY,
        rot: archRot,
        scale: scale,
        alpha: charU
      };
    }

    var overallFade = smoothstep(0.0, 0.24, progress);

    // Subtle 3D perspective tilt around phrase container center
    var tiltAngle = px * 0.12 + storyYaw * 0.25;
    var perspScaleX = clamp(Math.cos(tiltAngle), 0.88, 1.0);
    var microSkewY = clamp(px * 0.015 - storyYaw * 0.025, -0.04, 0.04);

    ctx.translate(centerX, centerY);
    ctx.transform(perspScaleX, microSkewY, 0, 1, 0, 0);

    // Layer 1: Atmospheric champagne-gold radial glow ('source-over', alpha <= 0.16 * glow)
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    var glowRx = Math.max(totalW * 0.78, fontSize * 2.3);
    var glowRy = fontSize * 1.15;
    ctx.scale(1, glowRy / Math.max(1, glowRx));
    var auraGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, glowRx);
    if (isStrawberry) {
      auraGrad.addColorStop(0.0, 'rgba(255, 224, 212, 1)');
      auraGrad.addColorStop(0.50, 'rgba(249, 208, 196, 0.36)');
      auraGrad.addColorStop(1.0, 'rgba(249, 208, 196, 0)');
    } else {
      auraGrad.addColorStop(0.0, 'rgba(255, 234, 184, 1)');
      auraGrad.addColorStop(0.50, 'rgba(248, 214, 136, 0.36)');
      auraGrad.addColorStop(1.0, 'rgba(248, 214, 136, 0)');
    }
    ctx.globalAlpha = Math.min(0.16 * glow, overallFade * 0.15 * glow);
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, 0, glowRx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Layer 2: Delicate storybook underline flourish (—— ✦ ——)
    var flourishFade = smoothstep(0.28, 0.85, progress);
    if (flourishFade > 0.01) {
      var flourishY = fontSize * 0.66;
      var halfSpan = Math.min(Math.max(totalW * 0.44, fontSize * 1.25), w * 0.30);
      var innerGap = Math.max(10, fontSize * 0.22);

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = flourishFade * 0.88;
      var lineHalfThick = Math.max(0.75, fontSize * 0.016);
      var lineHex = isStrawberry ? '#ffe8df' : '#fff0c8';

      if (halfSpan > innerGap + 4) {
        // Left tapered champagne hairline
        var lGrad = ctx.createLinearGradient(-halfSpan, flourishY, -innerGap, flourishY);
        lGrad.addColorStop(0.0, rgba(lineHex, 0));
        lGrad.addColorStop(0.45, rgba(lineHex, 0.55));
        lGrad.addColorStop(1.0, rgba(lineHex, 0.92));
        ctx.fillStyle = lGrad;
        ctx.beginPath();
        ctx.moveTo(-halfSpan, flourishY);
        ctx.lineTo(-innerGap, flourishY - lineHalfThick);
        ctx.lineTo(-innerGap, flourishY + lineHalfThick);
        ctx.closePath();
        ctx.fill();

        // Right tapered champagne hairline
        var rGrad = ctx.createLinearGradient(innerGap, flourishY, halfSpan, flourishY);
        rGrad.addColorStop(0.0, rgba(lineHex, 0.92));
        rGrad.addColorStop(0.55, rgba(lineHex, 0.55));
        rGrad.addColorStop(1.0, rgba(lineHex, 0));
        ctx.fillStyle = rGrad;
        ctx.beginPath();
        ctx.moveTo(halfSpan, flourishY);
        ctx.lineTo(innerGap, flourishY - lineHalfThick);
        ctx.lineTo(innerGap, flourishY + lineHalfThick);
        ctx.closePath();
        ctx.fill();
      }

      // Crisp 4-point diamond star centerpiece
      ctx.fillStyle = isStrawberry ? '#fff4ef' : '#fff7dc';
      drawFourPointStar(ctx, 0, flourishY, fontSize * 0.09, 0);
      ctx.restore();
    }

    // Layers 3, 4, 5: Calligraphic Glyphs (zero blur, zero dot-circles)
    ctx.font = this._buildSkyTextFont(fontSize);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'source-over';

    var glyphGrad = ctx.createLinearGradient(0, -fontSize * 0.52, 0, fontSize * 0.52);
    if (isStrawberry) {
      glyphGrad.addColorStop(0.0, '#fff8f6');
      glyphGrad.addColorStop(0.5, '#f9d0c4');
      glyphGrad.addColorStop(1.0, '#e09e8d');
    } else {
      glyphGrad.addColorStop(0.0, '#fff9e8');
      glyphGrad.addColorStop(0.5, '#f8d688');
      glyphGrad.addColorStop(1.0, '#dda04c');
    }
    var bevelColor = isStrawberry ? '#ba7d75' : '#b57834';

    for (var gIdx = 0; gIdx < charLayouts.length; gIdx++) {
      var c = charLayouts[gIdx];
      if (c.alpha <= 0.005) continue;

      ctx.save();
      ctx.translate(c.x, c.y);
      if (c.rot) ctx.rotate(c.rot);
      ctx.scale(c.scale, c.scale);

      // Layer 3: Crisp warm cocoa-plum drop shadow (offset 0, 3px)
      ctx.globalAlpha = c.alpha;
      ctx.fillStyle = 'rgba(26, 16, 26, 0.48)';
      ctx.fillText(c.ch, 0, 3);

      // Layer 4: Subtle 2px embossed warm bronze-gold micro-bevel (offset 0, 1.8px)
      ctx.globalAlpha = c.alpha * 0.92;
      ctx.fillStyle = bevelColor;
      ctx.fillText(c.ch, 0, 1.8);

      // Layer 5: Rich smooth metallic champagne-gold gradient fill + 0.85px pale-cream rim stroke
      ctx.globalAlpha = c.alpha;
      ctx.fillStyle = glyphGrad;
      ctx.fillText(c.ch, 0, 0);

      ctx.strokeStyle = 'rgba(255, 250, 234, 0.62)';
      ctx.lineWidth = 0.85;
      ctx.strokeText(c.ch, 0, 0);

      ctx.restore();
    }

    // Layer 6a: Animated Traveling Gold-Leaf Light Sheen ('screen', alpha <= 0.38)
    var sheenPadX = Math.ceil(fontSize * 0.9);
    var sheenPadY = Math.ceil(fontSize * 0.9);
    var sheenBoxW = Math.ceil(totalW + sheenPadX * 2);
    var sheenBoxH = Math.ceil(fontSize * 1.6 + sheenPadY * 2);
    this._renderSheenLayer(ctx, chars, charLayouts, fontSize, totalW, sheenBoxW, sheenBoxH, progress, t, overallFade, glow);

    // Layer 6b: 11 tiny wispy 4-point diamond starlight glints twinkling around the OUTER aura
    var glintCount = 11;
    var halfBoxW = totalW * 0.52 + fontSize * 0.14;
    var halfBoxH = fontSize * 0.56 + fontSize * 0.12;
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = isStrawberry ? '#fff2ec' : '#fff5d8';

    for (var k = 0; k < glintCount; k++) {
      var ang = (k / glintCount) * Math.PI * 2 + 0.28 + ((k % 3) - 1) * 0.09;
      var dirX = Math.cos(ang);
      var dirY = Math.sin(ang);
      var boxScale = 1 / Math.max(Math.abs(dirX) / Math.max(1, halfBoxW), Math.abs(dirY) / Math.max(1, halfBoxH));
      var extra = fontSize * (0.08 + ((k * 37) % 10) * 0.022);
      var gx = dirX * (boxScale + extra);
      var gy = dirY * (boxScale + extra * 0.72);

      var twRaw = Math.sin(t * (2.1 + (k % 4) * 0.45) + k * 1.73);
      if (twRaw <= -0.15) continue;
      var twNorm = clamp((twRaw + 0.15) / 1.15, 0, 1);
      var starR = lerp(2.5, 5.5, twNorm * (0.55 + 0.45 * ((k % 3) / 2)));

      ctx.globalAlpha = Math.min(0.38, overallFade * twNorm * 0.36 * glow);
      drawFourPointStar(ctx, gx, gy, starR, t * 0.45 + k * 0.65);
    }

    ctx.restore();
  };

  // ---------------------------------------------------------------------------
  // 5. Simulation Update, Counts & Seek/Fast-Forward Helper
  // ---------------------------------------------------------------------------
  FxRenderer.prototype.update = function (dt, params) {
    var stepDt = clamp(dt || 0, 0, 0.08);
    if (stepDt <= 0) return;

    var p = params || {};
    var w = p.w || this.w;
    var h = p.h || this.h;
    if (w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
    }
    if (p.quality && p.quality !== this.quality) {
      this.quality = p.quality;
      this._rebalanceSnow();
    }

    var t = p.t || 0;
    var storyTime = p.storyTime || 0;
    var spiralEnd = 6.85;

    // Reset arrival burst flag & random candy motes if user scrubbed back before star hand-off
    if (storyTime < spiralEnd - 0.4) {
      this._arrivalBurstDone = false;
      if (this.candyMotes.length > 0) {
        this.candyMotes.length = 0;
      }
    }

    // 1. Update ambient snowflakes
    for (var i = 0; i < this.snowflakes.length; i++) {
      var f = this.snowflakes[i];
      f.y += f.vy * stepDt;
      if (f.y > h + 18) {
        f.y = -14 - Math.random() * 24;
        f.x = Math.random() * (w + 30) - 15;
      }
    }

    // 2. Update burst snowflakes (swirling gusts, decaying cleanly over 5-6s)
    for (var b = this.burstFlakes.length - 1; b >= 0; b--) {
      var bf = this.burstFlakes[b];
      bf.age += stepDt;
      if (bf.age >= bf.maxLife || bf.y > h + 32) {
        this.burstFlakes.splice(b, 1);
        continue;
      }
      bf.x += bf.vxGust * stepDt;
      bf.vxGust *= Math.exp(-0.45 * stepDt);
      bf.y += bf.vy * stepDt;
    }

    // 3. Update Wish-Star sugar-star emission & arrival shower
    var geom = this._getWishStarGeometry(p);
    if (geom.mode === 'descent' || geom.mode === 'spiral') {
      var emitRate = geom.mode === 'spiral' ? 42 : 34;
      this._trailEmitAccum += stepDt * emitRate;
      while (this._trailEmitAccum >= 1) {
        this._trailEmitAccum -= 1;
        var backVx = -Math.cos(geom.angle) * lerp(12, 28, Math.random()) + (Math.random() - 0.5) * 14;
        var backVy = -Math.sin(geom.angle) * lerp(12, 28, Math.random()) + lerp(6, 18, Math.random());
        var offsetDist = 10 * geom.scale;
        this._emitSugarStar(
          geom.x - Math.cos(geom.angle) * offsetDist + (Math.random() - 0.5) * 6,
          geom.y - Math.sin(geom.angle) * offsetDist + (Math.random() - 0.5) * 6,
          backVx,
          backVy,
          Math.random() < 0.38,
          lerp(0.95, 1.70, Math.random()),
          lerp(1.8, 4.0, Math.random())
        );
      }
    } else if (geom.mode === 'idle') {
      this._trailEmitAccum += stepDt * 5.5;
      while (this._trailEmitAccum >= 1) {
        this._trailEmitAccum -= 1;
        this._emitSugarStar(
          geom.x + (Math.random() - 0.5) * 44,
          geom.y + (Math.random() - 0.5) * 24,
          (Math.random() - 0.5) * 10,
          lerp(-14, -4, Math.random()),
          Math.random() < 0.32,
          lerp(1.2, 2.0, Math.random()),
          lerp(1.6, 3.0, Math.random())
        );
      }
    }

    if (!this._arrivalBurstDone && storyTime >= spiralEnd && storyTime <= spiralEnd + 0.8 && this._lastStoryTime <= spiralEnd + 0.15) {
      this._arrivalBurstDone = true;
      this._triggerArrivalSparkleShower(geom.anchors.starX, geom.anchors.starY);
    }
    this._lastStoryTime = storyTime;

    // 3b. Organic random frosting snow gusts & floating pastel candy clusters (storyTime >= 7.0s)
    if (storyTime >= 7.0) {
      this._frostingGustTimer -= stepDt;
      if (this._frostingGustTimer <= 0) {
        this._frostingGustTimer = 5.5 + Math.random() * 4.0;
        this._spawnFrostingGust();
      }
      this._candyClusterTimer -= stepDt;
      if (this._candyClusterTimer <= 0) {
        this._candyClusterTimer = 3.2 + Math.random() * 3.0;
        this._spawnCandyCluster(geom.anchors);
      }
    }

    // Update floating candy & sugar-star motes
    for (var cm = this.candyMotes.length - 1; cm >= 0; cm--) {
      var mote = this.candyMotes[cm];
      mote.age += stepDt;
      if (mote.age >= mote.life) {
        this.candyMotes.splice(cm, 1);
        continue;
      }
      mote.x += mote.vx * stepDt;
      mote.y += mote.vy * stepDt;
      mote.rot += mote.rotSpeed * stepDt;
    }

    // Update drifting sugar stars
    for (var ts = this.trailStars.length - 1; ts >= 0; ts--) {
      var star = this.trailStars[ts];
      star.age += stepDt;
      if (star.age >= star.life) {
        this.trailStars.splice(ts, 1);
        continue;
      }
      star.vx *= Math.exp(-1.2 * stepDt);
      star.vy += 12 * stepDt; // lazy downward float
      star.x += (star.vx + Math.sin(t * 2.5 + star.twinklePhase) * 6) * stepDt;
      star.y += star.vy * stepDt;
      star.rot += star.rotSpeed * stepDt;
    }

    // 4. Update ascending firework shells along ballistic parabolic arc
    for (var shIdx = this.shells.length - 1; shIdx >= 0; shIdx--) {
      var sh = this.shells[shIdx];
      sh.age += stepDt;
      var u = clamp(sh.age / sh.flightTime, 0, 1);
      var yCurve = 1 - (1 - u) * (1 - u); // Parabolic deceleration to apex
      var xCurve = easeOutQuad(u);
      sh.x = lerp(sh.startX, sh.targetX, xCurve) + sh.curveOffset * Math.sin(Math.PI * u);
      sh.y = lerp(sh.startY, sh.targetY, yCurve);

      sh.trail.push({ x: sh.x, y: sh.y });
      if (sh.trail.length > 14) {
        sh.trail.shift();
      }

      if (u >= 1) {
        this.shells.splice(shIdx, 1);
        this._burstShell(sh);
      }
    }

    // 5. Update burst firework particles
    for (var fp = this.fwParticles.length - 1; fp >= 0; fp--) {
      var pt = this.fwParticles[fp];
      pt.age += stepDt;
      if (pt.age >= pt.life) {
        this.fwParticles.splice(fp, 1);
        continue;
      }

      var damp = Math.exp(-pt.drag * stepDt);
      pt.vx *= damp;
      pt.vy = pt.vy * damp + pt.gravity * stepDt;
      pt.x += pt.vx * stepDt;
      pt.y += pt.vy * stepDt;

      pt.trail.push({ x: pt.x, y: pt.y });
      if (pt.trail.length > pt.maxTrail) {
        pt.trail.shift();
      }
    }

    // 6. Update upper-sky ambient reflection hazes
    for (var hzIdx = this.skyHazes.length - 1; hzIdx >= 0; hzIdx--) {
      var hz = this.skyHazes[hzIdx];
      hz.age += stepDt;
      if (hz.age >= hz.life) {
        this.skyHazes.splice(hzIdx, 1);
      }
    }
  };

  FxRenderer.prototype.fastForwardFx = function (dt, steps, params) {
    var stepDt, count, baseParams;
    if (typeof steps === 'object' && steps !== null) {
      // Alternate signature: fastForwardFx(totalDuration, params)
      var total = Math.max(0, dt || 0);
      stepDt = 1 / 30;
      count = Math.max(1, Math.ceil(total / stepDt));
      stepDt = total / count;
      baseParams = steps;
    } else {
      stepDt = clamp(dt || (1 / 60), 0.001, 0.08);
      count = Math.max(0, steps | 0);
      baseParams = params || {};
    }

    if (count <= 0 || stepDt <= 0) return;

    // Shallow copy params so caller object is never mutated
    var simParams = {};
    var keys = Object.keys(baseParams);
    for (var k = 0; k < keys.length; k++) {
      simParams[keys[k]] = baseParams[keys[k]];
    }
    var endT = simParams.t || 0;
    var endStory = simParams.storyTime || 0;
    var totalElapsed = stepDt * count;
    simParams.t = Math.max(0, endT - totalElapsed);

    for (var i = 0; i < count; i++) {
      simParams.t += stepDt;
      if (endStory >= totalElapsed) {
        simParams.storyTime = (endStory - totalElapsed) + (i + 1) * stepDt;
      } else if (endStory > 0) {
        simParams.storyTime = endStory * ((i + 1) / count);
      } else {
        simParams.storyTime = 0;
      }
      this.update(stepDt, simParams);
    }
  };

  FxRenderer.prototype.getActiveCounts = function () {
    return {
      snowflakes: this.snowflakes.length + this.burstFlakes.length,
      fwParticles: this.fwParticles.length,
      shells: this.shells.length,
      skyTextPoints: this.skyTextPoints.length
    };
  };

  var CC = getDefaultCC();
  CC.FxRenderer = FxRenderer;
  global.CreamChristmas = CC;
})(typeof window !== 'undefined' ? window : globalThis);
