import * as THREE from 'three';
import { M } from './materials.js';

/**
 * Подиум сцены W × D на высоте H: настил, юбка, разметка края, LED-полоса на фасаде, лестница.
 */
export function buildStage(s) {
  const g = new THREE.Group();
  g.name = 'stage';
  const { W, D, H } = s;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(W, 0.1, D), M.deck);
  deck.position.y = H - 0.05;
  g.add(deck);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, H - 0.1, D - 0.02), M.skirt);
  skirt.position.y = (H - 0.1) / 2;
  g.add(skirt);

  // Разметка: белая линия края + стыки щитов 2 × 1 м
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.6 });
  const edge = new THREE.Mesh(new THREE.BoxGeometry(W, 0.004, 0.05), edgeMat);
  edge.position.set(0, H + 0.002, D / 2 - 0.05);
  g.add(edge);
  const seamMat = new THREE.MeshBasicMaterial({ color: 0x050506 });
  const seamX = new THREE.BoxGeometry(0.012, 0.002, D);
  for (let x = -W / 2 + 2; x < W / 2 - 0.1; x += 2) {
    const seam = new THREE.Mesh(seamX, seamMat);
    seam.position.set(x, H + 0.001, 0);
    g.add(seam);
  }
  const seamZ = new THREE.BoxGeometry(W, 0.002, 0.012);
  for (let z = -D / 2 + 1; z < D / 2 - 0.1; z += 1) {
    const seam = new THREE.Mesh(seamZ, seamMat);
    seam.position.set(0, H + 0.001, z);
    g.add(seam);
  }

  // LED-полоса на фасаде (цвет задаёт шоу)
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(W, 0.05, 0.02), stripMat);
  strip.position.set(0, H - 0.16, D / 2 + 0.01);
  g.add(strip);

  // Лестница справа сзади
  const steps = Math.max(2, Math.ceil(H / 0.2));
  const stepH = H / steps;
  const run = steps * 0.3;
  const stairZ = -D / 2 + Math.min(1.4, D * 0.2);
  for (let i = 0; i < steps; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.3, stepH * (i + 1), 1.2), M.darkSteel);
    step.position.set(W / 2 + run - i * 0.3 - 0.15, (stepH * (i + 1)) / 2, stairZ);
    g.add(step);
  }
  const railLen = Math.hypot(run, H);
  const railGeo = new THREE.CylinderGeometry(0.02, 0.02, railLen, 8);
  for (const dz of [-0.6, 0.6]) {
    const rail = new THREE.Mesh(railGeo, M.steel);
    rail.position.set(W / 2 + run / 2, H / 2 + 0.95, stairZ + dz);
    rail.rotation.z = Math.atan2(run, H);
    g.add(rail);
  }

  return { group: g, stripMat };
}

/** Барьер перед сценой: секции по 1 м от −halfW до halfW. */
export function buildBarrier(z, halfW) {
  const barrier = new THREE.Group();
  barrier.name = 'barrier';
  const n = Math.max(2, Math.round(halfW * 2));
  const x0 = -n / 2;
  const panel = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 1.1, 0.04), M.darkSteel, n);
  const foot = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.04, 0.9), M.darkSteel, n);
  const rail = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.98, 8), M.steel, n);
  const m = new THREE.Matrix4();
  const r = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const x = x0 + i + 0.5;
    panel.setMatrixAt(i, m.makeTranslation(x, 0.6, 0));
    foot.setMatrixAt(i, m.makeTranslation(x, 0.02, -0.4));
    rail.setMatrixAt(i, m.makeTranslation(x, 1.17, 0).multiply(r));
  }
  for (const im of [panel, foot, rail]) {
    im.computeBoundingSphere();
    barrier.add(im);
  }
  barrier.position.z = z;
  return barrier;
}
