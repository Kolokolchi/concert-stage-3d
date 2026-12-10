import * as THREE from 'three';
import { M } from './materials.js';
import { clamp } from './util.js';

const DEG = Math.PI / 180;

// ---------- Мелкие помощники ----------

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

/** Труба между двумя точками. */
function rod(a, b, r = 0.012, mat = M.chrome) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.addVectors(a, b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/** Тренога: три ноги от точки на высоте h до пола. */
function tripod(group, x, z, h = 0.45, spread = 0.28, mat = M.chrome) {
  const top = new THREE.Vector3(x, h, z);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    group.add(rod(top, new THREE.Vector3(x + Math.cos(a) * spread, 0.01, z + Math.sin(a) * spread), 0.009, mat));
  }
}

/** Барабан: обечайка, два пластика, обода. Ось — локальная Y. */
function drum(r, depth, { front = M.drumHead } = {}) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, depth, 40, 1, true), M.shell));
  const headGeo = new THREE.CircleGeometry(r * 0.985, 40);
  const top = new THREE.Mesh(headGeo, M.drumHead);
  top.rotation.x = -Math.PI / 2;
  top.position.y = depth / 2;
  g.add(top);
  const bottom = new THREE.Mesh(headGeo, front);
  bottom.rotation.x = Math.PI / 2;
  bottom.position.y = -depth / 2;
  g.add(bottom);
  const hoopGeo = new THREE.TorusGeometry(r, Math.max(0.008, r * 0.05), 6, 40);
  for (const s of [-1, 1]) {
    const hoop = new THREE.Mesh(hoopGeo, M.chrome);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = (s * depth) / 2;
    g.add(hoop);
  }
  // крепления (лаги)
  const lugGeo = new THREE.BoxGeometry(0.018, depth * 0.35, 0.025);
  const lugs = Math.max(6, Math.round(r * 40));
  for (let i = 0; i < lugs; i++) {
    const a = (i / lugs) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, M.chrome);
    lug.position.set(Math.cos(a) * (r + 0.01), 0, Math.sin(a) * (r + 0.01));
    lug.rotation.y = -a;
    g.add(lug);
  }
  return g;
}

/** Тарелка: лёгкий купол (LatheGeometry). */
function cymbal(r) {
  const pts = [
    new THREE.Vector2(0.0, 0.022),
    new THREE.Vector2(r * 0.12, 0.02),
    new THREE.Vector2(r * 0.2, 0.012),
    new THREE.Vector2(r * 0.6, 0.005),
    new THREE.Vector2(r, 0.0),
  ];
  return new THREE.Mesh(new THREE.LatheGeometry(pts, 40), M.brass);
}

// ---------- Ударная установка ----------

