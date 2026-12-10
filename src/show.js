import * as THREE from 'three';

export const GROUPS = ['front', 'mid', 'floor'];
export const GROUP_NAMES = { all: 'Все', front: 'Фронт', mid: 'Середина', floor: 'Пол' };

export const COLOR_MODES = [
  ['static', 'Один цвет'],
  ['split', 'Через один'],
  ['gradient', 'Градиент'],
  ['rainbow', 'Радуга'],
  ['chase', 'Чейз'],
  ['random', 'Случайный'],
];

export const DIM_MODES = [
  ['on', 'Ровно'],
  ['pulse', 'Пульс'],
  ['chase', 'Бегущий'],
  ['wave', 'Волна'],
  ['flicker', 'Мерцание'],
  ['strobe', 'Строб'],
];

export const MOVE_MODES = [
  ['manual', 'Ручное'],
  ['focus', 'Фокус'],
  ['fan', 'Веер'],
  ['circle', 'Круг'],
  ['wave', 'Волна'],
  ['sweep', 'Качели'],
  ['eight', 'Восьмёрка'],
  ['cross', 'Перекрёст'],
  ['chaos', 'Хаос'],
];

// Точки фокуса пересчитываются из реальной сцены (Show.setFocus)
export const FOCUS_POINTS = {
  stage: { name: 'Центр сцены', p: new THREE.Vector3(0, 1.4, 0.8) },
  singer: { name: 'Солист', p: new THREE.Vector3(0, 2.9, 3.3) },
  drums: { name: 'Барабаны', p: new THREE.Vector3(0, 2.6, -3.5) },
  audience: { name: 'Зал', p: new THREE.Vector3(0, 1.6, 16) },
  sky: { name: 'Небо', p: null },
};

export const PALETTE = [
  '#ff2a2a', '#ff6a1a', '#ffb000', '#ffe14d', '#ffffff', '#bfe6ff',
  '#2ad4ff', '#1a5cff', '#6b2aff', '#c42aff', '#ff2ad4', '#2aff7a',
];

function groupDefaults(group) {
  const base = {
    colorMode: 'static',
    colorA: '#ff6a1a',
    colorB: '#2a7bff',
    dimMode: 'on',
    intensity: 1,
    move: 'focus',
    focus: 'stage',
    yaw: 0,
    pitch: -30,
    size: 0.5,
    speed: 1,
    spread: 0.5,
    zoom: 20,
  };
  if (group === 'front') return { ...base, zoom: 24, focus: 'stage', yaw: 180, pitch: -48 };
  if (group === 'mid') return { ...base, zoom: 4, move: 'fan', yaw: 0, pitch: -35, colorA: '#2a7bff' };
  // «Пол»: поворот и наклон — отклонение от направления на сцену (см. Show.stageAim)
  return { ...base, zoom: 6, move: 'fan', yaw: 0, pitch: 4, colorA: '#c42aff', size: 0.45 };
}

// ---------- Пресеты (сцены) ----------
// Каждый пресет задаёт состояние всех трёх групп и LED.

