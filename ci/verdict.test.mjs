import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./verdict.mjs', import.meta.url));

function run(log) {
  const cwd = mkdtempSync(join(tmpdir(), 'siteteam-verdict-'));
  try {
    const out = join(cwd, 'ci-out');
    mkdirSync(out);
    for (const file of ['rules-test.txt', 'db-test.txt']) {
      writeFileSync(join(out, file), 'TOUT OK — 1 vérifications\n');
    }
    writeFileSync(join(out, 'log.txt'), log + '\n');
    return spawnSync(process.execPath, [script], { cwd, encoding: 'utf8', env: {} });
  } finally {
    rmSync(cwd, { recursive: true });
  }
}

test('le rapport accepte un parcours terminé et distingue les diagnostics', () => {
  assert.equal(run('errors ["console"]\nerrors test []\nFIN PARCOURS SITETEAM').status, 0);
});

test('le rapport refuse une assertion en échec, même après une fin normale', () => {
  const result = run('FAIL assertion errors navigation mobile ["exemple"]\nFIN PARCOURS SITETEAM');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /navigation mobile/);
});

test('le rapport refuse un journal incomplet même si aucune erreur n’a encore été écrite', () => {
  const result = run('diagnostic de démarrage');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /marqueur de fin absent/);
});
