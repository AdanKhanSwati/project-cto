import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.mjs';
const env = (n) => ({ DB: { prepare: () => ({ first: async () => ({ n }) }) } });
test('healthy schema', async () => {
  const r = await worker.fetch(new Request('https://example.test/health'), env(5));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).database, 'ready');
});
test('incomplete schema', async () => {
  const r = await worker.fetch(new Request('https://example.test/health'), env(4));
  assert.equal(r.status, 503);
});
test('database unavailable', async () => {
  const r = await worker.fetch(new Request('https://example.test/health'), {});
  assert.equal(r.status, 503);
});
test('deny unimplemented customer routes', async () => {
  const r = await worker.fetch(new Request('https://example.test/projects'), env(5));
  assert.equal(r.status, 404);
});