export const PRESETS = [
  {
    name: 'Тёплый',
    led: { mode: 1, brightness: 0.55 },
    haze: 0.55,
    front: { colorMode: 'static', colorA: '#ffb347', dimMode: 'on', intensity: 1, move: 'focus', focus: 'stage', zoom: 30 },
    mid: { colorMode: 'gradient', colorA: '#ff8a3d', colorB: '#ffd27a', dimMode: 'wave', speed: 0.5, intensity: 0.7, move: 'wave', yaw: 0, pitch: -55, size: 0.25, spread: 0.6, zoom: 6 },
    floor: { colorMode: 'static', colorA: '#ff6a00', dimMode: 'on', intensity: 0.6, move: 'fan', yaw: 0, pitch: 4, size: 0.3, speed: 0.4, zoom: 8 },
  },
  {
    name: 'Рок',
    led: { mode: 3, brightness: 0.9 },
    haze: 0.7,
    front: { colorMode: 'split', colorA: '#ff2a2a', colorB: '#ffffff', dimMode: 'on', intensity: 1, move: 'focus', focus: 'stage', zoom: 26 },
    mid: { colorMode: 'chase', colorA: '#ff2a2a', colorB: '#ffffff', dimMode: 'chase', speed: 1, intensity: 1, move: 'sweep', yaw: 0, pitch: -40, size: 0.6, spread: 0.3, zoom: 3 },
    floor: { colorMode: 'static', colorA: '#ff2a2a', dimMode: 'pulse', speed: 1, intensity: 1, move: 'fan', yaw: 0, pitch: 0, size: 0.85, zoom: 4 },
  },
  {
    name: 'Клуб',
    led: { mode: 2, brightness: 0.85 },
    haze: 0.8,
    front: { colorMode: 'rainbow', dimMode: 'pulse', speed: 1, intensity: 0.8, move: 'circle', yaw: 180, pitch: -50, size: 0.35, spread: 0.5, zoom: 18 },
    mid: { colorMode: 'rainbow', dimMode: 'chase', speed: 1, intensity: 1, move: 'circle', yaw: 0, pitch: -30, size: 0.55, spread: 0.5, zoom: 3 },
    floor: { colorMode: 'rainbow', dimMode: 'pulse', speed: 0.5, intensity: 1, move: 'eight', yaw: 0, pitch: 3, size: 0.55, spread: 0.3, zoom: 4 },
  },
  {
    name: 'Баллада',
    led: { mode: 7, brightness: 0.55 },
    haze: 0.65,
    front: { colorMode: 'static', colorA: '#8fa8ff', dimMode: 'on', intensity: 0.75, move: 'focus', focus: 'singer', size: 0, zoom: 12 },
    mid: { colorMode: 'static', colorA: '#3d2bff', dimMode: 'wave', speed: 0.25, intensity: 0.45, move: 'wave', yaw: 0, pitch: -70, size: 0.15, spread: 0.5, zoom: 5 },
    floor: { colorMode: 'gradient', colorA: '#2244ff', colorB: '#9b5bff', dimMode: 'on', intensity: 0.55, move: 'fan', yaw: 0, pitch: 6, size: 0.18, speed: 0.25, zoom: 6 },
  },
  {
    name: 'Неон',
    led: { mode: 6, brightness: 0.85 },
    haze: 0.75,
    front: { colorMode: 'split', colorA: '#ff2ad4', colorB: '#2ad4ff', dimMode: 'on', intensity: 0.85, move: 'focus', focus: 'stage', size: 0.6, zoom: 22 },
    mid: { colorMode: 'gradient', colorA: '#ff2ad4', colorB: '#2ad4ff', dimMode: 'wave', speed: 1, intensity: 1, move: 'wave', yaw: 0, pitch: -35, size: 0.5, spread: 0.7, zoom: 3 },
    floor: { colorMode: 'gradient', colorA: '#2ad4ff', colorB: '#ff2ad4', dimMode: 'on', intensity: 1, move: 'cross', yaw: 0, pitch: 2, size: 0.6, speed: 0.5, zoom: 4 },
  },
  {
    name: 'Огонь',
    led: { mode: 1, brightness: 0.9 },
    haze: 0.7,
    front: { colorMode: 'gradient', colorA: '#ff2200', colorB: '#ffaa00', dimMode: 'flicker', speed: 1, intensity: 0.9, move: 'focus', focus: 'stage', size: 0.5, zoom: 26 },
    mid: { colorMode: 'chase', colorA: '#ff3300', colorB: '#ffb000', dimMode: 'flicker', speed: 1, intensity: 1, move: 'chaos', yaw: 0, pitch: -45, size: 0.45, zoom: 5 },
    floor: { colorMode: 'static', colorA: '#ff5a00', dimMode: 'pulse', speed: 2, intensity: 1, move: 'chaos', yaw: 0, pitch: 2, size: 0.5, zoom: 6 },
  },
  {
    name: 'Лёд',
    led: { mode: 5, brightness: 0.6 },
    haze: 0.6,
    front: { colorMode: 'static', colorA: '#bfe6ff', dimMode: 'on', intensity: 1, move: 'focus', focus: 'stage', zoom: 28 },
    mid: { colorMode: 'static', colorA: '#2ad4ff', dimMode: 'on', intensity: 0.9, move: 'sweep', yaw: 0, pitch: -50, size: 0.4, speed: 0.25, spread: 0.2, zoom: 3 },
    floor: { colorMode: 'gradient', colorA: '#ffffff', colorB: '#2ad4ff', dimMode: 'on', intensity: 0.9, move: 'fan', yaw: 0, pitch: 4, size: 0.55, speed: 0.25, zoom: 5 },
  },
  {
    name: 'Хаос',
    led: { mode: 3, brightness: 1 },
    haze: 0.85,
    front: { colorMode: 'random', dimMode: 'flicker', speed: 1, intensity: 0.8, move: 'chaos', yaw: 180, pitch: -45, size: 0.5, zoom: 18 },
    mid: { colorMode: 'random', dimMode: 'strobe', speed: 1, intensity: 1, move: 'chaos', yaw: 0, pitch: -20, size: 0.8, zoom: 3 },
    floor: { colorMode: 'random', dimMode: 'flicker', speed: 1, intensity: 1, move: 'chaos', yaw: 0, pitch: 0, size: 0.8, zoom: 4 },
  },
];

