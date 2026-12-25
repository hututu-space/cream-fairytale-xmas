/*
 * Required Notice: Copyright 2026 清晨方白晓 (Fang Baixiao in the morning)
 * Adapted micro-interactions from DawnUI (PolyForm Noncommercial License 1.0.0)
 * License terms: https://polyformproject.org/licenses/noncommercial/1.0.0
 * Commercial use requires permission from the author.
 * Adapted components:
 *  - 01 Elastic · Gooey Tab Bar (gooey-tab-bar)
 *  - 01 Elastic · Squash Play (squash-play)
 *  - 01 Elastic · Bell Toggle (bell-toggle)
 *  - 02 Instant · Star Spark (star-spark)
 *  - 02 Instant · Equalizer (equalizer)
 *  - 02 Instant · Toast Stack (toast-stack)
 *  - 08 Tactile · Wave Fader (wave-fader)
 *  - Bonus · Velocity-Tilting Bubble (tilt-slider)
 */
(function (global) {
  'use strict';

  var CC = global.CreamChristmas = global.CreamChristmas || {};

  var SPRING_EASING = 'cubic-bezier(.34,1.56,.64,1)';
  var LEAD_EASING = 'cubic-bezier(.5,0,.2,1)';
  var STAR_EASING = 'cubic-bezier(.3,1.7,.5,1)';

  function prefersReducedMotion() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function clamp(val, min, max) {
    return val < min ? min : (val > max ? max : val);
  }

  function getActiveThemeId() {
    if (document.body && document.body.dataset && document.body.dataset.theme) {
      return document.body.dataset.theme;
    }
    return (document.body && document.body.getAttribute('data-theme')) || 'gingerbread';
  }

  function getThemePalette() {
    var isStrawberry = getActiveThemeId() === 'strawberry';
    if (isStrawberry) {
      return {
        liquidBack: 'rgba(203, 183, 230, 0.36)',
        liquidMid: 'rgba(245, 172, 194, 0.56)',
        liquidTop: 'rgba(249, 196, 214, 0.88)',
        liquidBottom: 'rgba(218, 126, 158, 0.86)',
        meniscus: 'rgba(255, 240, 246, 0.92)',
        bubble: 'rgba(255, 245, 249, 0.68)',
        sparkCore: '#ffd6e6',
        sparkRay: '#f5acc2'
      };
    }
    return {
      liquidBack: 'rgba(214, 109, 114, 0.34)',
      liquidMid: 'rgba(234, 176, 122, 0.58)',
      liquidTop: 'rgba(250, 214, 158, 0.90)',
      liquidBottom: 'rgba(216, 146, 86, 0.88)',
      meniscus: 'rgba(255, 248, 232, 0.92)',
      bubble: 'rgba(255, 250, 236, 0.70)',
      sparkCore: '#ffe6a6',
      sparkRay: '#eab07a'
    };
  }

  /* ========================================================================
     1. 01 Elastic · Gooey Tab Bar
     ======================================================================== */
  function attachGooeyTabs(capsuleEl, sliderEl, buttons, onSelect) {
    var btns = Array.prototype.slice.call(buttons || []);
    if (!capsuleEl || !sliderEl || !btns.length) {
      return { sync: function () {}, destroy: function () {} };
    }

    var curIdx = -1;
    var hasPlaced = false;
    var resizeObserver = null;

    function getKey(btn, idx) {
      return btn.getAttribute('data-theme-btn') || btn.getAttribute('data-key') || String(idx);
    }

    function findIndexByKey(key) {
      for (var i = 0; i < btns.length; i++) {
        if (getKey(btns[i], i) === key) return i;
      }
      return -1;
    }

    function measureSlot(idx) {
      var btn = btns[idx];
      var capW = capsuleEl.clientWidth;
      if (!btn || capW <= 0) return null;

      var left = 0;
      var width = 0;

      if (btn.offsetParent === capsuleEl && btn.offsetWidth > 0) {
        left = btn.offsetLeft;
        width = btn.offsetWidth;
      } else {
        var capRect = capsuleEl.getBoundingClientRect();
        var btnRect = btn.getBoundingClientRect();
        if (capRect.width <= 0 || btnRect.width <= 0) {
          var n = btns.length;
          var pad = 3;
          var slot = (capW - pad * 2) / n;
          left = pad + idx * slot;
          width = slot;
        } else {
          left = btnRect.left - capRect.left - capsuleEl.clientLeft;
          width = btnRect.width;
        }
      }

      var right = Math.max(0, capW - (left + width));
      return { left: left, right: right };
    }

    function applyPosition(idx, instant) {
      if (idx < 0 || idx >= btns.length) return;
      if (hasPlaced && curIdx === idx && !instant) return;
      var box = measureSlot(idx);
      if (!box) return;

      sliderEl.style.width = 'auto';
      sliderEl.style.transform = 'none';

      var skipAnim = !!instant || !hasPlaced || curIdx === -1 || curIdx === idx || prefersReducedMotion();
      if (skipAnim) {
        sliderEl.style.transition = prefersReducedMotion()
          ? 'left 0.01ms, right 0.01ms'
          : 'none';
        sliderEl.style.left = box.left.toFixed(2) + 'px';
        sliderEl.style.right = box.right.toFixed(2) + 'px';
        if (!instant && !prefersReducedMotion()) {
          void sliderEl.offsetWidth;
        }
      } else {
        var dir = idx > curIdx ? 1 : -1;
        var lead = dir > 0 ? 'right' : 'left';
        var trail = dir > 0 ? 'left' : 'right';
        sliderEl.style.transition =
          lead + ' 0.28s ' + LEAD_EASING + ', ' +
          trail + ' 0.5s ' + SPRING_EASING + ' 0.08s';
        sliderEl.style.left = box.left.toFixed(2) + 'px';
        sliderEl.style.right = box.right.toFixed(2) + 'px';
      }

      curIdx = idx;
      hasPlaced = true;
    }

    function sync(activeKey, instant) {
      var idx = typeof activeKey === 'number' ? activeKey : findIndexByKey(activeKey);
      if (idx < 0) {
        for (var i = 0; i < btns.length; i++) {
          if (btns[i].getAttribute('aria-pressed') === 'true' || btns[i].classList.contains('is-active')) {
            idx = i;
            break;
          }
        }
      }
      if (idx < 0) idx = 0;
      applyPosition(idx, !!instant);
    }

    var clickHandlers = [];
    for (var i = 0; i < btns.length; i++) {
      (function (btn, idx) {
        var handler = function () {
          var key = getKey(btn, idx);
          applyPosition(idx, false);
          if (typeof onSelect === 'function') {
            onSelect(key, btn, idx);
          }
        };
        btn.addEventListener('click', handler);
        clickHandlers.push({ el: btn, fn: handler });
      })(btns[i], i);
    }

    var onResize = function () {
      if (curIdx >= 0) {
        applyPosition(curIdx, true);
      }
    };
    global.addEventListener('resize', onResize, { passive: true });
    if (typeof global.ResizeObserver === 'function') {
      resizeObserver = new global.ResizeObserver(onResize);
      resizeObserver.observe(capsuleEl);
    }

    if (typeof global.requestAnimationFrame === 'function') {
      global.requestAnimationFrame(function () {
        if (!hasPlaced) sync(curIdx >= 0 ? curIdx : 0, true);
      });
    }

    return {
      sync: sync,
      destroy: function () {
        for (var k = 0; k < clickHandlers.length; k++) {
          clickHandlers[k].el.removeEventListener('click', clickHandlers[k].fn);
        }
        global.removeEventListener('resize', onResize);
        if (resizeObserver) resizeObserver.disconnect();
      }
    };
  }

  /* ========================================================================
     2. 08 Tactile · Wave Fader + Bonus · Velocity-Tilting Bubble
     ======================================================================== */
  function attachWaveFader(inputEl, opts) {
    if (!inputEl || !inputEl.parentNode) {
      return { sync: function () {}, wake: function () {}, destroy: function () {} };
    }
    opts = opts || {};

    var parent = inputEl.parentNode;
    var wrap = document.createElement('div');
    wrap.className = 'wave-fader';

    var track = document.createElement('div');
    track.className = 'wave-fader-track';

    var canvas = document.createElement('canvas');
    canvas.className = 'wave-fader-canvas';
    canvas.setAttribute('aria-hidden', 'true');

    var bubble = document.createElement('div');
    bubble.className = 'wave-fader-bubble';
    bubble.setAttribute('aria-hidden', 'true');

    parent.insertBefore(wrap, inputEl);
    track.appendChild(canvas);
    wrap.appendChild(track);
    wrap.appendChild(bubble);
    wrap.appendChild(inputEl);

    if (global.getComputedStyle(wrap).position === 'static') {
      wrap.style.position = 'relative';
      wrap.style.width = '100%';
      wrap.style.height = '34px';
    }
    if (global.getComputedStyle(track).position === 'static') {
      track.style.position = 'relative';
      track.style.width = '100%';
      track.style.height = '100%';
      track.style.borderRadius = '12px';
      track.style.overflow = 'hidden';
      track.style.background = 'rgba(20, 14, 24, 0.42)';
      track.style.border = '1px solid rgba(255, 255, 255, 0.16)';
    }
    if (global.getComputedStyle(canvas).position === 'static') {
      canvas.style.position = 'absolute';
      canvas.style.inset = '0';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      canvas.style.pointerEvents = 'none';
    }
    if (global.getComputedStyle(bubble).position === 'static') {
      bubble.style.position = 'absolute';
      bubble.style.bottom = 'calc(100% + 6px)';
      bubble.style.left = '50%';
      bubble.style.padding = '2px 8px';
      bubble.style.borderRadius = '999px';
      bubble.style.background = 'var(--popover-bg, rgba(40, 29, 36, 0.88))';
      bubble.style.border = '1px solid var(--glass-border, rgba(255, 232, 198, 0.3))';
      bubble.style.color = 'var(--glass-ink, #fff6e8)';
      bubble.style.fontSize = '11px';
      bubble.style.fontWeight = '600';
      bubble.style.fontVariantNumeric = 'tabular-nums';
      bubble.style.pointerEvents = 'none';
      bubble.style.transformOrigin = '50% 140%';
      bubble.style.zIndex = '5';
      bubble.style.whiteSpace = 'nowrap';
      bubble.style.opacity = '0';
      bubble.style.transition = 'opacity 0.2s ease';
    }
    inputEl.style.position = 'absolute';
    inputEl.style.inset = '0';
    inputEl.style.opacity = '0';
    inputEl.style.width = '100%';
    inputEl.style.height = '100%';
    inputEl.style.margin = '0';
    inputEl.style.cursor = 'pointer';
    inputEl.style.zIndex = '3';

    var ctx = canvas.getContext('2d');
    var min = parseFloat(inputEl.min);
    var max = parseFloat(inputEl.max);
    if (isNaN(min)) min = 0;
    if (isNaN(max) || max <= min) max = 100;

    function readNormalizedPct() {
      var v = parseFloat(inputEl.value);
      if (isNaN(v)) v = min;
      return clamp(((v - min) / (max - min)) * 100, 0, 100);
    }

    function formatBubbleValue() {
      var v = parseFloat(inputEl.value);
      if (isNaN(v)) v = min;
      if (typeof opts.formatValue === 'function') return opts.formatValue(v);
      return v.toFixed(2);
    }

    var target = readNormalizedPct();
    var level = target;
    var speed = 0;
    var kick = 0;

    // Tilt-slider spring state (x in [0, 1], velocity v)
    var tg = target / 100;
    var x = tg;
    var tiltVel = 0;

    var held = false;
    var bubbleTimer = 0;
    var rafId = 0;
    var lastMs = 0;
    var waveTime = 0;
    var settledTicks = 0;

    // 15 rising micro-bubbles matching DawnUI Wave Fader
    var bubbles = [];
    for (var bi = 0; bi < 15; bi++) {
      bubbles.push({
        xNorm: ((bi * 23 + 7) % 100) / 100,
        yNorm: ((bi * 43 + 11) % 100) / 100,
        r: 1 + (bi % 3) * 0.45,
        phase: bi * 0.9
      });
    }

    var popoverAncestor = typeof inputEl.closest === 'function'
      ? inputEl.closest('[popover], #settings-popover')
      : null;

    function isHostVisible() {
      if (document.hidden) return false;
      if (popoverAncestor) {
        var open = false;
        try {
          if (typeof popoverAncestor.matches === 'function' && popoverAncestor.matches(':popover-open')) {
            open = true;
          }
        } catch (_e) {
          // ignore
        }
        if (!open && popoverAncestor.classList.contains('is-open')) {
          open = true;
        }
        if (!open) return false;
      }
      var rect = track.getBoundingClientRect();
      return rect.width > 4 && rect.height > 4;
    }

    function ensureCanvasSize() {
      var rect = track.getBoundingClientRect();
      var w = Math.max(1, Math.round(rect.width));
      var h = Math.max(1, Math.round(rect.height));
      var dpr = Math.min(2, Math.max(1, global.devicePixelRatio || 1));
      var pw = Math.round(w * dpr);
      var ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      return { w: w, h: h, dpr: dpr };
    }

    function drawFrame(dt, reduced) {
      if (!ctx) return;
      var size = ensureCanvasSize();
      var W = size.w;
      var H = size.h;
      var dpr = size.dpr;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      var pal = getThemePalette();
      var fillFrac = clamp(level / 100, 0, 1);
      var fillW = fillFrac * W;

      // Update bubble position & velocity tilt
      var bx = clamp(x * W, 18, Math.max(18, W - 18));
      var tiltDeg = reduced ? 0 : clamp(-tiltVel * 36, -28, 28);
      bubble.style.left = bx.toFixed(1) + 'px';
      bubble.style.transform = 'translateX(-50%) rotate(' + tiltDeg.toFixed(2) + 'deg)';
      bubble.textContent = formatBubbleValue();

      if (level >= 0.16 && fillW > 1) {
        var baseTop = H * 0.28;
        var amp = reduced ? 0 : (2.6 + Math.min(7, Math.abs(speed) * 0.028) + (held ? 2 : 0)) * 0.42;

        // Clip liquid body horizontally to soft sloshing fillW
        ctx.save();
        ctx.beginPath();
        var meniscusBulge = reduced ? 0 : clamp(kick * 0.7, -8, 8);
        ctx.moveTo(0, 0);
        ctx.lineTo(clamp(fillW + meniscusBulge, 0, W), 0);
        ctx.quadraticCurveTo(
          clamp(fillW + meniscusBulge * 1.4, 0, W),
          H * 0.5,
          clamp(fillW - meniscusBulge * 0.4, 0, W),
          H
        );
        ctx.lineTo(0, H);
        ctx.closePath();
        ctx.clip();

        // 3-layer dual-harmonic wave fill
        var layerFills = [pal.liquidBack, pal.liquidMid, null];
        for (var layer = 0; layer < 3; layer++) {
          ctx.beginPath();
          var step = 2;
          for (var px = 0; px <= W; px += step) {
            var y = reduced
              ? baseTop + layer - 2
              : baseTop +
                Math.sin(px * 0.064 + waveTime * 3.4 + layer * 2) * amp +
                Math.sin(px * 0.112 - waveTime * 2.3) * 1.2 +
                kick * (px - W * 0.5) * 0.022 +
                layer - 2;
            y = clamp(y, 1.5, H - 2);
            if (px === 0) ctx.moveTo(px, y);
            else ctx.lineTo(px, y);
          }
          ctx.lineTo(W, H + 2);
          ctx.lineTo(0, H + 2);
          ctx.closePath();

          if (layer < 2) {
            ctx.fillStyle = layerFills[layer];
            ctx.fill();
          } else {
            var grad = ctx.createLinearGradient(0, baseTop - 4, 0, H);
            grad.addColorStop(0, pal.liquidTop);
            grad.addColorStop(1, pal.liquidBottom);
            ctx.fillStyle = grad;
            ctx.fill();

            // Stroke top meniscus crest on layer 2
            ctx.beginPath();
            for (var sx = 0; sx <= W; sx += step) {
              var sy = reduced
                ? baseTop
                : baseTop +
                  Math.sin(sx * 0.064 + waveTime * 3.4 + 4) * amp +
                  Math.sin(sx * 0.112 - waveTime * 2.3) * 1.2 +
                  kick * (sx - W * 0.5) * 0.022;
              sy = clamp(sy, 1.5, H - 2);
              if (sx === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            }
            ctx.strokeStyle = pal.meniscus;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }

        // 15 rising micro-bubbles scaled to fill level
        var activeBubbles = Math.max(1, Math.round(bubbles.length * fillFrac));
        ctx.fillStyle = pal.bubble;
        for (var i = 0; i < activeBubbles; i++) {
          var b = bubbles[i];
          if (!reduced) {
            b.yNorm -= dt * (0.16 + b.r * 0.12 + Math.abs(speed) * 0.0025);
            if (b.yNorm < 0.24) {
              b.yNorm = 1.05;
            }
          }
          var bpx = b.xNorm * Math.max(6, fillW - 4) + 2;
          var bpy = b.yNorm * H;
          var sway = reduced ? 0 : Math.sin(waveTime + b.phase + bpx * 0.05) * 2.2;
          if (bpy > baseTop + 2 && bpy < H - 1) {
            ctx.beginPath();
            ctx.arc(bpx + sway, bpy, b.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.restore();
      }

      // Subtle glass thumb indicator at fillW
      var thumbX = clamp(fillW, 6, Math.max(6, W - 6));
      ctx.fillStyle = 'rgba(255, 252, 245, 0.9)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(thumbX - 2, 5, 4, H - 10, 2) : ctx.rect(thumbX - 2, 5, 4, H - 10);
      ctx.fill();

      ctx.restore();
    }

    function stopLoop() {
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastMs = 0;
    }

    function tick(nowMs) {
      if (!isHostVisible()) {
        stopLoop();
        return;
      }
      var reduced = prefersReducedMotion();
      if (reduced) {
        level = target;
        speed = 0;
        kick = 0;
        x = tg;
        tiltVel = 0;
        drawFrame(0, true);
        stopLoop();
        return;
      }

      if (!lastMs) lastMs = nowMs;
      var dt = Math.min(0.04, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      waveTime += dt;

      // Damped spring level (stiffness=155, damping=17) & slosh kick
      speed += ((target - level) * 155 - speed * 17) * dt;
      level += speed * dt;
      kick *= Math.exp(-dt * 3);

      // Tilt-slider spring (stiffness=120, damping=14)
      tiltVel += ((tg - x) * 120 - tiltVel * 14) * dt;
      x += tiltVel * dt;

      drawFrame(dt, false);

      var nearlyIdle =
        !held &&
        Math.abs(target - level) < 0.08 &&
        Math.abs(speed) < 0.12 &&
        Math.abs(kick) < 0.05 &&
        Math.abs(tg - x) < 0.002 &&
        Math.abs(tiltVel) < 0.01;
      settledTicks = nearlyIdle ? settledTicks + 1 : 0;

      rafId = global.requestAnimationFrame(tick);
    }

    function wake() {
      if (prefersReducedMotion()) {
        level = target;
        speed = 0;
        kick = 0;
        x = tg;
        tiltVel = 0;
        if (isHostVisible()) drawFrame(0, true);
        return;
      }
      if (!rafId && isHostVisible()) {
        lastMs = 0;
        rafId = global.requestAnimationFrame(tick);
      }
    }

    function showBubbleBriefly() {
      wrap.classList.add('is-adjusting');
      if (bubble.style.transition) bubble.style.opacity = '1';
      if (bubbleTimer) global.clearTimeout(bubbleTimer);
      bubbleTimer = global.setTimeout(function () {
        if (!held) {
          wrap.classList.remove('is-adjusting');
          if (bubble.style.transition) bubble.style.opacity = '0';
        }
      }, 900);
    }

    function sync(fromUser) {
      var next = readNormalizedPct();
      var prev = target;
      if (next !== prev) {
        kick = clamp(kick + (prev - next) * 0.47, -12, 12);
        target = next;
        tg = next / 100;
      }
      if (fromUser) {
        showBubbleBriefly();
      }
      if (prefersReducedMotion()) {
        level = target;
        speed = 0;
        kick = 0;
        x = tg;
        tiltVel = 0;
        if (isHostVisible()) drawFrame(0, true);
      } else {
        wake();
      }
    }

    var onInput = function () {
      sync(true);
    };
    var onPointerDown = function () {
      held = true;
      wrap.classList.add('is-adjusting');
      if (bubble.style.transition) bubble.style.opacity = '1';
      wake();
    };
    var onPointerUp = function () {
      held = false;
      showBubbleBriefly();
    };
    var onFocus = function () {
      wake();
    };
    var onBlur = function () {
      held = false;
      wrap.classList.remove('is-adjusting');
      if (bubble.style.transition) bubble.style.opacity = '0';
    };
    var onVisibility = function () {
      if (document.hidden) stopLoop();
      else wake();
    };
    var onPopoverToggle = function (e) {
      var open = e && e.newState ? e.newState === 'open' : isHostVisible();
      if (open) {
        global.requestAnimationFrame(function () {
          sync(false);
          wake();
        });
      } else {
        held = false;
        wrap.classList.remove('is-adjusting');
        if (bubble.style.transition) bubble.style.opacity = '0';
        stopLoop();
      }
    };

    inputEl.addEventListener('input', onInput);
    inputEl.addEventListener('change', onInput);
    inputEl.addEventListener('pointerdown', onPointerDown);
    global.addEventListener('pointerup', onPointerUp, { passive: true });
    global.addEventListener('pointercancel', onPointerUp, { passive: true });
    inputEl.addEventListener('focus', onFocus);
    inputEl.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    if (popoverAncestor) {
      popoverAncestor.addEventListener('toggle', onPopoverToggle);
    }

    sync(false);

    return {
      sync: function () {
        sync(false);
      },
      wake: wake,
      destroy: function () {
        stopLoop();
        if (bubbleTimer) global.clearTimeout(bubbleTimer);
        inputEl.removeEventListener('input', onInput);
        inputEl.removeEventListener('change', onInput);
        inputEl.removeEventListener('pointerdown', onPointerDown);
        global.removeEventListener('pointerup', onPointerUp);
        global.removeEventListener('pointercancel', onPointerUp);
        inputEl.removeEventListener('focus', onFocus);
        inputEl.removeEventListener('blur', onBlur);
        document.removeEventListener('visibilitychange', onVisibility);
        if (popoverAncestor) {
          popoverAncestor.removeEventListener('toggle', onPopoverToggle);
        }
      }
    };
  }

  /* ========================================================================
     3. 02 Instant · Star Spark
     ======================================================================== */
  function getSparkHost() {
    var host = document.getElementById('dawn-spark-host');
    if (!host && document.body) {
      host = document.createElement('div');
      host.id = 'dawn-spark-host';
      host.className = 'dawn-spark-host';
      host.setAttribute('aria-hidden', 'true');
      document.body.appendChild(host);
    }
    if (host && global.getComputedStyle(host).position === 'static') {
      host.style.position = 'fixed';
      host.style.inset = '0';
      host.style.pointerEvents = 'none';
      host.style.zIndex = '65';
      host.style.overflow = 'hidden';
    }
    return host;
  }

  function burstStarSpark(targetEl, opts) {
    if (!targetEl || prefersReducedMotion()) return;
    var rect = targetEl.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return;
    var host = getSparkHost();
    if (!host) return;

    opts = opts || {};
    var pal = getThemePalette();
    var coreColor = opts.color || pal.sparkCore;
    var rayColor = opts.rayColor || pal.sparkRay;

    var cx = rect.left + rect.width * 0.5;
    var cy = rect.top + rect.height * 0.5;

    var burst = document.createElement('div');
    burst.className = 'dawn-spark-burst';
    burst.style.position = 'fixed';
    burst.style.left = cx.toFixed(1) + 'px';
    burst.style.top = cy.toFixed(1) + 'px';
    burst.style.width = '0px';
    burst.style.height = '0px';
    burst.style.pointerEvents = 'none';

    // Rotating 4-point star core
    var star = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    star.setAttribute('viewBox', '0 0 24 24');
    star.setAttribute('width', '20');
    star.setAttribute('height', '20');
    star.setAttribute('aria-hidden', 'true');
    star.style.position = 'absolute';
    star.style.left = '-10px';
    star.style.top = '-10px';
    star.style.overflow = 'visible';

    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M12 1.5L14.5 9.5L22.5 12L14.5 14.5L12 22.5L9.5 14.5L1.5 12L9.5 9.5Z');
    path.setAttribute('fill', coreColor);
    star.appendChild(path);
    burst.appendChild(star);

    var sparks = [];
    for (var k = 0; k < 5; k++) {
      var ray = document.createElement('i');
      ray.className = 'dawn-spark-ray';
      ray.style.position = 'absolute';
      ray.style.left = '0';
      ray.style.top = '0';
      ray.style.width = '2.5px';
      ray.style.height = '8px';
      ray.style.margin = '-4px -1.25px';
      ray.style.borderRadius = '2px';
      ray.style.background = rayColor;
      ray.style.opacity = '0';
      burst.appendChild(ray);
      sparks.push(ray);
    }

    host.appendChild(burst);

    var cleaned = false;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      if (burst.parentNode) burst.parentNode.removeChild(burst);
    }

    if (typeof star.animate === 'function') {
      star.animate([
        { transform: 'scale(0) rotate(-72deg)', opacity: 0.95 },
        { transform: 'scale(1.12) rotate(0deg)', opacity: 1, offset: 0.48 },
        { transform: 'scale(0.15) rotate(72deg)', opacity: 0 }
      ], { duration: 550, easing: STAR_EASING, fill: 'both' });

      for (var i = 0; i < sparks.length; i++) {
        var angle = i * 72;
        var anim = sparks[i].animate([
          { transform: 'rotate(' + angle + 'deg) translateY(-22px) scaleY(1)', opacity: 1 },
          { transform: 'rotate(' + angle + 'deg) translateY(-38px) scaleY(0.2)', opacity: 0 }
        ], { duration: 520, delay: 120, easing: 'ease-out', fill: 'both' });
        if (i === sparks.length - 1) {
          anim.onfinish = cleanup;
          anim.oncancel = cleanup;
        }
      }
      global.setTimeout(cleanup, 760);
    } else {
      cleanup();
    }
  }

  /* ========================================================================
     4. 01 Elastic · Squash Play
     ======================================================================== */
  var activeSquashAnims = typeof WeakMap === 'function' ? new WeakMap() : null;

  function triggerSquash(btnEl) {
    if (!btnEl || prefersReducedMotion() || typeof btnEl.animate !== 'function') return null;
    btnEl.style.transformOrigin = '50% 100%';
    if (activeSquashAnims) {
      var prev = activeSquashAnims.get(btnEl);
      if (prev && typeof prev.cancel === 'function') {
        try { prev.cancel(); } catch (_e) { /* ignore */ }
      }
    }
    var anim = btnEl.animate([
      { transform: 'translateY(0) scale(1, 1)' },
      { transform: 'translateY(5px) scale(1.06, 0.90)', offset: 0.3 },
      { transform: 'translateY(-4px) scale(0.96, 1.05)', offset: 0.65 },
      { transform: 'translateY(0) scale(1, 1)' }
    ], { duration: 620, easing: 'ease-out' });

    if (activeSquashAnims) {
      activeSquashAnims.set(btnEl, anim);
    }
    return anim;
  }

  function attachSquashPlay(btnEl) {
    if (!btnEl) return { trigger: function () {} };
    btnEl.classList.add('dawn-squash-btn');
    btnEl.style.transformOrigin = '50% 100%';
    return {
      trigger: function () {
        return triggerSquash(btnEl);
      }
    };
  }

  /* ========================================================================
     5. 01 Elastic · Bell Toggle
     ======================================================================== */
  var activeBellAnims = typeof WeakMap === 'function' ? new WeakMap() : null;

  function swingBell(iconEl) {
    if (!iconEl || prefersReducedMotion() || typeof iconEl.animate !== 'function') return null;
    iconEl.style.transformOrigin = '50% 8%';
    if (activeBellAnims) {
      var prev = activeBellAnims.get(iconEl);
      if (prev && typeof prev.cancel === 'function') {
        try { prev.cancel(); } catch (_e) { /* ignore */ }
      }
    }
    var anim = iconEl.animate([
      { transform: 'rotate(0deg)', offset: 0 },
      { transform: 'rotate(22deg)', offset: 0.14 },
      { transform: 'rotate(-18deg)', offset: 0.30 },
      { transform: 'rotate(13deg)', offset: 0.46 },
      { transform: 'rotate(-8deg)', offset: 0.62 },
      { transform: 'rotate(4deg)', offset: 0.78 },
      { transform: 'rotate(0deg)', offset: 1 }
    ], { duration: 1050, easing: 'ease-in-out' });

    if (activeBellAnims) {
      activeBellAnims.set(iconEl, anim);
    }
    return anim;
  }

  /* ========================================================================
     6. 02 Instant · Toast Stack
     ======================================================================== */
  var toastItems = [];

  function getToastStack() {
    var stack = document.getElementById('toast-stack');
    if (!stack && document.body) {
      stack = document.createElement('div');
      stack.id = 'toast-stack';
      stack.className = 'dawn-toast-stack';
      stack.setAttribute('aria-live', 'polite');
      stack.setAttribute('aria-atomic', 'false');
      document.body.appendChild(stack);
    }
    if (stack && global.getComputedStyle(stack).position === 'static') {
      stack.style.position = 'fixed';
      stack.style.top = 'calc(env(safe-area-inset-top, 0px) + 56px)';
      stack.style.left = '50%';
      stack.style.transform = 'translateX(-50%)';
      stack.style.width = 'min(320px, calc(100vw - 32px))';
      stack.style.height = '0px';
      stack.style.pointerEvents = 'none';
      stack.style.zIndex = '60';
    }
    return stack;
  }

  function layoutToasts() {
    for (var i = 0; i < toastItems.length; i++) {
      var item = toastItems[i];
      item.style.transform = 'translateY(' + (i * 9) + 'px) scale(' + (1 - i * 0.08).toFixed(3) + ')';
      item.style.opacity = i > 2 ? '0' : String((1 - i * 0.3).toFixed(2));
      item.style.zIndex = String(20 - i);
    }
  }

  function dismissToast(el, immediate) {
    if (!el) return;
    if (el._dismissTimer) {
      global.clearTimeout(el._dismissTimer);
      el._dismissTimer = 0;
    }
    var idx = toastItems.indexOf(el);
    if (idx !== -1) {
      toastItems.splice(idx, 1);
      layoutToasts();
    }
    if (immediate || prefersReducedMotion()) {
      if (el.parentNode) el.parentNode.removeChild(el);
      return;
    }
    el.style.opacity = '0';
    el.style.transform = 'translateY(-14px) scale(0.96)';
    global.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 420);
  }

  function pushToast(message, opts) {
    opts = opts || {};
    var text = String(message || '').trim();
    if (!text) return;

    // Mirror into #toast for screen-reader live region compatibility without visual duplicate
    var liveToast = document.getElementById('toast');
    if (liveToast) {
      liveToast.textContent = text;
    }

    var stack = getToastStack();
    if (!stack) return;

    var el = document.createElement('div');
    el.className = 'dawn-toast';
    el.textContent = text;

    var reduced = prefersReducedMotion();
    el.style.position = 'absolute';
    el.style.left = '0';
    el.style.right = '0';
    el.style.top = '0';
    el.style.transformOrigin = '50% 0';
    el.style.transition = reduced
      ? 'transform 0.01ms, opacity 0.01ms'
      : 'transform 0.55s ' + SPRING_EASING + ', opacity 0.4s ease';

    if (reduced) {
      el.style.transform = 'translateY(0) scale(1)';
      el.style.opacity = '1';
    } else {
      el.style.transform = 'translateY(-28px) scale(1.04)';
      el.style.opacity = '0';
    }

    stack.appendChild(el);
    var cs = global.getComputedStyle(el);
    if (cs.backgroundColor === 'rgba(0, 0, 0, 0)' || cs.backgroundColor === 'transparent') {
      el.style.padding = '8px 16px';
      el.style.borderRadius = '999px';
      el.style.background = 'var(--popover-bg, rgba(40, 29, 36, 0.84))';
      el.style.border = '1px solid var(--glass-border, rgba(255, 232, 198, 0.28))';
      el.style.backdropFilter = 'blur(14px)';
      el.style.webkitBackdropFilter = 'blur(14px)';
      el.style.color = 'var(--glass-ink, #fff6e8)';
      el.style.fontSize = '13px';
      el.style.textAlign = 'center';
      el.style.boxShadow = '0 10px 26px rgba(10, 6, 16, 0.34)';
    }
    toastItems.unshift(el);
    void el.offsetWidth; // mandatory forced reflow so CSS transition starts from entry state
    layoutToasts();

    while (toastItems.length > 4) {
      var oldest = toastItems.pop();
      dismissToast(oldest, false);
    }

    var duration = typeof opts.duration === 'number' ? opts.duration : 2800;
    el._dismissTimer = global.setTimeout(function () {
      dismissToast(el, false);
    }, Math.max(400, duration));
  }

  CC.DawnUI = {
    info: {
      name: 'DawnUI',
      license: 'PolyForm-Noncommercial-1.0.0',
      notice: 'Copyright 2026 清晨方白晓 (Fang Baixiao in the morning)'
    },
    attachGooeyTabs: attachGooeyTabs,
    attachWaveFader: attachWaveFader,
    burstStarSpark: burstStarSpark,
    attachSquashPlay: attachSquashPlay,
    triggerSquash: triggerSquash,
    swingBell: swingBell,
    pushToast: pushToast
  };
})(typeof window !== 'undefined' ? window : globalThis);
