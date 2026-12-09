// Публикация на GitHub Pages: собирает dist/ и выкладывает его в ветку gh-pages репозитория origin.
// Ветка gh-pages содержит только сборку и каждый раз перезаписывается целиком.
// Дополнительные строки сообщения коммита можно передать аргументами: npm run deploy -- "строка"
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' }).trim();

const remote = run('git', ['remote', 'get-url', 'origin']);
const sha = run('git', ['rev-parse', '--short', 'HEAD']);
const dirty = run('git', ['status', '--porcelain']);
if (dirty) console.warn('Внимание: в рабочем дереве есть незакоммиченные изменения — они тоже попадут в сборку.');
const name = run('git', ['config', 'user.name']);
const email = run('git', ['config', 'user.email']);

execFileSync(process.execPath, [join(root, 'scripts', 'build.mjs')], { cwd: root, stdio: 'inherit' });

rmSync(join(dist, '.git'), { recursive: true, force: true });
run('git', ['init', '-q', '-b', 'gh-pages'], dist);
run('git', ['config', 'user.name', name], dist);
run('git', ['config', 'user.email', email], dist);
run('git', ['add', '-A'], dist);
const message = [`Deploy main@${sha}`, '', ...process.argv.slice(2)].join('\n').trim();
run('git', ['commit', '-q', '-m', message], dist);
console.log(`Отправляю сборку в ${remote} (ветка gh-pages)…`);
execFileSync('git', ['push', '--force', remote, 'gh-pages'], { cwd: dist, stdio: 'inherit' });
rmSync(join(dist, '.git'), { recursive: true, force: true });
console.log('Готово. GitHub Pages обновится через минуту-две.');
