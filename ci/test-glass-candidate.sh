#!/usr/bin/env bash
set -uo pipefail

glass_dir="$1"
result=0
if node ci/glass-ota-browser.mjs "$glass_dir/public" "$glass_dir/candidate"; then
  touch ci-out/ota-smoke.ok
else
  result=1
fi
node ci/rules-test.mjs || result=1
node ci/db-test.mjs || result=1
node ci/st.mjs || result=1
node ci/verdict.mjs || result=1

# Le parcours historique rapporte aussi des assertions aux libellés sans numéro de version.
# L'absence de la ligne finale signifie que l'ensemble du parcours n'a pas été exécuté.
node --input-type=module <<'JS' || result=1
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lines = readFileSync('ci-out/log.txt', 'utf8').split('\n').filter(Boolean);
assert.match(lines.at(-1) || '', /^errors \[/, 'Fin du parcours navigateur absente');
const failures = lines.filter(line => {
  const match = line.match(/^(?:errors\b.*|Gestion .*errors) (\[(?:".*")?\])$/);
  return match && JSON.parse(match[1]).length > 0;
});
assert.deepEqual(failures, [], 'Assertions et erreurs navigateur');
JS
exit "$result"
