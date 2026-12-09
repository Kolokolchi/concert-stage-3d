import * as THREE from 'three';
import { M } from './materials.js';

export const LED_MODES = [
  { id: 0, name: 'Выкл' },
  { id: 1, name: 'Плазма' },
  { id: 2, name: 'Туннель' },
  { id: 3, name: 'Эквалайзер' },
  { id: 4, name: 'Текст' },
  { id: 5, name: 'Заливка' },
  { id: 6, name: 'Полосы' },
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
  uniform vec2 uPix;
  uniform vec2 uCab;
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
      float st = floor(uBeat * 2.0);
      float f = fract(uBeat * 2.0);
      float h = mix(hash(vec2(bx, st)), hash(vec2(bx, st + 1.0)), smoothstep(0.0, 1.0, f));
      float sym = abs(bx - bars * 0.5 + 0.5) / (bars * 0.5);
      h = h * (0.35 + 0.65 * (1.0 - sym)) * (0.55 + 0.5 * kick) + 0.04;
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
    if (m == 6) { // полосы
      float s = fract(p.x * 0.9 + p.y * 0.35 - uBeat * 0.5);
      float band = smoothstep(0.0, 0.08, s) * smoothstep(0.5, 0.42, s);
      vec3 c = mix(uColA, uColB, step(0.5, fract(p.x * 0.45 - uBeat * 0.25)));
      return c * band * (0.7 + 0.4 * kick);
    }
    return vec3(0.0);
  }

  void main() {
    vec2 g = vUv * uPix;
    vec2 cell = floor(g);
    vec2 uvq = (cell + 0.5) / uPix;
    vec3 col = content(uvq) * uBright;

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

/** Канвас с текстом для режима «Текст». */
function makeTextCanvas() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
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
  let size = 300 / Math.max(1, lines.length * 0.8);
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
 * LED-экран 11 × 6 м из кабинетов 0.5 × 0.5 м, подвешен к задней ферме.
 * Подсвечивает сцену через RectAreaLight.
 */
export class LedScreen {
  constructor({ width = 11, height = 6, bottom = 2.6, z = -6.35 } = {}) {
    this.width = width;
    this.height = height;
    this.root = new THREE.Group();
    this.root.name = 'led';

    this.textCanvas = makeTextCanvas();
    drawText(this.textCanvas, 'LIVE');
    this.textTex = new THREE.CanvasTexture(this.textCanvas);

    this.uniforms = {
      uTime: { value: 0 },
      uBeat: { value: 0 },
      uMode: { value: 1 },
      uBright: { value: 1 },
      uColA: { value: new THREE.Color(1, 0.2, 0.4) },
      uColB: { value: new THREE.Color(0.1, 0.4, 1) },
      uText: { value: this.textTex },
      uPix: { value: new THREE.Vector2(width * 32, height * 32) },
      uCab: { value: new THREE.Vector2(width * 2, height * 2) },
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vertex, fragmentShader: fragment });

    const cy = bottom + height / 2;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.material);
    screen.position.set(0, cy, z);
    this.root.add(screen);

    // Задняя рама и бампер
    const back = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, height + 0.1, 0.12), M.black);
    back.position.set(0, cy, z - 0.07);
    this.root.add(back);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.12, 0.2), M.darkSteel);
    bumper.position.set(0, bottom + height + 0.11, z - 0.05);
    this.root.add(bumper);

    // Свет от экрана на сцену
    this.areaLight = new THREE.RectAreaLight(0xffffff, 0, width, height);
    this.areaLight.position.set(0, cy, z + 0.05);
    this.areaLight.lookAt(0, cy, z + 10);
    this.root.add(this.areaLight);

    this.mode = 1;
    this.brightness = 1;
    this._avg = new THREE.Color();
  }

  setText(text) {
    drawText(this.textCanvas, text);
    this.textTex.needsUpdate = true;
  }

  update(time, beat, colA, colB, master) {
    const u = this.uniforms;
    u.uTime.value = time;
    u.uBeat.value = beat;
    u.uMode.value = this.mode;
    u.uBright.value = this.brightness * master;
    u.uColA.value.copy(colA);
    u.uColB.value.copy(colB);

    // Средний цвет экрана → интенсивность заливающего света
    const coverage = [0, 0.45, 0.4, 0.22, 0.12, 0.75, 0.3][this.mode] ?? 0;
    this._avg.copy(colA).lerp(colB, 0.5);
    this.areaLight.color.copy(this._avg);
    this.areaLight.intensity = coverage * this.brightness * master * 6;
  }
}
