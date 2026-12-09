import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

import { initTextures, M } from './materials.js';
import { buildRig } from './truss.js';
import { buildStage, Crowd, STAGE } from './stage.js';
import { buildPA } from './pa.js';
import { buildBackline } from './backline.js';
import { LedScreen } from './led.js';
import { MovingHead, Blinder, Strobe } from './fixtures.js';
import { Show } from './show.js';
import { buildUI } from './ui.js';

const loader = document.getElementById('loader');
window.addEventListener('error', (e) => {
  loader.classList.remove('done');
  loader.textContent = `Ошибка: ${e.message}`;
});

RectAreaLightUniformsLib.init();
initTextures();

// ---------- Рендерер, сцена, камера ----------

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
const dpr = Math.min(window.devicePixelRatio, 1.5);
renderer.setPixelRatio(dpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x030305);
scene.fog = new THREE.FogExp2(0x040406, 0.011);

// Окружение — только для бликов на металле (ферма, хром); уровень = «дежурный свет»
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.16;

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 300);
camera.position.set(0, 4.2, 27);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 4.4, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 1.5;
controls.maxDistance = 90;
controls.autoRotateSpeed = 0.6;
controls.update();

// ---------- Конструкция и объекты ----------

const rig = buildRig({ halfX: 7, halfZ: 6.8, height: 9.2, midZ: 1.0, wingX: 11 });
scene.add(rig.group);

const stage = buildStage();
scene.add(stage.group);
scene.add(buildPA(rig));
scene.add(buildBackline());

const LED_Z = -rig.halfZ + 0.05;
const led = new LedScreen({ width: 11, height: 6, bottom: 2.6, z: LED_Z });
scene.add(led.root);
// цепи подвеса экрана
{
  const top = 2.6 + 6 + 0.17;
  const chainGeo = new THREE.CylinderGeometry(0.012, 0.012, rig.bottom - top, 6);
  for (const x of [-4.5, -1.5, 1.5, 4.5]) {
    const chain = new THREE.Mesh(chainGeo, M.steel);
    chain.position.set(x, (top + rig.bottom) / 2, LED_Z - 0.05);
    scene.add(chain);
  }
}

const crowd = new Crowd();
scene.add(crowd.mesh);

// ---------- Свет ----------

const lights = new THREE.Group();
lights.name = 'fixtures';
scene.add(lights);

const groups = { front: [], mid: [], floor: [] };
const hangY = rig.bottom - 0.03;

[-5, -3, -1, 1, 3, 5].forEach((x, i) => {
  const fx = new MovingHead({ type: 'wash', hanging: true, beamLength: 16, index: i });
  fx.root.position.set(x, hangY, rig.halfZ);
  lights.add(fx.root);
  groups.front.push(fx);
});

[-5, -3, -1, 1, 3, 5].forEach((x, i) => {
  const fx = new MovingHead({ type: 'beam', hanging: true, beamLength: 22, index: i });
  fx.root.position.set(x, hangY, rig.midZ);
  lights.add(fx.root);
  groups.mid.push(fx);
});

[-5.4, -3.9, -2.2, 2.2, 3.9, 5.4].forEach((x, i) => {
  const fx = new MovingHead({ type: 'beam', hanging: false, beamLength: 26, index: i });
  fx.root.position.set(x, STAGE.height, -5.55);
  lights.add(fx.root);
  groups.floor.push(fx);
});

for (const g of Object.values(groups)) for (const fx of g) fx.finalize();

// Блайндеры на передней ферме — в зал
const blinders = [-2, 2].map((x) => {
  const b = new Blinder();
  b.root.position.set(x, rig.bottom - 0.42, rig.halfZ + 0.05);
  b.root.rotation.x = 0.35;
  lights.add(b.root);
  return b;
});
const blinderLight = new THREE.SpotLight(0xffa860, 0, 0, 0.75, 0.7, 2);
blinderLight.position.set(0, rig.bottom - 0.4, rig.halfZ + 0.3);
blinderLight.target.position.set(0, 0, 19);
scene.add(blinderLight, blinderLight.target);

// Стробы на задней ферме над экраном
const strobes = [-4.5, -1.5, 1.5, 4.5].map((x) => {
  const s = new Strobe();
  s.root.position.set(x, rig.height, -rig.halfZ + 0.3);
  lights.add(s.root);
  return s;
});
const strobeLight = new THREE.PointLight(0xffffff, 0, 0, 2);
strobeLight.position.set(0, 8.2, -2);
scene.add(strobeLight);

// ---------- Шоу и пульт ----------

const show = new Show({ groups, blinders, strobes, led, strobeLight, blinderLight });

