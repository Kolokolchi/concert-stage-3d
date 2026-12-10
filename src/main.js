import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

import { initTextures } from './materials.js';
import { LightPool } from './fixtures.js';
import { HAZE, HazePass, updateAir } from './haze.js';
import { Show } from './show.js';
import { World } from './world.js';
import { Planner } from './planner.js';
import { AudioEngine } from './audio.js';
import { Presentation } from './presentation.js';
import { createWizard } from './wizard.js';
import { buildConsole, createToast } from './ui.js';
import { createOverlay } from './overlay.js';
import { VENUES, DEFAULT_CONFIG, loadConfig, saveConfig, normalizeConfig, shareUrl } from './config.js';
import { clamp, easeInOut } from './util.js';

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

// Окружение — только для бликов на металле; уровень = «дежурный свет»
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 1500);
camera.position.set(0, 4.2, 27);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 4.4, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 1.5;
controls.maxDistance = 140;
controls.autoRotateSpeed = 0.6;
controls.update();

// ---------- Постоянные источники света (их число не меняется → шейдеры не пересобираются) ----------

const pool = new LightPool(scene, 20);
const areaLight = new THREE.RectAreaLight(0xffffff, 0, 1, 1);
scene.add(areaLight);
const blinderLight = new THREE.SpotLight(0xffa860, 0, 0, 0.75, 0.7, 2);
scene.add(blinderLight, blinderLight.target);
const strobeLight = new THREE.PointLight(0xffffff, 0, 0, 2);
scene.add(strobeLight);

// ---------- Мир из конфигурации ----------

const loaded = loadConfig();
let cfg = loaded.cfg;
const world = new World({ scene, pool, areaLight, blinderLight, strobeLight });
world.build(cfg);
world.ledCtl.setText(cfg.show.title || 'LIVE');
let lastTitle = cfg.show.title;

const show = new Show({ ...world.lights, led: world.ledCtl, strobeLight, blinderLight });
show.setFocus(world.focusPoints());

// Постобработка: MSAA-цель (+ глубина для мягкого обрыва лучей) → лучи в дыму → bloom
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(dpr);
composer.setSize(window.innerWidth, window.innerHeight);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const hazePass = new HazePass(scene, camera);
composer.addPass(hazePass);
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
  get clumps() { return HAZE.clump; },
  set clumps(v) { HAZE.clump = v; },
  get wind() { return HAZE.wind; },
  set wind(v) { HAZE.wind = v; },
  crowd: true,
  dance: true,
};
env.house = VENUES[cfg.venue.type].house;

function applyVenueLook() {
  const v = world.parts.venue;
  scene.fog.color.set(v.fog[0]);
  scene.fog.density = planner?.is2D ? 0 : v.fog[1];
  scene.background.set(v.background ?? 0x030305);
  const V = VENUES[cfg.venue.type];
  controls.maxDistance = V.outdoor ? 160 : Math.max(V.w, V.d) * 1.2;
}

// ---------- Камера: виды шагов, ракурсы пульта, перелёты ----------

const camAnim = { active: false, t: 0, dur: 1.6, from: null, to: null };

function clampView(p) {
  const v = world.d.venue;
  if (v.outdoor) return p;
  return [clamp(p[0], v.x0 + 1, v.x1 - 1), clamp(p[1], 0.6, v.ceiling - 0.6), clamp(p[2], v.z0 + 1, v.z1 - 1)];
}

function stepViews() {
  const d = world.d;
  const S = d.stage;
  const topY = d.truss ? d.truss.height : d.led ? d.led.top : S.H + 4;
  const V = d.venue;
  const R = clamp(Math.max(V.x1 - V.x0, V.z1 - V.z0) * 0.42, 20, 55);
  return {
    venue: [[-R * 0.55, R * 0.5, S.front + R * 0.8], [0, 1.5, S.front + 4]],
    stage: [[S.hw * 0.8 + 4, S.H + 3.6, S.front + Math.max(10, S.W * 0.9)], [0, S.H + 1.2, 0]],
    truss: [[-(S.hw + 9), topY + 2.5, S.front + 11], [0, topY * 0.55, 0]],
    lights: [[0, S.H + 2.2, S.front + Math.max(15, S.W * 1.2)], [0, topY * 0.5 + 0.5, 0]],
    sound: [[S.hw + 13, 6.5, S.front + 17], [0, 3.5, S.front - 1]],
    show: [[0, Math.max(4.2, S.H + 2.8), S.front + Math.max(17, S.W * 1.4)], [0, S.H + 3, 0]],
  };
}

