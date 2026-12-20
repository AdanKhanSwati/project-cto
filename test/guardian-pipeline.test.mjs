import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {runGuardianPipeline} from '../scripts/guardian-pipeline.mjs';
test('real git revision flows through trusted runner adapter into incident batch',async()=>{
 const cwd=mkdtempSync(join(tmpdir(),'guardian-pipeline-'));
 try{
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 git('init');git('config','user.email','fixture@example.invalid');git('config','user.name','Fixture');
 writeFileSync(join(cwd,'booking.js'),'baseline');git('add','.');git('commit','-m','baseline');const base=git('rev-parse','HEAD');
 writeFileSync(join(cwd,'booking.js'),'candidate');git('add','.');git('commit','-m','candidate');const head=git('rev-parse','HEAD');
 const rule={id:'booking',version:1,priority:'critical',paths:['booking.js']};
 const writes=[];
 const db={prepare(sql){return {bind(...args){return {args,async first(){return {id:'p',repository:'fixture/app'}},async all(){return {results:[{payload_json:JSON.stringify(rule)}]}}}}}},async batch(rows){writes.push(...rows)}};
 const result=await runGuardianPipeline({db,ownerId:'o',projectId:'p',repository:'fixture/app',base,head,cwd,policy:{repository:'fixture/app',rules:[{...rule,impact:'Booking unavailable',repair:'Restore booking',runtime:'fixture',checks:['booking']}]},run:async request=>({...request,results:[{id:'booking',status:'failed'}]})});
 assert.equal(result.commit,head);assert.equal(result.recommendation,'block');assert.deepEqual(writes.map(w=>w.args[3]),['assessment','incident']);
 }finally{rmSync(cwd,{recursive:true,force:true})}
});
