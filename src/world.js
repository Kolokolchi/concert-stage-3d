import * as THREE from 'three';
import { VENUES, TRUSS_TYPES, PA_SYSTEMS } from './config.js';
import { clamp, DEG, disposeObject, boundsOf, round } from './util.js';
import { buildVenue, buildAudience, clampToVenue } from './venue.js';
import { buildStage } from './stage.js';
import { buildRig } from './truss.js';
import { LedScreen } from './led.js';
import { buildBackline } from './backline.js';
import { buildLightRig } from './lightrig.js';
import { buildPA } from './pa.js';

/**
 * Из конфигурации — все размеры и эффективные значения (с учётом ограничений площадки).
 * Чистая функция: одинаковый вход → одинаковый результат (на этом держится инкрементальная пересборка).
 */
export function computeDims(cfg) {
  const type = cfg.venue.type;
  const V = VENUES[type];
  const W = cfg.stage.width;
  const D = cfg.stage.depth;
  const H = cfg.stage.height;
  const stage = { W, D, H, hw: W / 2, front: D / 2, back: -D / 2 };

  // ---- Ферма
  let truss = null;
  const tt = cfg.truss.type;
  if (tt !== 'none') {
    const maxH = V.ceiling ? V.ceiling - 1.2 : 14;
    const minH = Math.max(4, H + 3.5);
    const height = clamp(cfg.truss.height, minH, Math.max(maxH, minH));
    const halfX = stage.hw + 1;
    const halfZ = stage.front + 0.8;
    const roof = tt === 'roof' || tt === 'wings';
    let wings = tt === 'wings';
    let wingX = halfX + 4.2;
    const limit = V.w / 2 - 1;
    if (wings && wingX > limit) {
      wingX = limit;
      if (wingX < halfX + 2.4) wings = false;
    }
    truss = { type: tt, roof, wings, height, bottom: height - 0.2, halfX, halfZ, midZ: round(D * 0.08, 0.05), wingX };
  }

  // ---- LED-экран
  let led = null;
  if (cfg.stage.led.on) {
    const hung = !!truss?.roof;
    const z = hung ? -truss.halfZ + 0.05 : stage.back - 0.5;
    const topMax = hung ? truss.bottom - 0.45 : V.ceiling ? V.ceiling - 1.4 : H + 11;
    const maxW = Math.floor((hung ? 2 * truss.halfX - 1.2 : W + 4) * 2) / 2;
    const maxH = Math.max(2, Math.floor((topMax - H - 0.3) * 2) / 2);
    const width = clamp(cfg.stage.led.width, 3, maxW);
    const height = clamp(cfg.stage.led.height, 2, maxH);
    const bottom = Math.max(H + 0.3, Math.min(H + 1.2, topMax - height));
    led = { hung, z, width, height, bottom, top: bottom + height, maxW, maxH };
  }

  // ---- Звук
  let sound = null;
  const so = cfg.sound;
  if (so.system !== 'none') {
    const hungOnWings = so.system === 'line' && !!truss?.wings;
    const baseX = truss ? truss.halfX : stage.hw + 1;
    const paX = hungOnWings ? (truss.halfX + truss.wingX) / 2 : baseX + 2.6;
    const paZ = hungOnWings ? truss.halfZ : stage.front + 0.4;
    const towerH = Math.min(truss ? truss.height : 8.5, V.ceiling ? V.ceiling - 1.2 : 99);
    const hangTop = hungOnWings ? truss.bottom - 0.55 : towerH - 0.75;
    const maxBoxes = so.system === 'line' ? clamp(Math.floor((hangTop - 2.6) / 0.36), 2, 16) : 0;
    sound = {
      system: so.system, hungOnWings, paX, paZ, hangTop, towerH,
      boxes: Math.min(so.boxes, maxBoxes), maxBoxes,
      subs: so.subs, frontSubs: so.frontSubs, fills: so.fills, foh: so.foh,
    };
  }

  // ---- Границы площадки: задний край — за сценой, экраном и фермой
  const backmost = Math.min(stage.back, truss?.roof ? -truss.halfZ - 0.5 : stage.back, led ? led.z - 0.6 : stage.back);
  const z0 = backmost - (V.outdoor ? 4 : 2.4);
  const venue = { type, outdoor: V.outdoor, ceiling: V.ceiling, x0: -V.w / 2, x1: V.w / 2, z0, z1: z0 + V.d };

  // ---- Зона зрителей
  const barrierZ = stage.front + (sound && sound.frontSubs > 0 ? 3.2 : 2.2);
  const audience = { barrierZ, z0: barrierZ + 0.7, fan: 0 };
  if (type === 'field') {
    audience.z1 = audience.z0 + 40;
    audience.halfW = stage.hw + 10;
    audience.fan = 0.35;
  } else if (type === 'square') {
    audience.z1 = venue.z1 - 6;
    audience.halfW = V.w / 2 - 6;
  } else {
    audience.z1 = venue.z1 - 1.5;
    audience.halfW = V.w / 2 - (type === 'arena' ? 1 : 1.2);
  }
  const foh = { z: round(audience.z0 + clamp((audience.z1 - audience.z0) * 0.5, 6, 26), 0.1) };

  // ---- Свет (эффективные количества)
  const Lc = cfg.lights;
  const on = Lc.on;
  const trussMax = truss ? Math.min(16, Math.floor((2 * truss.halfX - 1.4) / 0.75) + 1) : 8;
  const floorMax = clamp(Math.floor((W - 1.2) / 0.6) + 1, 1, 16);
  const lights = {
    front: { n: on ? Math.min(Lc.front.n, trussMax) : 0, type: Lc.front.type, max: trussMax, mount: truss ? 'truss' : 'stands' },
    mid: { n: on && truss?.roof ? Math.min(Lc.mid.n, trussMax) : 0, type: Lc.mid.type, max: truss?.roof ? trussMax : 0 },
    floor: { n: on ? Math.min(Lc.floor.n, floorMax) : 0, type: Lc.floor.type, max: floorMax },
    blinders: on ? Lc.blinders : 0,
    strobes: on ? Lc.strobes : 0,
  };

  return { stage, truss, led, sound, venue, audience, foh, lights };
}

