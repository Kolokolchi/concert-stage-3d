import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, TEX, canvasTexture } from './materials.js';
import { mulberry32, clamp } from './util.js';
import { buildBarrier } from './stage.js';

// ---------- Кэш текстур и материалов площадок (создаются один раз, общие) ----------

const C = {};
function cached(key, make) {
  if (!C[key]) {
    C[key] = make();
    if (C[key].isMaterial) C[key].userData.shared = true;
  }
  return C[key];
}

function noiseFill(g, w, h, base, spread, count, seed, sizeX = 2, sizeY = 2) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const rnd = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const l = spread[0] + rnd() * (spread[1] - spread[0]);
    g.fillStyle = `hsl(${spread[2] + rnd() * spread[3]}, ${spread[4]}%, ${l}%)`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * sizeX, 1 + rnd() * sizeY);
  }
}

const tex = {
  grass: () => cached('t-grass', () => canvasTexture(256, 256, (g, w, h) => noiseFill(g, w, h, '#18210f', [10, 26, 80, 40, 32], 9000, 3, 1.2, 4), { repeat: [140, 140] })),
  paving: () => cached('t-paving', () => canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#121214';
    g.fillRect(0, 0, w, h);
    const rnd = mulberry32(5);
    const n = 4;
    const s = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const l = 17 + rnd() * 9;
        g.fillStyle = `hsl(220, 4%, ${l}%)`;
        const off = j % 2 ? s / 2 : 0;
        g.fillRect(((i * s + off) % w) + 2, j * s + 2, s - 4, s - 4);
        if (off) g.fillRect(-s / 2 + 2, j * s + 2, s - 4, s - 4);
      }
    }
  }, { repeat: [90, 110] })),
  concrete: () => cached('t-concrete', () => canvasTexture(256, 256, (g, w, h) => noiseFill(g, w, h, '#1b1c20', [9, 17, 220, 10, 6], 5000, 9, 3, 3), { repeat: [24, 30] })),
  carpet: () => cached('t-carpet', () => canvasTexture(128, 128, (g, w, h) => {
    noiseFill(g, w, h, '#151a2c', [8, 14, 225, 10, 35], 2500, 4, 1, 1);
    g.strokeStyle = 'rgba(190,160,90,0.18)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(w / 2, 8); g.lineTo(w - 8, h / 2); g.lineTo(w / 2, h - 8); g.lineTo(8, h / 2); g.closePath();
    g.stroke();
  }, { repeat: [16, 22] })),
  wall: () => cached('t-wall', () => canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = '#16161a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const grad = g.createLinearGradient(i * 64, 0, i * 64 + 64, 0);
      grad.addColorStop(0, '#0c0c0f');
      grad.addColorStop(0.5, '#1d1d22');
      grad.addColorStop(1, '#0c0c0f');
      g.fillStyle = grad;
      g.fillRect(i * 64 + 2, 0, 60, h);
    }
  }, { repeat: [8, 1] })),
  wallLight: () => cached('t-wall-light', () => canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#8d8b86';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#7b7974';
    for (let i = 0; i < 4; i++) g.fillRect(i * 64 + 1, 0, 2, h);
    g.fillRect(0, h * 0.4, w, 3);
  }, { repeat: [10, 2] })),
  curtain: () => cached('t-curtain', () => canvasTexture(64, 8, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#1a0204');
    grad.addColorStop(0.5, '#5a0a12');
    grad.addColorStop(1, '#1a0204');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  }, { repeat: [40, 1] })),
};

function stdMat(key, params) {
  return cached(key, () => new THREE.MeshStandardMaterial(params));
}

// ---------- Небо ----------

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const skyFragment = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  varying vec3 vDir;
  void main() {
    float y = vDir.y;
    float h = pow(1.0 - clamp(y, 0.0, 1.0), 5.0);
    vec3 c = mix(uTop, uHorizon, h);
    c += uGlow * pow(clamp(1.0 - abs(y), 0.0, 1.0), 24.0);
    if (y < 0.0) c = uHorizon * 0.5;
    gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
  }