function buildDrumKit() {
  const kit = new THREE.Group();
  kit.name = 'drums';

  // Бочка: ось вдоль Z, передний пластик с логотипом смотрит в зал
  const kick = drum(0.28, 0.46, { front: M.kickFront });
  kick.rotation.x = -Math.PI / 2; // локальная −Y (передний пластик) → +Z (в зал)
  kick.position.set(0, 0.29, 0.32);
  kit.add(kick);
  for (const s of [-1, 1]) {
    kit.add(rod(new THREE.Vector3(s * 0.22, 0.12, 0.45), new THREE.Vector3(s * 0.33, 0.0, 0.58), 0.01));
  }
  // педаль
  kit.add(mesh(new THREE.BoxGeometry(0.1, 0.03, 0.28), M.darkSteel, 0, 0.02, -0.02));

  // Альты на бочке
  const tom1 = drum(0.15, 0.2);
  tom1.position.set(0.17, 0.8, 0.26);
  tom1.rotation.set(-0.42, 0, -0.12);
  kit.add(tom1);
  const tom2 = drum(0.17, 0.22);
  tom2.position.set(-0.2, 0.81, 0.25);
  tom2.rotation.set(-0.42, 0, 0.12);
  kit.add(tom2);
  kit.add(rod(new THREE.Vector3(0, 0.57, 0.32), new THREE.Vector3(0, 0.72, 0.28), 0.014));

  // Напольный том
  const floorTom = drum(0.22, 0.4);
  floorTom.position.set(-0.58, 0.48, -0.02);
  kit.add(floorTom);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    kit.add(rod(
      new THREE.Vector3(-0.58 + Math.cos(a) * 0.24, 0.45, -0.02 + Math.sin(a) * 0.24),
      new THREE.Vector3(-0.58 + Math.cos(a) * 0.3, 0.0, -0.02 + Math.sin(a) * 0.3),
      0.008,
    ));
  }

  // Малый барабан на стойке
  const snare = drum(0.18, 0.14);
  snare.position.set(0.34, 0.63, -0.02);
  snare.rotation.set(-0.12, 0, -0.08);
  kit.add(snare);
  kit.add(rod(new THREE.Vector3(0.34, 0.55, -0.02), new THREE.Vector3(0.34, 0.4, -0.02), 0.012));
  tripod(kit, 0.34, -0.02, 0.4, 0.22);

  // Хай-хэт
  const hhY = 0.92;
  const hhBottom = cymbal(0.18);
  hhBottom.rotation.x = Math.PI;
  hhBottom.position.set(0.66, hhY, 0.08);
  kit.add(hhBottom);
  const hhTop = cymbal(0.18);
  hhTop.position.set(0.66, hhY + 0.03, 0.08);
  kit.add(hhTop);
  kit.add(rod(new THREE.Vector3(0.66, hhY + 0.06, 0.08), new THREE.Vector3(0.66, 0.45, 0.08), 0.01));
  tripod(kit, 0.66, 0.08, 0.45, 0.26);

  // Крэш, райд, второй крэш — на «журавлях»
  const cymbals = [
    { r: 0.23, p: [0.52, 1.36, 0.45], tilt: [-0.35, 0, 0.25], base: [0.82, 0.55] },
    { r: 0.28, p: [-0.68, 1.12, 0.38], tilt: [-0.22, 0, -0.3], base: [-0.95, 0.5] },
    { r: 0.21, p: [-0.28, 1.48, 0.58], tilt: [-0.42, 0, -0.12], base: [-0.5, 0.85] },
  ];
  for (const c of cymbals) {
    const cy = cymbal(c.r);
    cy.position.set(...c.p);
    cy.rotation.set(...c.tilt);
    kit.add(cy);
    const [bx, bz] = c.base;
    const joint = new THREE.Vector3(bx, c.p[1] - 0.25, bz);
    kit.add(rod(new THREE.Vector3(bx, 0.45, bz), joint, 0.011));
    kit.add(rod(joint, new THREE.Vector3(c.p[0], c.p[1] - 0.03, c.p[2]), 0.009));
    tripod(kit, bx, bz, 0.45, 0.3);
  }

  // Стул барабанщика
  kit.add(mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.09, 24), M.black, 0, 0.58, -0.5));
  kit.add(rod(new THREE.Vector3(0, 0.54, -0.5), new THREE.Vector3(0, 0.36, -0.5), 0.02));
  tripod(kit, 0, -0.5, 0.36, 0.26);

  return kit;
}

// ---------- Комбики и кабинеты ----------

function cabinet(w, h, d, { logo = true } = {}) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(w, h, d), M.tolex, 0, h / 2, 0));
  const grille = mesh(new THREE.PlaneGeometry(w - 0.07, h - 0.08), M.weave, 0, h / 2, d / 2 + 0.002);
  g.add(grille);
  // кант
  const pipeGeo = new THREE.BoxGeometry(w - 0.04, 0.012, 0.006);
  for (const y of [0.035, h - 0.035]) g.add(mesh(pipeGeo, M.gold, 0, y, d / 2 + 0.004));
  if (logo) g.add(mesh(new THREE.BoxGeometry(w * 0.3, 0.05, 0.008), M.gold, w * 0.22, h - 0.09, d / 2 + 0.006));
  // уголки
  const cornerGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
  for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) {
    g.add(mesh(cornerGeo, M.chrome, sx * (w / 2 - 0.02), sy ? h - 0.02 : 0.02, sz * (d / 2 - 0.02)));
  }
  return g;
}

function ampHead(w = 0.76, h = 0.27, d = 0.28) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(w, h, d), M.tolex, 0, h / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(w - 0.06, h * 0.42, 0.01), M.gold, 0, h * 0.36, d / 2 + 0.005));
  const knobGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.02, 12);
  for (let i = 0; i < 9; i++) {
    const k = mesh(knobGeo, M.knob, -w / 2 + 0.1 + i * 0.065, h * 0.36, d / 2 + 0.018);
    k.rotation.x = Math.PI / 2;
    g.add(k);
  }
  g.add(mesh(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2a10 }), w / 2 - 0.05, h * 0.36, d / 2 + 0.012));
  g.add(mesh(new THREE.PlaneGeometry(w - 0.06, h * 0.36), M.weave, 0, h * 0.78, d / 2 + 0.002));
  return g;
}

