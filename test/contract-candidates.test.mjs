import test from 'node:test';
import assert from 'node:assert/strict';
import {contractCandidates} from '../scripts/contract-candidates.mjs';
import {combine} from '../scripts/cross-platform-impact.mjs';
const sources={
 'app/Client.kt':'val url = "$base/api/v1/book"; val method = "POST"',
 'backend/app/api/v1/book/route.ts':'export async function GET(){ return sql\x60SELECT * FROM bookings\x60; }',
 'backend/migrations/001.sql':'CREATE TABLE bookings (id integer);'
};
const files=Object.keys(sources),read=f=>sources[f];
test('interpolated base URL produces endpoint candidate',()=>{
 const r=contractCandidates(files,read);
 assert.equal(r.apiEdges.length,1);
 assert.equal(r.apiEdges[0].target,files[1]);
});
test('method discrepancy is a review candidate',()=>{
 const r=contractCandidates(files,read);
 assert.deepEqual(r.routes[0].methods,['GET']);
 assert.equal(r.review[0].kind,'method-review');
});
test('tagged PostgreSQL query links migration',()=>{
 const r=contractCandidates(files,read);
 assert.equal(r.databaseEdges[0].target,files[2]);
 assert.equal(r.databaseEdges[0].table,'bookings');
});
test('migration change propagates to backend and mobile',()=>{
 const r=combine(files,read,[files[2]]);
 assert.deepEqual(r.impact.affected,[...files].sort());
 assert.equal(r.impact.complete,false);
});
test('unreadable file is reported',()=>{
 assert.deepEqual(contractCandidates(['bad.kt'],()=>{throw Error()}).skipped,['bad.kt']);
});
