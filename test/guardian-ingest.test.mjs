import test from 'node:test';
import assert from 'node:assert/strict';
import {recordVerification} from '../src/guardian-ingest.mjs';
const rule={id:'booking',version:1,priority:'critical',paths:['app']};
const commit='a'.repeat(40);
function fixture(){
 const writes=[];
 const db={prepare(sql){return {bind(...args){return {sql,args,async first(){return args[0]==='p'&&args[1]==='o'?{id:'p',repository:'example/app'}:null},async all(){assert.deepEqual(args,['o','p']);return {results:[{payload_json:JSON.stringify(rule)}]}}}}}},async batch(rows){writes.push(...rows)}};
 return {db,writes};
}
const input={ownerId:'o',projectId:'p',repository:'example/app',commit,changed:['app'],runId:'12345678-1234-1234-1234-123456789abc'};
test('failure records assessment and incident in one batch',async()=>{
 const {db,writes}=fixture();
 const result=await recordVerification(db,{...input,evidence:[{ruleId:'booking',version:1,commit,outcome:'failed'}]});
 assert.equal(result.recommendation,'block');
 assert.deepEqual(writes.map(w=>w.args[3]),['assessment','incident']);
 assert.equal(JSON.parse(writes[1].args[4]).ruleId,'booking');
});
test('wrong owner or repository writes nothing',async()=>{
 const {db,writes}=fixture();
 for(const extra of [{ownerId:'other'},{repository:'other/app'}])await assert.rejects(recordVerification(db,{...input,...extra,evidence:[]}),/Project unavailable/);
 assert.equal(writes.length,0);
});
test('missing evidence records review, not success',async()=>{
 const {db,writes}=fixture();
 assert.equal((await recordVerification(db,{...input,evidence:[]})).recommendation,'review');
 assert.equal(writes.length,1);
});
