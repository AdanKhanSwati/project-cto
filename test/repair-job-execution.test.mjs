import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {enqueueRepairJob} from '../src/repair-jobs.mjs';
import {executeReviewJob} from '../scripts/repair-job-execution.mjs';
test('queued regression reaches review only once with trusted fixture adapters',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
 for(const file of ['repository-monitor','repair-jobs'])sql.exec(readFileSync(new URL('../db/'+file+'.sql',import.meta.url),'utf8'));
 const db={prepare(q){return {bind(...args){return {async first(){return sql.prepare(q).get(...args)},async run(){return {success:true,meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}}}}}};
 const repository='AdanKhanSwati/project-cto',branch='main',baseline='a'.repeat(40),head='b'.repeat(40),candidate='c'.repeat(40),event_key=JSON.stringify([repository,branch,baseline,head]);
 const event={repository,branch,baseline,head,event_key,status:'verification-required'};
 sql.prepare('INSERT INTO repository_monitor_events(event_key,repository,branch,baseline,head,status,changed_json) VALUES (?,?,?,?,?,?,?)').run(event_key,repository,branch,baseline,head,event.status,'[]');
 const {key}=await enqueueRepairJob(db,event,{commit:head,ruleId:'booking',version:1});
 let staged=0,generated=0;
 const args={db,key,approvedRules:[{id:'booking',version:1}],verify:async({head:revision})=>({commit:revision,recommendation:revision===candidate?'eligible-for-review':'blocked',results:[{ruleId:'booking',version:1,status:revision===candidate?'passed':'failed'}]}),generate:async()=>{generated++;return {base:head,commit:candidate}},stage:async p=>{assert.equal(p.head,candidate);assert.equal(p.draft,true);staged++;return {local:true}}};
 const results=await Promise.all([executeReviewJob(args),executeReviewJob(args)]);
 assert.equal(results.filter(r=>r.status==='awaiting-founder-review').length,1);
 assert.equal(staged,1);assert.equal(generated,1);
 assert.equal(sql.prepare('SELECT status FROM repair_jobs').get().status,'review-required');
 assert.equal((await executeReviewJob(args)).status,'not-queued');
 }finally{sql.close()}
});
