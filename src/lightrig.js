import * as THREE from 'three';
import { MovingHead, Blinder, Strobe, buildTBar, FIXTURE_SPEC } from './fixtures.js';
import { clamp } from './util.js';

/** n позиций по оси с шагом не больше spacing и в пределах ±half. */
export function spread(n, spacing, half) {
  if (n <= 0) return [];
  if (n === 1) return [0];
  const sp = Math.min(spacing, (2 * Math.max(0, half)) / (n - 1));
  return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * sp);
}

/**
 * Световая часть. Каждая голова фронта, середины, пола и добавленные из каталога — отдельный объект плана
 * с креплением: на ферме (висит на поясе) или на полу/опоре (сцена, подиум, верх колонки).
 * Без фермы фронт стоит на двух Т-стойках (стойка — один объект вместе с приборами).
 * Блайндеры и стробы на ферме — в overhead (скрываются на плане).
 */
export function buildLightRig(d, cfg) {
  const group = new THREE.Group();
  group.name = 'lights';
  const overhead = new THREE.Group();
  overhead.name = 'lights-overhead';
  group.add(overhead);
  const groups = { front: [], mid: [], floor: [] };
  const items = [];
  const standFixtures = [];
  const t = d.truss;
  const L = d.lights;
  const S = d.stage;
  const over = cfg?.fx || {};
  let index = 0;
  const beamLength = t ? clamp(t.height * 2.2, 14, 26) : 22;
  const make = (type, hanging, len = beamLength) => new MovingHead({ type, hanging, beamLength: len, index: index++ });
  const typeName = (type) => FIXTURE_SPEC[type]?.name || type;

  /** Прибор — отдельный объект плана: обёртка (позиция и поворот) + сам прибор внутри. */
  const addLight = (id, label, type, home, mountHome, homeRot = 0) => {
    const ty = over[id]?.t || type;
    const fx = make(ty, mountHome === 'truss');
    const wrap = new THREE.Group();
    wrap.name = id;
    wrap.add(fx.root);
    items.push({
      id,
      label: `${label} · ${typeName(ty)}`,
      cat: 'Свет',
      object: wrap,
      surface: 'stage',
      home,
      homeRot,
      fixtures: [fx],
      light: { home: mountHome, type: ty },
    });
    return fx;
  };

  // ---- Фронт: на передней ферме или на двух Т-стойках
  if (L.front.n > 0) {
    if (t) {
      spread(L.front.n, 2.0, t.halfX - 0.7).forEach((x, i) => addLight(`front-${i + 1}`, `Фронт ${i + 1}`, L.front.type, [x, t.halfZ], 'truss'));
    } else {
      const nL = Math.ceil(L.front.n / 2);
      for (const [side, n] of [[-1, nL], [1, L.front.n - nL]]) {
        if (!n) continue;
        const barLen = Math.max(0.9, n * 0.55 + 0.2);
        const stand = buildTBar(3, barLen);
        const own = [];
        for (const x of spread(n, 0.55, barLen / 2 - 0.25)) {
          const fx = make(L.front.type, false, 16);
          fx.root.position.set(x, 3.04, 0);
          stand.add(fx.root);
          own.push(fx);
          standFixtures.push(fx);
        }
        items.push({
          id: side < 0 ? 'stand-l' : 'stand-r',
          label: `Стойка света ${side < 0 ? 'левая' : 'правая'}`,
          cat: 'Свет',
          object: stand,
          surface: 'ground',
          home: [side * (S.hw + 1.3), S.front + 0.6],
          homeRot: -side * 20,
          fixtures: own,
        });
      }
    }
  }

  // ---- Середина: только при крыше
  if (L.mid.n > 0 && t?.roof) {
    spread(L.mid.n, 2.0, t.halfX - 0.7).forEach((x, i) => addLight(`mid-${i + 1}`, `Середина ${i + 1}`, L.mid.type, [x, t.midZ], 'truss'));
  }

  // ---- Пол сцены
  spread(L.floor.n, 2.2, S.hw - 0.6).forEach((x, i) => addLight(`floor-${i + 1}`, `Пол ${i + 1}`, L.floor.type, [x, S.back + 0.45], 'floor'));

  // ---- Добавленные на плане из каталога: по умолчанию — ряд у края сцены
  if (cfg?.lights?.on !== false) {
    (cfg?.extra || []).forEach((e, i) => {
      const row = Math.floor(i / 8);
      const col = i % 8;
      const x = (col - 3.5) * Math.min(1.2, (S.W - 1) / 8);
      addLight(e.id, `Прибор ${e.id.slice(2)}`, e.t, [x, Math.max(S.back + 0.5, S.front - 1.1 - row * 0.9)], 'floor');
    });
  }

  for (const it of items) if (it.light) groups.floor.push(it.fixtures[0]); // точные группы — в World._regroup
  for (const fx of standFixtures) groups.front.push(fx);
  const frontXs = t ? spread(L.front.n, 2.0, t.halfX - 0.7) : [];

  // ---- Блайндеры: на ферме между приборами фронта или на краю сцены
  const blinders = [];
  if (L.blinders > 0) {
    if (t) {
      const mids = [];
      for (let i = 0; i + 1 < frontXs.length; i++) mids.push(Math.abs((frontXs[i] + frontXs[i + 1]) / 2));
      const cand = [...new Set(mids.map((m) => Number(m.toFixed(3))))].filter((v) => v > 0.01).sort((a, b) => a - b);
      const xs = cand.length >= L.blinders / 2
        ? cand.slice(0, L.blinders / 2).flatMap((v) => [-v, v])
        : spread(L.blinders, 4, t.halfX - 1);
      for (const x of xs) {
        const b = new Blinder();
        b.root.position.set(x, t.bottom - 0.42, t.halfZ + 0.05);
        b.root.rotation.x = 0.35;
        overhead.add(b.root);
        blinders.push(b);
      }
    } else {
      for (const x of spread(L.blinders, 2.5, S.hw * 0.6)) {
        const b = new Blinder();
        b.root.position.set(x, S.H + 0.36, S.front - 0.35);
        b.root.rotation.x = -0.3;
        group.add(b.root);
        blinders.push(b);
      }
    }
  }

  // ---- Стробы: на задней ферме, на раме экрана или на полу сцены
  const strobes = [];
  let strobeAt = null;
  if (L.strobes > 0) {
    let y;
    let z;
    let half;
    let parent = group;
    if (t?.roof) {
      y = t.height;
      z = -t.halfZ + 0.3;
      half = t.halfX - 1;
      parent = overhead;
    } else if (d.led) {
      y = d.led.top + 0.98;
      z = d.led.z + 0.05;
      half = d.led.width / 2 - 0.3;
    } else {
      y = S.H + 0.08;
      z = S.back + 0.25;
      half = S.hw - 0.8;
    }
    for (const x of spread(L.strobes, 3, half)) {
      const s = new Strobe();
      s.root.position.set(x, y, z);
      parent.add(s.root);
      strobes.push(s);
    }
    strobeAt = new THREE.Vector3(0, y, z);
  }

  const blinderAt = blinders.length
    ? blinders.reduce((acc, b) => acc.add(b.root.position), new THREE.Vector3()).multiplyScalar(1 / blinders.length)
    : null;

  const all = [...standFixtures, ...items.filter((i) => i.light).map((i) => i.fixtures[0])];
  const stats = {
    blinders: blinders.length,
    strobes: strobes.length,
    stands: items.filter((i) => i.id.startsWith('stand')).length,
    total: all.length,
  };
  for (const k of Object.keys(FIXTURE_SPEC)) stats[k] = all.filter((f) => f.type === k).length;

  return { group, overhead: [overhead], groups, standFixtures, blinders, strobes, items, blinderAt, strobeAt, stats };
}
