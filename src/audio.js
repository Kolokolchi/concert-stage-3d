// Звук презентации: встроенный трек, синтезируемый Web Audio, или свой файл пользователя.
// Файл не покидает браузер: декодируется и анализируется локально.

// ---------- Встроенный трек ----------

export const SONG = {
  name: 'Встроенный трек «Ночная смена»',
  bpm: 128,
  sections: [
    { kind: 'intro', bars: 8 },
    { kind: 'groove', bars: 8 },
    { kind: 'build', bars: 8 },
    { kind: 'drop', bars: 16 },
    { kind: 'break', bars: 8 },
    { kind: 'build', bars: 4 },
    { kind: 'drop', bars: 16 },
    { kind: 'outro', bars: 8 },
  ],
};

export const SECTION_NAMES = {
  intro: 'Вступление',
  groove: 'Грув',
  build: 'Нарастание',
  drop: 'Дроп',
  break: 'Брейк',
  outro: 'Финал',
};

/** Разметка секций в долях: startBeat / endBeat и номер повторения секции этого типа. */
export function layoutSections(list) {
  let beat = 0;
  const seen = {};
  return list.map((s, index) => {
    const occ = seen[s.kind] || 0;
    seen[s.kind] = occ + 1;
    const out = { ...s, index, occ, startBeat: beat, endBeat: beat + s.bars * 4 };
    beat = out.endBeat;
    return out;
  });
}

const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// Ля минор: Am — F — C — G
const CHORDS = [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]];
const ROOTS = [33, 29, 36, 31];
const LEAD = [[0, 2], [3, 1], [6, 2], [8, 0], [10, 1], [12, 2], [14, 3]];

