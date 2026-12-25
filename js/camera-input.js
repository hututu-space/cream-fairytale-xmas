(function (global) {
  'use strict';

  var CC = global.CreamChristmas = global.CreamChristmas || {};
  var M = CC.math;

  var WORLD_TREE_H = 420;
  var FOV = 820;

  function easeInOutSine(t) {
    if (M && typeof M.easeInOutSine === 'function') {
      return M.easeInOutSine(t);
    }
    var u = M.clamp(t, 0, 1);
    return -(Math.cos(Math.PI * u) - 1) / 2;
  }

  function easeOutCubic(t) {
    if (M && typeof M.easeOutCubic === 'function') {
      return M.easeOutCubic(t);
    }
    var u = M.clamp(t, 0, 1);
    var inv = 1 - u;
    return 1 - inv * inv * inv;
  }

  function easeInOutCubic(t) {
    if (M && typeof M.easeInOutCubic === 'function') {
      return M.easeInOutCubic(t);
    }
    var u = M.clamp(t, 0, 1);
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  }

  function easeInOutQuart(t) {
    var u = M.clamp(t, 0, 1);
    return u < 0.5
      ? 8 * u * u * u * u
      : 1 - Math.pow(-2 * u + 2, 4) / 2;
  }

  /**
   * Computes the 5-Act cinematic 3D diorama camera choreography:
   * - Act 0 (t <= 0): wide high-angle 3D overlook (0.78x hero)
   * - Act 1 (0.00 -> 1.85): sweeping 3D forward dolly-in & descending crane swoop
   * - Act 2 (1.85 -> 6.96): continuous 3D orbiting crane-up + gentle dolly-back
   * - Act 3 (6.96 -> 9.60): smooth 3D pull-back & level settle
   * - Act 4 (9.60 -> 11.10 -> 18.98): silky camera truck to Close-Up anti-collision framing
   */
  function computeCinematicState(w, h, storyTime) {
    var TL = CC.TIMELINE || {};
    var act1End = typeof TL.ACT1_END === 'number' ? TL.ACT1_END : 1.85;
    var act2End = typeof TL.ACT2_END === 'number' ? TL.ACT2_END : 6.96;
    var act3Settled = 9.60;
    var act4Settled = 11.10;

    var closeState = getCloseupFraming(w, h);
    var isMobile = w <= 640;
    var heroX = 0.50 * w;
    var heroY = isMobile ? 0.54 * h : 0.77 * h;
    var heroH = isMobile ? Math.min(0.38 * h, 325) : closeState.treeHeight;

    if (storyTime <= 0.001) {
      return {
        treeCenterX: heroX,
        treeBaseY: heroY - 0.04 * h,
        treeHeight: heroH * 0.78,
        storyYaw: -0.14,
        storyPitch: 0.06
      };
    }

    if (storyTime < act1End) {
      var u1 = M.invLerp(0, act1End, storyTime);
      var e1 = easeInOutSine(u1);
      return {
        treeCenterX: heroX,
        treeBaseY: M.lerp(heroY - 0.04 * h, heroY + 0.07 * h, e1),
        treeHeight: M.lerp(heroH * 0.78, heroH * 1.32, e1),
        storyYaw: M.lerp(-0.14, 0.24, e1),
        storyPitch: M.lerp(0.06, -0.07, e1)
      };
    }

    if (storyTime < act2End) {
      var u2 = M.invLerp(act1End, act2End, storyTime);
      var e2 = easeInOutCubic(u2);
      var splitU = 0.58;
      var storyYaw;
      var storyPitch;
      if (u2 <= splitU) {
        var k1 = easeInOutSine(u2 / splitU);
        storyYaw = M.lerp(0.24, -0.18, k1);
        storyPitch = M.lerp(-0.07, 0.02, k1);
      } else {
        var k2 = easeInOutSine((u2 - splitU) / (1 - splitU));
        storyYaw = M.lerp(-0.18, 0.0, k2);
        storyPitch = M.lerp(0.02, 0.0, k2);
      }
      return {
        treeCenterX: heroX,
        treeBaseY: M.lerp(heroY + 0.07 * h, heroY, e2),
        treeHeight: M.lerp(heroH * 1.32, heroH * 1.04, e2),
        storyYaw: storyYaw,
        storyPitch: storyPitch
      };
    }

    if (storyTime < act3Settled) {
      var u3 = M.invLerp(act2End, act3Settled, storyTime);
      var e3 = easeOutCubic(u3);
      return {
        treeCenterX: heroX,
        treeBaseY: heroY,
        treeHeight: M.lerp(heroH * 1.04, heroH * 1.00, e3),
        storyYaw: 0,
        storyPitch: 0
      };
    }

    if (storyTime < act4Settled) {
      var u4 = easeInOutCubic(M.invLerp(act3Settled, act4Settled, storyTime));
      return {
        treeCenterX: M.lerp(heroX, closeState.treeCenterX, u4),
        treeBaseY: M.lerp(heroY, closeState.treeBaseY, u4),
        treeHeight: M.lerp(heroH, closeState.treeHeight, u4),
        storyYaw: 0,
        storyPitch: 0
      };
    }

    return {
      treeCenterX: closeState.treeCenterX,
      treeBaseY: closeState.treeBaseY,
      treeHeight: closeState.treeHeight,
      storyYaw: 0,
      storyPitch: 0
    };
  }

  function getScreenAngle() {
    if (global.screen && global.screen.orientation && typeof global.screen.orientation.angle === 'number') {
      return ((global.screen.orientation.angle % 360) + 360) % 360;
    }
    if (typeof global.orientation === 'number') {
      return ((global.orientation % 360) + 360) % 360;
    }
    return 0;
  }

  function wrapAngleDelta(current, base) {
    var diff = current - base;
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    return diff;
  }

  function getCloseupFraming(w, h) {
    if (w >= 1100) {
      return {
        treeCenterX: 0.34 * w,
        treeBaseY: 0.77 * h,
        treeHeight: Math.min(0.56 * h, 490)
      };
    }
    if (w >= 641) {
      return {
        treeCenterX: 0.32 * w,
        treeBaseY: 0.76 * h,
        treeHeight: Math.min(0.54 * h, 415)
      };
    }
    return {
      treeCenterX: 0.50 * w,
      treeBaseY: 0.455 * h,
      treeHeight: Math.min(0.315 * h, 270)
    };
  }

  function getPanoramaFraming(w, h) {
    if (w > 640) {
      return {
        treeCenterX: 0.50 * w,
        treeBaseY: 0.75 * h,
        treeHeight: Math.min(0.415 * h, 370)
      };
    }
    return {
      treeCenterX: 0.50 * w,
      treeBaseY: 0.635 * h,
      treeHeight: Math.min(0.305 * h, 265)
    };
  }

  function CameraRig() {
    this._targetMouseX = 0;
    this._targetMouseY = 0;
    this._targetGyroX = 0;
    this._targetGyroY = 0;
    this._parallaxX = 0;
    this._parallaxY = 0;
    this._overrideParallax = null;

    this._baseBeta = null;
    this._baseGamma = null;
    this._hasGyroReading = false;
    this._gyroBound = false;

    this._linearBlend = 0;
    this._blendVel = 0;
    this._lastMode = 'auto';
    this._transitioningFromManual = false;

    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerLeave = this._handlePointerLeave.bind(this);
    this._onDeviceOrientation = this._handleDeviceOrientation.bind(this);

    this._bindPointerParallax();
    this._bindPassiveOrientationIfAvailable();
  }

  CameraRig.prototype._bindPointerParallax = function () {
    if (typeof global.addEventListener !== 'function') return;
    global.addEventListener('pointermove', this._onPointerMove, { passive: true });
    global.addEventListener('blur', this._onPointerLeave, { passive: true });
    if (typeof document !== 'undefined') {
      document.addEventListener('mouseleave', this._onPointerLeave, { passive: true });
    }
  };

  CameraRig.prototype._bindPassiveOrientationIfAvailable = function () {
    var DOE = global.DeviceOrientationEvent;
    if (!DOE || typeof DOE.requestPermission === 'function') {
      return;
    }
    this._attachGyroListener();
  };

  CameraRig.prototype._attachGyroListener = function () {
    if (this._gyroBound || typeof global.addEventListener !== 'function') return;
    this._gyroBound = true;
    global.addEventListener('deviceorientation', this._onDeviceOrientation, { passive: true });
  };

  CameraRig.prototype._handlePointerMove = function (e) {
    if (!e || e.pointerType === 'touch') return;
    var w = Math.max(1, global.innerWidth || 1280);
    var h = Math.max(1, global.innerHeight || 720);
    this._targetMouseX = M.clamp((e.clientX / w - 0.5) * 2, -1, 1);
    this._targetMouseY = M.clamp((e.clientY / h - 0.5) * 2, -1, 1);
  };

  CameraRig.prototype._handlePointerLeave = function () {
    this._targetMouseX = 0;
    this._targetMouseY = 0;
  };

  CameraRig.prototype._handleDeviceOrientation = function (e) {
    if (!e || typeof e.beta !== 'number' || typeof e.gamma !== 'number' ||
        isNaN(e.beta) || isNaN(e.gamma)) {
      return;
    }

    if (this._baseBeta === null || this._baseGamma === null) {
      this._baseBeta = e.beta;
      this._baseGamma = e.gamma;
      this._hasGyroReading = true;
      return;
    }

    this._hasGyroReading = true;
    var dBeta = wrapAngleDelta(e.beta, this._baseBeta);
    var dGamma = wrapAngleDelta(e.gamma, this._baseGamma);
    var angle = getScreenAngle();
    var rx = 0;
    var ry = 0;

    if (angle === 90) {
      rx = dBeta;
      ry = -dGamma;
    } else if (angle === 180) {
      rx = -dGamma;
      ry = -dBeta;
    } else if (angle === 270) {
      rx = -dBeta;
      ry = dGamma;
    } else {
      rx = dGamma;
      ry = dBeta;
    }

    var sensitivityDeg = 22;
    var rawX = rx / sensitivityDeg;
    var rawY = ry / sensitivityDeg;
    this._targetGyroX = Math.tanh(rawX * 1.15);
    this._targetGyroY = Math.tanh(rawY * 1.15);
  };

  CameraRig.prototype.requestMotionPermission = function () {
    var self = this;
    var DOE = global.DeviceOrientationEvent;
    if (!DOE) {
      return Promise.resolve(false);
    }
    if (typeof DOE.requestPermission === 'function') {
      try {
        return Promise.resolve(DOE.requestPermission()).then(function (state) {
          if (state === 'granted') {
            self.recalibrate();
            self._attachGyroListener();
            return true;
          }
          return false;
        }).catch(function () {
          return false;
        });
      } catch (_err) {
        return Promise.resolve(false);
      }
    }
    this.recalibrate();
    this._attachGyroListener();
    return Promise.resolve(true);
  };

  CameraRig.prototype.recalibrate = function () {
    this._baseBeta = null;
    this._baseGamma = null;
    this._targetGyroX = 0;
    this._targetGyroY = 0;
  };

  CameraRig.prototype.setParallaxOverride = function (px, py) {
    if (px == null) {
      this._overrideParallax = null;
      return;
    }
    var cx = M.clamp(Number(px) || 0, -1, 1);
    var cy = M.clamp(py == null ? 0 : (Number(py) || 0), -1, 1);
    this._overrideParallax = { x: cx, y: cy };
    this._parallaxX = cx;
    this._parallaxY = cy;
  };

  CameraRig.prototype.update = function (dt, params) {
    var p = params || {};
    var w = Math.max(1, p.width || global.innerWidth || 1280);
    var h = Math.max(1, p.height || global.innerHeight || 720);
    var storyTime = typeof p.storyTime === 'number' ? p.storyTime : 0;
    var safeDt = M.clamp(typeof dt === 'number' && !isNaN(dt) ? dt : 0, 0, 0.1);

    if (this._overrideParallax !== null) {
      this._parallaxX = this._overrideParallax.x;
      this._parallaxY = this._overrideParallax.y;
    } else {
      // Smooth low-pass parallax filter (alpha = 0.065 at 60fps)
      var alpha = safeDt > 0 ? 1 - Math.pow(1 - 0.065, safeDt * 60) : 0;
      var targetX = this._hasGyroReading ? this._targetGyroX : this._targetMouseX;
      var targetY = this._hasGyroReading ? this._targetGyroY : this._targetMouseY;

      if (p.instant && safeDt === 0) {
        this._parallaxX = M.clamp(targetX, -1, 1);
        this._parallaxY = M.clamp(targetY, -1, 1);
      } else {
        this._parallaxX = M.clamp(M.lerp(this._parallaxX, targetX, alpha), -1, 1);
        this._parallaxY = M.clamp(M.lerp(this._parallaxY, targetY, alpha), -1, 1);
      }
    }

    var isMobile = w <= 640;
    var fgShiftX = M.clamp(this._parallaxX * (isMobile ? 16 : 22), -w * 0.05, w * 0.05);
    var fgShiftY = M.clamp(this._parallaxY * (isMobile ? 8 : 11), -h * 0.028, h * 0.028);

    // Determine framing mode ('auto' | 'panorama' | 'closeup')
    var mode = p.panoramaMode || (p.manualPanorama === true ? 'panorama' : (p.manualPanorama === false ? 'closeup' : 'auto'));
    if (mode !== this._lastMode && mode === 'auto') {
      this._transitioningFromManual = true;
    }
    this._lastMode = mode;

    var TL = CC.TIMELINE || {};
    var timelineStart = typeof TL.ACT4_END === 'number' ? TL.ACT4_END : 18.98;
    var timelineEnd = typeof TL.PANORAMA_SETTLE === 'number' ? TL.PANORAMA_SETTLE : 20.55;
    if (timelineEnd <= timelineStart) {
      timelineEnd = timelineStart + 1.57;
    }
    var timelineLinear = M.invLerp(timelineStart, timelineEnd, storyTime);
    var timelineEased = easeInOutQuart(timelineLinear);
    var targetLinear = mode === 'panorama' ? 1 : (mode === 'closeup' ? 0 : timelineEased);

    if (p.instant) {
      this._linearBlend = targetLinear;
      this._blendVel = 0;
      this._transitioningFromManual = false;
    } else if (mode === 'auto' && !this._transitioningFromManual) {
      this._linearBlend = timelineEased;
      this._blendVel = 0;
    } else {
      // Critically-damped 2nd-order spring (stiffness=22, damping=9.4)
      var stiffness = 22;
      var damping = 9.4;
      var remaining = safeDt;
      while (remaining > 0) {
        var stepDt = Math.min(remaining, 1 / 60);
        var accel = stiffness * (targetLinear - this._linearBlend) - damping * this._blendVel;
        this._blendVel += accel * stepDt;
        this._linearBlend += this._blendVel * stepDt;
        remaining -= stepDt;
      }
      if (this._linearBlend < 0) {
        this._linearBlend = 0;
        if (this._blendVel < 0) this._blendVel = 0;
      } else if (this._linearBlend > 1) {
        this._linearBlend = 1;
        if (this._blendVel > 0) this._blendVel = 0;
      }
      if (Math.abs(targetLinear - this._linearBlend) < 0.0005 && Math.abs(this._blendVel) < 0.0005) {
        this._linearBlend = targetLinear;
        this._blendVel = 0;
        if (mode === 'auto') {
          this._transitioningFromManual = false;
        }
      }
    }

    this._linearBlend = M.clamp(this._linearBlend, 0, 1);
    var panoramaBlend = this._linearBlend;

    var closeState = getCloseupFraming(w, h);
    var panoState = getPanoramaFraming(w, h);
    var cineState = computeCinematicState(w, h, storyTime);

    var treeCenterX = M.lerp(cineState.treeCenterX, panoState.treeCenterX, panoramaBlend);
    var treeBaseY = M.lerp(cineState.treeBaseY, panoState.treeBaseY, panoramaBlend);
    var treeHeight = M.lerp(cineState.treeHeight, panoState.treeHeight, panoramaBlend);
    var storyYaw = M.lerp(cineState.storyYaw, 0, panoramaBlend);
    var storyPitch = M.lerp(cineState.storyPitch, 0, panoramaBlend);

    // True 3D Diorama Perspective Camera analytical inversion
    var worldScale = closeState.treeHeight / WORLD_TREE_H;
    var vpCx = w * 0.50;
    var vpCy = h * (isMobile ? 0.38 : 0.52);
    var s0 = treeHeight / WORLD_TREE_H;
    var safeS0 = Math.max(0.05, s0);
    var camZ = (FOV * worldScale) / safeS0;
    var camX = (vpCx - treeCenterX) / safeS0;
    var camY = (vpCy - treeBaseY) / safeS0;

    var cosY = Math.cos(storyYaw);
    var sinY = Math.sin(storyYaw);

    function project3D(wx, wy, wz) {
      var xw = wx || 0;
      var yw = wy || 0;
      var zw = wz || 0;
      var rx = xw * cosY + zw * sinY;
      var rz = -xw * sinY + zw * cosY;
      var dz = Math.max(140, camZ - rz);
      var s = (FOV / dz) * worldScale;
      var pitchY = storyPitch * zw * 0.42;
      var pFactor = zw === 0 ? 1.0 : M.clamp(FOV / (FOV - zw * 1.15), 0.14, 1.55);
      var sx = vpCx + (rx - camX) * s + fgShiftX * pFactor;
      var sy = vpCy + (yw - camY + pitchY) * s + fgShiftY * pFactor;
      return {
        x: sx,
        y: sy,
        scale: s,
        depth: dz,
        pFactor: pFactor
      };
    }

    return {
      zoom: treeHeight / Math.max(1, closeState.treeHeight),
      offsetX: treeCenterX - closeState.treeCenterX,
      offsetY: treeBaseY - closeState.treeBaseY,
      treeCenterX: treeCenterX,
      treeBaseY: treeBaseY,
      treeHeight: treeHeight,
      parallaxX: this._parallaxX,
      parallaxY: this._parallaxY,
      fgShiftX: fgShiftX,
      fgShiftY: fgShiftY,
      storyYaw: storyYaw,
      storyPitch: storyPitch,
      panoramaBlend: panoramaBlend,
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
  };

  CameraRig.prototype.destroy = function () {
    if (typeof global.removeEventListener !== 'function') return;
    global.removeEventListener('pointermove', this._onPointerMove);
    global.removeEventListener('blur', this._onPointerLeave);
    global.removeEventListener('deviceorientation', this._onDeviceOrientation);
    if (typeof document !== 'undefined') {
      document.removeEventListener('mouseleave', this._onPointerLeave);
    }
    this._gyroBound = false;
  };

  CC.CameraRig = CameraRig;
})(typeof window !== 'undefined' ? window : globalThis);
