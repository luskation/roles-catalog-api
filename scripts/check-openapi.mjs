import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Gera a spec numa pasta temporária e compara com o openapi.json versionado. Espera o build já feito (o script npm roda o build antes).
const COMMITTED = 'openapi.json';

const dir = await mkdtemp(join(tmpdir(), 'roles-openapi-'));

try {
  const generated = join(dir, COMMITTED);
  const result = spawnSync(process.execPath, ['dist/openapi.js', generated], { stdio: 'inherit' });

  if (result.status !== 0) {
    process.exitCode = 1;
  } else {
    const expected = await readFile(generated, 'utf8');
    const actual = await readFile(COMMITTED, 'utf8').catch(() => null);

    if (actual === expected) {
      process.stdout.write(`${COMMITTED} is up to date.\n`);
    } else {
      const reason = actual === null ? 'is missing' : 'is out of date';
      process.stderr.write(
        `${COMMITTED} ${reason}. Run "npm run openapi:generate" and commit it.\n`,
      );
      process.exitCode = 1;
    }
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