// Постобработка: MSAA-цель + bloom
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(dpr);
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.75, 0.55, 0.8);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const env = {
  get bloom() { return bloom.strength; },
  set bloom(v) { bloom.strength = v; },
  _house: 0.2,
  get house() { return this._house; },
  set house(v) {
    this._house = v;
    scene.environmentIntensity = 0.04 + v * 0.6;
  },
  get crowd() { return crowd.mesh.visible; },
  set crowd(v) { crowd.mesh.visible = v; },
  dance: true,
};
env.house = 0.2;

// Камера: ракурсы с плавным перелётом
const camPresets = [
  { name: 'Зал', pos: [0, 4.2, 27], target: [0, 4.4, 0] },
  { name: 'Первый ряд', pos: [4.2, 1.9, 12.2], target: [0, 4.4, 0] },
  { name: 'Сбоку', pos: [-21, 7.5, 13], target: [0, 4.2, 0] },
  { name: 'Сверху', pos: [0, 31, 17], target: [0, 1.5, 0] },
  { name: 'Со сцены', pos: [0.7, 3.7, -5.0], target: [0, 3.2, 14] },
  { name: 'С фермы', pos: [8.6, 9.8, 9.6], target: [0, 2.4, -1] },
];
const camAnim = { active: false, t: 0, from: null, to: null };
const cameraCtl = {
  presets: camPresets,
  current: 0,
  get orbit() { return controls.autoRotate; },
  set orbit(v) { controls.autoRotate = v; },
  go(i) {
    const p = camPresets[i];
    this.current = i;
    camAnim.from = { pos: camera.position.clone(), target: controls.target.clone() };
    camAnim.to = { pos: new THREE.Vector3(...p.pos), target: new THREE.Vector3(...p.target) };
    camAnim.t = 0;
    camAnim.active = true;
  },
  next() {
    this.go((this.current + 1) % camPresets.length);
  },
};
controls.addEventListener('start', () => {
  camAnim.active = false;
});

const ui = buildUI({ show, led, camera: cameraCtl, env });

show.applyPreset(2);
show.state.auto = true;
ui.refresh();

// ---------- Цикл ----------

// Шейдеры (18 прожекторов + свет экрана) компилируются заранее и параллельно — без долгой заморозки первого кадра
try {
  await renderer.compileAsync(scene, camera);
} catch (err) {
  console.warn('compileAsync недоступен, шейдеры соберутся на первом кадре', err);
}

const timer = new THREE.Timer();
timer.connect(document);
const beatDot = document.getElementById('beat-dot');
const fpsEl = document.getElementById('hud-fps');
const stripColor = new THREE.Color();
let fpsFrames = 0;
let fpsTime = 0;
let first = true;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

renderer.setAnimationLoop((ts) => {
  timer.update(ts);
  const dt = Math.min(timer.getDelta(), 0.05);

  if (camAnim.active) {
    camAnim.t = Math.min(1, camAnim.t + dt / 1.6);
    const e = ease(camAnim.t);
    camera.position.lerpVectors(camAnim.from.pos, camAnim.to.pos, e);
    controls.target.lerpVectors(camAnim.from.target, camAnim.to.target, e);
    if (camAnim.t >= 1) camAnim.active = false;
  }
  controls.update(dt);

  show.update(dt, camera);

  show.frontColor(stripColor);
  stage.stripMat.color.copy(stripColor).multiplyScalar(2.2);

  if (crowd.mesh.visible) crowd.update(show.beat, env.dance ? 1 : 0);

  beatDot.classList.toggle('on', show.beat % 1 < 0.15);

  fpsFrames++;
  fpsTime += dt;
  if (fpsTime > 0.5) {
    fpsEl.textContent = `${Math.round(fpsFrames / fpsTime)} fps`;
    fpsFrames = 0;
    fpsTime = 0;
  }

  composer.render(dt);

  if (first) {
    first = false;
    loader.classList.add('done');
  }
});

// Сцена центрируется в свободной от пульта части экрана
function updateViewOffset() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const panelOpen = !document.body.classList.contains('panel-hidden') && w > 700;
  const shift = panelOpen ? document.getElementById('panel').offsetWidth / 2 : 0;
  camera.aspect = w / h;
  if (shift) camera.setViewOffset(w, h, shift, 0, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  updateViewOffset();
});
new MutationObserver(updateViewOffset).observe(document.body, { attributes: true, attributeFilter: ['class'] });
updateViewOffset();

// Для отладки из консоли
window.__stage = { scene, camera, controls, show, led, renderer, composer, cameraCtl, camAnim, env };
