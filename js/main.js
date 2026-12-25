(function (global) {
  'use strict';

  var CC = global.CreamChristmas = global.CreamChristmas || {};
  var M = CC.math;
  var TL = CC.TIMELINE || {};

  var USER_FW_TYPES = ['peony', 'willow', 'chrysanthemum', 'heart', 'strobe'];

  function pickDefaultQuality() {
    return (CC.DEFAULTS && CC.DEFAULTS.quality) || 'high';
  }

  function safeInstantiate(Ctor, arg) {
    if (typeof Ctor !== 'function') return {};
    try {
      return new Ctor(arg);
    } catch (_err) {
      return {};
    }
  }

  function computeAct(storyTime) {
    if (storyTime < (TL.ACT1_END || 1.85)) return 1;
    if (storyTime < (TL.ACT2_END || 6.96)) return 2;
    if (storyTime < (TL.ACT3_END || 9.96)) return 3;
    if (storyTime < (TL.ACT4_END || 18.98)) return 4;
    return 5;
  }

  function computeBeatPulse(storyTime, duration) {
    var beats = CC.BEATS || [];
    if (!beats.length) return 0;
    var period = (typeof duration === 'number' && isFinite(duration) && duration >= 34) ? duration : 34.0;
    var t = ((storyTime % period) + period) % period;
    var pulse = 0;

    function evalBeatDelta(dt) {
      if (dt >= -0.06 && dt < 0) {
        return (dt + 0.06) / 0.06;
      }
      if (dt >= 0 && dt < 1.8) {
        return Math.exp(-dt / 0.42);
      }
      return 0;
    }

    for (var i = 0; i < beats.length; i++) {
      var dt = t - beats[i];
      if (dt > period * 0.5) dt -= period;
      if (dt < -period * 0.5) dt += period;
      var p = evalBeatDelta(dt);
      if (p > pulse) pulse = p;
    }

    // Continue on the track's 2.00s bar grid beyond the 34s beat table up to track duration
    var lastBeat = beats[beats.length - 1];
    if (period > lastBeat + 1.5 && t > lastBeat - 0.1) {
      var k = Math.round((t - lastBeat) / 2.0);
      if (k >= 1) {
        var gridBeat = lastBeat + k * 2.0;
        if (gridBeat < period - 0.4) {
          var gPulse = evalBeatDelta(t - gridBeat);
          if (gPulse > pulse) pulse = gPulse;
        }
      }
    }

    return M.clamp(pulse, 0, 1);
  }

  function boot() {
    var canvas = document.getElementById('scene-canvas') || document.querySelector('canvas');
    var ctx = canvas ? canvas.getContext('2d') : null;

    var qualityId = pickDefaultQuality();
    var quality = (CC.QUALITY && CC.QUALITY[qualityId]) || {
      maxDpr: 2.0,
      snowScale: 1.0,
      treeDensity: 1.0,
      starCount: 170,
      fwParticleScale: 1.0,
      maxFwParticles: 2400
    };

    var w = 1280;
    var h = 720;
    var dpr = 1;

    var isIdle = true;
    var isReplaying = false;
    var storyTime = 0;
    var elapsedTime = 0;
    var lastFrameMs = 0;
    var lastAudioTime = 0;
    var audioLoopedToAmbient = false;

    var panoramaMode = 'auto'; // 'auto' | 'panorama' | 'closeup'
    var manualSkyTextMix = 0;
    var glowIntensity = (CC.DEFAULTS && typeof CC.DEFAULTS.glow === 'number') ? CC.DEFAULTS.glow : 1.50;
    var snowAmount = (CC.DEFAULTS && typeof CC.DEFAULTS.snow === 'number') ? CC.DEFAULTS.snow : 1.80;

    var targetThemeId = 'gingerbread';
    var fromTheme = CC.THEMES.gingerbread;
    var toTheme = CC.THEMES.gingerbread;
    var currentTheme = CC.THEMES.gingerbread;
    var themeMix = 1;
    var fromThemeBlend = 0;
    var toThemeBlend = 0;
    var currentThemeBlend = 0;

    var firedWaves = Object.create(null);
    var burstedWaves = Object.create(null);
    var nextAmbientElapsed = 0;
    var nextFrostingEasterEgg = 6.0 + Math.random() * 5.0;
    var userFwIndex = 0;
    var lastBeatEnergy = null;
    var lastCamera = {
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      treeCenterX: 0.34 * 1280,
      treeBaseY: 0.77 * 720,
      treeHeight: 400,
      parallaxX: 0,
      parallaxY: 0,
      fgShiftX: 0,
      fgShiftY: 0,
      storyYaw: 0,
      storyPitch: 0,
      cam3d: null,
      project3D: null,
      panoramaBlend: 0
    };
    var lastTreeBaseAnchor = {
      x: lastCamera.treeCenterX,
      y: lastCamera.treeBaseY
    };

    var audio = safeInstantiate(CC.AudioEngine);
    var backdrop = safeInstantiate(CC.BackdropRenderer, CC);
    var tree = safeInstantiate(CC.TreeRenderer, CC);
    var fx = safeInstantiate(CC.FxRenderer, CC);
    var camera = safeInstantiate(CC.CameraRig);

    var ui = null;

    function isMobileViewport(width, height) {
      return width <= 640 || (width / Math.max(1, height) < 0.85);
    }

    function getAnchors(width, height, cam) {
      var layout = {
        isMobile: isMobileViewport(width, height),
        panoramaBlend: cam.panoramaBlend,
        fgShiftX: typeof cam.fgShiftX === 'number' ? cam.fgShiftX : 0,
        fgShiftY: typeof cam.fgShiftY === 'number' ? cam.fgShiftY : 0,
        storyYaw: cam.storyYaw || 0,
        storyPitch: cam.storyPitch || 0,
        cam3d: cam.cam3d,
        project3D: cam.project3D,
        treeCenterX: cam.treeCenterX,
        treeBaseY: cam.treeBaseY,
        treeHeight: cam.treeHeight
      };
      if (typeof backdrop.getLaunchAnchors === 'function') {
        return backdrop.getLaunchAnchors(width, height, layout);
      }
      return {
        left: { x: 0.14 * width, y: 0.74 * height },
        right: { x: 0.86 * width, y: 0.74 * height }
      };
    }

    function buildRenderParams(cam, width, height, dtVal, curStoryTime, beatEnergy, curDpr) {
      var mobile = isMobileViewport(width, height);
      var resolvedDpr = (typeof curDpr === 'number' && curDpr > 0) ? curDpr : dpr;
      var cottageLit = TL.COTTAGE_LIT || [1.85, 2.25, 2.65];
      var tLitA = cottageLit[0] != null ? cottageLit[0] : 1.85;
      var tLitB = tLitA + 0.20;
      var tLitC = cottageLit[1] != null ? cottageLit[1] : 2.25;
      // scene-backdrop villageLights order: [Cottage A (0), Cottage B (1), Cottage C (2)]
      var villageLights = [
        M.smoothstep(tLitA, tLitA + 0.85, curStoryTime),
        M.smoothstep(tLitB, tLitB + 0.85, curStoryTime),
        M.smoothstep(tLitC, tLitC + 0.85, curStoryTime)
      ];

      var buildProgress = M.invLerp(TL.TREE_BUILD_START || 1.85, TL.TREE_BUILD_END || 6.65, curStoryTime);
      var growScales = (CC.TreeRenderer && typeof CC.TreeRenderer.computeGrowthScales === 'function')
        ? CC.TreeRenderer.computeGrowthScales(buildProgress)
        : { scaleX: 1, scaleY: 1, alpha: 1, growU: buildProgress };
      var rawLightsU = M.invLerp(TL.LIGHTS_BLOOM || 2.35, 6.88, curStoryTime);
      var lightsProgress = M.lerp(rawLightsU, M.easeInOutSine(rawLightsU), 0.20);
      var rawRibbonU = M.invLerp(TL.RIBBON_START || 1.85, 6.82, curStoryTime);
      var ribbonProgress = M.lerp(rawRibbonU, M.easeInOutSine(rawRibbonU), 0.15);
      var starProgress = M.easeOutBack(M.invLerp(TL.STAR_IGNITE || 6.96, (TL.STAR_IGNITE || 6.96) + 0.90, curStoryTime));
      var autoSkyText = panoramaMode === 'closeup'
        ? 0
        : M.smoothstep(TL.SKY_TEXT_START || 26.95, TL.SKY_TEXT_FULL || 27.98, curStoryTime);
      var manualSkyText = panoramaMode === 'panorama' ? M.easeInOutCubic(manualSkyTextMix) : 0;
      var skyTextProgress = panoramaMode === 'closeup' ? 0 : Math.max(autoSkyText, manualSkyText);
      var skyTextScale = M.lerp(1.0, 1.30, cam.panoramaBlend);

      var audioDur = typeof audio.getDuration === 'function' ? audio.getDuration() : 150.3;
      var isMuted = typeof audio.isMuted === 'function' ? audio.isMuted() : false;
      var isAudioPlaying = typeof audio.isPlaying === 'function' ? audio.isPlaying() : false;
      var rawBeatPulse = computeBeatPulse(curStoryTime, audioDur);
      var liveBass = (!isIdle && isAudioPlaying && !isMuted && beatEnergy && typeof beatEnergy.bass === 'number')
        ? M.clamp((beatEnergy.bass - 0.10) * 1.15, 0, 1)
        : 0;
      var beatPulse = M.clamp(Math.max(rawBeatPulse, liveBass * 0.85), 0, 1.15);

      var fgShiftX = typeof cam.fgShiftX === 'number' ? cam.fgShiftX : 0;
      var fgShiftY = typeof cam.fgShiftY === 'number' ? cam.fgShiftY : 0;
      var weldedTreeX = cam.treeCenterX + fgShiftX;
      var weldedTreeY = cam.treeBaseY + fgShiftY;

      var treeParams = {
        w: width,
        h: height,
        dpr: resolvedDpr,
        t: elapsedTime,
        storyTime: curStoryTime,
        theme: currentTheme,
        themeBlend: currentThemeBlend,
        quality: quality,
        glowIntensity: glowIntensity,
        buildProgress: buildProgress,
        lightsProgress: lightsProgress,
        ribbonProgress: ribbonProgress,
        starProgress: starProgress,
        beatPulse: beatPulse,
        treeCenterX: weldedTreeX,
        treeBaseY: weldedTreeY,
        treeHeight: cam.treeHeight,
        parallaxX: cam.parallaxX,
        parallaxY: cam.parallaxY,
        fgShiftX: fgShiftX,
        fgShiftY: fgShiftY,
        storyYaw: cam.storyYaw || 0,
        storyPitch: cam.storyPitch || 0,
        cam3d: cam.cam3d,
        project3D: cam.project3D,
        isMobile: mobile
      };

      var rawBounds = typeof tree.getBounds === 'function'
        ? tree.getBounds(width, height, treeParams)
        : {
            x: weldedTreeX - cam.treeHeight * 0.36,
            y: weldedTreeY - cam.treeHeight,
            width: cam.treeHeight * 0.72,
            height: cam.treeHeight,
            topY: weldedTreeY - cam.treeHeight,
            baseY: weldedTreeY,
            starCenterX: weldedTreeX,
            starCenterY: weldedTreeY - cam.treeHeight * 0.95,
            starRadius: cam.treeHeight * 0.054
          };

      var fxTreeBounds = {
        x: rawBounds.starCenterX != null ? rawBounds.starCenterX : weldedTreeX,
        cx: rawBounds.starCenterX != null ? rawBounds.starCenterX : weldedTreeX,
        starCenterX: rawBounds.starCenterX != null ? rawBounds.starCenterX : weldedTreeX,
        starCenterY: rawBounds.starCenterY != null ? rawBounds.starCenterY : rawBounds.topY,
        topY: rawBounds.topY,
        baseY: rawBounds.baseY != null ? rawBounds.baseY : weldedTreeY,
        width: rawBounds.width,
        height: rawBounds.height,
        treeCenterX: weldedTreeX,
        treeBaseY: weldedTreeY,
        treeHeight: cam.treeHeight
      };

      var backdropParams = {
        w: width,
        h: height,
        t: elapsedTime,
        dt: dtVal,
        storyTime: curStoryTime,
        beatPulse: beatPulse,
        theme: currentTheme,
        glowIntensity: glowIntensity * (1 + beatPulse * 0.12),
        panoramaBlend: cam.panoramaBlend,
        isMobile: mobile,
        smokeIntensity: 1.0,
        villageLights: villageLights,
        parallaxX: fgShiftX,
        parallaxY: fgShiftY,
        treeCenterX: cam.treeCenterX,
        treeBaseY: cam.treeBaseY,
        treeHeight: cam.treeHeight,
        camZoom: cam.zoom,
        storyYaw: cam.storyYaw || 0,
        storyPitch: cam.storyPitch || 0,
        cam3d: cam.cam3d,
        project3D: cam.project3D
      };

      var cottageAnchors = typeof backdrop.getCottageAnchors === 'function'
        ? backdrop.getCottageAnchors(width, height, backdropParams)
        : null;

      var fxParams = {
        w: width,
        h: height,
        t: elapsedTime,
        storyTime: curStoryTime,
        beatPulse: beatPulse,
        playing: !isIdle,
        quality: quality,
        theme: currentTheme,
        glowIntensity: glowIntensity * (1 + beatPulse * 0.08),
        isMobile: mobile,
        parallaxX: cam.parallaxX,
        parallaxY: cam.parallaxY,
        fgShiftX: fgShiftX,
        fgShiftY: fgShiftY,
        treeCenterX: weldedTreeX,
        treeBaseY: weldedTreeY,
        treeHeight: cam.treeHeight,
        treeGrowScaleX: growScales.scaleX,
        treeGrowScaleY: growScales.scaleY,
        storyYaw: cam.storyYaw || 0,
        storyPitch: cam.storyPitch || 0,
        cam3d: cam.cam3d,
        project3D: cam.project3D,
        treeBounds: fxTreeBounds,
        cottageAnchors: cottageAnchors,
        skyTextProgress: skyTextProgress,
        skyTextScale: skyTextScale
      };

      return {
        backdropParams: backdropParams,
        treeParams: treeParams,
        fxParams: fxParams,
        rawBounds: rawBounds,
        skyTextProgress: skyTextProgress
      };
    }

    function renderScene(targetCtx, width, height, curDpr, cam, dtVal) {
      if (!targetCtx) return null;
      var bundle = buildRenderParams(cam, width, height, dtVal, storyTime, lastBeatEnergy, curDpr);

      if (targetCtx === ctx) {
        lastTreeBaseAnchor = {
          x: bundle.treeParams.treeCenterX,
          y: bundle.treeParams.treeBaseY
        };
      }

      targetCtx.save();
      targetCtx.setTransform(curDpr, 0, 0, curDpr, 0, 0);
      targetCtx.clearRect(0, 0, width, height);

      if (typeof backdrop.render === 'function') {
        backdrop.render(targetCtx, bundle.backdropParams);
      }
      if (typeof fx.renderSnowBack === 'function') {
        fx.renderSnowBack(targetCtx, bundle.fxParams);
      }
      if (typeof fx.renderFireworks === 'function') {
        fx.renderFireworks(targetCtx, bundle.fxParams);
      }
      if (typeof fx.renderSkyText === 'function') {
        fx.renderSkyText(targetCtx, bundle.fxParams);
      }
      if (typeof tree.render === 'function') {
        tree.render(targetCtx, bundle.treeParams);
      }
      if (typeof fx.renderAirplane === 'function') {
        fx.renderAirplane(targetCtx, bundle.fxParams);
      }
      if (typeof fx.renderSnowFront === 'function') {
        fx.renderSnowFront(targetCtx, bundle.fxParams);
      }

      targetCtx.restore();
      return bundle;
    }

    function fireWave(wave, width, height, cam, withAudio) {
      if (!wave || !Array.isArray(wave.shells) || typeof fx.launchFirework !== 'function') return;
      var anchors = getAnchors(width, height, cam);
      var flight = Math.max(0.35, (wave.burstTime || 1) - (wave.launchTime || 0));

      for (var i = 0; i < wave.shells.length; i++) {
        var s = wave.shells[i];
        var isLeft = String(s.side || '').indexOf('left') === 0;
        var anchor = isLeft ? anchors.left : anchors.right;
        fx.launchFirework({
          startX: anchor.x,
          startY: anchor.y,
          targetX: s.xNorm * width,
          targetY: s.yNorm * height,
          type: s.type || 'peony',
          colorKey: s.colorKey || s.type || 'willow',
          scale: s.scale || 1,
          flightTime: flight,
          theme: currentTheme
        });
        if (withAudio && typeof audio.playFireworkLaunch === 'function') {
          audio.playFireworkLaunch(isLeft ? 'left' : 'right');
        }
      }
    }

    function launchWingShell(anchors, width, height, isLeft, xNorm, yNorm, type, scale, flight, withAudio) {
      if (typeof fx.launchFirework !== 'function') return;
      var anchor = isLeft ? anchors.left : anchors.right;
      fx.launchFirework({
        startX: anchor.x,
        startY: anchor.y,
        targetX: xNorm * width,
        targetY: yNorm * height,
        type: type,
        colorKey: type,
        scale: scale,
        flightTime: flight,
        theme: currentTheme
      });
      if (withAudio) {
        if (typeof audio.playFireworkLaunch === 'function') {
          audio.playFireworkLaunch(isLeft ? 'left' : 'right');
        }
        if (typeof audio.playFireworkBurst === 'function') {
          global.setTimeout(function () {
            audio.playFireworkBurst(Math.min(0.95, scale * 0.82), type);
          }, Math.round(flight * 1000));
        }
      }
    }

    function firePanoramaSalvo(width, height, cam, withAudio) {
      if (typeof fx.launchFirework !== 'function') return;
      var anchors = getAnchors(width, height, cam);
      var baseIdx = userFwIndex;
      userFwIndex += 4;
      var specs = [
        { isLeft: true, xNorm: 0.14 + Math.random() * 0.08, yNorm: 0.20 + Math.random() * 0.08, scale: 1.02, flight: 1.02, delay: 0 },
        { isLeft: false, xNorm: 0.78 + Math.random() * 0.08, yNorm: 0.19 + Math.random() * 0.08, scale: 1.02, flight: 1.05, delay: 220 },
        { isLeft: true, xNorm: 0.24 + Math.random() * 0.08, yNorm: 0.24 + Math.random() * 0.08, scale: 0.92, flight: 1.08, delay: 440 },
        { isLeft: false, xNorm: 0.68 + Math.random() * 0.08, yNorm: 0.24 + Math.random() * 0.08, scale: 0.92, flight: 1.10, delay: 660 }
      ];

      for (var i = 0; i < specs.length; i++) {
        (function (spec, fwType) {
          var fire = function () {
            if (isIdle || isReplaying) return;
            launchWingShell(anchors, width, height, spec.isLeft, spec.xNorm, spec.yNorm, fwType, spec.scale, spec.flight, withAudio);
          };
          if (spec.delay === 0) {
            fire();
          } else {
            global.setTimeout(fire, spec.delay);
          }
        })(specs[i], USER_FW_TYPES[(baseIdx + i) % USER_FW_TYPES.length]);
      }
    }

    function fireRandomAmbient(width, height, cam, withAudio) {
      if (typeof fx.launchFirework !== 'function') return;
      var anchors = getAnchors(width, height, cam);
      var isPano = cam.panoramaBlend >= 0.5;
      var mobile = isMobileViewport(width, height);

      if (!isPano) {
        var pastelTypes = ['peony', 'willow', 'strobe', 'chrysanthemum'];
        var fwType = pastelTypes[userFwIndex % pastelTypes.length];
        userFwIndex++;
        var isLeft = mobile ? (Math.random() < 0.5) : true;
        var targetX = mobile
          ? (isLeft ? (0.14 + Math.random() * 0.18) : (0.68 + Math.random() * 0.18)) * width
          : (0.12 + Math.random() * 0.24) * width;
        var targetY = (mobile ? 0.12 + Math.random() * 0.12 : 0.16 + Math.random() * 0.14) * height;
        var anchor = isLeft ? anchors.left : anchors.right;
        var flight = 0.96;

        fx.launchFirework({
          startX: anchor.x,
          startY: anchor.y,
          targetX: targetX,
          targetY: targetY,
          type: fwType,
          colorKey: fwType,
          scale: 0.80 + Math.random() * 0.12,
          flightTime: flight,
          theme: currentTheme
        });

        if (withAudio) {
          if (typeof audio.playFireworkLaunch === 'function') {
            audio.playFireworkLaunch(isLeft ? 'left' : 'right');
          }
          if (typeof audio.playFireworkBurst === 'function') {
            global.setTimeout(function () {
              audio.playFireworkBurst(0.68, fwType);
            }, Math.round(flight * 1000));
          }
        }
        return;
      }

      // Panorama: 3-4 staggered shells across both left and right wings
      var count = Math.random() < 0.5 ? 3 : 4;
      var startLeft = Math.random() < 0.5;
      var leftZones = [
        [0.12, 0.21],
        [0.24, 0.33]
      ];
      var rightZones = [
        [0.79, 0.88],
        [0.67, 0.76]
      ];
      var leftIdx = 0;
      var rightIdx = 0;
      var staggerStep = 200 + Math.round(Math.random() * 90);
      var baseTypeIdx = userFwIndex;
      userFwIndex += count;

      for (var s = 0; s < count; s++) {
        var sideLeft = (s % 2 === 0) ? startLeft : !startLeft;
        var zone = sideLeft
          ? leftZones[leftIdx++ % leftZones.length]
          : rightZones[rightIdx++ % rightZones.length];
        var xNorm = zone[0] + Math.random() * (zone[1] - zone[0]);
        var yNorm = 0.17 + Math.random() * 0.14;
        var shellType = USER_FW_TYPES[(baseTypeIdx + s) % USER_FW_TYPES.length];
        var shellScale = 0.88 + Math.random() * 0.18;
        var shellFlight = 0.98 + Math.random() * 0.14;
        var delayMs = s * staggerStep;

        (function (sLeft, txNorm, tyNorm, sType, sScale, sFlight, delay) {
          var launchOne = function () {
            if (isIdle || isReplaying) return;
            launchWingShell(anchors, width, height, sLeft, txNorm, tyNorm, sType, sScale, sFlight, withAudio);
          };
          if (delay === 0) {
            launchOne();
          } else {
            global.setTimeout(launchOne, delay);
          }
        })(sideLeft, xNorm, yNorm, shellType, shellScale, shellFlight, delayMs);
      }
    }

    function resizeViewport() {
      var vw = Math.max(1, global.innerWidth || 1280);
      var vh = Math.max(1, global.innerHeight || 720);
      var nativeDpr = Math.max(1, global.devicePixelRatio || 1);
      var maxDpr = quality.maxDpr || 2.0;
      w = vw;
      h = vh;
      dpr = Math.min(nativeDpr, maxDpr);

      if (canvas) {
        var pxW = Math.max(1, Math.round(w * dpr));
        var pxH = Math.max(1, Math.round(h * dpr));
        if (canvas.width !== pxW) canvas.width = pxW;
        if (canvas.height !== pxH) canvas.height = pxH;
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
      }

      if (typeof backdrop.resize === 'function') backdrop.resize(w, h, dpr, quality);
      if (typeof tree.resize === 'function') tree.resize(w, h, dpr, quality);
      if (typeof fx.resize === 'function') fx.resize(w, h, dpr, quality);
    }

    function setTheme(id, instant) {
      if (!CC.THEMES || !CC.THEMES[id]) return;
      targetThemeId = id;
      var targetBlend = id === 'strawberry' ? 1 : 0;
      if (ui) ui.setTheme(id);
      if (instant) {
        fromTheme = CC.THEMES[id];
        toTheme = CC.THEMES[id];
        currentTheme = CC.THEMES[id];
        themeMix = 1;
        fromThemeBlend = targetBlend;
        toThemeBlend = targetBlend;
        currentThemeBlend = targetBlend;
        renderNow();
      } else {
        fromTheme = currentTheme;
        toTheme = CC.THEMES[id];
        themeMix = 0;
        fromThemeBlend = currentThemeBlend;
        toThemeBlend = targetBlend;
      }
    }

    function setPanorama(bool, instant) {
      var enterPano = !!bool;
      panoramaMode = enterPano ? 'panorama' : 'closeup';
      if (ui) ui.setPanoramaState(enterPano);
      if (instant) {
        manualSkyTextMix = enterPano ? 1 : 0;
        lastCamera = camera.update(0, {
          width: w,
          height: h,
          storyTime: storyTime,
          panoramaMode: panoramaMode,
          instant: true
        });
        if (ui) {
          ui.updateBlessing(storyTime, isIdle, lastCamera.panoramaBlend);
        }
        renderNow();
      } else {
        if (enterPano && !isIdle && !isReplaying) {
          firePanoramaSalvo(w, h, lastCamera, true);
        }
        if (ui) {
          ui.updateBlessing(storyTime, isIdle, lastCamera.panoramaBlend);
        }
      }
    }

    function togglePanorama() {
      var currentlyPano = lastCamera.panoramaBlend >= 0.5 || panoramaMode === 'panorama';
      setPanorama(!currentlyPano, false);
    }

    function triggerFrostingEasterEgg(withAudio) {
      if (typeof fx.triggerSnowBurst === 'function') {
        fx.triggerSnowBurst();
      }
      if (typeof backdrop.triggerChimneyBurst === 'function') {
        backdrop.triggerChimneyBurst(0.85);
      }
      if (withAudio && audio && typeof audio.playChime === 'function' && (!audio.isMuted || !audio.isMuted())) {
        audio.playChime(0.42);
      }
    }

    function startExperience() {
      if (!isIdle) return;
      isIdle = false;
      storyTime = 0;
      lastAudioTime = 0;
      audioLoopedToAmbient = false;
      panoramaMode = 'auto';
      manualSkyTextMix = 0;
      firedWaves = Object.create(null);
      burstedWaves = Object.create(null);
      nextAmbientElapsed = 0;
      nextFrostingEasterEgg = 6.0 + Math.random() * 5.0;

      if (ui) {
        ui.setIdle(false);
        ui.setPanoramaState(false);
        ui.updateTitle(0, false);
        ui.updateBlessing(0, true, 0);
      }

      if (typeof camera.requestMotionPermission === 'function') {
        camera.requestMotionPermission();
      }
      if (typeof audio.setClockOffset === 'function') {
        audio.setClockOffset(0);
      }
      if (typeof audio.unlock === 'function') {
        audio.unlock();
      } else if (typeof audio.play === 'function') {
        audio.play();
      }
      if (typeof audio.playChime === 'function') {
        audio.playChime();
      }
    }

    function seekTo(t) {
      var targetT = Math.max(0, Number(t) || 0);
      isIdle = false;
      storyTime = targetT;
      lastAudioTime = targetT;
      audioLoopedToAmbient = false;
      panoramaMode = 'auto';
      manualSkyTextMix = 0;
      nextAmbientElapsed = 0;
      nextFrostingEasterEgg = 6.0 + Math.random() * 5.0;

      if (ui) {
        ui.setIdle(false);
        ui.setPanoramaState(targetT >= (TL.ACT4_END || 18.98));
        ui.updateTitle(targetT, false);
      }

      if (typeof audio.setClockOffset === 'function') {
        audio.setClockOffset(targetT);
      }
      lastAudioTime = typeof audio.getCurrentTime === 'function' ? audio.getCurrentTime() : targetT;

      if (typeof fx.reset === 'function') {
        fx.reset();
      }

      firedWaves = Object.create(null);
      burstedWaves = Object.create(null);

      lastCamera = camera.update(0, {
        width: w,
        height: h,
        storyTime: storyTime,
        panoramaMode: panoramaMode,
        instant: true
      });

      var waves = CC.FW_WAVES || [];
      var activeWaves = [];
      var minLaunch = Infinity;
      for (var i = 0; i < waves.length; i++) {
        var wave = waves[i];
        if (wave.burstTime + 2.8 < targetT) {
          firedWaves[wave.id] = true;
          burstedWaves[wave.id] = true;
        } else if (wave.launchTime <= targetT && targetT <= wave.burstTime + 2.8) {
          activeWaves.push(wave);
          if (wave.launchTime < minLaunch) {
            minLaunch = wave.launchTime;
          }
        }
      }

      if (activeWaves.length > 0 && typeof fx.update === 'function') {
        var simTime = targetT <= 7.2
          ? Math.min(minLaunch, Math.max(0, targetT - 2.4))
          : minLaunch;
        var step = 1 / 30;
        var localFired = Object.create(null);
        while (simTime <= targetT + 0.0001) {
          var simCam = camera.update(0, {
            width: w,
            height: h,
            storyTime: simTime,
            panoramaMode: 'auto',
            instant: true
          });
          for (var a = 0; a < activeWaves.length; a++) {
            var aw = activeWaves[a];
            if (!localFired[aw.id] && simTime >= aw.launchTime) {
              localFired[aw.id] = true;
              firedWaves[aw.id] = true;
              if (simTime >= aw.burstTime) {
                burstedWaves[aw.id] = true;
              }
              fireWave(aw, w, h, simCam, false);
            }
            if (simTime >= aw.burstTime) {
              burstedWaves[aw.id] = true;
            }
          }
          var simDt = Math.min(step, Math.max(0.001, targetT - simTime));
          var simBundle = buildRenderParams(simCam, w, h, simDt, simTime, null, dpr);
          simBundle.fxParams.t = Math.max(elapsedTime, simTime);
          fx.update(simDt, simBundle.fxParams);
          if (simTime >= targetT) break;
          simTime = Math.min(targetT, simTime + step);
        }
      } else if (targetT > 0.05 && targetT <= 7.2 && typeof fx.update === 'function') {
        var trailTime = Math.max(0, targetT - 2.8);
        var trailStep = 1 / 30;
        while (trailTime <= targetT + 0.0001) {
          var trailCam = camera.update(0, {
            width: w,
            height: h,
            storyTime: trailTime,
            panoramaMode: 'auto',
            instant: true
          });
          var trailDt = Math.min(trailStep, Math.max(0.001, targetT - trailTime));
          var trailBundle = buildRenderParams(trailCam, w, h, trailDt, trailTime, null, dpr);
          trailBundle.fxParams.t = Math.max(elapsedTime, trailTime);
          fx.update(trailDt, trailBundle.fxParams);
          if (trailTime >= targetT) break;
          trailTime = Math.min(targetT, trailTime + trailStep);
        }
      } else if (targetT > 0.05 && typeof fx.fastForwardFx === 'function') {
        var ffDur = Math.min(targetT, 1.4);
        var ffBundle = buildRenderParams(lastCamera, w, h, 1 / 30, targetT, null, dpr);
        ffBundle.fxParams.t = Math.max(elapsedTime, targetT);
        fx.fastForwardFx(ffDur, ffBundle.fxParams);
      }

      if (ui) {
        ui.updateBlessing(storyTime, false, lastCamera.panoramaBlend);
      }

      renderNow();
    }

    function replayExperience() {
      if (isReplaying) return;
      isReplaying = true;
      var fadeDuration = 420;
      var startMs = global.performance && global.performance.now ? global.performance.now() : Date.now();

      function fadeInStep(now) {
        var t = Math.min(1, (now - startMs) / fadeDuration);
        if (ui) ui.setReplayVeil(M.easeInOutQuad(t));
        if (t < 1) {
          global.requestAnimationFrame(fadeInStep);
          return;
        }

        isIdle = false;
        storyTime = 0;
        lastAudioTime = 0;
        audioLoopedToAmbient = false;
        panoramaMode = 'auto';
        manualSkyTextMix = 0;
        firedWaves = Object.create(null);
        burstedWaves = Object.create(null);
        nextAmbientElapsed = 0;
        nextFrostingEasterEgg = 6.0 + Math.random() * 5.0;

        if (typeof fx.reset === 'function') fx.reset();
        if (typeof audio.restart === 'function') {
          audio.restart();
        } else {
          if (typeof audio.setClockOffset === 'function') audio.setClockOffset(0);
          if (typeof audio.play === 'function') audio.play();
        }

        lastCamera = camera.update(0, {
          width: w,
          height: h,
          storyTime: 0,
          panoramaMode: 'auto',
          instant: true
        });

        if (ui) {
          ui.setIdle(false);
          ui.setPanoramaState(false);
          ui.updateTitle(0, false);
          ui.updateBlessing(0, true, 0);
        }

        var outStartMs = global.performance && global.performance.now ? global.performance.now() : Date.now();
        function fadeOutStep(outNow) {
          var ot = Math.min(1, (outNow - outStartMs) / fadeDuration);
          if (ui) ui.setReplayVeil(1 - M.easeInOutQuad(ot));
          if (ot < 1) {
            global.requestAnimationFrame(fadeOutStep);
          } else {
            if (ui) ui.setReplayVeil(0);
            isReplaying = false;
          }
        }
        global.requestAnimationFrame(fadeOutStep);
      }

      global.requestAnimationFrame(fadeInStep);
    }

    function stepSimulation(dt) {
      elapsedTime += dt;

      if (themeMix < 1) {
        themeMix = Math.min(1, themeMix + dt / 0.75);
        var easedThemeMix = M.easeInOutCubic(themeMix);
        currentTheme = CC.lerpTheme(fromTheme, toTheme, easedThemeMix);
        currentThemeBlend = M.lerp(fromThemeBlend, toThemeBlend, easedThemeMix);
      }

      if (!isIdle && !isReplaying) {
        var audioPlaying = typeof audio.isPlaying === 'function' ? audio.isPlaying() : false;
        if (audioPlaying && typeof audio.getCurrentTime === 'function' && !audioLoopedToAmbient) {
          var aTime = audio.getCurrentTime();
          if (typeof aTime === 'number' && !isNaN(aTime)) {
            if (storyTime > 29 && aTime < lastAudioTime - 5) {
              audioLoopedToAmbient = true;
              storyTime += dt;
            } else if (Math.abs(aTime - storyTime) < 1.25) {
              storyTime = aTime;
              lastAudioTime = aTime;
            } else {
              lastAudioTime = aTime;
              storyTime += dt;
            }
          } else {
            storyTime += dt;
          }
        } else {
          storyTime += dt;
        }
      }

      if (panoramaMode === 'panorama') {
        manualSkyTextMix = Math.min(1, manualSkyTextMix + dt / 0.95);
      } else if (panoramaMode === 'closeup') {
        manualSkyTextMix = Math.max(0, manualSkyTextMix - dt / 0.55);
      } else {
        manualSkyTextMix = 0;
      }

      lastCamera = camera.update(dt, {
        width: w,
        height: h,
        storyTime: storyTime,
        panoramaMode: panoramaMode
      });

      var beatEnergy = typeof audio.getEnergy === 'function'
        ? audio.getEnergy()
        : (typeof audio.getBeatEnergy === 'function' ? audio.getBeatEnergy() : null);
      lastBeatEnergy = beatEnergy;

      if (ui) {
        if (panoramaMode === 'auto') {
          ui.setPanoramaState(storyTime >= (TL.ACT4_END || 18.98));
        }
        ui.updateTitle(storyTime, isIdle);
        ui.updateBlessing(storyTime, isIdle, lastCamera.panoramaBlend);

        if (beatEnergy && Array.isArray(beatEnergy.bars)) {
          ui.updateEQ(beatEnergy.bars);
        }
      }

      if (!isIdle && !isReplaying) {
        var waves = CC.FW_WAVES || [];
        for (var i = 0; i < waves.length; i++) {
          var wave = waves[i];
          if (!firedWaves[wave.id] && storyTime >= wave.launchTime && storyTime <= wave.burstTime + 1.0) {
            if (!(panoramaMode === 'closeup' && wave.act === 5)) {
              firedWaves[wave.id] = true;
              fireWave(wave, w, h, lastCamera, true);
            }
          }
          if (firedWaves[wave.id] && !burstedWaves[wave.id] && storyTime >= wave.burstTime && storyTime <= wave.burstTime + 0.6) {
            burstedWaves[wave.id] = true;
            if (typeof audio.playFireworkBurst === 'function' && Array.isArray(wave.shells)) {
              for (var s = 0; s < wave.shells.length; s++) {
                audio.playFireworkBurst(wave.shells[s].scale || 0.95, wave.shells[s].type || 'peony');
              }
            }
          }
        }

        if (storyTime >= 7.5) {
          var inScriptedSalvo = panoramaMode !== 'closeup' && storyTime >= 20.55 && storyTime <= 27.5;
          var isPanoView = lastCamera.panoramaBlend >= 0.5;
          if (nextAmbientElapsed <= 0) {
            nextAmbientElapsed = elapsedTime + (isPanoView ? (1.2 + Math.random() * 1.0) : (1.6 + Math.random() * 2.2));
          } else if (inScriptedSalvo) {
            nextAmbientElapsed = Math.max(nextAmbientElapsed, elapsedTime + 1.2 + Math.random() * 1.4);
          } else if (elapsedTime >= nextAmbientElapsed) {
            nextAmbientElapsed = elapsedTime + (isPanoView ? (1.5 + Math.random() * 1.3) : (4.2 + Math.random() * 2.8));
            fireRandomAmbient(w, h, lastCamera, true);
          }
        } else {
          nextAmbientElapsed = 0;
        }

        if (storyTime >= 7.8) {
          nextFrostingEasterEgg -= dt;
          if (nextFrostingEasterEgg <= 0) {
            triggerFrostingEasterEgg(true);
            nextFrostingEasterEgg = 9.0 + Math.random() * 6.5;
          }
        }
      }

      var bundle = buildRenderParams(lastCamera, w, h, dt, storyTime, beatEnergy, dpr);
      if (typeof fx.update === 'function') {
        fx.update(dt, bundle.fxParams);
      }

      return bundle;
    }

    function renderNow() {
      lastCamera = camera.update(0, {
        width: w,
        height: h,
        storyTime: storyTime,
        panoramaMode: panoramaMode,
        instant: true
      });
      renderScene(ctx, w, h, dpr, lastCamera, 0);
    }

    function frameLoop(nowMs) {
      if (!lastFrameMs) lastFrameMs = nowMs;
      var dt = M.clamp((nowMs - lastFrameMs) / 1000, 0, 0.05);
      lastFrameMs = nowMs;

      stepSimulation(dt);
      renderScene(ctx, w, h, dpr, lastCamera, dt);

      global.requestAnimationFrame(frameLoop);
    }

    ui = new CC.UIController({
      onStart: startExperience,
      onThemeChange: function (id) {
        setTheme(id, false);
      },
      onToggleMusic: function () {
        if (typeof audio.toggleMute === 'function') {
          audio.toggleMute();
        } else if (typeof audio.setMuted === 'function' && typeof audio.isMuted === 'function') {
          audio.setMuted(!audio.isMuted());
        }
        if (ui && typeof audio.isMuted === 'function') {
          ui.setMusicState(audio.isMuted());
        }
      },
      onTogglePanorama: togglePanorama,
      onReplay: replayExperience,
      onGlowChange: function (val) {
        glowIntensity = M.clamp(val, 0.2, 2.0);
      },
      onSnowChange: function (val) {
        snowAmount = M.clamp(val, 0.1, 2.0);
        if (typeof fx.setSnowAmount === 'function') {
          fx.setSnowAmount(snowAmount);
        }
      },
      onQualityChange: function (qId) {
        if (!CC.QUALITY || !CC.QUALITY[qId]) return;
        qualityId = qId;
        quality = CC.QUALITY[qId];
        resizeViewport();
      },
      onCopyChange: function (copy) {
        if (typeof fx.setSkyText === 'function') {
          fx.setSkyText(copy.skyText);
        }
      },
      onSeek: seekTo
    });

    ui.setQualityState(qualityId);
    ui.setSliderValues(glowIntensity, snowAmount);
    ui.setIdle(true);
    if (typeof fx.setSnowAmount === 'function') {
      fx.setSnowAmount(snowAmount);
    }
    if (typeof fx.setSkyText === 'function') {
      fx.setSkyText(ui.getCopy().skyText);
    }

    if (canvas) {
      canvas.addEventListener('click', function (e) {
        if (isIdle) {
          startExperience();
          return;
        }
        if (isReplaying) return;
        if (document.body && document.body.classList.contains('is-popover-open')) return;

        var rect = canvas.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;
        if (y >= 0.84 * h) return;

        var targetY = Math.min(y, 0.74 * h);
        var anchors = getAnchors(w, h, lastCamera);
        var isLeft = x < w * 0.5;
        var anchor = isLeft ? anchors.left : anchors.right;
        var type = USER_FW_TYPES[userFwIndex % USER_FW_TYPES.length];
        userFwIndex++;
        var flight = 0.92;

        if (typeof fx.launchFirework === 'function') {
          fx.launchFirework({
            startX: anchor.x,
            startY: anchor.y,
            targetX: x,
            targetY: targetY,
            type: type,
            colorKey: type,
            scale: 1.0,
            flightTime: flight,
            theme: currentTheme
          });
        }

        if (typeof audio.playFireworkLaunch === 'function') {
          audio.playFireworkLaunch(isLeft ? 'left' : 'right');
        }
        if (typeof audio.playFireworkBurst === 'function') {
          global.setTimeout(function () {
            audio.playFireworkBurst(0.85, type);
          }, Math.round(flight * 1000));
        }
      });
    }

    global.addEventListener('resize', resizeViewport, { passive: true });
    resizeViewport();
    renderNow();
    global.requestAnimationFrame(frameLoop);

    global.__CHRISTMAS_STORY__ = {
      seekTo: seekTo,
      setTheme: setTheme,
      setPanorama: setPanorama,
      setParallax: function (px, py) {
        if (typeof camera.setParallaxOverride === 'function') {
          camera.setParallaxOverride(px, py);
        }
        renderNow();
      },
      triggerFrostingEasterEgg: function () {
        triggerFrostingEasterEgg(false);
      },
      triggerSnowBurst: function () {
        triggerFrostingEasterEgg(false);
      },
      openSettings: function () {
        if (ui) ui.openSettings();
      },
      closeSettings: function () {
        if (ui) ui.closeSettings();
      },
      getCamera3DState: function () {
        return {
          storyTime: storyTime,
          panoramaBlend: lastCamera.panoramaBlend,
          cam3d: lastCamera.cam3d,
          storyYaw: lastCamera.storyYaw || 0,
          storyPitch: lastCamera.storyPitch || 0,
          treeCenterX: lastCamera.treeCenterX,
          treeBaseY: lastCamera.treeBaseY,
          treeHeight: lastCamera.treeHeight,
          fgShiftX: lastCamera.fgShiftX || 0,
          fgShiftY: lastCamera.fgShiftY || 0
        };
      },
      getTreeGrowthState: function () {
        var buildProgress = M.invLerp(TL.TREE_BUILD_START || 1.85, TL.TREE_BUILD_END || 6.65, storyTime);
        var scales = (CC.TreeRenderer && typeof CC.TreeRenderer.computeGrowthScales === 'function')
          ? CC.TreeRenderer.computeGrowthScales(buildProgress)
          : { scaleX: 1, scaleY: 1, alpha: 1, growU: buildProgress };
        var stats = (tree && typeof tree.getParticleStats === 'function')
          ? tree.getParticleStats()
          : null;
        var out = {
          storyTime: storyTime,
          dpr: dpr,
          buildProgress: buildProgress
        };
        if (stats && typeof stats === 'object') {
          out.particleMode = stats.mode;
          out.webglActive = stats.webglActive;
          out.totalParticles = stats.totalParticles;
          out.pass1Count = stats.pass1Count;
          out.pass2Count = stats.pass2Count;
        }
        if (scales && typeof scales === 'object') {
          var keys = Object.keys(scales);
          for (var i = 0; i < keys.length; i++) {
            out[keys[i]] = scales[keys[i]];
          }
        }
        return out;
      },
      getCottageLayoutMetrics: function () {
        var bundle = buildRenderParams(lastCamera, w, h, 0, storyTime, lastBeatEnergy, dpr);
        var bp = bundle.backdropParams;
        var fgShiftX = typeof lastCamera.fgShiftX === 'number' ? lastCamera.fgShiftX : 0;
        var fgShiftY = typeof lastCamera.fgShiftY === 'number' ? lastCamera.fgShiftY : 0;
        var weldedTreeX = lastCamera.treeCenterX + fgShiftX;
        var weldedTreeY = lastCamera.treeBaseY + fgShiftY;
        var cottages = typeof backdrop.getCottageLayouts === 'function'
          ? backdrop.getCottageLayouts(w, h, bp)
          : (typeof backdrop.getCottageAnchors === 'function'
            ? backdrop.getCottageAnchors(w, h, bp)
            : []);
        return {
          tree: {
            x: weldedTreeX,
            y: weldedTreeY,
            h: lastCamera.treeHeight
          },
          cottages: cottages
        };
      },
      getMetrics: function () {
        var fgShiftX = typeof lastCamera.fgShiftX === 'number' ? lastCamera.fgShiftX : 0;
        var fgShiftY = typeof lastCamera.fgShiftY === 'number' ? lastCamera.fgShiftY : 0;
        var weldedX = lastCamera.treeCenterX + fgShiftX;
        var weldedY = lastCamera.treeBaseY + fgShiftY;
        var treeParams = {
          w: w,
          h: h,
          dpr: dpr,
          treeCenterX: weldedX,
          treeBaseY: weldedY,
          treeHeight: lastCamera.treeHeight,
          parallaxX: lastCamera.parallaxX,
          parallaxY: lastCamera.parallaxY,
          fgShiftX: fgShiftX,
          fgShiftY: fgShiftY,
          storyYaw: lastCamera.storyYaw || 0,
          storyPitch: lastCamera.storyPitch || 0,
          cam3d: lastCamera.cam3d,
          project3D: lastCamera.project3D,
          isMobile: isMobileViewport(w, h)
        };
        var treeBounds = typeof tree.getBounds === 'function'
          ? tree.getBounds(w, h, treeParams)
          : {
              centerX: weldedX,
              baseY: weldedY,
              height: lastCamera.treeHeight,
              width: lastCamera.treeHeight * 0.56,
              x: weldedX - lastCamera.treeHeight * 0.28,
              y: weldedY - lastCamera.treeHeight,
              topY: weldedY - lastCamera.treeHeight
            };
        var blessingEl = typeof document !== 'undefined' ? document.getElementById('blessing-card') : null;
        var blessingVisible = false;
        if (blessingEl && typeof global.getComputedStyle === 'function') {
          var blessingCs = global.getComputedStyle(blessingEl);
          blessingVisible = blessingEl.classList.contains('is-visible') &&
            parseFloat(blessingCs.opacity || '0') > 0.05 &&
            blessingCs.visibility !== 'hidden' &&
            blessingCs.display !== 'none';
        }
        return {
          w: w,
          h: h,
          dpr: dpr,
          isIdle: isIdle,
          storyTime: storyTime,
          act: computeAct(storyTime),
          themeId: targetThemeId,
          glowIntensity: glowIntensity,
          snowAmount: snowAmount,
          qualityKey: qualityId,
          panoramaMode: panoramaMode,
          panoramaBlend: lastCamera.panoramaBlend,
          blessingVisible: blessingVisible,
          fgShiftX: fgShiftX,
          fgShiftY: fgShiftY,
          groundAnchor: {
            x: weldedX,
            y: weldedY
          },
          treeBaseAnchor: {
            x: lastTreeBaseAnchor.x,
            y: lastTreeBaseAnchor.y
          },
          treeYaw: lastCamera.storyYaw || 0,
          camZoom: lastCamera.zoom,
          airplaneState: typeof fx.getAirplaneState === 'function' ? fx.getAirplaneState() : null,
          debug: !!CC.DEBUG,
          counts: typeof fx.getActiveCounts === 'function' ? fx.getActiveCounts() : { snowflakes: 0, fwParticles: 0, shells: 0, skyTextPoints: 0 },
          treeBounds: treeBounds,
          treeImagesReady: typeof tree.areImagesReady === 'function' ? tree.areImagesReady() : false,
          isFallbackAudio: typeof audio.isFallback === 'function' ? audio.isFallback() : true,
          audioDuration: typeof audio.getDuration === 'function' ? audio.getDuration() : 150.3,
          audioLoop: typeof audio.isLooping === 'function' ? audio.isLooping() : true,
          audioPaused: typeof audio.isPaused === 'function' ? audio.isPaused() : true,
          audioVolume: typeof audio.getVolume === 'function' ? audio.getVolume() : 0,
          nativeAudioInDom: typeof audio.isNativeAudioInDom === 'function' ? audio.isNativeAudioInDom() : false
        };
      },
      renderNow: renderNow
    };
  }

  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
