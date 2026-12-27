import {createHash} from 'node:crypto';
import {hybridRepair} from './hybrid-repair.mjs';
const digest=s=>createHash('sha256').update(s).digest('hex');
// Trusted verifier adapter only; no execution or publishing in this module.
export async function verifiedRepairSession({revision,source,failure,checkIds,verify,complete,alternatives=[]}){
 if(!/^[a-f0-9]{40}$/.test(revision)||typeof source!=='string'||!Array.isArray(checkIds)||!checkIds.length||checkIds.some(x=>typeof x!=='string'||!x)||new Set(checkIds).size!==checkIds.length||typeof verify!=='function')throw Error('Invalid session');
 const originalHash=digest(source);
 const valid=(report,hash)=>report?.revision===revision&&report?.sourceHash===hash&&Array.isArray(report.checks)&&report.checks.length===checkIds.length&&checkIds.every(id=>report.checks.filter(c=>c.id===id&&['passed','failed'].includes(c.status)).length===1);
 let baseline;
 try{baseline=await verify({revision,source,sourceHash:originalHash,checkIds:[...checkIds]});}catch{return {status:'unverified'};}
 if(!valid(baseline,originalHash)||baseline.checks[0]?.id===undefined||!baseline.checks.some(c=>c.id===checkIds[0]&&c.status==='failed')||baseline.checks.some(c=>c.id!==checkIds[0]&&c.status!=='passed'))return {status:'baseline-not-established'};
 return hybridRepair({source,failure,complete,alternatives,verify:async({candidate})=>{
 const hash=digest(candidate);
 const report=await verify({revision,source:candidate,sourceHash:hash,checkIds:[...checkIds]});
 return {candidate,baselineFailed:true,regressionsPassed:valid(report,hash)&&report.checks.every(c=>c.status==='passed')};
 }});
}
