import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifiedAiRepair} from '../scripts/verified-ai-repair.mjs';
test('real revisions flow from original failure to reviewed candidate',async()=>{
 const cwd=mkdtempSync(join(tmpdir(),'cto-e2e-'));
 try{
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
 git('init');git('config','user.name','Test');git('config','user.email','test@example.invalid');
 writeFileSync(join(cwd,'booking.js'),'export const overlaps = (start,end) => start < end;\n');
 git('add','.');git('commit','-m','original');const baselineParent=git('rev-parse','HEAD');
 writeFileSync(join(cwd,'booking.js'),'export const overlaps = (start,end) => start <= end;\n');
 git('add','.');git('commit','-m','regression');const base=git('rev-parse','HEAD');
 const repository='fixture/booking',rule={id:'booking',version:1,priority:'critical',paths:['booking.js'],impact:'Booking boundary',repair:'Restore strict comparison',runtime:'static-fixture',checks:['boundary']};
 let published=false;
 const result=await verifiedAiRepair({cwd,repository,policy:{repository,rules:[rule]},incident:{commit:base,ruleId:'booking',version:1},path:'booking.js',baselineParent,
 complete:async()=>JSON.stringify({search:'<=',replacement:'<'}),
 run:async request=>({...request,results:[{id:'boundary',status:git('show',request.commit+':booking.js')==='export const overlaps = (start,end) => start < end;'?'passed':'failed'}]}),
 publishDraft:async proposal=>{assert.equal(git('rev-parse',proposal.head+'^'),base);published=true;return {draft:true};}});
 assert.equal(result.status,'awaiting-founder-review');assert.equal(published,true);assert.equal(git('rev-parse','HEAD'),base);
 }finally{rmSync(cwd,{recursive:true,force:true});}
});
