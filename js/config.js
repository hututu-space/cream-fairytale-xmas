(function (global) {
  'use strict';

  var VERSION = '20261225j';

  var DEFAULTS = {
    glow: 1.50,
    snow: 1.80,
    quality: 'high'
  };

  var DEBUG = (function () {
    try {
      if (typeof window !== 'undefined' && window.location && typeof URLSearchParams !== 'undefined') {
        return new URLSearchParams(window.location.search).get('debug') === '1';
      }
    } catch (_err) {
      // Ignore URL parsing errors in restricted environments.
    }
    return false;
  })();

  // ---------------------------------------------------------------------------
  // Math, Easing, PRNG & Color Helpers
  // ---------------------------------------------------------------------------
  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function invLerp(a, b, v) {
    if (a === b) return 0;
    return clamp((v - a) / (b - a), 0, 1);
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function easeOutCubic(t) {
    t = clamp(t, 0, 1);
    var inv = 1 - t;
    return 1 - inv * inv * inv;
  }

  function easeInOutCubic(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutQuart(t) {
    t = clamp(t, 0, 1);
    var inv = 1 - t;
    return 1 - inv * inv * inv * inv;
  }

  function easeInOutQuart(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
  }

  function easeOutQuint(t) {
    t = clamp(t, 0, 1);
    var inv = 1 - t;
    return 1 - inv * inv * inv * inv * inv;
  }

  function easeInOutQuad(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function easeOutBack(t) {
    t = clamp(t, 0, 1);
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var x = t - 1;
    return 1 + c3 * x * x * x + c1 * x * x;
  }

  function easeInOutSine(t) {
    t = clamp(t, 0, 1);
    return -(Math.cos(Math.PI * t) - 1) / 2;
  }

  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function seededRng(seed) {
    var s = (seed >>> 0) || 1;
    return function next() {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex) {
    if (Array.isArray(hex)) {
      return [hex[0] | 0, hex[1] | 0, hex[2] | 0];
    }
    var clean = String(hex || '#000000').replace('#', '').trim();
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    var num = parseInt(clean, 16);
    if (isNaN(num)) return [0, 0, 0];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function rgbToHex(rgb) {
    var r = clamp(Math.round(rgb[0]), 0, 255).toString(16);
    var g = clamp(Math.round(rgb[1]), 0, 255).toString(16);
    var b = clamp(Math.round(rgb[2]), 0, 255).toString(16);
    return '#' + (r.length < 2 ? '0' + r : r) + (g.length < 2 ? '0' + g : g) + (b.length < 2 ? '0' + b : b);
  }

  function rgbCss(rgb) {
    return 'rgb(' + Math.round(rgb[0]) + ',' + Math.round(rgb[1]) + ',' + Math.round(rgb[2]) + ')';
  }

  function rgba(color, alpha) {
    var rgb = Array.isArray(color) ? color : hexToRgb(color);
    var a = clamp(alpha === undefined ? 1 : alpha, 0, 1);
    return 'rgba(' + Math.round(rgb[0]) + ',' + Math.round(rgb[1]) + ',' + Math.round(rgb[2]) + ',' + a.toFixed(4) + ')';
  }

  function lerpRgb(rgbA, rgbB, t) {
    var u = clamp(t, 0, 1);
    return [
      Math.round(rgbA[0] + (rgbB[0] - rgbA[0]) * u),
      Math.round(rgbA[1] + (rgbB[1] - rgbA[1]) * u),
      Math.round(rgbA[2] + (rgbB[2] - rgbA[2]) * u)
    ];
  }

  function lerpHex(hexA, hexB, t) {
    return rgbToHex(lerpRgb(hexToRgb(hexA), hexToRgb(hexB), t));
  }

  function lerpPalette(palA, palB, t) {
    var u = clamp(t, 0, 1);
    if (!Array.isArray(palA) || !Array.isArray(palB)) {
      return [];
    }
    var len = Math.min(palA.length, palB.length);
    var out = new Array(len);
    for (var i = 0; i < len; i++) {
      var a = palA[i];
      var b = palB[i];
      if (typeof a === 'string' && typeof b === 'string') {
        out[i] = lerpHex(a, b, u);
      } else if (Array.isArray(a) && Array.isArray(b)) {
        out[i] = lerpRgb(a, b, u);
      } else {
        out[i] = u < 0.5 ? a : b;
      }
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Default Copy
  // ---------------------------------------------------------------------------
  var DEFAULT_COPY = {
    header: '',
    body: [
      '圣诞快乐呀，',
      '愿今晚飘落的每一片雪花，',
      '都替我捎去一份恰到好处的温柔。',
      '愿你冬夜有暖灯可依，岁末有欢喜相伴，',
      '往后的每一个日子，都如童话般明亮香甜。'
    ].join('\n'),
    skyText: '圣诞快乐'
  };

  // ---------------------------------------------------------------------------
  // Themes & Recursive RGB / Theme Interpolation
  // ---------------------------------------------------------------------------
  function isHexColor(val) {
    return typeof val === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val);
  }

  function buildRgbTree(node) {
    if (isHexColor(node)) {
      return hexToRgb(node);
    }
    if (Array.isArray(node)) {
      var arr = new Array(node.length);
      for (var i = 0; i < node.length; i++) {
        arr[i] = buildRgbTree(node[i]);
      }
      return arr;
    }
    if (node && typeof node === 'object') {
      var out = {};
      var keys = Object.keys(node);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        if (key === 'rgb' || key === 'id' || key === 'name' || key === 'label') continue;
        out[key] = buildRgbTree(node[key]);
      }
      return out;
    }
    return node;
  }

  function prepareTheme(rawTheme) {
    var copy = {};
    var keys = Object.keys(rawTheme);
    for (var i = 0; i < keys.length; i++) {
      copy[keys[i]] = rawTheme[keys[i]];
    }
    copy.rgb = buildRgbTree(rawTheme);
    return copy;
  }

  function lerpThemeNode(nodeA, nodeB, t) {
    if (isHexColor(nodeA) && isHexColor(nodeB)) {
      return lerpHex(nodeA, nodeB, t);
    }
    if (Array.isArray(nodeA) && Array.isArray(nodeB)) {
      var len = Math.min(nodeA.length, nodeB.length);
      var arr = new Array(len);
      for (var i = 0; i < len; i++) {
        arr[i] = lerpThemeNode(nodeA[i], nodeB[i], t);
      }
      return arr;
    }
    if (nodeA && nodeB && typeof nodeA === 'object' && typeof nodeB === 'object') {
      var out = {};
      var keys = Object.keys(nodeA);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        if (key === 'rgb') continue;
        out[key] = lerpThemeNode(nodeA[key], nodeB[key], t);
      }
      return out;
    }
    return t < 0.5 ? nodeA : nodeB;
  }

  function lerpTheme(themeA, themeB, t) {
    var u = clamp(t, 0, 1);
    if (!themeA) return themeB;
    if (!themeB) return themeA;
    if (u <= 0) return themeA;
    if (u >= 1) return themeB;
    var blended = lerpThemeNode(themeA, themeB, u);
    blended.id = u < 0.5 ? themeA.id : themeB.id;
    blended.name = u < 0.5 ? themeA.name : themeB.name;
    blended.label = u < 0.5 ? themeA.label : themeB.label;
    blended.rgb = buildRgbTree(blended);
    return blended;
  }

  var THEMES = {
    gingerbread: prepareTheme({
      id: 'gingerbread',
      name: '奶油姜饼',
      label: '奶油姜饼',
      sky: {
        top: '#24344d',
        mid: '#5a5878',
        horizon: '#e8cfb6',
        glow: '#f6dec3'
      },
      nebula: {
        primary: '#f3ddc6',
        secondary: '#9c92b4',
        wisp: '#fbead6'
      },
      moon: {
        core: '#fff5e0',
        halo: '#f6d6a2',
        shadow: '#d9c0a3'
      },
      stars: {
        base: '#fff6e4',
        warm: '#ffe0a6',
        twinkle: '#ffffff'
      },
      foliage: ['#5e7f68', '#466350', '#7c9b82', '#354d3e'],
      frosting: {
        highlight: '#fff6e9',
        mid: '#f4e3cb',
        shadow: '#e4cdb1'
      },
      macarons: [
        '#c85b62',
        '#e8a875',
        '#f9ecd7',
        '#8fb098',
        '#e6be6c',
        '#d88c8c'
      ],
      fairyLights: {
        core: '#ffe9b8',
        halo: '#ffcf7d'
      },
      ribbon: {
        base: '#f7d99c',
        highlight: '#fff0ca',
        shadow: '#d8ad66'
      },
      starTopper: {
        core: '#fff5d6',
        mid: '#f8ca6e',
        rim: '#dc9a3e',
        glow: '#ffdf9a'
      },
      cottage: {
        wall: '#a86c45',
        wallShadow: '#8a5434',
        roof: '#c5885c',
        roofShadow: '#99603b',
        icing: '#fff4e2',
        icingShadow: '#ead6bc',
        windowCore: '#ffe29e',
        windowGlow: '#ffbd5c',
        chimney: '#935938',
        door: '#754428'
      },
      gifts: [
        { box: '#c85b62', ribbon: '#f9ecd7' },
        { box: '#8fb098', ribbon: '#f7d99c' },
        { box: '#e8a875', ribbon: '#fff4e2' },
        { box: '#d88c8c', ribbon: '#e6be6c' },
        { box: '#f4e3cb', ribbon: '#c85b62' }
      ],
      hills: {
        far: '#8f889e',
        mid: '#c6bab8',
        near: '#f5e7d5',
        snowHighlight: '#fff7eb',
        warmBounce: '#fbd9ac',
        shadow: '#b7a9a5'
      },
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
    }),

    strawberry: prepareTheme({
      id: 'strawberry',
      name: '草莓云朵',
      label: '草莓云朵',
      sky: {
        top: '#3b3552',
        mid: '#7c6b8c',
        horizon: '#f5d2ca',
        glow: '#fde1d8'
      },
      nebula: {
        primary: '#f6cdd7',
        secondary: '#b39ec9',
        wisp: '#fde5ea'
      },
      moon: {
        core: '#fff2ea',
        halo: '#f7c9bc',
        shadow: '#dfc0c7'
      },
      stars: {
        base: '#fff4f2',
        warm: '#ffd8cb',
        twinkle: '#ffffff'
      },
      foliage: ['#6d7e82', '#526067', '#8fa0a3', '#414e55'],
      frosting: {
        highlight: '#fff4f6',
        mid: '#f9dce3',
        shadow: '#e8c4ce'
      },
      macarons: [
        '#ee9fb6',
        '#fff6f8',
        '#b9a5d8',
        '#eed296',
        '#f5b89e',
        '#d66e8b'
      ],
      fairyLights: {
        core: '#ffe6dc',
        halo: '#ffc2b2'
      },
      ribbon: {
        base: '#f9d6c8',
        highlight: '#fff0ea',
        shadow: '#dcab9a'
      },
      starTopper: {
        core: '#fff5de',
        mid: '#f6cf8a',
        rim: '#d9a05d',
        glow: '#ffe2ba'
      },
      cottage: {
        wall: '#b07980',
        wallShadow: '#8f5e65',
        roof: '#cc949b',
        roofShadow: '#a66f77',
        icing: '#fff1f4',
        icingShadow: '#edd0d7',
        windowCore: '#ffe8c2',
        windowGlow: '#ffc28a',
        chimney: '#99666e',
        door: '#7c4c54'
      },
      gifts: [
        { box: '#ee9fb6', ribbon: '#fff6f8' },
        { box: '#b9a5d8', ribbon: '#eed296' },
        { box: '#f5b89e', ribbon: '#fff1f4' },
        { box: '#d66e8b', ribbon: '#f9d6c8' },
        { box: '#fff6f8', ribbon: '#ee9fb6' }
      ],
      hills: {
        far: '#9d8ca4',
        mid: '#d5c0c8',
        near: '#fae7ec',
        snowHighlight: '#fff6f8',
        warmBounce: '#fbd3cc',
        shadow: '#c8aeb8'
      },
      snow: ['#fff6f8', '#fbe2ea'],
      fireworks: {
        willow: '#f6dfb0',
        peony: '#f4a8c0',
        chrysanthemum: '#f5be96',
        strobe: '#f2eefc',
        heart: '#f29cae'
      },
      skyText: {
        core: '#fff0d8',
        mid: '#f2c79a',
        shadow: '#da9c7c'
      }
    })
  };

  // ---------------------------------------------------------------------------
  // Real Audio Beats & Story Timeline (seconds)
  // ---------------------------------------------------------------------------
  var BEATS = [
    0.42, 0.96, 1.62, 1.96, 2.96, 3.95, 4.94, 5.71, 6.96, 7.96,
    8.96, 9.96, 10.96, 11.96, 12.94, 13.96, 14.72, 15.98, 16.98, 17.97,
    18.98, 19.97, 20.98, 21.74, 23.96, 24.98, 25.72, 26.46, 27.98, 29.98,
    31.97, 33.97
  ];

  var TIMELINE = {
    ACT1_END: 1.85,
    ACT2_END: 6.96,
    ACT3_END: 9.96,
    ACT4_END: 18.98,
    COTTAGE_LIT: [1.85, 2.25, 2.65],
    TREE_BUILD_START: 1.85,
    TREE_BUILD_END: 6.65,
    LIGHTS_BLOOM: 2.35,
    RIBBON_START: 1.85,
    RIBBON_END: 6.80,
    STAR_IGNITE: 6.96,
    TITLE_IN: 9.96,
    BLESSING_IN: 10.60,
    BLESSING_REVEAL_END: 15.80,
    PANORAMA_SETTLE: 20.55,
    FW_SHOW_START: 20.55,
    FW_SHOW_END: 26.80,
    SKY_TEXT_START: 26.95,
    SKY_TEXT_FULL: 27.98,
    AMBIENT_FW_START: 29.98,
    AMBIENT_FW_INTERVAL: 4.00
  };

  // ---------------------------------------------------------------------------
  // Choreographed Fireworks Waves (Act 3 intro + Act 5 dual-wing panorama)
  // ---------------------------------------------------------------------------
  var FW_WAVES = [
    // Act 3 Intro Pair (launch 7.02, burst 7.96 & 8.46)
    {
      id: 'act3-intro-left',
      act: 3,
      wave: 0,
      launchTime: 7.02,
      burstTime: 7.96,
      shells: [
        { side: 'left', xNorm: 0.24, yNorm: 0.27, type: 'willow', colorKey: 'willow', scale: 0.92 }
      ]
    },
    {
      id: 'act3-intro-right',
      act: 3,
      wave: 0,
      launchTime: 7.02,
      burstTime: 8.46,
      shells: [
        { side: 'right', xNorm: 0.76, yNorm: 0.25, type: 'peony', colorKey: 'peony', scale: 0.92 }
      ]
    },

    // Act 5 Wave 1: twin willow + outer peony (4 shells)
    {
      id: 'act5-wave-1',
      act: 5,
      wave: 1,
      launchTime: 20.55,
      burstTime: 21.74,
      shells: [
        { side: 'left', xNorm: 0.20, yNorm: 0.25, type: 'willow', colorKey: 'willow', scale: 1.06 },
        { side: 'left-outer', xNorm: 0.12, yNorm: 0.30, type: 'peony', colorKey: 'peony', scale: 0.88 },
        { side: 'right', xNorm: 0.80, yNorm: 0.25, type: 'willow', colorKey: 'willow', scale: 1.06 },
        { side: 'right-outer', xNorm: 0.88, yNorm: 0.30, type: 'peony', colorKey: 'peony', scale: 0.88 }
      ]
    },

    // Act 5 Wave 2: peony + mid willow + outer strobe (6 shells)
    {
      id: 'act5-wave-2',
      act: 5,
      wave: 2,
      launchTime: 21.65,
      burstTime: 22.88,
      shells: [
        { side: 'left', xNorm: 0.22, yNorm: 0.22, type: 'peony', colorKey: 'peony', scale: 1.06 },
        { side: 'left-mid', xNorm: 0.31, yNorm: 0.28, type: 'willow', colorKey: 'willow', scale: 0.86 },
        { side: 'left-outer', xNorm: 0.13, yNorm: 0.31, type: 'strobe', colorKey: 'strobe', scale: 0.82 },
        { side: 'right', xNorm: 0.78, yNorm: 0.22, type: 'peony', colorKey: 'peony', scale: 1.06 },
        { side: 'right-mid', xNorm: 0.69, yNorm: 0.28, type: 'willow', colorKey: 'willow', scale: 0.86 },
        { side: 'right-outer', xNorm: 0.87, yNorm: 0.31, type: 'strobe', colorKey: 'strobe', scale: 0.82 }
      ]
    },

    // Act 5 Wave 3: heart + inner chrysanthemum + outer willow (6 shells)
    {
      id: 'act5-wave-3',
      act: 5,
      wave: 3,
      launchTime: 22.72,
      burstTime: 23.96,
      shells: [
        { side: 'left', xNorm: 0.21, yNorm: 0.23, type: 'heart', colorKey: 'heart', scale: 1.08 },
        { side: 'left-inner', xNorm: 0.31, yNorm: 0.29, type: 'chrysanthemum', colorKey: 'chrysanthemum', scale: 0.88 },
        { side: 'left-outer', xNorm: 0.12, yNorm: 0.28, type: 'willow', colorKey: 'willow', scale: 0.90 },
        { side: 'right', xNorm: 0.79, yNorm: 0.23, type: 'heart', colorKey: 'heart', scale: 1.08 },
        { side: 'right-inner', xNorm: 0.69, yNorm: 0.29, type: 'chrysanthemum', colorKey: 'chrysanthemum', scale: 0.88 },
        { side: 'right-outer', xNorm: 0.88, yNorm: 0.28, type: 'willow', colorKey: 'willow', scale: 0.90 }
      ]
    },

    // Act 5 Wave 4: chrysanthemum + outer peony + mid strobe (6 shells)
    {
      id: 'act5-wave-4',
      act: 5,
      wave: 4,
      launchTime: 24.05,
      burstTime: 25.25,
      shells: [
        { side: 'left', xNorm: 0.21, yNorm: 0.21, type: 'chrysanthemum', colorKey: 'chrysanthemum', scale: 1.10 },
        { side: 'left-outer', xNorm: 0.12, yNorm: 0.29, type: 'peony', colorKey: 'peony', scale: 0.92 },
        { side: 'left-mid', xNorm: 0.31, yNorm: 0.27, type: 'strobe', colorKey: 'strobe', scale: 0.84 },
        { side: 'right', xNorm: 0.79, yNorm: 0.21, type: 'chrysanthemum', colorKey: 'chrysanthemum', scale: 1.10 },
        { side: 'right-outer', xNorm: 0.88, yNorm: 0.29, type: 'peony', colorKey: 'peony', scale: 0.92 },
        { side: 'right-mid', xNorm: 0.69, yNorm: 0.27, type: 'strobe', colorKey: 'strobe', scale: 0.84 }
      ]
    },

    // Act 5 Wave 5: grand multi-wing finale salvo (8 shells)
    {
      id: 'act5-wave-5',
      act: 5,
      wave: 5,
      launchTime: 25.10,
      burstTime: 26.42,
      shells: [
        { side: 'left-outer', xNorm: 0.12, yNorm: 0.26, type: 'willow', colorKey: 'willow', scale: 1.12 },
        { side: 'left-mid', xNorm: 0.22, yNorm: 0.20, type: 'peony', colorKey: 'peony', scale: 1.06 },
        { side: 'left-inner', xNorm: 0.31, yNorm: 0.28, type: 'chrysanthemum', colorKey: 'chrysanthemum', scale: 0.90 },
        { side: 'left-high', xNorm: 0.17, yNorm: 0.16, type: 'strobe', colorKey: 'strobe', scale: 0.80 },
        { side: 'right-outer', xNorm: 0.88, yNorm: 0.26, type: 'willow', colorKey: 'willow', scale: 1.12 },
        { side: 'right-mid', xNorm: 0.78, yNorm: 0.20, type: 'peony', colorKey: 'peony', scale: 1.06 },
        { side: 'right-inner', xNorm: 0.69, yNorm: 0.28, type: 'chrysanthemum', colorKey: 'chrysanthemum', scale: 0.90 },
        { side: 'right-high', xNorm: 0.83, yNorm: 0.16, type: 'strobe', colorKey: 'strobe', scale: 0.80 }
      ]
    }
  ];

  // ---------------------------------------------------------------------------
  // Quality Tiers
  // ---------------------------------------------------------------------------
  var QUALITY = {
    low: {
      maxDpr: 1.25,
      snowScale: 0.55,
      treeDensity: 0.68,
      starCount: 75,
      fwParticleScale: 0.55,
      maxFwParticles: 950
    },
    balanced: {
      maxDpr: 1.75,
      snowScale: 0.85,
      treeDensity: 0.88,
      starCount: 120,
      fwParticleScale: 0.82,
      maxFwParticles: 1650
    },
    high: {
      maxDpr: 2.0,
      snowScale: 1.0,
      treeDensity: 1.0,
      starCount: 170,
      fwParticleScale: 1.0,
      maxFwParticles: 2400
    }
  };

  // ---------------------------------------------------------------------------
  // Public Namespace Export
  // ---------------------------------------------------------------------------
  var CreamChristmas = global.CreamChristmas || {};

  CreamChristmas.VERSION = VERSION;
  CreamChristmas.DEBUG = DEBUG;
  CreamChristmas.DEFAULTS = DEFAULTS;
  CreamChristmas.DEFAULT_COPY = DEFAULT_COPY;
  CreamChristmas.THEMES = THEMES;
  CreamChristmas.lerpTheme = lerpTheme;
  CreamChristmas.BEATS = BEATS;
  CreamChristmas.TIMELINE = TIMELINE;
  CreamChristmas.FW_WAVES = FW_WAVES;
  CreamChristmas.QUALITY = QUALITY;
  CreamChristmas.math = {
    clamp: clamp,
    lerp: lerp,
    invLerp: invLerp,
    smoothstep: smoothstep,
    easeOutCubic: easeOutCubic,
    easeInOutCubic: easeInOutCubic,
    easeOutQuart: easeOutQuart,
    easeInOutQuart: easeInOutQuart,
    easeOutQuint: easeOutQuint,
    easeInOutQuad: easeInOutQuad,
    easeOutBack: easeOutBack,
    easeInOutSine: easeInOutSine,
    hash: hash,
    seededRng: seededRng,
    hexToRgb: hexToRgb,
    rgbToHex: rgbToHex,
    rgbCss: rgbCss,
    rgba: rgba,
    lerpRgb: lerpRgb,
    lerpHex: lerpHex,
    lerpPalette: lerpPalette
  };

  global.CreamChristmas = CreamChristmas;
})(typeof window !== 'undefined' ? window : globalThis);