function guitarStack(cabs = 2) {
  const g = new THREE.Group();
  for (let i = 0; i < cabs; i++) {
    const c = cabinet(0.76, 0.76, 0.36, { logo: i === cabs - 1 });
    c.position.y = i * 0.76;
    g.add(c);
  }
  const head = ampHead();
  head.position.set(0, cabs * 0.76, 0.02);
  g.add(head);
  return g;
}

function bassRig() {
  const g = new THREE.Group();
  const cab = cabinet(0.62, 1.32, 0.46);
  g.add(cab);
  const head = ampHead(0.5, 0.16, 0.32);
  head.position.y = 1.32;
  g.add(head);
  return g;
}

// ---------- Гитара на стойке ----------

function guitarShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.24);
  s.bezierCurveTo(0.2, -0.24, 0.2, -0.04, 0.12, 0.0);
  s.bezierCurveTo(0.1, 0.05, 0.17, 0.12, 0.13, 0.2);
  s.bezierCurveTo(0.1, 0.24, 0.07, 0.2, 0.05, 0.14);
  s.lineTo(-0.05, 0.14);
  s.bezierCurveTo(-0.08, 0.2, -0.13, 0.17, -0.14, 0.1);
  s.bezierCurveTo(-0.17, 0.03, -0.1, 0.0, -0.12, -0.02);
  s.bezierCurveTo(-0.2, -0.06, -0.2, -0.24, 0, -0.24);
  return s;
}

function guitar(color) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 });
  const bodyGeo = new THREE.ExtrudeGeometry(guitarShape(), {
    depth: 0.04, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 16,
  });
  bodyGeo.translate(0, 0, -0.02);
  g.add(new THREE.Mesh(bodyGeo, bodyMat));
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.5, 0.025), new THREE.MeshStandardMaterial({ color: 0x5a3a1c, roughness: 0.6 }), 0, 0.38, 0.0));
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.17, 0.02), M.black, 0.01, 0.7, 0.0));
  // звукосниматели и подставка
  for (const y of [-0.06, 0.04]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.025, 0.01), M.chrome, 0, y, 0.031));
  g.add(mesh(new THREE.BoxGeometry(0.07, 0.015, 0.012), M.chrome, 0, -0.14, 0.031));
  return g;
}

function guitarOnStand(color) {
  const g = new THREE.Group();
  const gt = guitar(color);
  gt.position.set(0, 0.32, 0.03);
  gt.rotation.x = -16 * DEG;
  g.add(gt);
  // A-образная стойка
  g.add(rod(new THREE.Vector3(-0.14, 0.02, 0.12), new THREE.Vector3(0, 0.55, -0.1), 0.01, M.black));
  g.add(rod(new THREE.Vector3(0.14, 0.02, 0.12), new THREE.Vector3(0, 0.55, -0.1), 0.01, M.black));
  g.add(rod(new THREE.Vector3(0, 0.02, -0.25), new THREE.Vector3(0, 0.55, -0.1), 0.01, M.black));
  g.add(rod(new THREE.Vector3(-0.14, 0.1, 0.12), new THREE.Vector3(0.14, 0.1, 0.12), 0.01, M.black));
  return g;
}

// ---------- Клавиши ----------

function keyboardRig() {
  const g = new THREE.Group();
  // X-стойка
  for (const s of [-1, 1]) {
    for (const dz of [-0.12, 0.12]) {
      g.add(rod(new THREE.Vector3(s * 0.45, 0.02, dz), new THREE.Vector3(-s * 0.3, 0.88, dz * 0.5), 0.014, M.black));
    }
  }
  g.add(mesh(new THREE.BoxGeometry(1.32, 0.1, 0.38), M.plastic, 0, 0.95, 0));
  // клавишник стоит со стороны −Z, лицом в зал: белые клавиши ближе к нему
  const keys = mesh(new THREE.PlaneGeometry(1.2, 0.17), M.keys, 0, 1.002, -0.07);
  keys.rotation.set(-Math.PI / 2, 0, Math.PI);
  g.add(keys);
  const panel = mesh(new THREE.PlaneGeometry(1.2, 0.12), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.3 }), 0, 1.002, 0.1);
  panel.rotation.x = -Math.PI / 2;
  g.add(panel);
  g.add(mesh(new THREE.BoxGeometry(0.16, 0.012, 0.03), new THREE.MeshBasicMaterial({ color: 0x31d0ff }), -0.4, 1.006, 0.1));
  return g;
}

