// Exercise the bundled Worker against workerd and ephemeral D1. No external calls.
import { generateKeyPairSync, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare';

if (process.argv.includes('--preflight')) {
  const { build } = await import('esbuild');
  await build({
    entryPoints: ['src/release.mjs'],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    outfile: '.cto/preflight.js',
  });
}
const report = JSON.parse(readFileSync('.cto/report.json'));
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const secret = crypto.randomUUID();
const token = crypto.randomUUID();
const origin = 'https://project-cto.auxwork3.workers.dev';
const repo = '/repos/AdanKhanSwati/project-cto';
const tree = 'a'.repeat(40);
let head = report.commit;
let mode = 'normal';
const calls = [];
async function github(req) {
  const url = new URL(req.url);
  assert.equal(url.origin, 'https://api.github.com');
  calls.push(url.pathname);
  const auth = req.headers.get('authorization');
  if (url.pathname === '/app/installations/7/access_tokens') {
    assert.equal(req.method, 'POST');
    const [header, payload, sig] = auth.slice(7).split('.');
    assert.ok(
      verify(
        'RSA-SHA256',
        Buffer.from(header + '.' + payload),
        publicKey,
        Buffer.from(sig, 'base64url'),
      ),
    );
    assert.equal(JSON.parse(Buffer.from(payload, 'base64url')).iss, '123');
    assert.deepEqual(await req.json(), {
      repositories: ['project-cto'],
      permissions: { contents: 'read' },
    });
    if (mode === 'redirect')
      return new Response(null, {
        status: 302,
        headers: { location: 'https://example.invalid/no' },
      });
    return Response.json({ token });
  }
  assert.ok(auth === 'Bearer ' + token);
  if (url.pathname === repo) return Response.json({ default_branch: 'main' });
  if (url.pathname === repo + '/commits/main')
    return Response.json({ sha: head, commit: { tree: { sha: tree } } });
  assert.equal(url.pathname, repo + '/git/trees/' + tree);
  assert.equal(url.search, '?recursive=1');
  return Response.json({
    truncated: false,
    tree: [{ type: 'blob', mode: '100644', path: 'package.json' }],
  });
}
const mf = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    scriptPath: process.argv.includes('--preflight') ? '.cto/preflight.js' : '.cto/dist/release.js',
    compatibilityDate: '2026-12-16',
    d1Databases: ['DB'],
    outboundService: github,
    bindings: {
      INTERNAL_ANALYSIS_ENABLED: 'true',
      INTERNAL_ANALYSIS_SECRET: secret,
      GITHUB_APP_ID: '123',
      GITHUB_APP_INSTALLATION_ID: '7',
      GITHUB_APP_PRIVATE_KEY: privateKey.export({ format: 'pem', type: 'pkcs8' }),
    },
  }),
);
const scan = (auth = secret) =>
  mf.dispatchFetch(origin + '/internal/analysis', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + auth },
  });
try {
  const db = await mf.getD1Database('DB');
  for (const file of ['schema', 'sessions', 'internal-scans', 'guardian'])
    await db.exec(file === 'guardian'
      ? readFileSync('db/guardian.sql', 'utf8').replace(/\s*\n\s*/g, ' ').replace(/;\s*/g, ';\n').trim()
      : readFileSync('db/' + file + '.sql', 'utf8'));
  for (const path of ['/internal/analysis','/auth/github','/dashboard','/logout']) {
    const response = await mf.dispatchFetch('https://preview.example.test'+path);
    assert.equal(response.status,403,path);
  }
  assert.equal(calls.length,0);
  const health = await (await mf.dispatchFetch(origin + '/health')).json();
  assert.equal(health.database, 'ready');
  assert.equal(health.revision, head.slice(0, 12));
  assert.equal((await mf.dispatchFetch(origin + '/auth/github')).status, 503);
  assert.equal((await scan('wrong')).status, 401);
  assert.equal(calls.length, 0);
  mode = 'redirect';
  const blocked = await (await scan()).json();
  assert.equal(blocked.upstreamStatus, 302);
  assert.equal(calls.length, 1);
  mode = 'normal';
  const worker = await mf.getWorker();
  const tick = () => worker.scheduled({ cron: '17 * * * *', scheduledTime: Date.now() });
  const count = async () =>
    (await db.prepare('SELECT COUNT(*) AS n FROM internal_scans').first()).n;
  const current = head;
  head = 'c'.repeat(40);
  await tick();
  assert.equal(await count(), 0);
  head = current;
  await tick();
  assert.equal(await count(), 1);
  const row = await db.prepare('SELECT * FROM internal_scans').first();
  assert.equal(row.commit_sha, head);
  assert.deepEqual(JSON.parse(row.report_json).analysis, report);
  for (const value of [secret, token, 'BEGIN PRIVATE KEY'])
    assert.ok(!row.report_json.includes(value));
  const before = calls.length;
  await tick();
  assert.equal(calls.length, before);
  assert.equal((await (await scan()).json()).status, 'unchanged');
  assert.equal(await count(), 1);
  head = 'b'.repeat(40);
  const race = await (await scan()).json();
  assert.equal(race.analysis, null);
  assert.equal(race.status, 'stored');
  assert.equal(await count(), 2);
  await db.exec('DROP TABLE internal_scans;');
  assert.equal((await mf.dispatchFetch(origin + '/health')).status, 503);
  const failed = await scan();
  assert.equal(failed.status, 502);
  assert.deepEqual(await failed.json(), { error: 'Analysis failed', stage: 'database-storage' });
  console.log(
    'Worker integration passed: readiness, closed login, authorization, redirects, signed GitHub fixture, scheduled D1 write, deduplication and revision mismatch.',
  );
} finally {
  await mf.dispose();
}
