// Trusted host only. Claims are deliberately not automatically reclaimed.
export async function enqueueRepairJob(db,event,incident){
 if(event?.status!=='verification-required'||event.repository!=='AdanKhanSwati/project-cto'||event.branch!=='main'||!(/^[a-f0-9]{40}$/.test(event.head??''))||event.event_key!==JSON.stringify([event.repository,event.branch,event.baseline,event.head])||incident?.commit!==event.head||typeof incident.ruleId!=='string'||!incident.ruleId||!['string','number'].includes(typeof incident.version))throw Error('Invalid repair incident');
 const version=JSON.stringify(incident.version),key=JSON.stringify([event.event_key,incident.ruleId,version]);
 const result=await db.prepare("INSERT INTO repair_jobs(job_key,event_key,rule_id,rule_version,revision,status) SELECT ?,event_key,?,?,head,'queued' FROM repository_monitor_events WHERE event_key=? AND head=? AND status='verification-required' ON CONFLICT(job_key) DO NOTHING").bind(key,incident.ruleId,version,event.event_key,event.head).run();
 if(!result.success)throw Error('Queue write failed');
 return {key,inserted:result.meta?.changes===1};
}
export async function claimRepairJob(db,key){
 const token=crypto.randomUUID();
 const result=await db.prepare("UPDATE repair_jobs SET status='diagnosing',claim_token=?,updated_at=CURRENT_TIMESTAMP WHERE job_key=? AND status='queued'").bind(token,key).run();
 if(!result.success)throw Error('Claim failed');
 return result.meta?.changes===1?token:null;
}
export async function finishRepairReview(db,key,token,status){
 if(!['review-required','blocked'].includes(status)||typeof token!=='string'||!token)throw Error('Invalid review outcome');
 const result=await db.prepare("UPDATE repair_jobs SET status=?,claim_token=NULL,updated_at=CURRENT_TIMESTAMP WHERE job_key=? AND claim_token=? AND status='diagnosing'").bind(status,key,token).run();
 if(!result.success||result.meta?.changes!==1)throw Error('Claim lost');
}
