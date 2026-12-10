import * as THREE from 'three';
import { M } from './materials.js';
import { DEG, shared } from './util.js';
import { buildTowerWithBoom } from './truss.js';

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

export const ELEM = { width: 1.1, front: 0.36 };
const elementGeo = shared(lineArrayElementGeometry(ELEM));
const grilleGeo = shared(new THREE.PlaneGeometry(ELEM.width - 0.06, ELEM.front - 0.05));
const sideGeo = shared(new THREE.BoxGeometry(0.02, ELEM.front - 0.02, 0.5));
const bumperGeo = shared(new THREE.BoxGeometry(1.25, 0.08, 0.72));
const chainGeo = shared(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 6));
const hoistGeo = shared(new THREE.BoxGeometry(0.22, 0.26, 0.22));

/** Углы раскрытия J-образного массива: сверху почти прямо, книзу — сильнее. */
export function lineArraySplays(n) {
  return Array.from({ length: n }, (_, i) => (i === 0 ? 0 : Math.round((0.5 + 8.5 * Math.pow(i / Math.max(1, n - 1), 1.8)) * 2) / 2));
}

/**
 * Line array: бампер + N элементов с нарастающими углами раскрытия.
 * Точка подвеса — верх бампера; массив смотрит в +Z.
 */
export function buildLineArray({ count = 12, siteAngle = -1.5 } = {}) {
  const root = new THREE.Group();
  root.name = 'line-array';

  const bumper = new THREE.Mesh(bumperGeo, M.darkSteel);
  bumper.position.set(0, -0.04, -0.24);
  root.add(bumper);

  let parent = new THREE.Group();
  parent.position.set(0, -0.09, 0.04);
  parent.rotation.x = siteAngle * DEG;
  root.add(parent);

  lineArraySplays(count).forEach((deg, i) => {
    const pivot = new THREE.Group();
    if (i > 0) pivot.position.y = -ELEM.front;
    pivot.rotation.x = deg * DEG;
    parent.add(pivot);

    pivot.add(new THREE.Mesh(elementGeo, M.speaker));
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

/** Цепи и моторы над бампером. */
function hangHardware(group, x, top, z) {
  for (const dx of [-0.45, 0.45]) {
    const chain = new THREE.Mesh(chainGeo, M.steel);
    chain.position.set(x + dx, top + 0.25, z - 0.1);
    group.add(chain);
    const hoist = new THREE.Mesh(hoistGeo, M.black);
    hoist.position.set(x + dx, top + 0.43, z - 0.1);
    group.add(hoist);
  }
}

const subGeo = shared(new THREE.BoxGeometry(1.2, 0.58, 0.8));
const subGrilleGeo = shared(new THREE.PlaneGeometry(1.14, 0.52));

/** Сабвуфер. */
export function buildSub() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(subGeo, M.speaker);
  box.position.y = 0.29;
  g.add(box);
  const grille = new THREE.Mesh(subGrilleGeo, M.grille);
  grille.position.set(0, 0.29, 0.402);
  g.add(grille);
  return g;
}

export const SUB_H = 0.58;

/** Опорная площадка для расстановки: прямоугольник w × d (локальные координаты объекта) на высоте h. */
const sup = (x, z, w, d, h) => ({ x, z, w, d, h });

function subStack(n) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const sub = buildSub();
    sub.position.y = i * 0.58;
    g.add(sub);
  }
  return g;
}

/** Фронт-фил: небольшой монитор, наклонён в первые ряды. */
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

/** Точечная акустика для стека: 2-полосный ящик с рупором. */
function buildPointSource() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.55), M.speaker);
  box.position.y = 0.475;
  g.add(box);
  const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.58), M.grille);
  grille.position.set(0, 0.34, 0.277);
  g.add(grille);
  const horn = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.02), M.black);
  horn.position.set(0, 0.78, 0.277);
  g.add(horn);
  return g;
}

