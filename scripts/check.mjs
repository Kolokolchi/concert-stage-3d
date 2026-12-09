// Проверка синтаксиса всех модулей сцены (node --check) — быстрый гейт перед запуском.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const files = ['server.mjs', ...readdirSync('src').filter((f) => f.endsWith('.js')).map((f) => join('src', f))];
let failed = 0;
for (const file of files) {
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (r.status !== 0) {
    failed++;
    console.error(`✗ ${file}\n${r.stderr}`);
  } else {
    console.log(`✓ ${file}`);
  }
}
if (failed) {
  console.error(`Ошибок: ${failed}`);
  process.exit(1);
}
console.log('Синтаксис в порядке.');
