import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.mjs';
const env = (n) => ({ DB: { prepare: () => ({ first: async () => ({ n }) }) } });
test('healthy schema', async () => {
  const r = await worker.fetch(new Request('https://example.test/health'), env(6));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).database, 'ready');
});
test('incomplete schema', async () => {
  const r = await worker.fetch(new Request('https://example.test/health'), env(5));
  assert.equal(r.status, 503);
});
test('database unavailable', async () => {
  const r = await worker.fetch(new Request('https://example.test/health'), {});
  assert.equal(r.status, 503);
});
test('deny unimplemented customer routes', async () => {
  const r = await worker.fetch(new Request('https://example.test/projects'), env(5));
  assert.equal(r.status, 403);
});

test('preview denies privileged routes even with auth enabled', async () => {
  for (const path of ['/internal/analysis','/auth/github','/auth/github/callback','/dashboard','/logout']) {
    const r = await worker.fetch(new Request('https://preview.example.test'+path), {AUTH_ENABLED:'true', INTERNAL_ANALYSIS_ENABLED:'true'});
    assert.equal(r.status,403,path);
  }
});
