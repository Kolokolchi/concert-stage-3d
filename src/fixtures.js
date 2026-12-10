import * as THREE from 'three';
import { M, TEX } from './materials.js';

const DEG = Math.PI / 180;
const _q = new THREE.Quaternion();

/** Глобальные флаги отрисовки приборов (план выключает лучи). */
export const FX = { beams: true };
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

// ---------- Объёмный луч (конус в дыму) ----------

const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true);
beamGeo.translate(0, 0.5, 0); // y: 0 (линза) → 1 (конец луча)

const beamVertex = /* glsl */ `
  uniform float uLength;
  uniform float uR0;
  uniform float uR1;
  varying float vV;
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vWorld;
  void main() {
    float v = position.y;
    float r = mix(uR0, uR1, v);
    vec3 p = vec3(position.x * r, v * uLength, position.z * r);
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    vV = v;
    vec3 n = normalize(vec3(position.x, -(uR1 - uR0) / uLength, position.z));
    vN = normalize(mat3(modelMatrix) * n);
    vView = cameraPosition - wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const beamFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uHaze;
  uniform float uTime;
  uniform float uSoft;
  varying float vV;
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vWorld;
  void main() {
    vec3 V = normalize(vView);
    // clamp обязателен: pow() от отрицательного числа даёт NaN, а bloom размазывает его на весь кадр
    float v = clamp(vV, 0.0, 1.0);
    float facing = clamp(abs(dot(normalize(vN), V)), 0.0, 1.0);
    float core = pow(facing, uSoft);
    float fall = pow(1.0 - v, 1.35);
    float nearBoost = 1.0 + 1.8 * exp(-v * 22.0);
    // «живой» дым: медленно плывущие неоднородности
    vec3 w = vWorld * 0.55;
    float n = sin(w.x + uTime * 0.35) * sin(w.y * 1.3 - uTime * 0.25) * sin(w.z * 0.9 + uTime * 0.3);
    n = 0.72 + 0.28 * n;
    float a = uIntensity * uHaze * core * fall * nearBoost * n;
    gl_FragColor = vec4(uColor * max(a, 0.0), 1.0);
  }
`;

function makeBeamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(1, 1, 1) },
      uIntensity: { value: 0 },
      uHaze: { value: 0.6 },
      uTime: { value: 0 },
      uLength: { value: 18 },
      uR0: { value: 0.1 },
      uR1: { value: 2 },
      uSoft: { value: 2.0 },
    },
    vertexShader: beamVertex,
    fragmentShader: beamFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ---------- Общие геометрии приборов ----------

const G = {
  base: new THREE.BoxGeometry(0.44, 0.16, 0.34),
  display: new THREE.BoxGeometry(0.1, 0.05, 0.005),
  turntable: new THREE.CylinderGeometry(0.15, 0.15, 0.03, 24),
  arm: new THREE.BoxGeometry(0.05, 0.44, 0.13),
  yokeBar: new THREE.BoxGeometry(0.48, 0.05, 0.13),
  hub: new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16),
  washHead: new THREE.CylinderGeometry(0.19, 0.16, 0.36, 28),
  washBezel: new THREE.TorusGeometry(0.185, 0.014, 8, 32),
  washLens: new THREE.CircleGeometry(0.172, 32),
  beamHead: new THREE.CylinderGeometry(0.125, 0.15, 0.42, 24),
  beamNose: new THREE.CylinderGeometry(0.085, 0.12, 0.1, 24),
  beamLens: new THREE.CircleGeometry(0.075, 24),
  clamp: new THREE.BoxGeometry(0.06, 0.14, 0.08),
};
for (const g of Object.values(G)) g.userData.shared = true;
beamGeo.userData.shared = true;

/**
 * Моторизованная голова (moving head).
 * Локальная система: в «стоячем» положении основание внизу, луч при tilt=0 смотрит вверх (+Y).
 * Подвесной прибор — тот же прибор, перевёрнутый на 180°.
 */
