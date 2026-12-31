// Only for the current review-only queue. Never retry a job that may have published a PR.
// Operator must independently confirm the original worker has stopped.
export async function recoverInterruptedReview(db,{key,token,workerStopped,reason}){
 if(workerStopped!==true||typeof key!=='string'||!key||typeof token!=='string'||!token||typeof reason!=='string'||!reason.trim())throw Error('Explicit recovery confirmation required');
 // Block rather than requeue: a fresh review must be explicitly authorized.
 const result=await db.prepare("UPDATE repair_jobs SET status='blocked',claim_token=NULL,updated_at=CURRENT_TIMESTAMP WHERE job_key=? AND claim_token=? AND status='diagnosing'").bind(key,token).run();
 if(!result.success||result.meta?.changes!==1)throw Error('Recovery claim mismatch');
 return {status:'blocked',automaticRetry:false};
}