// ---------- Микрофонные стойки ----------

function micStand(height = 1.5, boom = 0.45) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.025, 24), M.black, 0, 0.012, 0));
  g.add(rod(new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0, height - 0.2, 0), 0.011, M.black));
  const end = new THREE.Vector3(0, height, boom);
  g.add(rod(new THREE.Vector3(0, height - 0.25, -boom * 0.3), end, 0.009, M.black));
  const mic = new THREE.Group();
  mic.add(mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.16, 12), M.black, 0, -0.08, 0));
  mic.add(mesh(new THREE.SphereGeometry(0.03, 14, 10), M.steel, 0, 0.0, 0));
  mic.position.copy(end);
  mic.rotation.x = 80 * DEG; // капсюль — вдоль штанги к исполнителю
  g.add(mic);
  return g;
}

// ---------- Мониторы (wedge) ----------

function wedge() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0, 0.36);
  s.lineTo(-0.14, 0.38);
  s.lineTo(-0.52, 0.12);
  s.lineTo(-0.52, 0);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.62, bevelEnabled: false });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.31, 0, 0);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, M.speaker));
  // решётка на наклонной грани (смотрит вверх и на исполнителя, −Z)
  const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.43), M.grilleWedge);
  const a = new THREE.Vector2(-0.14, 0.38);
  const b = new THREE.Vector2(-0.52, 0.12);
  grille.position.set(0, (a.y + b.y) / 2 + 0.004, (a.x + b.x) / 2 - 0.003);
  grille.rotation.x = -(Math.PI / 2 + Math.atan2(a.y - b.y, a.x - b.x));
  g.add(grille);
  return g;
}

/** Монитор — тоже колонка: на верхнюю площадку можно поставить прибор (он поедет вместе с монитором). */
const WEDGE = { speaker: true, supports: [{ x: 0, z: -0.1, w: 0.62, d: 0.2, h: 0.37 }] };

// ---------- Подиумы, DJ, трибуна ----------

function riser(w, d, h) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(w, h, d), M.carpet, 0, h / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(w + 0.02, h - 0.04, d + 0.02), M.skirt, 0, h / 2 - 0.02, 0));
  return g;
}

/** Диджейский стол: два плеера, микшер, ноутбук, мониторы. Диджей стоит со стороны −Z, лицом в зал. */
function djBooth(accentMat) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(2.4, 1.0, 0.06), M.black, 0, 0.5, 0.42));
  const strip = mesh(new THREE.BoxGeometry(2.3, 0.05, 0.01), accentMat, 0, 0.82, 0.455);
  g.add(strip);
  g.add(mesh(new THREE.BoxGeometry(2.4, 0.06, 0.9), M.black, 0, 1.0, 0));
  for (const x of [-1.2, 1.2]) g.add(mesh(new THREE.BoxGeometry(0.06, 1.0, 0.9), M.black, x, 0.5, 0));
  const platterGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.012, 28);
  const displayMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.7, 1.6) });
  for (const x of [-0.6, 0.6]) {
    g.add(mesh(new THREE.BoxGeometry(0.32, 0.1, 0.42), M.plastic, x, 1.08, -0.05));
    g.add(mesh(platterGeo, M.chrome, x, 1.137, -0.08));
    const disp = mesh(new THREE.PlaneGeometry(0.12, 0.06), displayMat, x, 1.132, 0.1);
    disp.rotation.x = -Math.PI / 2;
    g.add(disp);
  }
  g.add(mesh(new THREE.BoxGeometry(0.34, 0.1, 0.42), M.plastic, 0, 1.08, -0.05));
  const knobGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.add(mesh(knobGeo, M.knob, -0.11 + i * 0.075, 1.14, -0.2 + j * 0.07));
  // ноутбук на подставке экраном к диджею
  g.add(mesh(new THREE.BoxGeometry(0.34, 0.02, 0.24), M.steel, 0, 1.22, 0.28));
  g.add(rod(new THREE.Vector3(0, 1.03, 0.28), new THREE.Vector3(0, 1.21, 0.28), 0.02, M.steel));
  const screen = mesh(new THREE.PlaneGeometry(0.32, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.75, 1.3) }), 0, 1.34, 0.4);
  screen.rotation.set(-0.25, Math.PI, 0);
  g.add(screen);
  // мониторы диджея на стойках, развёрнуты к нему
  for (const s of [-1, 1]) {
    const mon = new THREE.Group();
    mon.add(mesh(new THREE.BoxGeometry(0.3, 0.45, 0.32), M.speaker, 0, 0.225, 0));
    mon.add(mesh(new THREE.PlaneGeometry(0.26, 0.4), M.grille, 0, 0.225, 0.162));
    mon.position.set(s * 1.55, 1.0, -0.1);
    mon.rotation.y = Math.PI + s * 0.5;
    g.add(mon);
    g.add(rod(new THREE.Vector3(s * 1.55, 0.02, -0.1), new THREE.Vector3(s * 1.55, 1.0, -0.1), 0.02, M.black));
    tripod(g, s * 1.55, -0.1, 0.35, 0.3, M.black);
  }
  return g;
}

