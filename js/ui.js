(function (global) {
  'use strict';

  var CC = global.CreamChristmas = global.CreamChristmas || {};
  var M = CC.math;

  var supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!global.CSS || typeof global.CSS.supports !== 'function' ||
        !global.CSS.supports('transition-behavior', 'allow-discrete') || !document.body) {
      return false;
    }
    var probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    global.getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = global.getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return !!(global.CSS && typeof global.CSS.supports === 'function' &&
      global.CSS.supports('overlay', 'auto')) && canTransitionDisplay();
  }

  function isPopoverOpen(el) {
    if (!el) return false;
    try {
      if (typeof el.matches === 'function' && el.matches(':popover-open')) {
        return true;
      }
    } catch (_err) {
      // Fallback for environments without :popover-open selector support.
    }
    return el.classList.contains('is-open');
  }

  function setButtonLabel(btn, text) {
    if (!btn) return;
    var labelEl = btn.querySelector('[data-btn-label], .btn-label, .dock-label, span:last-of-type');
    if (labelEl) {
      labelEl.textContent = text;
    } else {
      var updated = false;
      for (var i = 0; i < btn.childNodes.length; i++) {
        var node = btn.childNodes[i];
        if (node.nodeType === 3 && node.nodeValue && node.nodeValue.trim().length > 0) {
          node.nodeValue = text;
          updated = true;
          break;
        }
      }
      if (!updated && btn.children.length === 0) {
        btn.textContent = text;
      }
    }
    btn.setAttribute('aria-label', text);
  }

  function normalizeCopy(copy) {
    var def = CC.DEFAULT_COPY || { header: '', body: '', skyText: '岁岁皆甜' };
    var src = copy || {};
    return {
      header: typeof src.header === 'string' ? src.header : def.header,
      body: typeof src.body === 'string' && src.body.trim() ? src.body : def.body,
      skyText: typeof src.skyText === 'string' && src.skyText.trim() ? src.skyText.trim() : def.skyText
    };
  }

  function UIController(callbacks) {
    this._cb = callbacks || {};
    this._copy = normalizeCopy(CC.DEFAULT_COPY);
    this._chars = [];
    this._toastTimer = 0;
    this._themeId = 'gingerbread';
    this._isPanorama = false;
    this._gooeyTabs = null;
    this._glowFader = null;
    this._snowFader = null;
    this._squashMusic = null;

    this._els = {
      introOverlay: document.getElementById('intro-overlay') || document.getElementById('start-overlay'),
      startBtn: document.getElementById('start-btn'),
      titleBlock: document.getElementById('title-block'),
      blessingCard: document.getElementById('blessing-card'),
      blessingHeader: document.getElementById('blessing-header'),
      blessingBody: document.getElementById('blessing-body'),
      themeCapsule: document.getElementById('theme-capsule'),
      themeSlider: document.getElementById('theme-slider'),
      themeBtns: Array.prototype.slice.call(document.querySelectorAll('[data-theme-btn]')),
      settingsBtn: document.getElementById('settings-btn'),
      settingsPopover: document.getElementById('settings-popover'),
      popoverCloseBtn: document.getElementById('popover-close-btn'),
      debugHost: document.getElementById('debug-section-host'),
      musicBtn: document.getElementById('music-btn'),
      eqBars: Array.prototype.slice.call(document.querySelectorAll('#eq-bars i, .eq-bar, [data-eq-bar]')),
      panoramaBtn: document.getElementById('panorama-btn'),
      popoverPanoramaBtn: document.getElementById('popover-panorama-btn'),
      replayBtn: document.getElementById('replay-btn'),
      popoverReplayBtn: document.getElementById('popover-replay-btn'),
      glowSlider: document.getElementById('glow-slider'),
      snowSlider: document.getElementById('snow-slider'),
      glowValue: document.getElementById('glow-val') || document.getElementById('glow-value'),
      snowValue: document.getElementById('snow-val') || document.getElementById('snow-value'),
      qualityBtns: Array.prototype.slice.call(document.querySelectorAll('[data-quality-btn]')),
      toast: document.getElementById('toast'),
      replayFade: document.getElementById('replay-fade')
    };

    this._bindThemeSwitcher();
    this._bindPopoverLifecycle();
    this._bindControls();
    this._initDebugControls();
    this.setCopy(this._copy);
    this.setTheme('gingerbread', true);
    this.setPanoramaState(false);
    this.setMusicState(false);
    this.updateTitle(0, true);
    this.updateBlessing(0, true, 0);
  }

  UIController.prototype._bindThemeSwitcher = function () {
    var self = this;
    var DawnUI = CC.DawnUI;
    if (DawnUI && typeof DawnUI.attachGooeyTabs === 'function' &&
        this._els.themeCapsule && this._els.themeSlider && this._els.themeBtns.length) {
      this._gooeyTabs = DawnUI.attachGooeyTabs(
        this._els.themeCapsule,
        this._els.themeSlider,
        this._els.themeBtns,
        function (id, btn) {
          if (!id || !CC.THEMES || !CC.THEMES[id]) return;
          self.setTheme(id, false);
          if (typeof self._cb.onThemeChange === 'function') {
            self._cb.onThemeChange(id);
          }
          if (DawnUI && typeof DawnUI.burstStarSpark === 'function') {
            DawnUI.burstStarSpark(btn);
          }
          self.showToast(id === 'strawberry' ? '已切换至草莓云朵' : '已切换至奶油姜饼');
        }
      );
      return;
    }

    for (var i = 0; i < this._els.themeBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-theme-btn');
          if (!id || !CC.THEMES[id]) return;
          self.setTheme(id, false);
          if (typeof self._cb.onThemeChange === 'function') {
            self._cb.onThemeChange(id);
          }
        });
      })(this._els.themeBtns[i]);
    }
  };

  UIController.prototype.setTheme = function (themeId, silent) {
    var id = CC.THEMES && CC.THEMES[themeId] ? themeId : 'gingerbread';
    this._themeId = id;
    if (document.body) {
      document.body.setAttribute('data-theme', id);
    }
    for (var i = 0; i < this._els.themeBtns.length; i++) {
      var btn = this._els.themeBtns[i];
      var active = btn.getAttribute('data-theme-btn') === id;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.classList.toggle('is-active', active);
    }
    if (this._gooeyTabs && typeof this._gooeyTabs.sync === 'function') {
      this._gooeyTabs.sync(id, !!silent);
    } else if (this._els.themeSlider) {
      this._els.themeSlider.style.transform = id === 'strawberry' ? 'translateX(100%)' : 'translateX(0)';
    }
    if (this._glowFader && typeof this._glowFader.sync === 'function') {
      this._glowFader.sync();
    }
    if (this._snowFader && typeof this._snowFader.sync === 'function') {
      this._snowFader.sync();
    }
  };

  UIController.prototype.closeTopLayer = function (element) {
    var self = this;
    if (!element) return Promise.resolve();
    if (!isPopoverOpen(element)) return Promise.resolve();

    var finishClose = function () {
      if (typeof element.hidePopover === 'function') {
        try {
          element.hidePopover();
        } catch (_err) {
          element.classList.remove('is-open');
        }
      } else {
        element.classList.remove('is-open');
        if (document.body) {
          document.body.classList.remove('is-popover-open');
        }
      }
      if (self._els.settingsBtn && typeof self._els.settingsBtn.focus === 'function') {
        try {
          self._els.settingsBtn.focus({ preventScroll: true });
        } catch (_e) {
          self._els.settingsBtn.focus();
        }
      }
    };

    if (!supportsTopLayerExit()) {
      element.setAttribute('data-closing', '');
      var animations = typeof element.getAnimations === 'function'
        ? element.getAnimations({ subtree: true })
        : [];
      if (animations.length > 0) {
        return Promise.race([
          Promise.allSettled(animations.map(function (a) { return a.finished; })),
          new Promise(function (resolve) { global.setTimeout(resolve, 2000); })
        ]).then(function () {
          if (!element.hasAttribute('data-closing')) return;
          element.removeAttribute('data-closing');
          finishClose();
        });
      }
      element.removeAttribute('data-closing');
    }

    finishClose();
    return Promise.resolve();
  };

  UIController.prototype._onPopoverOpened = function () {
    var DawnUI = CC.DawnUI;
    if (DawnUI && typeof DawnUI.swingBell === 'function' && this._els.settingsBtn) {
      var bellIcon = this._els.settingsBtn.querySelector('.dawn-bell-icon, .hud-icon');
      if (bellIcon) DawnUI.swingBell(bellIcon);
    }
    if (this._glowFader && typeof this._glowFader.sync === 'function') {
      this._glowFader.sync();
    }
    if (this._snowFader && typeof this._snowFader.sync === 'function') {
      this._snowFader.sync();
    }
  };

  UIController.prototype.openSettings = function () {
    if (!CC.DEBUG) return;
    var popover = this._els.settingsPopover;
    if (!popover || popover.hidden) return;
    popover.removeAttribute('data-closing');
    if (isPopoverOpen(popover)) return;
    if (typeof popover.showPopover === 'function') {
      try {
        popover.showPopover();
        return;
      } catch (_err) {
        // Fallback below if showPopover fails.
      }
    }
    popover.classList.add('is-open');
    if (document.body) {
      document.body.classList.add('is-popover-open');
    }
    this._onPopoverOpened();
  };

  UIController.prototype.closeSettings = function () {
    return this.closeTopLayer(this._els.settingsPopover);
  };

  UIController.prototype._bindPopoverLifecycle = function () {
    var self = this;
    var popover = this._els.settingsPopover;
    var closeBtn = this._els.popoverCloseBtn;
    var settingsBtn = this._els.settingsBtn;

    if (popover) {
      popover.addEventListener('toggle', function (e) {
        var open = e && e.newState ? e.newState === 'open' : isPopoverOpen(popover);
        if (open) {
          popover.removeAttribute('data-closing');
        }
        if (document.body) {
          document.body.classList.toggle('is-popover-open', open);
        }
        if (settingsBtn) {
          settingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
        if (open) {
          self._onPopoverOpened();
        }
      });
    }

    if (closeBtn && popover) {
      closeBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        self.closeTopLayer(popover);
      });
    }

    if (settingsBtn && popover) {
      if (!CC.DEBUG) {
        settingsBtn.hidden = true;
        popover.hidden = true;
        return;
      }
      var hasNativePopoverTarget = settingsBtn.hasAttribute('popovertarget') &&
        typeof HTMLElement !== 'undefined' &&
        Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'popover');
      var hasNativeCommand = settingsBtn.hasAttribute('commandfor') &&
        typeof HTMLButtonElement !== 'undefined' &&
        'commandForElement' in HTMLButtonElement.prototype;

      if (!hasNativePopoverTarget && !hasNativeCommand) {
        settingsBtn.addEventListener('click', function (e) {
          e.preventDefault();
          if (isPopoverOpen(popover)) {
            self.closeTopLayer(popover);
          } else {
            self.openSettings();
          }
        });
      }
    }
  };

  UIController.prototype._bindControls = function () {
    var self = this;
    var els = this._els;
    var DawnUI = CC.DawnUI;

    if (els.startBtn) {
      els.startBtn.addEventListener('click', function () {
        if (DawnUI && typeof DawnUI.burstStarSpark === 'function') {
          DawnUI.burstStarSpark(els.startBtn);
        }
        if (typeof self._cb.onStart === 'function') {
          self._cb.onStart();
        }
      });
    }

    var bindClick = function (el, fn) {
      if (!el || typeof fn !== 'function') return;
      el.addEventListener('click', function () {
        fn();
      });
    };

    if (DawnUI && typeof DawnUI.attachSquashPlay === 'function' && els.musicBtn) {
      this._squashMusic = DawnUI.attachSquashPlay(els.musicBtn);
    }

    bindClick(els.musicBtn, function () {
      if (DawnUI && typeof DawnUI.triggerSquash === 'function') {
        DawnUI.triggerSquash(els.musicBtn);
      } else if (self._squashMusic && typeof self._squashMusic.trigger === 'function') {
        self._squashMusic.trigger();
      }
      if (typeof self._cb.onToggleMusic === 'function') self._cb.onToggleMusic();
    });

    bindClick(els.panoramaBtn, function () {
      if (DawnUI && typeof DawnUI.burstStarSpark === 'function') {
        DawnUI.burstStarSpark(els.panoramaBtn);
      }
      if (typeof self._cb.onTogglePanorama === 'function') self._cb.onTogglePanorama();
    });
    bindClick(els.popoverPanoramaBtn, function () {
      if (DawnUI && typeof DawnUI.burstStarSpark === 'function') {
        DawnUI.burstStarSpark(els.popoverPanoramaBtn);
      }
      if (typeof self._cb.onTogglePanorama === 'function') self._cb.onTogglePanorama();
    });

    bindClick(els.replayBtn, function () {
      if (typeof self._cb.onReplay === 'function') self._cb.onReplay();
    });
    bindClick(els.popoverReplayBtn, function () {
      self.closeSettings();
      if (typeof self._cb.onReplay === 'function') self._cb.onReplay();
    });

    if (els.glowSlider) {
      if (DawnUI && typeof DawnUI.attachWaveFader === 'function') {
        this._glowFader = DawnUI.attachWaveFader(els.glowSlider, {
          formatValue: function (v) { return v.toFixed(2); }
        });
      }
      var syncGlow = function () {
        var val = parseFloat(els.glowSlider.value);
        if (isNaN(val)) val = 1.5;
        if (els.glowValue) {
          els.glowValue.textContent = val.toFixed(2);
        }
        if (typeof self._cb.onGlowChange === 'function') {
          self._cb.onGlowChange(val);
        }
      };
      els.glowSlider.addEventListener('input', syncGlow);
    }

    if (els.snowSlider) {
      if (DawnUI && typeof DawnUI.attachWaveFader === 'function') {
        this._snowFader = DawnUI.attachWaveFader(els.snowSlider, {
          formatValue: function (v) { return v.toFixed(2); }
        });
      }
      var syncSnow = function () {
        var val = parseFloat(els.snowSlider.value);
        if (isNaN(val)) val = 1.8;
        if (els.snowValue) {
          els.snowValue.textContent = val.toFixed(2);
        }
        if (typeof self._cb.onSnowChange === 'function') {
          self._cb.onSnowChange(val);
        }
      };
      els.snowSlider.addEventListener('input', syncSnow);
    }

    for (var i = 0; i < els.qualityBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var q = btn.getAttribute('data-quality-btn');
          if (!q || !CC.QUALITY[q]) return;
          self.setQualityState(q);
          if (typeof self._cb.onQualityChange === 'function') {
            self._cb.onQualityChange(q);
          }
        });
      })(els.qualityBtns[i]);
    }
  };

  UIController.prototype._initDebugControls = function () {
    var host = this._els.debugHost;
    if (!CC.DEBUG) {
      if (document.body) {
        document.body.classList.remove('is-debug');
      }
      if (this._els.settingsBtn) {
        this._els.settingsBtn.hidden = true;
      }
      if (this._els.settingsPopover) {
        this._els.settingsPopover.hidden = true;
      }
      if (host) {
        host.textContent = '';
      }
      return;
    }

    if (document.body) {
      document.body.classList.add('is-debug');
    }
    if (this._els.settingsBtn) {
      this._els.settingsBtn.hidden = false;
    }
    if (this._els.settingsPopover) {
      this._els.settingsPopover.hidden = false;
    }
    if (!host) return;

    var self = this;
    host.textContent = '';

    var section = document.createElement('section');
    section.className = 'debug-section';

    var heading = document.createElement('div');
    heading.className = 'control-label-row';
    var headingText = document.createElement('span');
    headingText.className = 'control-label-text';
    headingText.textContent = '调试控制台 (?debug=1)';
    heading.appendChild(headingText);
    section.appendChild(heading);

    // Header input
    var headerField = document.createElement('label');
    headerField.className = 'debug-field';
    var headerSpan = document.createElement('span');
    headerSpan.textContent = '祝福抬头';
    var headerInput = document.createElement('input');
    headerInput.type = 'text';
    headerInput.id = 'debug-header-input';
    headerInput.value = this._copy.header;
    headerField.appendChild(headerSpan);
    headerField.appendChild(headerInput);
    section.appendChild(headerField);

    // Body textarea
    var bodyField = document.createElement('label');
    bodyField.className = 'debug-field';
    var bodySpan = document.createElement('span');
    bodySpan.textContent = '祝福正文';
    var bodyTextarea = document.createElement('textarea');
    bodyTextarea.id = 'debug-body-input';
    bodyTextarea.rows = 4;
    bodyTextarea.value = this._copy.body;
    bodyField.appendChild(bodySpan);
    bodyField.appendChild(bodyTextarea);
    section.appendChild(bodyField);

    // Sky particle text input
    var skyField = document.createElement('label');
    skyField.className = 'debug-field';
    var skySpan = document.createElement('span');
    skySpan.textContent = '空中四字文字';
    var skyInput = document.createElement('input');
    skyInput.type = 'text';
    skyInput.id = 'debug-skytext-input';
    skyInput.maxLength = 8;
    skyInput.value = this._copy.skyText;
    skyField.appendChild(skySpan);
    skyField.appendChild(skyInput);
    section.appendChild(skyField);

    // Apply / Reset buttons
    var btnRow = document.createElement('div');
    btnRow.className = 'popover-actions';

    var applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'popover-action-btn';
    applyBtn.textContent = '应用文案';
    applyBtn.addEventListener('click', function () {
      var updated = normalizeCopy({
        header: headerInput.value,
        body: bodyTextarea.value,
        skyText: skyInput.value
      });
      self.setCopy(updated);
      if (typeof self._cb.onCopyChange === 'function') {
        self._cb.onCopyChange(updated);
      }
      self.showToast('已更新祝福文案');
    });

    var resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'popover-action-btn';
    resetBtn.textContent = '恢复默认';
    resetBtn.addEventListener('click', function () {
      var def = normalizeCopy(CC.DEFAULT_COPY);
      headerInput.value = def.header;
      bodyTextarea.value = def.body;
      skyInput.value = def.skyText;
      self.setCopy(def);
      if (typeof self._cb.onCopyChange === 'function') {
        self._cb.onCopyChange(def);
      }
      self.showToast('已恢复默认文案');
    });

    btnRow.appendChild(applyBtn);
    btnRow.appendChild(resetBtn);
    section.appendChild(btnRow);

    // Timeline quick-jump buttons
    var jumpLabelRow = document.createElement('div');
    jumpLabelRow.className = 'control-label-row';
    var jumpLabel = document.createElement('span');
    jumpLabel.className = 'control-label-text';
    jumpLabel.textContent = '时间轴快速跳转';
    jumpLabelRow.appendChild(jumpLabel);
    section.appendChild(jumpLabelRow);

    var jumpRow = document.createElement('div');
    jumpRow.className = 'debug-jump-grid';
    var jumps = [
      { label: '星愿星', t: 1.2 },
      { label: '亮灯', t: 4.95 },
      { label: '星冠', t: 7.4 },
      { label: '祝福', t: 16.2 },
      { label: '全景烟花', t: 24.15 },
      { label: '粒子文字', t: 28.2 }
    ];
    for (var j = 0; j < jumps.length; j++) {
      (function (item) {
        var jBtn = document.createElement('button');
        jBtn.type = 'button';
        jBtn.textContent = item.label;
        jBtn.addEventListener('click', function () {
          if (typeof self._cb.onSeek === 'function') {
            self._cb.onSeek(item.t);
          }
        });
        jumpRow.appendChild(jBtn);
      })(jumps[j]);
    }
    section.appendChild(jumpRow);

    host.appendChild(section);
  };

  UIController.prototype.setCopy = function (copy) {
    this._copy = normalizeCopy(copy);
    this._chars = [];

    var headerEl = this._els.blessingHeader;
    var bodyEl = this._els.blessingBody;

    var appendChars = function (parent, text, list) {
      var chars = Array.from(String(text || ''));
      for (var i = 0; i < chars.length; i++) {
        var ch = chars[i];
        var span = document.createElement('span');
        if (ch === ' ' || ch === '\t') {
          span.className = 'blessing-char is-space';
          span.textContent = '\u00A0';
        } else {
          span.className = 'blessing-char';
          span.textContent = ch;
        }
        parent.appendChild(span);
        list.push(span);
      }
    };

    if (headerEl) {
      headerEl.textContent = '';
      if (!this._copy.header.trim()) {
        headerEl.hidden = true;
        headerEl.style.display = 'none';
      } else {
        headerEl.hidden = false;
        headerEl.style.display = '';
        appendChars(headerEl, this._copy.header, this._chars);
      }
    }

    if (bodyEl) {
      bodyEl.textContent = '';
      var lines = this._copy.body.split(/\r?\n/);
      for (var l = 0; l < lines.length; l++) {
        var line = lines[l];
        var p = document.createElement('p');
        var trimmed = line.trim();
        p.className = trimmed.indexOf('——') === 0 ? 'blessing-line blessing-sign' : 'blessing-line';
        if (!trimmed) {
          p.className += ' is-empty';
        } else {
          appendChars(p, line, this._chars);
        }
        bodyEl.appendChild(p);
      }
    }
  };

  UIController.prototype.getCopy = function () {
    return {
      header: this._copy.header,
      body: this._copy.body,
      skyText: this._copy.skyText
    };
  };

  UIController.prototype.updateTitle = function (storyTime, isIdle) {
    var block = this._els.titleBlock;
    if (!block) return;
    var TL = CC.TIMELINE || {};
    var titleIn = typeof TL.TITLE_IN === 'number' ? TL.TITLE_IN : 9.96;
    var show = !isIdle && storyTime >= titleIn;
    block.classList.toggle('is-visible', show);
    block.setAttribute('aria-hidden', show ? 'false' : 'true');
  };

  UIController.prototype.updateBlessing = function (storyTime, forceHide, panoramaBlend) {
    var card = this._els.blessingCard;
    if (!card) return;

    var TL = CC.TIMELINE || {};
    var blessingIn = typeof TL.BLESSING_IN === 'number' ? TL.BLESSING_IN : 10.60;
    var revealEnd = typeof TL.BLESSING_REVEAL_END === 'number' ? TL.BLESSING_REVEAL_END : 15.80;

    var popoverOpen = document.body ? document.body.classList.contains('is-popover-open') : false;
    var inWindow = !forceHide && storyTime >= 10.55;

    if (!inWindow || popoverOpen) {
      card.classList.remove('is-visible', 'is-exiting');
      card.style.opacity = '0';
      card.style.pointerEvents = 'none';
      card.style.setProperty('--blessing-float-y', '0px');
      card.setAttribute('aria-hidden', 'true');
      if (forceHide || storyTime < 10.55) {
        for (var r = 0; r < this._chars.length; r++) {
          this._chars[r].classList.remove('is-in');
        }
      }
      return;
    }

    var total = this._chars.length;
    var revealCount = 0;
    if (storyTime >= revealEnd) {
      revealCount = total;
    } else if (storyTime >= blessingIn) {
      var p = M.clamp((storyTime - blessingIn) / Math.max(0.01, revealEnd - blessingIn), 0, 1);
      revealCount = Math.floor(p * total + 0.0001);
    }

    for (var i = 0; i < total; i++) {
      this._chars[i].classList.toggle('is-in', i < revealCount);
    }

    var pb = M.clamp(
      typeof panoramaBlend === 'number' ? panoramaBlend : (this._isPanorama ? 1 : 0),
      0,
      1
    );
    var viewAlpha = 1 - M.smoothstep(0.06, 0.55, pb);
    var inAlpha = M.smoothstep(10.55, 10.85, storyTime);
    var finalAlpha = inAlpha * viewAlpha;
    var floatY = -14 * pb;

    card.classList.remove('is-exiting');
    card.classList.toggle('is-visible', finalAlpha > 0.01);
    card.style.setProperty('--blessing-float-y', floatY.toFixed(2) + 'px');
    card.style.opacity = finalAlpha.toFixed(4);
    card.style.pointerEvents = finalAlpha > 0.5 ? 'auto' : 'none';
    card.setAttribute('aria-hidden', finalAlpha > 0.02 ? 'false' : 'true');
  };

  UIController.prototype.setIdle = function (isIdle) {
    var idle = !!isIdle;
    if (document.body) {
      document.body.classList.toggle('is-idle', idle);
      document.body.classList.toggle('is-started', !idle);
    }
    if (this._els.introOverlay) {
      this._els.introOverlay.classList.toggle('is-hidden', !idle);
      this._els.introOverlay.setAttribute('aria-hidden', idle ? 'false' : 'true');
    }
  };

  UIController.prototype.setPanoramaState = function (isPanorama) {
    this._isPanorama = !!isPanorama;
    if (document.body) {
      document.body.classList.toggle('is-panorama', this._isPanorama);
    }
    var label = this._isPanorama ? '返回近景' : '童话全景';
    var btns = [this._els.panoramaBtn, this._els.popoverPanoramaBtn];
    for (var i = 0; i < btns.length; i++) {
      var btn = btns[i];
      if (!btn) continue;
      btn.setAttribute('aria-pressed', this._isPanorama ? 'true' : 'false');
      btn.classList.toggle('is-active', this._isPanorama);
      setButtonLabel(btn, label);
    }
  };

  UIController.prototype.setMusicState = function (isMuted) {
    var btn = this._els.musicBtn;
    if (!btn) return;
    btn.classList.toggle('is-muted', !!isMuted);
    btn.setAttribute('aria-pressed', isMuted ? 'false' : 'true');
  };

  UIController.prototype.updateEQ = function (bars) {
    var eqBars = this._els.eqBars;
    if (!eqBars || !eqBars.length) return;
    var stagger = [0.45, 0.85, 0.62, 0.78];
    var arr = Array.isArray(bars) ? bars : stagger;
    var isMuted = this._els.musicBtn && this._els.musicBtn.getAttribute('aria-pressed') === 'false';
    for (var i = 0; i < eqBars.length; i++) {
      if (isMuted) {
        eqBars[i].style.transform = 'scaleY(0.24)';
        continue;
      }
      var raw = typeof arr[i] === 'number' ? arr[i] : stagger[i % stagger.length];
      var floor = stagger[i % stagger.length] * 0.76;
      var level = M.clamp(Math.max(floor, raw), 0.35, 1.0);
      eqBars[i].style.transform = 'scaleY(' + level.toFixed(3) + ')';
    }
  };

  UIController.prototype.setQualityState = function (qualityId) {
    var btns = this._els.qualityBtns;
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].getAttribute('data-quality-btn') === qualityId;
      btns[i].setAttribute('aria-pressed', active ? 'true' : 'false');
      btns[i].classList.toggle('is-active', active);
    }
  };

  UIController.prototype.setGlow = function (glowVal) {
    if (this._els.glowSlider && typeof glowVal === 'number') {
      this._els.glowSlider.value = String(glowVal);
      if (this._els.glowValue) {
        this._els.glowValue.textContent = glowVal.toFixed(2);
      }
      if (this._glowFader && typeof this._glowFader.sync === 'function') {
        this._glowFader.sync();
      }
    }
  };

  UIController.prototype.setSnow = function (snowVal) {
    if (this._els.snowSlider && typeof snowVal === 'number') {
      this._els.snowSlider.value = String(snowVal);
      if (this._els.snowValue) {
        this._els.snowValue.textContent = snowVal.toFixed(2);
      }
      if (this._snowFader && typeof this._snowFader.sync === 'function') {
        this._snowFader.sync();
      }
    }
  };

  UIController.prototype.setSliderValues = function (glowVal, snowVal) {
    this.setGlow(glowVal);
    this.setSnow(snowVal);
  };

  UIController.prototype.setReplayVeil = function (opacity) {
    var el = this._els.replayFade;
    if (!el) return;
    var o = M.clamp(opacity, 0, 1);
    el.style.opacity = String(o);
    el.classList.toggle('is-active', o > 0.01);
  };

  UIController.prototype.showToast = function (message, opts) {
    var DawnUI = CC.DawnUI;
    if (DawnUI && typeof DawnUI.pushToast === 'function') {
      var normalizedOpts = typeof opts === 'number' ? { duration: opts } : (opts || {});
      DawnUI.pushToast(message, normalizedOpts);
      return;
    }

    var toast = this._els.toast;
    if (!toast) return;
    var durationMs = typeof opts === 'number'
      ? opts
      : (opts && typeof opts.duration === 'number' ? opts.duration : 2400);
    toast.textContent = message;
    toast.classList.add('is-visible');
    if (this._toastTimer) {
      global.clearTimeout(this._toastTimer);
    }
    this._toastTimer = global.setTimeout(function () {
      toast.classList.remove('is-visible');
    }, durationMs);
  };

  CC.UIController = UIController;
})(typeof window !== 'undefined' ? window : globalThis);