export class MovingHead {
  constructor({ type = 'wash', hanging = true, beamLength = 18, index = 0 } = {}) {
    this.type = type;
    this.hanging = hanging;
    this.index = index;
    this.isBeam = type === 'beam';

    this.root = new THREE.Group();
    this.yoke = new THREE.Group();
    this.head = new THREE.Group();
    this.root.add(this.yoke);
    this.yoke.add(this.head);

    // Корпус-основание
    const base = new THREE.Mesh(G.base, M.plastic);
    base.position.y = 0.08;
    this.root.add(base);
    const display = new THREE.Mesh(G.display, new THREE.MeshBasicMaterial({ color: 0x2a6bff }));
    display.position.set(0, 0.08, 0.171);
    this.root.add(display);
    if (hanging) {
      for (const x of [-0.12, 0.12]) {
        const clamp = new THREE.Mesh(G.clamp, M.darkSteel);
        clamp.position.set(x, -0.06, 0);
        this.root.add(clamp);
      }
    }

    // Лира (pan)
    const tt = new THREE.Mesh(G.turntable, M.plastic);
    tt.position.y = 0.175;
    this.yoke.add(tt);
    const bar = new THREE.Mesh(G.yokeBar, M.plastic);
    bar.position.y = 0.21;
    this.yoke.add(bar);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(G.arm, M.plastic);
      arm.position.set(sx * 0.215, 0.42, 0);
      this.yoke.add(arm);
    }

    // Голова (tilt)
    this.pivotY = 0.52;
    this.head.position.y = this.pivotY;
    for (const sx of [-1, 1]) {
      const hub = new THREE.Mesh(G.hub, M.darkSteel);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = sx * 0.19;
      this.head.add(hub);
    }

