import test from 'node:test';
import assert from 'node:assert/strict';
import { architecture, impact } from '../src/architecture.mjs';

const analyze = (input, opts) => architecture(Object.keys(input), (path) => input[path], opts);

test('links imports through cycles, TS rewrites, test paths and nested manifests', () => {
  const report = analyze({
    'package.json': '{}',
    'app/package.json': '{"dependencies":{"react":"1.0"},"scripts":{"test":"test"}}',
    'app/main.ts': "import './api/index.js'; import React from 'react';",
    'app/api/index.ts': "export * from '../main'; router.get('/test', handle);",
    'app/test/api.test.ts': "import '../main';",
    'app/other.ts': "import './missing';",
  });
  assert.equal(report.summary.entryCandidates, 2);
  assert.equal(report.summary.testLinkedEntries, 2);
  assert.equal(report.edges.find((e) => e.kind === 'uses').target, 'app/package.json');
  assert.deepEqual(report.findings.map((f) => f.type).sort(), [
    'no-test-command',
    'unresolved-import',
  ]);
});

test('matches table reads and writes to DDL and omits literals and comments', () => {
  const report = analyze({
    'schema.sql':
      '-- CREATE TABLE ghost (id TEXT);\nCREATE TABLE IF NOT EXISTS invoices (id TEXT);',
    'billing.mjs': [
      "// router.get('/comment',handler)",
      'const sample="app.post(\'/fake\',fn)";',
      "db.prepare('SELECT id FROM invoices WHERE x=123');",
      'db.prepare(`UPDATE invoices SET x=45`);',
      "router.post('/billing-secret',checkout);",
      "const token='do-not-store';",
    ].join('\n'),
    '.env': 'extra-secret',
    'dist/server.js': 'bad syntax',
  });
  assert.equal(report.summary.declaredTables, 1);
  assert.deepEqual(report.edges.map((e) => [e.kind, e.line, e.targetLine]).sort(), [
    ['reads', 3, 2],
    ['writes', 4, 2],
  ]);
  assert.deepEqual(report.signals, [
    { file: 'billing.mjs', line: 5, kind: 'route', method: 'POST' },
  ]);
  assert.doesNotMatch(JSON.stringify(report), /secret|do-not-store|SELECT id|\/fake/);
  assert.equal(report.summary.testLinkedEntries, 0);
});

test('recognizes Next route exports and does not execute the analyzed source', () => {
  const report = analyze({
    'src/app/orders/route.ts': "throw Error('never run'); export async function POST() {}",
  });
  assert.equal(report.signals[0].method, 'POST');
  assert.equal(report.findings[0].type, 'unlinked-entry');
});

test('reports partial coverage for invalid, oversized, capped and excluded input', () => {
  const report = analyze(
    { 'a.ts': 'const =', 'b.ts': 'x'.repeat(200), 'c.ts': 'const c=1', 'package.json': '{}' },
    { maxFile: 30, maxFiles: 2 },
  );
  assert.equal(report.coverage.complete, false);
  assert.deepEqual(
    [report.coverage.invalid, report.coverage.oversized, report.coverage.budgetSkipped],
    [1, 1, 1],
  );
  assert.equal(
    analyze({ 'a.js': "router.get('/a',fn)" }, { maxEvidence: 0 }).coverage.complete,
    false,
  );
  assert.equal(analyze({ 'package.json': '{' }).findings[0].type, 'invalid-manifest');
});

test('maps a generated dependency without treating it as a tracked input', () => {
  const report = analyze(
    { 'src/app.mjs': "import x from '../.cto/report.json';" },
    { generated: ['.cto/report.json'] },
  );
  assert.equal(report.summary.files, 1);
  assert.equal(report.edges[0].target, '.cto/report.json');
  assert.deepEqual(report.findings, []);
});

test('change impact follows a database declaration up through handlers to tests', () => {
  const report = analyze({
    'db/orders.sql': 'CREATE TABLE orders (id TEXT);',
    'src/store.js': "db.prepare('SELECT id FROM orders');",
    'src/http.js': "import './store.js'; router.post('/a',handler);",
    'test/http.test.js': "import '../src/http.js';",
    'test/unrelated.test.js': "import 'node:test';",
  });
  const affected = impact(report, ['db/orders.sql']);
  assert.deepEqual(affected.suggestedTests, ['test/http.test.js']);
  assert.equal(affected.signals[0].method, 'POST');
  assert.equal(affected.affected.length, 4);
});

test('detects security candidates without exporting literal values', () => {
 const report=analyze({'src/a.js': "eval(input); db.prepare(`SELECT * FROM t WHERE id=${input}`); el.innerHTML=input; const example='private-value';", 'test/a.test.js':"import '../src/a.js';"});
 assert.deepEqual(report.diagnosis.issues.map(i=>i.type).sort(),['dynamic-code-execution','dynamic-sql','unsafe-html']);
 assert.doesNotMatch(JSON.stringify(report),/private-value|SELECT \*/);
 assert.equal(report.diagnosis.issues[0].status,'needs-verification');
});
