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
    this.meters = 0; // погонные метры фермы — для спецификации
  }

  tube(a, b, r) {
    this.tubes.push({ a: a.clone(), b: b.clone(), r });
  }

  /** Сегмент фермы между центрами a и b. */
  segment(a, b) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    this.meters += len;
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
  tower(x, z, height, { outriggers = true } = {}) {
    this.plates.push(new THREE.Vector3(x, 0.02, z));
    this.segment(new THREE.Vector3(x, 0.08, z), new THREE.Vector3(x, height - this.size / 2 - 0.02, z));
    if (!outriggers) return;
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

    if (this.tubes.length) {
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
    }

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
 * Конструкция над сценой по типу:
 *  goal  — ворота: 2 передние башни + передняя ферма;
 *  roof  — крыша: 4 башни, рамка и средняя ферма;
 *  wings — крыша + крылья с башнями под подвес line array.
 * Башни (видны на плане) и верхняя часть (скрывается на плане) собираются раздельно.
 */
export function buildRig(t) {
  const ground = new TrussBuilder();
  const over = new TrussBuilder();
  const { height: H, halfX, halfZ, midZ, wingX } = t;
  const s = ground.size / 2 + 0.02;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const towers = [[-halfX, halfZ], [halfX, halfZ]];
  if (t.roof) towers.push([-halfX, -halfZ], [halfX, -halfZ]);
  if (t.wings) towers.push([-wingX, halfZ], [wingX, halfZ]);
  for (const [x, z] of towers) {
    ground.tower(x, z, H);
    over.block(V(x, H, z));
  }

  over.segment(V(-halfX + s, H, halfZ), V(halfX - s, H, halfZ));
  if (t.roof) {
    over.segment(V(-halfX + s, H, -halfZ), V(halfX - s, H, -halfZ));
    over.segment(V(-halfX, H, -halfZ + s), V(-halfX, H, halfZ - s));
    over.segment(V(halfX, H, -halfZ + s), V(halfX, H, halfZ - s));
    over.segment(V(-halfX + s, H, midZ), V(halfX - s, H, midZ));
  }
  if (t.wings) {
    over.segment(V(-halfX - s, H, halfZ), V(-wingX + s, H, halfZ));
    over.segment(V(halfX + s, H, halfZ), V(wingX - s, H, halfZ));
  }

  const group = new THREE.Group();
  group.name = 'rig';
  const groundMesh = ground.build();
  const overMesh = over.build();
  group.add(groundMesh, overMesh);

  // Моторы (лебёдки) над углами
  const hoistGeo = new THREE.BoxGeometry(0.28, 0.36, 0.26);
  for (const [x, z] of towers) {
    if (Math.abs(x) > halfX + 0.01) continue;
    const hoist = new THREE.Mesh(hoistGeo, M.black);
    hoist.position.set(x + (x > 0 ? 0.36 : -0.36), H + 0.55, z);
    overMesh.add(hoist);
  }

  return {
    ...t,
    group,
    overhead: [overMesh],
    bottom: H - ground.size / 2, // нижний пояс — точка подвеса
    meters: Math.round(ground.meters + over.meters),
    towers: towers.length,
  };
}

/**
 * Отдельная ферменная конструкция: «ворота» из двух башен и ригеля (рама LED)
 * или одиночная башня с выносной консолью (PA-тауэр).
 */
export function buildGate(halfW, height, { z = 0 } = {}) {
  const tb = new TrussBuilder({ size: 0.3, chordR: 0.02, braceR: 0.009 });
  const s = tb.size / 2 + 0.02;
  for (const x of [-halfW, halfW]) {
    tb.tower(x, z, height, { outriggers: false });
    tb.block(new THREE.Vector3(x, height, z));
  }
  tb.segment(new THREE.Vector3(-halfW + s, height, z), new THREE.Vector3(halfW - s, height, z));
  const group = tb.build();
  // опорные «лыжи» вместо аутригеров — за экраном
  const footGeo = new THREE.BoxGeometry(0.2, 0.06, 1.6);
  for (const x of [-halfW, halfW]) {
    const foot = new THREE.Mesh(footGeo, M.darkSteel);
    foot.position.set(x, 0.03, z - 0.3);
    group.add(foot);
  }
  return { group, meters: Math.round(tb.meters) };
}

export function buildTowerWithBoom(height, boom = 1.4) {
  const tb = new TrussBuilder({ size: 0.4 });
  const s = tb.size / 2 + 0.02;
  tb.tower(0, 0, height);
  tb.block(new THREE.Vector3(0, height, 0));
  tb.segment(new THREE.Vector3(0, height, s), new THREE.Vector3(0, height, boom));
  return { group: tb.build(), meters: Math.round(tb.meters) };
}