function flyToPose(pos, target, dur = 1.6) {
  camAnim.from = { pos: camera.position.clone(), target: controls.target.clone() };
  camAnim.to = { pos: pos.clone(), target: target.clone() };
  camAnim.t = 0;
  camAnim.dur = dur;
  camAnim.active = true;
}

function flyTo(key) {
  const v = stepViews()[key];
  if (!v) return;
  flyToPose(new THREE.Vector3(...clampView(v[0])), new THREE.Vector3(...v[1]));
}

const PRESET_NAMES = ['Зал', 'Первый ряд', 'Сбоку', 'Сверху', 'Со сцены', 'С фермы'];
function consolePresets() {
  const d = world.d;
  const S = d.stage;
  const T = d.truss;
  const list = [
    [[0, Math.max(4.2, S.H + 2.8), S.front + 17], [0, S.H + 3, 0]],
    [[4.2, 1.9, S.front + 7], [0, S.H + 3, 0]],
    [[-(S.hw + 15), 7.5, S.front + 8], [0, S.H + 2.8, 0]],
    [[0, Math.max(31, (T ? T.height : 8) + 20), S.front + 12], [0, 1.5, 0]],
    [[0.7, S.H + 2.3, S.back + 1], [0, 3.2, S.front + 9]],
    T ? [[T.halfX + 1.6, T.height + 0.6, T.halfZ + 2.8], [0, S.H + 1, -1]] : [[S.hw + 3, S.H + 6, S.front + 3], [0, S.H + 1, -1]],
  ];
  return list.map(([p, t], i) => ({ name: PRESET_NAMES[i], pos: clampView(p), target: t }));
}

const cameraCtl = {
  get presets() {
    return consolePresets();
  },
  current: 0,
  get orbit() { return controls.autoRotate; },
  set orbit(v) { controls.autoRotate = v; },
  go(i) {
    const p = consolePresets()[i];
    this.current = i;
    if (planner.is2D) setPlanView('3d');
    flyToPose(new THREE.Vector3(...p.pos), new THREE.Vector3(...p.target));
  },
  next() {
    this.go((this.current + 1) % PRESET_NAMES.length);
  },
};
controls.addEventListener('start', () => {
  camAnim.active = false;
});

// Камера под управлением презентации
const camDirector = {
  saved: null,
  takeControl(auto) {
    if (!this.saved) this.saved = { pos: camera.position.clone(), target: controls.target.clone(), orbit: controls.autoRotate };
    camAnim.active = false;
    controls.autoRotate = false;
    controls.enabled = !auto;
  },
  release() {
    controls.enabled = true;
    if (this.saved) {
      flyToPose(this.saved.pos, this.saved.target, 1.2);
      controls.autoRotate = this.saved.orbit;
      this.saved = null;
    }
  },
  setPose(p, t) {
    camera.position.copy(p);
    controls.target.copy(t);
    camera.lookAt(t);
  },
};

// ---------- Звук, презентация, редактор плана ----------

const toast = createToast();
const audio = new AudioEngine();
audio.setVolume(cfg.show.volume);

const overlay = createOverlay({
  onPause: () => presentation.togglePause(),
  onCamera: (m) => presentation.setCameraMode(m),
  onExit: () => stopShow(),
  onAgain: () => startShow(),
});

const presentation = new Presentation({ show, world, audio, cam: camDirector, env, onUpdate: (info) => overlay.update(info) });

const panelEl = document.getElementById('panel');
const viewShift = () => (!document.body.classList.contains('panel-hidden') && !document.body.classList.contains('presenting') && window.innerWidth > 700 ? panelEl.offsetWidth / 2 : 0);

let wizard = null;
const planner = new Planner({
  renderer, scene, world, camera, controls, env,
  getViewShift: viewShift,
  onSelect: () => wizard?.refresh(),
  onMoved: () => {
    syncRig(); // прибор перевесили с пола на ферму и т. п. — у шоу новые группы
    wizard?.refresh();
  },
  onCommit: () => {
    dirty = true; // пересборка подтянет то, что зависит от расстановки (зрители вокруг FOH, точки фокуса)
  },
});

function setPlanView(v) {
  planner.setView(v);
  if (v === '3d') flyTo('stage');
  wizard?.refresh();
}

// ---------- Пересборка и сохранение ----------

let dirty = false;
let lastBuild = 0;
let saveTimer = 0;
let reflyKey = null;
let consoleUI = null;

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveConfig(cfg), 400);
}

let rigSeen = -1;
let pendingSelect = null;
function syncRig() {
  if (world.rigVersion === rigSeen) return;
  rigSeen = world.rigVersion;
  show.setRig(world.lights);
}