function makeImpulse(ctx, seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

/** Набор синтезаторных голосов. Каждая нота — свои узлы Web Audio, запланированные на время t. */
class Synth {
  constructor(ctx, out, bpm) {
    this.ctx = ctx;
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const ch = noise.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    this.noise = noise;

    this.drums = this.gain(0.9);
    this.drums.connect(out);
    this.pumpGain = this.gain(1);
    this.music = this.gain(0.6);
    this.music.connect(this.pumpGain).connect(out);

    this.verb = ctx.createConvolver();
    this.verb.buffer = makeImpulse(ctx, 2.6, 2.4);
    this.verbIn = this.gain(1);
    const verbOut = this.gain(0.32);
    this.verbIn.connect(this.verb).connect(verbOut).connect(out);

    this.delay = ctx.createDelay(2);
    this.delay.delayTime.value = (60 / bpm) * 0.75;
    const fb = this.gain(0.33);
    const lp = this.filter('lowpass', 2600, 0.5);
    this.delayIn = this.gain(1);
    const delayOut = this.gain(0.45);
    this.delayIn.connect(this.delay).connect(lp);
    lp.connect(fb).connect(this.delay);
    lp.connect(delayOut).connect(out);
  }

  gain(v) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }

  filter(type, freq, q = 1) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  noiseSrc(t, dur) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur);
    return s;
  }

  osc(type, freq, t, dur) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.start(t);
    o.stop(t + dur);
    return o;
  }

  pump(t) {
    const g = this.pumpGain.gain;
    g.setValueAtTime(0.38, t);
    g.setTargetAtTime(1, t + 0.02, 0.085);
  }

  kick(t, v = 1) {
    const o = this.osc('sine', 165, t, 0.7);
    o.frequency.exponentialRampToValueAtTime(54, t + 0.085);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.4);
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.003);
    g.gain.setTargetAtTime(0, t + 0.07, 0.1);
    o.connect(g).connect(this.drums);
    const n = this.noiseSrc(t, 0.03);
    const hp = this.filter('highpass', 2500);
    const ng = this.gain(0);
    ng.gain.setValueAtTime(0.22 * v, t);
    ng.gain.setTargetAtTime(0, t + 0.002, 0.006);
    n.connect(hp).connect(ng).connect(this.drums);
  }

  clap(t, v = 1) {
    const n = this.noiseSrc(t, 0.4);
    const bp = this.filter('bandpass', 1300, 1.1);
    const g = this.gain(0);
    for (const dt of [0, 0.011, 0.023]) {
      g.gain.setValueAtTime(v * 0.9, t + dt);
      g.gain.setTargetAtTime(0.05 * v, t + dt + 0.001, 0.004);
    }
    g.gain.setValueAtTime(v * 0.7, t + 0.032);
    g.gain.setTargetAtTime(0, t + 0.035, 0.07);
    n.connect(bp).connect(g);
    g.connect(this.drums);
    const send = this.gain(0.35);
    g.connect(send).connect(this.verbIn);
  }

  snare(t, v = 1) {
    const n = this.noiseSrc(t, 0.25);
    const bp = this.filter('bandpass', 1900, 0.7);
    const g = this.gain(0);
    g.gain.setValueAtTime(v * 0.7, t);
    g.gain.setTargetAtTime(0, t + 0.004, 0.05);
    n.connect(bp).connect(g).connect(this.drums);
    const o = this.osc('triangle', 185, t, 0.15);
    const og = this.gain(0);
    og.gain.setValueAtTime(v * 0.45, t);
    og.gain.setTargetAtTime(0, t + 0.004, 0.03);
    o.connect(og).connect(this.drums);
    const send = this.gain(0.25);
    g.connect(send).connect(this.verbIn);
  }

  hat(t, v = 0.15, open = false) {
    const n = this.noiseSrc(t, open ? 0.5 : 0.1);
    const hp = this.filter('highpass', open ? 7000 : 8200, 0.7);
    const g = this.gain(0);
    g.gain.setValueAtTime(v, t);
    g.gain.setTargetAtTime(0, t + 0.002, open ? 0.09 : 0.016);
    n.connect(hp).connect(g).connect(this.drums);
  }

  crash(t, v = 0.5) {
    const n = this.noiseSrc(t, 3);
    const hp = this.filter('highpass', 4200, 0.5);
    const g = this.gain(0);
    g.gain.setValueAtTime(v, t);
    g.gain.setTargetAtTime(0, t + 0.01, 0.7);
    n.connect(hp).connect(g);
    g.connect(this.drums);
    const send = this.gain(0.5);
    g.connect(send).connect(this.verbIn);
  }

  impact(t, v = 0.7) {
    const o = this.osc('sine', 75, t, 2.2);
    o.frequency.exponentialRampToValueAtTime(30, t + 1.6);
    const g = this.gain(0);
    g.gain.setValueAtTime(v, t);
    g.gain.setTargetAtTime(0, t + 0.05, 0.45);
    o.connect(g).connect(this.drums);
    const n = this.noiseSrc(t, 1.5);
    const lp = this.filter('lowpass', 900, 0.7);
    const ng = this.gain(0);
    ng.gain.setValueAtTime(v * 0.6, t);
    ng.gain.setTargetAtTime(0, t + 0.01, 0.25);
    n.connect(lp).connect(ng);
    ng.connect(this.drums);
    const send = this.gain(0.6);
    ng.connect(send).connect(this.verbIn);
  }

  riser(t, dur, v = 0.3) {
    const n = this.noiseSrc(t, dur + 0.1);
    const bp = this.filter('bandpass', 350, 3.5);
    bp.frequency.setValueAtTime(350, t);
    bp.frequency.exponentialRampToValueAtTime(7500, t + dur);
    const g = this.gain(0);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + dur);
    g.gain.setValueAtTime(0, t + dur + 0.01);
    n.connect(bp).connect(g);
    g.connect(this.drums);
    const send = this.gain(0.5);
    g.connect(send).connect(this.verbIn);
  }

  bass(t, midi, dur, v = 0.4) {
    const f = midiHz(midi);
    const saw = this.osc('sawtooth', f * 2, t, dur + 0.1);
    const sub = this.osc('sine', f, t, dur + 0.1);
    const lp = this.filter('lowpass', 1400, 5);
    lp.frequency.setValueAtTime(1500, t);
    lp.frequency.setTargetAtTime(220, t + 0.005, dur * 0.35);
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.005);
    g.gain.setValueAtTime(v * 0.85, t + dur * 0.8);
    g.gain.setTargetAtTime(0, t + dur * 0.8, 0.02);
    saw.connect(lp);
    const sg = this.gain(0.9);
    sub.connect(sg).connect(g);
    lp.connect(g).connect(this.music);
  }

  pad(t, notes, dur, v = 0.08, cutoff = 2000) {
    const lp = this.filter('lowpass', cutoff, 0.8);
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.35);
    g.gain.setValueAtTime(v, t + dur - 0.2);
    g.gain.setTargetAtTime(0, t + dur - 0.2, 0.25);
    for (const m of notes) {
      for (const det of [-8, 8]) {
        const o = this.osc('sawtooth', midiHz(m), t, dur + 1.5);
        o.detune.value = det;
        o.connect(lp);
      }
    }
    lp.connect(g);
    g.connect(this.music);
    const send = this.gain(0.6);
    g.connect(send).connect(this.verbIn);
  }

  pluck(t, midi, v = 0.16, cutoff = 2800, delay = 0.35) {
    const f = midiHz(midi);
    const a = this.osc('square', f, t, 0.5);
    const b = this.osc('sawtooth', f * 1.005, t, 0.5);
    const lp = this.filter('lowpass', cutoff, 3);
    lp.frequency.setValueAtTime(cutoff, t);
    lp.frequency.setTargetAtTime(350, t + 0.004, 0.07);
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.004);
    g.gain.setTargetAtTime(0, t + 0.01, 0.09);
    a.connect(lp);
    b.connect(lp);
    lp.connect(g);
    g.connect(this.music);
    const ds = this.gain(delay);
    g.connect(ds).connect(this.delayIn);
    const vs = this.gain(0.3);
    g.connect(vs).connect(this.verbIn);
  }
}

