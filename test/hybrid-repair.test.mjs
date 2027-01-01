import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hybridRepair} from '../scripts/hybrid-repair.mjs';
const source='a < b',edit={search:'<',replacement:'>'};
const base={source,failure:'Incorrect ordering',complete:async()=>JSON.stringify(edit),verify:async({candidate})=>({baselineFailed:true,regressionsPassed:true,candidate})};
test('deterministic repair avoids AI inference',async()=>{
 const r=await hybridRepair({...base,alternatives:[edit],complete:async()=>{assert.fail('AI must not run')}});
 assert.equal(r.origin,'deterministic');assert.equal(r.status,'awaiting-review');
});
test('duplicate rejected candidates are not verified again',async()=>{
 let calls=0;
 const r=await hybridRepair({...base,alternatives:[edit],verify:async()=>{calls++;return {baselineFailed:true,regressionsPassed:false}}});
 assert.equal(calls,1);assert.equal(r.status,'escalated');
 assert.equal(r.history.filter(x=>x.status==='duplicate').length,3);
});
for(const evidence of [{baselineFailed:false,regressionsPassed:true,candidate:'a > b'},{baselineFailed:true,regressionsPassed:true,candidate:'wrong'},{baselineFailed:true,regressionsPassed:false,candidate:'a > b'}]){
 test('reject incomplete or mismatched evidence '+JSON.stringify(evidence),async()=>{
 const r=await hybridRepair({...base,verify:async()=>evidence});assert.equal(r.status,'escalated');
 });
}
test('verification outage cannot approve a repair',async()=>{
 const r=await hybridRepair({...base,verify:async()=>{throw Error('offline')}});assert.equal(r.status,'escalated');
});
