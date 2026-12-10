import * as THREE from 'three';
import { MovingHead, Blinder, Strobe, buildTBar } from './fixtures.js';
import { clamp } from './util.js';

/** n позиций по оси с шагом не больше spacing и в пределах ±half. */
export function spread(n, spacing, half) {
  if (n <= 0) return [];
  if (n === 1) return [0];
  const sp = Math.min(spacing, (2 * Math.max(0, half)) / (n - 1));
  return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * sp);
}

/**
 * Световая часть: головы на ферме (фронт, середина) или на Т-стойках, головы на полу сцены,
 * блайндеры и стробы. Всё, что висит на ферме, — в overhead (скрывается на плане).
 */
export function buildLightRig(d) {
  const group = new THREE.Group();
  group.name = 'lights';
  const overhead = new THREE.Group();
  overhead.name = 'lights-overhead';
  group.add(overhead);
  const groups = { front: [], mid: [], floor: [] };
  const items = [];
  const t = d.truss;
  const L = d.lights;
  const S = d.stage;
  let index = 0;
  const make = (type, hanging, beamLength) => new MovingHead({ type, hanging, beamLength, index: index++ });

  // ---- Фронт: на передней ферме или на двух Т-стойках
  let frontXs = [];
  if (L.front.n > 0) {
    if (t) {
      frontXs = spread(L.front.n, 2.0, t.halfX - 0.7);
      const len = clamp(t.height * 1.8, 10, 24);
      for (const x of frontXs) {
        const fx = make(L.front.type, true, len);
        fx.root.position.set(x, t.bottom - 0.03, t.halfZ);
        overhead.add(fx.root);
        groups.front.push(fx);
      }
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
          groups.front.push(fx);
          own.push(fx);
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
    for (const x of spread(L.mid.n, 2.0, t.halfX - 0.7)) {
      const fx = make(L.mid.type, true, clamp(t.height * 2.4, 12, 26));
      fx.root.position.set(x, t.bottom - 0.03, t.midZ);
      overhead.add(fx.root);
      groups.mid.push(fx);
    }
  }

  // ---- Пол сцены: каждую голову можно передвинуть на плане
  spread(L.floor.n, 2.2, S.hw - 0.6).forEach((x, i) => {
    const fx = make(L.floor.type, false, 26);
    group.add(fx.root);
    groups.floor.push(fx);
    items.push({
      id: `floor-${i + 1}`,
      label: `Голова на полу ${i + 1}`,
      cat: 'Свет',
      object: fx.root,
      surface: 'stage',
      home: [x, S.back + 0.45],
      homeRot: 0,
      fixtures: [fx],
    });
  });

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

  const all = [...groups.front, ...groups.mid, ...groups.floor];
  const stats = {
    wash: all.filter((f) => !f.isBeam).length,
    beam: all.filter((f) => f.isBeam).length,
    blinders: blinders.length,
    strobes: strobes.length,
    stands: items.filter((i) => i.id.startsWith('stand')).length,
  };

  return { group, overhead: [overhead], groups, blinders, strobes, items, blinderAt, strobeAt, stats };
}