/** Планировщик встроенного трека по шестнадцатым долям. */
class BuiltinTrack {
  constructor(ctx, out, song) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.connect(out);
    this.synth = new Synth(ctx, this.out, song.bpm);
    this.sd = 60 / song.bpm / 4;
    this.sections = layoutSections(song.sections);
    this.totalSteps = this.sections.reduce((a, s) => a + s.bars * 16, 0);
    this.step = 0;
    this.t0 = 0;
  }

  start(t0) {
    this.t0 = t0;
    this.step = 0;
  }

  schedule(until) {
    while (this.step < this.totalSteps) {
      const t = this.t0 + this.step * this.sd;
      if (t > until) break;
      this.playStep(this.step, t);
      this.step++;
    }
  }

  stop() {
    const g = this.out.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.setValueAtTime(g.value, this.ctx.currentTime);
    g.linearRampToValueAtTime(0, this.ctx.currentTime + 0.05);
    setTimeout(() => this.out.disconnect(), 200);
  }

  playStep(step, t) {
    const S = this.synth;
    const sd = this.sd;
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const sec = this.sections.find((x) => bar * 4 >= x.startBeat && bar * 4 < x.endBeat);
    const barIn = bar - sec.startBeat / 4;
    const p = (barIn + s / 16) / sec.bars;
    const chord = CHORDS[bar % 4];
    const root = ROOTS[bar % 4];
    const beat = s % 4 === 0;
    const off = s % 4 === 2;
    const lastBar = barIn === sec.bars - 1;

    switch (sec.kind) {
      case 'intro':
        if (step === 0) S.impact(t, 0.35);
        if (s === 0) S.pad(t, chord, 16 * sd + 0.4, 0.05 + 0.05 * p, 350 + 2400 * p);
        if (barIn >= 4 && off) S.hat(t, 0.08 + 0.06 * p);
        if (barIn >= 6 && beat) S.kick(t, 0.35 + 0.3 * p);
        break;
      case 'groove':
        if (barIn === 0 && s === 0) S.crash(t, 0.4);
        if (beat) {
          S.kick(t, 0.95);
          S.pump(t);
        }
        if (off) S.hat(t, 0.16, true);
        if (s % 2 === 1) S.hat(t, 0.05);
        if (barIn >= 2 && (s === 4 || s === 12)) S.clap(t, 0.5);
        if (off || s === 14) S.bass(t, root, sd * 1.6, 0.36);
        if (s === 0) S.pad(t, chord, 16 * sd + 0.3, 0.06, 2200);
        break;
      case 'build': {
        if (lastBar && s >= 12) break; // тишина перед дропом
        if (s === 0 && barIn === 0) S.riser(t, sec.bars * 16 * sd - 4 * sd, 0.3);
        if (p < 0.5 && beat) S.kick(t, 0.85);
        const every = p < 0.25 ? 4 : p < 0.5 ? 2 : 1;
        if (s % every === 0) {
          S.snare(t, 0.15 + 0.55 * p);
          if (p > 0.75) S.snare(t + sd / 2, 0.2 + 0.5 * p);
        }
        if (s === 0) S.pad(t, chord, 16 * sd + 0.2, 0.06 + 0.04 * p, 700 + 4200 * p);
        if (p > 0.4 && s % 2 === 0) S.pluck(t, chord[(s / 2) % 3] + 12, 0.08 + 0.08 * p, 1200 + 3000 * p, 0.2);
        break;
      }
      case 'drop': {
        if (barIn === 0 && s === 0) {
          S.impact(t, 0.75);
          S.crash(t, 0.55);
        } else if (barIn % 8 === 0 && s === 0) S.crash(t, 0.4);
        if (beat) {
          S.kick(t, 1);
          S.pump(t);
        }
        if (s === 4 || s === 12) S.clap(t, 0.6);
        S.hat(t, off ? 0.13 : 0.06, off);
        if (!beat) S.bass(t, root, sd * 0.85, 0.34);
        if (s === 0) S.pad(t, chord, 16 * sd + 0.2, 0.05, 3200);
        const lead = LEAD.find(([st]) => st === s);
        if (lead) {
          const tone = lead[1] === 3 ? chord[0] + 12 : chord[lead[1]];
          S.pluck(t, tone + 12 + (sec.occ > 0 && barIn % 2 === 1 && lead[1] === 3 ? 12 : 0), 0.15, 3200);
        }
        if (sec.occ > 0 && s % 2 === 1) S.pluck(t, chord[(s >> 1) % 3] + 24, 0.05, 4500, 0.15);
        break;
      }
      case 'break':
        if (s === 0) S.pad(t, chord, 16 * sd + 0.6, 0.1, 1400 + 900 * Math.sin(p * Math.PI));
        if (s % 2 === 0) S.pluck(t, chord[(s / 2) % 3] + 12, 0.07, 1800, 0.5);
        if (lastBar && s >= 8) S.snare(t, 0.1 + (s - 8) * 0.05);
        break;
      case 'outro':
        if (barIn < 4) {
          if (barIn === 0 && s === 0) S.crash(t, 0.45);
          if (beat) {
            S.kick(t, 0.9 - barIn * 0.15);
            S.pump(t);
          }
          if (off) S.hat(t, 0.12, true);
          if (off) S.bass(t, root, sd * 1.6, 0.3 - barIn * 0.05);
        }
        if (s === 0 && !lastBar) S.pad(t, chord, 16 * sd + 0.3, 0.08, Math.max(300, 2600 - barIn * 300));
        if (lastBar && s === 0) {
          S.impact(t, 0.55);
          S.crash(t, 0.5);
          S.pad(t, CHORDS[0], 3, 0.08, 1200);
        }
        break;
      default:
        break;
    }
  }
}

