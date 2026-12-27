import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedRepairSession} from '../scripts/verified-repair-session.mjs';
const source='const n = 1;';
function config(mode){
 return {revision:'a'.repeat(40),source,failure:'expected 2',checkIds:['defect','regression'],alternatives:[{search:'1',replacement:'2'}],complete:async()=>{throw Error('offline');},verify:async r=>({revision:r.revision,sourceHash:mode==='stale'&&r.source!==source?'bad':r.sourceHash,checks:[{id:'defect',status:r.source===source&&mode!=='no-failure'?'failed':'passed'},{id:'regression',status:mode==='regression'&&r.source!==source?'failed':'passed'}]})};
}
test('verified candidate reaches review',async()=>assert.equal((await verifiedRepairSession(config('normal'))).status,'awaiting-review'));
test('healthy baseline prevents repair',async()=>assert.equal((await verifiedRepairSession(config('no-failure'))).status,'baseline-not-established'));
test('stale evidence rejected',async()=>assert.equal((await verifiedRepairSession(config('stale'))).status,'escalated'));
test('regression rejected',async()=>assert.equal((await verifiedRepairSession(config('regression'))).status,'escalated'));
