import * as THREE from 'three';

// ---------- Процедурные текстуры (canvas) ----------

export function canvasTexture(w, h, draw, { repeat = [1, 1], srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Перфорированная решётка (акустика, мониторы)
export function makePerforatedTexture(repeat = [8, 3]) {
  return canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#2a2b2e';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#050506';
    const step = 16;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const ox = (y / step) % 2 ? step / 2 : 0;
        g.beginPath();
        g.arc(x + ox + step / 2, y + step / 2, 5.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  }, { repeat });
}

// Плетёная ткань для гитарных кабинетов
export function makeWeaveTexture(repeat = [6, 6]) {
  return canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#1b1a18';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        const on = (i + j) % 2 === 0;
        g.fillStyle = on ? '#4a463e' : '#2a2824';
        g.fillRect(i * 8 + 1, j * 8 + 1, 6, 6);
      }
    }
  }, { repeat });
}

// Складки сценической юбки
export function makeSkirtTexture(repeat = [30, 1]) {
  return canvasTexture(64, 8, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#060607');
    grad.addColorStop(0.5, '#1a1a1d');
    grad.addColorStop(1, '#060607');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  }, { repeat });
}

// Клавиатура синтезатора
export function makeKeysTexture() {
  return canvasTexture(512, 64, (g, w, h) => {
    g.fillStyle = '#f2f0ea';
    g.fillRect(0, 0, w, h);
    const white = 36;
    const kw = w / white;
    g.strokeStyle = '#777';
    for (let i = 0; i <= white; i++) {
      g.beginPath();
      g.moveTo(i * kw, 0);
      g.lineTo(i * kw, h);
      g.stroke();
    }
    g.fillStyle = '#0c0c0c';
    const pattern = [1, 1, 0, 1, 1, 1, 0];
    for (let i = 0; i < white - 1; i++) {
      if (pattern[i % 7]) g.fillRect((i + 1) * kw - kw * 0.3, 0, kw * 0.6, h * 0.62);
    }
  }, { repeat: [1, 1] });
}

// Передний пластик бочки
export function makeKickHeadTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#0d0d0e';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e8e4da';
    g.lineWidth = 10;
    g.beginPath();
    g.arc(w / 2, h / 2, 92, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.arc(w / 2, h / 2, 78, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#ff6a1a';
    g.font = '900 58px Impact, "Arial Black", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('LIVE', w / 2, h / 2 - 6);
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(w / 2 + 48, h / 2 + 52, 16, 0, Math.PI * 2);
    g.fill();
  }, { repeat: [1, 1] });
}

// Соты линз LED-прибора
export function makeLensTexture(cells = 7) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    const r = w / 2;
    const step = (w / cells) * 0.92;
    for (let y = -r; y <= r; y += step * 0.87) {
      const row = Math.round(y / (step * 0.87));
      for (let x = -r; x <= r; x += step) {
        const ox = row % 2 ? step / 2 : 0;
        const px = x + ox;
        if (Math.hypot(px, y) > r - step * 0.45) continue;
        const grad = g.createRadialGradient(r + px, r + y, 0, r + px, r + y, step * 0.45);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.55, '#d0d0d0');
        grad.addColorStop(1, '#202020');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(r + px, r + y, step * 0.44, 0, Math.PI * 2);
        g.fill();
      }
    }
  }, { repeat: [1, 1] });
}

// Мягкий радиальный блик (для засветки линзы, когда прибор смотрит в камеру)
export function makeFlareTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.15, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  }, { repeat: [1, 1], srgb: false });
}

// ---------- Общие материалы ----------

export const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0x0c0c0f, roughness: 0.62, metalness: 0.0 }),
  deck: new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.5, metalness: 0.0 }),
  carpet: new THREE.MeshStandardMaterial({ color: 0x0e0e10, roughness: 0.95 }),
  skirt: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, map: null }),
  black: new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.7 }),
  plastic: new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.45, metalness: 0.25 }),
  alu: new THREE.MeshStandardMaterial({ color: 0xd0d3d8, roughness: 0.3, metalness: 0.92 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.45, metalness: 0.8 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.5, metalness: 0.7 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.12, metalness: 1 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc8a04a, roughness: 0.28, metalness: 1, side: THREE.DoubleSide }),
  drumHead: new THREE.MeshStandardMaterial({ color: 0xe9e5db, roughness: 0.55 }),
  shell: new THREE.MeshPhysicalMaterial({ color: 0x8c0e16, roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }),
  tolex: new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.62 }),
  speaker: new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.55, metalness: 0.2 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a65a, roughness: 0.35, metalness: 0.9 }),
  knob: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.4 }),
  crowd: new THREE.MeshStandardMaterial({ color: 0x070708, roughness: 1, envMapIntensity: 0.3 }),
};

export const TEX = {};

export function initTextures() {
  TEX.perf = makePerforatedTexture([10, 3]);
  TEX.perfWedge = makePerforatedTexture([6, 3]);
  TEX.weave = makeWeaveTexture([5, 5]);
  TEX.skirt = makeSkirtTexture([60, 1]);
  TEX.keys = makeKeysTexture();
  TEX.kick = makeKickHeadTexture();
  TEX.lens = makeLensTexture(7);
  TEX.flare = makeFlareTexture();
  // Логотип для LED-экрана (грузится асинхронно; до загрузки текстура чёрная)
  TEX.logo = new THREE.TextureLoader().load('assets/logo-512.webp');
  TEX.logo.colorSpace = THREE.SRGBColorSpace;
  TEX.logo.anisotropy = 4;

  M.skirt.map = TEX.skirt;
  M.skirt.needsUpdate = true;

  M.grille = new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.perf, roughness: 0.6, metalness: 0.4 });
  M.grilleWedge = new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.perfWedge, roughness: 0.6, metalness: 0.4 });
  M.weave = new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.weave, roughness: 0.9 });
  M.keys = new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.keys, roughness: 0.35 });
  M.kickFront = new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.kick, roughness: 0.5 });

  // Общие материалы живут всё время работы: при пересборке сцены их не освобождаем
  for (const m of Object.values(M)) m.userData.shared = true;
}