    let lensY;
    let lensR;
    if (this.isBeam) {
      const body = new THREE.Mesh(G.beamHead, M.plastic);
      this.head.add(body);
      const nose = new THREE.Mesh(G.beamNose, M.plastic);
      nose.position.y = 0.26;
      this.head.add(nose);
      lensY = 0.312;
      lensR = 0.075;
      this.lensMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
      const lens = new THREE.Mesh(G.beamLens, this.lensMat);
      lens.rotation.x = -Math.PI / 2;
      lens.position.y = lensY;
      this.head.add(lens);
    } else {
      const body = new THREE.Mesh(G.washHead, M.plastic);
      this.head.add(body);
      const bezel = new THREE.Mesh(G.washBezel, M.darkSteel);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.y = 0.18;
      this.head.add(bezel);
      lensY = 0.182;
      lensR = 0.17;
      this.lensMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: TEX.lens });
      const lens = new THREE.Mesh(G.washLens, this.lensMat);
      lens.rotation.x = -Math.PI / 2;
      lens.position.y = lensY;
      this.head.add(lens);
    }
    this.lensY = lensY;
    this.lensR = lensR;

    // Луч в дыму
    this.beamLength = beamLength;
    this.beamMat = makeBeamMaterial();
    this.beamMat.uniforms.uLength.value = beamLength;
    this.beamMat.uniforms.uR0.value = lensR * 0.9;
    this.beamMat.uniforms.uSoft.value = this.isBeam ? 1.4 : 2.2;
    this.beam = new THREE.Mesh(beamGeo, this.beamMat);
    this.beam.position.y = lensY + 0.002;
    this.beam.frustumCulled = false;
    this.beam.renderOrder = 10;
    this.beam.raycast = () => {};
    this.beam.userData.noBounds = true;
    this.head.add(this.beam);

    // Блик линзы (виден, когда прибор смотрит в камеру)
    this.flareMat = new THREE.SpriteMaterial({
      map: TEX.flare,
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0,
    });
    this.flare = new THREE.Sprite(this.flareMat);
    this.flare.position.y = lensY + 0.03;
    const fs = this.isBeam ? 1.1 : 1.6;
    this.flare.scale.set(fs, fs, 1);
    this.flare.renderOrder = 11;
    this.flare.raycast = () => {};
    this.flare.userData.noBounds = true;
    this.head.add(this.flare);

    // Настоящий источник света выдаёт пул (LightPool): число SpotLight в сцене постоянно
    this.light = null;
    this.lightGain = 1;

    if (hanging) this.root.rotation.x = Math.PI;

    // Состояние (текущее и целевое)
    this.pan = 0;
    this.tilt = 0;
    this.targetPan = 0;
    this.targetTilt = 0;
    this.color = new THREE.Color(1, 1, 1);
    this.targetColor = new THREE.Color(1, 1, 1);
    this.dimmer = 0;
    this.targetDimmer = 0;
    this.zoom = this.isBeam ? 5 : 22;
    this.targetZoom = this.zoom;
    this.motorSpeed = 7;
    this.maxCandela = this.isBeam ? 2600 : 1150;

    this._invQ = new THREE.Quaternion();
    this._pivot = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
  }

  /** Вызвать после установки позиции root и добавления в сцену. */
  finalize() {
    this.root.updateMatrixWorld(true);
    this.root.getWorldQuaternion(this._invQ).invert();
    this.yoke.localToWorld(this._pivot.set(0, this.pivotY, 0));
  }

  get worldPivot() {
    return this._pivot;
  }

  /** Направить луч по мировому направлению. */
  aimDirection(dir) {
    const d = this._tmp.copy(dir).normalize().applyQuaternion(this._invQ);
    const tilt = Math.acos(THREE.MathUtils.clamp(d.y, -1, 1));
    // Мягкое ограничение наклона ~±135°
    this.targetTilt = Math.min(tilt, 135 * DEG);
    if (Math.abs(d.x) + Math.abs(d.z) > 1e-4) this.targetPan = Math.atan2(d.x, d.z);
  }

  /** Направить луч в точку мира. */
  aimAt(point) {
    this.aimDirection(this._dir.subVectors(point, this._pivot));
  }

  /** Направление по углам: yaw 0° — в зал (+Z), 90° — вправо (+X); pitch: −90° вниз, +90° вверх. */
  aimYawPitch(yawDeg, pitchDeg) {
    const y = yawDeg * DEG;
    const p = THREE.MathUtils.clamp(pitchDeg, -89.5, 89.5) * DEG;
    this._dir.set(Math.cos(p) * Math.sin(y), Math.sin(p), Math.cos(p) * Math.cos(y));
    this.aimDirection(this._dir);
  }

  update(dt, time, haze, camera) {
    // Моторы pan/tilt
    const k = 1 - Math.exp(-dt * this.motorSpeed);
    let dp = this.targetPan - this.pan;
    dp = Math.atan2(Math.sin(dp), Math.cos(dp));
    this.pan += dp * k;
    this.tilt += (this.targetTilt - this.tilt) * k;
    this.yoke.rotation.y = this.pan;
    this.head.rotation.x = this.tilt;

    // Цвет, диммер, зум
    const kc = 1 - Math.exp(-dt * 14);
    this.color.lerp(this.targetColor, kc);
    const kd = this.snap ? 1 : 1 - Math.exp(-dt * 40);
    this.dimmer += (this.targetDimmer - this.dimmer) * kd;
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dt * 5));

    const dim = Math.max(0, this.dimmer);
    const half = (this.zoom * DEG) / 2;
    const r1 = this.lensR + Math.tan(half) * this.beamLength;
    const u = this.beamMat.uniforms;
    u.uR1.value = r1;
    u.uColor.value.copy(this.color);
    // узкий луч концентрирует энергию — визуально плотнее
    const focus = THREE.MathUtils.clamp(Math.pow(18 / this.zoom, 0.55), 0.7, 3.2);
    u.uIntensity.value = dim * (this.isBeam ? 0.55 : 0.32) * focus;
    u.uHaze.value = haze;
    u.uTime.value = time;
    this.beam.visible = FX.beams && dim > 0.002 && haze > 0.001;

    this.lensMat.color.copy(this.color).multiplyScalar(dim * (this.isBeam ? 6 : 3.5));

    if (camera || this.light) this._dir.set(0, 1, 0).applyQuaternion(this.head.getWorldQuaternion(_q));

    if (this.light) {
      const L = this.light;
      this.head.localToWorld(L.position.set(0, this.lensY, 0));
      L.target.position.copy(L.position).addScaledVector(this._dir, 10);
      L.target.updateMatrixWorld();
      L.color.copy(this.color);
      L.intensity = dim * this.maxCandela * focus * 0.6 * this.lightGain;
      L.angle = Math.min(half * 1.05, 1.2);
    }

    // Блик: насколько луч направлен в камеру
    if (camera) {
      this.flare.getWorldPosition(_v);
      const toCam = _v2.subVectors(camera.position, _v).normalize();
      const facing = Math.max(0, this._dir.dot(toCam));
      const cone = Math.cos(Math.min(half * 1.6 + 6 * DEG, 1.4));
      const f = THREE.MathUtils.smoothstep(facing, cone, 1);
      this.flareMat.opacity = Math.min(1, dim * (0.15 + 0.85 * f * f));
      this.flareMat.color.copy(this.color);
    }
  }
}

// ---------- Блайндер 2×2 (светит в зал) ----------

