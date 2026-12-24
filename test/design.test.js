import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('sovelluksen tyylit vastaavat design-systeemiä, ja tekstit erottuvat kaikissa teemoissa', () => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL('../design/build.mjs', import.meta.url)), '--check'], { encoding: 'utf8' });
  assert.equal(status, 0, stdout.split('\n').filter((l) => l.startsWith('ALLE')).join('\n') + stderr);
});