`;

function buildSky({ top, horizon, glow, stars = 1600, moon = true, seed = 1 }) {
  const g = new THREE.Group();
  g.name = 'sky';
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(top) },
        uHorizon: { value: new THREE.Color(horizon) },
        uGlow: { value: new THREE.Color(glow) },
      },
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  dome.renderOrder = -10;
  dome.raycast = () => {};
  g.add(dome);

  if (stars) {
    const rnd = mulberry32(seed);
    const pos = [];
    const col = [];
    const c = new THREE.Color();
    for (let i = 0; i < stars; i++) {
      const u = rnd() * 2 - 1;
      const th = rnd() * Math.PI * 2;
      const y = 0.08 + Math.pow(rnd(), 0.7) * 0.92;
      const r = Math.sqrt(1 - y * y);
      pos.push(Math.cos(th) * r * 860, y * 860, Math.sin(th) * r * 860);
      const b = 0.25 + Math.pow(rnd(), 3) * 1.2 + (u > 0.995 ? 1 : 0);
      c.setHSL(0.58 + rnd() * 0.1, 0.3, 0.6).multiplyScalar(b);
      col.push(c.r, c.g, c.b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false,
    }));
    pts.renderOrder = -9;
    pts.raycast = () => {};
    g.add(pts);
  }

  if (moon) {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(13, 40),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.3, 2.0), fog: false }),
    );
    m.position.set(-0.45, 0.32, -0.83).normalize().multiplyScalar(820);
    m.lookAt(0, 0, 0);
    m.renderOrder = -8;
    g.add(m);
  }
  return g;
}

// ---------- Open Air ----------

function buildField(d) {
  const g = new THREE.Group();
  const grass = stdMat('m-grass', { map: tex.grass(), roughness: 1, color: 0xffffff });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), grass);
  ground.rotation.x = -Math.PI / 2;
  g.add(ground);

  g.add(buildSky({ top: 0x010207, horizon: 0x0c0f24, glow: 0x2a1a3a, stars: 1800, moon: true, seed: 2 }));

  // Лесополоса на горизонте — силуэты
  const rnd = mulberry32(21);
  const n = 340;
  const cone = new THREE.ConeGeometry(1, 1, 7);
  cone.translate(0, 0.5, 0);
  const trees = new THREE.InstancedMesh(cone, stdMat('m-trees', { color: 0x030504, roughness: 1 }), n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 170 + rnd() * 110;
    const h = 9 + rnd() * 14;
    p.set(Math.cos(a) * r, 0, Math.sin(a) * r + 20);
    s.set(2.4 + rnd() * 2.4, h, 2.4 + rnd() * 2.4);
    trees.setMatrixAt(i, m.compose(p, q, s));
  }
  trees.computeBoundingSphere();
  g.add(trees);

  return { group: g, overhead: [], fog: [0x05070d, 0.0062], background: 0x020308 };
}

// ---------- Городская площадь ----------

function facadeTextures() {
  return cached('t-facade', () => {
    const cells = 4;
    const draw = (lit) => (g, w, h) => {
      const rnd = mulberry32(lit ? 77 : 77);
      g.fillStyle = lit ? '#000' : '#1c1d21';
      g.fillRect(0, 0, w, h);
      const s = w / cells;
      for (let i = 0; i < cells; i++) {
        for (let j = 0; j < cells; j++) {
          const on = rnd() < 0.42;
          const warm = rnd() < 0.75;
          const x = i * s + s * 0.2;
          const y = j * s + s * 0.22;
          const ww = s * 0.6;
          const wh = s * 0.6;
          if (lit) {
            if (!on) continue;
            g.fillStyle = warm ? '#ffcc80' : '#bcd6ff';
            g.fillRect(x, y, ww, wh);
            g.fillStyle = 'rgba(0,0,0,0.35)';
            g.fillRect(x, y, ww * (0.2 + rnd() * 0.5), wh);
          } else {
            g.fillStyle = '#08090c';
            g.fillRect(x, y, ww, wh);
            g.fillStyle = '#2a2b30';
            g.fillRect(x - 2, y + wh, ww + 4, 3);
          }
        }
      }
    };
    return {
      map: canvasTexture(256, 256, draw(false), { repeat: [1, 1] }),
      lit: canvasTexture(256, 256, draw(true), { repeat: [1, 1] }),
    };
  });
}

/** BoxGeometry с UV в метрах: текстура фасада повторяется каждые cellW × cellH метров. */
function facadeBox(sx, sy, sz, cellW = 14, cellH = 12.8) {
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  const uv = geo.attributes.uv;
  const faceSize = [[sz, sy], [sz, sy], null, null, [sx, sy], [sx, sy]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      const fs = faceSize[f];
      if (!fs) uv.setXY(i, 0.01, 0.01);
      else uv.setXY(i, (uv.getX(i) * fs[0]) / cellW, (uv.getY(i) * fs[1]) / cellH);
    }
  }
  return geo;
}

function buildSquare(d) {
  const g = new THREE.Group();
  const { x0, x1, z0, z1 } = d.venue;
  const paving = stdMat('m-paving', { map: tex.paving(), roughness: 0.82, color: 0xffffff });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), paving);
  ground.rotation.x = -Math.PI / 2;
  g.add(ground);
  g.add(buildSky({ top: 0x020309, horizon: 0x1a1420, glow: 0x3a2010, stars: 500, moon: true, seed: 4 }));

  // Дома по периметру
  const ft = facadeTextures();
  const facade = stdMat('m-facade', {
    map: ft.map, emissiveMap: ft.lit, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.85, metalness: 0.05,
  });
  const rnd = mulberry32(31);
  const geos = [];
  const sides = [
    { along: 'x', from: x0 - 18, to: x1 + 18, at: z0 - 9 },
    { along: 'x', from: x0 - 18, to: x1 + 18, at: z1 + 9 },
    { along: 'z', from: z0 - 2, to: z1 + 2, at: x0 - 9 },
    { along: 'z', from: z0 - 2, to: z1 + 2, at: x1 + 9 },
  ];
  for (const sd of sides) {
    let pos = sd.from;
    while (pos < sd.to) {
      const w = 9 + rnd() * 9;
      const h = 12 + rnd() * 24;
      const depth = 16;
      const c = pos + w / 2;
      const geo = sd.along === 'x' ? facadeBox(w - 0.4, h, depth) : facadeBox(depth, h, w - 0.4);
      if (sd.along === 'x') geo.translate(c, h / 2, sd.at + Math.sign(sd.at - (z0 + z1) / 2) * depth * 0.5 - Math.sign(sd.at - (z0 + z1) / 2) * 1);
      else geo.translate(sd.at + Math.sign(sd.at) * depth * 0.5 - Math.sign(sd.at) * 1, h / 2, c);
      geos.push(geo);
      pos += w + rnd() * 1.2;
    }
  }
  const buildings = new THREE.Mesh(mergeGeometries(geos), facade);
  geos.forEach((geo) => geo.dispose());
  g.add(buildings);

  // Фонари
  const lampPos = [];
  for (let z = z0 + 8; z < z1 - 2; z += 14) lampPos.push([x0 + 1.5, z], [x1 - 1.5, z]);
  for (let x = x0 + 10; x < x1 - 8; x += 14) lampPos.push([x, z1 - 1.5]);
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.1, 6, 8);
  poleGeo.translate(0, 3, 0);
  const poles = new THREE.InstancedMesh(poleGeo, M.darkSteel, lampPos.length);
  const headGeo = new THREE.SphereGeometry(0.28, 12, 8);
  const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.1, 1.1) }), lampPos.length);
  const m = new THREE.Matrix4();
  const glowMat = new THREE.SpriteMaterial({
    map: TEX.flare, color: 0xffa050, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7,
  });
  lampPos.forEach(([x, z], i) => {
    poles.setMatrixAt(i, m.makeTranslation(x, 0, z));
    heads.setMatrixAt(i, m.makeTranslation(x, 6.1, z));
    const glow = new THREE.Sprite(glowMat);
    glow.position.set(x, 6.1, z);
    glow.scale.set(3.2, 3.2, 1);
    glow.raycast = () => {};
    g.add(glow);
  });
  poles.computeBoundingSphere();
  heads.computeBoundingSphere();
  g.add(poles, heads);

  return { group: g, overhead: [], fog: [0x07070a, 0.0075], background: 0x020309 };
}

// ---------- Арена ----------

/** Ряды трибун: три стороны вокруг партера. Общий расчёт для ступеней и сидящих зрителей. */
export function arenaStands(d) {
  const { x0, x1, z1 } = d.venue;
  const R = 16;
  const rise = 0.42;
  const depth = 0.82;
  const base = 1.3;
  const off0 = 0.6;
  const zStart = d.venue.z0 + 8;
  const rows = [];
  for (let r = 0; r < R; r++) {
    const off = off0 + r * depth;
    const top = base + r * rise;
    const zEnd = z1 + off + depth;
    for (const side of [-1, 1]) {
      const cx = side < 0 ? x0 - off - depth / 2 : x1 + off + depth / 2;
      rows.push({
        side: side < 0 ? 'L' : 'R', top, out: [side, 0],
        box: { cx, cz: (zStart + zEnd) / 2, lx: depth, lz: zEnd - zStart },
        a: [cx, zStart + 0.4], b: [cx, z1 + off],
      });
    }
    const cz = z1 + off + depth / 2;
    rows.push({
      side: 'F', top, out: [0, 1],
      box: { cx: (x0 + x1) / 2, cz, lx: x1 - x0 + 2 * (off + depth), lz: depth },
      a: [x0 - off, cz], b: [x1 + off, cz],
    });
  }
  return { rows, outer: off0 + R * depth, height: base + R * rise, zStart };
}

function buildArena(d) {
  const g = new THREE.Group();
  const { x0, x1, z0, z1, ceiling } = d.venue;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(x1 - x0 + 80, z1 - z0 + 80),
    stdMat('m-concrete', { map: tex.concrete(), roughness: 0.7, color: 0xffffff }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2 + 20);
  g.add(floor);

  // Трибуны: ступени + скамьи у задней кромки каждой ступени
  const st = arenaStands(d);
  const stepGeos = [];
  const seatGeos = [];
  for (const row of st.rows) {
    const b = row.box;
    const geo = new THREE.BoxGeometry(b.lx, row.top, b.lz);
    geo.translate(b.cx, row.top / 2, b.cz);
    stepGeos.push(geo);
    const along = row.side === 'F';
    const seat = new THREE.BoxGeometry(along ? b.lx : 0.3, 0.45, along ? 0.3 : b.lz);
    seat.translate(b.cx + row.out[0] * 0.2, row.top + 0.225, b.cz + row.out[1] * 0.2);
    seatGeos.push(seat);
  }
  const steps = new THREE.Mesh(mergeGeometries(stepGeos), stdMat('m-stands', { color: 0x15161b, roughness: 0.85 }));
  const seats = new THREE.Mesh(mergeGeometries(seatGeos), stdMat('m-seats', { color: 0x0d1838, roughness: 0.6 }));
  [...stepGeos, ...seatGeos].forEach((geo) => geo.dispose());
  g.add(steps, seats);

  // Светодиодная лента-«риббон» по фасаду трибун (цвет следует за светом)
  const ribbonMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const rb = [];
  const zr = (st.zStart + z1) / 2;
  const lr = z1 - st.zStart;
  for (const sx of [-1, 1]) {
    const geo = new THREE.BoxGeometry(0.02, 0.4, lr);
    geo.translate(sx < 0 ? x0 - 0.58 : x1 + 0.58, 0.95, zr);
    rb.push(geo);
  }
  const fgeo = new THREE.BoxGeometry(x1 - x0 + 1.2, 0.4, 0.02);
  fgeo.translate((x0 + x1) / 2, 0.95, z1 + 0.58);
  rb.push(fgeo);
  const ribbon = new THREE.Mesh(mergeGeometries(rb), ribbonMat);
  rb.forEach((geo) => geo.dispose());
  g.add(ribbon);

  // Стены и потолок
  const wallMat = stdMat('m-wall-dark', { map: tex.wall(), roughness: 0.9, color: 0xffffff });
  const W = x1 - x0 + 2 * st.outer + 3;
  const Dz = z1 + st.outer + 1.5 - (z0 - 1);
  const cx = (x0 + x1) / 2;
  const cz = (z1 + st.outer + 1.5 + z0 - 1) / 2;
  const walls = [];
  const add = (sx, sz, x, z) => {
    const geo = new THREE.BoxGeometry(sx, ceiling, sz);
    geo.translate(x, ceiling / 2, z);
    walls.push(geo);
  };
  add(W, 0.4, cx, z0 - 1.2);
  add(W, 0.4, cx, z1 + st.outer + 1.7);
  add(0.4, Dz, cx - W / 2 - 0.2, cz);
  add(0.4, Dz, cx + W / 2 + 0.2, cz);
  const wallMesh = new THREE.Mesh(mergeGeometries(walls), wallMat);
  walls.forEach((geo) => geo.dispose());
  g.add(wallMesh);

  const over = new THREE.Group();
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W + 1, Dz + 1), stdMat('m-ceiling', { color: 0x060608, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(cx, ceiling, cz);
  over.add(ceil);
  const beams = [];
  for (let z = z0; z < z1 + st.outer; z += 9) {
    const geo = new THREE.BoxGeometry(W, 1.6, 0.5);
    geo.translate(cx, ceiling - 0.8, z);
    beams.push(geo);
  }
  over.add(new THREE.Mesh(mergeGeometries(beams), M.darkSteel));
  beams.forEach((geo) => geo.dispose());
  g.add(over);

  return { group: g, overhead: [over], fog: [0x050508, 0.0085], background: 0x030305, accents: [ribbonMat] };
}

// ---------- Клуб ----------

function neonTexture(text) {
  return canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.font = '900 96px "Arial Black", Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = '#ff2ad4';
    g.shadowBlur = 24;
    g.fillStyle = '#ffd0f4';
    g.fillText(text, w / 2, h / 2 + 4);
  }, { repeat: [1, 1] });
}

function shelfTexture() {
  return canvasTexture(512, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#2a1404');
    grad.addColorStop(1, '#b0601a');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const rnd = mulberry32(8);
    for (const y of [h * 0.45, h * 0.95]) {
      g.fillStyle = '#1a0c02';
      g.fillRect(0, y - 3, w, 4);
      for (let x = 6; x < w - 10; x += 10 + rnd() * 8) {
        const bh = 22 + rnd() * 20;
        g.fillStyle = `hsla(${20 + rnd() * 140}, 60%, ${25 + rnd() * 30}%, 0.9)`;
        g.fillRect(x, y - 3 - bh, 7, bh);
        g.fillRect(x + 2, y - 3 - bh - 8, 3, 8);
      }
    }
  }, { repeat: [1, 1] });
}

function roomShell(g, d, { wallMat, floorMat, ceilingMat, ceilingDetail }) {
  const { x0, x1, z0, z1, ceiling } = d.venue;
  const w = x1 - x0;
  const dz = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, dz), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, 0, cz);
  g.add(floor);

  const walls = [];
  const add = (sx, sz, x, z) => {
    const geo = new THREE.BoxGeometry(sx, ceiling, sz);
    geo.translate(x, ceiling / 2, z);
    walls.push(geo);
  };
  add(w + 0.6, 0.3, cx, z0 - 0.15);
  add(w + 0.6, 0.3, cx, z1 + 0.15);
  add(0.3, dz, x0 - 0.15, cz);
  add(0.3, dz, x1 + 0.15, cz);
  const wallMesh = new THREE.Mesh(mergeGeometries(walls), wallMat);
  walls.forEach((geo) => geo.dispose());
  g.add(wallMesh);

  const over = new THREE.Group();
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, dz), ceilingMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(cx, ceiling, cz);
  over.add(ceil);
  if (ceilingDetail) ceilingDetail(over);
  g.add(over);
  return over;
}

function buildClub(d) {
  const g = new THREE.Group();
  const { x0, x1, z0, z1, ceiling } = d.venue;
  const over = roomShell(g, d, {
    wallMat: stdMat('m-wall-dark', { map: tex.wall(), roughness: 0.9, color: 0xffffff }),
    floorMat: stdMat('m-club-floor', { map: tex.concrete(), roughness: 0.32, metalness: 0.1, color: 0xffffff }),
    ceilingMat: stdMat('m-ceiling', { color: 0x060608, roughness: 1 }),
    ceilingDetail: (o) => {
      const geos = [];
      for (let x = x0 + 2; x < x1; x += 4) {
        const geo = new THREE.BoxGeometry(0.3, 0.5, z1 - z0);
        geo.translate(x, ceiling - 0.25, (z0 + z1) / 2);
        geos.push(geo);
      }
      o.add(new THREE.Mesh(mergeGeometries(geos), M.black));
      geos.forEach((geo) => geo.dispose());
    },
  });

  // Бар у правой стены в глубине зала
  const barLen = Math.min(10, (z1 - z0) * 0.3);
  const barZ = z1 - 2.5 - barLen / 2;
  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, barLen), M.black);
  counter.position.set(x1 - 2.2, 0.55, barZ);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, barLen + 0.1), stdMat('m-bar-top', { color: 0x3a2412, roughness: 0.35 }));
  top.position.set(x1 - 2.2, 1.13, barZ);
  const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.3, 1.3) });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, barLen), stripMat);
  strip.position.set(x1 - 2.62, 1.0, barZ);
  const shelfMap = shelfTexture();
  const shelfMat = new THREE.MeshBasicMaterial({ map: shelfMap, color: new THREE.Color(1.3, 1.3, 1.3) });
  shelfMat.userData.ownMaps = [shelfMap];
  const shelf = new THREE.Mesh(new THREE.PlaneGeometry(barLen, 2.2), shelfMat);
  shelf.rotation.y = -Math.PI / 2;
  shelf.position.set(x1 - 0.02, 2.1, barZ);
  const neonMap = neonTexture('BAR');
  const neonMat = new THREE.MeshBasicMaterial({ map: neonMap, color: new THREE.Color(2.2, 2.2, 2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  neonMat.userData.ownMaps = [neonMap];
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), neonMat);
  neon.rotation.y = -Math.PI / 2;
  neon.position.set(x1 - 0.05, 4.0, barZ);
  g.add(counter, top, strip, shelf, neon);

  // Выходы
  exitSigns(g, d);
  const exclude = [{ x0: x1 - 3.4, x1, z0: barZ - barLen / 2 - 0.8, z1: barZ + barLen / 2 + 0.8 }];
  return { group: g, overhead: [over], fog: [0x040406, 0.016], background: 0x030305, exclude };
}

function exitSigns(g, d) {
  const { x0, x1, z1 } = d.venue;
  const signMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.2, 0.6) });
  const doorMat = stdMat('m-door', { color: 0x050506, roughness: 0.5 });
  for (const x of [x0 + 2, x1 - 2]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.3, 0.05), doorMat);
    door.position.set(x, 1.15, z1 - 0.02);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.04), signMat);
    sign.position.set(x, 2.65, z1 - 0.04);
    g.add(door, sign);
  }
}

// ---------- Конференц-зал ----------

function buildHall(d) {
  const g = new THREE.Group();
  const { x0, x1, z0, z1, ceiling } = d.venue;
  const over = roomShell(g, d, {
    wallMat: stdMat('m-wall-light', { map: tex.wallLight(), roughness: 0.85, color: 0xffffff }),
    floorMat: stdMat('m-carpet', { map: tex.carpet(), roughness: 1, color: 0xffffff }),
    ceilingMat: stdMat('m-ceiling-light', { color: 0x9a9893, roughness: 1 }),
    ceilingDetail: (o) => {
      const panelMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.12, 1.05) });
      const geos = [];
      for (let x = x0 + 3; x < x1 - 2; x += 4) {
        for (let z = z0 + 4; z < z1 - 2; z += 4) {
          const geo = new THREE.PlaneGeometry(1.2, 1.2);
          geo.rotateX(Math.PI / 2);
          geo.translate(x, ceiling - 0.01, z);
          geos.push(geo);
        }
      }
      o.add(new THREE.Mesh(mergeGeometries(geos), panelMat));
      geos.forEach((geo) => geo.dispose());
    },
  });

  // Бархатный занавес на задней стене
  const curtain = new THREE.Mesh(
    new THREE.PlaneGeometry(x1 - x0 - 1, ceiling - 0.4),
    stdMat('m-curtain', { map: tex.curtain(), roughness: 1, color: 0xffffff }),
  );
  curtain.position.set((x0 + x1) / 2, (ceiling - 0.4) / 2, z0 + 0.05);
  g.add(curtain);
  exitSigns(g, d);
  return { group: g, overhead: [over], fog: [0x0a0a0d, 0.011], background: 0x050506 };
}

const BUILDERS = { field: buildField, square: buildSquare, arena: buildArena, club: buildClub, hall: buildHall };

export function buildVenue(type, d) {
  const res = BUILDERS[type](d);
  res.group.name = `venue-${type}`;
  res.accents = res.accents || [];
  res.exclude = res.exclude || [];
  return res;
}

// ---------- Зрители ----------

const G = {};
function personGeo(kind) {
  if (G[kind]) return G[kind];
  let parts;
  if (kind === 'stand') {
    const body = new THREE.CapsuleGeometry(0.21, 0.82, 2, 7);
    body.translate(0, 0.62, 0);
    const head = new THREE.SphereGeometry(0.12, 8, 6);
    head.translate(0, 1.55, 0);
    parts = [body, head];
  } else {
    // сидящий: смотрит в −Z
    const torso = new THREE.CapsuleGeometry(0.2, 0.36, 2, 7);
    torso.translate(0, 0.86, 0.04);
    const head = new THREE.SphereGeometry(0.11, 8, 6);
    head.translate(0, 1.27, 0.02);
    const thighs = new THREE.BoxGeometry(0.34, 0.14, 0.44);
    thighs.translate(0, 0.52, -0.2);
    const shins = new THREE.BoxGeometry(0.3, 0.46, 0.12);
    shins.translate(0, 0.24, -0.4);
    parts = [torso, head, thighs.toNonIndexed(), shins.toNonIndexed()].map((p) => (p.index ? p.toNonIndexed() : p));
  }
  const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  parts.forEach((p) => p.dispose());
  merged.userData.shared = true;
  G[kind] = merged;
  return merged;
}

function chairGeo() {
  if (G.chair) return G.chair;
  const parts = [];
  const seat = new THREE.BoxGeometry(0.46, 0.05, 0.44);
  seat.translate(0, 0.45, 0);
  parts.push(seat);
  const back = new THREE.BoxGeometry(0.46, 0.5, 0.04);
  back.translate(0, 0.72, 0.21);
  parts.push(back);
  for (const x of [-0.2, 0.2]) {
    for (const z of [-0.19, 0.19]) {
      const leg = new THREE.BoxGeometry(0.03, 0.45, 0.03);
      leg.translate(x, 0.225, z);
      parts.push(leg);
    }
  }
  G.chair = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  G.chair.userData.shared = true;
  return G.chair;
}

function tableGeo() {
  if (G.table) return G.table;
  const top = new THREE.CylinderGeometry(0.9, 0.9, 0.04, 28);
  top.translate(0, 0.76, 0);
  const cloth = new THREE.CylinderGeometry(0.93, 1.02, 0.74, 28, 1, true);
  cloth.translate(0, 0.37, 0);
  G.table = mergeGeometries([top.toNonIndexed(), cloth.toNonIndexed()]);
  top.dispose();
  cloth.dispose();
  G.table.userData.shared = true;
  return G.table;
}

function instanced(geo, mat, list) {
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  im.count = list.length;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  list.forEach((it, i) => {
    q.setFromAxisAngle(up, it.rot || 0);
    p.set(it.x, it.y || 0, it.z);
    s.setScalar(it.s || 1);
    im.setMatrixAt(i, m.compose(p, q, s));
  });
  im.computeBoundingSphere();
  if (im.boundingSphere) im.boundingSphere.radius += 2;
  return im;
}

/**
 * Публика на площадке. exclude — прямоугольники, где людей быть не должно (пульт FOH).
 * Возвращает группу, функцию анимации и оценку числа зрителей.
 */
export function buildAudience(venueCfg, d, exclude = []) {
  const group = new THREE.Group();
  group.name = 'audience';
  const A = d.audience;
  const type = venueCfg.audience;
  const density = venueCfg.density;
  const rnd = mulberry32(11);
  const blocked = (x, z, pad = 0.6) => exclude.some((r) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad);
  const halfAt = (z) => A.halfW + Math.max(0, z - A.z0) * A.fan;

  const standing = [];
  const seated = [];
  const chairs = [];
  const tables = [];

  if (type === 'standing' || d.venue.type === 'arena') {
    const bw = Math.min(halfAt(A.barrierZ) + 2, d.venue.x1 - 0.5);
    group.add(buildBarrier(A.barrierZ, bw));
  }

  if (type === 'standing' && density > 0) {
    const spacing = 1 / Math.sqrt(0.25 + 2.3 * density);
    for (let z = A.z0; z < A.z1; z += spacing) {
      const half = halfAt(z);
      const t = (z - A.z0) / Math.max(1, A.z1 - A.z0);
      for (let x = -half; x < half; x += spacing) {
        if (rnd() > 1 - t * 0.55) continue; // у сцены плотнее
        const jx = x + (rnd() - 0.5) * spacing * 0.8;
        const jz = z + (rnd() - 0.5) * spacing * 0.8;
        if (blocked(jx, jz)) continue;
        standing.push({ x: jx, z: jz, s: 0.88 + rnd() * 0.24, rot: rnd() * Math.PI * 2, phase: rnd() * 0.25, energy: 0.4 + rnd() * 0.6 });
      }
    }
  } else if (type === 'seated') {
    const half = A.halfW - 0.4;
    for (let z = A.z0 + 0.6; z < A.z1 - 0.4; z += 0.95) {
      for (let x = -half; x < half; x += 0.56) {
        if (Math.abs(x) < 0.9) continue; // центральный проход
        if (blocked(x, z)) continue;
        chairs.push({ x, z, rot: 0 });
        if (rnd() < density) seated.push({ x, z, rot: (rnd() - 0.5) * 0.3, s: 0.92 + rnd() * 0.14 });
      }
    }
  } else if (type === 'banquet') {
    const half = A.halfW - 1.4;
    let row = 0;
    for (let z = A.z0 + 1.8; z < A.z1 - 1.2; z += 3.6, row++) {
      for (let x = -half + (row % 2 ? 1.7 : 0); x <= half; x += 3.4) {
        if (blocked(x, z, 1.4)) continue;
        tables.push({ x, z, rot: 0 });
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + 0.2;
          const cx = x + Math.cos(a) * 1.28;
          const cz = z + Math.sin(a) * 1.28;
          const rot = Math.atan2(Math.cos(a), Math.sin(a));
          chairs.push({ x: cx, z: cz, rot });
          if (rnd() < density) seated.push({ x: cx, z: cz, rot, s: 0.92 + rnd() * 0.14 });
        }
      }
    }
  }

  // Трибуны арены — сидящие зрители лицом к сцене
  if (d.venue.type === 'arena' && density > 0) {
    const st = arenaStands(d);
    for (const row of st.rows) {
      const [ax, az] = row.a;
      const [bx, bz] = row.b;
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.floor(len / 0.56);
      for (let i = 0; i < n; i++) {
        if (rnd() > density) continue;
        const t = (i + 0.5) / n;
        const x = ax + (bx - ax) * t + row.out[0] * 0.2;
        const z = az + (bz - az) * t + row.out[1] * 0.2;
        const fx = -x;
        const fz = -1 - z;
        seated.push({ x, y: row.top, z, rot: Math.atan2(-fx, -fz), s: 0.92 + rnd() * 0.12 });
      }
    }
  }

  const total = standing.length + seated.length;
  // Ограничение на отрисовку: при очень больших толпах рисуем выборку
  const CAP = 6000;
  const thin = (list, cap) => (list.length <= cap ? list : list.filter(() => rnd() < cap / list.length));
  const standDraw = thin(standing, CAP);
  const seatDraw = thin(seated, CAP);

  let standMesh = null;
  if (standDraw.length) {
    standMesh = instanced(personGeo('stand'), M.crowd, standDraw);
    group.add(standMesh);
  }
  if (seatDraw.length) group.add(instanced(personGeo('seat'), M.crowd, seatDraw));
  if (chairs.length) group.add(instanced(chairGeo(), stdMat('m-chair', { color: 0x16171b, roughness: 0.7 }), chairs));
  if (tables.length) group.add(instanced(tableGeo(), stdMat('m-cloth', { color: 0xcfccc4, roughness: 0.95 }), tables));

  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const _e = new THREE.Euler();

  function update(beat, energy) {
    if (!standMesh) return;
    standDraw.forEach((it, i) => {
      const hop = Math.pow(Math.abs(Math.sin(Math.PI * (beat + it.phase))), 3) * 0.12 * energy * it.energy;
      _p.set(it.x, hop, it.z);
      _q.setFromEuler(_e.set(0, it.rot, 0));
      _s.setScalar(it.s);
      standMesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    });
    standMesh.instanceMatrix.needsUpdate = true;
  }

  return { group, update, count: total, standing: standing.length, seated: seated.length };
}

export function clampToVenue(d, x, z) {
  const v = d.venue;
  return [clamp(x, v.x0 + 0.3, v.x1 - 0.3), clamp(z, v.z0 + 0.3, v.z1 - 0.3)];
}
