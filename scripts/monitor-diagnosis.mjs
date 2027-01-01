// Trusted host orchestration only. Never execute repository code in this process.
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
export async function diagnoseMonitorEvent({event,verify,approvedRules}){
 if(event?.status!=='verification-required')return {status:'review-required'};
 if(event.repository!=='AdanKhanSwati/project-cto'||event.branch!=='main'||!sha(event.baseline)||!sha(event.head)||event.baseline===event.head)throw Error('Invalid event revision');
 if(event.event_key!==JSON.stringify([event.repository,event.branch,event.baseline,event.head]))throw Error('Invalid event identity');
 if(!Array.isArray(approvedRules)||!approvedRules.length||approvedRules.some(r=>typeof r.id!=='string'||!r.id||r.version==null)||new Set(approvedRules.map(r=>r.id)).size!==approvedRules.length)throw Error('Approved policy required');
 const rules=structuredClone(approvedRules);
 const report=await verify({repository:event.repository,base:event.baseline,head:event.head});
 if(report?.repository!==event.repository||report.base!==event.baseline||report.commit!==event.head||!Array.isArray(report.evidence))return {status:'unverified'};
 const rows=report.evidence;
 if(rows.length!==rules.length||!rules.every(r=>rows.filter(e=>e?.ruleId===r.id&&e.version===r.version&&e.commit===event.head&&['passed','failed'].includes(e.outcome)).length===1))return {status:'unverified'};
 const failed=rows.filter(e=>e.outcome==='failed');
 if(!failed.length)return {status:'verified'};
 return {status:'repair-review-required',incidents:failed.map(e=>({commit:event.head,ruleId:e.ruleId,version:e.version}))};
}
