import * as THREE from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { mulberry32 } from './util.js';

/**
 * Дым на площадке: общее поле плотности для лучей (и будущих лазеров), рассеяние света вперёд,
 * мягкий обрыв лучей о геометрию и свечение воздуха от приборов.
 *
 * Лучи живут на слое HAZE_LAYER: основной RenderPass их не видит, их рисует HazePass сразу после
 * непрозрачной сцены — так шейдер луча может читать уже готовую глубину кадра.
 */
export const HAZE_LAYER = 1;

// Масштабы поля плотности (1/м): крупные клубы ≈ 13 м на период текстуры, мелкая турбулентность ≈ 4 м
const SCALE_BIG = 0.075;
const SCALE_FINE = 0.23;
const WIND_DIR = new THREE.Vector3(1, 0, -0.35).normalize();
const RISE = 0.06; // м/с: тёплый воздух над приборами тянет мелкие завихрения вверх

// ---------- Тайлящийся 3D-шум (периодический Перлин, fBm) ----------

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

function latticeGradients(P, rnd) {
  const g = new Float32Array(P * P * P * 3);
  for (let i = 0; i < P * P * P; i++) {
    const z = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    g[i * 3] = r * Math.cos(a);
    g[i * 3 + 1] = r * Math.sin(a);
    g[i * 3 + 2] = z;
  }
  return g;
}

/** Перлин с периодом P по всем осям; x, y, z ∈ [0, P). */
function perlin(x, y, z, P, g) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = fade(xf);
  const v = fade(yf);
  const w = fade(zf);
  let sum = 0;
  for (let dz = 0; dz < 2; dz++) {
    const iz = (zi + dz) % P;
    const wz = dz ? w : 1 - w;
    for (let dy = 0; dy < 2; dy++) {
      const iy = (yi + dy) % P;
      const wy = dy ? v : 1 - v;
      for (let dx = 0; dx < 2; dx++) {
        const ix = (xi + dx) % P;
        const k = (ix + P * (iy + P * iz)) * 3;
        const d = g[k] * (xf - dx) + g[k + 1] * (yf - dy) + g[k + 2] * (zf - dz);
        sum += (dx ? u : 1 - u) * wy * wz * d;
      }
    }
  }
  return sum;
}

/** Кубическая текстура N³ (R8): среднее 0.5, σ ≈ 0.19, бесшовно повторяется по всем осям. */
function makeNoiseVolume(N = 64, seed = 1337) {
  const rnd = mulberry32(seed);
  const octaves = [4, 8, 16, 32].map((P, i) => ({ P, amp: 0.5 ** i, g: latticeGradients(P, rnd) }));
  const raw = new Float32Array(N * N * N);
  let sum = 0;
  let sum2 = 0;
  for (let k = 0; k < N; k++) {
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        let v = 0;
        for (const o of octaves) {
          const s = o.P / N;
          v += o.amp * perlin(i * s, j * s, k * s, o.P, o.g);
        }
        raw[i + N * (j + N * k)] = v;
        sum += v;
        sum2 += v * v;
      }
    }
  }
  const n = raw.length;
  const mean = sum / n;
  const std = Math.sqrt(Math.max(1e-12, sum2 / n - mean * mean));
  const data = new Uint8Array(n);
  for (let i = 0; i < n; i++) data[i] = Math.max(0, Math.min(255, Math.round(128 + ((raw[i] - mean) / std) * 48)));

  const tex = new THREE.Data3DTexture(data, N, N, N);
  tex.format = THREE.RedFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

// ---------- Общие параметры дыма ----------

