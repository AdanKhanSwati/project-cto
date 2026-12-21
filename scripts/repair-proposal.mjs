import {repairGate} from '../src/repair-gate.mjs';
// Adapters must be trusted host code; candidate code must never receive credentials.
export async function proposeRepair({incident,baseline,approvedRules,generate,verify,publishDraft}){
 if(!incident||incident.commit!==baseline?.commit||!baseline.results?.some(r=>r.ruleId===incident.ruleId&&r.version===incident.version&&r.status==='failed'))throw Error('Original failure required');
 const proposal=await generate({incident:structuredClone(incident),base:baseline.commit});
 if(!proposal||proposal.base!==baseline.commit||!/^[a-f0-9]{40}$/.test(proposal.commit)||proposal.commit===baseline.commit)throw Error('Invalid repair revision');
 const candidate=await verify({base:baseline.commit,head:proposal.commit});
 if(candidate?.commit!==proposal.commit)throw Error('Verification revision mismatch');
 const gate=repairGate({incident,baseline,candidate,approvedRules});
 if(gate.status!=='awaiting-founder-review')return gate;
 const draft=await publishDraft({base:baseline.commit,head:proposal.commit,incident:structuredClone(incident),draft:true});
 return {...gate,draft};
}
