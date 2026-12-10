import * as THREE from 'three';
import { M, TEX } from './materials.js';
import { HAZE_GLSL, HAZE_LAYER, hazeUniforms } from './haze.js';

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
  varying vec3 vLight;
  void main() {
    float v = position.y;
    float r = mix(uR0, uR1, v);
    vec3 p = vec3(position.x * r, v * uLength, position.z * r);
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    vLight = wp.xyz - (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; // от линзы — куда летит свет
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
  uniform float uSoft;
  varying float vV;
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vWorld;
  varying vec3 vLight;
  ${HAZE_GLSL}
  void main() {
    float dist = length(vView);
    vec3 V = vView / max(dist, 1e-4);
    // clamp обязателен: pow() от отрицательного числа даёт NaN, а bloom размазывает его на весь кадр
    float v = clamp(vV, 0.0, 1.0);
    float facing = clamp(abs(dot(normalize(vN), V)), 0.0, 1.0);
    float core = pow(facing, uSoft);
    float fall = pow(1.0 - v, 1.35);
    float nearBoost = 1.0 + 1.8 * exp(-v * 22.0);
    // луч виден настолько, насколько в этом месте плотный дым и насколько свет рассеивается в нашу сторону
    float dens = hazeDensity(vWorld);
    float phase = hazePhase(dot(normalize(vLight), V));
    float a = uIntensity * uHaze * core * fall * nearBoost * dens * phase * hazeSoft() * hazeTransmittance(dist);
    gl_FragColor = vec4(uColor * max(a, 0.0), 1.0);
  }
`;

function makeBeamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...hazeUniforms(), // общие: поле дыма, ветер, глубина кадра — одни объекты на все лучи
      uColor: { value: new THREE.Color(1, 1, 1) },
      uIntensity: { value: 0 },
      uHaze: { value: 0.6 },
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
  // Spot (профиль)
  spotHead: new THREE.CylinderGeometry(0.15, 0.17, 0.5, 28),
  spotNose: new THREE.CylinderGeometry(0.115, 0.14, 0.09, 28),
  spotRing: new THREE.TorusGeometry(0.11, 0.012, 8, 28),
  spotLens: new THREE.CircleGeometry(0.105, 28),
  // Лазер
  laserHead: new THREE.BoxGeometry(0.3, 0.3, 0.2),
  laserVent: new THREE.BoxGeometry(0.24, 0.2, 0.01),
  laserLens: new THREE.CircleGeometry(0.022, 16),
  // PAR
  parFoot: new THREE.BoxGeometry(0.34, 0.024, 0.2),
  parBracket: new THREE.BoxGeometry(0.34, 0.03, 0.05),
  parStrap: new THREE.BoxGeometry(0.025, 0.22, 0.05),
  parCan: new THREE.CylinderGeometry(0.128, 0.11, 0.26, 24),
  parBack: new THREE.CylinderGeometry(0.09, 0.07, 0.04, 16),
  parBezel: new THREE.TorusGeometry(0.124, 0.01, 6, 24),
  parLens: new THREE.CircleGeometry(0.115, 24),
  // LED-линейка
  barFoot: new THREE.BoxGeometry(1.12, 0.024, 0.14),
  barEnd: new THREE.BoxGeometry(0.03, 0.16, 0.07),
  barBody: new THREE.BoxGeometry(1.02, 0.1, 0.13),
  barCell: new THREE.CircleGeometry(0.045, 16),
};
for (const g of Object.values(G)) g.userData.shared = true;
beamGeo.userData.shared = true;

/**
 * Типы приборов: подвижность (pan/tilt), диапазон зума, сила света (кд в условных единицах сцены),
 * яркость луча в дыму, мягкость края, размер блика, яркость линзы, потребление (кВт).
 * light: false — прибор не получает SpotLight из пула (лазер ничего не освещает, только рисует лучи).
 */
export const FIXTURE_SPEC = {
  wash: { name: 'Wash', pan: true, tilt: true, zoom: [8, 45], cd: 1150, beam: 0.32, soft: 2.2, flare: 1.6, lens: 3.5, kw: 0.35, light: true },
  beam: { name: 'Beam', pan: true, tilt: true, zoom: [1.5, 8], cd: 2600, beam: 0.55, soft: 1.4, flare: 1.1, lens: 6, kw: 0.28, light: true },
  spot: { name: 'Spot', pan: true, tilt: true, zoom: [7, 32], cd: 1900, beam: 0.42, soft: 1.75, flare: 1.3, lens: 4.5, kw: 0.45, light: true },
  par: { name: 'PAR', pan: false, tilt: false, zoom: [18, 40], cd: 650, beam: 0.24, soft: 2.6, flare: 1.2, lens: 3, kw: 0.15, light: true },
  bar: { name: 'Bar', pan: false, tilt: true, zoom: [20, 45], cd: 900, beam: 0.2, soft: 2.4, flare: 0.8, lens: 3, kw: 0.25, light: true },
  laser: { name: 'Laser', pan: true, tilt: true, zoom: [4, 40], cd: 0, beam: 1.1, soft: 0.8, flare: 0.45, lens: 8, kw: 0.12, light: false },
};

const PAR_TILT = 24 * DEG; // PAR неподвижен: светит под этим углом от оси, направление задаёт поворот на плане
const LASER_BEAMS = 7;

/**
 * Световой прибор. Для wash/beam/spot/laser — моторизованная голова на лире, PAR — банка на скобе,
 * Bar — LED-линейка с моторизованным наклоном.
 * Локальная система: в «стоячем» положении основание внизу, луч при tilt=0 смотрит вверх (+Y).
 * Подвесной прибор — тот же прибор, перевёрнутый на 180° (setHanging).
 */
export class MovingHead {
  constructor({ type = 'wash', hanging = true, beamLength = 18, index = 0 } = {}) {
    this.type = FIXTURE_SPEC[type] ? type : 'wash';
    this.spec = FIXTURE_SPEC[this.type];
    this.isBeam = this.type === 'beam';
    this.isLaser = this.type === 'laser';
    this.hanging = false;
    this.index = index;

    this.root = new THREE.Group();
    this.yoke = new THREE.Group();
    this.head = new THREE.Group();
    this.root.add(this.yoke);
    this.yoke.add(this.head);
    this.clamps = [];

    if (this.type === 'par') this._buildPar();
    else if (this.type === 'bar') this._buildBar();
    else this._buildMoving();

    // Луч(и) в дыму
    this.beamLength = this.isLaser ? Math.max(beamLength, 30) : beamLength;
    this.beamMat = makeBeamMaterial();
    const u = this.beamMat.uniforms;
    u.uLength.value = this.beamLength;
    u.uR0.value = this.isLaser ? 0.004 : this.lensR * 0.9;
    u.uSoft.value = this.spec.soft;
    this.beams = [];
    const addBeam = (parent, x = 0, y = this.lensY + 0.002) => {
      const b = new THREE.Mesh(beamGeo, this.beamMat);
      b.position.set(x, y, 0);
      b.frustumCulled = false;
      b.renderOrder = 10;
      b.layers.set(HAZE_LAYER); // рисует HazePass после непрозрачной сцены
      b.raycast = () => {};
      b.userData.noBounds = true;
      parent.add(b);
      this.beams.push(b);
      return b;
    };
    if (this.isLaser) {
      this.fan = new THREE.Group();
      this.fan.position.y = this.lensY + 0.002;
      this.head.add(this.fan);
      for (let i = 0; i < LASER_BEAMS; i++) addBeam(this.fan, 0, 0);
    } else if (this.type === 'bar') {
      for (const x of [-0.375, -0.125, 0.125, 0.375]) addBeam(this.head, x);
    } else addBeam(this.head);
    this.beam = this.beams[0];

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
    this.flare.position.y = this.lensY + 0.03;
    const fs = this.spec.flare;
    this.flare.scale.set(this.type === 'bar' ? fs * 2.2 : fs, fs, 1);
    this.flare.renderOrder = 11;
    this.flare.raycast = () => {};
    this.flare.userData.noBounds = true;
    this.head.add(this.flare);

    // Настоящий источник света выдаёт пул (LightPool): число SpotLight в сцене постоянно
    this.light = null;
    this.lightGain = 1;

    // Состояние (текущее и целевое)
    this.pan = 0;
    this.tilt = this.type === 'par' ? PAR_TILT : 0;
    this.targetPan = 0;
    this.targetTilt = this.tilt;
    this.color = new THREE.Color(1, 1, 1);
    this.targetColor = new THREE.Color(1, 1, 1);
    this.dimmer = 0;
    this.targetDimmer = 0;
    this.zoom = THREE.MathUtils.clamp(this.isBeam ? 5 : 22, this.spec.zoom[0], this.spec.zoom[1]);
    this.targetZoom = this.zoom;
    this.motorSpeed = 7;
    this.maxCandela = this.spec.cd;

    this._invQ = new THREE.Quaternion();
    this._pivot = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._tmp = new THREE.Vector3();

    this.setHanging(hanging);
  }

  /** Подвес на ферме (перевёрнут, со струбцинами) или на полу/опоре. */
  setHanging(h) {
    this.hanging = !!h;
    this.root.rotation.x = this.hanging ? Math.PI : 0;
    for (const c of this.clamps) c.visible = this.hanging;
  }

  _clamp(x, y = -0.06) {
    const c = new THREE.Mesh(G.clamp, M.darkSteel);
    c.position.set(x, y, 0);
    c.userData.noBounds = true;
    this.root.add(c);
    this.clamps.push(c);
  }

  /** Голова на лире: wash, beam, spot, laser. */
  _buildMoving() {
    const t = this.type;
    const base = new THREE.Mesh(G.base, M.plastic);
    base.position.y = 0.08;
    this.root.add(base);
    const display = new THREE.Mesh(G.display, new THREE.MeshBasicMaterial({ color: t === 'laser' ? 0x2aff7a : 0x2a6bff }));
    display.position.set(0, 0.08, 0.171);
    this.root.add(display);
    for (const x of [-0.12, 0.12]) this._clamp(x);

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

    const lens = (geo, y, r, map) => {
      this.lensMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: map || null });
      const m = new THREE.Mesh(geo, this.lensMat);
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      this.head.add(m);
      this.lensY = y;
      this.lensR = r;
    };

    if (t === 'beam') {
      this.head.add(new THREE.Mesh(G.beamHead, M.plastic));
      const nose = new THREE.Mesh(G.beamNose, M.plastic);
      nose.position.y = 0.26;
      this.head.add(nose);
      lens(G.beamLens, 0.312, 0.075);
    } else if (t === 'spot') {
      // профильный прибор: длинный корпус, объектив с гобо-колесом
      this.head.add(new THREE.Mesh(G.spotHead, M.plastic));
      const nose = new THREE.Mesh(G.spotNose, M.plastic);
      nose.position.y = 0.29;
      this.head.add(nose);
      const ring = new THREE.Mesh(G.spotRing, M.darkSteel);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.333;
      this.head.add(ring);
      lens(G.spotLens, 0.335, 0.105, TEX.lens);
    } else if (t === 'laser') {
      // лазерный сканер: плоский корпус с узкой апертурой
      this.head.add(new THREE.Mesh(G.laserHead, M.plastic));
      const vent = new THREE.Mesh(G.laserVent, M.darkSteel);
      vent.position.set(0, -0.02, -0.096);
      this.head.add(vent);
      lens(G.laserLens, 0.151, 0.02);
    } else {
      this.head.add(new THREE.Mesh(G.washHead, M.plastic));
      const bezel = new THREE.Mesh(G.washBezel, M.darkSteel);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.y = 0.18;
      this.head.add(bezel);
      lens(G.washLens, 0.182, 0.17, TEX.lens);
    }
  }

  /** LED PAR: банка на U-скобе, без моторов. */
  _buildPar() {
    const foot = new THREE.Mesh(G.parFoot, M.darkSteel);
    foot.position.y = 0.012;
    this.root.add(foot);
    this._clamp(0, -0.06);
    const bottom = new THREE.Mesh(G.parBracket, M.darkSteel);
    bottom.position.y = 0.04;
    this.yoke.add(bottom);
    for (const sx of [-1, 1]) {
      const strap = new THREE.Mesh(G.parStrap, M.darkSteel);
      strap.position.set(sx * 0.155, 0.15, 0);
      this.yoke.add(strap);
    }
    this.pivotY = 0.22;
    this.head.position.y = this.pivotY;
    const can = new THREE.Mesh(G.parCan, M.plastic);
    this.head.add(can);
    const back = new THREE.Mesh(G.parBack, M.darkSteel);
    back.position.y = -0.14;
    this.head.add(back);
    const bezel = new THREE.Mesh(G.parBezel, M.darkSteel);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.y = 0.13;
    this.head.add(bezel);
    this.lensMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: TEX.lens });
    const lens = new THREE.Mesh(G.parLens, this.lensMat);
    lens.rotation.x = -Math.PI / 2;
    lens.position.y = 0.132;
    this.head.add(lens);
    this.lensY = 0.132;
    this.lensR = 0.115;
  }

  /** LED-линейка: 8 ячеек, моторизованный наклон, без поворота. */
  _buildBar() {
    const foot = new THREE.Mesh(G.barFoot, M.darkSteel);
    foot.position.y = 0.012;
    this.root.add(foot);
    for (const x of [-0.32, 0.32]) this._clamp(x);
    for (const sx of [-1, 1]) {
      const end = new THREE.Mesh(G.barEnd, M.darkSteel);
      end.position.set(sx * 0.53, 0.09, 0);
      this.yoke.add(end);
    }
    this.pivotY = 0.13;
    this.head.position.y = this.pivotY;
    this.head.add(new THREE.Mesh(G.barBody, M.plastic));
    this.lensMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    for (let i = 0; i < 8; i++) {
      const cell = new THREE.Mesh(G.barCell, this.lensMat);
      cell.rotation.x = -Math.PI / 2;
      cell.position.set(-0.4375 + i * 0.125, 0.0505, 0);
      this.head.add(cell);
    }
    this.lensY = 0.051;
    this.lensR = 0.05;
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
    const s = this.spec;
    if (!s.pan && !s.tilt) return; // PAR светит туда, куда его повернули на плане
    const d = this._tmp.copy(dir).normalize().applyQuaternion(this._invQ);
    if (!s.pan) {
      // линейка наклоняется только вокруг своей длинной оси
      this.targetPan = 0;
      this.targetTilt = THREE.MathUtils.clamp(Math.atan2(d.z, d.y), -110 * DEG, 110 * DEG);
      return;
    }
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
    const s = this.spec;
    // Моторы pan/tilt
    const k = 1 - Math.exp(-dt * this.motorSpeed);
    let dp = this.targetPan - this.pan;
    dp = Math.atan2(Math.sin(dp), Math.cos(dp));
    this.pan += dp * k;
    this.tilt += (this.targetTilt - this.tilt) * k;
    this.yoke.rotation.y = this.pan;
    this.head.rotation.x = this.tilt;

    // Цвет, диммер, зум (зум ограничен оптикой прибора)
    const kc = 1 - Math.exp(-dt * 14);
    this.color.lerp(this.targetColor, kc);
    const kd = this.snap ? 1 : 1 - Math.exp(-dt * 40);
    this.dimmer += (this.targetDimmer - this.dimmer) * kd;
    const zt = THREE.MathUtils.clamp(this.targetZoom, s.zoom[0], s.zoom[1]);
    this.zoom += (zt - this.zoom) * (1 - Math.exp(-dt * 5));

    const dim = Math.max(0, this.dimmer);
    const u = this.beamMat.uniforms;
    u.uColor.value.copy(this.color);
    u.uHaze.value = haze;
    const show = FX.beams && dim > 0.002 && haze > 0.001;
    let half;
    let focus;
    if (this.isLaser) {
      // веер тонких лучей: ширина — от «зума», лёгкое дрожание сканера
      half = 0.6 * DEG;
      focus = 1;
      u.uR1.value = 0.004 + Math.tan(half) * this.beamLength;
      const fan = (6 + this.zoom * 1.6) * DEG;
      this.beams.forEach((b, i) => {
        const r = LASER_BEAMS > 1 ? i / (LASER_BEAMS - 1) - 0.5 : 0;
        b.rotation.z = r * fan + Math.sin(time * 2.1 + i * 1.7) * 1.2 * DEG;
        b.visible = show;
      });
      u.uIntensity.value = dim * s.beam * 0.72;
    } else {
      half = (this.zoom * DEG) / 2;
      u.uR1.value = this.lensR + Math.tan(half) * this.beamLength;
      // узкий луч концентрирует энергию — визуально плотнее
      focus = THREE.MathUtils.clamp(Math.pow(18 / this.zoom, 0.55), 0.7, 3.2);
      // 0.72 — прежняя средняя яркость «синусного» дыма: плотность в haze.js в среднем 1, калибровка та же
      u.uIntensity.value = dim * s.beam * focus * 0.72;
      for (const b of this.beams) b.visible = show;
    }

    this.lensMat.color.copy(this.color).multiplyScalar(dim * s.lens);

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
      l.penumbra = fx.isBeam ? 0.25 : fx.type === 'spot' ? 0.18 : 0.55;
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