// ---------- Анализ своего файла ----------

/** Темп (автокорреляция огибающей атак), фаза первой доли и энергия по тактам. */
export function analyzeBuffer(buffer) {
  const sr = buffer.sampleRate;
  const a = buffer.getChannelData(0);
  const b = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : a;
  const fps = 100;
  const hop = Math.round(sr / fps);
  const n = Math.floor(a.length / hop);
  const energy = new Float32Array(n);
  const flux = new Float32Array(n);
  const k = 1 - Math.exp((-2 * Math.PI * 150) / sr);
  let lp = 0;
  let prev = 0;
  for (let f = 0; f < n; f++) {
    let e = 0;
    let le = 0;
    const i0 = f * hop;
    for (let i = i0; i < i0 + hop; i++) {
      const x = (a[i] + b[i]) * 0.5;
      lp += k * (x - lp);
      e += x * x;
      le += lp * lp;
    }
    const rms = Math.sqrt(e / hop);
    energy[f] = rms;
    const c = Math.log(1e-6 + 2 * Math.sqrt(le / hop) + rms);
    flux[f] = Math.max(0, c - prev);
    prev = c;
  }
  // атаки относительно скользящего среднего
  const onset = new Float32Array(n);
  const W = 25;
  let acc = 0;
  for (let f = 0; f < Math.min(n, 2 * W + 1); f++) acc += flux[f];
  for (let f = 0; f < n; f++) {
    const lo = f - W - 1;
    const hi = f + W;
    if (lo >= 0 && hi < n) acc += flux[hi] - flux[lo];
    onset[f] = Math.max(0, flux[f] - acc / (2 * W + 1));
  }

  // автокорреляция в окне до 100 с; лаги 33…86 кадров = 182…70 BPM
  const start = Math.floor(n * 0.1);
  const end = Math.min(n, start + 100 * fps);
  const scores = [];
  for (let lag = 30; lag <= 90; lag++) {
    let s = 0;
    for (let f = start; f + lag < end; f++) s += onset[f] * onset[f + lag];
    const bpm = (60 * fps) / lag;
    const w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 122) / 0.5, 2));
    scores[lag] = s * w;
  }
  let bestLag = 47;
  for (let lag = 31; lag < 90; lag++) if (scores[lag] > scores[bestLag]) bestLag = lag;
  const y0 = scores[bestLag - 1] || 0;
  const y1 = scores[bestLag];
  const y2 = scores[bestLag + 1] || 0;
  const den = y0 - 2 * y1 + y2;
  const lagF = bestLag + (den !== 0 ? (0.5 * (y0 - y2)) / den : 0);
  let coarse = (60 * fps) / lagF;
  while (coarse < 80) coarse *= 2;
  while (coarse > 175) coarse /= 2;

  // темп и фаза уточняются вместе: сетка долей с наибольшей суммой атак по всему треку
  // (ошибка темпа в 0,2 BPM за 3 минуты сдвигает сетку на полдоли)
  const gridSum = (period, ph) => {
    let s = 0;
    for (let t = ph; t < n; t += period) s += onset[Math.round(t)] || 0;
    return s;
  };
  let bpm = coarse;
  let bestPh = 0;
  let bestS = -1;
  for (let b = coarse - 1.5; b <= coarse + 1.5; b += 0.05) {
    const period = (60 * fps) / b;
    for (let ph = 0; ph < period; ph += 0.5) {
      const s = gridSum(period, ph);
      if (s > bestS) {
        bestS = s;
        bestPh = ph;
        bpm = b;
      }
    }
  }
  bpm = Math.round(bpm * 100) / 100;
  const offset = bestPh / fps;

  // энергия по тактам
  const barSec = (4 * 60) / bpm;
  const bars = Math.max(1, Math.floor((buffer.duration - offset) / barSec));
  const barEnergy = [];
  for (let i = 0; i < bars; i++) {
    const f0 = Math.round((offset + i * barSec) * fps);
    const f1 = Math.min(n, Math.round((offset + (i + 1) * barSec) * fps));
    let s = 0;
    for (let f = f0; f < f1; f++) s += energy[f];
    barEnergy.push(s / Math.max(1, f1 - f0));
  }
  return { bpm, offset, barEnergy, duration: buffer.duration };
}

