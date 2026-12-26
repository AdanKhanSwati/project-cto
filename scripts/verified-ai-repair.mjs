import {execFileSync} from 'node:child_process';
import {aiRepairPipeline} from './ai-repair-pipeline.mjs';
import {gitRepairStage} from './git-repair-stage.mjs';
import {verifyRevision} from './guardian-verify.mjs';
// Trusted host only. Policy, runner and publisher must be supplied independently
// of candidate code. This entry point does not provide a sandbox itself.
export async function verifiedAiRepair({cwd,repository,policy,incident,path,baselineParent,complete,run,publishDraft}){
 if(!/^[a-f0-9]{40}$/.test(incident?.commit)||! /^[a-f0-9]{40}$/.test(baselineParent))throw Error('Pinned baseline required');
 const approved=structuredClone(policy);
 const verify=({base,head})=>verifyRevision({cwd,repository,policy:approved,run,base,head});
 const baseline=await verify({base:baselineParent,head:incident.commit});
 return aiRepairPipeline({incident,baseline,approvedRules:approved.rules,path,complete,verify,publishDraft,
 readSource:({base,path})=>execFileSync('git',['cat-file','blob',base+':'+path],{cwd,encoding:'utf8',timeout:15000,maxBuffer:24000}),
 stage:input=>gitRepairStage({cwd,...input})});
}
