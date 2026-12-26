import {test} from 'node:test';
import assert from 'node:assert/strict';
import {aiRepairPipeline} from '../scripts/ai-repair-pipeline.mjs';
const base='a'.repeat(40),head='b'.repeat(40);
function fixture(status='passed'){
 const calls=[];
 const rule={id:'booking',version:1,paths:['src/booking.js']};
 return {calls,args:{incident:{commit:base,ruleId:rule.id,version:1,description:'Boundary failure'},baseline:{commit:base,results:[{ruleId:rule.id,version:1,status:'failed'}]},approvedRules:[rule],path:'src/booking.js',
 readSource:async input=>{calls.push('read');assert.equal(input.base,base);return 'return start <= end;'},
 complete:async()=>{calls.push('model');return JSON.stringify({search:'<=',replacement:'<'});},
 stage:async input=>{calls.push('stage');assert.equal(input.replacement,'return start < end;');return {base,commit:head};},
 verify:async input=>{calls.push('verify');assert.equal(input.head,head);return {commit:head,recommendation:'eligible-for-review',results:[{ruleId:rule.id,version:1,status}]};},
 publishDraft:async input=>{calls.push('publish');assert.equal(input.draft,true);return {number:1,draft:true};}}};
}
test('verified candidate reaches draft adapter only after verification',async()=>{
 const {args,calls}=fixture();const result=await aiRepairPipeline(args);
 assert.equal(result.status,'awaiting-founder-review');assert.equal(result.automaticMerge,false);
 assert.deepEqual(calls,['read','model','stage','verify','publish']);
});
test('failed verification never publishes',async()=>{
 const {args,calls}=fixture('failed');assert.equal((await aiRepairPipeline(args)).status,'blocked');assert.ok(!calls.includes('publish'));
});
test('unapproved path never reaches model',async()=>{
 const {args,calls}=fixture();args.path='src/other.js';await assert.rejects(aiRepairPipeline(args));assert.deepEqual(calls,[]);
});
test('no original failure prevents generation',async()=>{
 const {args,calls}=fixture();args.baseline.results=[];await assert.rejects(aiRepairPipeline(args));assert.deepEqual(calls,[]);
});