/** Компактный массив для граунд-стека: элементы 0,65 от полноразмерных, с подъёмом кверху. */
function buildGroundArray(count) {
  const k = 0.65;
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.45), M.darkSteel);
  frame.position.y = 0.025;
  g.add(frame);
  const arr = new THREE.Group();
  arr.scale.setScalar(k);
  arr.position.set(0, 0.05, 0.18);
  g.add(arr);
  for (let i = 0; i < count; i++) {
    const el = new THREE.Group();
    el.position.y = (i + 1) * ELEM.front;
    el.rotation.x = -i * 0.9 * DEG;
    el.add(new THREE.Mesh(elementGeo, M.speaker));
    const grille = new THREE.Mesh(grilleGeo, M.grille);
    grille.position.set(0, -ELEM.front / 2, 0.003);
    el.add(grille);
    arr.add(el);
  }
  return { group: g, height: 0.05 + count * ELEM.front * k, width: ELEM.width * k };
}

/** Колонна: узкий корпус с вертикальным рядом динамиков на штанге. */
function buildColumn() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.45, 8), M.steel);
  pole.position.y = 0.225;
  g.add(pole);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.6, 0.15), M.speaker);
  body.position.y = 0.45 + 0.8;
  g.add(body);
  const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 1.56), M.grille);
  grille.position.set(0, 1.25, 0.076);
  g.add(grille);
  return g;
}

/** Точечная колонка на треноге. */
function buildTripod(height = 1.75) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, height, 8), M.darkSteel);
  pole.position.y = height / 2;
  g.add(pole);
  const legGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.85, 6);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const leg = new THREE.Mesh(legGeo, M.darkSteel);
    leg.position.set(Math.cos(a) * 0.3, 0.3, Math.sin(a) * 0.3);
    leg.lookAt(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6);
    leg.rotateX(Math.PI / 2);
    leg.rotation.order = 'YXZ';
    g.add(leg);
  }
  const box = new THREE.Group();
  box.position.y = height;
  box.rotation.x = 4 * DEG;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.66, 0.38), M.speaker);
  cab.position.y = 0.33;
  box.add(cab);
  const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.42), M.grille);
  grille.position.set(0, 0.24, 0.191);
  box.add(grille);
  const horn = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.02), M.black);
  horn.position.set(0, 0.54, 0.191);
  box.add(horn);
  g.add(box);
  return g;
}

/** Стек: сабы + две точечные колонки. Возвращает высоту верха. */
function stackUnit(n) {
  const unit = new THREE.Group();
  unit.add(subStack(n));
  const top1 = buildPointSource();
  top1.position.y = n * SUB_H;
  unit.add(top1);
  const top2 = buildPointSource();
  top2.position.set(0, n * SUB_H + 0.97, 0.03);
  top2.rotation.x = 5 * DEG;
  unit.add(top2);
  return { unit, top: n * SUB_H + 0.97 + 0.95 };
}

/** Пульт звукорежиссёра (FOH): подиум, стол с микшерами, навес. Смотрит на сцену (−Z). */
function buildFOH() {
  const g = new THREE.Group();
  g.name = 'foh';
  const plat = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 3), M.deck);
  plat.position.y = 0.15;
  g.add(plat);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.95), M.black);
  desk.position.set(0, 1.05, -0.55);
  g.add(desk);
  const legGeo = new THREE.BoxGeometry(0.06, 0.75, 0.06);
  for (const x of [-1.7, 1.7]) {
    for (const z of [-0.95, -0.15]) {
      const leg = new THREE.Mesh(legGeo, M.darkSteel);
      leg.position.set(x, 0.67, z);
      g.add(leg);
    }
  }
  // Звуковой микшер
  const desk1 = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.75), M.plastic);
  desk1.position.set(0.7, 1.15, -0.55);
  desk1.rotation.x = 0.12;
  g.add(desk1);
  const meterMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.6, 0.6) });
  const meterGeo = new THREE.BoxGeometry(0.02, 0.005, 0.18);
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(meterGeo, meterMat);
    m.position.set(0.7 - 0.78 + i * 0.068, 1.22, -0.5);
    m.rotation.x = 0.12;
    g.add(m);
  }
  // Световой пульт с экранами
  const desk2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.6), M.plastic);
  desk2.position.set(-1.0, 1.15, -0.5);
  g.add(desk2);
  const screenMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.55, 1.4) });
  for (const x of [-1.3, -0.7]) {
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), screenMat);
    scr.position.set(x, 1.48, -0.82);
    scr.rotation.x = -0.2;
    scr.rotation.y = Math.PI;
    g.add(scr);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.03), M.black);
    back.position.set(x, 1.48, -0.8);
    back.rotation.x = 0.2;
    g.add(back);
  }
  // Навес
  const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 2.45, 8);
  for (const x of [-2.05, 2.05]) {
    for (const z of [-1.45, 1.45]) {
      const pole = new THREE.Mesh(poleGeo, M.steel);
      pole.position.set(x, 1.52, z);
      g.add(pole);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 3.2), M.black);
  roof.position.y = 2.77;
  g.add(roof);
  return g;
}

