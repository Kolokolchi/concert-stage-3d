import * as THREE from 'three';
import { PRESETS } from './show.js';
import { SECTION_NAMES } from './audio.js';
import { clamp, lerp, smooth, mulberry32 } from './util.js';

const PRESET = (name) => PRESETS.findIndex((p) => p.name === name);
const MOVES = ['circle', 'fan', 'eight', 'cross', 'wave', 'sweep'];
const DROP_PRESETS = ['Клуб', 'Огонь', 'Рок', 'Хаос', 'Неон'];
const PREROLL = 3.5; // секунды: гасим зал, на экране — название

/** Характер секций: энергия толпы, длина монтажного плана (такты), набор ракурсов. */
const LOOK = {
  intro: { energy: 0.15, cut: 4, shots: ['wide', 'crane', 'top'] },
  groove: { energy: 0.55, cut: 4, shots: ['crowdL', 'sideR', 'ledClose', 'orbit', 'drums', 'crowdR'] },
  build: { energy: 0.75, cut: 2, shots: ['pit', 'crowdR', 'truss', 'fromStage', 'crowdL'] },
  drop: { energy: 1, cut: 2, shots: ['fromStage', 'orbit', 'truss', 'crowdL', 'top', 'sideL', 'pit', 'drums', 'wide', 'sideR'] },
  break: { energy: 0.3, cut: 4, shots: ['orbit', 'sideL', 'ledClose', 'crane'] },
  outro: { energy: 0.4, cut: 8, shots: ['wide', 'crane'] },
};

/** Ракурсы под текущую сцену: каждый — проезд из a в b (позиция p, точка взгляда t) или облёт. */
export function makeShots(world) {
  const d = world.d;
  const S = d.stage;
  const T = d.truss;
  const A = d.audience;
  const v = d.venue;
  const topY = T ? T.height : d.led ? d.led.top : S.H + 4;
  const ledC = d.led ? [0, d.led.bottom + d.led.height / 2, d.led.z] : [0, S.H + 2.5, S.back];
  const C = [0, S.H + 1.6, 0];
  const far = Math.min(A.z1 - 3, S.front + 26);
  const kit = world.items.get('drums') || world.items.get('dj') || world.items.get('lectern');

  const raw = {
    wide: { a: { p: [0, topY * 0.55 + 2, far], t: C }, b: { p: [0, topY * 0.5 + 1.5, far - 6], t: [0, S.H + 2, 0] } },
    crowdL: { a: { p: [-6, 2.1, S.front + 13], t: C }, b: { p: [-3, 2.3, S.front + 8], t: C } },
    crowdR: { a: { p: [6, 2.1, S.front + 13], t: C }, b: { p: [3, 2.3, S.front + 8], t: C } },
    sideL: { a: { p: [-(S.hw + 10), 5.5, S.front + 1], t: [0, S.H + 2, -1] }, b: { p: [-(S.hw + 8), 4.5, S.front + 8], t: C } },
    sideR: { a: { p: [S.hw + 10, 5.5, S.front + 1], t: [0, S.H + 2, -1] }, b: { p: [S.hw + 8, 4.5, S.front + 8], t: C } },
    crane: { a: { p: [0, 2, S.front + 8], t: [0, S.H + 2.2, 0] }, b: { p: [0, topY + 4, S.front + 16], t: [0, S.H, -1] } },
    fromStage: { a: { p: [1.2, S.H + 2.3, S.back + 1.3], t: [0, 2.5, A.z0 + 15] }, b: { p: [-1.4, S.H + 2.9, S.back + 2], t: [0, 3, A.z0 + 15] } },
    top: { a: { p: [0, Math.max(topY + 14, 24), S.front + 14], t: [0, S.H, 0] }, b: { p: [0, Math.max(topY + 10, 20), S.front + 9], t: [0, S.H, -1] } },
    pit: { a: { p: [2.5, 1.0, A.barrierZ - 1], t: [0, S.H + 3, -1] }, b: { p: [-2.5, 1.1, A.barrierZ - 1], t: [0, S.H + 3.5, -1] } },
    orbit: { orbit: true, c: [0, S.H + 1.5, 0], r: Math.max(14, S.W + 4), h: 5, a0: -0.75, a1: 0.35 },
  };
  if (T) {
    // пролёт над передней фермой, между приборами — без подвесов звука в кадре
    raw.truss = { a: { p: [T.halfX * 0.55, T.height + 0.9, T.halfZ + 1.4], t: [0, S.H, -1] }, b: { p: [-T.halfX * 0.55, T.height + 1.6, T.halfZ + 3.2], t: [0, S.H + 0.5, -1] } };
  }
  if (d.led) raw.ledClose = { a: { p: [-3, S.H + 1.8, S.front + 4], t: ledC }, b: { p: [3, S.H + 2.4, S.front + 3], t: ledC } };
  if (kit) {
    raw.drums = {
      a: { p: [kit.x + 2.2, S.H + 1.8, kit.z + 3.2], t: [kit.x, S.H + 0.9, kit.z] },
      b: { p: [kit.x - 2.2, S.H + 2, kit.z + 3], t: [kit.x, S.H + 0.9, kit.z] },
    };
  }

  // в помещении камера остаётся внутри зала (на арене — включая трибуны)
  let lim = null;
  if (!v.outdoor) {
    const ext = v.type === 'arena' ? 12 : 0;
    lim = { x0: v.x0 + 1 - ext, x1: v.x1 - 1 + ext, z0: v.z0 + 1, z1: v.z1 - 1 + ext, y1: v.ceiling - 1 };
  }
  const P = (arr) => {
    const p = new THREE.Vector3(...arr);
    if (lim) p.set(clamp(p.x, lim.x0, lim.x1), clamp(p.y, 0.5, lim.y1), clamp(p.z, lim.z0, lim.z1));
    return p;
  };
  const shots = {};
  for (const [k, s] of Object.entries(raw)) {
    if (s.orbit) {
      shots[k] = { orbit: true, c: new THREE.Vector3(...s.c), r: lim ? Math.min(s.r, (lim.x1 - lim.x0) / 2 - 1) : s.r, h: s.h, a0: s.a0, a1: s.a1 };
    } else {
      shots[k] = { a: { p: P(s.a.p), t: new THREE.Vector3(...s.a.t) }, b: { p: P(s.b.p), t: new THREE.Vector3(...s.b.t) } };
    }
  }
  return shots;
}

