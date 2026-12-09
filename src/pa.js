import * as THREE from 'three';
import { M } from './materials.js';

const DEG = Math.PI / 180;

// Профиль элемента line array (вид сбоку): передняя кромка выше задней.
function lineArrayElementGeometry({ width = 1.1, front = 0.36, back = 0.27, depth = 0.56 } = {}) {
  const shape = new THREE.Shape();
  const inset = (front - back) / 2;
  shape.moveTo(0, 0);
  shape.lineTo(0, -front);
  shape.lineTo(-depth, -front + inset);
  shape.lineTo(-depth, -inset);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  // экструзия идёт по Z → разворачиваем так, чтобы ширина шла по X, а профиль лёг в плоскость YZ
  geo.rotateY(-Math.PI / 2);
  geo.translate(width / 2, 0, 0);
  return geo;
}

const ELEM = { width: 1.1, front: 0.36 };
const elementGeo = lineArrayElementGeometry(ELEM);
const grilleGeo = new THREE.PlaneGeometry(ELEM.width - 0.06, ELEM.front - 0.05);
const sideGeo = new THREE.BoxGeometry(0.02, ELEM.front - 0.02, 0.5);

/**
 * Line array: бампер + N элементов с нарастающими углами раскрытия (J-образный подвес).
 * Точка подвеса — верх бампера; массив смотрит в +Z.
 */
export function buildLineArray({ splays = [0, 0.5, 1, 1, 1.5, 2, 3, 4, 5, 6, 7, 9], siteAngle = -1.5 } = {}) {
  const root = new THREE.Group();
  root.name = 'line-array';

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 0.72), M.darkSteel);
  bumper.position.set(0, -0.04, -0.24);
  root.add(bumper);

  let parent = new THREE.Group();
  parent.position.set(0, -0.09, 0.04);
  parent.rotation.x = siteAngle * DEG;
  root.add(parent);

  splays.forEach((deg, i) => {
    const pivot = new THREE.Group();
    if (i > 0) pivot.position.y = -ELEM.front;
    pivot.rotation.x = deg * DEG;
    parent.add(pivot);

    const box = new THREE.Mesh(elementGeo, M.speaker);
    pivot.add(box);
    const grille = new THREE.Mesh(grilleGeo, M.grille);
    grille.position.set(0, -ELEM.front / 2, 0.003);
    pivot.add(grille);
    for (const sx of [-1, 1]) {
      const rig = new THREE.Mesh(sideGeo, M.darkSteel);
      rig.position.set(sx * (ELEM.width / 2 + 0.01), -ELEM.front / 2, -0.25);
      pivot.add(rig);
    }
    parent = pivot;
  });

  return root;
}

/** Сабвуфер (кардиоидный стек — просто ящик с решёткой). */
export function buildSub({ w = 1.2, h = 0.58, d = 0.8 } = {}) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.speaker);
  box.position.y = h / 2;
  g.add(box);
  const grille = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), M.grille);
  grille.position.set(0, h / 2, d / 2 + 0.002);
  g.add(grille);
  return g;
}

/** Фронт-фил: небольшой монитор на сабах, наклонён в первые ряды. */
export function buildFrontFill() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.26, 0.3), M.speaker);
  box.position.y = 0.13;
  g.add(box);
  const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.22), M.grille);
  grille.position.set(0, 0.13, 0.152);
  g.add(grille);
  g.rotation.x = -8 * DEG;
  return g;
}

/** Вся система: два подвеса на крыльях, сабы под ними, линия сабов и фронт-филы перед сценой. */
export function buildPA(rig) {
  const g = new THREE.Group();
  g.name = 'pa';
  const hangX = (rig.halfX + rig.wingX) / 2;
  for (const side of [-1, 1]) {
    const la = buildLineArray();
    la.position.set(side * hangX, rig.bottom - 0.55, rig.halfZ);
    la.rotation.y = -side * 6 * DEG; // лёгкий разворот внутрь зала
    g.add(la);

    // Цепи моторов от фермы до бампера
    const chainGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.45, 6);
    const hoistGeo = new THREE.BoxGeometry(0.22, 0.26, 0.22);
    for (const dx of [-0.45, 0.45]) {
      const chain = new THREE.Mesh(chainGeo, M.steel);
      chain.position.set(side * hangX + dx, rig.bottom - 0.3, rig.halfZ - 0.1);
      g.add(chain);
      const hoist = new THREE.Mesh(hoistGeo, M.black);
      hoist.position.set(side * hangX + dx, rig.bottom - 0.12, rig.halfZ - 0.1);
      g.add(hoist);
    }

    // Стек сабов на земле под подвесом
    for (let i = 0; i < 3; i++) {
      const sub = buildSub();
      sub.position.set(side * hangX, i * 0.58, rig.halfZ + 0.2);
      g.add(sub);
    }
  }

  // Линия сабов перед сценой + фронт-филы
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 1.25;
    const sub = buildSub();
    sub.position.set(x, 0, 6.75);
    g.add(sub);
    if (i === 1 || i === 4) {
      const ff = buildFrontFill();
      ff.position.set(x, 0.58, 6.8);
      g.add(ff);
    }
  }
  return g;
}
