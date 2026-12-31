import {claimRepairJob,finishRepairReview} from '../src/repair-jobs.mjs';
import {proposeRepair} from './repair-proposal.mjs';
// Trusted host adapters only. This adapter never publishes a remote PR.
// The stage adapter must persist an immutable local proposal and verify ancestry.
export async function executeReviewJob({db,key,approvedRules,verify,generate,stage}){
 if(typeof key!=='string'||!key||!Array.isArray(approvedRules)||!approvedRules.length||![verify,generate,stage].every(x=>typeof x==='function'))throw Error('Trusted configuration required');
 const rules=structuredClone(approvedRules);
 const job=await db.prepare('SELECT job_key,revision,rule_id,rule_version,status FROM repair_jobs WHERE job_key=?').bind(key).first();
 if(!job||job.job_key!==key||job.status!=='queued')return {status:'not-queued'};
 const version=JSON.parse(job.rule_version);
 if(!rules.some(r=>r.id===job.rule_id&&r.version===version))throw Error('Approved rule missing');
 const token=await claimRepairJob(db,key);
 if(!token)return {status:'already-claimed'};
 const incident={commit:job.revision,ruleId:job.rule_id,version};
 let result;
 try{
 const baseline=await verify({head:job.revision});
 result=await proposeRepair({incident,baseline,approvedRules:rules,generate,verify,publishDraft:async proposal=>stage({...proposal,jobKey:key,claimToken:token})});
 }catch{
 // Leave claim intact for explicit recovery; adapter may still have side effects.
 return {status:'interrupted',automaticRetry:false};
 }
 await finishRepairReview(db,key,token,result.status==='awaiting-founder-review'?'review-required':'blocked');
 return result;
}