/** Управление экраном, которое переживает пересборку самого экрана. */
export class LedControl {
  constructor() {
    this.screen = null;
    this.mode = 1;
    this.brightness = 1;
    this.text = 'LIVE';
  }

  attach(screen) {
    this.screen = screen;
    if (screen) screen.setText(this.text);
  }

  setText(text) {
    this.text = text;
    this.screen?.setText(text);
  }

  setAudio(bands, level) {
    this.screen?.setAudio(bands, level);
  }

  update(time, beat, colA, colB, master) {
    if (!this.screen) return;
    this.screen.mode = this.mode;
    this.screen.brightness = this.brightness;
    this.screen.update(time, beat, colA, colB, master);
  }
}

/**
 * Мир сцены: собирается из конфигурации по частям. Каждая часть пересобирается,
 * только если изменились влияющие на неё параметры (ключ части).
 */
export class World {
  constructor({ scene, pool, areaLight, blinderLight, strobeLight }) {
    this.scene = scene;
    this.pool = pool;
    this.areaLight = areaLight;
    this.blinderLight = blinderLight;
    this.strobeLight = strobeLight;
    this.root = new THREE.Group();
    this.root.name = 'world';
    scene.add(this.root);
    this.parts = {};
    this.items = new Map();
    this.ledCtl = new LedControl();
    this.cfg = null;
    this.d = null;
    this.accents = [];
  }

  build(cfg) {
    const d = computeDims(cfg);
    this.cfg = cfg;
    this.d = d;
    const changed = new Set();
    const key = (...a) => JSON.stringify(a);
    const part = (name, k, make) => {
      if (this._part(name, k, make)) changed.add(name);
    };

    part('venue', key(d.venue), () => buildVenue(cfg.venue.type, d));
    part('stage', key(d.stage), () => buildStage(d.stage));
    part('rig', key(d.truss), () => (d.truss ? buildRig(d.truss) : { group: new THREE.Group() }));
    part('led', key(d.led, d.truss?.bottom), () => this._buildLed(d));
    part('backline', key(cfg.stage.backline, cfg.stage.riser, d.stage), () => {
      const b = buildBackline(cfg.stage.backline, d.stage, cfg.stage.riser);
      return { items: b.items, accents: b.accents };
    });
    part('lights', key(d.lights, d.truss, d.stage, d.led), () => buildLightRig(d));
    part('pa', key(d.sound, d.truss, d.stage, d.foh, d.venue.type), () => buildPA(d.sound, d));
    this.applyLayout();
    const excl = this._exclusions();
    part('audience', key(cfg.venue, d.audience, d.venue, excl), () => buildAudience(cfg.venue, d, excl));

    if (changed.has('lights')) {
      const L = this.parts.lights;
      this.pool.assign([L.groups.front, L.groups.floor, L.groups.mid]);
    }
    if (changed.has('lights') || changed.has('audience')) this._placeEffectLights();

    this.accents = [...(this.parts.venue.accents || []), ...(this.parts.backline.accents || [])];
    return changed;
  }

