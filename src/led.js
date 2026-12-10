import * as THREE from 'three';
import { M, TEX } from './materials.js';
import { buildGate } from './truss.js';

export const LED_MODES = [
  { id: 0, name: 'Выкл' },
  { id: 1, name: 'Плазма' },
  { id: 2, name: 'Туннель' },
  { id: 3, name: 'Эквалайзер' },
  { id: 4, name: 'Текст' },
  { id: 5, name: 'Заливка' },
  { id: 6, name: 'Полосы' },
  { id: 7, name: 'Логотип' },
];

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform float uBeat;
  uniform float uMode;
  uniform float uBright;
  uniform vec3 uColA;
  uniform vec3 uColB;
  uniform sampler2D uText;
  uniform sampler2D uLogo;
  uniform float uModeT;
  uniform vec2 uPix;
  uniform vec2 uCab;
  uniform float uBands[16];
  uniform float uAudio;
  uniform float uLevel;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  vec3 content(vec2 uv) {
    float t = uTime;
    float ph = fract(uBeat);
    float kick = exp(-ph * 5.0);
    vec2 p = (uv - 0.5) * vec2(uPix.x / uPix.y, 1.0) * 2.0;
    int m = int(uMode + 0.5);

    if (m == 1) { // плазма
      float v = sin(p.x * 2.6 + t * 0.9) + sin(p.y * 3.4 - t * 1.2)
              + sin((p.x + p.y) * 2.2 + t * 0.6) + sin(length(p * 2.4) - t * 1.8);
      v = v * 0.25 + 0.5;
      vec3 c = mix(uColA, uColB, smoothstep(0.25, 0.75, v));
      float sv = clamp(0.5 + 0.5 * sin(v * 9.0 + t), 0.0, 1.0);
      return c * (0.45 + 0.55 * sv * sv) * (0.75 + 0.45 * kick);
    }
    if (m == 2) { // туннель
      float r = length(p);
      float a = atan(p.y, p.x + 1e-4);
      float z = 1.0 / (r + 0.12);
      float rings = step(0.5, fract(z * 0.9 - uBeat * 0.5));
      float spokes = step(0.5, fract(a / 6.28318 * 10.0 + t * 0.05));
      float pat = abs(rings - spokes);
      vec3 c = mix(uColA, uColB, pat);
      return c * smoothstep(0.0, 0.9, r) * (0.65 + 0.5 * kick);
    }
    if (m == 3) { // эквалайзер
      float bars = 28.0;
      float bx = floor(uv.x * bars);
      float lx = fract(uv.x * bars);
      float sym = abs(bx - bars * 0.5 + 0.5) / (bars * 0.5);
      float h;
      if (uAudio > 0.5) {
        // реальный спектр: в центре — низкие частоты, к краям — высокие
        float fi = sym * 15.0;
        int i0 = int(floor(fi));
        int i1 = min(i0 + 1, 15);
        h = mix(uBands[i0], uBands[i1], fract(fi)) * 0.96 + 0.03;
      } else {
        float st = floor(uBeat * 2.0);
        float f = fract(uBeat * 2.0);
        h = mix(hash(vec2(bx, st)), hash(vec2(bx, st + 1.0)), smoothstep(0.0, 1.0, f));
        h = h * (0.35 + 0.65 * (1.0 - sym)) * (0.55 + 0.5 * kick) + 0.04;
      }
      float on = step(uv.y, h) * step(0.12, lx) * step(lx, 0.88);
      float seg = step(0.28, fract(uv.y * 26.0));
      vec3 c = mix(uColA, uColB, smoothstep(0.1, 0.9, uv.y));
      return c * on * seg + c * 0.03;
    }
    if (m == 4) { // текст
      float txt = texture2D(uText, uv).r;
      float g = 0.5 + 0.5 * sin(p.x * 1.5 - t * 1.2);
      vec3 bg = mix(uColA, uColB, g) * 0.1 * (0.6 + 0.4 * sin(p.y * 6.0 + t * 2.0));
      vec3 fg = mix(uColA, uColB, uv.x + 0.25 * sin(t)) * (1.0 + 0.4 * kick);
      return mix(bg, fg, txt);
    }
    if (m == 5) { // заливка
      float vig = smoothstep(1.9, 0.3, length(p * vec2(0.6, 1.0)));
      return uColA * (0.55 + 0.45 * kick) * (0.5 + 0.5 * vig);
    }
    if (m == 7) { // логотип: сборка из пикселей, пульс в такт, блик, круговой эквалайзер
      float R = 0.8 * (1.0 + 0.03 * kick);
      vec2 q = p / R;
      float r = length(q);
      float a = atan(q.y, q.x);
      // появление: пиксели вспыхивают от центра к краю всего экрана за 1,8 с
      float rev = min(uModeT / 1.8, 2.0);
      float rn = r / length(vec2(uPix.x / uPix.y, 1.0) / R);
      float px = hash(floor(uv * uPix) + 7.0);
      float key = px * 0.45 + rn * 0.55;
      float shown = step(key, rev);
      float spark = step(key, rev + 0.018) * (1.0 - shown);
      // фон: медленные лучи в цветах шоу
      float rays = pow(0.5 + 0.5 * sin(a * 9.0 + t * 0.5), 5.0);
      vec3 bg = mix(uColA, uColB, 0.5 + 0.5 * sin(a * 2.0 - t * 0.35)) * rays * 0.22 * smoothstep(1.05, 2.4, r);
      // кольцо-эквалайзер вокруг знака (низкие частоты сверху и снизу, высокие — по бокам)
      float nb = 56.0;
      float fa = (a / 6.28318 + 0.5) * nb;
      float bi = floor(fa);
      float sym = abs(cos((bi + 0.5) / nb * 6.28318 - 3.14159)); // 0 — верх/низ, 1 — бока
      float h;
      if (uAudio > 0.5) {
        float fi = sym * 15.0;
        int i0 = int(floor(fi));
        int i1 = min(i0 + 1, 15);
        h = mix(uBands[i0], uBands[i1], fract(fi));
      } else {
        float st = floor(uBeat * 2.0);
        h = mix(hash(vec2(bi, st)), hash(vec2(bi, st + 1.0)), smoothstep(0.0, 1.0, fract(uBeat * 2.0)));
        h *= (0.3 + 0.7 * (1.0 - sym)) * (0.45 + 0.6 * kick);
      }
      float gap = step(0.18, fract(fa)) * step(fract(fa), 0.82);
      float r0 = 1.05;
      float eq = step(r0, r) * step(r, r0 + 0.04 + h * 0.5) * gap * smoothstep(0.2, 0.9, rev);
      vec3 eqc = mix(uColA, uColB, clamp((r - r0) / 0.5, 0.0, 1.0)) * (0.7 + 0.5 * kick);
      // сам знак (в исходнике круг занимает радиус ≈ 0.425 от стороны)
      vec2 luv = 0.5 + q * 0.425;
      vec3 logo = texture2D(uLogo, luv).rgb;
      float sat = max(logo.r, max(logo.g, logo.b)) - min(logo.r, min(logo.g, logo.b));
      // контраст: в исходнике буквы и неоновый ореол близки по яркости, на экране они сливаются
      float ll = dot(logo, vec3(0.3, 0.59, 0.11));
      logo *= mix(0.55, 1.3, smoothstep(0.3, 0.7, ll)); // контраст по яркости, без сдвига оттенка
      logo *= 0.85 + 0.2 * kick + sat * 0.5 * kick; // неон вспыхивает на долю, без пересвета в bloom
      float sweep = fract(uBeat / 8.0) * 4.4 - 2.2;
      logo += vec3(1.0, 0.85, 0.75) * exp(-pow(q.x * 0.8 + q.y * 0.6 - sweep, 2.0) * 22.0) * 0.25 * step(r, 1.0);
      // звуковые волны из знака расходятся по бокам широкого экрана (мотив логотипа)
      float ax = abs(q.x);
      float wcol = floor(ax * 16.0);
      float wl = fract(ax * 16.0);
      float wh;
      if (uAudio > 0.5) {
        int wi = int(mod(wcol, 16.0));
        wh = uBands[wi];
      } else {
        wh = hash(vec2(wcol, floor(uBeat * 4.0))) * (0.4 + 0.6 * kick);
      }
      wh = (0.03 + wh * 0.32) * exp(-max(ax - 1.1, 0.0) * 0.35);
      float wy = min(abs(q.y - 0.31), abs(q.y + 0.31));
      float wave = step(1.12, ax) * step(wy, wh) * step(0.3, wl) * step(wl, 0.7) * smoothstep(0.3, 1.0, rev);
      vec3 wc = mix(vec3(1.0, 0.24, 0.55), vec3(1.0, 0.55, 0.1), step(0.0, q.x)); // PINK слева, NOISE справа
      wc = mix(wc, q.x < 0.0 ? uColA : uColB, 0.3) * (0.55 + 0.45 * kick);
      float mask = smoothstep(1.0, 0.975, r);
      vec3 c = bg + eqc * eq + wc * wave * (1.0 - eq);
      c = mix(c, logo, mask);
      return c * shown + vec3(1.0, 0.9, 0.8) * spark * 0.9;
    }
    if (m == 6) { // полосы
      float s = fract(p.x * 0.9 + p.y * 0.35 - uBeat * 0.5);
      float band = smoothstep(0.0, 0.08, s) * smoothstep(0.5, 0.42, s);
      vec3 c = mix(uColA, uColB, step(0.5, fract(p.x * 0.45 - uBeat * 0.25)));
      return c * band * (0.7 + 0.4 * kick);
    }
    return vec3(0.0);
  }

  void main() {
    // логотипу нужна детализация: для него сетка пикселей втрое мельче (≈P10 вместо P31)
    vec2 pix = uPix * (int(uMode + 0.5) == 7 ? 3.0 : 1.0);
    vec2 g = vUv * pix;
    vec2 cell = floor(g);
    vec2 uvq = (cell + 0.5) / pix;
    vec3 col = content(uvq) * uBright * (1.0 + 0.35 * uAudio * (uLevel - 0.5));

    // Точечная структура пикселей — видна только вблизи, чтобы не было муара
    vec2 f = fract(g) - 0.5;
    float dotm = smoothstep(0.5, 0.2, length(f));
    float px = max(fwidth(g.x), fwidth(g.y));
    float maskAmt = 1.0 - smoothstep(0.25, 0.7, px);
    col *= mix(1.0, dotm * 1.7, maskAmt);

    // Швы между кабинетами
    vec2 cg = vUv * uCab;
    vec2 cf = abs(fract(cg) - 0.5);
    float e = max(cf.x, cf.y);
    float w = max(0.006, max(fwidth(cg.x), fwidth(cg.y)) * 0.8);
    float seam = smoothstep(0.5 - w, 0.5 - w * 0.3, e);
    col = col * (1.0 - seam * 0.75) + vec3(0.006) * (1.0 - seam);

    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  }