function rebuild() {
  world.build(cfg);
  const changed = world.lastChanged;
  syncRig();
  show.setFocus(world.focusPoints());
  if (changed.has('venue')) applyVenueLook();
  planner.refresh(changed.has('venue'));
  if (pendingSelect && world.items.has(pendingSelect)) {
    planner.select(pendingSelect);
    pendingSelect = null;
  }
  if (cfg.show.title !== lastTitle) {
    lastTitle = cfg.show.title;
    world.ledCtl.setText(cfg.show.title || 'LIVE');
  }
  if (reflyKey && !planner.is2D) flyTo(reflyKey);
  reflyKey = null;
  consoleUI?.refresh();
  wizard?.refresh();
  scheduleSave();
}

function startShow() {
  planner.setEditing(false);
  presentation.start({ title: cfg.show.title || 'LIVE', cameraMode: cfg.show.camera });
}

function stopShow() {
  presentation.stop();
  if (wizard) planner.setEditing(wizard.step === 'plan');
  consoleUI?.refresh();
}

const hintEl = document.getElementById('hud-hint');

const appApi = {
  get cfg() { return cfg; },
  get d() { return world.d; },
  world, planner, audio, show, toast,
  update(fn) {
    fn(cfg);
    cfg = normalizeConfig(cfg);
    dirty = true;
    wizard?.refresh();
  },
  venueChanged(type) {
    const house = VENUES[type].house;
    if (planner._saved) planner._saved.house = house;
    else env.house = house;
    reflyKey = wizard?.step === 'plan' ? null : wizard?.step;
  },
  enterStep(key) {
    if (presentation.active) return;
    planner.setEditing(key === 'plan');
    if (key === 'plan') {
      if (planner.view === '3d') flyTo('stage');
    } else flyTo(key);
  },
  setPlanView,
  /** Выделить объект, как только он появится после пересборки (добавленный прибор). */
  selectSoon(id) {
    pendingSelect = id;
  },
  setHint(html) {
    hintEl.innerHTML = html;
  },
  startShow,
  share() {
    const url = shareUrl(cfg);
    navigator.clipboard?.writeText(url).then(
      () => toast('Ссылка на проект скопирована'),
      () => window.prompt('Ссылка на проект', url),
    ) ?? window.prompt('Ссылка на проект', url);
  },
  reset() {
    if (!window.confirm('Начать новый проект? Текущая сцена будет заменена настройками по умолчанию.')) return;
    cfg = normalizeConfig(DEFAULT_CONFIG);
    env.house = VENUES[cfg.venue.type].house;
    audio.useBuiltin();
    dirty = true;
    wizard.go(0);
  },
};

wizard = createWizard(appApi);
consoleUI = buildConsole(wizard.consoleMount, {
  show,
  led: world.ledCtl,
  camera: cameraCtl,
  env,
  toast,
  groupsInfo: () => {
    const g = world.lights.groups;
    const t = (list) => {
      if (!list.length) return 'нет';
      const by = {};
      for (const f of list) by[f.spec.name] = (by[f.spec.name] || 0) + 1;
      return Object.entries(by).map(([k, n]) => `${n} ${k}`).join(' + ');
    };
    return `Фронт — ${t(g.front)} · Середина — ${t(g.mid)} · Пол — ${t(g.floor)}. Цвета LED следуют за «Серединой».`;
  },
});

show.applyPreset(2);
show.state.auto = true;
consoleUI.refresh();
applyVenueLook();

let startStep = 0;
try {
  startStep = Number(localStorage.getItem('dos-stage-step-v1')) || 0;
} catch {
  /* нет доступа к хранилищу */
}
if (loaded.source === 'link') startStep = wizard.STEPS.length - 1;
// первая позиция камеры — сразу на виде шага, без перелёта из точки по умолчанию
{
  const key = wizard.STEPS[startStep]?.key;
  const v = stepViews()[key] || stepViews().show;
  camera.position.set(...clampView(v[0]));
  controls.target.set(...v[1]);
  controls.update();
}
wizard.go(startStep);
camAnim.active = false;
saveConfig(cfg);
if (loaded.source === 'link') toast('Проект открыт по ссылке — жмите «Запустить шоу»', 3200);
else if (loaded.source === 'saved') toast('Продолжаем сохранённый проект', 2200);

// ---------- Клавиатура ----------