  _part(name, key, make) {
    const old = this.parts[name];
    if (old && old.key === key) return false;
    if (old) {
      for (const it of old.items || []) this.items.delete(it.id);
      if (old.led) old.led = null;
      disposeObject(old.group);
    }
    const res = make() || {};
    res.key = key;
    res.group = res.group || new THREE.Group();
    res.group.name = res.group.name || name;
    for (const it of res.items || []) {
      it.object.userData.itemId = it.id;
      if (!it.object.parent) res.group.add(it.object);
      this.items.set(it.id, it);
    }
    this.root.add(res.group);
    this.parts[name] = res;
    return true;
  }

  _buildLed(d) {
    if (!d.led) {
      this.areaLight.intensity = 0;
      this.ledCtl.attach(null);
      return { group: new THREE.Group(), led: null, overhead: [] };
    }
    const L = d.led;
    const led = new LedScreen({
      width: L.width,
      height: L.height,
      bottom: L.bottom,
      z: L.z,
      areaLight: this.areaLight,
      mount: L.hung ? 'hung' : 'ground',
      hangY: d.truss ? d.truss.bottom : 0,
    });
    this.ledCtl.attach(led);
    return { group: led.root, led, overhead: led.overhead };
  }

  /** Прямоугольники без зрителей: бар, пульт FOH. */
  _exclusions() {
    const out = (this.parts.venue?.exclude || []).map((r) => ({ ...r }));
    const foh = this.items.get('foh');
    if (foh) {
      const b = boundsOf(foh.object);
      out.push({ x0: round(b.min.x, 0.1), x1: round(b.max.x, 0.1), z0: round(b.min.z, 0.1), z1: round(b.max.z, 0.1) });
    }
    return out;
  }

  _placeEffectLights() {
    const L = this.parts.lights;
    const a = this.d.audience;
    if (L.blinderAt) {
      this.blinderLight.position.copy(L.blinderAt).add(new THREE.Vector3(0, 0, 0.3));
      this.blinderLight.target.position.set(0, 0, (a.z0 + Math.min(a.z1, a.z0 + 24)) / 2);
    }
    if (L.strobeAt) this.strobeLight.position.set(0, L.strobeAt.y - 1, L.strobeAt.z + 4);
  }

  // ---------- Расстановка ----------

  applyLayout() {
    const L = this.cfg.layout;
    const list = [...this.items.values()].sort((a, b) => (b.riser ? 1 : 0) - (a.riser ? 1 : 0));
    for (const it of list) {
      const o = L[it.id];
      if (o) this._place(it, o[0], o[1], o[2]);
      else this._place(it, it.home[0], it.home[1], it.homeRot);
    }
  }

  _place(it, x, z, rot) {
    [x, z] = clampToVenue(this.d, x, z);
    it.x = x;
    it.z = z;
    it.rot = rot;
    it.object.position.set(x, this.surfaceAt(x, z, it), z);
    it.object.rotation.y = rot * DEG;
    if (it.fixtures) for (const fx of it.fixtures) fx.finalize();
  }

