import * as THREE from 'three';
import { M } from './materials.js';

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Сборщик квадратной фермы (box truss 400 мм): пояса + раскосы.
 * Все трубы собираются в один InstancedMesh — тысячи элементов за один draw call.
 */
export class TrussBuilder {
  constructor({ size = 0.4, chordR = 0.024, braceR = 0.011 } = {}) {
    this.size = size;
    this.chordR = chordR;
    this.braceR = braceR;
    this.tubes = [];
    this.blocks = [];
    this.plates = [];
  }

  tube(a, b, r) {
    this.tubes.push({ a: a.clone(), b: b.clone(), r });
  }

  /** Сегмент фермы между центрами a и b. */
  segment(a, b) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    dir.normalize();
    const hint = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(dir, hint).normalize();
    const v = new THREE.Vector3().crossVectors(u, dir).normalize();
    const h = this.size / 2;
    const corners = [
      [-1, -1], [1, -1], [1, 1], [-1, 1],
    ].map(([cu, cv]) => new THREE.Vector3().addScaledVector(u, cu * h).addScaledVector(v, cv * h));

    for (const c of corners) this.tube(a.clone().add(c), b.clone().add(c), this.chordR);

    const bays = Math.max(1, Math.round(len / (this.size * 1.25)));
    const step = len / bays;
    for (let f = 0; f < 4; f++) {
      const c0 = corners[f];
      const c1 = corners[(f + 1) % 4];
      for (let i = 0; i < bays; i++) {
        const p0 = a.clone().addScaledVector(dir, i * step);
        const p1 = a.clone().addScaledVector(dir, (i + 1) * step);
        const even = (i + f) % 2 === 0;
        this.tube(p0.clone().add(even ? c0 : c1), p1.clone().add(even ? c1 : c0), this.braceR);
      }
      // торцевые «лестницы»
      this.tube(a.clone().add(c0), a.clone().add(c1), this.braceR);
      this.tube(b.clone().add(c0), b.clone().add(c1), this.braceR);
    }
  }

  /** Угловой куб (corner block). */
  block(pos, size = this.size + 0.04) {
    this.blocks.push({ pos: pos.clone(), size });
  }

  /** Вертикальная башня ground support с опорной плитой и аутригерами. */
  tower(x, z, height) {
    this.plates.push(new THREE.Vector3(x, 0.02, z));
    this.segment(new THREE.Vector3(x, 0.08, z), new THREE.Vector3(x, height - this.size / 2 - 0.02, z));
    const out = 0.9;
    const h = this.size / 2;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      this.tube(
        new THREE.Vector3(x + dx * out, 0.05, z + dz * out),
        new THREE.Vector3(x + dx * h, 0.95, z + dz * h),
        0.02,
      );
    }
  }

  build() {
    const group = new THREE.Group();
    group.name = 'truss';
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const d = new THREE.Vector3();

    const tubeGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
    const tubes = new THREE.InstancedMesh(tubeGeo, M.alu, this.tubes.length);
    this.tubes.forEach((t, i) => {
      d.subVectors(t.b, t.a);
      const len = d.length();
      d.normalize();
      q.setFromUnitVectors(UP, d);
      p.addVectors(t.a, t.b).multiplyScalar(0.5);
      s.set(t.r, len, t.r);
      m.compose(p, q, s);
      tubes.setMatrixAt(i, m);
    });
    tubes.computeBoundingSphere();
    group.add(tubes);

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    if (this.blocks.length) {
      const blocks = new THREE.InstancedMesh(boxGeo, M.steel, this.blocks.length);
      q.identity();
      this.blocks.forEach((b, i) => {
        m.compose(b.pos, q, s.set(b.size, b.size, b.size));
        blocks.setMatrixAt(i, m);
      });
      blocks.computeBoundingSphere();
      group.add(blocks);
    }
    if (this.plates.length) {
      const plates = new THREE.InstancedMesh(boxGeo, M.darkSteel, this.plates.length);
      q.identity();
      this.plates.forEach((pos, i) => {
        m.compose(pos, q, s.set(0.9, 0.04, 0.9));
        plates.setMatrixAt(i, m);
      });
      plates.computeBoundingSphere();
      group.add(plates);
    }
    return group;
  }
}

/**
 * Конструкция над сценой: 4 башни + крыша-рамка + средняя ферма + крылья под line array.
 * Возвращает группу и ключевые координаты для навески приборов.
 */
export function buildRig({ halfX = 7, halfZ = 6.8, height = 9.2, midZ = 1.0, wingX = 11 } = {}) {
  const tb = new TrussBuilder();
  const s = tb.size / 2 + 0.02;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // Башни
  for (const x of [-halfX, halfX]) for (const z of [-halfZ, halfZ]) tb.tower(x, z, height);
  // Башни крыльев PA
  for (const x of [-wingX, wingX]) tb.tower(x, halfZ, height);

  // Углы
  for (const x of [-halfX, halfX]) for (const z of [-halfZ, halfZ]) tb.block(V(x, height, z));
  for (const x of [-wingX, wingX]) tb.block(V(x, height, halfZ));

  // Крыша: фронт, зад, бока
  tb.segment(V(-halfX + s, height, halfZ), V(halfX - s, height, halfZ));
  tb.segment(V(-halfX + s, height, -halfZ), V(halfX - s, height, -halfZ));
  tb.segment(V(-halfX, height, -halfZ + s), V(-halfX, height, halfZ - s));
  tb.segment(V(halfX, height, -halfZ + s), V(halfX, height, halfZ - s));
  // Средняя ферма
  tb.segment(V(-halfX + s, height, midZ), V(halfX - s, height, midZ));
  // Крылья PA
  tb.segment(V(-halfX - s, height, halfZ), V(-wingX + s, height, halfZ));
  tb.segment(V(halfX + s, height, halfZ), V(wingX - s, height, halfZ));

  const group = tb.build();

  // Моторы (лебёдки) над углами
  const hoistGeo = new THREE.BoxGeometry(0.28, 0.36, 0.26);
  for (const x of [-halfX, halfX]) {
    for (const z of [-halfZ, halfZ]) {
      const hoist = new THREE.Mesh(hoistGeo, M.black);
      hoist.position.set(x + (x > 0 ? 0.36 : -0.36), height + 0.55, z);
      group.add(hoist);
    }
  }

  return {
    group,
    bottom: height - tb.size / 2, // нижний пояс — точка подвеса
    height,
    halfX,
    halfZ,
    midZ,
    wingX,
  };
}