/**
 * Презентация: предзапуск → трек со световыми сценами по секциям → финал.
 * cam — { takeControl(auto), release(), setPose(pos, target) }.
 */
export class Presentation {
  constructor({ show, world, audio, cam, env, onUpdate }) {
    this.show = show;
    this.world = world;
    this.audio = audio;
    this.cam = cam;
    this.env = env;
    this.onUpdate = onUpdate;
    this.state = 'idle'; // idle | preroll | playing | paused | ended
    this.cameraMode = 'auto';
    this.energy = 0;
    this._pos = new THREE.Vector3();
    this._tgt = new THREE.Vector3();
  }

  get active() {
    return this.state !== 'idle';
  }

  start({ title, cameraMode }) {
    if (this.active) this.stop();
    // Звук создаётся и «разблокируется» здесь — внутри клика пользователя
    const ctx = this.audio.ensure();
    if (ctx.state === 'suspended') ctx.resume();

    this.title = title || 'LIVE';
    this.cameraMode = cameraMode;
    this.snap = this.show.snapshot();
    this.houseBefore = this.env.house;
    this.textBefore = this.world.ledCtl.text;
    this.shots = makeShots(this.world);
    this.rand = mulberry32(7);
    this.track = this.audio.track;
    this.sections = this.track.sections;
    this.endBeat = this.sections[this.sections.length - 1].endBeat;

    const show = this.show;
    show.state.auto = false;
    show.state.blackout = false;
    show.state.bpm = Math.round(this.track.bpm);
    show.applyPreset(PRESET('Баллада'));
    show.state.master = 0;
    const led = this.world.ledCtl;
    led.setText(this.title);
    led.mode = 7; // в темноте на экране собирается логотип
    led.brightness = 0;

    this.hits = { blinder: -1, strobe: -1 };
    this.secIndex = -1;
    this.shotId = null;
    this.shotKey = null;
    this.dropBlock = -1;
    this.prerollT = 0;
    this.endT = 0;
    this.energy = 0.1;
    this.state = 'preroll';
    this.cam.takeControl(this.cameraMode === 'auto');
    this.shot = this.shots.wide;
    this.emit();
  }

  stop() {
    if (!this.active) return;
    this.audio.stop();
    this.show.clock = null;
    this.show.restore(this.snap);
    this.env.house = this.houseBefore;
    this.world.ledCtl.setText(this.textBefore);
    this.world.ledCtl.setAudio(null);
    this.cam.release();
    this.state = 'idle';
    this.emit();
  }

  async togglePause() {
    if (this.state === 'playing') {
      await this.audio.pause();
      this.state = 'paused';
    } else if (this.state === 'paused') {
      await this.audio.resume();
      this.state = 'playing';
    }
    this.emit();
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    if (this.active) this.cam.takeControl(mode === 'auto');
    this.emit();
  }

  sectionAt(beat) {
    return this.sections.find((s) => beat >= s.startBeat && beat < s.endBeat) || null;
  }

  hit(kind, beat, beats) {
    this.hits[kind] = Math.max(this.hits[kind], beat + beats);
  }