function stool() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 20), M.black, 0, 0.74, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(rod(new THREE.Vector3(Math.cos(a) * 0.1, 0.72, Math.sin(a) * 0.1), new THREE.Vector3(Math.cos(a) * 0.24, 0.01, Math.sin(a) * 0.24), 0.012, M.darkSteel));
  }
  const ring = mesh(new THREE.TorusGeometry(0.2, 0.01, 6, 20), M.darkSteel, 0, 0.3, 0);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  return g;
}

function lectern(accentMat) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.22, 0);
  shape.lineTo(0.22, 0);
  shape.lineTo(0.26, 1.08);
  shape.lineTo(-0.26, 1.16);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.66, bevelEnabled: false });
  geo.rotateY(Math.PI / 2);
  geo.translate(-0.33, 0, 0);
  // профиль по Z: передняя стенка (в зал, +Z) ниже, наклонный пюпитр к выступающему
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x1f2026, roughness: 0.4, metalness: 0.3 }));
  g.add(body);
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.12, 0.01), accentMat, 0, 0.75, 0.265));
  const neck = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.12, 0.1),
    new THREE.Vector3(0, 1.3, 0.05),
    new THREE.Vector3(0, 1.38, -0.12),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(neck, 12, 0.006, 6), M.black));
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.07, 10), M.black, 0, 1.38, -0.15));
  return g;
}

function lounge() {
  const g = new THREE.Group();
  const fabric = new THREE.MeshStandardMaterial({ color: 0x2a2e3e, roughness: 0.95 });
  const chair = () => {
    const c = new THREE.Group();
    c.add(mesh(new THREE.BoxGeometry(0.8, 0.42, 0.75), fabric, 0, 0.21, 0));
    c.add(mesh(new THREE.BoxGeometry(0.8, 0.55, 0.15), fabric, 0, 0.62, -0.3));
    for (const x of [-0.34, 0.34]) c.add(mesh(new THREE.BoxGeometry(0.12, 0.22, 0.75), fabric, x, 0.53, 0));
    return c;
  };
  const a = chair();
  a.position.set(-0.8, 0, 0);
  a.rotation.y = 0.45;
  const b = chair();
  b.position.set(0.8, 0, 0);
  b.rotation.y = -0.45;
  g.add(a, b);
  g.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 24), M.chrome, 0, 0.45, 0.3));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.12, 0.43, 12), M.chrome, 0, 0.215, 0.3));
  return g;
}

// ---------- Сборка бэклайна по пресету ----------

/**
 * Пресет бэклайна → список перемещаемых предметов.
 * home — позиция по умолчанию (x, z) на сцене, homeRot — угол в градусах.
 */