  /** Высота опоры в точке: подиум → сцена → пол. */
  surfaceAt(x, z, it) {
    if (it.surface === 'ground') return 0;
    for (const r of this.items.values()) {
      if (!r.riser || r === it || r.x === undefined) continue;
      const dx = x - r.x;
      const dz = z - r.z;
      const c = Math.cos(r.rot * DEG);
      const s = Math.sin(r.rot * DEG);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) <= r.riser.w / 2 && Math.abs(lz) <= r.riser.d / 2) return r.object.position.y + r.riser.h;
    }
    const S = this.d.stage;
    if (Math.abs(x) <= S.hw && Math.abs(z) <= S.D / 2) return S.H;
    return 0;
  }

  moveItem(id, x, z, rot) {
    const it = this.items.get(id);
    if (!it) return null;
    this._place(it, x, z, rot);
    this.cfg.layout[id] = [round(it.x, 0.01), round(it.z, 0.01), Math.round(rot)];
    return it;
  }

  resetItem(id) {
    const it = this.items.get(id);
    if (!it) return;
    delete this.cfg.layout[id];
    this._place(it, it.home[0], it.home[1], it.homeRot);
  }

  resetLayout() {
    for (const id of Object.keys(this.cfg.layout)) delete this.cfg.layout[id];
    this.applyLayout();
  }

  itemList() {
    return [...this.items.values()];
  }

  // ---------- Для шоу и интерфейса ----------

  get lights() {
    const L = this.parts.lights;
    return L ? { groups: L.groups, blinders: L.blinders, strobes: L.strobes } : { groups: { front: [], mid: [], floor: [] }, blinders: [], strobes: [] };
  }

  get audience() {
    return this.parts.audience;
  }

  get stripMat() {
    return this.parts.stage?.stripMat;
  }

  /** Объекты над головой — скрываются на плане. */
  overhead() {
    const list = [];
    for (const p of Object.values(this.parts)) if (p.overhead) list.push(...p.overhead);
    return list;
  }

  focusPoints() {
    const S = this.d.stage;
    const a = this.d.audience;
    const mic = this.items.get('mic-1') || this.items.get('lectern') || this.items.get('seat-2');
    const kit = this.items.get('drums') || this.items.get('dj');
    return {
      stage: new THREE.Vector3(0, S.H, Math.min(0.8, S.front - 1)),
      singer: new THREE.Vector3(mic ? mic.x : 0, S.H + 1.5, mic ? mic.z - 0.6 : S.front - 2.7),
      drums: new THREE.Vector3(kit ? kit.x : 0, S.H + 1.2, kit ? kit.z : S.back + 2.6),
      audience: new THREE.Vector3(0, 1.6, (a.z0 + Math.min(a.z1, a.z0 + 24)) / 2),
    };
  }

  /** Спецификация (райдер) по текущей сборке. Мощности — ориентировочные. */
  spec() {
    const cfg = this.cfg;
    const d = this.d;
    const p = this.parts;
    const V = VENUES[cfg.venue.type];
    const rows = [];
    const f1 = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',');
    rows.push(['Площадка', `${V.name}${V.ceiling ? `, потолок ${f1(V.ceiling)} м` : ', под открытым небом'}`]);
    const S = d.stage;
    rows.push(['Сцена', `${f1(S.W)} × ${f1(S.D)} м, высота ${f1(S.H)} м · ${f1(S.W * S.D)} м²`]);
    if (d.truss) {
      const name = TRUSS_TYPES.find((t) => t[0] === d.truss.type)[1];
      rows.push(['Ферма 400 мм', `${name}, ${f1(d.truss.height)} м · ≈ ${p.rig.meters} пог. м, башен: ${p.rig.towers}`]);
    } else rows.push(['Ферма', 'нет']);
    if (d.led) {
      const cab = Math.round((d.led.width / 0.5) * (d.led.height / 0.5));
      rows.push(['LED-экран', `${f1(d.led.width)} × ${f1(d.led.height)} м · ${f1(d.led.width * d.led.height)} м² · ${cab} каб. 0,5 × 0,5`]);
      rows.push(['Разрешение', `${Math.round(d.led.width * 256)} × ${Math.round(d.led.height * 256)} px при шаге 3,9 мм`]);
    }
    const ls = p.lights.stats;
    rows.push(['Головы', `wash: ${ls.wash} · beam: ${ls.beam}${ls.stands ? ` · стоек: ${ls.stands}` : ''}`]);
    rows.push(['Эффекты', `блайндеры: ${ls.blinders} · стробы: ${ls.strobes}`]);
    const ps = p.pa.stats;
    if (d.sound) {
      const sys = PA_SYSTEMS.find((s) => s[0] === d.sound.system)[1];
      const main = d.sound.system === 'line' ? `элементов: ${ps.elements}` : `топов: ${ps.tops}`;
      rows.push(['Звук', `${sys} · ${main} · сабов: ${ps.subs} · фронт-филов: ${ps.fills}`]);
      rows.push(['FOH', ps.foh ? 'есть' : 'нет']);
    } else rows.push(['Звук', 'нет']);
    rows.push(['Зрителей', `≈ ${p.audience.count.toLocaleString('ru-RU')}`]);
    const kwLight = ls.wash * 0.35 + ls.beam * 0.28 + ls.blinders * 0.2 + ls.strobes * 0.5;
    const kwLed = d.led ? d.led.width * d.led.height * 0.25 : 0;
    const kwSound = (ps.elements + ps.tops) * 0.5 + ps.subs * 1 + ps.fills * 0.15 + (ps.foh ? 1.5 : 0);
    const total = kwLight + kwLed + kwSound;
    rows.push(['Питание ≈', `${f1(total)} кВт: свет ${f1(kwLight)}, LED ${f1(kwLed)}, звук ${f1(kwSound)}`]);
    return rows;
  }
}
