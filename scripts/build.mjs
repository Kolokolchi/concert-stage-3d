// Статическая сборка для GitHub Pages: dist/ без node_modules.
// Из пакета three копируются только реально импортируемые модули (обход графа импортов),
// importmap переписывается на ./vendor/three/ — никаких внешних CDN во время работы.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const threeRoot = join(root, 'node_modules', 'three');
const vendorRoot = join(dist, 'vendor', 'three');

if (!existsSync(threeRoot)) {
  console.error('Нет node_modules/three — сначала выполните npm install');
  process.exit(1);
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'src'), { recursive: true });

// 1. Исходники сцены
const srcFiles = readdirSync(join(root, 'src')).filter((f) => /\.(js|css)$/.test(f));
for (const f of srcFiles) cpSync(join(root, 'src', f), join(dist, 'src', f));

// 1б. Картинки (логотип и т. п.)
if (existsSync(join(root, 'assets'))) cpSync(join(root, 'assets'), join(dist, 'assets'), { recursive: true });

// 2. index.html с переписанным importmap
const html = readFileSync(join(root, 'index.html'), 'utf8');
const outHtml = html.replaceAll('./node_modules/three/', './vendor/three/');
if (outHtml === html) {
  console.error('В index.html не найден importmap на ./node_modules/three/');
  process.exit(1);
}
writeFileSync(join(dist, 'index.html'), outHtml);

// 3. Обход графа импортов и копирование нужных модулей three
const importRe = /(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

function resolveSpecifier(spec, fromFile) {
  if (spec === 'three') return join(threeRoot, 'build', 'three.module.js');
  if (spec.startsWith('three/addons/')) return join(threeRoot, 'examples', 'jsm', spec.slice('three/addons/'.length));
  if (spec.startsWith('.')) return resolve(dirname(fromFile), spec);
  throw new Error(`Неизвестный импорт "${spec}" в ${relative(root, fromFile)}`);
}

const seen = new Set();
const queue = srcFiles.filter((f) => f.endsWith('.js')).map((f) => join(root, 'src', f));
let vendorBytes = 0;

while (queue.length) {
  const file = queue.shift();
  if (seen.has(file)) continue;
  seen.add(file);
  if (!existsSync(file)) throw new Error(`Файл не найден: ${relative(root, file)}`);
  const code = readFileSync(file, 'utf8');
  if (file.startsWith(threeRoot)) {
    const target = join(vendorRoot, relative(threeRoot, file));
    mkdirSync(dirname(target), { recursive: true });
    cpSync(file, target);
    vendorBytes += statSync(file).size;
  }
  // комментарии убираем: в JSDoc three есть примеры import, их обходить не нужно
  const bare = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const m of bare.matchAll(importRe)) {
    const spec = m[1] || m[2] || m[3];
    queue.push(resolveSpecifier(spec, file));
  }
}

// 4. Лицензия three.js (MIT) рядом с модулями и отключение Jekyll
cpSync(join(threeRoot, 'LICENSE'), join(vendorRoot, 'LICENSE'));
writeFileSync(join(dist, '.nojekyll'), '');

const vendorFiles = [...seen].filter((f) => f.startsWith(threeRoot)).map((f) => relative(threeRoot, f).replaceAll('\\', '/'));
console.log(`three ${JSON.parse(readFileSync(join(threeRoot, 'package.json'), 'utf8')).version}: ${vendorFiles.length} модулей, ${(vendorBytes / 1024 / 1024).toFixed(2)} МБ`);
for (const f of vendorFiles.sort()) console.log(`  vendor/three/${f}`);
console.log(`Сборка готова: ${relative(process.cwd(), dist) || 'dist'}/`);
