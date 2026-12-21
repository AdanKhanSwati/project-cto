// Internal decision helper, not an authorization or merge endpoint.
export function repairGate({incident,baseline,candidate,approvedRules}){
 const blocked=reason=>({status:'blocked',reason,automaticMerge:false});
 const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
 if(!incident||!baseline||!candidate||!sha(baseline.commit)||!sha(candidate.commit)||baseline.commit===candidate.commit||incident.commit!==baseline.commit)return blocked('Revision mismatch');
 if(!Array.isArray(approvedRules)||!approvedRules.length||!Array.isArray(baseline.results)||!Array.isArray(candidate.results))return blocked('Missing evidence');
 if(!baseline.results.some(r=>r.ruleId===incident.ruleId&&r.version===incident.version&&r.status==='failed'))return blocked('Original failure not established');
 if(!approvedRules.some(r=>r.id===incident.ruleId&&r.version===incident.version))return blocked('Incident policy changed');
 if(candidate.recommendation!=='eligible-for-review'||!approvedRules.every(r=>{const matches=candidate.results.filter(x=>x.ruleId===r.id&&x.version===r.version);return matches.length===1&&matches[0].status==='passed'}))return blocked('Candidate not fully verified');
 return {status:'awaiting-founder-review',commit:candidate.commit,automaticMerge:false};
}