`;

/** Канвас с текстом для режима «Текст» — с пропорциями экрана, чтобы буквы не растягивались. */
function makeTextCanvas(aspect) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.max(128, Math.min(1024, Math.round(1024 / aspect)));
  return c;
}

function drawText(canvas, text) {
  const g = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lines = String(text || ' ').toUpperCase().split(/\s*\|\s*|\n/).slice(0, 3);
  let size = (h * 0.6) / Math.max(1, lines.length * 0.8);
  const family = '"Arial Black", Impact, "Segoe UI", sans-serif';
  g.font = `900 ${size}px ${family}`;
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  if (widest > w * 0.9) size *= (w * 0.9) / widest;
  g.font = `900 ${size}px ${family}`;
  const lh = size * 1.05;
  lines.forEach((line, i) => {
    g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * lh);
  });
}

/**
 * LED-экран из кабинетов 0.5 × 0.5 м. mount: 'hung' — на цепях к задней ферме (hangY — её нижний пояс),
 * 'ground' — на собственной наземной раме. Заливающий свет — общий RectAreaLight сцены.
 */
export class LedScreen {
  constructor({ width = 11, height = 6, bottom = 2.6, z = -6.35, areaLight = null, mount = 'hung', hangY = 9 } = {}) {
    this.width = width;
    this.height = height;
    this.root = new THREE.Group();
    this.root.name = 'led';
    this.overhead = [];

    this.textCanvas = makeTextCanvas(width / height);
    this.text = 'LIVE';
    drawText(this.textCanvas, this.text);
    this.textTex = new THREE.CanvasTexture(this.textCanvas);

    this.uniforms = {
      uTime: { value: 0 },
      uBeat: { value: 0 },
      uMode: { value: 1 },
      uBright: { value: 1 },
      uColA: { value: new THREE.Color(1, 0.2, 0.4) },
      uColB: { value: new THREE.Color(0.1, 0.4, 1) },
      uText: { value: this.textTex },
      uLogo: { value: TEX.logo },
      uModeT: { value: 10 },
      uPix: { value: new THREE.Vector2(width * 32, height * 32) },
      uCab: { value: new THREE.Vector2(width * 2, height * 2) },
      uBands: { value: new Float32Array(16) },
      uAudio: { value: 0 },
      uLevel: { value: 0.5 },
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vertex, fragmentShader: fragment });
    this.material.userData.ownMaps = [this.textTex];

    const cy = bottom + height / 2;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.material);
    screen.position.set(0, cy, z);
    this.root.add(screen);

    // Задняя рама и бампер
    const back = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, height + 0.1, 0.12), M.black);
    back.position.set(0, cy, z - 0.07);
    this.root.add(back);
    const top = bottom + height;
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.12, 0.2), M.darkSteel);
    bumper.position.set(0, top + 0.11, z - 0.05);
    this.root.add(bumper);

    const chainXs = [];
    const nChains = Math.max(2, Math.round(width / 3));
    for (let i = 0; i < nChains; i++) chainXs.push(-width / 2 + 0.5 + ((width - 1) * i) / (nChains - 1));

    if (mount === 'hung') {
      const len = Math.max(0.05, hangY - top - 0.17);
      const chainGeo = new THREE.CylinderGeometry(0.012, 0.012, len, 6);
      const chains = new THREE.Group();
      for (const x of chainXs) {
        const chain = new THREE.Mesh(chainGeo, M.steel);
        chain.position.set(x, top + 0.17 + len / 2, z - 0.05);
        chains.add(chain);
      }
      this.root.add(chains);
      this.overhead.push(chains);
    } else {
      const gateH = top + 0.75;
      const gate = buildGate(width / 2 + 0.35, gateH, { z: z - 0.15 });
      this.root.add(gate.group);
      this.gateMeters = gate.meters;
      const chainGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.45, 6);
      for (const x of chainXs) {
        const chain = new THREE.Mesh(chainGeo, M.steel);
        chain.position.set(x, top + 0.4, z - 0.1);
        this.root.add(chain);
      }
    }

    // Свет от экрана на сцену — общий RectAreaLight (их число в сцене не меняется → без перекомпиляции шейдеров)
    this.areaLight = areaLight;
    if (areaLight) {
      areaLight.width = width;
      areaLight.height = height;
      areaLight.position.set(0, cy, z + 0.05);
      areaLight.lookAt(0, cy, z + 10);
    }

    this.mode = 1;
    this.brightness = 1;
    this._lastMode = -1;
    this._modeStart = 0;
    this._avg = new THREE.Color();
  }

  setText(text) {
    this.text = text;
    drawText(this.textCanvas, text);
    this.textTex.needsUpdate = true;
  }

  /** Спектр 16 полос (0…1) для эквалайзера; null — без звука. */
  setAudio(bands, level) {
    const u = this.uniforms;
    if (!bands) {
      u.uAudio.value = 0;
      return;
    }
    u.uAudio.value = 1;
    u.uBands.value.set(bands);
    u.uLevel.value = level;
  }

  update(time, beat, colA, colB, master) {
    const u = this.uniforms;
    u.uTime.value = time;
    u.uBeat.value = beat;
    if (this.mode !== this._lastMode) {
      this._lastMode = this.mode;
      this._modeStart = time;
    }
    u.uMode.value = this.mode;
    u.uModeT.value = time - this._modeStart;
    u.uBright.value = this.brightness * master;
    u.uColA.value.copy(colA);
    u.uColB.value.copy(colB);

    // Средний цвет экрана → интенсивность заливающего света
    if (this.areaLight) {
      const coverage = [0, 0.45, 0.4, 0.22, 0.12, 0.75, 0.3, 0.3][this.mode] ?? 0;
      this._avg.copy(colA).lerp(colB, 0.5);
      this.areaLight.color.copy(this._avg);
      this.areaLight.intensity = coverage * this.brightness * master * 6 * Math.min(1.6, (this.width * this.height) / 60);
    }
  }
}