// ---------- Вспомогательные ----------

function hash(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const _tmpC = new THREE.Color();
const _tmpV = new THREE.Vector3();
const RAD = 180 / Math.PI;

/**
 * Световая программа: из состояния пульта считает цвет, яркость и направление каждого прибора.
 */
export class Show {
  constructor({ groups = { front: [], mid: [], floor: [] }, blinders = [], strobes = [], led, strobeLight, blinderLight }) {
    this.groups = groups; // { front: MovingHead[], mid: [...], floor: [...] }
    this.blinders = blinders;
    this.strobes = strobes;
    this.led = led;
    this.clock = null; // внешний источник долей (музыка): () => beat
    this.ledMaster = null; // отдельный мастер экрана (финал шоу: свет погас, логотип светится)
    this.strobeLight = strobeLight;
    this.blinderLight = blinderLight;

    this.state = {
      bpm: 124,
      master: 1,
      blackout: false,
      auto: false,
      haze: 0.6,
      groups: Object.fromEntries(GROUPS.map((g) => [g, groupDefaults(g)])),
    };
    this.presetIndex = -1;
    this.beat = 0;
    this.time = 0;
    this.blinderHold = false;
    this.strobeHold = false;
    this.lastAutoSwitch = 0;
    this.listeners = new Set();

    this._chaos = new Map();
    this._colA = new THREE.Color();
    this._colB = new THREE.Color();
    this.ledColA = new THREE.Color();
    this.ledColB = new THREE.Color();
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  /** Новый набор приборов после пересборки сцены. */
  setRig({ groups, blinders, strobes }) {
    this.groups = groups;
    this.blinders = blinders;
    this.strobes = strobes;
    this._chaos.clear();
  }

  setFocus(points) {
    for (const [k, v] of Object.entries(points)) if (FOCUS_POINTS[k]?.p) FOCUS_POINTS[k].p.copy(v);
  }

  /** Снимок состояния (для восстановления после презентации). */
  snapshot() {
    return {
      state: JSON.parse(JSON.stringify(this.state)),
      presetIndex: this.presetIndex,
      led: this.led ? { mode: this.led.mode, brightness: this.led.brightness } : null,
    };
  }

  restore(snap) {
    this.state = snap.state;
    this.presetIndex = snap.presetIndex;
    if (snap.led && this.led) Object.assign(this.led, snap.led);
    this.blinderHold = false;
    this.strobeHold = false;
    this.ledMaster = null;
    this.emit('restore');
  }

  emit(reason) {
    for (const fn of this.listeners) fn(reason);
  }

  /** Установить параметр групп (key → value) для одной группы или всех. */
  set(groupKey, key, value) {
    const keys = groupKey === 'all' ? GROUPS : [groupKey];
    for (const g of keys) this.state.groups[g][key] = value;
  }

  applyPreset(i) {
    const p = PRESETS[i];
    if (!p) return;
    this.presetIndex = i;
    for (const g of GROUPS) {
      this.state.groups[g] = { ...groupDefaults(g), ...p[g] };
    }
    if (p.led && this.led) {
      this.led.mode = p.led.mode;
      this.led.brightness = p.led.brightness;
    }
    if (p.haze != null) this.state.haze = p.haze;
    this.state.blackout = false;
    this.emit('preset');
  }

  tap() {
    const now = performance.now() / 1000;
    this._taps = (this._taps || []).filter((t) => now - t < 2.5);
    this._taps.push(now);
    if (this._taps.length >= 2) {
      const iv = [];
      for (let i = 1; i < this._taps.length; i++) iv.push(this._taps[i] - this._taps[i - 1]);
      const avg = iv.reduce((a, b) => a + b, 0) / iv.length;
      this.state.bpm = THREE.MathUtils.clamp(Math.round(60 / avg), 40, 220);
    }
    this.beat = Math.ceil(this.beat); // сильная доля — на нажатии
    this.emit('bpm');
  }

  // ---- Расчёт по приборам ----

  colorFor(st, i, n, beat, out) {
    const a = this._colA.set(st.colorA);
    const b = this._colB.set(st.colorB);
    const sp = st.speed;
    switch (st.colorMode) {
      case 'split':
        return out.copy(i % 2 ? b : a);
      case 'gradient':
        return out.copy(a).lerp(b, n > 1 ? i / (n - 1) : 0);
      case 'rainbow': {
        const h = (beat * sp * 0.06 + (i / n) * st.spread) % 1;
        return out.setHSL(h, 1, 0.5);
      }
      case 'chase':
        return out.copy((i + Math.floor(beat * sp)) % 2 ? b : a);
      case 'random': {
        const step = Math.floor(beat * sp);
        return out.setHSL(hash(i + 1, step), 1, 0.5);
      }
      default:
        return out.copy(a);
    }
  }

  dimmerFor(st, i, n, beat) {
    const sp = st.speed;
    switch (st.dimMode) {
      case 'pulse': {
        const ph = (beat * sp) % 1;
        return 0.12 + 0.88 * Math.exp(-ph * 4.5);
      }
      case 'chase': {
        const pos = (beat * sp * 2) % n;
        let d = Math.abs(i - pos);
        d = Math.min(d, n - d);
        return Math.max(0.03, Math.exp(-d * d * 1.3));
      }
      case 'wave':
        return 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(beat * sp * Math.PI * 0.5 - (i / n) * Math.PI * 2 * st.spread));
      case 'flicker': {
        const step = Math.floor(beat * sp * 4);
        return hash(i + 7, step) > 0.45 ? 1 : 0.05;
      }
      case 'strobe':
        return (beat * sp * 4) % 1 < 0.22 ? 1 : 0;
      default:
        return 1;
    }
  }

  moveFor(fixture, st, i, n, beat, group) {
    const A = st.size * 45;
    const phase = beat * st.speed * Math.PI * 0.5; // круг за такт при speed = 1
    const phi = phase + (i / n) * Math.PI * 2 * st.spread;
    const c = (n - 1) / 2;
    const rel = n > 1 ? (i - c) / c : 0; // −1 … 1
    let yaw = st.yaw;
    let pitch = st.pitch;
    switch (st.move) {
      case 'focus': {
        const fp = FOCUS_POINTS[st.focus];
        if (!fp || !fp.p) {
          fixture.aimYawPitch(rel * A * 0.6, 88);
          return;
        }
        _tmpV.copy(fp.p);
        _tmpV.x += rel * st.size * 3;
        fixture.aimAt(_tmpV);
        return;
      }
      case 'fan':
        yaw += rel * A * 1.3 * (0.65 + 0.35 * Math.sin(phase * 0.5));
        break;
      case 'circle':
        yaw += A * Math.sin(phi);
        pitch += A * 0.6 * Math.cos(phi);
        break;
      case 'wave':
        pitch += A * 0.8 * Math.sin(phi);
        yaw += rel * A * 0.4;
        break;
      case 'sweep':
        yaw += A * Math.sin(phi);
        break;
      case 'eight':
        yaw += A * Math.sin(phi);
        pitch += A * 0.45 * Math.sin(2 * phi);
        break;
      case 'cross': {
        const side = fixture.worldPivot.x < 0 ? 1 : -1;
        yaw += side * A * (0.55 + 0.45 * Math.sin(phase));
        break;
      }
      case 'chaos': {
        const step = Math.floor(beat * st.speed);
        const key = `${group}${i}`;
        let ch = this._chaos.get(key);
        if (!ch || ch.step !== step) {
          ch = { step, y: (hash(i + 3, step) * 2 - 1) * A * 1.6, p: (hash(i + 11, step) * 2 - 1) * A };
          this._chaos.set(key, ch);
        }
        yaw += ch.y;
        pitch += ch.p;
        break;
      }
      default:
        break;
    }
    if (group === 'floor') {
      // напольный прибор (на полу, сцене или колонке) где бы ни стоял — светит на сцену,
      // а движение группы раскачивает луч вокруг этого направления
      const [y0, p0] = this.stageAim(fixture);
      yaw += y0;
      pitch += p0;
    }
    // фронтальные приборы смотрят в сторону сцены: yaw 180°
    fixture.aimYawPitch(yaw, pitch);
  }

  /** Углы (yaw, pitch в градусах) от прибора на сцену — на уровень груди артистов, с лёгким разведением по ширине. */
  stageAim(fixture) {
    const p = fixture.worldPivot;
    const s = FOCUS_POINTS.stage.p;
    _tmpV.set(s.x + p.x * 0.35, s.y + 1.2, s.z).sub(p);
    return [Math.atan2(_tmpV.x, _tmpV.z) * RAD, Math.atan2(_tmpV.y, Math.hypot(_tmpV.x, _tmpV.z)) * RAD];
  }

  update(dt, camera) {
    const s = this.state;
    this.time += dt;
    const prevBeat = this.beat;
    if (this.clock) this.beat = this.clock();
    else this.beat += (dt * s.bpm) / 60;

    // Авто-шоу: смена пресета каждые 8 тактов
    if (s.auto && Math.floor(this.beat / 32) !== Math.floor(prevBeat / 32)) {
      let next = Math.floor(Math.random() * PRESETS.length);
      if (next === this.presetIndex) next = (next + 1) % PRESETS.length;
      this.applyPreset(next);
    }

    const master = s.blackout ? 0 : s.master;
    for (const g of GROUPS) {
      const st = s.groups[g];
      const list = this.groups[g];
      const n = list.length;
      list.forEach((fx, i) => {
        this.colorFor(st, i, n, this.beat, fx.targetColor);
        fx.targetDimmer = this.dimmerFor(st, i, n, this.beat) * st.intensity * master;
        fx.targetZoom = st.zoom;
        // строб и мерцание — резкие, без сглаживания диммера
        fx.snap = st.dimMode === 'strobe' || st.dimMode === 'flicker';
        fx.motorSpeed = st.move === 'chaos' ? 3.2 : 6.5;
        this.moveFor(fx, st, i, n, this.beat, g);
        fx.update(dt, this.time, s.haze, camera);
      });
    }

    // Блайндеры и стробы
    for (const b of this.blinders) b.update(dt, this.blinderHold && !s.blackout);
    const strobeOn = this.strobeHold && !s.blackout && (this.time * 13) % 1 < 0.35;
    for (const st of this.strobes) st.update(strobeOn);
    if (this.strobeLight) this.strobeLight.intensity = strobeOn && this.strobes.length ? 2500 : 0;
    if (this.blinderLight) {
      const lvl = this.blinders.length ? this.blinders[0].level : 0;
      this.blinderLight.intensity = lvl * 3600 * Math.min(2, this.blinders.length / 2 + 0.5);
    }

    // LED: цвета — по состоянию средней группы (даже если самих приборов нет), экран в одной гамме со светом
    const ms = s.groups.mid;
    if (ms.colorMode === 'static') {
      this.ledColA.set(ms.colorA);
      this.ledColB.copy(this.ledColA).offsetHSL(0.08, 0, -0.18);
    } else if (ms.colorMode === 'rainbow' || ms.colorMode === 'random') {
      this.colorFor(ms, 0, 8, this.beat, this.ledColA);
      this.colorFor(ms, 4, 8, this.beat, this.ledColB);
    } else {
      this.ledColA.set(ms.colorA);
      this.ledColB.set(ms.colorB);
    }
    if (this.led) this.led.update(this.time, this.beat, this.ledColA, this.ledColB, this.ledMaster ?? master);
  }

  /** Средний цвет света — для LED-полосы на фасаде и подсветки площадки. */
  frontColor(out) {
    const g = this.groups;
    const f = g.front.length ? g.front : g.floor.length ? g.floor : g.mid;
    out.setRGB(0, 0, 0);
    if (!f.length) return out.copy(this.ledColA).multiplyScalar(this.state.blackout ? 0 : this.state.master * 0.6);
    for (const fx of f) out.add(_tmpC.copy(fx.color).multiplyScalar(fx.dimmer));
    return out.multiplyScalar(1 / f.length);
  }
}