export function buildBackline(type, S, riserOn) {
  const items = [];
  const accents = [];
  const accentMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  accents.push(accentMat);
  const { hw, front: f, back: b, D } = S;
  const add = (id, label, object, x, z, rot = 0, extra = {}) => items.push({ id, label, cat: 'Сцена', object, surface: 'stage', home: [x, z], homeRot: rot, ...extra });

  if (type === 'band' || type === 'dj') {
    const rw = type === 'dj' ? 3.0 : 3.2;
    const rd = D < 6 ? 2.0 : type === 'dj' ? 2.0 : 2.4;
    const rh = 0.4;
    const unit = new THREE.Group();
    if (riserOn) unit.add(riser(rw, rd, rh));
    const top = riserOn ? rh : 0;
    if (type === 'band') {
      const kit = buildDrumKit();
      kit.position.set(0, top, 0.1);
      unit.add(kit);
    } else {
      const booth = djBooth(accentMat);
      booth.position.set(0, top, 0.25);
      unit.add(booth);
    }
    const rz = b + clamp(D * 0.12, 0.6, 1.4) + rd / 2;
    add(type === 'band' ? 'drums' : 'dj', type === 'band' ? 'Барабаны' : 'DJ-стол', unit, 0, rz, 0, riserOn ? { riser: { w: rw, d: rd, h: rh } } : {});
  }

  if (type === 'band') {
    const ax = clamp(hw * 0.52, 1.6, 4.5);
    const az = b + clamp(D * 0.16, 0.7, 1.9);
    add('amp-l', 'Гитарный стек левый', guitarStack(2), -ax, az, 8);
    add('amp-r', 'Гитарный стек правый', guitarStack(2), ax, az, -8);
    add('bass', 'Басовый кабинет', bassRig(), clamp(hw * 0.78, 2.2, 6.5), b + clamp(D * 0.175, 0.8, 2.1), -14);
    const kx = -clamp(hw * 0.72, 2.0, 6.5);
    const kz = clamp(b + D * 0.45, b + 1.5, f - 1.6);
    add('keys', 'Клавиши', keyboardRig(), kx, kz, 28);
    const gx = clamp(hw * 0.38, 1.2, 3.5);
    const gz = b + clamp(D * 0.225, 0.9, 2.7);
    add('gtr-l', 'Гитара на стойке', guitarOnStand(0xb3261e), -gx, gz, 12);
    add('gtr-r', 'Гитара на стойке', guitarOnStand(0xe8dfc8), gx, gz, -12);
    const mz = f - clamp(D * 0.19, 0.9, 2.25);
    const bx = clamp(hw * 0.52, 1.4, 4);
    const bz = f - clamp(D * 0.26, 1.2, 3.1);
    add('mic-1', 'Микрофон солиста', micStand(), 0, mz, 180);
    add('mic-2', 'Микрофон левый', micStand(), -bx, bz, 190);
    add('mic-3', 'Микрофон правый', micStand(), bx, bz, 170);
    add('mic-4', 'Микрофон клавишника', micStand(), kx + 0.5, kz + 0.75, 208);
    const wz = f - clamp(D * 0.1, 0.6, 1.15);
    const wz2 = f - clamp(D * 0.15, 0.8, 1.8);
    add('wedge-1', 'Монитор', wedge(), -0.45, wz, 6, WEDGE);
    add('wedge-2', 'Монитор', wedge(), 0.45, wz, -6, WEDGE);
    add('wedge-3', 'Монитор', wedge(), -bx, wz2, 12, WEDGE);
    add('wedge-4', 'Монитор', wedge(), bx, wz2, -12, WEDGE);
    add('wedge-5', 'Монитор', wedge(), kx + 0.3, Math.min(kz + 1.9, f - 0.5), 30, WEDGE);
  } else if (type === 'dj') {
    add('mic-1', 'Микрофон MC', micStand(), clamp(hw * 0.45, 1.6, 4), f - clamp(D * 0.2, 0.9, 2), 175);
  } else if (type === 'acoustic') {
    const kx = -clamp(hw * 0.45, 1.6, 3.6);
    add('keys', 'Клавиши', keyboardRig(), kx, b + D * 0.42, 20);
    const pz = f - clamp(D * 0.32, 1.4, 3.2);
    const sp = clamp(hw * 0.28, 1.1, 1.8);
    [-sp, 0, sp].forEach((x, i) => {
      const unit = new THREE.Group();
      unit.add(stool());
      const m = micStand(1.2, 0.35);
      m.position.z = 0.55;
      m.rotation.y = Math.PI;
      unit.add(m);
      add(`seat-${i + 1}`, 'Стул и микрофон', unit, x, pz, 0);
    });
    add('gtr-l', 'Гитара на стойке', guitarOnStand(0x8a5a2b), -sp - 0.9, pz - 0.6, 15);
    add('gtr-r', 'Гитара на стойке', guitarOnStand(0x5a3418), sp + 0.9, pz - 0.6, -15);
    const wz = Math.min(pz + 1.4, f - 0.5);
    [-sp, 0, sp].forEach((x, i) => add(`wedge-${i + 1}`, 'Монитор', wedge(), x, wz, 0, WEDGE));
  } else if (type === 'talk') {
    add('lectern', 'Трибуна', lectern(accentMat), clamp(hw * 0.45, 1.4, 4), f - clamp(D * 0.28, 1.2, 2.6), -12);
    add('lounge', 'Кресла', lounge(), -clamp(hw * 0.35, 1.4, 3.5), b + D * 0.5, 8);
  }

  return { items, accents };
}