export class Blinder {
  constructor() {
    this.root = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.2), M.plastic);
    this.root.add(housing);
    this.cellMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const cellGeo = new THREE.CircleGeometry(0.12, 24);
    const ringGeo = new THREE.TorusGeometry(0.13, 0.012, 6, 24);
    for (const x of [-0.15, 0.15]) {
      for (const y of [-0.15, 0.15]) {
        const cell = new THREE.Mesh(cellGeo, this.cellMat);
        cell.position.set(x, y, 0.101);
        this.root.add(cell);
        const ring = new THREE.Mesh(ringGeo, M.chrome);
        ring.position.set(x, y, 0.102);
        this.root.add(ring);
      }
    }
    this.level = 0;
    this.warm = new THREE.Color(1.0, 0.62, 0.28);
  }

  update(dt, hold) {
    if (hold) this.level = Math.min(1, this.level + dt * 25);
    else this.level = Math.max(0, this.level - dt * 3.2);
    const l = this.level;
    this.cellMat.color.copy(this.warm).multiplyScalar(l * 9 + (l > 0 ? 0.05 : 0));
  }
}

// ---------- Стробоскоп ----------

export class Strobe {
  constructor() {
    this.root = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.16), M.plastic);
    this.root.add(housing);
    this.panelMat = new THREE.MeshBasicMaterial({ color: 0x080808 });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.1), this.panelMat);
    panel.position.z = 0.081;
    this.root.add(panel);
    this.flash = 0;
  }

  update(on) {
    this.flash = on ? 1 : 0;
    this.panelMat.color.setScalar(on ? 14 : 0.03);
  }
}

// ---------- Пул источников света ----------

/**
 * Постоянный набор SpotLight. Приборы получают источник из пула; если приборов больше,
 * свет достаётся равномерно выбранным приборам с увеличенной яркостью (gain).
 */
export class LightPool {
  constructor(scene, size = 20) {
    this.lights = [];
    for (let i = 0; i < size; i++) {
      const l = new THREE.SpotLight(0xffffff, 0, 0, 20 * DEG, 0.4, 2);
      l.position.set(0, -100, 0);
      scene.add(l, l.target);
      this.lights.push(l);
    }
  }

  /** groups — массивы приборов в порядке приоритета. */
  assign(groups) {
    for (const l of this.lights) l.intensity = 0;
    const all = groups.flat();
    for (const fx of all) fx.light = null;
    const P = this.lights.length;
    const F = all.length;
    if (!F) return;
    const bind = (fx, l, gain) => {
      fx.light = l;
      fx.lightGain = gain;
      l.penumbra = fx.isBeam ? 0.25 : 0.55;
    };
    if (F <= P) {
      all.forEach((fx, i) => bind(fx, this.lights[i], 1));
      return;
    }
    const counts = groups.map((g) => g.length);
    const alloc = counts.map((n) => (n ? Math.max(1, Math.floor((P * n) / F)) : 0));
    let sum = alloc.reduce((a, b) => a + b, 0);
    while (sum < P) {
      let best = -1;
      let ratio = 0;
      counts.forEach((n, i) => {
        if (alloc[i] < n && n / alloc[i] > ratio) {
          ratio = n / alloc[i];
          best = i;
        }
      });
      if (best < 0) break;
      alloc[best]++;
      sum++;
    }
    while (sum > P) {
      const i = alloc.indexOf(Math.max(...alloc));
      alloc[i]--;
      sum--;
    }
    let li = 0;
    groups.forEach((g, gi) => {
      const a = alloc[gi];
      for (let k = 0; k < a; k++) {
        const idx = Math.min(g.length - 1, Math.round(((k + 0.5) * g.length) / a - 0.5));
        bind(g[idx], this.lights[li++], g.length / a);
      }
    });
  }
}

// ---------- Т-стойка для приборов без фермы ----------

export function buildTBar(height = 3, bar = 1.6) {
  const g = new THREE.Group();
  const up = new THREE.Vector3(0, 1, 0);
  const rod = (a, b, r, mat = M.darkSteel) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), mat);
    m.position.addVectors(a, b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, d.normalize());
    g.add(m);
  };
  rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, height, 0), 0.03);
  rod(new THREE.Vector3(-bar / 2, height, 0), new THREE.Vector3(bar / 2, height, 0), 0.03, M.steel);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    rod(new THREE.Vector3(0, 0.9, 0), new THREE.Vector3(Math.cos(a) * 0.85, 0.02, Math.sin(a) * 0.85), 0.018);
  }
  return g;
}

