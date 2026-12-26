import test from 'node:test';
import assert from 'node:assert/strict';
import {classify} from '../scripts/cross-platform-inventory.mjs';
import {mapLinks} from '../scripts/cross-platform-links.mjs';
test('Android variant tests are classified correctly',()=>{
 const files=['app/src/testSandbox/java/DemoTest.kt','app/src/androidTestDebug/java/Ui.kt','app/src/main/java/Ui.kt'];
 assert.deepEqual(classify(files).evidence.map(e=>e.test),[true,true,false]);
});
test('literal API reference maps to exact backend route',()=>{
 const files=['app/Client.kt','backend/app/api/v1/book/route.ts'];
 const r=mapLinks(files,()=> 'val endpoint = "/api/v1/book"');
 assert.equal(r.edges.length,1);
 assert.equal(r.edges[0].to,files[1]);
 assert.equal(r.edges[0].line,1);
});
test('unmatched endpoints remain candidates, not defects',()=>{
 const r=mapLinks(['app/Client.kt'],()=> 'val endpoint = "/api/v1/unknown"');
 assert.equal(r.edges.length,0);assert.equal(r.unmatched.length,1);
});
test('unreadable sources are reported as skipped',()=>{
 const r=mapLinks(['app/Client.kt'],()=>{throw Error('unavailable')});
 assert.deepEqual(r.skipped,['app/Client.kt']);
});
test('ambiguous routes are not linked',()=>{
 const r=mapLinks(['app/Client.kt','a/app/api/book/route.ts','b/app/api/book/route.ts'],()=> 'val endpoint = "/api/book"');
 assert.equal(r.edges.length,0);assert.equal(r.unmatched[0].reason,'ambiguous');
});