/**
 * Вся звуковая система по параметрам (s — эффективные значения из computeDims).
 * Перемещаемые части возвращаются как items, неподвижные (подвес на ферме) — в group.
 */
export function buildPA(s, d) {
  const group = new THREE.Group();
  group.name = 'pa';
  const items = [];
  const stats = { elements: 0, compact: 0, columns: 0, tops: 0, subs: 0, fills: 0, sidefills: 0, foh: false };
  if (!s) return { group, items, stats };
  const S = d.stage;
  const speaker = (it) => items.push({ cat: 'Звук', speaker: true, ...it });

  for (const side of [-1, 1]) {
    const tag = side < 0 ? 'l' : 'r';
    const name = side < 0 ? 'левый' : 'правый';
    if (s.system === 'line' && s.hungOnWings) {
      // Подвес на крыльях фермы
      const la = buildLineArray({ count: s.boxes });
      la.position.set(side * s.paX, s.hangTop, s.paZ);
      la.rotation.y = -side * 6 * DEG;
      group.add(la);
      hangHardware(group, side * s.paX, s.hangTop, s.paZ);
      stats.elements += s.boxes;
      if (s.subs > 0) {
        speaker({ id: `subs-${tag}`, label: `Сабы ${name}`, object: subStack(s.subs), surface: 'ground', home: [side * s.paX, s.paZ + 0.25], homeRot: 0, supports: [sup(0, 0, 1.2, 0.8, s.subs * SUB_H)] });
        stats.subs += s.subs;
      }
    } else if (s.system === 'line') {
      // PA-тауэр: башня с консолью, массив висит впереди, сабы под ним
      const unit = new THREE.Group();
      const tower = buildTowerWithBoom(s.towerH, 1.3);
      unit.add(tower.group);
      const la = buildLineArray({ count: s.boxes });
      la.position.set(0, s.hangTop, 1.1);
      unit.add(la);
      hangHardware(unit, 0, s.hangTop, 1.1);
      const supports = [];
      if (s.subs > 0) {
        const stack = subStack(s.subs);
        stack.position.z = 1.55;
        unit.add(stack);
        supports.push(sup(0, 1.55, 1.2, 0.8, s.subs * SUB_H));
      }
      speaker({ id: `pa-${tag}`, label: `PA-тауэр ${name}`, object: unit, surface: 'ground', home: [side * s.paX, S.front - 0.6], homeRot: -side * 6, supports });
      stats.elements += s.boxes;
      stats.subs += s.subs;
    } else if (s.system === 'stack') {
      const n = Math.max(1, s.subs);
      const { unit, top } = stackUnit(n);
      speaker({ id: `pa-${tag}`, label: `Стек ${name}`, object: unit, surface: 'ground', home: [side * s.paX, S.front + 0.4], homeRot: -side * 6, supports: [sup(0, 0, 1.2, 0.8, n * SUB_H), sup(0, 0.03, 0.62, 0.55, top)] });
      stats.tops += 2;
      stats.subs += n;
    } else if (s.system === 'ground') {
      const n = Math.max(1, s.subs);
      const unit = new THREE.Group();
      unit.add(subStack(n));
      const arr = buildGroundArray(s.boxes);
      arr.group.position.y = n * SUB_H;
      unit.add(arr.group);
      speaker({ id: `pa-${tag}`, label: `Граунд-стек ${name}`, object: unit, surface: 'ground', home: [side * s.paX, S.front + 0.4], homeRot: -side * 6, supports: [sup(0, 0, 1.2, 0.8, n * SUB_H), sup(0, 0, arr.width, 0.4, n * SUB_H + arr.height)] });
      stats.compact += s.boxes;
      stats.subs += n;
    } else if (s.system === 'column') {
      const n = Math.max(1, s.subs);
      const unit = new THREE.Group();
      unit.add(subStack(n));
      const col = buildColumn();
      col.position.y = n * SUB_H;
      unit.add(col);
      const top = n * SUB_H;
      speaker({ id: `pa-${tag}`, label: `Колонна ${name}`, object: unit, surface: 'ground', home: [side * s.paX, S.front + 0.4], homeRot: -side * 6, supports: [sup(-0.39, 0, 0.42, 0.8, top), sup(0.39, 0, 0.42, 0.8, top)] });
      stats.columns += 1;
      stats.subs += n;
    } else if (s.system === 'tripod') {
      const unit = new THREE.Group();
      unit.add(buildTripod());
      const supports = [];
      if (s.subs > 0) {
        const sx = -side * 1.05; // сабы — ближе к центру
        const stack = subStack(s.subs);
        stack.position.x = sx;
        unit.add(stack);
        supports.push(sup(sx, 0, 1.2, 0.8, s.subs * SUB_H));
      }
      speaker({ id: `pa-${tag}`, label: `Колонка на стойке ${name[0] === 'л' ? 'левая' : 'правая'}`, object: unit, surface: 'ground', home: [side * s.paX, S.front + 0.5], homeRot: -side * 10, supports });
      stats.tops += 1;
      stats.subs += s.subs;
    }
  }

  // Линия сабов перед сценой + фронт-филы на ней
  if (s.frontSubs > 0) {
    const row = new THREE.Group();
    const n = s.frontSubs;
    const supports = [sup(0, 0, n * 1.25 - 0.05, 0.8, SUB_H)];
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 1.25;
      const sub = buildSub();
      sub.position.x = x;
      row.add(sub);
      if (s.fills && n >= 2 && (i === 1 || i === n - 2 || n <= 3)) {
        const ff = buildFrontFill();
        ff.position.set(x, SUB_H, 0.05);
        row.add(ff);
        supports.push(sup(x, 0.05, 0.4, 0.3, SUB_H + 0.26));
        stats.fills++;
      }
    }
    speaker({ id: 'subs-front', label: 'Линия сабов', object: row, surface: 'ground', home: [0, S.front + 0.75], homeRot: 0, supports });
    stats.subs += n;
  } else if (s.fills) {
    for (const side of [-1, 1]) {
      const ff = buildFrontFill();
      const wrap = new THREE.Group();
      wrap.add(ff);
      speaker({ id: `fill-${side < 0 ? 'l' : 'r'}`, label: `Фронт-фил ${side < 0 ? 'левый' : 'правый'}`, object: wrap, surface: 'stage', home: [side * S.W * 0.22, S.front - 0.35], homeRot: 0, supports: [sup(0, 0, 0.4, 0.3, 0.26)] });
      stats.fills++;
    }
  }

  // Сайдфилы: стеки по краям сцены, смотрят в центр
  if (s.sidefills) {
    for (const side of [-1, 1]) {
      const { unit, top } = stackUnit(1);
      speaker({ id: `sf-${side < 0 ? 'l' : 'r'}`, label: `Сайдфил ${side < 0 ? 'левый' : 'правый'}`, object: unit, surface: 'stage', home: [side * (S.hw - 0.8), Math.max(S.back + 1.5, S.front - 3)], homeRot: -side * 90, supports: [sup(0, 0, 1.2, 0.8, SUB_H), sup(0, 0.03, 0.62, 0.55, top)] });
      stats.sidefills++;
      stats.tops += 2;
      stats.subs += 1;
    }
  }

  if (s.foh) {
    items.push({ id: 'foh', label: 'Пульт FOH', cat: 'Звук', object: buildFOH(), surface: 'ground', home: [0, d.foh.z], homeRot: 0, supports: [sup(0, 0.9, 4.2, 1.2, 0.3)] });
    stats.foh = true;
  }

  return { group, items, stats };
}
