import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M } from './materials.js';

export const STAGE = {
  size: 12, // квадратная сцена 12 × 12 м
  height: 1.4,
  riser: { w: 3.2, d: 2.4, h: 0.4, z: -3.4 },
};

/** Пол площадки, подиум сцены, юбка, драм-райзер, лестница, барьер. */
export function buildStage() {
  const g = new THREE.Group();
  g.name = 'stage';
  const S = STAGE.size;
  const H = STAGE.height;

  // Пол площадки
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), M.floor);
  floor.rotation.x = -Math.PI / 2;
  g.add(floor);

  // Подиум: настил + юбка
  const deck = new THREE.Mesh(new THREE.BoxGeometry(S, 0.1, S), M.deck);
  deck.position.y = H - 0.05;
  g.add(deck);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(S - 0.02, H - 0.1, S - 0.02), M.skirt);
  skirt.position.y = (H - 0.1) / 2;
  g.add(skirt);

  // Белая разметка края сцены
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.6 });
  const edge = new THREE.Mesh(new THREE.BoxGeometry(S, 0.004, 0.05), edgeMat);
  edge.position.set(0, H + 0.002, S / 2 - 0.05);
  g.add(edge);

  // LED-полоса на фасаде сцены (цвет задаёт шоу)
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(S, 0.05, 0.02), stripMat);
  strip.position.set(0, H - 0.16, S / 2 + 0.01);
  g.add(strip);

  // Драм-райзер
  const R = STAGE.riser;
  const riser = new THREE.Mesh(new THREE.BoxGeometry(R.w, R.h, R.d), M.carpet);
  riser.position.set(0, H + R.h / 2, R.z);
  g.add(riser);
  const riserSkirt = new THREE.Mesh(new THREE.BoxGeometry(R.w + 0.02, R.h - 0.04, R.d + 0.02), M.skirt);
  riserSkirt.position.set(0, H + R.h / 2 - 0.02, R.z);
  g.add(riserSkirt);

  // Лестница справа сзади
  const stepH = H / 7;
  for (let i = 0; i < 7; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.3, stepH * (i + 1), 1.2), M.darkSteel);
    step.position.set(S / 2 + 2.1 - i * 0.3 - 0.15, (stepH * (i + 1)) / 2, -4.2);
    g.add(step);
  }
  const railGeo = new THREE.CylinderGeometry(0.02, 0.02, 2.6, 8);
  for (const dz of [-0.6, 0.6]) {
    const rail = new THREE.Mesh(railGeo, M.steel);
    rail.position.set(S / 2 + 1.05, H / 2 + 0.95, -4.2 + dz);
    rail.rotation.z = Math.atan2(2.1, H);
    g.add(rail);
  }

  // Барьер перед сценой
  const barrier = new THREE.Group();
  const panelGeo = new THREE.BoxGeometry(0.98, 1.1, 0.04);
  const footGeo = new THREE.BoxGeometry(0.98, 0.04, 0.9);
  const railTop = new THREE.CylinderGeometry(0.03, 0.03, 0.98, 8);
  for (let x = -12; x < 12; x += 1) {
    const panel = new THREE.Mesh(panelGeo, M.darkSteel);
    panel.position.set(x + 0.5, 0.6, 0);
    barrier.add(panel);
    const foot = new THREE.Mesh(footGeo, M.darkSteel);
    foot.position.set(x + 0.5, 0.02, -0.4);
    barrier.add(foot);
    const rail = new THREE.Mesh(railTop, M.steel);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(x + 0.5, 1.17, 0);
    barrier.add(rail);
  }
  barrier.position.z = 9.2;
  g.add(barrier);

  return { group: g, stripMat };
}

/** Публика: InstancedMesh силуэтов, подпрыгивает в такт. */
export class Crowd {
  constructor({ count = 420, zMin = 10.2, zMax = 21.5, halfW = 12 } = {}) {
    const body = new THREE.CapsuleGeometry(0.21, 0.82, 4, 10);
    body.translate(0, 0.62, 0);
    const head = new THREE.SphereGeometry(0.12, 12, 10);
    head.translate(0, 1.55, 0);
    const geo = mergeGeometries([body, head]);

    this.mesh = new THREE.InstancedMesh(geo, M.crowd, count);
    this.mesh.name = 'crowd';
    this.items = [];
    const rand = mulberry32(7);
    for (let i = 0; i < count; i++) {
      const z = zMin + Math.pow(rand(), 0.85) * (zMax - zMin);
      const spread = halfW + (z - zMin) * 0.25;
      const x = (rand() * 2 - 1) * spread;
      this.items.push({
        x,
        z,
        s: 0.88 + rand() * 0.24,
        rot: rand() * Math.PI * 2,
        phase: rand() * 0.25,
        energy: 0.4 + rand() * 0.6,
      });
    }
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._e = new THREE.Euler();
    this.update(0, 0);
    this.mesh.computeBoundingSphere();
    this.mesh.boundingSphere.radius += 1;
  }

  update(beat, energy) {
    const { _m, _q, _p, _s, _e } = this;
    this.items.forEach((it, i) => {
      const hop = Math.pow(Math.abs(Math.sin(Math.PI * (beat + it.phase))), 3) * 0.12 * energy * it.energy;
      _p.set(it.x, hop, it.z);
      _q.setFromEuler(_e.set(0, it.rot, 0));
      _s.set(it.s, it.s, it.s);
      _m.compose(_p, _q, _s);
      this.mesh.setMatrixAt(i, _m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