/** Разметка своего трека на секции по энергии фраз (4 или 8 тактов). */
export function sectionsFromEnergy(barEnergy) {
  const phrase = barEnergy.length >= 48 ? 8 : 4;
  const phrases = [];
  for (let i = 0; i < barEnergy.length; i += phrase) {
    const seg = barEnergy.slice(i, i + phrase);
    phrases.push({ bars: seg.length, e: seg.reduce((x, y) => x + y, 0) / seg.length });
  }
  const sorted = phrases.map((p) => p.e).sort((x, y) => x - y);
  const q = (t) => sorted[Math.floor(t * (sorted.length - 1))];
  const lo = q(0.3);
  const hi = q(0.68);
  for (const p of phrases) p.kind = p.e >= hi ? 'drop' : p.e <= lo ? 'break' : 'groove';
  if (phrases.length > 2) {
    if (phrases[0].kind !== 'drop') phrases[0].kind = 'intro';
    for (let i = 1; i < phrases.length - 1; i++) {
      if (phrases[i + 1].kind === 'drop' && phrases[i].kind !== 'drop') phrases[i].kind = 'build';
    }
    const last = phrases[phrases.length - 1];
    if (last.kind !== 'drop') last.kind = 'outro';
  }
  // соседние одинаковые фразы — одна секция
  const merged = [];
  for (const p of phrases) {
    const prevSec = merged[merged.length - 1];
    if (prevSec && prevSec.kind === p.kind) prevSec.bars += p.bars;
    else merged.push({ kind: p.kind, bars: p.bars });
  }
  return layoutSections(merged);
}

