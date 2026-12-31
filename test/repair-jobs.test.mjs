import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {enqueueRepairJob,claimRepairJob,finishRepairReview} from '../src/repair-jobs.mjs';
test('persistent queue SQL deduplicates and fences claims',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
 sql.exec(readFileSync(new URL('../db/repository-monitor.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../db/repair-jobs.sql',import.meta.url),'utf8'));
 const db={prepare(query){return {bind(...args){return {async run(){return {success:true,meta:{changes:Number(sql.prepare(query).run(...args).changes)}};}};}};}};
 const repository='AdanKhanSwati/project-cto',branch='main',baseline='a'.repeat(40),head='b'.repeat(40),event_key=JSON.stringify([repository,branch,baseline,head]);
 const event={repository,branch,baseline,head,event_key,status:'verification-required'};
 sql.prepare('INSERT INTO repository_monitor_events(event_key,repository,branch,baseline,head,status,changed_json) VALUES (?,?,?,?,?,?,?)').run(event_key,repository,branch,baseline,head,event.status,'[]');
 const incident={commit:head,ruleId:'booking',version:1};
 const jobs=await Promise.all([enqueueRepairJob(db,event,incident),enqueueRepairJob(db,event,incident)]);
 assert.equal(jobs.filter(j=>j.inserted).length,1);
 const key=jobs[0].key;
 const claims=await Promise.all([claimRepairJob(db,key),claimRepairJob(db,key)]);
 assert.equal(claims.filter(Boolean).length,1);
 await assert.rejects(()=>finishRepairReview(db,key,'wrong','review-required'));
 await finishRepairReview(db,key,claims.find(Boolean),'review-required');
 assert.equal(await claimRepairJob(db,key),null);
 assert.equal(sql.prepare('SELECT status FROM repair_jobs').get().status,'review-required');
 }finally{sql.close();}
});
