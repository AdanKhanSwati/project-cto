import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {recoverInterruptedReview} from '../scripts/repair-recovery.mjs';
test('recovery requires stopped worker and matching claim, never requeues',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
 sql.exec("CREATE TABLE repair_jobs(job_key TEXT PRIMARY KEY,status TEXT,claim_token TEXT,updated_at TEXT); INSERT INTO repair_jobs VALUES ('job','diagnosing','token',CURRENT_TIMESTAMP)");
 const db={prepare(q){return {bind(...args){return {async run(){return {success:true,meta:{changes:Number(sql.prepare(q).run(...args).changes)}};}};}};}};
 const args={key:'job',token:'token',workerStopped:true,reason:'Operator confirmed exit'};
 await assert.rejects(()=>recoverInterruptedReview(db,{...args,workerStopped:false}));
 await assert.rejects(()=>recoverInterruptedReview(db,{...args,token:'stale'}));
 assert.equal(sql.prepare('SELECT status FROM repair_jobs').get().status,'diagnosing');
 assert.deepEqual(await recoverInterruptedReview(db,args),{status:'blocked',automaticRetry:false});
 assert.deepEqual({...sql.prepare('SELECT status,claim_token FROM repair_jobs').get()},{status:'blocked',claim_token:null});
 await assert.rejects(()=>recoverInterruptedReview(db,args));
 }finally{sql.close();}
});