// ---------- Движок ----------

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.track = null;
    this.builtin = null;
    this.source = null;
    this.state = 'idle'; // idle | playing | paused | ended
    this.startTime = 0;
    this.volume = 0.8;
    this.bands = new Float32Array(16);
    this.level = 0;
    this.useBuiltin();
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 6;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.72;
    this.analyser.minDecibels = -88;
    this.analyser.maxDecibels = -22;
    this.master.connect(comp).connect(this.analyser).connect(ctx.destination);
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    const nyq = ctx.sampleRate / 2;
    const bins = this.analyser.frequencyBinCount;
    this.edges = [];
    for (let i = 0; i <= 16; i++) {
      const hz = 35 * Math.pow(16000 / 35, i / 16);
      this.edges.push(Math.min(bins - 1, Math.round((hz / nyq) * bins)));
    }
    return ctx;
  }

  useBuiltin() {
    const sections = layoutSections(SONG.sections);
    const beats = sections[sections.length - 1].endBeat;
    this.track = { kind: 'builtin', name: SONG.name, bpm: SONG.bpm, offset: 0, sections, duration: (beats * 60) / SONG.bpm + 2.5 };
    return this.track;
  }

  async loadFile(file) {
    const ctx = this.ensure();
    const data = await file.arrayBuffer();
    const buffer = await ctx.decodeAudioData(data);
    const an = analyzeBuffer(buffer);
    this.track = {
      kind: 'file',
      name: file.name,
      buffer,
      bpm: an.bpm,
      offset: an.offset,
      sections: sectionsFromEnergy(an.barEnergy),
      duration: buffer.duration,
    };
    return this.track;
  }

  async play() {
    const ctx = this.ensure();
    this.stopSources();
    if (ctx.state === 'suspended') await ctx.resume();
    const t0 = ctx.currentTime + 0.15;
    if (this.track.kind === 'builtin') {
      this.builtin = new BuiltinTrack(ctx, this.master, SONG);
      this.builtin.start(t0);
      this.builtin.schedule(ctx.currentTime + 0.3);
    } else {
      const src = ctx.createBufferSource();
      src.buffer = this.track.buffer;
      src.connect(this.master);
      src.start(t0);
      this.source = src;
    }
    this.startTime = t0;
    this.state = 'playing';
  }

  async pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    await this.ctx.suspend();
  }

  async resume() {
    if (this.state !== 'paused') return;
    await this.ctx.resume();
    this.state = 'playing';
  }

  stopSources() {
    if (this.builtin) {
      this.builtin.stop();
      this.builtin = null;
    }
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        /* уже остановлен */
      }
      this.source.disconnect();
      this.source = null;
    }
  }

  stop() {
    this.stopSources();
    this.state = 'idle';
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** Секунды от начала трека (до старта — отрицательные). */
  get time() {
    if (!this.ctx || this.state === 'idle') return 0;
    return this.ctx.currentTime - this.startTime;
  }

  get beat() {
    return ((this.time - this.track.offset) * this.track.bpm) / 60;
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  update() {
    if (!this.ctx) return;
    // запас планирования растёт, если вызовы редкие (фоновая вкладка, просадка кадров)
    const now = performance.now();
    const gap = this._last ? (now - this._last) / 1000 : 0;
    this._last = now;
    if (this.state === 'playing') {
      const ahead = Math.min(2, Math.max(document.hidden ? 1.5 : 0.3, gap * 1.6 + 0.12));
      if (this.builtin) this.builtin.schedule(this.ctx.currentTime + ahead);
      if (this.time >= this.track.duration) this.state = 'ended';
    }
    if (this.state === 'playing' || this.state === 'ended') {
      this.analyser.getByteFrequencyData(this.freq);
      let lvl = 0;
      for (let i = 0; i < 16; i++) {
        const a = this.edges[i];
        const b = Math.max(a + 1, this.edges[i + 1]);
        let m = 0;
        for (let j = a; j < b; j++) m = Math.max(m, this.freq[j]);
        const v = Math.min(1, Math.max(0, (m / 255 - 0.08) / 0.85));
        this.bands[i] += (v - this.bands[i]) * (v > this.bands[i] ? 0.6 : 0.18);
        lvl += this.bands[i] * (i < 4 ? 2 : 1);
      }
      this.level = lvl / 20;
    } else {
      this.bands.fill(0);
      this.level = 0;
    }
  }
}
