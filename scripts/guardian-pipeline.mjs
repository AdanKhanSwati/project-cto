import {verifyRevision} from './guardian-verify.mjs';
import {revisionDiff} from './guardian-review.mjs';
import {recordVerification} from '../src/guardian-ingest.mjs';
// Trusted orchestrator only. DB credentials must never enter the candidate sandbox.
export async function runGuardianPipeline({db,ownerId,projectId,repository,policy,run,base,head,cwd,timeoutMs}){
 const revision=revisionDiff({base,head,cwd});
 const project=await db.prepare('SELECT repository FROM projects WHERE id=? AND owner_id=?').bind(projectId,ownerId).first();
 if(!project||project.repository!==repository)throw Error('Project unavailable');
 const result=await verifyRevision({repository,policy,run,base:revision.base,head:revision.commit,cwd,timeoutMs});
 if(result.commit!==revision.commit||result.base!==revision.base)throw Error('Revision mismatch');
 return recordVerification(db,{ownerId,projectId,repository,commit:revision.commit,changed:revision.changed,evidence:result.evidence,runId:crypto.randomUUID()});
}
