(function (global) {
  'use strict';

  var CC = global.CreamChristmas || {};

  var WORLD_TREE_H = 420;
  var FOV = 820;
  var RIBBON_TURNS = 3.6;

  var PASS1_COUNT = 20000;
  var PASS2_COUNT = 6000;
  var TOTAL_PARTICLES = PASS1_COUNT + PASS2_COUNT;
  var FLOATS_PER_PARTICLE = 20;

  var LAYER_SNOW_COLLAR = 0;
  var LAYER_TRUNK = 1;
  var LAYER_CORE = 2;
  var LAYER_BOUGHS = 3;
  var LAYER_MACARONS = 4;
  var LAYER_RIBBON = 5;
  var LAYER_LIGHTS_TIPS = 6;

  var SHAPE_ORB = 0;
  var SHAPE_STAR = 1;
  var SHAPE_NEEDLE = 2;
  var SHAPE_BAUBLE = 3;

  var TREE_META = {
    worldHeight: WORLD_TREE_H,
    fov: FOV,
    aspect: 0.64551,
    totalParticles: TOTAL_PARTICLES,
    pass1Count: PASS1_COUNT,
    pass2Count: PASS2_COUNT,
    ribbonTurns: RIBBON_TURNS
  };

  function fallbackClamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function fallbackLerp(a, b, t) {
    return a + (b - a) * t;
  }

  function fallbackSmoothstep(edge0, edge1, x) {
    var d = edge1 - edge0;
    var t = d === 0 ? 0 : fallbackClamp((x - edge0) / d, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function fallbackEaseOutCubic(t) {
    t = fallbackClamp(t, 0, 1);
    var inv = 1 - t;
    return 1 - inv * inv * inv;
  }

  function fallbackEaseOutBack(t) {
    t = fallbackClamp(t, 0, 1);
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var x = t - 1;
    return 1 + c3 * x * x * x + c1 * x * x;
  }

  function fallbackSeededRng(seed) {
    var s = (seed >>> 0) || 1;
    return function next() {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fallbackHexToRgb(hex) {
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

  function fallbackRgba(rgb, alpha) {
    var a = fallbackClamp(alpha === undefined ? 1 : alpha, 0, 1);
    return 'rgba(' + Math.round(rgb[0]) + ',' + Math.round(rgb[1]) + ',' + Math.round(rgb[2]) + ',' + a.toFixed(4) + ')';
  }

  function fallbackLerpRgb(a, b, t) {
    var u = fallbackClamp(t, 0, 1);
    return [
      Math.round(a[0] + (b[0] - a[0]) * u),
      Math.round(a[1] + (b[1] - a[1]) * u),
      Math.round(a[2] + (b[2] - a[2]) * u)
    ];
  }

  function lerpVec3(a, b, t) {
    var u = fallbackClamp(t, 0, 1);
    return [
      a[0] + (b[0] - a[0]) * u,
      a[1] + (b[1] - a[1]) * u,
      a[2] + (b[2] - a[2]) * u
    ];
  }

  function treeRadiusAt(u) {
    var uc = fallbackClamp(u, 0, 1);
    return Math.max(0, 165.0 * Math.pow(1.0 - uc, 0.92) * (1.0 + 0.085 * Math.sin(uc * Math.PI * 11.0)));
  }

  var VERT_SRC = [
    'precision highp float;',
    '',
    'attribute vec3 aPos;',
    'attribute vec4 aMeta;',
    'attribute vec3 aDir;',
    'attribute vec3 aColorA;',
    'attribute vec3 aColorB;',
    'attribute vec4 aExtra;',
    '',
    'uniform vec2 uRes;',
    'uniform float uDpr;',
    'uniform float uTime;',
    'uniform float uTreeSpin;',
    'uniform float uCamX;',
    'uniform float uCamY;',
    'uniform float uCamZ;',
    'uniform float uFov;',
    'uniform float uWorldScale;',
    'uniform float uVpCx;',
    'uniform float uVpCy;',
    'uniform float uStoryYaw;',
    'uniform float uStoryPitch;',
    'uniform float uFgShiftX;',
    'uniform float uFgShiftY;',
    'uniform float uThemeBlend;',
    'uniform float uBuildProgress;',
    'uniform float uLightsProgress;',
    'uniform float uRibbonProgress;',
    'uniform float uGlowIntensity;',
    'uniform float uBeatPulse;',
    'uniform float uBeatWavePos;',
    'uniform float uBeatWaveAmp;',
    'uniform float uDensityCut;',
    'uniform float uPass;',
    '',
    'varying vec3 vColor;',
    'varying float vAlpha;',
    'varying float vShape;',
    'varying float vAngle;',
    'varying float vFront;',
    '',
    'float quintic(float x) {',
    '  return x * x * x * (x * (x * 6.0 - 15.0) + 10.0);',
    '}',
    '',
    'void main() {',
    '  if (aMeta.w > uDensityCut) {',
    '    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);',
    '    gl_PointSize = 0.0;',
    '    vAlpha = 0.0;',
    '    vShape = aMeta.z;',
    '    vAngle = 0.0;',
    '    vFront = 0.5;',
    '    vColor = vec3(0.0);',
    '    return;',
    '  }',
    '',
    '  float layerId = aExtra.y;',
    '  float ep = 1.0;',
    '  if (layerId < 0.5) {',
    '    float delay0 = 0.02 + aMeta.w * 0.10;',
    '    ep = quintic(clamp((uBuildProgress - delay0) / 0.18, 0.0, 1.0));',
    '  } else {',
    '    float delay = aMeta.y * 0.48 + aMeta.w * 0.20;',
    '    ep = quintic(clamp((uBuildProgress - delay) / 0.32, 0.0, 1.0));',
    '  }',
    '',
    '  float visGate = 1.0;',
    '  if (layerId > 4.5 && layerId < 5.5) {',
    '    float sRib = aExtra.z;',
    '    visGate = smoothstep(0.0, 0.035, uRibbonProgress) * smoothstep(sRib - 0.06, sRib + 0.025, uRibbonProgress);',
    '  } else if (layerId > 5.5 && aExtra.w >= 0.5) {',
    '    visGate = smoothstep(0.0, 0.16, uLightsProgress) * smoothstep(aMeta.y - 0.14, aMeta.y + 0.04, uLightsProgress * 1.12);',
    '  }',
    '',
    '  if (ep <= 0.001 || visGate <= 0.001) {',
    '    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);',
    '    gl_PointSize = 0.0;',
    '    vAlpha = 0.0;',
    '    vShape = aMeta.z;',
    '    vAngle = 0.0;',
    '    vFront = 0.5;',
    '    vColor = vec3(0.0);',
    '    return;',
    '  }',
    '',
    '  float invP = 1.0 - ep;',
    '  float arc = sin(ep * 3.14159265);',
    '  float swirlAng = invP * (2.6 + aMeta.w * 1.8);',
    '  float radExpand = 1.0 + invP * (0.75 + 0.70 * aMeta.w);',
    '  float cSw = cos(swirlAng);',
    '  float sSw = sin(swirlAng);',
    '  float yDrop = (layerId < 0.5) ? (invP * 10.0) : (invP * 42.0 * (0.4 + 0.6 * aMeta.w));',
    '',
    '  vec3 vortexPos = vec3(',
    '    (aPos.x * cSw - aPos.z * sSw) * radExpand,',
    '    aPos.y + yDrop,',
    '    (aPos.x * sSw + aPos.z * cSw) * radExpand',
    '  );',
    '  float curlScale = (layerId < 0.5) ? 5.0 : 22.0;',
    '  vortexPos += arc * vec3(',
    '    sin(aMeta.w * 19.7 + uTime * 1.5),',
    '    cos(aMeta.w * 17.3 - uTime * 1.2),',
    '    sin(aMeta.w * 14.9 + uTime * 1.3)',
    '  ) * curlScale;',
    '',
    '  float windWeight = (layerId < 0.5) ? 0.0 : aMeta.y;',
    '  float wind = sin(uTime * 1.35 + aMeta.y * 4.5 + aMeta.w * 6.28318) * 1.6 * windWeight;',
    '  float windZ = cos(uTime * 1.05 + aMeta.y * 3.8 + aMeta.w * 6.28318) * 0.9 * windWeight;',
    '  vec3 localPos = vortexPos + vec3(wind, 0.0, windZ);',
    '',
    '  float cSp = cos(uTreeSpin);',
    '  float sSp = sin(uTreeSpin);',
    '  float px = localPos.x * cSp + localPos.z * sSp;',
    '  float pz = -localPos.x * sSp + localPos.z * cSp;',
    '  float py = localPos.y;',
    '',
    '  float cosY = cos(uStoryYaw);',
    '  float sinY = sin(uStoryYaw);',
    '  float rx = px * cosY + pz * sinY;',
    '  float rz = -px * sinY + pz * cosY;',
    '',
    '  float dz = max(140.0, uCamZ - rz);',
    '  float pScale = (uFov / dz) * uWorldScale;',
    '  float sx = uVpCx + (rx - uCamX) * pScale + uFgShiftX;',
    '  float sy = uVpCy + (py - uCamY + uStoryPitch * pz * 0.42) * pScale + uFgShiftY;',
    '',
    '  float zNdc = clamp(-rz / 360.0, -0.95, 0.95);',
    '  gl_Position = vec4((sx / uRes.x) * 2.0 - 1.0, 1.0 - (sy / uRes.y) * 2.0, zNdc, 1.0);',
    '',
    '  vFront = smoothstep(-160.0, 160.0, rz);',
    '  vShape = aMeta.z;',
    '',
    '  vAngle = 0.0;',
    '  if (aMeta.z > 1.5 && aMeta.z < 2.5) {',
    '    vec3 d3;',
    '    if (aDir.y <= -0.95) {',
    '      d3 = vec3(0.0, -1.0, 0.0);',
    '    } else {',
    '      float dirAng = aDir.x + swirlAng;',
    '      d3 = vec3(cos(dirAng), aDir.y, sin(dirAng));',
    '    }',
    '    float dpx = d3.x * cSp + d3.z * sSp;',
    '    float dpz = -d3.x * sSp + d3.z * cSp;',
    '    float drx = dpx * cosY + dpz * sinY;',
    '    float drz = -dpx * sinY + dpz * cosY;',
    '    float dz1 = max(140.0, uCamZ - (rz + drz * 8.0));',
    '    float s1 = (uFov / dz1) * uWorldScale;',
    '    float sx1 = uVpCx + ((rx + drx * 8.0) - uCamX) * s1 + uFgShiftX;',
    '    float sy1 = uVpCy + ((py + d3.y * 8.0) - uCamY + uStoryPitch * (pz + dpz * 8.0) * 0.42) * s1 + uFgShiftY;',
    '    vec2 sDir = vec2(sx1 - sx, sy1 - sy);',
    '    if (dot(sDir, sDir) < 1e-6) {',
    '      sDir = vec2(1.0, 0.0);',
    '    }',
    '    vAngle = atan(-sDir.y, sDir.x);',
    '  }',
    '',
    '  vec3 targetCol = mix(aColorA, aColorB, uThemeBlend);',
    '  vec3 depthTint = mix(vec3(0.68, 0.76, 0.78), vec3(1.04, 1.04, 1.01), vFront);',
    '  targetCol *= depthTint;',
    '  vec3 goldDust = mix(vec3(1.00, 0.90, 0.66), vec3(1.00, 0.87, 0.84), uThemeBlend);',
    '  vec3 col = mix(goldDust, targetCol, smoothstep(0.15, 0.85, ep));',
    '',
    '  float emergeAlpha = smoothstep(0.0, 0.18, ep) * visGate;',
    '  float sizeMul = mix(1.22, 1.0, ep);',
    '  float alpha = aExtra.x * emergeAlpha;',
    '',
    '  if (uPass >= 0.5) {',
    '    float twinkleSpeed = (layerId > 4.5 && layerId < 5.5) ? 2.4 : aExtra.z;',
    '    float twinkle = 0.5 + 0.5 * sin(uTime * twinkleSpeed + aDir.z);',
    '    float waveDist = aMeta.y - uBeatWavePos;',
    '    float waveSurge = uBeatWaveAmp * exp(-(waveDist * waveDist) / (2.0 * 0.14 * 0.14));',
    '    float giScale = clamp(uGlowIntensity, 0.55, 1.35);',
    '',
    '    if (layerId > 4.5 && layerId < 5.5) {',
    '      float tipGlow = (uRibbonProgress < 0.99)',
    '        ? exp(-pow((uRibbonProgress - aExtra.z) / 0.045, 2.0)) * 0.35',
    '        : 0.0;',
    '      alpha *= (0.68 + 0.32 * twinkle + tipGlow + 0.16 * uBeatPulse + 0.22 * waveSurge) * giScale;',
    '      sizeMul *= (1.0 + 0.18 * twinkle + tipGlow * 0.32 + 0.14 * waveSurge);',
    '    } else if (layerId > 5.5 && aExtra.w < 0.5) {',
    '      alpha *= (0.52 + 0.48 * pow(twinkle, 1.6) + 0.18 * uBeatPulse + 0.34 * waveSurge) * giScale;',
    '      sizeMul *= (1.0 + 0.24 * twinkle + 0.22 * waveSurge);',
    '    } else {',
    '      alpha *= (0.56 + 0.44 * twinkle + 0.28 * uBeatPulse + 0.42 * waveSurge) * giScale;',
    '      sizeMul *= (1.0 + 0.20 * twinkle + 0.16 * uBeatPulse + 0.30 * waveSurge);',
    '    }',
    '',
    '    alpha = clamp(alpha + arc * 0.08 * visGate, 0.0, 0.34);',
    '    col = min(col + vec3(0.06, 0.05, 0.03) * waveSurge, vec3(0.98, 0.94, 0.88));',
    '  } else {',
    '    if (layerId > 3.5 && layerId < 4.5) {',
    '      sizeMul *= (1.0 + 0.04 * uBeatPulse);',
    '    }',
    '    col = clamp(col, 0.0, 1.0);',
    '    alpha = clamp(alpha, 0.0, 1.0);',
    '  }',
    '',
    '  vColor = col;',
    '  vAlpha = alpha;',
    '  gl_PointSize = clamp(aMeta.x * sizeMul * pScale * uDpr, 1.0, 48.0);',
    '}'
  ].join('\n');

  var FRAG_SRC = [
    'precision highp float;',
    '',
    'uniform float uPass;',
    '',
    'varying vec3 vColor;',
    'varying float vAlpha;',
    'varying float vShape;',
    'varying float vAngle;',
    'varying float vFront;',
    '',
    'void main() {',
    '  if (vAlpha <= 0.002) discard;',
    '',
    '  vec2 uv = vec2(gl_PointCoord.x * 2.0 - 1.0, 1.0 - gl_PointCoord.y * 2.0);',
    '  float r2 = dot(uv, uv);',
    '  if (r2 > 1.0) discard;',
    '',
    '  vec3 col = vColor;',
    '  float mask = 0.0;',
    '',
    '  if (vShape < 0.5) {',
    '    float d = sqrt(r2);',
    '    float core = exp(-r2 * 10.5);',
    '    float halo = exp(-r2 * 3.2) * 0.42;',
    '    mask = clamp(core + halo, 0.0, 1.0) * smoothstep(1.0, 0.72, d);',
    '  } else if (vShape < 1.5) {',
    '    float d = sqrt(r2);',
    '    float ax = abs(uv.x);',
    '    float ay = abs(uv.y);',
    '    float spikeH = exp(-ax * 3.6) * exp(-ay * 18.0);',
    '    float spikeV = exp(-ay * 3.6) * exp(-ax * 18.0);',
    '    float core = exp(-r2 * 16.0) * 0.85;',
    '    mask = clamp(spikeH + spikeV + core, 0.0, 1.0) * smoothstep(1.0, 0.76, d);',
    '  } else if (vShape < 2.5) {',
    '    float ca = cos(vAngle);',
    '    float sa = sin(vAngle);',
    '    vec2 q = vec2(uv.x * ca + uv.y * sa, -uv.x * sa + uv.y * ca);',
    '    float along = abs(q.x);',
    '    float across = abs(q.y) * 11.8;',
    '    float lenMask = smoothstep(0.98, 0.22, along);',
    '    float widMask = exp(-across * across * 0.22) * smoothstep(2.8, 0.45, across);',
    '    mask = lenMask * widMask;',
    '  } else {',
    '    float d = sqrt(r2);',
    '    mask = smoothstep(0.96, 0.76, d);',
    '    float nz = sqrt(max(0.0, 1.0 - r2));',
    '    vec3 n = vec3(uv.x, uv.y, nz);',
    '    vec3 lightDir = normalize(vec3(-0.48, 0.58, 0.66));',
    '    float diff = clamp(dot(n, lightDir), 0.0, 1.0);',
    '    vec3 halfV = normalize(lightDir + vec3(0.0, 0.0, 1.0));',
    '    float spec = pow(max(0.0, dot(n, halfV)), 26.0);',
    '    vec2 specOff = uv - vec2(-0.30, 0.34);',
    '    float crescent = exp(-dot(specOff, specOff) * 14.0) * 0.65;',
    '    float rim = smoothstep(0.55, 0.92, d);',
    '    col = col * (0.62 + 0.44 * diff - 0.18 * rim) + vec3(1.0, 0.98, 0.95) * (spec * 0.58 + crescent * 0.35);',
    '    col = clamp(col, 0.0, 1.0);',
    '  }',
    '',
    '  float a = vAlpha * mask;',
    '  if (uPass < 0.5) {',
    '    if (mask < 0.16 || a < 0.04) discard;',
    '    gl_FragColor = vec4(col * a, a);',
    '  } else {',
    '    if (a < 0.004) discard;',
    '    gl_FragColor = vec4(col * a, a * 0.25);',
    '  }',
    '}'
  ].join('\n');

  function compileShader(gl, type, src) {
    var shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('TreeRenderer shader compile error:', gl.getShaderInfoLog(shader));
      }
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function createProgram(gl, vSrc, fSrc) {
    var vs = compileShader(gl, gl.VERTEX_SHADER, vSrc);
    var fs = compileShader(gl, gl.FRAGMENT_SHADER, fSrc);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return null;
    }
    var prog = gl.createProgram();
    if (!prog) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return null;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('TreeRenderer program link error:', gl.getProgramInfoLog(prog));
      }
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  class TreeRenderer {
    constructor(creamChristmas) {
      this.CC = creamChristmas || global.CreamChristmas || CC || {};
      var m = this.CC.math || {};
      this.m = {
        clamp: m.clamp || fallbackClamp,
        lerp: m.lerp || fallbackLerp,
        smoothstep: m.smoothstep || fallbackSmoothstep,
        easeOutCubic: m.easeOutCubic || fallbackEaseOutCubic,
        easeOutBack: m.easeOutBack || fallbackEaseOutBack,
        seededRng: m.seededRng || fallbackSeededRng,
        hexToRgb: m.hexToRgb || fallbackHexToRgb,
        lerpRgb: m.lerpRgb || fallbackLerpRgb
      };

      this._w = 0;
      this._h = 0;
      this._dpr = 1;
      this._density = 1.0;
      this._lastBuildProgress = 0;

      this._beatWaves = [];
      this._prevBeatPulse = 0;
      this._lastWaveT = -10;
      this._lastRenderT = 0;

      this._particleData = new Float32Array(TOTAL_PARTICLES * FLOATS_PER_PARTICLE);
      this._initParticleData();

      this._glCanvas = null;
      this._gl = null;
      this._glProgram = null;
      this._glBuffer = null;
      this._glAttribs = null;
      this._glUniforms = null;
      this._glOk = false;

      this._initWebGL();
    }

    static computeGrowthScales(buildProgress) {
      var raw = (typeof buildProgress === 'number' && isFinite(buildProgress)) ? buildProgress : 1;
      var growU = fallbackClamp(raw, 0, 1);
      var easeInOutCubic = growU < 0.5
        ? 4 * growU * growU * growU
        : 1 - Math.pow(-2 * growU + 2, 3) / 2;
      var easeOutQuart = 1 - Math.pow(1 - growU, 4);
      var smoothCurve = fallbackLerp(easeInOutCubic, easeOutQuart, 0.55);
      var scaleY = fallbackLerp(0.18, 1.0, smoothCurve);
      var alpha = fallbackSmoothstep(0.0, 0.14, growU);
      return {
        growU: growU,
        curve: smoothCurve,
        scaleX: 1.0,
        scaleY: scaleY,
        alpha: alpha,
        emergenceHeightFrac: smoothCurve
      };
    }

    areImagesReady() {
      return true;
    }

    getParticleStats() {
      return {
        mode: this._glOk ? 'webgl-particles' : 'canvas2d-particles',
        webglActive: !!this._glOk,
        totalParticles: TOTAL_PARTICLES,
        pass1Count: PASS1_COUNT,
        pass2Count: PASS2_COUNT,
        lastBuildProgress: this._lastBuildProgress
      };
    }

    _initParticleData() {
      var data = this._particleData;
      var rng = this.m.seededRng(202612259);
      var clamp = this.m.clamp;
      var lerp = this.m.lerp;
      var idx = 0;

      function pushParticle(px, py, pz, baseSize, uNorm, shape, hash, needleAz, droop, phaseRad, colA, colB, alphaBase, layerId, paramA, extraFlag) {
        var o = idx * FLOATS_PER_PARTICLE;
        data[o + 0] = px;
        data[o + 1] = py;
        data[o + 2] = pz;
        data[o + 3] = baseSize;
        data[o + 4] = uNorm;
        data[o + 5] = shape;
        data[o + 6] = hash;
        data[o + 7] = needleAz;
        data[o + 8] = droop;
        data[o + 9] = phaseRad;
        data[o + 10] = colA[0];
        data[o + 11] = colA[1];
        data[o + 12] = colA[2];
        data[o + 13] = colB[0];
        data[o + 14] = colB[1];
        data[o + 15] = colB[2];
        data[o + 16] = alphaBase;
        data[o + 17] = layerId;
        data[o + 18] = paramA;
        data[o + 19] = extraFlag;
        idx++;
      }

      var i;

      // =========================================================================
      // PASS 1 (20,000 particles): Core -> Trunk -> Snow Collar -> Boughs -> Macarons
      // =========================================================================

      // 1. Velvety Inner Pine Core (3,600 particles)
      var gCoreDark = [0.05, 0.21, 0.12];
      var gCoreMid = [0.12, 0.37, 0.21];
      var sCoreDark = [0.30, 0.16, 0.25];
      var sCoreMid = [0.54, 0.30, 0.41];
      for (i = 0; i < 3600; i++) {
        var uCore = lerp(0.08, 0.98, Math.pow(rng(), 0.90));
        var rMaxCore = treeRadiusAt(uCore);
        var rFrac = lerp(0.06, 0.64, Math.sqrt(rng()));
        var rCore = rMaxCore * rFrac;
        var azCore = rng() * Math.PI * 2;
        var isNeedle = rng() < 0.80;
        var coreMix = clamp(rFrac / 0.64 * 0.75 + rng() * 0.25, 0, 1);
        pushParticle(
          Math.cos(azCore) * rCore,
          -uCore * WORLD_TREE_H + (rng() - 0.5) * 8.0,
          Math.sin(azCore) * rCore,
          isNeedle ? lerp(4.4, 7.6, rng()) : lerp(3.6, 6.2, rng()),
          uCore,
          isNeedle ? SHAPE_NEEDLE : SHAPE_ORB,
          rng(),
          azCore + (rng() - 0.5) * 0.65,
          lerp(0.20, 0.48, rng()),
          rng() * Math.PI * 2,
          lerpVec3(gCoreDark, gCoreMid, coreMix),
          lerpVec3(sCoreDark, sCoreMid, coreMix),
          isNeedle ? lerp(0.90, 0.99, rng()) : lerp(0.80, 0.94, rng()),
          LAYER_CORE,
          coreMix,
          0
        );
      }

      // 2. Warm Cocoa Trunk (700 vertical bark filaments)
      var gBarkDark = [0.27, 0.17, 0.12];
      var gBarkLight = [0.46, 0.30, 0.21];
      var sBarkDark = [0.34, 0.21, 0.23];
      var sBarkLight = [0.51, 0.34, 0.35];
      for (i = 0; i < 700; i++) {
        var uTrunk = rng() * 0.12;
        var rMaxTrunk = lerp(14.0, 9.5, uTrunk / 0.12);
        var rTrunk = rMaxTrunk * Math.sqrt(0.12 + 0.88 * rng());
        var azTrunk = rng() * Math.PI * 2;
        var barkMix = clamp(0.5 + 0.5 * Math.cos(azTrunk - 0.7) * 0.65 + (rng() - 0.5) * 0.35, 0, 1);
        pushParticle(
          Math.cos(azTrunk) * rTrunk,
          -uTrunk * WORLD_TREE_H,
          Math.sin(azTrunk) * rTrunk,
          lerp(4.0, 7.0, rng()),
          uTrunk,
          SHAPE_NEEDLE,
          rng(),
          0.0,
          -1.0,
          rng() * Math.PI * 2,
          lerpVec3(gBarkDark, gBarkLight, barkMix),
          lerpVec3(sBarkDark, sBarkLight, barkMix),
          lerp(0.88, 0.98, rng()),
          LAYER_TRUNK,
          barkMix,
          0
        );
      }

      // 3. Frosted Cream Snow-Collar Cushion (400 particles)
      var gSnowBright = [0.99, 0.96, 0.91];
      var gSnowSoft = [0.91, 0.84, 0.76];
      var sSnowBright = [1.00, 0.96, 0.97];
      var sSnowSoft = [0.95, 0.85, 0.88];
      for (i = 0; i < 400; i++) {
        var rFracSnow = Math.pow(rng(), 0.62);
        var rSnow = 78.0 * rFracSnow;
        var azSnow = rng() * Math.PI * 2;
        var wySnow = lerp(-7.5, 3.2, Math.pow(rFracSnow, 0.72)) + (rng() - 0.5) * 3.0;
        wySnow = clamp(wySnow, -8.0, 4.0);
        var snowShade = clamp(1.0 - rFracSnow * 0.55 + (rng() - 0.5) * 0.25, 0, 1);
        pushParticle(
          Math.cos(azSnow) * rSnow,
          wySnow,
          Math.sin(azSnow) * rSnow,
          lerp(2.8, 5.4, rng()),
          clamp(-wySnow / WORLD_TREE_H, 0, 1),
          SHAPE_ORB,
          rng(),
          azSnow,
          0.0,
          rng() * Math.PI * 2,
          lerpVec3(gSnowSoft, gSnowBright, snowShade),
          lerpVec3(sSnowSoft, sSnowBright, snowShade),
          lerp(0.76, 0.94, rng()),
          LAYER_SNOW_COLLAR,
          snowShade,
          0
        );
      }

      // 4. 16 Tiered Cascading Feathered Pine Boughs (14,800 needle filaments)
      var TIERS = 16;
      var BOUGH_TOTAL = 14800;
      var tierWeights = new Array(TIERS);
      var weightSum = 0;
      for (var tIdx = 0; tIdx < TIERS; tIdx++) {
        var tf = tIdx / (TIERS - 1);
        var tu = lerp(0.08, 0.96, tf);
        var wTier = Math.max(0.18, treeRadiusAt(tu) / 165.0);
        tierWeights[tIdx] = wTier;
        weightSum += wTier;
      }
      var tierCounts = new Array(TIERS);
      var assigned = 0;
      for (tIdx = 0; tIdx < TIERS; tIdx++) {
        tierCounts[tIdx] = Math.max(120, Math.round((tierWeights[tIdx] / weightSum) * BOUGH_TOTAL));
        assigned += tierCounts[tIdx];
      }
      tierCounts[1] += (BOUGH_TOTAL - assigned);

      var gInnerPine = [0.08, 0.28, 0.16];
      var gMidSage = [0.18, 0.48, 0.28];
      var gBrightPine = [0.30, 0.61, 0.37];
      var gOuterFrost = [0.97, 0.94, 0.86];

      var sInnerPlum = [0.34, 0.18, 0.28];
      var sMidBlush = [0.76, 0.42, 0.56];
      var sBrightBlush = [0.89, 0.62, 0.72];
      var sOuterCream = [1.00, 0.94, 0.96];

      for (tIdx = 0; tIdx < TIERS; tIdx++) {
        var tFrac = tIdx / (TIERS - 1);
        var tierU = lerp(0.08, 0.96, tFrac);
        var branchesInTier = Math.max(5, Math.round(lerp(13, 5, tFrac)));
        var countInTier = tierCounts[tIdx];
        var tierBaseR = treeRadiusAt(tierU);
        var tierTipDroop = lerp(28.0, 7.0, tFrac);

        for (var bParticle = 0; bParticle < countInTier; bParticle++) {
          var branchSlot = bParticle % branchesInTier;
          var branchAz = (branchSlot / branchesInTier) * Math.PI * 2 + tIdx * 2.39996323;
          var tAlong = Math.pow(rng(), 0.72);
          var radialR = tierBaseR * lerp(0.28, 1.04, tAlong);
          var fanSpread = lerp(0.22, 0.48, tAlong) * (rng() - 0.5);
          var bAz = branchAz + fanSpread;

          var droopY = tAlong * tAlong * tierTipDroop + (rng() - 0.5) * lerp(9.0, 3.5, tFrac);
          var wyB = Math.min(-6.0, -tierU * WORLD_TREE_H + droopY);
          var uB = clamp(-wyB / WORLD_TREE_H, 0.01, 0.995);

          var needleAz = bAz + (rng() - 0.5) * 0.42;
          var droopAmt = lerp(0.20, 0.62, tAlong) + (rng() - 0.5) * 0.14;
          var colorMix = clamp(tAlong * 0.92 + (rng() - 0.5) * 0.14, 0, 1);

          var colG;
          var colS;
          if (colorMix < 0.48) {
            var kLow = colorMix / 0.48;
            colG = lerpVec3(gInnerPine, gMidSage, kLow);
            colS = lerpVec3(sInnerPlum, sMidBlush, kLow);
          } else if (colorMix < 0.80) {
            var kMid = (colorMix - 0.48) / 0.32;
            colG = lerpVec3(gMidSage, gBrightPine, kMid);
            colS = lerpVec3(sMidBlush, sBrightBlush, kMid);
          } else {
            var kHigh = Math.pow((colorMix - 0.80) / 0.20, 0.85);
            colG = lerpVec3(gBrightPine, gOuterFrost, kHigh);
            colS = lerpVec3(sBrightBlush, sOuterCream, kHigh);
          }

          var sizeB = lerp(4.0, 7.8, rng()) * lerp(1.08, 0.82, tFrac);
          pushParticle(
            Math.cos(bAz) * radialR,
            wyB,
            Math.sin(bAz) * radialR,
            sizeB,
            uB,
            SHAPE_NEEDLE,
            rng(),
            needleAz,
            droopAmt,
            rng() * Math.PI * 2,
            colG,
            colS,
            lerp(0.90, 0.99, rng()),
            LAYER_BOUGHS,
            colorMix,
            0
          );
        }
      }

      // 5. Glossy Pastel Macaron Candy-Glass Baubles (500 particles)
      var macaronG = [
        [0.84, 0.42, 0.44],
        [0.93, 0.71, 0.50],
        [0.98, 0.93, 0.86],
        [0.56, 0.72, 0.60],
        [0.92, 0.77, 0.44]
      ];
      var macaronS = [
        [0.93, 0.62, 0.71],
        [0.96, 0.77, 0.67],
        [1.00, 0.96, 0.96],
        [0.77, 0.70, 0.88],
        [0.93, 0.82, 0.59]
      ];
      for (i = 0; i < 500; i++) {
        var uMac = lerp(0.13, 0.88, Math.pow(rng(), 0.78));
        var rMac = treeRadiusAt(uMac) * lerp(0.78, 0.96, rng());
        var azMac = (i * 2.39996323) + (rng() - 0.5) * 0.45;
        var palIdx = i % 5;
        pushParticle(
          Math.cos(azMac) * rMac,
          -uMac * WORLD_TREE_H + (rng() - 0.5) * 5.0,
          Math.sin(azMac) * rMac,
          lerp(4.6, 8.2, rng()) * lerp(1.06, 0.76, uMac),
          uMac,
          SHAPE_BAUBLE,
          rng(),
          azMac,
          0.0,
          rng() * Math.PI * 2,
          macaronG[palIdx],
          macaronS[palIdx],
          lerp(0.90, 0.98, rng()),
          LAYER_MACARONS,
          palIdx,
          0
        );
      }

      // =========================================================================
      // PASS 2 (6,000 particles): 3.6-Turn Champagne-Gold Ribbon + Tips & Lights
      // =========================================================================

      // 6. Living 3.6-Turn Spiraling Champagne-Gold Stardust Ribbon (3,000 particles)
      var gRibBase = [0.97, 0.85, 0.61];
      var gRibHi = [1.00, 0.94, 0.80];
      var sRibBase = [0.98, 0.84, 0.78];
      var sRibHi = [1.00, 0.94, 0.91];
      for (i = 0; i < 3000; i++) {
        var sRib = clamp((i + rng() * 0.85) / 3000, 0, 1);
        var uRib = lerp(0.10, 0.95, sRib);
        var thetaRib = -Math.PI * 0.5 + sRib * RIBBON_TURNS * Math.PI * 2;
        var rRib = treeRadiusAt(uRib) * 1.035 + (rng() - 0.5) * 3.5;
        var ribbonHalfH = lerp(7.0, 3.2, sRib);
        var wyRib = -uRib * WORLD_TREE_H + (rng() - 0.5) * 2.0 * ribbonHalfH;

        var isSparkle = rng() < 0.25;
        var tangAz = thetaRib + Math.PI * 0.5;
        var ribColorMix = rng();
        pushParticle(
          Math.cos(thetaRib) * rRib,
          wyRib,
          Math.sin(thetaRib) * rRib,
          isSparkle ? lerp(2.8, 5.4, rng()) : lerp(2.6, 5.2, rng()),
          clamp(-wyRib / WORLD_TREE_H, 0, 1),
          isSparkle ? SHAPE_STAR : SHAPE_NEEDLE,
          rng(),
          tangAz,
          -0.14,
          rng() * Math.PI * 2,
          lerpVec3(gRibBase, gRibHi, ribColorMix),
          lerpVec3(sRibBase, sRibHi, ribColorMix),
          isSparkle ? lerp(0.18, 0.34, rng()) : lerp(0.14, 0.30, rng()),
          LAYER_RIBBON,
          sRib,
          0
        );
      }

      // 7. Sugar-Crystal Diamond Branch Tips (1,600) & Micro Fairy Lights (1,400)
      var gDiamond = [0.99, 0.95, 0.87];
      var sDiamond = [1.00, 0.94, 0.96];
      for (i = 0; i < 1600; i++) {
        var uTip = lerp(0.08, 0.99, Math.pow(rng(), 0.78));
        var rTip = treeRadiusAt(uTip) * lerp(0.86, 1.03, rng());
        var azTip = rng() * Math.PI * 2;
        pushParticle(
          Math.cos(azTip) * rTip,
          -uTip * WORLD_TREE_H + (rng() - 0.5) * 7.0,
          Math.sin(azTip) * rTip,
          lerp(2.8, 5.6, rng()) * lerp(1.02, 0.78, uTip),
          uTip,
          SHAPE_STAR,
          rng(),
          azTip,
          0.0,
          rng() * Math.PI * 2,
          gDiamond,
          sDiamond,
          lerp(0.12, 0.28, rng()),
          LAYER_LIGHTS_TIPS,
          lerp(1.6, 3.4, rng()),
          0.0
        );
      }

      var gLightCore = [1.00, 0.91, 0.72];
      var gLightHalo = [1.00, 0.81, 0.49];
      var sLightCore = [1.00, 0.90, 0.86];
      var sLightHalo = [1.00, 0.76, 0.70];
      for (i = 0; i < 1400; i++) {
        var uLight = lerp(0.08, 0.98, Math.pow(rng(), 0.80));
        var rLight = treeRadiusAt(uLight) * lerp(0.72, 1.01, rng());
        var azLight = (i * 2.39996323) + (rng() - 0.5) * 0.55;
        var lWarm = rng();
        pushParticle(
          Math.cos(azLight) * rLight,
          -uLight * WORLD_TREE_H + (rng() - 0.5) * 6.0,
          Math.sin(azLight) * rLight,
          lerp(3.2, 6.8, rng()) * lerp(1.04, 0.80, uLight),
          uLight,
          SHAPE_ORB,
          rng(),
          azLight,
          0.0,
          rng() * Math.PI * 2,
          lerpVec3(gLightHalo, gLightCore, lWarm),
          lerpVec3(sLightHalo, sLightCore, lWarm),
          lerp(0.16, 0.34, rng()),
          LAYER_LIGHTS_TIPS,
          lerp(1.8, 3.6, rng()),
          1.0
        );
      }
    }

    _initWebGL() {
      if (typeof document === 'undefined') {
        this._glOk = false;
        return;
      }

      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((this._w || 1280) * this._dpr));
      canvas.height = Math.max(1, Math.round((this._h || 720) * this._dpr));
      this._glCanvas = canvas;

      var glOpts = {
        alpha: true,
        depth: true,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true
      };

      var gl = null;
      try {
        gl = canvas.getContext('webgl', glOpts) || canvas.getContext('experimental-webgl', glOpts);
      } catch (_err) {
        gl = null;
      }

      if (!gl) {
        this._glOk = false;
        return;
      }

      var prog = createProgram(gl, VERT_SRC, FRAG_SRC);
      if (!prog) {
        this._glOk = false;
        return;
      }

      var vbo = gl.createBuffer();
      if (!vbo) {
        gl.deleteProgram(prog);
        this._glOk = false;
        return;
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, this._particleData, gl.STATIC_DRAW);

      this._gl = gl;
      this._glProgram = prog;
      this._glBuffer = vbo;

      this._glAttribs = {
        aPos: gl.getAttribLocation(prog, 'aPos'),
        aMeta: gl.getAttribLocation(prog, 'aMeta'),
        aDir: gl.getAttribLocation(prog, 'aDir'),
        aColorA: gl.getAttribLocation(prog, 'aColorA'),
        aColorB: gl.getAttribLocation(prog, 'aColorB'),
        aExtra: gl.getAttribLocation(prog, 'aExtra')
      };

      var uNames = [
        'uRes', 'uDpr', 'uTime', 'uTreeSpin',
        'uCamX', 'uCamY', 'uCamZ', 'uFov', 'uWorldScale', 'uVpCx', 'uVpCy',
        'uStoryYaw', 'uStoryPitch', 'uFgShiftX', 'uFgShiftY',
        'uThemeBlend', 'uBuildProgress', 'uLightsProgress', 'uRibbonProgress',
        'uGlowIntensity', 'uBeatPulse', 'uBeatWavePos', 'uBeatWaveAmp',
        'uDensityCut', 'uPass'
      ];
      var uniforms = {};
      for (var i = 0; i < uNames.length; i++) {
        uniforms[uNames[i]] = gl.getUniformLocation(prog, uNames[i]);
      }
      this._glUniforms = uniforms;
      this._glOk = true;

      var self = this;
      if (typeof canvas.addEventListener === 'function') {
        canvas.addEventListener('webglcontextlost', function (e) {
          if (e && typeof e.preventDefault === 'function') e.preventDefault();
          self._glOk = false;
        }, false);
        canvas.addEventListener('webglcontextrestored', function () {
          self._initWebGL();
        }, false);
      }
    }

    resize(w, h, dpr, quality) {
      if (typeof w === 'number' && w > 0) this._w = w;
      if (typeof h === 'number' && h > 0) this._h = h;
      if (typeof dpr === 'number' && dpr > 0) this._dpr = dpr;
      if (quality !== undefined) this._density = this._resolveDensity(quality);

      if (this._glCanvas && this._w > 0 && this._h > 0) {
        var pxW = Math.max(1, Math.round(this._w * this._dpr));
        var pxH = Math.max(1, Math.round(this._h * this._dpr));
        if (this._glCanvas.width !== pxW) this._glCanvas.width = pxW;
        if (this._glCanvas.height !== pxH) this._glCanvas.height = pxH;
      }
    }

    _resolveDensity(quality) {
      if (typeof quality === 'string') {
        if (quality === 'high') return 1.0;
        if (quality === 'balanced') return 0.72;
        if (quality === 'low') return 0.50;
      }
      if (typeof quality === 'number' && quality > 0) {
        return this.m.clamp(quality, 0.4, 1.0);
      }
      if (quality && typeof quality === 'object' && typeof quality.treeDensity === 'number') {
        if (quality.treeDensity >= 0.99) return 1.0;
        if (quality.treeDensity >= 0.80) return 0.72;
        return 0.50;
      }
      return 1.0;
    }

    _resolveTheme(theme) {
      if (theme && typeof theme === 'object' && theme.foliage) {
        return theme;
      }
      var themes = this.CC.THEMES || {};
      if (typeof theme === 'string' && themes[theme]) {
        return themes[theme];
      }
      return themes.gingerbread || {
        id: 'gingerbread',
        foliage: ['#5e7f68', '#466350', '#7c9b82', '#354d3e'],
        frosting: { highlight: '#fff6e9', mid: '#f4e3cb', shadow: '#e4cdb1' },
        macarons: ['#c85b62', '#e8a875', '#f9ecd7', '#8fb098', '#e6be6c'],
        fairyLights: { core: '#ffe9b8', halo: '#ffcf7d' },
        ribbon: { base: '#f7d99c', highlight: '#fff0ca', shadow: '#d8ad66' },
        starTopper: { core: '#fff5d6', mid: '#f8ca6e', rim: '#dc9a3e', glow: '#ffdf9a' },
        hills: { shadow: '#b7a9a5', warmBounce: '#fbd9ac' }
      };
    }

    _getRgb(theme) {
      var h2r = this.m.hexToRgb;
      var rgbTree = theme.rgb;
      if (rgbTree && rgbTree.foliage && rgbTree.frosting && rgbTree.starTopper && rgbTree.fairyLights && rgbTree.ribbon) {
        return rgbTree;
      }
      var i;
      var foliage = new Array(theme.foliage.length);
      for (i = 0; i < theme.foliage.length; i++) {
        foliage[i] = h2r(theme.foliage[i]);
      }
      return {
        foliage: foliage,
        frosting: {
          highlight: h2r(theme.frosting.highlight),
          mid: h2r(theme.frosting.mid),
          shadow: h2r(theme.frosting.shadow)
        },
        fairyLights: {
          core: h2r(theme.fairyLights.core),
          halo: h2r(theme.fairyLights.halo)
        },
        ribbon: {
          base: h2r(theme.ribbon.base),
          highlight: h2r(theme.ribbon.highlight),
          shadow: h2r(theme.ribbon.shadow)
        },
        starTopper: {
          core: h2r(theme.starTopper.core),
          mid: h2r(theme.starTopper.mid),
          rim: h2r(theme.starTopper.rim),
          glow: h2r(theme.starTopper.glow)
        },
        hills: {
          shadow: h2r((theme.hills && theme.hills.shadow) || '#b7a9a5'),
          warmBounce: h2r((theme.hills && theme.hills.warmBounce) || '#fbd9ac')
        }
      };
    }

    _resolveCamera(w, h, params) {
      var p = params || {};
      var c3 = p.cam3d;
      var camX, camY, camZ, fov, worldScale, vpCx, vpCy, storyYaw, storyPitch, s0, fgShiftX, fgShiftY;

      if (c3 && typeof c3.camZ === 'number' && typeof c3.fov === 'number') {
        camX = c3.camX;
        camY = c3.camY;
        camZ = c3.camZ;
        fov = c3.fov;
        worldScale = c3.worldScale;
        vpCx = c3.vpCx;
        vpCy = c3.vpCy;
        storyYaw = typeof c3.storyYaw === 'number' ? c3.storyYaw : (p.storyYaw || 0);
        storyPitch = typeof c3.storyPitch === 'number' ? c3.storyPitch : (p.storyPitch || 0);
        s0 = typeof c3.s0 === 'number' ? c3.s0 : ((fov / Math.max(140, camZ)) * worldScale);

        var originX0 = vpCx - camX * s0;
        var originY0 = vpCy - camY * s0;
        if (typeof p.fgShiftX === 'number') {
          fgShiftX = p.fgShiftX;
        } else if (typeof p.treeCenterX === 'number') {
          fgShiftX = p.treeCenterX - originX0;
        } else {
          fgShiftX = 0;
        }

        if (typeof p.fgShiftY === 'number') {
          fgShiftY = p.fgShiftY;
        } else if (typeof p.treeBaseY === 'number') {
          fgShiftY = p.treeBaseY - originY0;
        } else {
          fgShiftY = 0;
        }
      } else {
        var treeHeight = (typeof p.treeHeight === 'number' && p.treeHeight > 0)
          ? p.treeHeight
          : Math.min(w * 0.56, h * 0.58);
        var centerX = (typeof p.treeCenterX === 'number') ? p.treeCenterX : (w * 0.5);
        var baseY = (typeof p.treeBaseY === 'number') ? p.treeBaseY : (h * 0.80);
        fgShiftX = typeof p.fgShiftX === 'number' ? p.fgShiftX : 0;
        fgShiftY = typeof p.fgShiftY === 'number' ? p.fgShiftY : 0;
        s0 = Math.max(0.05, treeHeight / WORLD_TREE_H);
        fov = FOV;
        worldScale = s0;
        camZ = fov;
        vpCx = centerX;
        vpCy = baseY;
        camX = 0;
        camY = 0;
        storyYaw = this.m.clamp(typeof p.storyYaw === 'number' ? p.storyYaw : 0, -0.30, 0.30);
        storyPitch = this.m.clamp(typeof p.storyPitch === 'number' ? p.storyPitch : 0, -0.18, 0.18);
      }

      return {
        camX: camX,
        camY: camY,
        camZ: camZ,
        fov: fov,
        worldScale: worldScale,
        vpCx: vpCx,
        vpCy: vpCy,
        storyYaw: storyYaw,
        storyPitch: storyPitch,
        s0: s0,
        fgShiftX: fgShiftX,
        fgShiftY: fgShiftY
      };
    }

    _projectWorldPoint(cam, wx, wy, wz) {
      var cosY = Math.cos(cam.storyYaw);
      var sinY = Math.sin(cam.storyYaw);
      var rx = wx * cosY + wz * sinY;
      var rz = -wx * sinY + wz * cosY;
      var dz = Math.max(140.0, cam.camZ - rz);
      var pScale = (cam.fov / dz) * cam.worldScale;
      return {
        x: cam.vpCx + (rx - cam.camX) * pScale + cam.fgShiftX,
        y: cam.vpCy + (wy - cam.camY + cam.storyPitch * wz * 0.42) * pScale + cam.fgShiftY,
        scale: pScale,
        rz: rz
      };
    }

    _computeLayout(w, h, layout) {
      var cam = this._resolveCamera(w, h, layout);
      var basePt = this._projectWorldPoint(cam, 0, 0, 0);
      var apexPt = this._projectWorldPoint(cam, 0, -WORLD_TREE_H, 0);

      var treeHeight = Math.max(1, basePt.y - apexPt.y);
      var imgH = treeHeight / 0.95437;
      var imgW = imgH * 0.64551;

      var halfW = 165.0 * cam.s0;
      var starRadius = treeHeight * 0.054;
      var starCenterX = apexPt.x;
      var starCenterY = apexPt.y - starRadius * 0.28;
      var topY = starCenterY - starRadius;
      var width = halfW * 2.0;

      return {
        H: treeHeight,
        treeHeight: treeHeight,
        centerX: basePt.x,
        baseY: basePt.y,
        imgW: imgW,
        imgH: imgH,
        starRadius: starRadius,
        starCenterX: starCenterX,
        starCenterY: starCenterY,
        cam: cam,
        bounds: {
          x: basePt.x - halfW,
          y: topY,
          width: width,
          height: basePt.y - topY,
          topY: topY,
          baseY: basePt.y,
          starCenterX: starCenterX,
          starCenterY: starCenterY,
          starRadius: starRadius
        }
      };
    }

    getBounds(w, h, layout) {
      return this._computeLayout(w, h, layout).bounds;
    }

    _drawGroundContactShadow(ctx, layout, rgb, alpha, growScaleX) {
      if (alpha <= 0.004) return;
      var sx = (typeof growScaleX === 'number') ? this.m.clamp(growScaleX, 0.05, 1.2) : 1;
      var rx = layout.imgW * 0.28 * sx;
      var ry = layout.H * 0.032 * this.m.lerp(0.45, 1.0, sx);
      var cy = layout.baseY + layout.imgH * 0.008;
      var shadowCol = this.m.lerpRgb(rgb.hills.shadow, [98, 76, 68], 0.42);
      var maxAlpha = this.m.clamp(0.15 * alpha * this.m.lerp(0.45, 1.0, sx), 0, 0.16);

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(layout.centerX, cy);
      ctx.scale(1, ry / Math.max(1, rx));

      var grad = ctx.createRadialGradient(0, 0, rx * 0.10, 0, 0, rx);
      grad.addColorStop(0, fallbackRgba(shadowCol, maxAlpha));
      grad.addColorStop(0.55, fallbackRgba(shadowCol, maxAlpha * 0.48));
      grad.addColorStop(1, fallbackRgba(shadowCol, 0));

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /**
     * Builds the rounded 5-pointed star path using quadraticCurveTo at all 5 outer tips
     * and all 5 inner valleys.
     */
    _traceRoundedStarPath(ctx, cx, cy, outerR, innerR) {
      var pts = new Array(10);
      var i;
      for (i = 0; i < 10; i++) {
        var ang = -Math.PI / 2 + i * (Math.PI / 5);
        var rad = (i % 2 === 0) ? outerR : innerR;
        pts[i] = {
          x: cx + Math.cos(ang) * rad,
          y: cy + Math.sin(ang) * rad
        };
      }

      var lerp = this.m.lerp;
      ctx.beginPath();
      for (i = 0; i < 10; i++) {
        var prev = pts[(i + 9) % 10];
        var curr = pts[i];
        var next = pts[(i + 1) % 10];
        var cornerRound = (i % 2 === 0) ? 0.26 : 0.22;
        var inX = lerp(curr.x, prev.x, cornerRound);
        var inY = lerp(curr.y, prev.y, cornerRound);
        var outX = lerp(curr.x, next.x, cornerRound);
        var outY = lerp(curr.y, next.y, cornerRound);

        if (i === 0) {
          ctx.moveTo(inX, inY);
        } else {
          ctx.lineTo(inX, inY);
        }
        ctx.quadraticCurveTo(curr.x, curr.y, outX, outY);
      }
      ctx.closePath();
    }

    /**
     * Restrained, soft, translucent rounded honey-gold 5-pointed star.
     * Strictly 4 delicate layers, all rendered in 'source-over'.
     */
    _drawStarTopper(ctx, layout, rgb, starProgress, glowIntensity, t) {
      var sp = this.m.clamp(starProgress, 0, 1);
      if (sp <= 0.001) return;

      var cx = layout.starCenterX;
      var cy = layout.starCenterY;
      var baseR = layout.starRadius;
      var gi = (glowIntensity === undefined) ? 1 : this.m.clamp(glowIntensity, 0, 1.5);

      var bloom = this.m.lerp(0.60, 1.0, this.m.easeOutCubic(sp));
      var breath = 1 + 0.04 * Math.sin(t * 2.1) * sp;
      var outerR = baseR * bloom * (1 + 0.025 * Math.sin(t * 2.1) * sp);
      var innerR = outerR * 0.48;

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';

      // Layer 1: Single soft wide radial ambient glow behind star (fades to 0 at 3.2 * starRadius)
      var glowRadius = baseR * 3.2 * bloom * breath;
      var ambientAlpha = this.m.clamp(0.34 * gi * sp * breath, 0, 0.55);
      var glowGrad = ctx.createRadialGradient(cx, cy, outerR * 0.18, cx, cy, glowRadius);
      glowGrad.addColorStop(0, fallbackRgba(rgb.starTopper.glow, ambientAlpha));
      glowGrad.addColorStop(0.42, fallbackRgba(rgb.starTopper.glow, ambientAlpha * 0.42));
      glowGrad.addColorStop(1, fallbackRgba(rgb.starTopper.glow, 0));
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Layer 2: Single soft translucent radial gradient fill inside the rounded star path
      this._traceRoundedStarPath(ctx, cx, cy, outerR, innerR);
      var fillGrad = ctx.createRadialGradient(
        cx - outerR * 0.10,
        cy - outerR * 0.12,
        outerR * 0.05,
        cx,
        cy,
        outerR
      );
      fillGrad.addColorStop(0, fallbackRgba(rgb.starTopper.core, 0.88 * sp));
      fillGrad.addColorStop(0.55, fallbackRgba(rgb.starTopper.mid, 0.84 * sp));
      fillGrad.addColorStop(1, fallbackRgba(rgb.starTopper.rim, 0.78 * sp));
      ctx.fillStyle = fillGrad;
      ctx.fill();

      // Layer 3: Ultra-delicate 1px edge stroke
      ctx.strokeStyle = 'rgba(255, 232, 178, ' + (0.45 * sp).toFixed(4) + ')';
      ctx.lineWidth = 1;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Layer 4: Tiny subtle upper-left translucent highlight sheen inside upper arm
      ctx.save();
      this._traceRoundedStarPath(ctx, cx, cy, outerR, innerR);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 250, 236, ' + (0.32 * sp).toFixed(4) + ')';
      ctx.beginPath();
      ctx.ellipse(
        cx - outerR * 0.09,
        cy - outerR * 0.42,
        outerR * 0.12,
        outerR * 0.25,
        -0.22,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }

    _renderWebGL(layout, w, h, dpr, themeBlend, buildProgress, lightsProgress, ribbonProgress, glowIntensity, beatPulse, beatWavePos, beatWaveAmp, t) {
      var gl = this._gl;
      var prog = this._glProgram;
      var u = this._glUniforms;
      var a = this._glAttribs;
      var cam = layout.cam;

      var pxW = Math.max(1, Math.round(w * dpr));
      var pxH = Math.max(1, Math.round(h * dpr));
      if (this._glCanvas.width !== pxW) this._glCanvas.width = pxW;
      if (this._glCanvas.height !== pxH) this._glCanvas.height = pxH;

      gl.viewport(0, 0, pxW, pxH);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._glBuffer);

      var strideBytes = FLOATS_PER_PARTICLE * 4;
      if (a.aPos >= 0) {
        gl.enableVertexAttribArray(a.aPos);
        gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, strideBytes, 0);
      }
      if (a.aMeta >= 0) {
        gl.enableVertexAttribArray(a.aMeta);
        gl.vertexAttribPointer(a.aMeta, 4, gl.FLOAT, false, strideBytes, 3 * 4);
      }
      if (a.aDir >= 0) {
        gl.enableVertexAttribArray(a.aDir);
        gl.vertexAttribPointer(a.aDir, 3, gl.FLOAT, false, strideBytes, 7 * 4);
      }
      if (a.aColorA >= 0) {
        gl.enableVertexAttribArray(a.aColorA);
        gl.vertexAttribPointer(a.aColorA, 3, gl.FLOAT, false, strideBytes, 10 * 4);
      }
      if (a.aColorB >= 0) {
        gl.enableVertexAttribArray(a.aColorB);
        gl.vertexAttribPointer(a.aColorB, 3, gl.FLOAT, false, strideBytes, 13 * 4);
      }
      if (a.aExtra >= 0) {
        gl.enableVertexAttribArray(a.aExtra);
        gl.vertexAttribPointer(a.aExtra, 4, gl.FLOAT, false, strideBytes, 16 * 4);
      }

      gl.uniform2f(u.uRes, w, h);
      gl.uniform1f(u.uDpr, dpr);
      gl.uniform1f(u.uTime, t);
      gl.uniform1f(u.uTreeSpin, t * 0.15);
      gl.uniform1f(u.uCamX, cam.camX);
      gl.uniform1f(u.uCamY, cam.camY);
      gl.uniform1f(u.uCamZ, cam.camZ);
      gl.uniform1f(u.uFov, cam.fov);
      gl.uniform1f(u.uWorldScale, cam.worldScale);
      gl.uniform1f(u.uVpCx, cam.vpCx);
      gl.uniform1f(u.uVpCy, cam.vpCy);
      gl.uniform1f(u.uStoryYaw, cam.storyYaw);
      gl.uniform1f(u.uStoryPitch, cam.storyPitch);
      gl.uniform1f(u.uFgShiftX, cam.fgShiftX);
      gl.uniform1f(u.uFgShiftY, cam.fgShiftY);
      gl.uniform1f(u.uThemeBlend, themeBlend);
      gl.uniform1f(u.uBuildProgress, buildProgress);
      gl.uniform1f(u.uLightsProgress, lightsProgress);
      gl.uniform1f(u.uRibbonProgress, ribbonProgress);
      gl.uniform1f(u.uGlowIntensity, glowIntensity);
      gl.uniform1f(u.uBeatPulse, beatPulse);
      gl.uniform1f(u.uBeatWavePos, beatWavePos);
      gl.uniform1f(u.uBeatWaveAmp, beatWaveAmp);
      gl.uniform1f(u.uDensityCut, this._density);

      gl.enable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);

      // Pass 1: 20,000 Painterly Foliage, Trunk, Snow Collar & Candy Baubles
      gl.uniform1f(u.uPass, 0.0);
      gl.depthMask(true);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.POINTS, 0, PASS1_COUNT);

      // Pass 2: 6,000 Stardust Ribbon, Diamond Tips & Micro Fairy Lights
      gl.uniform1f(u.uPass, 1.0);
      gl.depthMask(false);
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.POINTS, PASS1_COUNT, PASS2_COUNT);

      gl.depthMask(true);
      gl.flush();
    }

    _renderCanvas2DFallback(ctx, layout, themeBlend, buildProgress, lightsProgress, ribbonProgress, glowIntensity, beatPulse, beatWavePos, beatWaveAmp, t) {
      var data = this._particleData;
      var cam = layout.cam;
      var clamp = this.m.clamp;
      var smoothstep = this.m.smoothstep;
      var spin = t * 0.15;
      var cSp = Math.cos(spin);
      var sSp = Math.sin(spin);
      var cosY = Math.cos(cam.storyYaw);
      var sinY = Math.sin(cam.storyYaw);
      var strideParticles = this._density < 0.65 ? 8 : (this._density < 0.85 ? 6 : 5);
      var points = [];

      function quintic(x) {
        return x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
      }

      for (var i = 0; i < TOTAL_PARTICLES; i += strideParticles) {
        var o = i * FLOATS_PER_PARTICLE;
        var hash = data[o + 6];
        if (hash > this._density) continue;

        var uNorm = data[o + 4];
        var layerId = data[o + 17];
        var paramA = data[o + 18];
        var extraFlag = data[o + 19];

        var ep;
        if (layerId < 0.5) {
          ep = quintic(clamp((buildProgress - (0.02 + hash * 0.10)) / 0.18, 0, 1));
        } else {
          ep = quintic(clamp((buildProgress - (uNorm * 0.48 + hash * 0.20)) / 0.32, 0, 1));
        }
        var visGate = 1.0;
        if (layerId > 4.5 && layerId < 5.5) {
          visGate = smoothstep(0.0, 0.035, ribbonProgress) * smoothstep(paramA - 0.06, paramA + 0.025, ribbonProgress);
        } else if (layerId > 5.5 && extraFlag >= 0.5) {
          visGate = smoothstep(0.0, 0.16, lightsProgress) * smoothstep(uNorm - 0.14, uNorm + 0.04, lightsProgress * 1.12);
        }
        if (ep <= 0.001 || visGate <= 0.001) continue;

        var invP = 1.0 - ep;
        var arc = Math.sin(ep * Math.PI);
        var swirlAng = invP * (2.6 + hash * 1.8);
        var radExpand = 1.0 + invP * (0.75 + 0.70 * hash);
        var cSw = Math.cos(swirlAng);
        var sSw = Math.sin(swirlAng);
        var yDrop = (layerId < 0.5) ? (invP * 10.0) : (invP * 42.0 * (0.4 + 0.6 * hash));

        var ax = data[o + 0];
        var ay = data[o + 1];
        var az = data[o + 2];
        var vx = (ax * cSw - az * sSw) * radExpand;
        var vy = ay + yDrop;
        var vz = (ax * sSw + az * cSw) * radExpand;

        var windW = (layerId < 0.5) ? 0.0 : uNorm;
        vx += Math.sin(t * 1.35 + uNorm * 4.5 + hash * 6.28318) * 1.6 * windW;
        vz += Math.cos(t * 1.05 + uNorm * 3.8 + hash * 6.28318) * 0.9 * windW;

        var px = vx * cSp + vz * sSp;
        var pz = -vx * sSp + vz * cSp;
        var rx = px * cosY + pz * sinY;
        var rz = -px * sinY + pz * cosY;

        var dz = Math.max(140.0, cam.camZ - rz);
        var pScale = (cam.fov / dz) * cam.worldScale;
        var sx = cam.vpCx + (rx - cam.camX) * pScale + cam.fgShiftX;
        var sy = cam.vpCy + (vy - cam.camY + cam.storyPitch * pz * 0.42) * pScale + cam.fgShiftY;

        var depthShade = 0.76 + 0.30 * smoothstep(-160, 160, rz);
        var r = (data[o + 10] + (data[o + 13] - data[o + 10]) * themeBlend) * depthShade;
        var g = (data[o + 11] + (data[o + 14] - data[o + 11]) * themeBlend) * depthShade;
        var b = (data[o + 12] + (data[o + 15] - data[o + 12]) * themeBlend) * depthShade;
        var colMix = smoothstep(0.15, 0.85, ep);
        r = (1.0 * (1 - colMix) + r * colMix) * 255;
        g = (0.89 * (1 - colMix) + g * colMix) * 255;
        b = (0.68 * (1 - colMix) + b * colMix) * 255;

        var alpha = data[o + 16] * smoothstep(0.0, 0.18, ep) * visGate;
        if (i >= PASS1_COUNT) {
          var tw = 0.5 + 0.5 * Math.sin(t * 2.5 + data[o + 9]);
          var wd = uNorm - beatWavePos;
          var ws = beatWaveAmp * Math.exp(-(wd * wd) / (2.0 * 0.14 * 0.14));
          alpha = clamp(alpha * (0.65 + 0.35 * tw + 0.25 * beatPulse + 0.40 * ws) * clamp(glowIntensity, 0.55, 1.35) + arc * 0.08, 0, 0.55);
        }

        points.push({
          sx: sx,
          sy: sy,
          rz: rz,
          size: data[o + 3] * pScale,
          shape: data[o + 5],
          needleAz: data[o + 7] + swirlAng,
          droop: data[o + 8],
          alpha: alpha,
          pass2: i >= PASS1_COUNT,
          r: clamp(Math.round(r), 0, 255),
          g: clamp(Math.round(g), 0, 255),
          b: clamp(Math.round(b), 0, 255)
        });
      }

      points.sort(function (p0, p1) {
        return p0.rz - p1.rz;
      });

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      for (var k = 0; k < points.length; k++) {
        var pt = points[k];
        if (pt.alpha <= 0.01) continue;
        var colStr = 'rgba(' + pt.r + ',' + pt.g + ',' + pt.b + ',' + pt.alpha.toFixed(3) + ')';
        if (pt.shape === SHAPE_NEEDLE) {
          var dx = pt.droop <= -0.95 ? 0 : Math.cos(pt.needleAz) * cSp + Math.sin(pt.needleAz) * sSp;
          var dzDir = pt.droop <= -0.95 ? 0 : -Math.cos(pt.needleAz) * sSp + Math.sin(pt.needleAz) * cSp;
          var dsx = dx * cosY + dzDir * sinY;
          var dsy = pt.droop <= -0.95 ? -1 : pt.droop;
          var dLen = Math.hypot(dsx, dsy) || 1;
          var halfL = pt.size * 0.65;
          ctx.strokeStyle = colStr;
          ctx.lineWidth = Math.max(0.8, pt.size * 0.22);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pt.sx - (dsx / dLen) * halfL, pt.sy - (dsy / dLen) * halfL);
          ctx.lineTo(pt.sx + (dsx / dLen) * halfL, pt.sy + (dsy / dLen) * halfL);
          ctx.stroke();
        } else {
          ctx.fillStyle = colStr;
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, Math.max(0.7, pt.size * 0.44), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    render(ctx, params) {
      if (!ctx) return null;
      var p = params || {};
      var w = p.w || this._w || (ctx.canvas && ctx.canvas.width) || 1280;
      var h = p.h || this._h || (ctx.canvas && ctx.canvas.height) || 720;
      if (p.quality !== undefined) {
        this._density = this._resolveDensity(p.quality);
      }

      var dpr = (typeof p.dpr === 'number' && p.dpr > 0) ? p.dpr : this._dpr;
      if ((!p.dpr && this._dpr === 1) && ctx.canvas && w > 0) {
        var inferredDpr = ctx.canvas.width / w;
        if (inferredDpr >= 0.5 && inferredDpr <= 4.0) {
          dpr = inferredDpr;
        }
      }

      var theme = this._resolveTheme(p.theme);
      var rgb = this._getRgb(theme);
      var t = (typeof p.t === 'number' && isFinite(p.t)) ? p.t : 0;
      var glowIntensity = (typeof p.glowIntensity === 'number') ? p.glowIntensity : 1.0;
      var buildProgress = (typeof p.buildProgress === 'number') ? this.m.clamp(p.buildProgress, 0, 1) : 1.0;
      var lightsProgress = (typeof p.lightsProgress === 'number') ? this.m.clamp(p.lightsProgress, 0, 1) : 1.0;
      var ribbonProgress = (typeof p.ribbonProgress === 'number') ? this.m.clamp(p.ribbonProgress, 0, 1) : 1.0;
      var starProgress = (typeof p.starProgress === 'number') ? this.m.clamp(p.starProgress, 0, 1) : 1.0;
      var beatPulse = (typeof p.beatPulse === 'number') ? this.m.clamp(p.beatPulse, 0, 1.5) : 0;

      this._lastBuildProgress = buildProgress;

      var layout = this._computeLayout(w, h, p);

      if (buildProgress <= 0.001 && starProgress <= 0.001) {
        return layout.bounds;
      }

      var clamp = this.m.clamp;
      var lerp = this.m.lerp;

      var growth = TreeRenderer.computeGrowthScales(buildProgress);
      var treeAlpha = growth.alpha;
      var shadowScaleX = lerp(0.35, 1.0, growth.curve);

      var defaultBlend = theme.id === 'strawberry' ? 1 : 0;
      var themeBlend = clamp(p.themeBlend != null ? p.themeBlend : defaultBlend, 0, 1);

      if (t < this._lastRenderT - 0.1) {
        this._beatWaves.length = 0;
        this._lastWaveT = -10;
      }
      for (var wIdx = this._beatWaves.length - 1; wIdx >= 0; wIdx--) {
        if (t - this._beatWaves[wIdx].startT > 1.25) {
          this._beatWaves.splice(wIdx, 1);
        }
      }
      if (beatPulse > 0.34 && ((beatPulse - this._prevBeatPulse > 0.12) || (beatPulse > 0.56 && (t - this._lastWaveT) > 0.48))) {
        if (this._beatWaves.length < 4) {
          this._beatWaves.push({ startT: t, strength: clamp(beatPulse, 0.42, 1.0) });
          this._lastWaveT = t;
        }
      }
      this._prevBeatPulse = beatPulse;
      this._lastRenderT = t;

      var beatWavePos = -1.0;
      var beatWaveAmp = 0.0;
      if (this._beatWaves.length > 0) {
        var latestWave = this._beatWaves[this._beatWaves.length - 1];
        var waveAge = Math.max(0, t - latestWave.startT);
        beatWavePos = waveAge * 1.15;
        beatWaveAmp = latestWave.strength * clamp(1.0 - waveAge / 1.25, 0, 1);
      }

      // 1. Soft ground contact shadow gently anchored beneath snow collar
      this._drawGroundContactShadow(ctx, layout, rgb, treeAlpha, shadowScaleX);

      // 2. 26,000-Particle 3D WebGL Fairytale Tree (or Canvas 2D fine-particle fallback)
      if (buildProgress > 0.001) {
        if (this._glOk && this._gl && this._glCanvas) {
          this._renderWebGL(
            layout, w, h, dpr, themeBlend,
            buildProgress, lightsProgress, ribbonProgress,
            glowIntensity, beatPulse, beatWavePos, beatWaveAmp, t
          );
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1.0;
          ctx.drawImage(this._glCanvas, 0, 0, w, h);
          ctx.restore();
        } else {
          this._renderCanvas2DFallback(
            ctx, layout, themeBlend,
            buildProgress, lightsProgress, ribbonProgress,
            glowIntensity, beatPulse, beatWavePos, beatWaveAmp, t
          );
        }
      }

      // 3. Restrained 4-layer translucent honey-gold 5-pointed star topper at projected apex
      this._drawStarTopper(ctx, layout, rgb, starProgress, glowIntensity, t);

      return layout.bounds;
    }

    destroy() {
      if (this._gl) {
        if (this._glBuffer) this._gl.deleteBuffer(this._glBuffer);
        if (this._glProgram) this._gl.deleteProgram(this._glProgram);
      }
      this._glBuffer = null;
      this._glProgram = null;
      this._gl = null;
      this._glCanvas = null;
      this._glOk = false;
    }
  }

  CC.TreeRenderer = TreeRenderer;
  CC.TREE_META = TREE_META;
  global.CreamChristmas = CC;
})(typeof window !== 'undefined' ? window : globalThis);
