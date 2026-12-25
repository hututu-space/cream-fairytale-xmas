(function (global) {
  'use strict';

  var CC = global.CreamChristmas = global.CreamChristmas || {};

  // ---------------------------------------------------------------------------
  // Constants & Helpers
  // ---------------------------------------------------------------------------
  var STEP_DURATION = 0.25; // 120 BPM eighth note (0.5s quarter note)
  var TOTAL_STEPS = 128;    // 16 bars * 8 eighth notes = 32.0s loop
  var LOOKAHEAD_SEC = 0.16;
  var SCHEDULER_MS = 40;
  var MASTER_UNMUTED_GAIN = 0.85;
  var INITIAL_NATIVE_VOLUME = 0.14;
  var FADE_IN_SEC = 0.45;

  var DEFAULT_BEATS = [
    0.42, 0.96, 1.62, 1.96, 2.96, 3.95, 4.94, 5.71, 6.96, 7.96,
    8.96, 9.96, 10.96, 11.96, 12.94, 13.96, 14.72, 15.98, 16.98, 17.97,
    18.98, 19.97, 20.98, 21.74, 23.96, 24.98, 25.72, 26.46, 27.98, 29.98,
    31.97, 33.97
  ];

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function resolveSidePan(side) {
    if (!side || typeof side !== 'string') return 0;
    var s = side.toLowerCase();
    if (s.indexOf('left') !== -1) {
      if (s.indexOf('outer') !== -1) return -0.68;
      if (s.indexOf('inner') !== -1) return -0.28;
      return -0.48;
    }
    if (s.indexOf('right') !== -1) {
      if (s.indexOf('outer') !== -1) return 0.68;
      if (s.indexOf('inner') !== -1) return 0.28;
      return 0.48;
    }
    return 0;
  }

  // ---------------------------------------------------------------------------
  // 16-Bar Cozy Winter Celesta / Music-Box Score (F Major / C Major, 120 BPM)
  // Format per step: [bassMidi|0, arpMidi|0, melMidi|0, sparkleMidi|0]
  // ---------------------------------------------------------------------------
  var MUSIC_BOX_SCORE = [
    // Bar 1: Fmaj7
    [53, 60, 69, 0], [0, 65, 0, 0], [0, 69, 72, 0], [0, 65, 0, 0],
    [60, 64, 77, 0], [0, 69, 0, 0], [0, 64, 76, 0], [0, 69, 0, 0],
    // Bar 2: C/E
    [52, 60, 74, 0], [0, 64, 0, 0], [0, 67, 72, 0], [0, 64, 0, 0],
    [55, 60, 67, 0], [0, 64, 0, 0], [0, 67, 69, 0], [0, 64, 0, 0],
    // Bar 3: Dm7
    [50, 57, 70, 0], [0, 62, 0, 0], [0, 65, 69, 0], [0, 62, 0, 0],
    [57, 60, 65, 0], [0, 62, 0, 0], [0, 65, 69, 0], [0, 62, 0, 0],
    // Bar 4: Bbmaj7 -> C7
    [46, 58, 67, 0], [0, 62, 0, 0], [0, 65, 65, 0], [0, 62, 0, 0],
    [48, 58, 67, 0], [0, 64, 0, 0], [0, 67, 64, 0], [0, 60, 0, 0],
    // Bar 5: F
    [53, 60, 69, 0], [0, 65, 0, 0], [0, 69, 72, 0], [0, 65, 0, 0],
    [60, 65, 77, 89], [0, 69, 0, 0], [0, 65, 79, 0], [0, 72, 0, 0],
    // Bar 6: C7/G
    [55, 60, 76, 0], [0, 64, 0, 0], [0, 70, 74, 0], [0, 64, 0, 0],
    [48, 60, 72, 0], [0, 64, 0, 0], [0, 67, 70, 0], [0, 64, 0, 0],
    // Bar 7: Gm7 -> C9sus4
    [55, 58, 69, 0], [0, 62, 0, 0], [0, 65, 70, 0], [0, 62, 0, 0],
    [48, 58, 74, 0], [0, 62, 0, 0], [0, 67, 72, 0], [0, 64, 0, 0],
    // Bar 8: Fadd9
    [53, 60, 65, 0], [0, 67, 0, 0], [0, 69, 69, 0], [0, 65, 0, 0],
    [60, 67, 72, 84], [0, 69, 0, 0], [0, 72, 0, 0], [0, 77, 0, 0],
    // Bar 9: Bbmaj7 -> F
    [46, 58, 74, 0], [0, 62, 0, 0], [0, 65, 77, 0], [0, 62, 0, 0],
    [53, 60, 76, 0], [0, 65, 0, 0], [0, 69, 72, 0], [0, 65, 0, 0],
    // Bar 10: Am7 -> Dm7
    [45, 60, 72, 0], [0, 64, 0, 0], [0, 67, 69, 0], [0, 64, 0, 0],
    [50, 60, 77, 0], [0, 65, 0, 0], [0, 69, 74, 0], [0, 65, 0, 0],
    // Bar 11: Gm7 -> C7
    [43, 58, 70, 0], [0, 62, 0, 0], [0, 65, 74, 0], [0, 62, 0, 0],
    [48, 58, 72, 0], [0, 64, 0, 0], [0, 67, 67, 0], [0, 64, 0, 0],
    // Bar 12: Fmaj7 -> F7/Eb
    [53, 60, 69, 0], [0, 65, 0, 0], [0, 69, 72, 0], [0, 65, 0, 0],
    [51, 60, 77, 89], [0, 65, 0, 0], [0, 69, 72, 0], [0, 65, 0, 0],
    // Bar 13: Bbmaj7
    [46, 58, 74, 0], [0, 62, 0, 0], [0, 65, 70, 0], [0, 62, 0, 0],
    [53, 62, 77, 0], [0, 65, 0, 0], [0, 69, 74, 0], [0, 65, 0, 0],
    // Bar 14: F/C -> Dm7
    [48, 60, 72, 0], [0, 65, 0, 0], [0, 69, 69, 0], [0, 65, 0, 0],
    [50, 60, 65, 0], [0, 65, 0, 0], [0, 69, 69, 0], [0, 65, 0, 0],
    // Bar 15: Gm7 -> C7
    [43, 58, 67, 0], [0, 62, 0, 0], [0, 65, 69, 0], [0, 62, 0, 0],
    [48, 58, 70, 0], [0, 64, 0, 0], [0, 67, 76, 0], [0, 64, 0, 0],
    // Bar 16: Fmaj9
    [53, 60, 77, 89], [0, 67, 0, 0], [0, 69, 72, 0], [0, 65, 0, 0],
    [60, 67, 69, 84], [0, 65, 0, 0], [0, 60, 65, 0], [0, 72, 0, 0]
  ];

  // ---------------------------------------------------------------------------
  // AudioEngine Class
  // ---------------------------------------------------------------------------
  class AudioEngine {
    constructor() {
      this._initialized = false;
      this._unlocked = false;
      this._playing = false;
      this._muted = false;
      this._useFallback = false;
      this._bgmFailed = false;
      this._playIntent = false;
      this._unlockPromise = null;

      // Primary <audio> element
      this._audioEl = null;
      this._nativeFadeTimer = null;
      this._nativeFadeRaf = null;
      this._pendingSeek = null;

      // Web Audio nodes
      this._ctx = null;
      this._analyser = null;
      this._masterGain = null;
      this._musicBoxFilter = null;
      this._musicBoxGain = null;
      this._sfxGain = null;
      this._sfxCompressor = null;
      this._noiseBuffer = null;

      // Analyser & smoothed EQ state
      this._freqData = null;
      this._energy = {
        bass: 0,
        mid: 0,
        high: 0,
        total: 0,
        bars: [0, 0, 0, 0]
      };

      // Clocks & Fallback Music Box scheduler
      this._fallbackStartCtxTime = 0;
      this._fallbackPausedAt = 0;
      this._lastReportedTime = 0;
      this._schedulerTimer = null;
      this._nextStepIndex = 0;
      this._nextNoteCtxTime = 0;

      // SFX rate limiting
      this._lastChimeAt = 0;
      this._lastLaunchAt = 0;
      this._lastThumpAt = 0;
      this._recentBursts = [];
    }

    init() {
      if (this._initialized) return this;
      this._initialized = true;

      if (typeof document === 'undefined' && typeof global.Audio === 'undefined') {
        this._bgmFailed = true;
        this._useFallback = true;
        return this;
      }

      try {
        var el = typeof document !== 'undefined'
          ? document.createElement('audio')
          : new global.Audio();

        el.preload = 'auto';
        el.loop = true;
        el.playsInline = true;
        el.setAttribute && el.setAttribute('playsinline', '');
        if (el.style) {
          el.style.display = 'none';
        }
        el.src = 'audio/bgm.mp3?v=' + (CC.VERSION || '20261225j');
        if (typeof document !== 'undefined' && document.body && typeof document.body.appendChild === 'function') {
          document.body.appendChild(el);
        }
        if (typeof el.load === 'function') {
          el.load();
        }

        var self = this;

        el.addEventListener('loadedmetadata', function () {
          if (self._pendingSeek !== null && el.readyState >= 1) {
            try {
              el.currentTime = self._pendingSeek;
            } catch (_e) {
              // Ignore seek errors on unready streams
            }
            self._pendingSeek = null;
          }
        });

        el.addEventListener('error', function () {
          self._handleBgmFailure();
        });

        el.addEventListener('playing', function () {
          if (!self._useFallback && self._playIntent) {
            self._playing = true;
          }
        });

        this._audioEl = el;
      } catch (_err) {
        this._bgmFailed = true;
        this._useFallback = true;
      }

      return this;
    }

    _handleBgmFailure() {
      if (this._bgmFailed) return;
      var resumeAt = this.getCurrentTime();
      this._bgmFailed = true;
      this._useFallback = true;

      if (this._audioEl) {
        try {
          this._audioEl.pause();
        } catch (_e) {
          // Ignore pause error
        }
      }

      if (this._unlocked && this._playIntent) {
        this._startFallbackAt(resumeAt);
      }
    }

    _ensureContext() {
      if (this._ctx) return this._ctx;

      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;

      try {
        var ctx = new AudioCtx();
        this._ctx = ctx;

        // AnalyserNode -> masterGain -> destination
        var analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.78;
        this._analyser = analyser;
        this._freqData = new Uint8Array(analyser.frequencyBinCount);

        var masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(this._muted ? 0 : MASTER_UNMUTED_GAIN, ctx.currentTime);
        this._masterGain = masterGain;

        analyser.connect(masterGain);
        masterGain.connect(ctx.destination);

        // Warm Celesta / Music Box bus -> lowpass(~3800Hz) + stereo delay -> musicBoxGain -> analyser
        var mbFilter = ctx.createBiquadFilter();
        mbFilter.type = 'lowpass';
        mbFilter.frequency.setValueAtTime(3800, ctx.currentTime);
        mbFilter.Q.setValueAtTime(0.65, ctx.currentTime);
        this._musicBoxFilter = mbFilter;

        var mbGain = ctx.createGain();
        mbGain.gain.setValueAtTime(0.95, ctx.currentTime);
        this._musicBoxGain = mbGain;

        // Dry path
        mbFilter.connect(mbGain);

        // Subtle stereo chorus / echo feedback delay (0.375s, low feedback 0.24)
        this._setupMusicBoxDelay(ctx, mbFilter, mbGain);

        mbGain.connect(analyser);

        // SFX bus with soft compressor to keep grand Wave 5 salvo lush & clip-free
        var sfxGain = ctx.createGain();
        sfxGain.gain.setValueAtTime(0.92, ctx.currentTime);
        this._sfxGain = sfxGain;

        if (typeof ctx.createDynamicsCompressor === 'function') {
          var comp = ctx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(-14, ctx.currentTime);
          comp.knee.setValueAtTime(18, ctx.currentTime);
          comp.ratio.setValueAtTime(4, ctx.currentTime);
          comp.attack.setValueAtTime(0.005, ctx.currentTime);
          comp.release.setValueAtTime(0.18, ctx.currentTime);
          sfxGain.connect(comp);
          comp.connect(analyser);
          this._sfxCompressor = comp;
        } else {
          sfxGain.connect(analyser);
        }

        // Pre-build reusable soft pink/white noise buffer for fireworks & chime breath
        this._noiseBuffer = this._createNoiseBuffer(ctx, 1.6);

        return ctx;
      } catch (_err) {
        return null;
      }
    }

    _setupMusicBoxDelay(ctx, sourceNode, destGainNode) {
      try {
        var delayL = ctx.createDelay(1.0);
        var delayR = ctx.createDelay(1.0);
        delayL.delayTime.setValueAtTime(0.375, ctx.currentTime);
        delayR.delayTime.setValueAtTime(0.382, ctx.currentTime);

        var fbL = ctx.createGain();
        var fbR = ctx.createGain();
        fbL.gain.setValueAtTime(0.24, ctx.currentTime);
        fbR.gain.setValueAtTime(0.24, ctx.currentTime);

        var toneFilter = ctx.createBiquadFilter();
        toneFilter.type = 'lowpass';
        toneFilter.frequency.setValueAtTime(2400, ctx.currentTime);

        var wetGain = ctx.createGain();
        wetGain.gain.setValueAtTime(0.26, ctx.currentTime);

        sourceNode.connect(toneFilter);
        toneFilter.connect(delayL);
        toneFilter.connect(delayR);

        // Gentle cross-coupled feedback for wide storybook ambience
        delayL.connect(fbL);
        fbL.connect(delayR);
        delayR.connect(fbR);
        fbR.connect(delayL);

        if (typeof ctx.createStereoPanner === 'function') {
          var panL = ctx.createStereoPanner();
          var panR = ctx.createStereoPanner();
          panL.pan.setValueAtTime(-0.42, ctx.currentTime);
          panR.pan.setValueAtTime(0.42, ctx.currentTime);
          delayL.connect(panL);
          delayR.connect(panR);
          panL.connect(wetGain);
          panR.connect(wetGain);
        } else {
          delayL.connect(wetGain);
          delayR.connect(wetGain);
        }

        wetGain.connect(destGainNode);
      } catch (_err) {
        // Non-fatal: dry celesta path still plays cleanly
      }
    }

    _ensureAudioElInBody() {
      if (!this._audioEl) return;
      if (typeof document !== 'undefined' && document.body &&
          !document.body.contains(this._audioEl) &&
          typeof document.body.appendChild === 'function') {
        document.body.appendChild(this._audioEl);
      }
    }

    _createNoiseBuffer(ctx, durationSec) {
      var length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
      var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      var data = buffer.getChannelData(0);
      var b0 = 0;
      var b1 = 0;
      var b2 = 0;
      for (var i = 0; i < length; i++) {
        var white = Math.random() * 2 - 1;
        // Soft pink-ish tilt so noise feels warm and velvety rather than harsh static
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.96300 * b1 + white * 0.2965164;
        b2 = 0.57000 * b2 + white * 1.0526913;
        data[i] = clamp((b0 + b1 + b2 + white * 0.1848) * 0.18, -1, 1);
      }
      return buffer;
    }

    _clearNativeFade() {
      if (this._nativeFadeRaf !== null && typeof global.cancelAnimationFrame === 'function') {
        global.cancelAnimationFrame(this._nativeFadeRaf);
        this._nativeFadeRaf = null;
      }
      if (this._nativeFadeTimer !== null) {
        global.clearInterval(this._nativeFadeTimer);
        this._nativeFadeTimer = null;
      }
    }

    _rampNativeVolume(fromVol, toVol, durationSec) {
      if (!this._audioEl) return;
      this._clearNativeFade();
      var el = this._audioEl;
      var target = this._muted ? 0 : clamp(toVol, 0, 1);
      el.muted = this._muted;
      if (this._muted || !durationSec || durationSec <= 0.01) {
        el.volume = target;
        return;
      }

      var startVol = clamp(fromVol, 0, 1);
      el.volume = startVol;
      var self = this;

      if (typeof global.requestAnimationFrame === 'function') {
        var nowMs = (typeof global.performance !== 'undefined' && global.performance.now)
          ? global.performance.now()
          : Date.now();
        var durMs = durationSec * 1000;
        var tick = function (frameMs) {
          if (!self._audioEl) {
            self._clearNativeFade();
            return;
          }
          var elapsed = Math.max(0, (frameMs || Date.now()) - nowMs);
          var u = clamp(elapsed / durMs, 0, 1);
          var eased = u * (2 - u);
          self._audioEl.muted = self._muted;
          self._audioEl.volume = self._muted ? 0 : lerp(startVol, target, eased);
          if (u >= 1) {
            self._clearNativeFade();
          } else {
            self._nativeFadeRaf = global.requestAnimationFrame(tick);
          }
        };
        this._nativeFadeRaf = global.requestAnimationFrame(tick);
        return;
      }

      var steps = Math.max(4, Math.round(durationSec / 0.025));
      var stepIdx = 0;
      this._nativeFadeTimer = global.setInterval(function () {
        stepIdx += 1;
        var u = clamp(stepIdx / steps, 0, 1);
        var eased = u * (2 - u);
        if (!self._audioEl) {
          self._clearNativeFade();
          return;
        }
        self._audioEl.muted = self._muted;
        self._audioEl.volume = self._muted ? 0 : lerp(startVol, target, eased);
        if (u >= 1) {
          self._clearNativeFade();
        }
      }, 25);
    }

    _syncNativeAudioVolume() {
      if (!this._audioEl) return;
      this._clearNativeFade();
      this._audioEl.muted = this._muted;
      this._audioEl.volume = this._muted ? 0 : MASTER_UNMUTED_GAIN;
    }

    _rampMasterGain(target, durationSec, startValue) {
      if (!this._ctx || !this._masterGain) return;
      var now = this._ctx.currentTime;
      var dur = durationSec !== undefined ? durationSec : 0.05;
      var gainParam = this._masterGain.gain;
      try {
        gainParam.cancelScheduledValues(now);
        var fromVal = startValue !== undefined ? startValue : gainParam.value;
        gainParam.setValueAtTime(fromVal, now);
        gainParam.linearRampToValueAtTime(target, now + dur);
      } catch (_err) {
        gainParam.value = target;
      }
    }

    unlock() {
      if (this._unlockPromise) {
        this._playIntent = true;
        return this._unlockPromise;
      }

      if (!this._initialized) {
        this.init();
      }

      this._playIntent = true;
      this._unlocked = true;
      var self = this;
      var el = this._audioEl;

      if (this._bgmFailed || this._useFallback || !el || el.error) {
        this._bgmFailed = true;
        this._useFallback = true;
        var ctxFallback = this._ensureContext();
        if (ctxFallback && ctxFallback.state === 'suspended') {
          ctxFallback.resume().catch(function () {});
        }
        this._startFallbackAt(this._fallbackPausedAt);
        return Promise.resolve(true);
      }

      // First synchronous tick (before ANY await): preserve user-gesture token for el.play()
      this._ensureAudioElInBody();
      el.muted = this._muted;
      el.volume = this._muted ? 0 : INITIAL_NATIVE_VOLUME;
      if (this._pendingSeek !== null && el.readyState >= 1) {
        try {
          el.currentTime = this._pendingSeek;
        } catch (_e) {
          // Ignore seek errors on unready streams
        }
        this._pendingSeek = null;
      }

      var playPromise = null;
      try {
        playPromise = el.play();
        this._useFallback = false;
        this._playing = true;
        this._rampNativeVolume(INITIAL_NATIVE_VOLUME, MASTER_UNMUTED_GAIN, FADE_IN_SEC);
      } catch (_syncErr) {
        this._bgmFailed = true;
        this._useFallback = true;
        var ctxErr = this._ensureContext();
        if (ctxErr && ctxErr.state === 'suspended') {
          ctxErr.resume().catch(function () {});
        }
        this._startFallbackAt(this._fallbackPausedAt);
        return Promise.resolve(true);
      }

      // Resume AudioContext in parallel (non-blocking) strictly for SFX / optional fallback
      var ctx = this._ensureContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }

      if (playPromise && typeof playPromise.then === 'function') {
        this._unlockPromise = playPromise.then(function () {
          self._unlockPromise = null;
          if (!self._playIntent) {
            try {
              el.pause();
            } catch (_e) {
              // Ignore
            }
            self._playing = false;
            return false;
          }
          if (self._bgmFailed || el.error) {
            self._useFallback = true;
            self._startFallbackAt(self._fallbackPausedAt);
            return true;
          }
          self._useFallback = false;
          self._playing = true;
          return true;
        }).catch(function () {
          self._unlockPromise = null;
          if (!self._playIntent) {
            self._playing = false;
            return false;
          }
          self._bgmFailed = true;
          self._useFallback = true;
          self._startFallbackAt(self._fallbackPausedAt);
          return true;
        });
        return this._unlockPromise;
      }

      return Promise.resolve(true);
    }

    play() {
      this._playIntent = true;
      var self = this;
      if (this._unlockPromise) {
        return this._unlockPromise.then(function () {
          if (!self._playIntent) return false;
          if (!self._playing) return self.play();
          return true;
        });
      }
      if (!this._unlocked) {
        return this.unlock();
      }

      if (this._useFallback || this._bgmFailed || !this._audioEl) {
        var ctxFallback = this._ensureContext();
        if (ctxFallback && ctxFallback.state === 'suspended') {
          ctxFallback.resume().catch(function () {});
        }
        this._useFallback = true;
        this._startFallbackAt(this._fallbackPausedAt);
        return Promise.resolve(true);
      }

      var el = this._audioEl;
      this._ensureAudioElInBody();
      var wasPlaying = this._playing;
      el.muted = this._muted;
      if (!wasPlaying) {
        el.volume = this._muted ? 0 : INITIAL_NATIVE_VOLUME;
      } else {
        this._syncNativeAudioVolume();
      }

      var ctx = this._ensureContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
      this._rampMasterGain(this._muted ? 0 : MASTER_UNMUTED_GAIN, FADE_IN_SEC);

      try {
        var p = el.play();
        this._useFallback = false;
        this._playing = true;
        if (!wasPlaying) {
          this._rampNativeVolume(INITIAL_NATIVE_VOLUME, MASTER_UNMUTED_GAIN, FADE_IN_SEC);
        }
        if (p && typeof p.catch === 'function') {
          return p.then(function () {
            if (!self._playIntent) {
              el.pause();
              self._playing = false;
              return false;
            }
            return true;
          }).catch(function () {
            if (!self._playIntent) {
              return false;
            }
            self._handleBgmFailure();
            return true;
          });
        }
        return Promise.resolve(true);
      } catch (_err) {
        if (!this._playIntent) {
          return Promise.resolve(false);
        }
        this._handleBgmFailure();
        return Promise.resolve(true);
      }
    }

    pause() {
      this._playIntent = false;
      this._clearNativeFade();
      if (!this._playing) return;

      if (this._useFallback) {
        this._fallbackPausedAt = this.getCurrentTime();
        this._stopFallbackScheduler();
      } else if (this._audioEl) {
        try {
          this._audioEl.pause();
        } catch (_err) {
          // Ignore
        }
      }

      this._playing = false;
    }

    restart() {
      this._lastReportedTime = 0;
      this._playIntent = true;

      if (this._useFallback || this._bgmFailed || !this._audioEl) {
        this._stopFallbackScheduler();
        this._fallbackPausedAt = 0;
        this._nextStepIndex = 0;
        if (!this._unlocked) {
          return this.unlock();
        }
        this._startFallbackAt(0);
        return Promise.resolve(true);
      }

      try {
        if (this._audioEl.readyState >= 1) {
          this._audioEl.currentTime = 0;
        } else {
          this._pendingSeek = 0;
        }
      } catch (_err) {
        this._pendingSeek = 0;
      }

      this._playing = false;
      return this.play();
    }

    setMuted(muted) {
      this._muted = !!muted;
      this._rampMasterGain(this._muted ? 0 : MASTER_UNMUTED_GAIN, 0.045);
      this._syncNativeAudioVolume();
      return this._muted;
    }

    toggleMute() {
      return this.setMuted(!this._muted);
    }

    isPlaying() {
      return this._playing;
    }

    isMuted() {
      return this._muted;
    }

    isFallback() {
      return this._useFallback;
    }

    isUnlocked() {
      return this._unlocked;
    }

    isLooping() {
      return this._audioEl ? this._audioEl.loop === true : true;
    }

    isPaused() {
      if (this._useFallback) {
        return !this._playing;
      }
      return this._audioEl ? !!this._audioEl.paused : !this._playing;
    }

    getVolume() {
      if (this._useFallback) {
        return this._muted ? 0 : MASTER_UNMUTED_GAIN;
      }
      return this._audioEl ? Number(this._audioEl.volume) : 0;
    }

    isNativeAudioInDom() {
      return Boolean(
        this._audioEl &&
        typeof document !== 'undefined' &&
        document.body &&
        document.body.contains(this._audioEl)
      );
    }

    getDuration() {
      if (!this._useFallback && this._audioEl) {
        var d = this._audioEl.duration;
        if (typeof d === 'number' && isFinite(d) && d > 0) {
          return d;
        }
        return 150.3;
      }
      return TOTAL_STEPS * STEP_DURATION;
    }

    getBeatEnergy() {
      return this.getEnergy();
    }

    setClockOffset(sec) {
      var target = Math.max(0, Number(sec) || 0);
      this._lastReportedTime = target;
      this._fallbackPausedAt = target;

      if (this._useFallback) {
        var wasPlaying = this._playing;
        this._stopFallbackScheduler();
        if (wasPlaying && this._ctx) {
          this._startFallbackAt(target);
        }
      } else if (this._audioEl) {
        try {
          if (this._audioEl.readyState >= 1) {
            this._audioEl.currentTime = target;
            this._pendingSeek = null;
          } else {
            this._pendingSeek = target;
          }
        } catch (_err) {
          this._pendingSeek = target;
        }
      }
    }

    getCurrentTime() {
      var t = 0;
      if (this._useFallback) {
        if (this._playing && this._ctx) {
          t = this._fallbackPausedAt + Math.max(0, this._ctx.currentTime - this._fallbackStartCtxTime);
        } else {
          t = this._fallbackPausedAt;
        }
      } else if (this._audioEl) {
        var raw = this._audioEl.currentTime;
        t = (typeof raw === 'number' && isFinite(raw) && raw >= 0) ? raw : 0;
      }

      if (!isFinite(t) || t < 0) {
        t = this._lastReportedTime;
      } else if (t < this._lastReportedTime) {
        // Allow genuine loop wrap-around, suppress tiny sub-50ms media jitter
        if (this._lastReportedTime - t < 0.05) {
          t = this._lastReportedTime;
        }
      }

      this._lastReportedTime = t;
      return t;
    }

    // -------------------------------------------------------------------------
    // Procedural Warm Celesta / Music-Box Engine (120 BPM)
    // -------------------------------------------------------------------------
    _startFallbackAt(offsetSec) {
      var ctx = this._ensureContext();
      this._fallbackPausedAt = Math.max(0, Number(offsetSec) || 0);

      if (!ctx) {
        this._playing = true;
        return;
      }

      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }

      this._stopFallbackScheduler();

      var now = ctx.currentTime;
      this._fallbackStartCtxTime = now;
      this._playing = true;

      if (this._musicBoxGain) {
        this._musicBoxGain.gain.cancelScheduledValues(now);
        this._musicBoxGain.gain.setValueAtTime(0.001, now);
        this._musicBoxGain.gain.linearRampToValueAtTime(0.95, now + 0.28);
      }
      this._rampMasterGain(this._muted ? 0 : MASTER_UNMUTED_GAIN, 0.22);

      // Align next step cleanly with offsetSec
      var exactStep = this._fallbackPausedAt / STEP_DURATION;
      var firstStep = Math.floor(exactStep);
      var frac = exactStep - firstStep;

      if (frac < 0.12) {
        this._nextStepIndex = firstStep;
        this._nextNoteCtxTime = now + 0.02;
      } else {
        this._nextStepIndex = firstStep + 1;
        this._nextNoteCtxTime = now + (1 - frac) * STEP_DURATION;
      }

      var self = this;
      this._scheduleMusicBoxNotes();
      this._schedulerTimer = global.setInterval(function () {
        self._scheduleMusicBoxNotes();
      }, SCHEDULER_MS);
    }

    _stopFallbackScheduler() {
      if (this._schedulerTimer !== null) {
        global.clearInterval(this._schedulerTimer);
        this._schedulerTimer = null;
      }
      if (this._ctx && this._musicBoxGain) {
        var now = this._ctx.currentTime;
        try {
          this._musicBoxGain.gain.cancelScheduledValues(now);
          this._musicBoxGain.gain.setValueAtTime(this._musicBoxGain.gain.value, now);
          this._musicBoxGain.gain.linearRampToValueAtTime(0.0001, now + 0.045);
        } catch (_err) {
          // Ignore
        }
      }
    }

    _scheduleMusicBoxNotes() {
      if (!this._ctx || !this._playing || !this._useFallback) return;

      var horizon = this._ctx.currentTime + LOOKAHEAD_SEC;
      while (this._nextNoteCtxTime < horizon) {
        var step = MUSIC_BOX_SCORE[this._nextStepIndex % TOTAL_STEPS];
        var t = this._nextNoteCtxTime;

        if (step[0]) {
          this._triggerCelestaVoice(midiToFreq(step[0]), t, 0.135, 1.35, 'bass');
        }
        if (step[1]) {
          this._triggerCelestaVoice(midiToFreq(step[1]), t, 0.072, 0.68, 'arp');
        }
        if (step[2]) {
          this._triggerCelestaVoice(midiToFreq(step[2]), t, 0.145, 0.98, 'melody');
        }
        if (step[3]) {
          this._triggerCelestaVoice(midiToFreq(step[3]), t + 0.014, 0.048, 1.15, 'sparkle');
        }

        this._nextStepIndex += 1;
        this._nextNoteCtxTime += STEP_DURATION;
      }
    }

    _triggerCelestaVoice(freq, startTime, gainLevel, decaySec, role) {
      var ctx = this._ctx;
      var targetNode = this._musicBoxFilter || this._analyser;
      if (!ctx || !targetNode) return;

      var t0 = Math.max(ctx.currentTime, startTime);
      var tEnd = t0 + decaySec + 0.06;

      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(gainLevel, t0 + 0.009);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + decaySec);

      // Fundamental warm sine
      var oscFund = ctx.createOscillator();
      oscFund.type = 'sine';
      oscFund.frequency.setValueAtTime(freq, t0);
      oscFund.connect(env);

      // Soft triangle body (one octave up for celesta/bell warmth, or unison for bass)
      var oscWarm = ctx.createOscillator();
      oscWarm.type = 'triangle';
      oscWarm.frequency.setValueAtTime(role === 'bass' ? freq : freq * 2, t0);
      var warmGain = ctx.createGain();
      warmGain.gain.setValueAtTime(role === 'bass' ? 0.16 : 0.14, t0);
      warmGain.gain.exponentialRampToValueAtTime(0.001, t0 + decaySec * 0.42);
      oscWarm.connect(warmGain);
      warmGain.connect(env);

      // Brief crystalline tine overtone harmonic (3x / 4x)
      if (role !== 'bass') {
        var oscHarm = ctx.createOscillator();
        oscHarm.type = 'sine';
        oscHarm.frequency.setValueAtTime(freq * (role === 'sparkle' ? 4.0 : 3.0), t0);
        var harmGain = ctx.createGain();
        harmGain.gain.setValueAtTime(role === 'melody' ? 0.11 : 0.075, t0);
        harmGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.085);
        oscHarm.connect(harmGain);
        harmGain.connect(env);
        oscHarm.start(t0);
        oscHarm.stop(t0 + 0.11);
      }

      env.connect(targetNode);

      oscFund.start(t0);
      oscFund.stop(tEnd);
      oscWarm.start(t0);
      oscWarm.stop(tEnd);

      oscFund.onended = function () {
        try {
          env.disconnect();
        } catch (_e) {
          // Ignore disconnect errors
        }
      };
    }

    // -------------------------------------------------------------------------
    // Analyser & Beat-Synced Energy Telemetry
    // -------------------------------------------------------------------------
    getEnergy() {
      var useRealAnalyser = Boolean(
        this._playing &&
        !this._muted &&
        this._analyser &&
        this._freqData &&
        this._useFallback
      );

      var targetBass = 0;
      var targetMid = 0;
      var targetHigh = 0;
      var targetBars = [0, 0, 0, 0];

      if (useRealAnalyser) {
        this._analyser.getByteFrequencyData(this._freqData);
        var data = this._freqData;
        var len = data.length;

        // fftSize = 128 -> 64 bins (~344-375Hz per bin)
        var b0 = ((data[0] || 0) * 0.65 + (data[1] || 0) * 0.35) / 255;
        var b1 = (((data[1] || 0) + (data[2] || 0) + (data[3] || 0)) / 3) / 255;
        var b2 = 0;
        for (var m = 3; m <= 8 && m < len; m++) {
          b2 += data[m];
        }
        b2 = (b2 / 6) / 255;

        var b3 = 0;
        var highCount = 0;
        for (var h = 9; h <= 22 && h < len; h++) {
          b3 += data[h];
          highCount++;
        }
        b3 = highCount > 0 ? (b3 / highCount) / 255 : 0;

        targetBass = clamp(Math.pow(b0 * 1.12, 0.88), 0, 1);
        targetMid = clamp(Math.pow((b1 * 0.55 + b2 * 0.45) * 1.28, 0.85), 0, 1);
        targetHigh = clamp(Math.pow(b3 * 1.55, 0.82), 0, 1);
        targetBars = [
          clamp(Math.pow(b0 * 1.15, 0.86), 0, 1),
          clamp(Math.pow(b1 * 1.24, 0.86), 0, 1),
          clamp(Math.pow(b2 * 1.38, 0.84), 0, 1),
          clamp(Math.pow(b3 * 1.62, 0.82), 0, 1)
        ];
      } else {
        // Beat-synced graceful organic fallback (when muted, idle, or file:// native <audio>)
        var t = this.getCurrentTime();
        var nowSec = (typeof global.performance !== 'undefined' && global.performance.now)
          ? global.performance.now() * 0.001
          : Date.now() * 0.001;

        if (this._playing) {
          var beats = Array.isArray(CC.BEATS) && CC.BEATS.length ? CC.BEATS : DEFAULT_BEATS;
          var duration = this.getDuration() || 150.3;
          var loopT = duration > 0 ? (t % duration) : t;
          var lastBeat = beats[beats.length - 1] || 33.97;
          var pulse = 0;

          for (var i = 0; i < beats.length; i++) {
            var dt = loopT - beats[i];
            if (dt < 0) dt += duration;
            if (dt >= 0 && dt < 1.3) {
              var decay = Math.exp(-dt * 4.2);
              if (decay > pulse) pulse = decay;
            }
          }

          // Beyond initial 34s beat table, follow the track's 2.00s bar grid modulo duration
          if (loopT > lastBeat + 0.5 && duration > 36) {
            var barPhase = (loopT - lastBeat) % 2.0;
            if (barPhase < 1.3) {
              pulse = Math.max(pulse, Math.exp(-barPhase * 4.2));
            }
          }

          var swayA = 0.5 + 0.5 * Math.sin(t * 2.45);
          var swayB = 0.5 + 0.5 * Math.sin(t * 3.7 + 1.1);
          var swayC = 0.5 + 0.5 * Math.sin(t * 5.2 + 2.3);
          var swayD = 0.5 + 0.5 * Math.sin(t * 6.8 + 0.4);

          targetBars[0] = clamp(0.36 + pulse * 0.48 + swayA * 0.16, 0.35, 1);
          targetBars[1] = clamp(0.48 + pulse * 0.42 + swayB * 0.18, 0.35, 1);
          targetBars[2] = clamp(0.40 + pulse * 0.44 + swayC * 0.20, 0.35, 1);
          targetBars[3] = clamp(0.44 + pulse * 0.40 + swayD * 0.22, 0.35, 1);

          targetBass = targetBars[0];
          targetMid = (targetBars[1] + targetBars[2]) * 0.5;
          targetHigh = targetBars[3];
        } else {
          // Gentle staggered wave breath when paused / before start
          targetBars[0] = 0.45 + 0.06 * Math.sin(nowSec * 1.6);
          targetBars[1] = 0.85 + 0.07 * Math.sin(nowSec * 1.6 + 1.1);
          targetBars[2] = 0.62 + 0.06 * Math.sin(nowSec * 1.6 + 2.2);
          targetBars[3] = 0.78 + 0.07 * Math.sin(nowSec * 1.6 + 3.1);
          targetBass = targetBars[0];
          targetMid = (targetBars[1] + targetBars[2]) * 0.5;
          targetHigh = targetBars[3];
        }
      }

      var smooth = 0.30;
      this._energy.bass = lerp(this._energy.bass, targetBass, smooth);
      this._energy.mid = lerp(this._energy.mid, targetMid, smooth);
      this._energy.high = lerp(this._energy.high, targetHigh, smooth);
      this._energy.total = clamp(
        this._energy.bass * 0.40 + this._energy.mid * 0.38 + this._energy.high * 0.22,
        0,
        1
      );

      for (var k = 0; k < 4; k++) {
        this._energy.bars[k] = lerp(this._energy.bars[k], targetBars[k], smooth);
      }

      return {
        bass: this._energy.bass,
        mid: this._energy.mid,
        high: this._energy.high,
        total: this._energy.total,
        bars: [
          this._energy.bars[0],
          this._energy.bars[1],
          this._energy.bars[2],
          this._energy.bars[3]
        ]
      };
    }

    // -------------------------------------------------------------------------
    // SFX 1: Crystalline Wind-Chime Cascade ("撒一把糖霜雪")
    // -------------------------------------------------------------------------
    playChime(gainScale) {
      if (this._muted) return;
      var ctx = this._ensureContext();
      if (!ctx || !this._sfxGain) return;

      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }

      var nowMs = Date.now();
      if (nowMs - this._lastChimeAt < 180) return;
      this._lastChimeAt = nowMs;

      var scale = (typeof gainScale === 'number' && isFinite(gainScale))
        ? clamp(gainScale, 0.1, 1.2)
        : 1.0;

      var now = ctx.currentTime;
      // Ascending F-major / C-major pentatonic glockenspiel cascade
      var notes = [77, 79, 81, 84, 86, 89, 93]; // F5 G5 A5 C6 D6 F6 A6
      var pans = [-0.55, -0.32, -0.10, 0.12, 0.34, 0.54, 0.22];
      var count = 6 + (Math.random() > 0.45 ? 1 : 0);

      for (var i = 0; i < count; i++) {
        var noteTime = now + i * 0.058 + Math.random() * 0.014;
        var freq = midiToFreq(notes[i]) * (1 + (Math.random() - 0.5) * 0.003);
        var pan = pans[i % pans.length];
        var decay = 0.85 + i * 0.08;
        var gain = 0.068 * (1 - i * 0.05) * scale;

        this._triggerChimeBell(freq, noteTime, gain, decay, pan);
      }

      // Airy frost-dust shimmer tail
      if (this._noiseBuffer) {
        var noise = ctx.createBufferSource();
        noise.buffer = this._noiseBuffer;

        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(3600, now);
        bp.frequency.exponentialRampToValueAtTime(6200, now + 0.52);
        bp.Q.setValueAtTime(1.6, now);

        var env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.028 * scale, now + 0.12);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

        noise.connect(bp);
        bp.connect(env);
        env.connect(this._sfxGain);

        noise.start(now);
        noise.stop(now + 0.75);
      }
    }

    _triggerChimeBell(freq, startTime, gainLevel, decaySec, panVal) {
      var ctx = this._ctx;
      if (!ctx || !this._sfxGain) return;

      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(gainLevel, startTime + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + decaySec);

      var osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc1.connect(env);

      // Glockenspiel partial (~2.76x)
      var osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2.756, startTime);
      var p2Gain = ctx.createGain();
      p2Gain.gain.setValueAtTime(0.18, startTime);
      p2Gain.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.16);
      osc2.connect(p2Gain);
      p2Gain.connect(env);

      if (typeof ctx.createStereoPanner === 'function') {
        var panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(clamp(panVal, -1, 1), startTime);
        env.connect(panner);
        panner.connect(this._sfxGain);
      } else {
        env.connect(this._sfxGain);
      }

      osc1.start(startTime);
      osc1.stop(startTime + decaySec + 0.04);
      osc2.start(startTime);
      osc2.stop(startTime + 0.20);
    }

    // -------------------------------------------------------------------------
    // SFX 2: Soft Storybook Fireworks (Launch Whoosh + Cozy Velvet Burst)
    // -------------------------------------------------------------------------
    playFireworkLaunch(side) {
      if (this._muted) return;
      var ctx = this._ensureContext();
      if (!ctx || !this._sfxGain || !this._noiseBuffer) return;

      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }

      var nowMs = Date.now();
      if (nowMs - this._lastLaunchAt < 65) return;
      this._lastLaunchAt = nowMs;

      var now = ctx.currentTime;
      var dur = 0.44;
      var panVal = resolveSidePan(side);

      var src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer;

      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(2.6, now);
      bp.frequency.setValueAtTime(340, now);
      bp.frequency.exponentialRampToValueAtTime(1750, now + dur * 0.85);

      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.055, now + 0.09);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(bp);
      bp.connect(env);

      if (typeof ctx.createStereoPanner === 'function') {
        var panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(panVal, now);
        env.connect(panner);
        panner.connect(this._sfxGain);
      } else {
        env.connect(this._sfxGain);
      }

      src.start(now, Math.random() * 0.4);
      src.stop(now + dur + 0.03);
    }

    playFireworkBurst(intensity, kind) {
      if (this._muted) return;
      var ctx = this._ensureContext();
      if (!ctx || !this._sfxGain) return;

      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }

      var nowMs = Date.now();
      // Sliding 180ms salvo limiter to keep grand multi-shell waves warm & clip-free
      var recent = [];
      for (var i = 0; i < this._recentBursts.length; i++) {
        if (nowMs - this._recentBursts[i] < 180) {
          recent.push(this._recentBursts[i]);
        }
      }
      if (recent.length >= 4) {
        return;
      }
      recent.push(nowMs);
      this._recentBursts = recent;

      var salvoScale = 1 / (1 + (recent.length - 1) * 0.45);
      var amp = clamp(intensity === undefined ? 0.85 : Number(intensity) || 0.85, 0.25, 1.25) * salvoScale;
      var fwKind = kind || 'peony';
      var now = ctx.currentTime;
      var pan = (Math.random() - 0.5) * 0.65;

      // 1. Muted warm low-mid thump (135Hz -> 42Hz), rate-limited so salvos stay plush
      if (nowMs - this._lastThumpAt >= 65) {
        this._lastThumpAt = nowMs;

        var thumpOsc = ctx.createOscillator();
        thumpOsc.type = 'sine';
        thumpOsc.frequency.setValueAtTime(135, now);
        thumpOsc.frequency.exponentialRampToValueAtTime(42, now + 0.22);

        var thumpLp = ctx.createBiquadFilter();
        thumpLp.type = 'lowpass';
        thumpLp.frequency.setValueAtTime(310, now);

        var thumpEnv = ctx.createGain();
        thumpEnv.gain.setValueAtTime(0.0001, now);
        thumpEnv.gain.linearRampToValueAtTime(0.14 * amp, now + 0.012);
        thumpEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

        thumpOsc.connect(thumpLp);
        thumpLp.connect(thumpEnv);
        thumpEnv.connect(this._sfxGain);

        thumpOsc.start(now);
        thumpOsc.stop(now + 0.27);
      }

      // 2. Gentle muffled sparkle / dust burst (filtered pink noise + soft crackle puffs)
      if (this._noiseBuffer) {
        var puffDur = fwKind === 'willow' ? 0.72 : (fwKind === 'chrysanthemum' ? 0.58 : 0.46);
        var noise = ctx.createBufferSource();
        noise.buffer = this._noiseBuffer;

        var dustFilter = ctx.createBiquadFilter();
        dustFilter.type = 'lowpass';
        dustFilter.frequency.setValueAtTime(fwKind === 'willow' ? 1650 : 2100, now);
        dustFilter.frequency.exponentialRampToValueAtTime(520, now + puffDur);
        dustFilter.Q.setValueAtTime(0.8, now);

        var dustEnv = ctx.createGain();
        dustEnv.gain.setValueAtTime(0.0001, now);
        dustEnv.gain.linearRampToValueAtTime(0.09 * amp, now + 0.018);
        dustEnv.gain.exponentialRampToValueAtTime(0.0001, now + puffDur);

        noise.connect(dustFilter);
        dustFilter.connect(dustEnv);

        if (typeof ctx.createStereoPanner === 'function') {
          var panner = ctx.createStereoPanner();
          panner.pan.setValueAtTime(pan, now);
          dustEnv.connect(panner);
          panner.connect(this._sfxGain);
        } else {
          dustEnv.connect(this._sfxGain);
        }

        noise.start(now, Math.random() * 0.5);
        noise.stop(now + puffDur + 0.03);

        // Soft secondary shimmer grains for willow/chrysanthemum/peony tails
        var grainCount = fwKind === 'willow' ? 4 : 3;
        for (var g = 0; g < grainCount; g++) {
          var gt = now + 0.09 + g * 0.095 + Math.random() * 0.035;
          var grainSrc = ctx.createBufferSource();
          grainSrc.buffer = this._noiseBuffer;

          var gBp = ctx.createBiquadFilter();
          gBp.type = 'bandpass';
          gBp.frequency.setValueAtTime(2200 + g * 450, gt);
          gBp.Q.setValueAtTime(3.2, gt);

          var gEnv = ctx.createGain();
          gEnv.gain.setValueAtTime(0.0001, gt);
          gEnv.gain.linearRampToValueAtTime(0.026 * amp, gt + 0.01);
          gEnv.gain.exponentialRampToValueAtTime(0.0001, gt + 0.13);

          grainSrc.connect(gBp);
          gBp.connect(gEnv);
          gEnv.connect(this._sfxGain);

          grainSrc.start(gt, Math.random() * 0.7);
          grainSrc.stop(gt + 0.15);
        }
      }

      // 3. Optional tiny twinkle chime for 'heart' or 'strobe'
      if (fwKind === 'heart') {
        var heartChord = [77, 81, 84]; // F5, A5, C6
        for (var hc = 0; hc < heartChord.length; hc++) {
          this._triggerChimeBell(
            midiToFreq(heartChord[hc]),
            now + 0.03 + hc * 0.055,
            0.036 * amp,
            0.55,
            clamp(pan + (hc - 1) * 0.22, -0.9, 0.9)
          );
        }
      } else if (fwKind === 'strobe') {
        var strobeNotes = [84, 89, 91, 93]; // C6, F6, G6, A6
        for (var st = 0; st < strobeNotes.length; st++) {
          this._triggerChimeBell(
            midiToFreq(strobeNotes[st]),
            now + 0.04 + st * 0.068 + Math.random() * 0.02,
            0.026 * amp,
            0.22,
            clamp(pan + (Math.random() - 0.5) * 0.55, -0.9, 0.9)
          );
        }
      }
    }
  }

  CC.AudioEngine = AudioEngine;
})(typeof window !== 'undefined' ? window : globalThis);
