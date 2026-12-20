import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnose} from '../src/diagnosis.mjs';
test('triage traces cycles, ranks findings and does not claim verification',()=>{
 const r=diagnose({coverage:{complete:true},findings:[{type:'no-test-command',file:'package.json',line:1},{type:'dynamic-sql',file:'db.js',line:3}],edges:[{file:'api.js',target:'db.js'},{file:'db.js',target:'api.js'},{file:'test/api.test.js',target:'api.js'}]});
 assert.equal(r.issues[0].type,'dynamic-sql');assert.equal(r.issues[0].affectedCount,3);assert.deepEqual(r.issues[0].suggestedTests,['test/api.test.js']);assert.equal(r.verification,'not-run');assert.equal(r.complete,true);
});
test('caps results and preserves incomplete coverage',()=>{
 const report={coverage:{complete:false},findings:[{type:'unsafe-html',file:'a.js',line:1}],edges:[]};
 assert.equal(diagnose(report).complete,false);assert.equal(diagnose(report,{limit:0}).issues.length,0);
});