export const HAZE = {
  /** Общие uniforms: один объект на все материалы лучей — обновляются раз за кадр. */
  uniforms: {
    uNoise: { value: null },
    uDrift1: { value: new THREE.Vector3() },
    uDrift2: { value: new THREE.Vector3() },
    uClump: { value: 0.6 },
    uPhaseG: { value: 0.62 },
    uPhaseMix: { value: 0.5 },
    uFogDensity: { value: 0 },
    uDepth: { value: null },
    uUseDepth: { value: 0 },
    uCamNear: { value: 0.1 },
    uCamFar: { value: 1500 },
    uCamOrtho: { value: 0 },
    uSoftDist: { value: 0.9 },
  },
  /** Скорость ветра, м/с. */
  wind: 0.35,

  /** Неоднородность дыма: 0 — ровная дымка хейзера, 1 — плотные клубы дым-машины. */
  get clump() { return this.uniforms.uClump.value; },
  set clump(v) { this.uniforms.uClump.value = v; },

  /** Снос дыма ветром. Смещение копится по кадрам, поэтому смена скорости не дёргает картину. */
  advance(dt) {
    const d1 = this.uniforms.uDrift1.value;
    const d2 = this.uniforms.uDrift2.value;
    d1.addScaledVector(WIND_DIR, -this.wind * dt);
    d2.addScaledVector(WIND_DIR, -this.wind * 1.7 * dt);
    d2.y -= RISE * dt;
    // держим смещение в пределах одного периода текстуры — без потери точности за часы работы
    const p1 = 1 / SCALE_BIG;
    const p2 = 1 / SCALE_FINE;
    d1.set(d1.x % p1, d1.y % p1, d1.z % p1);
    d2.set(d2.x % p2, d2.y % p2, d2.z % p2);
  },
};

/** Общие uniforms дыма для материала (текстура шума создаётся при первом обращении). */
export function hazeUniforms() {
  if (!HAZE.uniforms.uNoise.value) HAZE.uniforms.uNoise.value = makeNoiseVolume();
  return HAZE.uniforms;
}

/** GLSL: плотность дыма, рассеяние вперёд, мягкий обрыв о геометрию, затухание в тумане. */
export const HAZE_GLSL = /* glsl */ `
  #include <packing>
  uniform highp sampler3D uNoise;
  uniform vec3 uDrift1;
  uniform vec3 uDrift2;
  uniform float uClump;
  uniform float uPhaseG;
  uniform float uPhaseMix;
  uniform float uFogDensity;
  uniform sampler2D uDepth;
  uniform float uUseDepth;
  uniform float uCamNear;
  uniform float uCamFar;
  uniform float uCamOrtho;
  uniform float uSoftDist;

  // Плотность дыма в точке мира (среднее ≈ 1): крупные клубы × мелкая турбулентность
  float hazeDensity(vec3 p) {
    float big = texture(uNoise, (p + uDrift1) * ${SCALE_BIG}).r;
    float fine = texture(uNoise, (p + uDrift2) * ${SCALE_FINE} + vec3(0.37, 0.11, 0.73)).r;
    float d = (0.25 + 1.5 * big) * (0.7 + 0.6 * fine);
    return mix(1.0, d, uClump);
  }

  // Капли дым-жидкости рассеивают свет в основном вперёд (Хеньи–Гринстейн).
  // cosT — косинус угла между направлением света и направлением на камеру. Нормировано: сбоку (90°) = 1.
  float hazePhase(float cosT) {
    float g = uPhaseG;
    float g2 = g * g;
    float hg = (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * cosT, 1e-4), 1.5);
    float side = (1.0 - g2) / pow(1.0 + g2, 1.5);
    return mix(1.0, hg / side, uPhaseMix);
  }

  float hazeViewDist(float depth) {
    return uCamOrtho > 0.5
      ? -orthographicDepthToViewZ(depth, uCamNear, uCamFar)
      : -perspectiveDepthToViewZ(depth, uCamNear, uCamFar);
  }

  // Мягкий обрыв: луч гаснет, подходя к полу, ферме, артисту; и не «режет» камеру вблизи
  float hazeSoft() {
    float fragZ = hazeViewDist(gl_FragCoord.z);
    float nearFade = smoothstep(0.15, 1.2, fragZ);
    if (uUseDepth < 0.5) return nearFade;
    float sceneZ = hazeViewDist(texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r);
    return nearFade * smoothstep(0.0, uSoftDist, sceneZ - fragZ);
  }

  // Затухание света по пути к камере — то же, что FogExp2 делает с предметами
  float hazeTransmittance(float dist) {
    float f = uFogDensity * dist;
    return exp(-f * f);
  }
`;

