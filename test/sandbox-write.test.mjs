import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

// Exercise the actual shell fragment without touching either absolute path.
const smoke = readFileSync(new URL('../scripts/sandbox-smoke.mjs', import.meta.url), 'utf8');
const [, probes] = smoke.match(/booking-ok; ([^']+); test "\$\(ls/) ?? [];
for (const writable of ['none','/candidate/new','/root-write','both']) {
  test('sandbox write probes with writable target ' + writable, {skip:process.platform==='win32'}, () => {
    assert.ok(probes);
    const script = 'touch() { [ "$writable" = both ] || [ "$1" = "$writable" ]; }; ' + probes + '; true';
    const result = spawnSync('/bin/sh',['-ec',script], {env:{writable,PATH:'/nonexistent'}});
    assert.equal(result.status, writable === 'none' ? 0 : 1);
  });
}

import { proposeWriteRepair } from '../scripts/local-write-repair.mjs';
test('offline proposal accepts only the two expected guards', () => {
  const source = '! touch /candidate/new; ! touch /root-write;';
  const response = ['```sh','if touch /candidate/new; then','exit 1','fi',
    'if touch /root-write; then','exit 1','fi','```'].join('\n');
  assert.equal(proposeWriteRepair(source, response),
    'if touch /candidate/new; then exit 1; fi; if touch /root-write; then exit 1; fi;');
  for (const invalid of ['exit 0', 'exit 1; true', 'echo ok']) {
    assert.throws(() => proposeWriteRepair(source, response.replace('exit 1', invalid)));
  }
  assert.throws(() => proposeWriteRepair(source + source, response));
});