const isTyping = () => {
  const a = document.activeElement;
  return a && ((a.tagName === 'INPUT' && a.type !== 'range' && a.type !== 'color') || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA');
};

window.addEventListener('keydown', (e) => {
  if (isTyping() || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (presentation.active) {
    if (e.repeat) return;
    if (k === ' ') {
      e.preventDefault();
      presentation.togglePause();
    } else if (k === 'escape') stopShow();
    else if (k === 'c' || k === 'с') presentation.setCameraMode(presentation.cameraMode === 'auto' ? 'free' : 'auto');
    return;
  }
  if (planner.onKey(e)) return;
  if (e.repeat) return;
  if (k === 'h' || k === 'р') {
    document.body.classList.toggle('panel-hidden');
    return;
  }
  consoleUI.onKey(e);
});
window.addEventListener('keyup', (e) => consoleUI.onKeyUp(e));

document.getElementById('panel-toggle').addEventListener('click', () => document.body.classList.toggle('panel-hidden'));

// ---------- Цикл ----------

// Шейдеры (пул прожекторов + свет экрана) компилируются заранее и параллельно
try {
  await renderer.compileAsync(scene, camera);
} catch (err) {
  console.warn('compileAsync недоступен, шейдеры соберутся на первом кадре', err);
}

// Музыка планируется и в фоне, когда requestAnimationFrame остановлен
setInterval(() => audio.update(), 200);

const timer = new THREE.Timer();
timer.connect(document);
const beatDot = document.getElementById('beat-dot');
const kickBadges = [...document.querySelectorAll('.badge.kick')]; // логотипы пульсируют в такт
const fpsEl = document.getElementById('hud-fps');
const stripColor = new THREE.Color();
let fpsFrames = 0;
let fpsTime = 0;
let first = true;

renderer.setAnimationLoop((ts) => {
  timer.update(ts);
  const rawDt = Math.min(timer.getDelta(), 0.5);
  const dt = Math.min(rawDt, 0.05);

  if (dirty && ts - lastBuild > 60) {
    dirty = false;
    lastBuild = ts;
    rebuild();
  }

  audio.update();
  presentation.update(rawDt); // таймеры презентации — по реальному времени

  const directed = presentation.active && presentation.cameraMode === 'auto';
  if (camAnim.active && !directed) {
    camAnim.t = Math.min(1, camAnim.t + dt / camAnim.dur);
    const e = easeInOut(camAnim.t);
    camera.position.lerpVectors(camAnim.from.pos, camAnim.to.pos, e);
    controls.target.lerpVectors(camAnim.from.target, camAnim.to.target, e);
    if (camAnim.t >= 1) camAnim.active = false;
  }
  if (!directed && !planner.is2D) controls.update(dt);

  const cam = planner.camera;
  show.update(dt, cam);
  HAZE.advance(dt);
  updateAir(scene.fog, {
    venueFog: world.parts.venue?.fog,
    flat: planner.is2D,
    haze: show.state.haze,
    groups: world.lights.groups,
    strobe: strobeLight.intensity / 2500,
    blinder: blinderLight.intensity / 3600,
  });

  show.frontColor(stripColor);
  if (world.stripMat) world.stripMat.color.copy(stripColor).multiplyScalar(2.2);
  for (const m of world.accents) m.color.copy(stripColor).multiplyScalar(1.6);

  const aud = world.audience;
  if (aud) {
    aud.group.visible = env.crowd;
    const energy = presentation.active ? presentation.energy : env.dance ? 1 : 0;
    if (env.crowd) aud.update(show.beat, energy);
  }

  beatDot.classList.toggle('on', show.beat % 1 < 0.15);
  const kick = Math.exp(-(((show.beat % 1) + 1) % 1) * 5).toFixed(3);
  for (const b of kickBadges) b.style.setProperty('--kick', kick);

  fpsFrames++;
  fpsTime += rawDt;
  if (fpsTime > 0.5) {
    fpsEl.textContent = `${Math.round(fpsFrames / fpsTime)} fps`;
    fpsFrames = 0;
    fpsTime = 0;
  }

  planner.update();
  renderPass.camera = cam;
  hazePass.camera = cam;
  composer.render(dt);

  if (first) {
    first = false;
    loader.classList.add('done');
  }
});

// Сцена центрируется в свободной от панели части экрана
function updateViewOffset() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const shift = viewShift();
  camera.aspect = w / h;
  if (shift) camera.setViewOffset(w, h, shift, 0, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  planner.resize();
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
window.__stage = { scene, camera, controls, show, world, renderer, composer, cameraCtl, camAnim, env, planner, audio, presentation, wizard, haze: HAZE, app: appApi, get cfg() { return cfg; } };