  update(dt) {
    if (!this.active) return;
    const show = this.show;
    const led = this.world.ledCtl;

    if (this.state === 'preroll') {
      this.prerollT += dt;
      const k = clamp(this.prerollT / PREROLL, 0, 1);
      this.env.house = lerp(this.houseBefore, 0.02, smooth(k));
      led.brightness = 0.75 * smooth(k);
      show.state.master = 0;
      show.ledMaster = 1; // свет ещё погашен, а логотип на экране уже собирается
      if (this.cameraMode === 'auto') this.applyShot(this.shots.wide, k * 0.5);
      if (this.prerollT >= PREROLL) {
        this.audio.play();
        this.state = 'playing';
        show.clock = () => Math.max(0, this.audio.beat);
      }
      this.emit();
      return;
    }

    if (this.state === 'playing') {
      const beat = this.audio.beat;
      if (this.audio.state === 'ended' || beat >= this.endBeat + 6) {
        this.finish();
        return;
      }
      const sec = this.sectionAt(beat);
      if (sec && sec.index !== this.secIndex) {
        this.secIndex = sec.index;
        this.enterSection(sec, beat);
      }
      if (sec) this.tickSection(sec, beat);
      show.blinderHold = beat < this.hits.blinder;
      show.strobeHold = beat < this.hits.strobe;
      if (this.cameraMode === 'auto') this.directCamera(beat, sec);
      led.setAudio(this.audio.bands, this.audio.level);
      const target = (LOOK[sec?.kind]?.energy ?? 0.2) * (0.75 + 0.5 * this.audio.level);
      this.energy += (target - this.energy) * Math.min(1, dt * 2);
    } else if (this.state === 'ended') {
      this.endT += dt;
      this.env.house = lerp(0.02, Math.max(0.3, this.houseBefore), smooth(Math.min(1, this.endT / 4)));
      show.state.master = Math.max(0, 1 - this.endT / 2.5);
      this.energy *= 0.98;
      if (this.endT > 3.2 && this.world.ledCtl.mode !== 7) {
        this.world.ledCtl.mode = 7; // после «СПАСИБО!» — логотип
        this.world.ledCtl.brightness = 0.8;
      }
      this.show.ledMaster = this.endT > 3.2 ? Math.min(1, (this.endT - 3.2) / 0.6) : null;
      if (this.cameraMode === 'auto' && this.shot) this.applyShot(this.shot, 1);
    }
    this.emit();
  }

  finish() {
    this.state = 'ended';
    this.endT = 0;
    this.show.clock = null;
    this.show.blinderHold = false;
    this.show.strobeHold = false;
    this.world.ledCtl.setAudio(null);
    this.world.ledCtl.mode = 4;
    this.world.ledCtl.setText('СПАСИБО!');
    this.emit();
  }

  // ---- Световые сцены по секциям ----

  enterSection(sec, beat) {
    const show = this.show;
    const led = this.world.ledCtl;
    show.state.blackout = false;
    show.ledMaster = sec.kind === 'intro' ? 1 : null;
    switch (sec.kind) {
      case 'intro':
        show.applyPreset(PRESET('Баллада'));
        show.set('front', 'intensity', 0);
        show.set('floor', 'intensity', 0);
        show.set('mid', 'intensity', 0.6);
        show.state.haze = 0.75;
        led.mode = 7;
        led.brightness = 0.7;
        led.setText(this.title);
        break;
      case 'groove':
        show.applyPreset(PRESET(sec.occ % 2 ? 'Неон' : 'Тёплый'));
        led.mode = 1;
        led.brightness = 0.8;
        this.hit('blinder', beat, 0.5);
        break;
      case 'build':
        show.applyPreset(PRESET('Лёд'));
        show.set('mid', 'dimMode', 'chase');
        show.set('mid', 'move', 'sweep');
        show.set('floor', 'move', 'sweep');
        show.set('floor', 'dimMode', 'pulse');
        led.mode = 2;
        led.brightness = 0.7;
        break;
      case 'drop':
        show.applyPreset(PRESET(DROP_PRESETS[(sec.occ * 2) % DROP_PRESETS.length]));
        led.mode = 3;
        led.brightness = 1;
        this.hit('blinder', beat, 0.75);
        this.hit('strobe', beat, 1);
        this.dropBlock = 0;
        break;
      case 'break':
        show.applyPreset(PRESET('Баллада'));
        led.mode = 4;
        led.setText(this.title);
        led.brightness = 0.5;
        break;
      case 'outro':
        show.applyPreset(PRESET('Лёд'));
        led.mode = 4;
        led.setText('СПАСИБО!');
        led.brightness = 0.8;
        this.hit('blinder', beat, 0.6);
        break;
      default:
        break;
    }
    show.state.master = sec.kind === 'intro' ? 0.35 : 1;
  }

