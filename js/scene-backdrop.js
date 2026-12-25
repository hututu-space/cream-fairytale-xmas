(function (global) {
  'use strict';

  var CreamChristmas = global.CreamChristmas = global.CreamChristmas || {};

  var WORLD_TREE_H = 420;
  var FOV = 820;

  function getMath(CC) {
    return (CC && CC.math) ? CC.math : CreamChristmas.math;
  }

  /**
   * Hand-painted watercolor storybook backdrop & gingerbread village renderer.
   * Paints sky gradient, cream nebula wisps, offscreen-masked crescent moon,
   * twinkling stars, 3 layered snow hills with warm bounce lighting,
   * 3 miniature gingerbread cottages with individually addressable windows,
   * starlight chimney smoke, stacked ribboned gifts, and sugar-dusted baby pines.
   */
  class BackdropRenderer {
    constructor(CC) {
      this.CC = CC || CreamChristmas;
      this.m = getMath(this.CC);

      this.w = 1280;
      this.h = 720;
      this.dpr = 1;
      this.quality = (this.CC.QUALITY && this.CC.QUALITY.balanced) || { starCount: 120 };

      this._paperCanvas = null;
      this._paperPattern = null;
      this._moonCanvas = null;
      this._moonKey = '';
      this._puffCanvas = null;
      this._sparkCanvas = null;

      this._stars = [];
      this._nebulae = [];
      this._mistWisps = [];
      this._smokePuffs = [];
      this._smokeSparks = [];
      this._hearthMotes = [];
      this._smokeAccum = [0, 0, 0];
      this._prevVillageLights = [0, 0, 0];
      this._hearthAccum = 0;
      this._burstBoost = 0;
      this._chimneyAnchors = [
        { x: 0, y: 0, active: false },
        { x: 0, y: 0, active: false },
        { x: 0, y: 0, active: false }
      ];

      this._initNebulae();
      this._initMistWisps();
      this._buildSprites();
    }

    /**
     * Pre-renders offscreen watercolor paper tile, puff/spark sprites, and star field.
     */
    resize(w, h, dpr, quality) {
      this.w = Math.max(1, w || 1280);
      this.h = Math.max(1, h || 720);
      this.dpr = Math.max(1, dpr || 1);
      if (quality) {
        this.quality = quality;
      }

      if (!this._paperCanvas) {
        this._buildPaperTile();
      }
      if (!this._puffCanvas || !this._sparkCanvas) {
        this._buildSprites();
      }
      this._buildStars();
      this._moonKey = '';
    }

    /**
     * Boosts chimney smoke output and releases a joyful flurry of golden starlight motes.
     */
    triggerChimneyBurst(amount) {
      var amt = (amount === undefined || amount === null) ? 1 : this.m.clamp(amount, 0.25, 3);
      this._burstBoost = Math.min(3.6, this._burstBoost + 1.5 * amt);

      var countSparks = Math.round(9 * amt);
      var countPuffs = Math.round(3 * amt);

      for (var i = 0; i < 3; i++) {
        var anchor = this._chimneyAnchors[i];
        if (!anchor || !anchor.active) continue;

        for (var p = 0; p < countPuffs; p++) {
          this._spawnSmokePuff(i, anchor.x, anchor.y, true);
        }
        for (var s = 0; s < countSparks; s++) {
          this._spawnSmokeSpark(i, anchor.x, anchor.y, true);
        }
      }
    }

    /**
     * Resolves 3D camera context & project3D(wx, wy, wz) projector from render/layout params.
     * Falls back cleanly to analytical inversion (FOV=820, WORLD_TREE_H=420) if project3D is omitted.
     */
    _resolveCameraContext(params, optW, optH) {
      var p = params || {};
      var w = optW || p.w || this.w;
      var h = optH || p.h || this.h;
      var isMobile = !!p.isMobile || (w <= 640) || (w / Math.max(1, h) < 0.85);
      var panorama = this.m.clamp(p.panoramaBlend !== undefined ? p.panoramaBlend : 0, 0, 1);

      var closeTreeHeight = w >= 1100
        ? Math.min(0.56 * h, 490)
        : (w >= 641 ? Math.min(0.54 * h, 415) : Math.min(0.315 * h, 270));
      var closeTreeCenterX = w >= 1100 ? 0.34 * w : (w >= 641 ? 0.32 * w : 0.50 * w);
      var closeTreeBaseY = w >= 1100 ? 0.77 * h : (w >= 641 ? 0.76 * h : 0.455 * h);

      var panoTreeCenterX = 0.50 * w;
      var panoTreeBaseY = w > 640 ? 0.75 * h : 0.635 * h;
      var panoTreeHeight = w > 640 ? Math.min(0.415 * h, 370) : Math.min(0.305 * h, 265);

      var treeCenterX = (typeof p.treeCenterX === 'number')
        ? p.treeCenterX
        : this.m.lerp(closeTreeCenterX, panoTreeCenterX, panorama);
      var treeBaseY = (typeof p.treeBaseY === 'number')
        ? p.treeBaseY
        : this.m.lerp(closeTreeBaseY, panoTreeBaseY, panorama);
      var treeHeight = (typeof p.treeHeight === 'number')
        ? p.treeHeight
        : this.m.lerp(closeTreeHeight, panoTreeHeight, panorama);

      var fgShiftX = (typeof p.fgShiftX === 'number') ? p.fgShiftX : (p.parallaxX || 0);
      var fgShiftY = (typeof p.fgShiftY === 'number') ? p.fgShiftY : (p.parallaxY || 0);

      var c3 = p.cam3d || null;
      var worldScale = (c3 && typeof c3.worldScale === 'number')
        ? c3.worldScale
        : (closeTreeHeight / WORLD_TREE_H);
      var vpCx = (c3 && typeof c3.vpCx === 'number') ? c3.vpCx : (w * 0.50);
      var vpCy = (c3 && typeof c3.vpCy === 'number') ? c3.vpCy : (h * (w <= 640 ? 0.38 : 0.52));
      var s0 = (c3 && typeof c3.s0 === 'number') ? c3.s0 : (treeHeight / WORLD_TREE_H);
      var safeS0 = Math.max(0.05, s0);
      var camZ = (c3 && typeof c3.camZ === 'number') ? c3.camZ : ((FOV * worldScale) / safeS0);
      var camX = (c3 && typeof c3.camX === 'number') ? c3.camX : ((vpCx - treeCenterX) / safeS0);
      var camY = (c3 && typeof c3.camY === 'number') ? c3.camY : ((vpCy - treeBaseY) / safeS0);
      var storyYaw = (c3 && typeof c3.storyYaw === 'number')
        ? c3.storyYaw
        : (typeof p.storyYaw === 'number' ? p.storyYaw : 0);
      var storyPitch = (c3 && typeof c3.storyPitch === 'number')
        ? c3.storyPitch
        : (typeof p.storyPitch === 'number' ? p.storyPitch : 0);

      var project3D;
      if (typeof p.project3D === 'function') {
        project3D = p.project3D;
      } else {
        var cosY = Math.cos(storyYaw);
        var sinY = Math.sin(storyYaw);
        var clampFn = this.m.clamp;
        project3D = function (wx, wy, wz) {
          var xw = wx || 0;
          var yw = wy || 0;
          var zw = wz || 0;
          var rx = xw * cosY + zw * sinY;
          var rz = -xw * sinY + zw * cosY;
          var dz = Math.max(140, camZ - rz);
          var s = (FOV / dz) * worldScale;
          var pitchY = storyPitch * zw * 0.42;
          var pFactor = zw === 0 ? 1.0 : clampFn(FOV / (FOV - zw * 1.15), 0.14, 1.55);
          return {
            x: vpCx + (rx - camX) * s + fgShiftX * pFactor,
            y: vpCy + (yw - camY + pitchY) * s + fgShiftY * pFactor,
            scale: s,
            depth: dz,
            pFactor: pFactor
          };
        };
      }

      var skyShiftX = -storyYaw * w * 0.16 - camX * 0.04 + fgShiftX * 0.14;
      var skyShiftY = -storyPitch * h * 0.14 - camY * 0.05 + fgShiftY * 0.14;

      return {
        w: w,
        h: h,
        isMobile: isMobile,
        panorama: panorama,
        treeCenterX: treeCenterX,
        treeBaseY: treeBaseY,
        treeHeight: treeHeight,
        fgShiftX: fgShiftX,
        fgShiftY: fgShiftY,
        skyShiftX: skyShiftX,
        skyShiftY: skyShiftY,
        cam3d: {
          camX: camX,
          camY: camY,
          camZ: camZ,
          fov: FOV,
          worldScale: worldScale,
          vpCx: vpCx,
          vpCy: vpCy,
          storyYaw: storyYaw,
          storyPitch: storyPitch,
          s0: s0
        },
        project3D: project3D
      };
    }

    /**
     * Returns outer left and right snow-hill shoulder coordinates for panoramic firework launches.
     */
    getLaunchAnchors(w, h, layout) {
      var camCtx = this._resolveCameraContext(layout, w, h);
      var cw = camCtx.w;
      var isMobile = camCtx.isMobile;
      var c3 = camCtx.cam3d;
      var project3D = camCtx.project3D;

      var leftTargetX = cw * (isMobile ? 0.14 : 0.125);
      var rightTargetX = cw * (isMobile ? 0.86 : 0.875);
      var sMid = (c3.fov / Math.max(140, c3.camZ + 240)) * c3.worldScale;
      var pMid = this.m.clamp(FOV / (FOV + 240 * 1.15), 0.14, 1.55);

      var leftWx = c3.camX + (leftTargetX - c3.vpCx - camCtx.fgShiftX * pMid) / Math.max(0.05, sMid);
      var rightWx = c3.camX + (rightTargetX - c3.vpCx - camCtx.fgShiftX * pMid) / Math.max(0.05, sMid);

      var leftProj = project3D(leftWx, this._evalMidHillWorldY(leftWx), -240);
      var rightProj = project3D(rightWx, this._evalMidHillWorldY(rightWx), -240);

      return {
        left: { x: leftProj.x, y: leftProj.y + 2 },
        right: { x: rightProj.x, y: rightProj.y + 2 }
      };
    }

    /**
     * Returns the 3 projected world-anchored cottage layouts:
     * [Cottage A (gable), Cottage B (aframe), Cottage C (dormer)].
     */
    getCottageLayouts(w, h, params) {
      var camCtx = this._resolveCameraContext(params, w, h);
      return this._computeCottageLayouts(camCtx.project3D);
    }

    /**
     * Returns the 3 cottage roof-peak screen anchors in village lighting order:
     * [Cottage C (far-left dormer), Cottage A (left-mid gable), Cottage B (right A-frame)].
     */
    getCottageAnchors(w, h, layout) {
      var cottages = this.getCottageLayouts(w, h, layout);
      var cotA = cottages[0];
      var cotB = cottages[1];
      var cotC = cottages[2];

      return [
        {
          id: 'C',
          index: 2,
          type: cotC.type,
          wx: cotC.wx,
          wy: cotC.wy - 60 * 0.98,
          wz: cotC.wz,
          x: cotC.x,
          y: cotC.y - cotC.unit * 0.98,
          unit: cotC.unit
        },
        {
          id: 'A',
          index: 0,
          type: cotA.type,
          wx: cotA.wx - 66 * 0.092,
          wy: cotA.wy - 66 * 1.10,
          wz: cotA.wz,
          x: cotA.x - cotA.unit * 0.092,
          y: cotA.y - cotA.unit * 1.10,
          unit: cotA.unit
        },
        {
          id: 'B',
          index: 1,
          type: cotB.type,
          wx: cotB.wx,
          wy: cotB.wy - 58 * 1.12,
          wz: cotB.wz,
          x: cotB.x,
          y: cotB.y - cotB.unit * 1.12,
          unit: cotB.unit
        }
      ];
    }

    /**
     * Renders the full storybook night sky, moon, stars, layered 3D world-space snow hills,
     * gingerbread cottages, starlight chimney smoke, gifts, baby pines, and soft foreground cushions.
     */
    render(ctx, params) {
      var p = params || {};
      var camCtx = this._resolveCameraContext(p);
      var w = camCtx.w;
      var h = camCtx.h;
      var t = p.t || 0;
      var dt = this.m.clamp(p.dt !== undefined ? p.dt : 0.016, 0, 0.05);
      var theme = this._resolveTheme(p.theme);
      var rgb = theme.rgb;
      var glow = this.m.clamp(p.glowIntensity !== undefined ? p.glowIntensity : 1, 0, 2);
      var isMobile = camCtx.isMobile;
      var smokeIntensity = this.m.clamp(p.smokeIntensity !== undefined ? p.smokeIntensity : 1, 0, 2);
      var villageLights = Array.isArray(p.villageLights) ? p.villageLights : [1, 1, 1];
      var beatPulse = this.m.clamp(p.beatPulse !== undefined ? p.beatPulse : 0, 0, 1.5);

      var project3D = camCtx.project3D;
      var skyShiftX = camCtx.skyShiftX;
      var skyShiftY = camCtx.skyShiftY;
      var skyZoom = 1 + ((p.camZoom || 1) - 1) * 0.25;
      var treeProj = project3D(0, 0, 0);

      // 1. Sky vertical gradient & horizon glow
      this._renderSky(ctx, w, h, rgb, treeProj, glow, skyShiftX, skyShiftY);

      // 2. Soft cream nebula wisps drifting glacially across upper-mid sky
      this._renderNebulae(ctx, w, h, t, rgb, skyZoom, skyShiftX, skyShiftY);

      // 3. Twinkling warm stars
      this._renderStars(ctx, w, h, t, rgb, skyShiftX, skyShiftY);

      // 4. Gentle crescent moon via smooth offscreen mask (world-anchored far sky, zero panorama jump)
      this._renderMoon(ctx, w, h, t, rgb, glow, isMobile, skyZoom, skyShiftX, skyShiftY);

      // Compute fixed world-space cottage & fairy-lantern layouts projected via project3D
      var cottages = this._computeCottageLayouts(project3D);
      var lanterns = this._computeLanternLayouts(project3D);

      // 5. Far misty rolling hill (wz = -720) + valley twilight mist band
      this._renderFarHill(ctx, w, h, rgb, project3D);
      this._renderValleyMist(ctx, w, h, t, rgb, glow, project3D);

      // 6. Mid velvety hill (wz = -240) + distant baby pines + Cottage C + mid-path lanterns
      this._renderMidHill(ctx, w, h, rgb, project3D);
      this._renderDistantPines(ctx, rgb, project3D);

      // Draw far-mid Cottage C & mid-hill fairy lanterns behind foreground snow crest
      this._renderCottage(ctx, cottages[2], rgb, t, glow, villageLights[2] !== undefined ? villageLights[2] : 1);
      this._renderGardenLanterns(ctx, lanterns, rgb, t, glow, villageLights, beatPulse, 'mid');

      // 7. Foreground plush snow mound (wz = 0) + warm bounce pools
      this._renderNearHill(ctx, w, h, rgb, project3D, treeProj, cottages, lanterns, villageLights, glow, t, beatPulse);

      // 8. Foreground cottages A & B + stacked ribboned gifts + foreground accent pines + path lanterns
      this._renderForegroundPines(ctx, rgb, project3D);
      this._renderCottage(ctx, cottages[0], rgb, t, glow, villageLights[0] !== undefined ? villageLights[0] : 1);
      this._renderCottage(ctx, cottages[1], rgb, t, glow, villageLights[1] !== undefined ? villageLights[1] : 1);
      this._renderGiftClusters(ctx, cottages, rgb, project3D);
      this._renderGardenLanterns(ctx, lanterns, rgb, t, glow, villageLights, beatPulse, 'near');

      // 9. Starlight chimney smoke & rising golden hearth embers / fairy motes
      this._updateAndRenderSmoke(ctx, cottages, rgb, t, dt, villageLights, smokeIntensity);
      this._updateAndRenderHearthMotes(ctx, cottages, lanterns, rgb, t, dt, villageLights);

      // 10. Soft foreground 3D framing snow cushion (wz = +115)
      this._renderForegroundSnowCushions(ctx, rgb, project3D);
    }

    /**
     * Paints the cached cold-press watercolor paper grain softly over the frame.
     */
    renderPaperOverlay(ctx, w, h) {
      var cw = w || this.w;
      var ch = h || this.h;
      if (!this._paperCanvas) {
        this._buildPaperTile();
      }
      if (!this._paperPattern && this._paperCanvas) {
        this._paperPattern = ctx.createPattern(this._paperCanvas, 'repeat');
      }
      if (!this._paperPattern) return;

      ctx.save();
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.045;
      ctx.fillStyle = this._paperPattern;
      ctx.fillRect(0, 0, cw, ch);
      ctx.restore();
    }

    /**
     * Alias helper for renderPaperOverlay.
     */
    renderGrain(ctx, w, h) {
      this.renderPaperOverlay(ctx, w, h);
    }

    // -------------------------------------------------------------------------
    // Initialization & Cached Offscreen Assets
    // -------------------------------------------------------------------------

    _roundRectPath(ctx, x, y, w, h, r) {
      var rad = Math.min(r || 0, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    }

    _resolveTheme(theme) {
      if (theme && theme.rgb && theme.rgb.sky && theme.rgb.cottage && theme.rgb.hills) {
        return theme;
      }
      return (this.CC.THEMES && this.CC.THEMES.gingerbread) || theme;
    }

    _buildPaperTile() {
      if (typeof document === 'undefined') return;
      var size = 256;
      var canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      var g = canvas.getContext('2d');
      if (!g) return;

      // Neutral 50% grey base so soft-light compositing preserves overall exposure
      g.fillStyle = '#808080';
      g.fillRect(0, 0, size, size);

      var rng = this.m.seededRng(20261224);

      // Soft organic cold-press paper tooth mottling (wrapped seamlessly across edges)
      for (var i = 0; i < 42; i++) {
        var bx = rng() * size;
        var by = rng() * size;
        var br = 18 + rng() * 34;
        var light = rng() > 0.5;
        var tone = light ? 'rgba(154,148,138,0.10)' : 'rgba(102,98,92,0.10)';

        for (var ox = -1; ox <= 1; ox++) {
          for (var oy = -1; oy <= 1; oy++) {
            var cx = bx + ox * size;
            var cy = by + oy * size;
            if (cx < -br || cx > size + br || cy < -br || cy > size + br) continue;
            var grad = g.createRadialGradient(cx, cy, 0, cx, cy, br);
            grad.addColorStop(0, tone);
            grad.addColorStop(1, 'rgba(128,128,128,0)');
            g.fillStyle = grad;
            g.beginPath();
            g.arc(cx, cy, br, 0, Math.PI * 2);
            g.fill();
          }
        }
      }

      // Fine warm cotton fibers
      g.lineCap = 'round';
      for (var f = 0; f < 420; f++) {
        var fx = rng() * size;
        var fy = rng() * size;
        var len = 2 + rng() * 5.5;
        var ang = rng() * Math.PI * 2;
        var dx = Math.cos(ang) * len;
        var dy = Math.sin(ang) * len;
        g.strokeStyle = rng() > 0.48 ? 'rgba(162,155,144,0.14)' : 'rgba(98,93,86,0.14)';
        g.lineWidth = 0.6 + rng() * 0.6;
        for (var wx = -1; wx <= 1; wx++) {
          for (var wy = -1; wy <= 1; wy++) {
            var sx = fx + wx * size;
            var sy = fy + wy * size;
            if (sx < -8 || sx > size + 8 || sy < -8 || sy > size + 8) continue;
            g.beginPath();
            g.moveTo(sx, sy);
            g.quadraticCurveTo(sx + dx * 0.5 + (rng() - 0.5) * 1.5, sy + dy * 0.5 + (rng() - 0.5) * 1.5, sx + dx, sy + dy);
            g.stroke();
          }
        }
      }

      // Micro pigment grain
      for (var s = 0; s < 1600; s++) {
        var px = rng() * size;
        var py = rng() * size;
        var ps = 0.7 + rng() * 1.1;
        g.fillStyle = rng() > 0.5 ? 'rgba(165,158,146,0.15)' : 'rgba(96,90,84,0.15)';
        g.fillRect(px, py, ps, ps);
      }

      this._paperCanvas = canvas;
      this._paperPattern = null;
    }

    _buildSprites() {
      if (typeof document === 'undefined') return;

      // Soft radial cream puff sprite (tinted/composited during smoke pass)
      var pSize = 64;
      var puff = document.createElement('canvas');
      puff.width = pSize;
      puff.height = pSize;
      var pg = puff.getContext('2d');
      if (pg) {
        var pr = pSize * 0.5;
        var pGrad = pg.createRadialGradient(pr, pr, 0, pr, pr, pr);
        pGrad.addColorStop(0, 'rgba(255,248,236,0.92)');
        pGrad.addColorStop(0.45, 'rgba(255,244,228,0.52)');
        pGrad.addColorStop(0.78, 'rgba(255,240,220,0.16)');
        pGrad.addColorStop(1, 'rgba(255,240,220,0)');
        pg.fillStyle = pGrad;
        pg.fillRect(0, 0, pSize, pSize);
      }
      this._puffCanvas = puff;

      // Soft warm golden sparkle sprite
      var sSize = 32;
      var spark = document.createElement('canvas');
      spark.width = sSize;
      spark.height = sSize;
      var sg = spark.getContext('2d');
      if (sg) {
        var sr = sSize * 0.5;
        var sGrad = sg.createRadialGradient(sr, sr, 0, sr, sr, sr);
        sGrad.addColorStop(0, 'rgba(255,250,226,1)');
        sGrad.addColorStop(0.28, 'rgba(255,224,152,0.75)');
        sGrad.addColorStop(0.65, 'rgba(255,204,116,0.18)');
        sGrad.addColorStop(1, 'rgba(255,204,116,0)');
        sg.fillStyle = sGrad;
        sg.fillRect(0, 0, sSize, sSize);
      }
      this._sparkCanvas = spark;
    }

    _initNebulae() {
      var rng = this.m.seededRng(88421);
      var count = 6;
      this._nebulae = [];
      for (var i = 0; i < count; i++) {
        var lobes = [];
        var lobeCount = 2 + (i % 2);
        for (var l = 0; l < lobeCount; l++) {
          lobes.push({
            dx: (l - (lobeCount - 1) * 0.5) * (0.28 + rng() * 0.14),
            dy: (rng() - 0.5) * 0.16,
            rxScale: 0.72 + rng() * 0.45,
            ryScale: 0.65 + rng() * 0.4,
            alphaScale: 0.65 + rng() * 0.35
          });
        }
        this._nebulae.push({
          xNorm: (i + 0.3 + rng() * 0.4) / count,
          yNorm: 0.11 + rng() * 0.36,
          rxNorm: 0.17 + rng() * 0.13,
          ryNorm: 0.055 + rng() * 0.045,
          tilt: (rng() - 0.5) * 0.34,
          speed: (0.0022 + rng() * 0.0025) * (rng() > 0.2 ? 1 : -0.7),
          phase: rng() * Math.PI * 2,
          colorKey: i % 3 === 0 ? 'primary' : (i % 3 === 1 ? 'secondary' : 'wisp'),
          alpha: 0.075 + rng() * 0.06,
          lobes: lobes
        });
      }
    }

    _initMistWisps() {
      var rng = this.m.seededRng(51903);
      var count = 5;
      this._mistWisps = [];
      for (var i = 0; i < count; i++) {
        this._mistWisps.push({
          xNorm: (i + 0.18 + rng() * 0.55) / count,
          rxNorm: 0.18 + rng() * 0.11,
          ryNorm: 0.022 + rng() * 0.015,
          yBias: 0.34 + rng() * 0.36,
          speed: 0.0042 + rng() * 0.0038,
          phase: rng() * Math.PI * 2,
          alpha: 0.068 + rng() * 0.045
        });
      }
    }

    _buildStars() {
      var targetCount = (this.quality && this.quality.starCount) || 120;
      var rng = this.m.seededRng(122401 + targetCount);
      this._stars = [];

      for (var i = 0; i < targetCount; i++) {
        // Bias distribution gently toward upper sky
        var yBias = Math.pow(rng(), 1.25);
        var isGlimmer = rng() < 0.17;
        this._stars.push({
          xNorm: rng(),
          yNorm: 0.03 + yBias * 0.58,
          r: isGlimmer ? (1.95 + Math.pow(rng(), 1.35) * 2.25) : (0.58 + rng() * 1.10),
          isGlimmer: isGlimmer,
          isWarm: rng() < 0.42,
          phase: rng() * Math.PI * 2,
          speed: 0.85 + rng() * 1.75,
          depth: 0.82 + rng() * 0.36,
          baseAlpha: isGlimmer ? (0.52 + rng() * 0.38) : (0.36 + rng() * 0.50),
          haloGain: 0.14 + rng() * 0.08
        });
      }
    }

    // -------------------------------------------------------------------------
    // Sky, Nebula, Stars & Crescent Moon
    // -------------------------------------------------------------------------

    _renderSky(ctx, w, h, rgb, treeProj, glow, skyShiftX, skyShiftY) {
      var rgba = this.m.rgba;
      var sky = rgb.sky;
      var grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, rgba(sky.top, 1));
      grad.addColorStop(0.36, rgba(sky.mid, 1));
      grad.addColorStop(0.68, rgba(sky.horizon, 1));
      grad.addColorStop(0.86, rgba(sky.glow, 1));
      grad.addColorStop(1.0, rgba(rgb.hills.near, 1));

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Warm creamy horizon aura behind the village & central tree
      var glowX = treeProj.x + skyShiftX * 0.2;
      var glowY = treeProj.y - (WORLD_TREE_H * 0.16) * treeProj.scale + skyShiftY * 0.2;
      var glowR = Math.max(w * 0.42, WORLD_TREE_H * 0.95 * treeProj.scale);
      var hGrad = ctx.createRadialGradient(glowX, glowY, glowR * 0.05, glowX, glowY, glowR);
      hGrad.addColorStop(0, rgba(sky.glow, 0.38 + 0.14 * Math.min(glow, 1.4)));
      hGrad.addColorStop(0.48, rgba(sky.horizon, 0.20));
      hGrad.addColorStop(1, rgba(sky.horizon, 0));
      ctx.fillStyle = hGrad;
      ctx.fillRect(0, 0, w, h);
    }

    _renderNebulae(ctx, w, h, t, rgb, skyZoom, skyShiftX, skyShiftY) {
      var rgba = this.m.rgba;
      var spanW = w * 1.38;
      var margin = w * 0.19;

      for (var i = 0; i < this._nebulae.length; i++) {
        var n = this._nebulae[i];
        var rawX = (n.xNorm + t * n.speed) % 1;
        if (rawX < 0) rawX += 1;
        var cx = -margin + rawX * spanW + skyShiftX;
        var cy = n.yNorm * h + Math.sin(t * 0.14 + n.phase) * h * 0.012 + skyShiftY;
        var rx = n.rxNorm * w * skyZoom;
        var ry = n.ryNorm * h * skyZoom;
        var col = rgb.nebula[n.colorKey] || rgb.nebula.primary;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(n.tilt);

        for (var l = 0; l < n.lobes.length; l++) {
          var lobe = n.lobes[l];
          var lrx = rx * lobe.rxScale;
          var lry = ry * lobe.ryScale;
          var lx = lobe.dx * rx;
          var ly = lobe.dy * ry;

          ctx.save();
          ctx.translate(lx, ly);
          ctx.scale(1, lry / Math.max(1, lrx));
          var grad = ctx.createRadialGradient(0, 0, 0, 0, 0, lrx);
          var a = n.alpha * lobe.alphaScale;
          grad.addColorStop(0, rgba(col, a));
          grad.addColorStop(0.48, rgba(col, a * 0.52));
          grad.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, lrx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }

    _renderStars(ctx, w, h, t, rgb, skyShiftX, skyShiftY) {
      var rgba = this.m.rgba;
      var starsRgb = rgb.stars;

      for (var i = 0; i < this._stars.length; i++) {
        var s = this._stars[i];
        var sx = s.xNorm * w + skyShiftX * s.depth;
        var sy = s.yNorm * h + skyShiftY * s.depth;
        var pulse = 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
        var alpha = s.baseAlpha * (0.45 + 0.55 * pulse);
        var col = s.isWarm ? starsRgb.warm : starsRgb.base;

        if (s.isGlimmer) {
          var gr = s.r * (0.78 + 0.28 * pulse);
          // Ultra-soft feathered pinpoint radial glow (zero hard halo disc)
          var haloR = gr * 2.6;
          var haloPeak = Math.min(0.22, alpha * (s.haloGain !== undefined ? s.haloGain : 0.18) * 1.15);
          if (haloPeak > 0.004) {
            var hGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
            hGrad.addColorStop(0, rgba(starsRgb.warm, haloPeak));
            hGrad.addColorStop(0.24, rgba(starsRgb.warm, haloPeak * 0.52));
            hGrad.addColorStop(0.55, rgba(starsRgb.warm, haloPeak * 0.15));
            hGrad.addColorStop(0.82, rgba(starsRgb.warm, haloPeak * 0.03));
            hGrad.addColorStop(1, rgba(starsRgb.warm, 0));
            ctx.fillStyle = hGrad;
            ctx.beginPath();
            ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
            ctx.fill();
          }

          // Delicate crisp 4-point diamond storybook star
          ctx.fillStyle = rgba(starsRgb.twinkle, alpha);
          var inner = gr * 0.185;
          ctx.beginPath();
          ctx.moveTo(sx, sy - gr);
          ctx.quadraticCurveTo(sx + inner * 0.42, sy - inner * 0.42, sx + gr, sy);
          ctx.quadraticCurveTo(sx + inner * 0.42, sy + inner * 0.42, sx, sy + gr);
          ctx.quadraticCurveTo(sx - inner * 0.42, sy + inner * 0.42, sx - gr, sy);
          ctx.quadraticCurveTo(sx - inner * 0.42, sy - inner * 0.42, sx, sy - gr);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = rgba(col, alpha);
          ctx.beginPath();
          ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _ensureMoonCanvas(radius, rgb) {
      if (typeof document === 'undefined') return null;
      var dpr = Math.min(2, this.dpr || 1);
      var sizeCss = Math.ceil(radius * 2.8);
      var key = [
        sizeCss,
        dpr.toFixed(2),
        rgb.moon.core.join(','),
        rgb.moon.shadow.join(',')
      ].join('|');

      if (this._moonCanvas && this._moonKey === key) {
        return this._moonCanvas;
      }

      var canvas = this._moonCanvas || document.createElement('canvas');
      canvas.width = Math.max(4, Math.ceil(sizeCss * dpr));
      canvas.height = Math.max(4, Math.ceil(sizeCss * dpr));
      var mg = canvas.getContext('2d');
      if (!mg) return null;

      mg.setTransform(dpr, 0, 0, dpr, 0, 0);
      mg.clearRect(0, 0, sizeCss, sizeCss);

      var cx = sizeCss * 0.5;
      var cy = sizeCss * 0.5;
      var rgba = this.m.rgba;
      var rimTint = this.m.lerpRgb(rgb.moon.core, rgb.moon.shadow, 0.32);

      // Soft watercolor disc gradient
      var discGrad = mg.createRadialGradient(
        cx - radius * 0.35, cy + radius * 0.15, radius * 0.08,
        cx, cy, radius
      );
      discGrad.addColorStop(0, rgba(rgb.moon.core, 1));
      discGrad.addColorStop(0.76, rgba(rgb.moon.core, 0.98));
      discGrad.addColorStop(1, rgba(rimTint, 0.95));

      mg.fillStyle = discGrad;
      mg.beginPath();
      mg.arc(cx, cy, radius, 0, Math.PI * 2);
      mg.fill();

      // Smooth feathered crescent cutout via destination-out mask (no hard ring or jagged edges)
      mg.globalCompositeOperation = 'destination-out';
      var cutX = cx + radius * 0.44;
      var cutY = cy - radius * 0.24;
      var cutR = radius * 0.90;
      var maskGrad = mg.createRadialGradient(cutX, cutY, cutR * 0.88, cutX, cutY, cutR * 1.03);
      maskGrad.addColorStop(0, 'rgba(0,0,0,1)');
      maskGrad.addColorStop(0.92, 'rgba(0,0,0,0.96)');
      maskGrad.addColorStop(1, 'rgba(0,0,0,0)');
      mg.fillStyle = maskGrad;
      mg.beginPath();
      mg.arc(cutX, cutY, cutR * 1.03, 0, Math.PI * 2);
      mg.fill();

      mg.globalCompositeOperation = 'source-over';

      this._moonCanvas = canvas;
      this._moonKey = key;
      this._moonSizeCss = sizeCss;
      return canvas;
    }

    _renderMoon(ctx, w, h, t, rgb, glow, isMobile, skyZoom, skyShiftX, skyShiftY) {
      var rgba = this.m.rgba;
      var moonX = w * 0.155 + skyShiftX;
      var moonY = h * (isMobile ? 0.11 : 0.145) + skyShiftY;
      var radius = this.m.clamp(Math.min(w, h) * (isMobile ? 0.044 : 0.042) * skyZoom, isMobile ? 16 : 20, 46);
      var breathe = 1 + 0.03 * Math.sin(t * 0.7);

      // Layered misty ambient halo
      var outerR = radius * 4.4 * breathe;
      var outerGrad = ctx.createRadialGradient(moonX, moonY, radius * 0.2, moonX, moonY, outerR);
      outerGrad.addColorStop(0, rgba(rgb.moon.halo, 0.24 + 0.05 * Math.min(glow, 1.4)));
      outerGrad.addColorStop(0.42, rgba(rgb.moon.halo, 0.10));
      outerGrad.addColorStop(1, rgba(rgb.moon.halo, 0));
      ctx.fillStyle = outerGrad;
      ctx.beginPath();
      ctx.arc(moonX, moonY, outerR, 0, Math.PI * 2);
      ctx.fill();

      var innerR = radius * 2.0 * breathe;
      var innerGrad = ctx.createRadialGradient(moonX, moonY, radius * 0.15, moonX, moonY, innerR);
      innerGrad.addColorStop(0, rgba(rgb.moon.core, 0.30));
      innerGrad.addColorStop(0.55, rgba(rgb.moon.halo, 0.14));
      innerGrad.addColorStop(1, rgba(rgb.moon.halo, 0));
      ctx.fillStyle = innerGrad;
      ctx.beginPath();
      ctx.arc(moonX, moonY, innerR, 0, Math.PI * 2);
      ctx.fill();

      // Draw crisp offscreen-masked crescent moon
      var moonCanvas = this._ensureMoonCanvas(radius, rgb);
      if (moonCanvas) {
        var s = this._moonSizeCss || radius * 2.8;
        ctx.drawImage(moonCanvas, moonX - s * 0.5, moonY - s * 0.5, s, s);
      }
    }

    // -------------------------------------------------------------------------
    // Layered Fluffy 3D World-Space Snow Hills & Ground Bounce Light
    // -------------------------------------------------------------------------

    _evalFarHillWorldY(wx) {
      return -112
        - Math.sin(wx * 0.0034 - 0.5) * 30
        - Math.cos(wx * 0.0060 + 0.8) * 14
        - Math.pow(Math.abs(wx) / 680, 1.45) * 26;
    }

    _evalMidHillWorldY(wx) {
      return -46
        - Math.sin(wx * 0.0046 + 0.7) * 20
        + Math.cos(wx * 0.0078 - 0.3) * 8
        - Math.pow(Math.abs(wx) / 560, 1.4) * 18;
    }

    _evalNearHillWorldY(wx) {
      var clamped = this.m.clamp(wx / 520, -1, 1);
      var raw = 6 - Math.cos(clamped * Math.PI * 0.62) * 14 + Math.sin(wx * 0.0052 + 0.25) * 8;
      var raw0 = 6 - 14 + Math.sin(0.25) * 8;
      return raw - raw0;
    }

    _traceWorldHillPath(ctx, evalWorldFn, wz, project3D) {
      var wxMin = -1400;
      var wxMax = 1400;
      var steps = 40;
      var dx = (wxMax - wxMin) / steps;

      ctx.beginPath();
      var pts = [];
      for (var i = 0; i <= steps; i++) {
        var wx = wxMin + dx * i;
        var wy = evalWorldFn.call(this, wx);
        var proj = project3D(wx, wy, wz);
        pts.push({ x: proj.x, y: proj.y });
      }

      ctx.moveTo(pts[0].x, pts[0].y);
      for (var j = 1; j < pts.length - 1; j++) {
        var mx = (pts[j].x + pts[j + 1].x) * 0.5;
        var my = (pts[j].y + pts[j + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[j].x, pts[j].y, mx, my);
      }
      var last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      return pts;
    }

    _closeHillPolygon(ctx, pts, w, h) {
      var first = pts[0];
      var last = pts[pts.length - 1];
      var leftEdge = Math.min(-w * 0.5, first.x - 80);
      var rightEdge = Math.max(w * 1.5, last.x + 80);
      if (last.x < rightEdge) {
        ctx.lineTo(rightEdge, last.y);
      }
      ctx.lineTo(rightEdge, h + 120);
      ctx.lineTo(leftEdge, h + 120);
      if (first.x > leftEdge) {
        ctx.lineTo(leftEdge, first.y);
      }
      ctx.closePath();
    }

    _strokeTopContour(ctx, pts, w) {
      var first = pts[0];
      var last = pts[pts.length - 1];
      var leftEdge = Math.min(-w * 0.5, first.x - 80);
      var rightEdge = Math.max(w * 1.5, last.x + 80);
      ctx.beginPath();
      if (first.x > leftEdge) {
        ctx.moveTo(leftEdge, first.y);
        ctx.lineTo(first.x, first.y);
      } else {
        ctx.moveTo(first.x, first.y);
      }
      for (var j = 1; j < pts.length - 1; j++) {
        var mx = (pts[j].x + pts[j + 1].x) * 0.5;
        var my = (pts[j].y + pts[j + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[j].x, pts[j].y, mx, my);
      }
      ctx.lineTo(last.x, last.y);
      if (last.x < rightEdge) {
        ctx.lineTo(rightEdge, last.y);
      }
    }

    _renderFarHill(ctx, w, h, rgb, project3D) {
      var rgba = this.m.rgba;
      var hills = rgb.hills;
      var pts = this._traceWorldHillPath(ctx, this._evalFarHillWorldY, -720, project3D);
      this._closeHillPolygon(ctx, pts, w, h);

      var topProj = project3D(0, -145, -720);
      var topY = topProj.y;
      var grad = ctx.createLinearGradient(0, topY, 0, h + 40);
      grad.addColorStop(0, rgba(this.m.lerpRgb(hills.far, hills.snowHighlight, 0.18), 0.96));
      grad.addColorStop(0.55, rgba(hills.far, 0.98));
      grad.addColorStop(1, rgba(this.m.lerpRgb(hills.far, hills.shadow, 0.35), 1));
      ctx.fillStyle = grad;
      ctx.fill();

      // Misty atmospheric highlight along far ridge
      ctx.save();
      this._strokeTopContour(ctx, pts, w);
      ctx.strokeStyle = rgba(hills.snowHighlight, 0.22);
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    /**
     * Whisper-soft warm translucent twilight mist band drifting gently along
     * the valley between the far and mid snow hills without washing out sky contrast.
     */
    _renderValleyMist(ctx, w, h, t, rgb, glow, project3D) {
      if (!this._mistWisps || !this._mistWisps.length) return;
      var rgba = this.m.rgba;
      var mistTint = this.m.lerpRgb(rgb.nebula.wisp, rgb.hills.warmBounce, 0.34);
      var glowFactor = 0.85 + 0.15 * this.m.clamp(glow, 0, 1.4);

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';

      for (var i = 0; i < this._mistWisps.length; i++) {
        var m = this._mistWisps[i];
        var u = (m.xNorm + t * m.speed) % 1;
        if (u < 0) u += 1;
        var wx = (-0.5 + u) * 1450;
        var farWy = this._evalFarHillWorldY(wx);
        var midWy = this._evalMidHillWorldY(wx);
        var wy = this.m.lerp(farWy, midWy, m.yBias) + Math.sin(t * 0.24 + m.phase) * 3.0;
        var proj = project3D(wx, wy, -480);
        var rx = Math.max(24, m.rxNorm * 980 * proj.scale);
        var ry = Math.max(10, m.ryNorm * 520 * proj.scale);

        ctx.save();
        ctx.translate(proj.x, proj.y);
        ctx.scale(1, ry / Math.max(1, rx));
        var grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        var a = m.alpha * glowFactor;
        grad.addColorStop(0, rgba(mistTint, a));
        grad.addColorStop(0.5, rgba(mistTint, a * 0.45));
        grad.addColorStop(1, rgba(mistTint, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    _renderMidHill(ctx, w, h, rgb, project3D) {
      var rgba = this.m.rgba;
      var hills = rgb.hills;
      var pts = this._traceWorldHillPath(ctx, this._evalMidHillWorldY, -240, project3D);
      this._closeHillPolygon(ctx, pts, w, h);

      var topProj = project3D(0, -78, -240);
      var topY = topProj.y;
      var grad = ctx.createLinearGradient(0, topY, 0, h + 40);
      grad.addColorStop(0, rgba(this.m.lerpRgb(hills.mid, hills.snowHighlight, 0.26), 1));
      grad.addColorStop(0.52, rgba(hills.mid, 1));
      grad.addColorStop(1, rgba(this.m.lerpRgb(hills.mid, hills.shadow, 0.38), 1));
      ctx.fillStyle = grad;
      ctx.fill();

      // Soft rim highlight
      ctx.save();
      this._strokeTopContour(ctx, pts, w);
      ctx.strokeStyle = rgba(hills.snowHighlight, 0.36);
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    _renderNearHill(ctx, w, h, rgb, project3D, treeProj, cottages, lanterns, villageLights, glow, t, beatPulse) {
      var rgba = this.m.rgba;
      var hills = rgb.hills;
      var pts = this._traceWorldHillPath(ctx, this._evalNearHillWorldY, 0, project3D);
      this._closeHillPolygon(ctx, pts, w, h);

      var topY = treeProj.y - 24 * treeProj.scale;
      var grad = ctx.createLinearGradient(0, topY, 0, h + 40);
      grad.addColorStop(0, rgba(hills.snowHighlight, 1));
      grad.addColorStop(0.32, rgba(hills.near, 1));
      grad.addColorStop(1, rgba(this.m.lerpRgb(hills.near, hills.shadow, 0.48), 1));
      ctx.fillStyle = grad;

      // Clip subsequent snow shading, highlight rim, and warm bounce light inside the near snow mound
      ctx.save();
      ctx.fill();
      ctx.clip();

      // Soft watercolor shadow wash along the lower-front slope
      var slopeStart = treeProj.y + 28 * treeProj.scale;
      var slopeGrad = ctx.createLinearGradient(0, slopeStart, 0, h + 40);
      slopeGrad.addColorStop(0, rgba(hills.shadow, 0));
      slopeGrad.addColorStop(1, rgba(hills.shadow, 0.28));
      ctx.fillStyle = slopeGrad;
      ctx.fillRect(-w * 0.5, treeProj.y - 20, w * 2.0, Math.max(80, h - treeProj.y + 140));

      // Warm orange-gold bounce light pooled under the central Christmas tree
      var treePoolX = treeProj.x;
      var treePoolY = treeProj.y + 6 * treeProj.scale;
      var treePoolR = Math.max(WORLD_TREE_H * 0.42 * treeProj.scale, w * 0.14);
      var treeAlpha = this.m.clamp(0.24 + 0.16 * glow, 0, 0.52);
      this._paintWarmPool(ctx, treePoolX, treePoolY, treePoolR, treePoolR * 0.34, hills.warmBounce, treeAlpha);

      // Warm bounce light pooled in front of lit gingerbread cottages
      for (var i = 0; i < 2; i++) {
        var cot = cottages[i];
        var lit = this.m.clamp(villageLights[i] !== undefined ? villageLights[i] : 1, 0, 1);
        if (!cot || lit <= 0.01) continue;
        var poolR = cot.unit * 1.55;
        this._paintWarmPool(
          ctx,
          cot.x,
          cot.y + cot.unit * 0.12,
          poolR,
          poolR * 0.36,
          hills.warmBounce,
          lit * (0.28 + 0.12 * Math.min(glow, 1.3))
        );
      }

      // Gentle golden snow-pool light underneath foreground garden lanterns
      if (lanterns && lanterns.length) {
        for (var lIdx = 0; lIdx < lanterns.length; lIdx++) {
          var lan = lanterns[lIdx];
          if (!lan || lan.layer !== 'near') continue;
          var lLit = this._evalLanternLight(lan, villageLights, t, beatPulse);
          if (lLit <= 0.02) continue;
          var lPoolR = lan.size * 2.15;
          this._paintWarmPool(
            ctx,
            lan.x,
            lan.y + lan.size * 0.08,
            lPoolR,
            lPoolR * 0.38,
            hills.warmBounce,
            lLit * (0.30 + 0.10 * Math.min(glow, 1.2))
          );
        }
      }

      // Soft inner snow-highlight rim along crest
      this._strokeTopContour(ctx, pts, w);
      ctx.strokeStyle = rgba(hills.snowHighlight, 0.85);
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.restore();
    }

    _paintWarmPool(ctx, cx, cy, rx, ry, colorRgb, alpha) {
      if (alpha <= 0.005 || rx <= 1) return;
      var rgba = this.m.rgba;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / Math.max(1, rx));
      var grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      grad.addColorStop(0, rgba(colorRgb, alpha));
      grad.addColorStop(0.55, rgba(colorRgb, alpha * 0.42));
      grad.addColorStop(1, rgba(colorRgb, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Gingerbread Cottage Layout & Hand-Painted Rendering
    // -------------------------------------------------------------------------

    _computeCottageLayouts(project3D) {
      // Cottage A: Left-mid pitched gable house (fixed world anchor on near snow hill, wz = 0)
      var ax = -238;
      var ay = this._evalNearHillWorldY(ax) + 4;
      var az = 0;
      var projA = project3D(ax, ay, az);

      // Cottage B: Right-near steep A-frame chalet (fixed world anchor on near snow hill, wz = 0)
      var bx = 222;
      var by = this._evalNearHillWorldY(bx) + 8;
      var bz = 0;
      var projB = project3D(bx, by, bz);

      // Cottage C: Far-left outer dormer cottage nestled into mid hill (fixed world anchor, wz = -240)
      var cx = -375;
      var cy = this._evalMidHillWorldY(cx) + 6;
      var cz = -240;
      var projC = project3D(cx, cy, cz);

      return [
        { type: 'gable', index: 0, x: projA.x, y: projA.y, unit: 66 * projA.scale, wx: ax, wy: ay, wz: az, scale: projA.scale },
        { type: 'aframe', index: 1, x: projB.x, y: projB.y, unit: 58 * projB.scale, wx: bx, wy: by, wz: bz, scale: projB.scale },
        { type: 'dormer', index: 2, x: projC.x, y: projC.y, unit: 60 * projC.scale, wx: cx, wy: cy, wz: cz, scale: projC.scale }
      ];
    }

    _renderCottage(ctx, cot, rgb, t, glow, lightVal) {
      if (!cot) return;
      var light = this.m.clamp(lightVal, 0, 1);

      ctx.save();
      ctx.translate(cot.x, cot.y);

      if (cot.type === 'gable') {
        this._drawCottageGable(ctx, cot, rgb, t, glow, light);
      } else if (cot.type === 'aframe') {
        this._drawCottageAFrame(ctx, cot, rgb, t, glow, light);
      } else {
        this._drawCottageDormer(ctx, cot, rgb, t, glow, light);
      }

      if (light > 0.02 && light < 0.96) {
        this._drawCottageIgnitionBloom(ctx, cot, rgb, t, glow, light);
      }

      ctx.restore();
    }

    _drawCottageIgnitionBloom(ctx, cot, rgb, t, glow, light) {
      var u = cot.unit;
      var cRgb = rgb.cottage;
      var rgba = this.m.rgba;
      var peakX = cot.type === 'gable' ? (-u * 0.092) : 0;
      var peakY = cot.type === 'aframe' ? (-u * 1.12) : (cot.type === 'dormer' ? (-u * 0.98) : (-u * 1.10));

      var pulse = Math.sin(light * Math.PI);
      var maxAlpha = this.m.clamp(0.28 * pulse, 0, 0.28 * pulse);
      if (maxAlpha <= 0.004) return;

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';

      // Soft warm golden-cream radial bloom right over gable/chimney roof peak
      var bloomR = u * (0.56 + 0.30 * light);
      var bGrad = ctx.createRadialGradient(peakX, peakY, 0, peakX, peakY, bloomR);
      bGrad.addColorStop(0, rgba(cRgb.windowCore, maxAlpha));
      bGrad.addColorStop(0.46, rgba(cRgb.windowGlow, maxAlpha * 0.40));
      bGrad.addColorStop(1, rgba(cRgb.windowGlow, 0));
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(peakX, peakY, bloomR, 0, Math.PI * 2);
      ctx.fill();

      // Delicate cream-gold 4-point ignition twinkle
      var starR = u * (0.14 + 0.08 * pulse);
      var innerR = starR * 0.28;
      var twinkle = 0.72 + 0.28 * Math.sin(t * 7.2 + cot.index * 2.1);
      ctx.translate(peakX, peakY - u * 0.03);
      ctx.fillStyle = rgba(cRgb.windowCore, maxAlpha * twinkle);
      ctx.beginPath();
      ctx.moveTo(0, -starR);
      ctx.lineTo(innerR, -innerR);
      ctx.lineTo(starR, 0);
      ctx.lineTo(innerR, innerR);
      ctx.lineTo(0, starR);
      ctx.lineTo(-innerR, innerR);
      ctx.lineTo(-starR, 0);
      ctx.lineTo(-innerR, -innerR);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawCottageBaseShadow(ctx, w, h) {
      var grad = ctx.createRadialGradient(0, 2, w * 0.1, 0, 2, w * 0.72);
      grad.addColorStop(0, 'rgba(92,68,64,0.28)');
      grad.addColorStop(0.65, 'rgba(92,68,64,0.10)');
      grad.addColorStop(1, 'rgba(92,68,64,0)');
      ctx.save();
      ctx.scale(1, 0.28);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 6, w * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawChimneyWithCap(ctx, x, y, cw, ch, cRgb, snowRgb) {
      var rgba = this.m.rgba;
      // Chimney shaft
      ctx.fillStyle = rgba(cRgb.chimney, 1);
      this._roundRectPath(ctx, x - cw * 0.5, y, cw, ch, 2);
      ctx.fill();

      // Subtle darker brick/cookie edge
      ctx.fillStyle = rgba(cRgb.wallShadow, 0.35);
      ctx.fillRect(x + cw * 0.1, y + 2, cw * 0.4, ch - 2);

      // Puffy royal-icing snow dollop on chimney top
      ctx.fillStyle = rgba(cRgb.icingShadow, 1);
      ctx.beginPath();
      ctx.ellipse(x, y + 1.5, cw * 0.68, cw * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(snowRgb, 1);
      ctx.beginPath();
      ctx.ellipse(x - cw * 0.06, y, cw * 0.62, cw * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawScallopedRoofSnow(ctx, leftX, leftY, peakX, peakY, rightX, rightY, thickness, cRgb) {
      var rgba = this.m.rgba;

      // Shadow underside of scalloped frosting
      ctx.save();
      ctx.strokeStyle = rgba(cRgb.icingShadow, 0.95);
      ctx.lineWidth = thickness * 1.08;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(leftX, leftY + thickness * 0.18);
      ctx.lineTo(peakX, peakY + thickness * 0.18);
      ctx.lineTo(rightX, rightY + thickness * 0.18);
      ctx.stroke();

      // Main bright cream icing cap
      ctx.strokeStyle = rgba(cRgb.icing, 1);
      ctx.lineWidth = thickness;
      ctx.beginPath();
      ctx.moveTo(leftX, leftY);
      ctx.lineTo(peakX, peakY);
      ctx.lineTo(rightX, rightY);
      ctx.stroke();

      // Soft scalloped drip blobs along left and right eaves
      var drips = 4;
      for (var s = 0; s < 2; s++) {
        var sx = s === 0 ? leftX : peakX;
        var sy = s === 0 ? leftY : peakY;
        var ex = s === 0 ? peakX : rightX;
        var ey = s === 0 ? peakY : rightY;
        for (var i = 0; i <= drips; i++) {
          var u = i / drips;
          var bx = this.m.lerp(sx, ex, u);
          var by = this.m.lerp(sy, ey, u);
          var dr = thickness * (0.44 + 0.14 * ((i % 2 === 0) ? 1 : 0.6));
          ctx.fillStyle = rgba(cRgb.icingShadow, 0.75);
          ctx.beginPath();
          ctx.arc(bx, by + thickness * 0.36, dr * 0.95, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = rgba(cRgb.icing, 1);
          ctx.beginPath();
          ctx.arc(bx, by + thickness * 0.22, dr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    _drawSugarDots(ctx, x1, y1, x2, y2, count, r, rgb) {
      var rgba = this.m.rgba;
      var dotColors = [rgb.macarons ? rgb.macarons[0] : rgb.gifts[0].box, rgb.cottage.icing, rgb.macarons ? rgb.macarons[3] : rgb.gifts[1].box];
      for (var i = 1; i < count; i++) {
        var u = i / count;
        var dx = this.m.lerp(x1, x2, u);
        var dy = this.m.lerp(y1, y2, u);
        ctx.fillStyle = rgba(dotColors[i % dotColors.length], 0.92);
        ctx.beginPath();
        ctx.arc(dx, dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawWindow(ctx, x, y, w, h, shape, cRgb, light, t, glow, seed) {
      var rgba = this.m.rgba;
      var flicker = 0.94 + 0.06 * Math.sin(t * 3.1 + seed * 2.1);
      var l = light * flicker;

      // Ambient warm spill onto surrounding gingerbread wall when lit
      if (l > 0.02) {
        var spillR = Math.max(w, h) * 1.45;
        var sGrad = ctx.createRadialGradient(x, y, 0, x, y, spillR);
        sGrad.addColorStop(0, rgba(cRgb.windowGlow, l * (0.34 + 0.14 * Math.min(glow, 1.3))));
        sGrad.addColorStop(1, rgba(cRgb.windowGlow, 0));
        ctx.fillStyle = sGrad;
        ctx.beginPath();
        ctx.arc(x, y, spillR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Trace window path
      var self = this;
      var tracePane = function () {
        if (shape === 'arch') {
          ctx.beginPath();
          var r = w * 0.5;
          ctx.moveTo(x - r, y + h * 0.5);
          ctx.lineTo(x - r, y - h * 0.5 + r);
          ctx.arc(x, y - h * 0.5 + r, r, Math.PI, 0, false);
          ctx.lineTo(x + r, y + h * 0.5);
          ctx.closePath();
        } else if (shape === 'heart') {
          ctx.beginPath();
          var hs = w * 0.52;
          ctx.moveTo(x, y + hs * 0.72);
          ctx.bezierCurveTo(x - hs * 1.18, y + hs * 0.08, x - hs * 0.95, y - hs * 0.95, x, y - hs * 0.34);
          ctx.bezierCurveTo(x + hs * 0.95, y - hs * 0.95, x + hs * 1.18, y + hs * 0.08, x, y + hs * 0.72);
          ctx.closePath();
        } else if (shape === 'round') {
          ctx.beginPath();
          ctx.arc(x, y, w * 0.5, 0, Math.PI * 2);
        } else {
          self._roundRectPath(ctx, x - w * 0.5, y - h * 0.5, w, h, 2);
        }
      };

      // Icing outer trim
      ctx.save();
      tracePane();
      ctx.lineWidth = Math.max(2.2, w * 0.16);
      ctx.strokeStyle = rgba(cRgb.icing, 0.95);
      ctx.stroke();

      // Pane fill (dim dusty plum/amber when unlit, luminous honey core when lit)
      var unlitCol = this.m.lerpRgb(cRgb.door, [110, 96, 122], 0.45);
      if (l <= 0.02) {
        ctx.fillStyle = rgba(unlitCol, 0.9);
        ctx.fill();
      } else {
        var coreCol = this.m.lerpRgb(unlitCol, cRgb.windowCore, l);
        var edgeCol = this.m.lerpRgb(unlitCol, cRgb.windowGlow, l);
        var pGrad = ctx.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.65);
        pGrad.addColorStop(0, rgba(coreCol, 1));
        pGrad.addColorStop(1, rgba(edgeCol, 1));
        ctx.fillStyle = pGrad;
        ctx.fill();
      }

      // Wood mullion crossbars inside clipped pane
      ctx.clip();
      ctx.strokeStyle = rgba(cRgb.door, 0.9);
      ctx.lineWidth = Math.max(1.2, w * 0.085);
      ctx.beginPath();
      ctx.moveTo(x, y - h * 0.6);
      ctx.lineTo(x, y + h * 0.6);
      ctx.moveTo(x - w * 0.6, y + (shape === 'arch' ? h * 0.06 : 0));
      ctx.lineTo(x + w * 0.6, y + (shape === 'arch' ? h * 0.06 : 0));
      ctx.stroke();
      ctx.restore();

      // Cozy icing sill under non-round windows
      if (shape !== 'round' && shape !== 'heart') {
        ctx.fillStyle = rgba(cRgb.icing, 1);
        this._roundRectPath(ctx, x - w * 0.62, y + h * 0.46, w * 1.24, Math.max(2.5, h * 0.14), 2);
        ctx.fill();
      }
    }

    _drawDoor(ctx, x, y, w, h, cRgb, light) {
      var rgba = this.m.rgba;
      var r = w * 0.5;
      // Arched icing doorframe
      ctx.fillStyle = rgba(cRgb.icing, 0.96);
      ctx.beginPath();
      ctx.moveTo(x - r - 2.2, y);
      ctx.lineTo(x - r - 2.2, y - h + r);
      ctx.arc(x, y - h + r, r + 2.2, Math.PI, 0, false);
      ctx.lineTo(x + r + 2.2, y);
      ctx.closePath();
      ctx.fill();

      // Warm wooden door
      ctx.fillStyle = rgba(cRgb.door, 1);
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.lineTo(x - r, y - h + r);
      ctx.arc(x, y - h + r, r, Math.PI, 0, false);
      ctx.lineTo(x + r, y);
      ctx.closePath();
      ctx.fill();

      // Vertical plank line & tiny brass knob
      ctx.strokeStyle = rgba(cRgb.wallShadow, 0.45);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y - h + 3);
      ctx.lineTo(x, y - 1);
      ctx.stroke();

      ctx.fillStyle = rgba(cRgb.windowCore, 0.45 + 0.55 * light);
      ctx.beginPath();
      ctx.arc(x + w * 0.24, y - h * 0.42, Math.max(1.4, w * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }

    /**
     * Cottage A: Cozy pitched-gable gingerbread house facing slightly right.
     */
    _drawCottageGable(ctx, cot, rgb, t, glow, light) {
      var u = cot.unit;
      var cRgb = rgb.cottage;
      var rgba = this.m.rgba;

      var frontW = u * 0.92;
      var sideW = u * 0.42;
      var wallH = u * 0.62;
      var peakY = -u * 1.10;
      var eaveY = -wallH;
      var leftX = -frontW * 0.60;
      var midX = frontW * 0.40;
      var rightX = midX + sideW;
      var frontCenterX = (leftX + midX) * 0.5;

      this._drawCottageBaseShadow(ctx, frontW + sideW, u);

      // Chimney (back-right on roof slope)
      var chimX = midX + sideW * 0.35;
      var chimTopY = peakY + u * 0.14;
      this._drawChimneyWithCap(ctx, chimX, chimTopY, u * 0.17, u * 0.38, cRgb, cRgb.icing);
      this._chimneyAnchors[0] = { x: cot.x + chimX, y: cot.y + chimTopY - 2, active: true };

      // Right shadowed side wall
      ctx.fillStyle = rgba(cRgb.wallShadow, 1);
      ctx.beginPath();
      ctx.moveTo(midX, 0);
      ctx.lineTo(midX, eaveY);
      ctx.lineTo(rightX, eaveY + u * 0.03);
      ctx.lineTo(rightX, -u * 0.02);
      ctx.closePath();
      ctx.fill();

      // Side roof plane
      ctx.fillStyle = rgba(cRgb.roofShadow, 1);
      ctx.beginPath();
      ctx.moveTo(frontCenterX, peakY);
      ctx.lineTo(rightX + u * 0.05, eaveY + u * 0.04);
      ctx.lineTo(midX, eaveY);
      ctx.closePath();
      ctx.fill();

      // Front sunlit gable wall
      ctx.fillStyle = rgba(cRgb.wall, 1);
      ctx.beginPath();
      ctx.moveTo(leftX, 0);
      ctx.lineTo(leftX, eaveY);
      ctx.lineTo(frontCenterX, peakY);
      ctx.lineTo(midX, eaveY);
      ctx.lineTo(midX, 0);
      ctx.closePath();
      ctx.fill();

      // Soft warm eave shadow under front gable
      ctx.strokeStyle = rgba(cRgb.wallShadow, 0.45);
      ctx.lineWidth = u * 0.06;
      ctx.beginPath();
      ctx.moveTo(leftX, eaveY + u * 0.03);
      ctx.lineTo(frontCenterX, peakY + u * 0.05);
      ctx.lineTo(midX, eaveY + u * 0.03);
      ctx.stroke();

      // Cozy round-top door & 2 arched windows (front + attic) + side window
      this._drawDoor(ctx, frontCenterX - frontW * 0.17, 0, u * 0.24, u * 0.38, cRgb, light);
      this._drawWindow(ctx, frontCenterX + frontW * 0.21, -wallH * 0.46, u * 0.21, u * 0.26, 'arch', cRgb, light, t, glow, 1.1);
      this._drawWindow(ctx, frontCenterX, peakY + u * 0.30, u * 0.18, u * 0.21, 'arch', cRgb, light, t, glow, 2.3);
      this._drawWindow(ctx, midX + sideW * 0.50, -wallH * 0.48, u * 0.17, u * 0.20, 'square', cRgb, light, t, glow, 3.4);

      // Thick scalloped icing roof cap & sugar-dot garland
      var overL = leftX - u * 0.09;
      var overLY = eaveY + u * 0.06;
      var overR = midX + u * 0.08;
      var overRY = eaveY + u * 0.05;
      this._drawScallopedRoofSnow(ctx, overL, overLY, frontCenterX, peakY - u * 0.02, overR, overRY, u * 0.13, cRgb);
      this._drawSugarDots(ctx, leftX + u * 0.05, eaveY + u * 0.04, frontCenterX, peakY + u * 0.06, 4, u * 0.026, rgb);
      this._drawSugarDots(ctx, frontCenterX, peakY + u * 0.06, midX - u * 0.05, eaveY + u * 0.04, 4, u * 0.026, rgb);

      // Icing cap on far-right roof ridge
      ctx.strokeStyle = rgba(cRgb.icing, 0.96);
      ctx.lineWidth = u * 0.095;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(frontCenterX, peakY - u * 0.02);
      ctx.lineTo(rightX + u * 0.04, eaveY + u * 0.02);
      ctx.stroke();
    }

    /**
     * Cottage B: Steep cozy A-frame chalet with candy-cane pillars & heart attic window.
     */
    _drawCottageAFrame(ctx, cot, rgb, t, glow, light) {
      var u = cot.unit;
      var cRgb = rgb.cottage;
      var rgba = this.m.rgba;

      var halfW = u * 0.56;
      var wallH = u * 0.44;
      var peakY = -u * 1.12;

      this._drawCottageBaseShadow(ctx, halfW * 2.1, u);

      // Chimney on left slope
      var chimX = -halfW * 0.45;
      var chimTopY = peakY + u * 0.22;
      this._drawChimneyWithCap(ctx, chimX, chimTopY, u * 0.15, u * 0.34, cRgb, cRgb.icing);
      this._chimneyAnchors[1] = { x: cot.x + chimX, y: cot.y + chimTopY - 2, active: true };

      // Main gingerbread body (steep triangle + low base walls)
      ctx.fillStyle = rgba(cRgb.wall, 1);
      ctx.beginPath();
      ctx.moveTo(-halfW, 0);
      ctx.lineTo(-halfW, -wallH);
      ctx.lineTo(0, peakY);
      ctx.lineTo(halfW, -wallH);
      ctx.lineTo(halfW, 0);
      ctx.closePath();
      ctx.fill();

      // Gentle right-edge shading
      ctx.fillStyle = rgba(cRgb.wallShadow, 0.22);
      ctx.beginPath();
      ctx.moveTo(0, peakY);
      ctx.lineTo(halfW, -wallH);
      ctx.lineTo(halfW, 0);
      ctx.lineTo(halfW * 0.65, 0);
      ctx.lineTo(halfW * 0.65, -wallH * 0.85);
      ctx.closePath();
      ctx.fill();

      // Striped candy-cane corner pillars
      this._drawCandyCanePillar(ctx, -halfW + u * 0.03, 0, u * 0.075, wallH, rgb);
      this._drawCandyCanePillar(ctx, halfW - u * 0.03, 0, u * 0.075, wallH, rgb);

      // Heart-shaped attic window + twin cross-pane main windows + cozy centered door
      this._drawWindow(ctx, 0, peakY + u * 0.39, u * 0.23, u * 0.21, 'heart', cRgb, light, t, glow, 4.2);
      this._drawDoor(ctx, 0, 0, u * 0.22, u * 0.34, cRgb, light);
      this._drawWindow(ctx, -halfW * 0.52, -wallH * 0.52, u * 0.17, u * 0.20, 'square', cRgb, light, t, glow, 5.1);
      this._drawWindow(ctx, halfW * 0.52, -wallH * 0.52, u * 0.17, u * 0.20, 'square', cRgb, light, t, glow, 6.0);

      // Steep scalloped icing snow roof
      this._drawScallopedRoofSnow(
        ctx,
        -halfW - u * 0.09, -wallH + u * 0.06,
        0, peakY - u * 0.02,
        halfW + u * 0.09, -wallH + u * 0.06,
        u * 0.125, cRgb
      );
      this._drawSugarDots(ctx, -halfW + u * 0.04, -wallH + u * 0.04, 0, peakY + u * 0.08, 4, u * 0.024, rgb);
      this._drawSugarDots(ctx, 0, peakY + u * 0.08, halfW - u * 0.04, -wallH + u * 0.04, 4, u * 0.024, rgb);
    }

    _drawCandyCanePillar(ctx, cx, bottomY, width, height, rgb) {
      var rgba = this.m.rgba;
      var stripeCol = (rgb.macarons && rgb.macarons[0]) ? rgb.macarons[0] : rgb.gifts[0].box;
      ctx.save();
      this._roundRectPath(ctx, cx - width * 0.5, bottomY - height, width, height, width * 0.4);
      ctx.clip();

      ctx.fillStyle = rgba(rgb.cottage.icing, 1);
      ctx.fillRect(cx - width * 0.5, bottomY - height, width, height);

      ctx.strokeStyle = rgba(stripeCol, 0.92);
      ctx.lineWidth = width * 0.42;
      for (var y = bottomY + width; y > bottomY - height - width; y -= width * 1.15) {
        ctx.beginPath();
        ctx.moveTo(cx - width, y);
        ctx.lineTo(cx + width, y - width * 1.1);
        ctx.stroke();
      }
      ctx.restore();
    }

    /**
     * Cottage C: Distant miniature dormer cottage nestled into the mid hill.
     */
    _drawCottageDormer(ctx, cot, rgb, t, glow, light) {
      var u = cot.unit;
      var cRgb = rgb.cottage;
      var rgba = this.m.rgba;

      var halfW = u * 0.56;
      var wallH = u * 0.50;
      var peakY = -u * 0.98;

      this._drawCottageBaseShadow(ctx, halfW * 2.0, u);

      // Tiny chimney
      var chimX = halfW * 0.46;
      var chimTopY = peakY + u * 0.18;
      this._drawChimneyWithCap(ctx, chimX, chimTopY, u * 0.15, u * 0.30, cRgb, cRgb.icing);
      this._chimneyAnchors[2] = { x: cot.x + chimX, y: cot.y + chimTopY - 2, active: true };

      // Gingerbread walls (slightly muted for aerial perspective)
      ctx.fillStyle = rgba(this.m.lerpRgb(cRgb.wall, rgb.hills.mid, 0.14), 1);
      ctx.beginPath();
      ctx.moveTo(-halfW, 0);
      ctx.lineTo(-halfW, -wallH);
      ctx.lineTo(0, peakY);
      ctx.lineTo(halfW, -wallH);
      ctx.lineTo(halfW, 0);
      ctx.closePath();
      ctx.fill();

      // Cute projecting dormer rooflet on upper front
      var dorY = peakY + u * 0.36;
      ctx.fillStyle = rgba(cRgb.wallShadow, 1);
      ctx.beginPath();
      ctx.moveTo(-u * 0.16, dorY + u * 0.12);
      ctx.lineTo(-u * 0.16, dorY - u * 0.04);
      ctx.lineTo(0, dorY - u * 0.18);
      ctx.lineTo(u * 0.16, dorY - u * 0.04);
      ctx.lineTo(u * 0.16, dorY + u * 0.12);
      ctx.closePath();
      ctx.fill();

      // Dormer snow cap
      ctx.strokeStyle = rgba(cRgb.icing, 0.98);
      ctx.lineWidth = u * 0.08;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-u * 0.20, dorY - u * 0.02);
      ctx.lineTo(0, dorY - u * 0.19);
      ctx.lineTo(u * 0.20, dorY - u * 0.02);
      ctx.stroke();

      // Dormer round window + lower door + cozy side window
      this._drawWindow(ctx, 0, dorY + u * 0.02, u * 0.17, u * 0.17, 'round', cRgb, light, t, glow, 7.2);
      this._drawDoor(ctx, -halfW * 0.28, 0, u * 0.20, u * 0.32, cRgb, light);
      this._drawWindow(ctx, halfW * 0.34, -wallH * 0.45, u * 0.19, u * 0.21, 'arch', cRgb, light, t, glow, 8.4);

      // Main scalloped roof snow
      this._drawScallopedRoofSnow(
        ctx,
        -halfW - u * 0.08, -wallH + u * 0.05,
        0, peakY - u * 0.01,
        halfW + u * 0.08, -wallH + u * 0.05,
        u * 0.115, cRgb
      );
    }

    // -------------------------------------------------------------------------
    // Stacked Ribboned Gift Boxes & Miniature Frosted Pines
    // -------------------------------------------------------------------------

    _renderGiftClusters(ctx, cottages, rgb, project3D) {
      var gifts = rgb.gifts;
      if (!gifts || !gifts.length) return;

      // Cluster 1: Beside Cottage A's front right corner (world-scaled, wz = 0)
      if (cottages[0]) {
        var c0 = cottages[0];
        var u0 = 15.2 * (c0.scale || (c0.unit / 66));
        this._drawGiftBox(ctx, c0.x + c0.unit * 0.54, c0.y + 2 * (c0.scale || 1), u0 * 0.95, u0 * 0.78, gifts[0], 0);
        this._drawGiftBox(ctx, c0.x + c0.unit * 0.72, c0.y + 4 * (c0.scale || 1), u0 * 0.70, u0 * 0.60, gifts[1 % gifts.length], 0.05);
      }

      // Cluster 2: Beside Cottage B's left corner (world-scaled, wz = 0)
      if (cottages[1]) {
        var c1 = cottages[1];
        var u1 = 15.2 * (c1.scale || (c1.unit / 58));
        this._drawGiftBox(ctx, c1.x - c1.unit * 0.58, c1.y + 2 * (c1.scale || 1), u1 * 0.88, u1 * 0.72, gifts[2 % gifts.length], -0.04);
        this._drawGiftBox(ctx, c1.x - c1.unit * 0.56, c1.y - u1 * 0.70, u1 * 0.56, u1 * 0.48, gifts[3 % gifts.length], 0.06);
      }

      // Cluster 3: Small cozy presents tucked near hero tree base at fixed world offsets (±68, wz = 0)
      var pL = project3D(-68, this._evalNearHillWorldY(-68) + 4, 0);
      var uL = 15.2 * pL.scale;
      this._drawGiftBox(ctx, pL.x, pL.y, uL * 0.95, uL * 0.80, gifts[4 % gifts.length], -0.03);

      var pR = project3D(68, this._evalNearHillWorldY(68) + 4, 0);
      var uR = 15.2 * pR.scale;
      this._drawGiftBox(ctx, pR.x, pR.y, uR * 0.82, uR * 0.68, gifts[1 % gifts.length], 0.04);
    }

    _drawGiftBox(ctx, cx, bottomY, bw, bh, giftTheme, tilt) {
      if (!giftTheme) return;
      var rgba = this.m.rgba;
      var boxCol = giftTheme.box;
      var boxShade = this.m.lerpRgb(boxCol, [40, 26, 26], 0.18);
      var boxTop = this.m.lerpRgb(boxCol, [255, 250, 244], 0.20);
      var ribCol = giftTheme.ribbon;

      ctx.save();
      ctx.translate(cx, bottomY);
      if (tilt) ctx.rotate(tilt);

      // Soft contact shadow
      ctx.fillStyle = 'rgba(92,68,64,0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 1, bw * 0.62, bw * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Main box body
      ctx.fillStyle = rgba(boxCol, 1);
      this._roundRectPath(ctx, -bw * 0.5, -bh, bw, bh, 2);
      ctx.fill();

      // Right side shading
      ctx.fillStyle = rgba(boxShade, 0.35);
      ctx.fillRect(bw * 0.14, -bh + bh * 0.24, bw * 0.36, bh * 0.76);

      // Lid bevel
      ctx.fillStyle = rgba(boxTop, 1);
      this._roundRectPath(ctx, -bw * 0.54, -bh, bw * 1.08, bh * 0.26, 2);
      ctx.fill();

      // Crossed ribbon
      ctx.fillStyle = rgba(ribCol, 0.96);
      ctx.fillRect(-bw * 0.10, -bh, bw * 0.20, bh);
      ctx.fillRect(-bw * 0.5, -bh * 0.56, bw, bh * 0.16);

      // Bow loops on top
      ctx.strokeStyle = rgba(ribCol, 1);
      ctx.lineWidth = Math.max(1.5, bw * 0.10);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(-bw * 0.16, -bh - bh * 0.10, bw * 0.15, bh * 0.11, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(bw * 0.16, -bh - bh * 0.10, bw * 0.15, bh * 0.11, 0.35, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    _renderDistantPines(ctx, rgb, project3D) {
      var pineSpecs = [
        { wx: -580, wh: 36 },
        { wx: -195, wh: 28 },
        { wx: 375, wh: 32 },
        { wx: 545, wh: 40 }
      ];

      for (var i = 0; i < pineSpecs.length; i++) {
        var sp = pineSpecs[i];
        var wy = this._evalMidHillWorldY(sp.wx) + 4;
        var proj = project3D(sp.wx, wy, -240);
        this._drawBabyPine(ctx, proj.x, proj.y, sp.wh * proj.scale, rgb, true);
      }
    }

    _renderForegroundPines(ctx, rgb, project3D) {
      var fgSpecs = [
        { wx: 342, wh: 38 },
        { wx: 396, wh: 28 }
      ];

      for (var i = 0; i < fgSpecs.length; i++) {
        var sp = fgSpecs[i];
        var wy = this._evalNearHillWorldY(sp.wx) + 3;
        var proj = project3D(sp.wx, wy, 0);
        this._drawBabyPine(ctx, proj.x, proj.y, sp.wh * proj.scale, rgb, false);
      }
    }

    _drawBabyPine(ctx, cx, bottomY, height, rgb, misty) {
      var rgba = this.m.rgba;
      var fol = rgb.foliage || [[94, 127, 104], [70, 99, 80]];
      var darkGreen = misty ? this.m.lerpRgb(fol[1], rgb.hills.mid, 0.34) : fol[1];
      var lightGreen = misty ? this.m.lerpRgb(fol[0], rgb.hills.mid, 0.30) : fol[0];
      var snow = rgb.frosting ? rgb.frosting.highlight : rgb.hills.snowHighlight;

      ctx.save();
      ctx.translate(cx, bottomY);

      // Soft ground shadow
      ctx.fillStyle = misty ? 'rgba(92,76,82,0.14)' : 'rgba(92,68,64,0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 1, height * 0.38, height * 0.10, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3 stacked fluffy scalloped boughs
      var tiers = 3;
      for (var i = 0; i < tiers; i++) {
        var u = i / (tiers - 1);
        var tw = height * this.m.lerp(0.64, 0.34, u);
        var ty = -height * this.m.lerp(0.10, 0.56, u);
        var th = height * this.m.lerp(0.46, 0.44, u);

        ctx.fillStyle = rgba(i === 0 ? darkGreen : lightGreen, 1);
        ctx.beginPath();
        ctx.moveTo(0, ty - th);
        ctx.quadraticCurveTo(tw * 0.38, ty - th * 0.28, tw * 0.5, ty);
        ctx.quadraticCurveTo(0, ty + th * 0.14, -tw * 0.5, ty);
        ctx.quadraticCurveTo(-tw * 0.38, ty - th * 0.28, 0, ty - th);
        ctx.closePath();
        ctx.fill();

        // Sugar-snow frosting cap on top of tier
        ctx.fillStyle = rgba(snow, misty ? 0.78 : 0.94);
        ctx.beginPath();
        ctx.moveTo(0, ty - th);
        ctx.quadraticCurveTo(tw * 0.24, ty - th * 0.56, tw * 0.30, ty - th * 0.40);
        ctx.quadraticCurveTo(0, ty - th * 0.26, -tw * 0.30, ty - th * 0.40);
        ctx.quadraticCurveTo(-tw * 0.24, ty - th * 0.56, 0, ty - th);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Starlight Chimney Smoke & Burst Particles
    // -------------------------------------------------------------------------

    _spawnSmokePuff(cottageIdx, x, y, fromBurst) {
      if (this._smokePuffs.length > 72) return;
      var jitter = (Math.random() - 0.5) * 4;
      this._smokePuffs.push({
        cottageIdx: cottageIdx,
        x: x + jitter,
        y: y,
        vx: (Math.random() - 0.35) * (fromBurst ? 12 : 6),
        vy: -(fromBurst ? (26 + Math.random() * 18) : (16 + Math.random() * 10)),
        age: 0,
        life: fromBurst ? (2.0 + Math.random() * 1.1) : (2.6 + Math.random() * 1.4),
        startR: 4 + Math.random() * 3,
        endR: 15 + Math.random() * 10,
        alpha: fromBurst ? 0.52 : 0.34,
        phase: Math.random() * Math.PI * 2
      });
    }

    _spawnSmokeSpark(cottageIdx, x, y, fromBurst) {
      if (this._smokeSparks.length > 96) return;
      this._smokeSparks.push({
        cottageIdx: cottageIdx,
        x: x + (Math.random() - 0.5) * 6,
        y: y,
        vx: (Math.random() - 0.4) * (fromBurst ? 22 : 9),
        vy: -(fromBurst ? (34 + Math.random() * 26) : (22 + Math.random() * 14)),
        age: 0,
        life: fromBurst ? (1.4 + Math.random() * 1.0) : (1.7 + Math.random() * 1.1),
        size: fromBurst ? (5 + Math.random() * 5) : (3.5 + Math.random() * 3.5),
        alpha: fromBurst ? 0.95 : 0.72,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 5 + Math.random() * 5
      });
    }

    _updateAndRenderSmoke(ctx, cottages, rgb, t, dt, villageLights, smokeIntensity) {
      this._burstBoost = Math.max(0, this._burstBoost - dt * 1.25);

      // Emit continuous curling smoke scaled by each cottage's light & smokeIntensity
      for (var c = 0; c < 3; c++) {
        var anchor = this._chimneyAnchors[c];
        if (!anchor || !anchor.active) continue;
        var lit = this.m.clamp(villageLights[c] !== undefined ? villageLights[c] : 1, 0, 1);
        var prevLit = this._prevVillageLights[c] || 0;

        // Gentle cheerful upward smoke puff boost when a cottage freshly ignites
        if (lit > 0.05 && prevLit <= 0.05) {
          this._spawnSmokePuff(c, anchor.x, anchor.y, true);
          this._spawnSmokePuff(c, anchor.x, anchor.y, true);
          this._spawnSmokeSpark(c, anchor.x, anchor.y, true);
          this._spawnSmokeSpark(c, anchor.x, anchor.y, true);
        }
        this._prevVillageLights[c] = lit;

        var ignitePulse = (lit > 0.02 && lit < 0.96) ? Math.sin(lit * Math.PI) : 0;
        var activity = (0.18 + 0.82 * lit) * smokeIntensity * (1 + this._burstBoost * 0.65 + ignitePulse * 1.45);
        this._smokeAccum[c] += dt * 2.2 * activity;

        while (this._smokeAccum[c] >= 1) {
          this._smokeAccum[c] -= 1;
          this._spawnSmokePuff(c, anchor.x, anchor.y, this._burstBoost > 0.4 || ignitePulse > 0.25);
          if (Math.random() < 0.42 * activity) {
            this._spawnSmokeSpark(c, anchor.x, anchor.y, this._burstBoost > 0.4 || ignitePulse > 0.25);
          }
        }
      }

      // Update & draw translucent cream smoke puffs
      for (var i = this._smokePuffs.length - 1; i >= 0; i--) {
        var p = this._smokePuffs[i];
        p.age += dt;
        if (p.age >= p.life) {
          this._smokePuffs.splice(i, 1);
          continue;
        }
        var u = p.age / p.life;
        var sway = Math.sin(p.age * 2.1 + p.phase) * 9;
        p.x += (p.vx + sway + 4) * dt;
        p.y += p.vy * dt;

        var fade = Math.sin(u * Math.PI);
        var r = this.m.lerp(p.startR, p.endR, this.m.easeOutCubic(u));
        var a = p.alpha * fade;

        if (this._puffCanvas) {
          ctx.save();
          ctx.globalAlpha = a;
          ctx.drawImage(this._puffCanvas, p.x - r, p.y - r, r * 2, r * 2);
          ctx.restore();
        } else {
          ctx.fillStyle = this.m.rgba(rgb.nebula.wisp, a * 0.6);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Update & draw rising golden starlight motes
      var rgba = this.m.rgba;
      for (var s = this._smokeSparks.length - 1; s >= 0; s--) {
        var sp = this._smokeSparks[s];
        sp.age += dt;
        if (sp.age >= sp.life) {
          this._smokeSparks.splice(s, 1);
          continue;
        }
        var su = sp.age / sp.life;
        var sSway = Math.sin(sp.age * 3.0 + sp.phase) * 12;
        sp.x += (sp.vx + sSway + 3) * dt;
        sp.y += sp.vy * dt;

        var tw = 0.55 + 0.45 * Math.sin(t * sp.twinkleSpeed + sp.phase);
        var sa = sp.alpha * Math.sin(su * Math.PI) * tw;
        var sz = sp.size * (1 - su * 0.25);

        if (this._sparkCanvas) {
          ctx.save();
          ctx.globalAlpha = sa;
          ctx.drawImage(this._sparkCanvas, sp.x - sz, sp.y - sz, sz * 2, sz * 2);
          ctx.restore();
        } else {
          ctx.fillStyle = rgba(rgb.stars.warm, sa);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sz * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // -------------------------------------------------------------------------
    // Miniature Glowing Fairy Garden Lanterns & Cozy Hearth Embers
    // -------------------------------------------------------------------------

    _computeLanternLayouts(project3D) {
      var specs = [
        { id: 0, layer: 'mid', wx: -295, wz: -220, wyOffset: 6, worldSize: 20, lightIdx: 2, phase: 0.45, freq: 2.15, dir: 1, evalHill: this._evalMidHillWorldY },
        { id: 1, layer: 'near', wx: -134, wz: 0, wyOffset: 12, worldSize: 20, lightIdx: 0, phase: 2.05, freq: 2.55, dir: 1, evalHill: this._evalNearHillWorldY },
        { id: 2, layer: 'near', wx: 126, wz: 0, wyOffset: 12, worldSize: 19.5, lightIdx: 1, phase: 3.70, freq: 2.35, dir: -1, evalHill: this._evalNearHillWorldY },
        { id: 3, layer: 'mid', wx: 155, wz: -210, wyOffset: 6, worldSize: 20, lightIdx: 1, phase: 5.10, freq: 2.75, dir: -1, evalHill: this._evalMidHillWorldY }
      ];

      var list = [];
      for (var i = 0; i < specs.length; i++) {
        var sp = specs[i];
        var wy = sp.evalHill.call(this, sp.wx) + sp.wyOffset;
        var proj = project3D(sp.wx, wy, sp.wz);
        var size = sp.worldSize * proj.scale;
        list.push({
          id: sp.id,
          layer: sp.layer,
          wx: sp.wx,
          wy: wy,
          wz: sp.wz,
          x: proj.x,
          y: proj.y,
          globeY: proj.y - size * 0.78,
          size: size,
          lightIdx: sp.lightIdx,
          phase: sp.phase,
          freq: sp.freq,
          dir: sp.dir
        });
      }
      return list;
    }

    _evalLanternLight(lan, villageLights, t, beatPulse) {
      var v = (villageLights && villageLights[lan.lightIdx] !== undefined)
        ? this.m.clamp(villageLights[lan.lightIdx], 0, 1)
        : 1;
      if (v <= 0.01) return 0;
      // Gently flicker out of phase with beatPulse & elapsed time
      var outPhase = Math.sin(t * lan.freq + lan.phase - beatPulse * 1.15);
      var counterPulse = 1 + 0.14 * beatPulse * Math.cos(lan.phase + t * 1.6);
      var flicker = (0.88 + 0.12 * outPhase) * counterPulse;
      return this.m.clamp(v * flicker, 0, 1.18);
    }

    _renderGardenLanterns(ctx, lanterns, rgb, t, glow, villageLights, beatPulse, layerName) {
      if (!lanterns || !lanterns.length) return;
      for (var i = 0; i < lanterns.length; i++) {
        var lan = lanterns[i];
        if (!lan || lan.layer !== layerName) continue;
        var lit = this._evalLanternLight(lan, villageLights, t, beatPulse);
        this._drawGardenLantern(ctx, lan, rgb, glow, lit);
      }
    }

    _drawGardenLantern(ctx, lan, rgb, glow, lit) {
      var rgba = this.m.rgba;
      var cRgb = rgb.cottage;
      var s = lan.size;
      var postH = s * 0.86;
      var postW = Math.max(1.8, s * 0.12);
      var armX = lan.dir * s * 0.18;
      var globeR = s * 0.22;
      var gx = lan.x + armX;
      var gy = lan.y - postH + s * 0.16;
      lan.globeX = gx;
      lan.globeY = gy;

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';

      // Soft warm snow-pool glow under mid-hill lanterns (near-hill lanterns paint inside _renderNearHill clip)
      if (lan.layer === 'mid' && lit > 0.02) {
        this._paintWarmPool(
          ctx,
          lan.x,
          lan.y + s * 0.06,
          s * 1.85,
          s * 0.65,
          rgb.hills.warmBounce,
          lit * (0.24 + 0.08 * Math.min(glow, 1.2))
        );
      }

      // Tiny contact shadow on snow
      ctx.fillStyle = 'rgba(92, 68, 64, 0.22)';
      ctx.beginPath();
      ctx.ellipse(lan.x, lan.y + 1, s * 0.28, s * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();

      // Slender cocoa wooden post + gentle curved bracket hook
      var woodCol = this.m.lerpRgb(cRgb.door, [54, 34, 28], 0.28);
      ctx.strokeStyle = rgba(woodCol, 0.96);
      ctx.lineWidth = postW;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lan.x, lan.y);
      ctx.lineTo(lan.x, lan.y - postH);
      ctx.quadraticCurveTo(lan.x + armX * 0.55, lan.y - postH - s * 0.10, gx, gy - globeR * 1.15);
      ctx.stroke();

      // Warm radial halo around lit amber glass globe ('source-over', soft storybook glow)
      if (lit > 0.02) {
        var haloR = globeR * 4.4;
        var hAlpha = this.m.clamp(lit * (0.34 + 0.10 * Math.min(glow, 1.2)), 0, 0.46);
        var hGrad = ctx.createRadialGradient(gx, gy, globeR * 0.2, gx, gy, haloR);
        hGrad.addColorStop(0, rgba(cRgb.windowGlow, hAlpha));
        hGrad.addColorStop(0.45, rgba(cRgb.windowGlow, hAlpha * 0.36));
        hGrad.addColorStop(1, rgba(cRgb.windowGlow, 0));
        ctx.fillStyle = hGrad;
        ctx.beginPath();
        ctx.arc(gx, gy, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Frosted pearl-cream unlit glass globe (Act 0) -> warm amber glow when lit
      var unlitGlass = [255, 246, 232];
      if (lit <= 0.02) {
        ctx.fillStyle = 'rgba(255, 246, 232, 0.72)';
        ctx.beginPath();
        ctx.arc(gx, gy, globeR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = rgba(woodCol, 0.34);
        ctx.lineWidth = Math.max(0.75, globeR * 0.14);
        ctx.stroke();

        // Tiny warm amber center wick dot
        ctx.fillStyle = 'rgba(244, 186, 102, 0.86)';
        ctx.beginPath();
        ctx.arc(gx, gy + globeR * 0.06, Math.max(1.0, globeR * 0.26), 0, Math.PI * 2);
        ctx.fill();

        // Delicate frosted glass highlight dot
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.arc(gx - globeR * 0.28, gy - globeR * 0.28, Math.max(0.7, globeR * 0.18), 0, Math.PI * 2);
        ctx.fill();
      } else {
        var gCore = this.m.lerpRgb(unlitGlass, cRgb.windowCore, Math.min(1, lit));
        var gRim = this.m.lerpRgb(unlitGlass, cRgb.windowGlow, Math.min(1, lit));
        var gGrad = ctx.createRadialGradient(gx, gy - globeR * 0.15, 0, gx, gy, globeR);
        gGrad.addColorStop(0, rgba(gCore, 0.98));
        gGrad.addColorStop(0.65, rgba(gRim, 0.95));
        gGrad.addColorStop(1, rgba(woodCol, 0.65));
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.arc(gx, gy, globeR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Delicate lantern cap & puffy snow-cap hat
      var hatY = gy - globeR * 0.92;
      ctx.fillStyle = rgba(woodCol, 0.95);
      ctx.beginPath();
      ctx.moveTo(gx - globeR * 1.15, hatY);
      ctx.lineTo(gx, hatY - globeR * 0.72);
      ctx.lineTo(gx + globeR * 1.15, hatY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = rgba(cRgb.icingShadow, 0.95);
      ctx.beginPath();
      ctx.ellipse(gx, hatY - globeR * 0.25, globeR * 1.18, globeR * 0.44, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(cRgb.icing, 1);
      ctx.beginPath();
      ctx.ellipse(gx - globeR * 0.08, hatY - globeR * 0.34, globeR * 1.08, globeR * 0.42, 0, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();

      ctx.restore();
    }

    _updateAndRenderHearthMotes(ctx, cottages, lanterns, rgb, t, dt, villageLights) {
      // Collect active emitter anchors near lit cottage doors & fairy lanterns once villageLights > 0.2
      var sources = [];
      if (cottages) {
        var doorOffsets = [-0.156, 0, -0.157];
        for (var i = 0; i < cottages.length; i++) {
          var cot = cottages[i];
          var cLit = villageLights[i] !== undefined ? villageLights[i] : 1;
          if (cot && cLit > 0.2) {
            sources.push({
              x: cot.x + cot.unit * doorOffsets[i],
              y: cot.y - cot.unit * 0.16,
              spread: cot.unit * 0.18,
              lit: cLit
            });
          }
        }
      }
      if (lanterns) {
        for (var l = 0; l < lanterns.length; l++) {
          var lan = lanterns[l];
          var lLit = villageLights[lan.lightIdx] !== undefined ? villageLights[lan.lightIdx] : 1;
          if (lan && lLit > 0.2) {
            sources.push({
              x: lan.globeX || lan.x,
              y: lan.globeY || (lan.y - lan.size * 0.72),
              spread: lan.size * 0.28,
              lit: lLit
            });
          }
        }
      }

      // Emit lazily up to 14 active golden hearth embers / fairy motes
      if (sources.length > 0 && this._hearthMotes.length < 14) {
        this._hearthAccum += dt * 4.2;
        while (this._hearthAccum >= 1 && this._hearthMotes.length < 14) {
          this._hearthAccum -= 1;
          var src = sources[Math.floor(Math.random() * sources.length)];
          this._hearthMotes.push({
            x: src.x + (Math.random() - 0.5) * src.spread * 2,
            y: src.y + (Math.random() - 0.5) * src.spread,
            vx: (Math.random() - 0.5) * 4.5,
            vy: -(7.5 + Math.random() * 8.0),
            age: 0,
            life: 2.2 + Math.random() * 1.4,
            size: 2.4 + Math.random() * 2.4,
            alpha: (0.48 + Math.random() * 0.30) * this.m.clamp(src.lit, 0.25, 1),
            phase: Math.random() * Math.PI * 2,
            twinkleSpeed: 3.2 + Math.random() * 3.4
          });
        }
      } else if (sources.length === 0) {
        this._hearthAccum = 0;
      }

      var rgba = this.m.rgba;
      var emberCol = rgb.cottage ? rgb.cottage.windowCore : rgb.stars.warm;
      for (var m = this._hearthMotes.length - 1; m >= 0; m--) {
        var hm = this._hearthMotes[m];
        hm.age += dt;
        if (hm.age >= hm.life) {
          this._hearthMotes.splice(m, 1);
          continue;
        }
        var u = hm.age / hm.life;
        var sway = Math.sin(hm.age * 1.9 + hm.phase) * 7.5;
        hm.x += (hm.vx + sway) * dt;
        hm.y += hm.vy * dt;

        var tw = 0.58 + 0.42 * Math.sin(t * hm.twinkleSpeed + hm.phase);
        var a = hm.alpha * Math.sin(u * Math.PI) * tw;
        var sz = hm.size * (1 - u * 0.2);

        if (this._sparkCanvas) {
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = a;
          ctx.drawImage(this._sparkCanvas, hm.x - sz, hm.y - sz, sz * 2, sz * 2);
          ctx.restore();
        } else {
          ctx.fillStyle = rgba(emberCol, a);
          ctx.beginPath();
          ctx.arc(hm.x, hm.y, sz * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    /**
     * Paints two ultra-soft low-contrast foreground snowdrift cushions at wz = +115
     * curving gently at the far bottom-left and bottom-right world corners to
     * reinforce 3D dolly, orbit, and gyro depth without obscuring scene elements.
     */
    _renderForegroundSnowCushions(ctx, rgb, project3D) {
      var rgba = this.m.rgba;
      var hills = rgb.hills;
      var wings = [
        [-520, -390, -260],
        [260, 390, 520]
      ];

      ctx.save();
      for (var i = 0; i < wings.length; i++) {
        var p0 = project3D(wings[i][0], 105, 115);
        var p1 = project3D(wings[i][1], 105, 115);
        var p2 = project3D(wings[i][2], 105, 115);
        var rx = Math.max(54, Math.abs(p2.x - p0.x) * 0.72);
        var ry = Math.max(22, 42 * p1.scale);
        var cx = p1.x;
        var cy = p1.y + ry * 0.18;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / Math.max(1, rx));
        var grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
        grad.addColorStop(0, rgba(hills.snowHighlight, 0.24));
        grad.addColorStop(0.55, rgba(hills.near, 0.14));
        grad.addColorStop(1, rgba(hills.near, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  CreamChristmas.BackdropRenderer = BackdropRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
