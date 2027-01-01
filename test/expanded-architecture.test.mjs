import test from 'node:test';
import assert from 'node:assert/strict';
import {classify} from '../scripts/cross-platform-inventory.mjs';
import {combine} from '../scripts/cross-platform-impact.mjs';
const sources={
 'backend/package.json':JSON.stringify({scripts:{test:'node --test'}}),
 'backend/tsconfig.json':JSON.stringify({compilerOptions:{paths:{'@/*':['./src/*']}}}),
 'backend/app/api/book/route.ts':"import { lookup } from '@/lookup'; export function GET(){return lookup();}",
 'backend/src/lookup.ts':'export function lookup(){return sql()`SELECT * FROM bookings`;}',
 'backend/migrations/001.sql':'CREATE TABLE bookings (id integer);',
 'backend/test/lookup.test.mjs':"import '../src/lookup.ts';",
 'app/Client.kt':'val url = "/api/book"'
};
const files=Object.keys(sources);
test('inventory includes manifests, configs, styles and module tests',()=>{
 const r=classify([...files,'backend/app/style.css','backend/test/other.test.cjs']);
 assert.equal(r.coverage.eligible,files.length+2);
 assert.equal(r.evidence.filter(e=>e.test).length,2);
});
test('explicit alias and SQL factory propagate migration impact',()=>{
 const r=combine(files,f=>sources[f],['backend/migrations/001.sql']);
 assert.ok(r.backend.edges.some(e=>e.file==='backend/app/api/book/route.ts'&&e.target==='backend/src/lookup.ts'));
 assert.ok(r.contracts.databaseEdges.some(e=>e.table==='bookings'));
 assert.ok(r.impact.affected.includes('app/Client.kt'));
 assert.ok(r.impact.suggestedTests.includes('backend/test/lookup.test.mjs'));
 assert.equal(r.impact.complete,false);
 assert.equal(r.backend.summary.manifests,1);
});
test('unknown relative import remains an unverified finding',()=>{
 const r=combine(['backend/main.ts'],()=>"import './missing';");
 assert.ok(r.backend.findings.some(f=>f.type==='unresolved-import'));
 assert.equal(r.backend.diagnosis.verification,'not-run');
});