// ---------- Проход лучей ----------

const EMPTY = [];

/**
 * Рисует объекты слоя HAZE_LAYER поверх готовой сцены, в тот же буфер (needsSwap = false).
 * Глубину берёт из depthTexture буфера: при MSAA она лежит в отдельной текстуре, а рисуем мы
 * в мультисэмпл-буфер, поэтому чтение и запись не пересекаются.
 */
export class HazePass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = false;
    this._list = [];
    // Отдельная сцена-«витрина» без фона и без источников света. Лучи — дети приборов, их мировые
    // матрицы уже посчитаны основным проходом; у основной сцены своё состояние света, его не трогаем.
    this._proxy = new THREE.Scene();
    this._proxy.matrixWorldAutoUpdate = false;
    this._softOK = null;
  }

  render(renderer, writeBuffer, readBuffer) {
    const list = this._list;
    list.length = 0;
    this.scene.traverseVisible((o) => {
      if (o.isMesh && o.layers.isEnabled(HAZE_LAYER)) list.push(o);
    });
    if (!list.length) return;

    // На мобильных GPU с WEBGL_multisampled_render_to_texture глубина привязана к тому же буферу,
    // куда рисуем, — там без мягкого обрыва
    if (this._softOK === null) this._softOK = !renderer.extensions.has('WEBGL_multisampled_render_to_texture');
    const cam = this.camera;
    const u = HAZE.uniforms;
    const depth = this._softOK && !this.renderToScreen ? readBuffer.depthTexture : null;
    u.uDepth.value = depth;
    u.uUseDepth.value = depth ? 1 : 0;
    u.uCamNear.value = cam.near;
    u.uCamFar.value = cam.far;
    u.uCamOrtho.value = cam.isOrthographicCamera ? 1 : 0;

    this._proxy.children = list;
    const mask = cam.layers.mask;
    cam.layers.enable(HAZE_LAYER);
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.render(this._proxy, cam);
    renderer.autoClear = autoClear;
    cam.layers.mask = mask;
    this._proxy.children = EMPTY;
  }
}

// ---------- Свечение воздуха ----------

const _base = new THREE.Color();
const _glow = new THREE.Color();
const WARM = new THREE.Color(1.0, 0.62, 0.28);

/**
 * Дымка подсвечена суммарным светом сцены: цвет тумана = базовый цвет площадки + свет приборов,
 * плотность тумана растёт с дымом. Блайндеры и строб на мгновение заливают светом весь воздух.
 */
export function updateAir(fog, { venueFog, flat, haze, groups, strobe = 0, blinder = 0 }) {
  if (flat || !venueFog) {
    fog.density = 0;
    HAZE.uniforms.uFogDensity.value = 0;
    return;
  }
  _glow.setRGB(0, 0, 0);
  let n = 0;
  for (const key in groups) {
    for (const fx of groups[key]) {
      n++;
      const d = Math.max(0, fx.dimmer);
      if (d <= 0) continue;
      const w = d * (fx.isBeam ? 0.45 : 1); // широкий wash освещает больше воздуха, чем узкий beam
      _glow.r += fx.color.r * w;
      _glow.g += fx.color.g * w;
      _glow.b += fx.color.b * w;
    }
  }
  _glow.multiplyScalar(n ? (0.03 * haze) / (4 + 0.6 * n) : 0);
  fog.color.copy(_base.set(venueFog[0]));
  fog.color.add(_glow);
  if (strobe > 0) fog.color.add(_glow.setRGB(0.07, 0.07, 0.075).multiplyScalar(strobe));
  if (blinder > 0) fog.color.add(_glow.copy(WARM).multiplyScalar(0.035 * blinder));
  fog.density = venueFog[1] * (0.55 + 0.65 * haze);
  HAZE.uniforms.uFogDensity.value = fog.density;
}