  tickSection(sec, beat) {
    const show = this.show;
    const s = show.state;
    const p = clamp((beat - sec.startBeat) / (sec.endBeat - sec.startBeat), 0, 1);
    const bIn = beat - sec.startBeat;
    const bLeft = sec.endBeat - beat;
    const next = this.sections[sec.index + 1];
    switch (sec.kind) {
      case 'intro':
        s.master = 0.35 + 0.65 * smooth(p);
        show.set('front', 'intensity', clamp((p - 0.5) * 2, 0, 1) * 0.85);
        show.set('floor', 'intensity', clamp((p - 0.25) * 1.6, 0, 1) * 0.7);
        break;
      case 'build': {
        const sp = p < 0.25 ? 0.5 : p < 0.5 ? 1 : p < 0.75 ? 2 : 4;
        show.set('mid', 'speed', sp);
        show.set('floor', 'speed', sp);
        if (next?.kind === 'drop') {
          if (bLeft <= 2 && bLeft > 1) this.hit('strobe', beat, bLeft - 1);
          s.blackout = bLeft <= 1; // пауза перед дропом
        }
        break;
      }
      case 'drop': {
        const block = Math.floor(bIn / 16);
        if (block !== this.dropBlock) {
          this.dropBlock = block;
          if (sec.occ > 0 && block % 2 === 1) {
            show.applyPreset(PRESET(DROP_PRESETS[(sec.occ * 2 + 1) % DROP_PRESETS.length]));
            this.world.ledCtl.mode = 3;
            this.world.ledCtl.brightness = 1;
          }
          show.set('mid', 'move', MOVES[(block + sec.occ) % MOVES.length]);
          show.set('floor', 'move', MOVES[(block * 2 + 1) % MOVES.length]);
          if (block % 2 === 0) this.hit('blinder', beat, 0.5);
        }
        if (bLeft < 1 && next && next.kind !== 'drop') this.hit('strobe', beat, bLeft);
        break;
      }
      case 'outro':
        s.master = 1 - smooth(clamp((p - 0.6) / 0.4, 0, 1));
        break;
      default:
        break;
    }
  }

  // ---- Камера: монтаж на границах тактов ----

  directCamera(beat, sec) {
    const look = LOOK[sec?.kind] || LOOK.intro;
    const cutBeats = look.cut * 4;
    const bIn = sec ? beat - sec.startBeat : beat;
    const n = Math.floor(Math.max(0, bIn) / cutBeats);
    const id = sec ? `${sec.index}:${n}` : 'pre';
    if (id !== this.shotId) {
      this.shotId = id;
      const start = (sec ? sec.startBeat : 0) + n * cutBeats;
      const end = sec ? Math.min(sec.endBeat, start + cutBeats) : start + cutBeats;
      const pool = look.shots.filter((k) => this.shots[k] && k !== this.shotKey);
      const key = pool.length ? pool[Math.floor(this.rand() * pool.length)] : 'wide';
      this.shotKey = key;
      this.shot = this.shots[key];
      this.shotStart = start;
      this.shotEnd = end;
    }
    this.applyShot(this.shot, clamp((beat - this.shotStart) / Math.max(1, this.shotEnd - this.shotStart), 0, 1));
  }

  applyShot(shot, t) {
    const e = smooth(t) * 0.8 + t * 0.2;
    if (shot.orbit) {
      const a = lerp(shot.a0, shot.a1, e);
      this._pos.set(shot.c.x + Math.sin(a) * shot.r, shot.c.y + shot.h, shot.c.z + Math.cos(a) * shot.r);
      this._tgt.copy(shot.c);
    } else {
      this._pos.lerpVectors(shot.a.p, shot.b.p, e);
      this._tgt.lerpVectors(shot.a.t, shot.b.t, e);
    }
    this.cam.setPose(this._pos, this._tgt);
  }

  // ---- Состояние для интерфейса ----

  info() {
    const t = this.state === 'preroll' ? 0 : Math.max(0, this.audio.time);
    const beat = this.state === 'playing' || this.state === 'paused' ? this.audio.beat : 0;
    const sec = this.sectionAt(beat);
    return {
      state: this.state,
      title: this.title,
      trackName: this.track?.name,
      time: t,
      duration: this.track?.duration || 0,
      section: this.state === 'preroll' ? 'Свет в зале гаснет…' : this.state === 'ended' ? 'Конец шоу' : sec ? SECTION_NAMES[sec.kind] : '',
      sections: this.sections,
      bpm: this.track?.bpm,
      offset: this.track?.offset || 0,
      cameraMode: this.cameraMode,
      endT: this.endT,
    };
  }

  emit() {
    if (this.onUpdate) this.onUpdate(this.info());
  }
}
