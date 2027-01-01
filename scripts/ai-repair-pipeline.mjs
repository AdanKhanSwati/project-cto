import {generateCandidate} from './local-repair-candidate.mjs';
import {proposeRepair} from './repair-proposal.mjs';
// Internal trusted-host orchestration only. Stage must create an isolated revision
// from the exact baseline; verify must independently inspect that revision.
// Neither adapter may execute candidate code on the trusted host.
export async function aiRepairPipeline({incident,baseline,approvedRules,path,readSource,complete,stage,verify,publishDraft}){
 if(typeof path!=='string'||!/^([a-zA-Z0-9_-][a-zA-Z0-9_.-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(js|mjs|ts|tsx|jsx|kt|py)$/.test(path)||
 path.split('/').some(p=>['node_modules','vendor','test','tests','scripts'].includes(p))||
 /(?:secret|credential|password|token|\.test\.|\.spec\.)/i.test(path))throw Error('Unsupported repair path');
 const rule=approvedRules?.find(r=>r.id===incident?.ruleId&&r.version===incident?.version);
 if(!rule||!Array.isArray(rule.paths)||!rule.paths.includes(path))throw Error('Path not explicitly approved');
 return proposeRepair({incident,baseline,approvedRules,verify,publishDraft,generate:async({base})=>{
  const source=await readSource({base,path});
  const proposal=await generateCandidate({source,failure:String(incident.description??incident.ruleId),complete});
  return stage({base,path,original:source,replacement:proposal.source});
 }});
}
